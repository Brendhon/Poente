package com.poente.api.assistant.infrastructure.persistence;

import static com.poente.api.assistant.domain.ConversationFailure.Reason.*;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.assistant.application.AtlasDecisions;
import com.poente.api.assistant.application.AtlasPlanner;
import com.poente.api.assistant.application.ReplyBlock;
import com.poente.api.assistant.application.port.*;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.*;
import tools.jackson.databind.node.ObjectNode;

@Repository
public class ProposalStore implements ProposalRepository {
    private final JdbcClient db;
    private final ObjectMapper json;
    private final ConversationRepository conversations;

    public ProposalStore(
            JdbcClient db,
            ObjectMapper json,
            ConversationRepository conversations) {
        this.db = db;
        this.json = json;
        this.conversations = conversations;
    }

    @Transactional
    public List<JsonNode> complete(
            AuthPrincipal p,
            UUID conversation,
            long turn,
            String answer,
            List<JsonNode> blocks,
            List<Preview> proposals,
            SupportedLocale locale) {
        // A type the live evaluation does not know would pass its checks unseen.
        for (var block : blocks)
            if (!ReplyBlock.known(block.path("type").asString("")))
                throw new IllegalStateException(
                        "Unknown Atlas reply block: " + block.path("type").asString(""));
        var c = conversations.owned(p.userId(), conversation, true);
        var result = new ArrayList<>(blocks);
        if (!proposals.isEmpty()) {
            if (c.archived()) throw new ConversationFailure(CONFLICT);
            var items = new ArrayList<Item>();
            for (var v : proposals) {
                if (v.command().action() == Capability.moveActivities) {
                    for (var activity : v.command().args().required("activityIds")) {
                        var activityId = UUID.fromString(activity.asString());
                        items.add(new Item(activityId, Item.PENDING, AtlasDecisions.moveItem(v, activityId)));
                    }
                } else
                    items.add(
                            new Item(
                                    UUID.randomUUID(),
                                    Item.PENDING,
                                    deletionImpact(p.userId(), c.tripId(), v)));
            }
            if (proposals.stream().anyMatch(v -> v.command().action() == Capability.createTrip))
                supersedeTripCreations(conversation);
            var card = new Card(ReplyBlock.PROPOSAL.type, UUID.randomUUID(), 1, items);
            db.sql("insert into assistant_proposals(id,message_id,items) values(?,?,?::jsonb)")
                    .params(card.id(), turn, json.writeValueAsString(items))
                    .update();
            result.add(json.valueToTree(card));
        }
        if (!conversations.finish(turn, answer, locale)) throw new ConversationFailure(CONFLICT);
        var stored = new ArrayList<JsonNode>();
        for (var block : result) {
            if (block.path("type").asString("").equals(ReplyBlock.SOURCES.type)) {
                // A block that only carried suggestions has nothing left to keep.
                if (block.path("sources").isEmpty()) continue;
                block = block.deepCopy();
                ((ObjectNode) block)
                        .remove(AtlasPlanner.SEARCH_SUGGESTIONS);
            }
            stored.add(block);
        }
        if (db.sql("update assistant_messages set blocks=?::jsonb where id=? and conversation_id=?")
                        .params(json.writeValueAsString(stored), turn, conversation)
                        .update()
                != 1) throw new ConversationFailure(CONFLICT);
        return result;
    }

    /** Matches a card holding a pending createTrip item; only those cards are read and locked. */
    private static final String PENDING_TRIP_DRAFT =
            "[{\"status\":\"" + Item.PENDING + "\",\"preview\":{\"command\":{\"action\":\"createTrip\"}}}]";

    /** A newer trip draft replaces older pending ones, so only the latest can be confirmed. */
    private void supersedeTripCreations(UUID conversation) {
        record Draft(UUID id, long message, int revision, String items) {}
        var cards =
                db.sql(
                                "select p.id,p.message_id,p.revision,p.items::text from"
                                    + " assistant_proposals p join assistant_messages m on"
                                    + " p.message_id=m.id where m.conversation_id=? and"
                                    + " p.items @> ?::jsonb for update of p")
                        .params(conversation, PENDING_TRIP_DRAFT)
                        .query(
                                (r, i) ->
                                        new Draft(
                                                r.getObject(1, UUID.class),
                                                r.getLong(2),
                                                r.getInt(3),
                                                r.getString(4)))
                        .list();
        for (var stored : cards) {
            var items = new ArrayList<>(List.of(json.readValue(stored.items(), Item[].class)));
            boolean changed = false;
            for (int i = 0; i < items.size(); i++) {
                var item = items.get(i);
                if (item.status().equals(Item.PENDING)
                        && item.preview().command().action() == Capability.createTrip) {
                    items.set(i, new Item(item.id(), Item.SUPERSEDED, item.preview()));
                    changed = true;
                }
            }
            if (changed)
                saveCard(
                        new Card(
                                ReplyBlock.PROPOSAL.type,
                                stored.id(),
                                stored.revision() + 1,
                                items),
                        stored.message());
        }
    }

    public Preview deletionImpact(UUID owner, UUID trip, Preview preview) {
        if (preview.command().action() != Capability.deleteTrip) return preview;
        var before = (ObjectNode) preview.before().deepCopy();
        db.sql(
                        "select count(distinct c.id), count(m.id) from assistant_conversations c"
                                + " left join assistant_messages m on m.conversation_id=c.id where"
                                + " c.owner_user_id=? and c.trip_id=?")
                .params(owner, trip)
                .query(
                        (row, index) -> {
                            before.put("conversationCount", row.getLong(1));
                            before.put("messageCount", row.getLong(2));
                            return true;
                        })
                .single();
        return new Preview(preview.command(), before, preview.after());
    }

    public List<JsonNode> blocks(UUID owner, UUID conversation, long turn) {
        String data =
                db.sql(
                                "select m.blocks::text from assistant_messages m join"
                                    + " assistant_conversations c on m.conversation_id=c.id where"
                                    + " c.owner_user_id=? and c.id=? and m.id=?")
                        .params(owner, conversation, turn)
                        .query(String.class)
                        .optional()
                        .orElseThrow(() -> new ConversationFailure(NOT_FOUND));
        return List.of(json.readValue(data, JsonNode[].class));
    }

    @Override
    public Map<Long, JsonNode> discoveryBlocks(UUID owner, UUID conversation, List<Long> turns) {
        var found = new HashMap<Long, JsonNode>();
        if (turns.isEmpty()) return found;
        db.sql(
                        "select m.id,m.blocks::text from assistant_messages m join"
                                + " assistant_conversations c on m.conversation_id=c.id where"
                                + " c.owner_user_id=:owner and c.id=:conversation and m.id in (:turns)"
                                + " and (m.blocks @> cast(:options as jsonb) or m.blocks @> cast(:lodging as jsonb))")
                .param("owner", owner)
                .param("conversation", conversation)
                .param("turns", turns)
                .param("options", "[{\"type\":\"" + ReplyBlock.OPTIONS.type + "\"}]")
                .param("lodging", "[{\"type\":\"" + ReplyBlock.LODGING.type + "\"}]")
                .query(
                        (r, i) -> {
                            for (var block : json.readValue(r.getString(2), JsonNode[].class))
                                if (Set.of(ReplyBlock.OPTIONS.type, ReplyBlock.LODGING.type).contains(block.path("type").asString("")))
                                    found.put(r.getLong(1), block);
                            return null;
                        })
                .list();
        return found;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<JsonNode> lockDecision(UUID owner, UUID decisionId, String request) {
        db.sql("select pg_advisory_xact_lock(hashtextextended(?,0))")
                .param(owner.toString())
                .query((r, i) -> true)
                .single();
        return db.sql(
                        "select request=?::jsonb,response::text from assistant_decisions"
                                + " where owner_user_id=? and decision_id=?")
                .params(request, owner, decisionId)
                .query(
                        (r, i) -> {
                            if (!r.getBoolean(1)) throw new ConversationFailure(CONFLICT);
                            return json.readTree(r.getString(2));
                        })
                .optional();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Locked lockProposal(UUID owner, UUID proposal) {
        return db.sql(
                        "select c.id,m.id,p.revision,p.items::text from assistant_proposals"
                            + " p join assistant_messages m on p.message_id=m.id join"
                            + " assistant_conversations c on m.conversation_id=c.id where"
                            + " c.owner_user_id=? and p.id=? for update of p,c")
                .params(owner, proposal)
                .query(
                        (r, i) ->
                                new Locked(
                                        r.getObject(1, UUID.class),
                                        r.getLong(2),
                                        r.getInt(3),
                                        List.of(json.readValue(r.getString(4), Item[].class))))
                .optional()
                .orElseThrow(() -> new ConversationFailure(NOT_FOUND));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void lockTrip(UUID owner, UUID trip) {
        db.sql("select id from trips where id=? and owner_user_id=? for update")
                .params(trip, owner)
                .query(UUID.class)
                .optional()
                .orElseThrow(() -> new ConversationFailure(NOT_FOUND));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void lockUser(UUID owner) {
        db.sql("select id from users where id=? for update").param(owner).query(UUID.class).single();
        db.sql("select user_id from user_profiles where user_id=? for update")
                .param(owner)
                .query(UUID.class)
                .list();
    }

    public void recordDecision(
            UUID owner, UUID decisionId, UUID proposal, String request, Object response) {
        db.sql(
                        "insert into"
                            + " assistant_decisions(owner_user_id,decision_id,proposal_id,request,response)"
                            + " values(?,?,?,?::jsonb,?::jsonb)")
                .params(owner, decisionId, proposal, request, json.writeValueAsString(response))
                .update();
    }

    public Optional<DecisionReceipt> decisionReceipt(UUID owner, UUID conversation, UUID decisionId) {
        return db.sql(
                        """
                        select d.response::text, m.reply_locale from assistant_decisions d
                        join assistant_proposals p on p.id=d.proposal_id
                        join assistant_messages m on m.id=p.message_id
                        join assistant_conversations c on c.id=m.conversation_id
                        where d.owner_user_id=? and c.owner_user_id=? and c.id=? and d.decision_id=?
                          and d.response->>'type'='proposal'
                        """)
                .params(owner, owner, conversation, decisionId)
                .query((row, index) -> new DecisionReceipt(
                        json.readValue(row.getString(1), Card.class),
                        SupportedLocale.fromCode(row.getString(2)).orElse(null)))
                .optional();
    }

    public void saveCard(Card card, long message) {
        db.sql("update assistant_proposals set revision=?,items=?::jsonb where id=?")
                .params(card.revision(), json.writeValueAsString(card.items()), card.id())
                .update();
        // Replaces the proposal block only, so the turn's other blocks stay.
        db.sql(
                        "update assistant_messages set blocks=(select jsonb_agg(case when"
                                + " b->>'type'='proposal' then ?::jsonb else b end order by i) from"
                                + " jsonb_array_elements(blocks) with ordinality e(b,i)) where id=?")
                .params(json.writeValueAsString(card), message)
                .update();
    }
}
