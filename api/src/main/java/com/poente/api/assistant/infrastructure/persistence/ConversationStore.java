package com.poente.api.assistant.infrastructure.persistence;

import static com.poente.api.assistant.domain.ConversationFailure.Reason.*;

import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.ConversationRepository;
import com.poente.api.assistant.application.port.UsageMeter;
import com.poente.api.assistant.domain.*;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Repository
public class ConversationStore implements ConversationRepository {
    private static final String FIELDS =
            "id, trip_id, archived, updated_at, compacted_until_message_id";
    private static final String TURN_FIELDS =
            "id, client_message_id, question, answer, case when status='pending' and"
                    + " expires_at<=now() then 'failed' else status end as status, created_at";
    private final JdbcClient db;
    private final TripRepository trips;
    private final ObjectMapper json;

    public ConversationStore(
            JdbcClient db, TripRepository trips, ObjectMapper json) {
        this.json = json;
        this.db = db;
        this.trips = trips;
    }

    private void scope(UUID owner, UUID trip) {
        if (trip != null && trips.findByIdAndOwner(trip, owner).isEmpty())
            throw new ConversationFailure(NOT_FOUND);
    }

    private String predicate(UUID trip) {
        return trip == null
                ? "owner_user_id=? and trip_id is null"
                : "owner_user_id=? and trip_id=?";
    }

    private JdbcClient.StatementSpec scoped(String prefix, String suffix, UUID owner, UUID trip) {
        var query = db.sql(prefix + predicate(trip) + suffix).param(owner);
        return trip == null ? query : query.param(trip);
    }

    public Optional<Conversation> active(UUID owner, UUID trip) {
        scope(owner, trip);
        return scoped(
                        "select " + FIELDS + " from assistant_conversations where ",
                        " and not archived",
                        owner,
                        trip)
                .query(Conversation.class)
                .optional();
    }

    public Page<ArchivedConversation> archived(UUID owner, UUID trip, int page, int size) {
        scope(owner, trip);
        var rows =
                scoped(
                                "select c.id, c.trip_id, c.updated_at, f.preview, n.message_count"
                                        + " from assistant_conversations c join lateral (select"
                                        + " left(question,200) as preview from assistant_messages"
                                        + " where conversation_id=c.id order by id limit 1) f on"
                                        + " true cross join lateral (select count(*) as"
                                        + " message_count from assistant_messages where"
                                        + " conversation_id=c.id) n where ",
                                " and c.archived order by c.updated_at desc,c.id limit ? offset ?",
                                owner,
                                trip)
                        .param(size)
                        .param((long) page * size)
                        .query(ArchivedConversation.class)
                        .list();
        long total =
                scoped(
                                "select count(*) from assistant_conversations c where ",
                                " and c.archived and exists (select 1 from assistant_messages m"
                                        + " where m.conversation_id=c.id)",
                                owner,
                                trip)
                        .query(Long.class)
                        .single();
        return new Page<>(rows, total, page, size);
    }

    @Transactional
    public Conversation create(UUID owner, UUID trip) {
        scope(owner, trip);
        lockScope(owner);
        scoped(
                        "update assistant_conversations set archived=true where ",
                        " and not archived",
                        owner,
                        trip)
                .update();
        return db.sql(
                        "insert into assistant_conversations(id,owner_user_id,trip_id) values"
                                + " (?,?,?) returning "
                                + FIELDS)
                .param(UUID.randomUUID())
                .param(owner)
                .param(trip)
                .query(Conversation.class)
                .single();
    }

    private void lockScope(UUID owner) {
        db.sql("select pg_advisory_xact_lock(hashtextextended(?,0))")
                .param(owner.toString())
                .query((r, i) -> true)
                .single();
    }

    @Transactional
    public void linkCreatedTrip(UUID owner, UUID id, UUID trip) {
        Objects.requireNonNull(trip);
        lockScope(owner);
        scope(owner, trip);
        var c = owned(owner, id, true);
        if (c.archived() || c.tripId() != null || active(owner, trip).isPresent())
            throw new ConversationFailure(CONFLICT);
        db.sql("update assistant_conversations set trip_id=? where id=?")
                .param(trip)
                .param(id)
                .update();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void appendItineraryOffer(UUID id, JsonNode offer, SupportedLocale locale) {
        db.sql(
                        "insert into assistant_messages"
                                + " (conversation_id,client_message_id,question,answer,status,expires_at,blocks,reply_locale)"
                                + " values(?,?,'','','completed',now(),?::jsonb,?)")
                .params(id, UUID.randomUUID(), json.writeValueAsString(List.of(offer)), locale.code())
                .update();
        db.sql("update assistant_conversations set updated_at=now() where id=?").param(id).update();
    }

    public Conversation owned(UUID owner, UUID id, boolean lock) {
        return db.sql(
                        "select "
                                + FIELDS
                                + " from assistant_conversations where owner_user_id=? and id=?"
                                + (lock ? " for update" : ""))
                .param(owner)
                .param(id)
                .query(Conversation.class)
                .optional()
                .orElseThrow(() -> new ConversationFailure(NOT_FOUND));
    }

    public History history(UUID owner, UUID id, int page, int size) {
        var c = owned(owner, id, false);
        var rows =
                db.sql(
                                "select "
                                        + TURN_FIELDS
                                        + ", blocks::text from assistant_messages where"
                                        + " conversation_id=? order by id desc limit ? offset ?")
                        .param(id)
                        .param(size)
                        .param((long) page * size)
                        .query(
                                (r, i) ->
                                        new HistoryTurn(
                                                r.getLong(1),
                                                r.getObject(2, UUID.class),
                                                r.getString(3),
                                                r.getString(4),
                                                r.getString(5),
                                                r.getObject(6, OffsetDateTime.class),
                                                List.of(
                                                        json.readValue(
                                                                r.getString(7),
                                                                JsonNode[]
                                                                        .class))))
                        .list();
        long total =
                db.sql("select count(*) from assistant_messages where conversation_id=?")
                        .param(id)
                        .query(Long.class)
                        .single();
        return new History(rows, total, page, size, c.compactedUntilMessageId());
    }

    @Transactional
    public Reservation reserve(UUID owner, UUID id, UUID key, String question) {
        var c = owned(owner, id, true);
        db.sql(
                        "update assistant_messages set status='failed' where conversation_id=? and"
                                + " status='pending' and expires_at<=now()")
                .param(id)
                .update();
        var prior =
                db.sql(
                                "select "
                                        + TURN_FIELDS
                                        + " from assistant_messages where conversation_id=? and"
                                        + " client_message_id=?")
                        .param(id)
                        .param(key)
                        .query(Turn.class)
                        .optional();
        if (prior.isPresent()) {
            if (!prior.get().question().equals(question)) throw new ConversationFailure(CONFLICT);
            return new Reservation(prior.get(), false);
        }
        if (c.archived()
                || hasPendingTurn(id)
                || db.sql(
                                "select compaction_lease is not null and"
                                    + " compaction_expires_at>now() from assistant_conversations"
                                    + " where id=?")
                        .param(id)
                        .query(Boolean.class)
                        .single()) throw new ConversationFailure(CONFLICT);
        var turn =
                db.sql(
                                "insert into"
                                    + " assistant_messages(conversation_id,client_message_id,question,status,expires_at)"
                                    + " values(?,?,?,'pending',now()+interval '360 seconds')"
                                    + " returning "
                                        + TURN_FIELDS)
                        .param(id)
                        .param(key)
                        .param(question)
                        .query(Turn.class)
                        .single();
        db.sql("update assistant_conversations set updated_at=now() where id=?").param(id).update();
        return new Reservation(turn, true);
    }

    private boolean hasPendingTurn(UUID id) {
        return db.sql(
                        "select exists(select 1 from assistant_messages where conversation_id=? and"
                                + " status='pending' and expires_at>now())")
                .param(id)
                .query(Boolean.class)
                .single();
    }

    public boolean finish(long turn, String answer, SupportedLocale locale) {
        return db.sql(
                                "update assistant_messages set answer=?,status=?,reply_locale=? where id=? and"
                                        + " status='pending' and expires_at>now()")
                        .param(answer)
                        .param(answer == null ? "failed" : "completed")
                        .param(answer == null || locale == null ? null : locale.code())
                        .param(turn)
                        .update()
                == 1;
    }

    @Override
    public Optional<SupportedLocale> replyLocale(UUID owner, UUID conversation, long turn) {
        var code = db.sql("""
                select coalesce(m.reply_locale,'') from assistant_messages m
                join assistant_conversations c on c.id=m.conversation_id
                where c.owner_user_id=? and c.id=? and m.id=? and m.status='completed'
                """)
                .params(owner, conversation, turn)
                .query(String.class)
                .optional()
                .orElseThrow(() -> new ConversationFailure(NOT_FOUND));
        return SupportedLocale.fromCode(code);
    }

    public Memory memory(UUID owner, UUID id) {
        return db.sql(
                        "select compacted_summary,compacted_until_message_id from"
                                + " assistant_conversations where owner_user_id=? and id=?")
                .param(owner)
                .param(id)
                .query(Memory.class)
                .optional()
                .orElseThrow(() -> new ConversationFailure(NOT_FOUND));
    }

    public List<Turn> recent(UUID id, long cursor, int limit) {
        return db.sql(
                        "select "
                                + TURN_FIELDS
                                + " from assistant_messages where conversation_id=? and id>? and"
                                + " status='completed' and (question<>'' or answer<>'') order by id limit ?")
                .param(id)
                .param(cursor)
                .param(limit)
                .query(Turn.class)
                .list();
    }

    public List<Turn> latest(UUID id, long cursor, int limit) {
        return db.sql(
                        "select * from (select "
                                + TURN_FIELDS
                                + " from assistant_messages where conversation_id=? and id>? and"
                                + " status='completed' and (question<>'' or answer<>'')"
                                + " order by id desc limit ?) t order by id")
                .param(id)
                .param(cursor)
                .param(limit)
                .query(Turn.class)
                .list();
    }

    @Transactional
    public boolean claimCompaction(UUID owner, UUID id, long cursor, UUID lease, boolean manual) {
        owned(owner, id, true);
        if (manual && hasPendingTurn(id)) throw new ConversationFailure(CONFLICT);
        return db.sql(
                                """
                                update assistant_conversations set compaction_lease=?,compaction_expires_at=now()+interval '55 seconds'
                                where owner_user_id=? and id=? and compacted_until_message_id=?
                                and (compaction_lease is null or compaction_expires_at<=now())
                                """)
                        .param(lease)
                        .param(owner)
                        .param(id)
                        .param(cursor)
                        .update()
                == 1;
    }

    public void releaseCompaction(UUID id, UUID lease) {
        db.sql(
                        "update assistant_conversations set"
                                + " compaction_lease=null,compaction_expires_at=null where id=? and"
                                + " compaction_lease=?")
                .param(id)
                .param(lease)
                .update();
    }

    public void updateMemory(UUID owner, UUID id, UUID lease, long cursor, String summary) {
        if (db.sql(
                                """
                                update assistant_conversations set compacted_summary=?,compacted_until_message_id=?,
                                       compaction_lease=null,compaction_expires_at=null
                                where owner_user_id=? and id=? and compaction_lease=?
                                """)
                        .param(summary)
                        .param(cursor)
                        .param(owner)
                        .param(id)
                        .param(lease)
                        .update()
                != 1) throw new ConversationFailure(CONFLICT);
    }

    @Transactional
    public void recordUsage(UUID id, Long turn, List<UsageMeter.Usage> calls) {
        for (var u : calls)
            db.sql(
                            """
                            insert into assistant_usage(conversation_id,message_id,operation,model,input_tokens,
                                   output_tokens,reasoning_tokens,latency_ms,searches,failure)
                            values (?,?,?,?,?,?,?,?,?,?)
                            """)
                    .param(id)
                    .param(turn)
                    .param(u.operation().name())
                    .param(u.model())
                    .param(u.inputTokens())
                    .param(u.outputTokens())
                    .param(u.reasoningTokens())
                    .param((int) Math.min(u.latencyMs(), Integer.MAX_VALUE))
                    .param(u.searches())
                    .param(u.failure() == null ? null : u.failure().name())
                    .update();
    }

    public List<UsageRow> usage(UUID owner, UUID id) {
        owned(owner, id, false);
        return db.sql(
                        """
                        select u.message_id, case when m.status='pending' and m.expires_at<=now()
                               then 'failed' else m.status end, u.created_at, u.operation, u.model,
                               u.input_tokens, u.output_tokens, u.reasoning_tokens, u.latency_ms,
                               u.searches, u.failure
                        from assistant_usage u left join assistant_messages m on m.id=u.message_id
                        where u.conversation_id=? order by u.id
                        """)
                .param(id)
                .query(
                        (r, i) ->
                                new UsageRow(
                                        r.getObject(1, Long.class),
                                        r.getString(2),
                                        r.getObject(3, OffsetDateTime.class),
                                        new UsageMeter.Usage(
                                                AiProvider.Operation.valueOf(r.getString(4)),
                                                r.getString(5),
                                                r.getObject(6, Integer.class),
                                                r.getObject(7, Integer.class),
                                                r.getObject(8, Integer.class),
                                                r.getLong(9),
                                                r.getInt(10),
                                                r.getString(11) == null
                                                        ? null
                                                        : UsageMeter.Failure.valueOf(
                                                                r.getString(11)))))
                .list();
    }
}
