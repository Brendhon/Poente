package com.poente.api.assistant.infrastructure.persistence;

import static com.poente.api.assistant.domain.ConversationFailure.Reason.*;

import com.poente.api.assistant.application.AtlasActions;
import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.assistant.application.AtlasPlanner;
import com.poente.api.assistant.application.ReplyBlock;
import com.poente.api.assistant.application.port.*;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.*;

@Repository
public class ProposalStore implements ProposalRepository {
    private final JdbcClient db;
    private final ObjectMapper json;
    private final AtlasActions actions;
    private final ConversationRepository conversations;

    public ProposalStore(
            JdbcClient db,
            ObjectMapper json,
            AtlasActions actions,
            ConversationRepository conversations) {
        this.db = db;
        this.json = json;
        this.actions = actions;
        this.conversations = conversations;
    }

    @Transactional
    public List<JsonNode> complete(
            AuthPrincipal p,
            UUID conversation,
            long turn,
            String answer,
            List<JsonNode> blocks,
            List<Preview> proposals) {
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
                        items.add(new Item(activityId, "pending", moveItem(v, activityId)));
                    }
                } else
                    items.add(
                            new Item(
                                    UUID.randomUUID(),
                                    "pending",
                                    deletionImpact(p, c.tripId(), v)));
            }
            if (proposals.stream().anyMatch(v -> v.command().action() == Capability.createTrip))
                supersedeTripCreations(conversation);
            var card = new Card(ReplyBlock.PROPOSAL.type, UUID.randomUUID(), 1, items);
            db.sql("insert into assistant_proposals(id,message_id,items) values(?,?,?::jsonb)")
                    .params(card.id(), turn, json.writeValueAsString(items))
                    .update();
            result.add(json.valueToTree(card));
        }
        if (!conversations.finish(turn, answer)) throw new ConversationFailure(CONFLICT);
        var stored = new ArrayList<JsonNode>();
        for (var block : result) {
            if (block.path("type").asString("").equals(ReplyBlock.SOURCES.type)) {
                // A block that only carried suggestions has nothing left to keep.
                if (block.path("sources").isEmpty()) continue;
                block = block.deepCopy();
                ((tools.jackson.databind.node.ObjectNode) block)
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
            "[{\"status\":\"pending\",\"preview\":{\"command\":{\"action\":\"createTrip\"}}}]";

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
                if (item.status().equals("pending")
                        && item.preview().command().action() == Capability.createTrip) {
                    items.set(i, new Item(item.id(), "superseded", item.preview()));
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

    private Preview deletionImpact(AuthPrincipal principal, UUID trip, Preview preview) {
        if (preview.command().action() != Capability.deleteTrip) return preview;
        var before = (tools.jackson.databind.node.ObjectNode) preview.before().deepCopy();
        db.sql(
                        "select count(distinct c.id), count(m.id) from assistant_conversations c"
                                + " left join assistant_messages m on m.conversation_id=c.id where"
                                + " c.owner_user_id=? and c.trip_id=?")
                .params(principal.userId(), trip)
                .query(
                        (row, index) -> {
                            before.put("conversationCount", row.getLong(1));
                            before.put("messageCount", row.getLong(2));
                            return true;
                        })
                .single();
        return new Preview(preview.command(), before, preview.after());
    }

    /**
     * The selected move items previewed again together, one move per date pair, as a swap of two
     * days holds one move each way; keyed by {@link #datePair}.
     */
    private LinkedHashMap<String, Preview> movePreviews(
            AuthPrincipal p, UUID trip, List<Item> selection) {
        var groups = new LinkedHashMap<String, tools.jackson.databind.node.ObjectNode>();
        for (var item : selection) {
            var args =
                    groups.computeIfAbsent(
                            datePair(item.preview()),
                            pair -> {
                                var copy = item.preview().command().args().deepCopy();
                                copy.putArray("activityIds");
                                return copy;
                            });
            ((tools.jackson.databind.node.ArrayNode) args.get("activityIds"))
                    .add(item.id().toString());
        }
        var previews =
                actions.previewMoves(
                        p,
                        trip,
                        groups.values().stream()
                                .map(args -> new Command(Capability.moveActivities, args))
                                .toList());
        var result = new LinkedHashMap<String, Preview>();
        for (var preview : previews) result.put(datePair(preview), preview);
        return result;
    }

    private static String datePair(Preview move) {
        var args = move.command().args();
        return args.path("sourceDate").asString("")
                + ">"
                + args.path("destinationDate").asString("");
    }

    private Preview moveItem(Preview group, UUID activityId) {
        var args = group.command().args().deepCopy();
        args.set("activityIds", json.valueToTree(List.of(activityId)));
        var after = (tools.jackson.databind.node.ObjectNode) group.after().deepCopy();
        var conflicts = json.createArrayNode();
        for (var entry : after.required("schedule")) {
            if (entry.required("id").asString().equals(activityId.toString()))
                conflicts.addAll(
                        (tools.jackson.databind.node.ArrayNode) entry.required("conflicts"));
        }
        after.remove("schedule");
        after.set("conflicts", conflicts);
        for (var activity : group.before().required("activities")) {
            if (activity.required("id").asString().equals(activityId.toString())) {
                var before = (tools.jackson.databind.node.ObjectNode) activity.deepCopy();
                before.retain("id", "title", "startDate", "endDate", "startTime", "endTime");
                return new Preview(new Command(Capability.moveActivities, args), before, after);
            }
        }
        throw new IllegalArgumentException();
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

    private record Stored(UUID conversation, long message, int revision, String items) {}

    @Transactional
    public Outcome decide(AuthPrincipal p, UUID id, Decision d, boolean dedicated) {
        if (d.decisionId() == null
                || d.itemIds() == null
                || d.itemIds().isEmpty()
                || new HashSet<>(d.itemIds()).size() != d.itemIds().size()
                || !Set.of("confirm", "reject").contains(Objects.toString(d.action(), "")))
            throw new IllegalArgumentException("Invalid decision");
        db.sql("select pg_advisory_xact_lock(hashtextextended(?,0))")
                .param(p.userId().toString())
                .query((r, i) -> true)
                .single();
        String request = json.writeValueAsString(List.of(id, d, dedicated));
        var prior =
                db.sql(
                                "select request=?::jsonb,response::text from assistant_decisions"
                                        + " where owner_user_id=? and decision_id=?")
                        .params(request, p.userId(), d.decisionId())
                        .query(
                                (r, i) -> {
                                    if (!r.getBoolean(1)) throw new ConversationFailure(CONFLICT);
                                    return json.readTree(r.getString(2));
                                })
                        .optional();
        if (prior.isPresent()) return new Outcome(false, prior.get());
        var s =
                db.sql(
                                "select c.id,m.id,p.revision,p.items::text from assistant_proposals"
                                    + " p join assistant_messages m on p.message_id=m.id join"
                                    + " assistant_conversations c on m.conversation_id=c.id where"
                                    + " c.owner_user_id=? and p.id=? for update of p,c")
                        .params(p.userId(), id)
                        .query(
                                (r, i) ->
                                        new Stored(
                                                r.getObject(1, UUID.class),
                                                r.getLong(2),
                                                r.getInt(3),
                                                r.getString(4)))
                        .optional()
                        .orElseThrow(() -> new ConversationFailure(NOT_FOUND));
        var c = conversations.owned(p.userId(), s.conversation(), false);
        if (c.archived()) throw new ConversationFailure(CONFLICT);
        var items = new ArrayList<>(List.of(json.readValue(s.items(), Item[].class)));
        if (d.revision() != s.revision())
            return new Outcome(true, new Card(ReplyBlock.PROPOSAL.type, id, s.revision(), items));
        var selection = items.stream().filter(i -> d.itemIds().contains(i.id())).toList();
        if (selection.size() != d.itemIds().size()
                || selection.stream().anyMatch(i -> !i.status().equals("pending")))
            throw new ConversationFailure(CONFLICT);
        boolean deleting =
                selection.stream()
                        .anyMatch(i -> i.preview().command().action() == Capability.deleteTrip);
        boolean confirm = d.action().equals("confirm");
        if (dedicated != (deleting && confirm) || deleting && selection.size() != 1)
            throw new ConversationFailure(CONFLICT);
        if (c.tripId() != null)
            db.sql("select id from trips where id=? and owner_user_id=? for update")
                    .params(c.tripId(), p.userId())
                    .query(UUID.class)
                    .optional()
                    .orElseThrow(() -> new ConversationFailure(NOT_FOUND));
        db.sql("select id from users where id=? for update")
                .param(p.userId())
                .query(UUID.class)
                .single();
        db.sql("select user_id from user_profiles where user_id=? for update")
                .param(p.userId())
                .query(UUID.class)
                .list();
        if (confirm
                && c.tripId() != null
                && selection.stream()
                        .anyMatch(i -> i.preview().command().action() == Capability.createTrip)) {
            items.replaceAll(
                    i -> selection.contains(i) ? new Item(i.id(), "unavailable", i.preview()) : i);
            var card = new Card(ReplyBlock.PROPOSAL.type, id, s.revision() + 1, items);
            saveCard(card, s.message());
            return new Outcome(true, card);
        }
        boolean moving =
                selection.getFirst().preview().command().action() == Capability.moveActivities;
        var movePreviews = new LinkedHashMap<String, Preview>();
        boolean stale = false;
        try {
            if (confirm && moving) movePreviews = movePreviews(p, c.tripId(), selection);
            if (confirm)
                for (var i : selection) {
                    var refreshed =
                            moving
                                    ? moveItem(movePreviews.get(datePair(i.preview())), i.id())
                                    : deletionImpact(
                                            p,
                                            c.tripId(),
                                            actions.preview(p, c.tripId(), i.preview().command()));
                    if (!json.readTree(json.writeValueAsBytes(refreshed))
                            .equals(json.valueToTree(i.preview()))) {
                        items.set(items.indexOf(i), new Item(i.id(), "pending", refreshed));
                        stale = true;
                    }
                }
        } catch (com.poente.api.trips.domain.ActivityNotFoundException
                | com.poente.api.trips.domain.TripDatesConflictWithActivitiesException
                | com.poente.api.trips.domain.InvalidActivityException
                | com.poente.api.trips.domain.TripExpenseNotFoundException
                | com.poente.api.trips.domain.InvalidTripExpenseException
                | com.poente.api.trips.domain.TravelerNotFoundException
                | com.poente.api.trips.domain.SavedTravelerNotFoundException
                | com.poente.api.trips.domain.TripNotFoundException
                | com.poente.api.trips.domain.InvalidTripException unavailable) {
            for (var item : selection) {
                try {
                    actions.preview(p, c.tripId(), item.preview().command());
                } catch (com.poente.api.trips.domain.ActivityNotFoundException
                        | com.poente.api.trips.domain.TripDatesConflictWithActivitiesException
                        | com.poente.api.trips.domain.InvalidActivityException
                        | com.poente.api.trips.domain.TripExpenseNotFoundException
                        | com.poente.api.trips.domain.InvalidTripExpenseException
                        | com.poente.api.trips.domain.TravelerNotFoundException
                        | com.poente.api.trips.domain.SavedTravelerNotFoundException
                        | com.poente.api.trips.domain.TripNotFoundException
                        | com.poente.api.trips.domain.InvalidTripException invalid) {
                    items.replaceAll(
                            existing ->
                                    existing.id().equals(item.id())
                                            ? new Item(item.id(), "unavailable", item.preview())
                                            : existing);
                }
            }
            stale = true;
        }
        if (!stale && moving && confirm)
            actions.applyMoves(
                    p, c.tripId(), List.copyOf(movePreviews.values()), d.acceptOverlaps());
        var additions = selection.stream().map(Item::preview)
                .filter(item -> item.command().action() == Capability.addTraveler
                        || item.command().action() == Capability.reuseTraveler)
                .toList();
        if (confirm && !stale && !additions.isEmpty()) {
            actions.validateTravelerBatch(p, c.tripId(), additions);
        }
        var reused = additions.stream()
                .filter(item -> item.command().action() == Capability.reuseTraveler).toList();
        if (confirm && !stale && !reused.isEmpty()) {
            int capacity = reused.getFirst().after().path("remainingTravelerCapacity").asInt();
            if (reused.size() > capacity) throw new IllegalArgumentException("Select only the available traveler slots");
            actions.applyTravelerReuse(p, c.tripId(), reused);
        }
        boolean offerItinerary = false;
        if (!stale)
            for (var i : selection) {
                UUID created = null;
                if (confirm && !moving && i.preview().command().action() != Capability.reuseTraveler) {
                    created = actions.apply(p, c.tripId(), i.preview(), d.acceptOverlaps());
                    if (created != null) {
                        conversations.linkCreatedTrip(p.userId(), c.id(), created);
                        offerItinerary = i.preview().command().agreesItinerary();
                    }
                }
                items.set(
                        items.indexOf(i),
                        new Item(
                                i.id(), confirm ? "confirmed" : "rejected", i.preview(), created));
            }
        if (confirm && !stale && !additions.isEmpty()) {
            int newSlotsUsed = (int) additions.stream()
                    .filter(item -> item.command().action() == Capability.reuseTraveler
                            || !item.command().args().path("alreadyCounted").asBoolean(false))
                    .count();
            int baseCapacity = additions.getFirst().after().path("remainingTravelerCapacity").asInt();
            int remaining = Math.max(0, baseCapacity - newSlotsUsed);
            items.replaceAll(item -> {
                var action = item.preview().command().action();
                if (!item.status().equals("pending")
                        || (action != Capability.reuseTraveler && action != Capability.addTraveler)
                        || !item.preview().after().has("remainingTravelerCapacity")) {
                    return item;
                }
                var preview = item.preview();
                var after = (tools.jackson.databind.node.ObjectNode) preview.after().deepCopy();
                after.put("remainingTravelerCapacity", remaining);
                return new Item(item.id(), item.status(), new Preview(preview.command(), preview.before(), after));
            });
        }
        var card = new Card(ReplyBlock.PROPOSAL.type, id, s.revision() + 1, items);
        if (!deleting || !confirm || stale) {
            saveCard(card, s.message());
        }
        // A trip is created once per conversation, so the offer is added once. Only the latest
        // turn's question takes an answer in web/, so an older card's turn gets none.
        if (offerItinerary)
            db.sql(
                            "update assistant_messages m set blocks=m.blocks||?::jsonb where"
                                + " m.id=? and m.id=(select max(id) from assistant_messages where"
                                + " conversation_id=m.conversation_id)")
                    .params(
                            json.writeValueAsString(List.of(AtlasPlanner.itineraryOffer())),
                            s.message())
                    .update();
        if (stale) return new Outcome(true, card);
        Object result = deleting && confirm ? Map.of("id", id, "status", "confirmed") : card;
        db.sql(
                        "insert into"
                            + " assistant_decisions(owner_user_id,decision_id,proposal_id,request,response)"
                            + " values(?,?,?,?::jsonb,?::jsonb)")
                .params(p.userId(), d.decisionId(), id, request, json.writeValueAsString(result))
                .update();
        return new Outcome(false, result);
    }

    private void saveCard(Card card, long message) {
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
