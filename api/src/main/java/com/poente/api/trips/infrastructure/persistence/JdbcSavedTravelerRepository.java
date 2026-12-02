package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.port.SavedTravelerRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.SqlArrayValue;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcSavedTravelerRepository implements SavedTravelerRepository {
    private final JdbcClient db;

    public JdbcSavedTravelerRepository(JdbcClient db) {
        this.db = db;
    }

    @Override
    public Page<Saved> list(UUID owner, int page, int size) {
        var items = db.sql("""
                select * from saved_travelers where owner_user_id = ?
                order by lower(name), id limit ? offset ?
                """)
                .params(owner, size, (long) page * size)
                .query((row, i) -> new Saved(row.getObject("id", UUID.class), JdbcTripTravelerRepository.details(row)))
                .list();
        long total = db.sql("select count(*) from saved_travelers where owner_user_id = ?")
                .param(owner).query(Long.class).single();
        return new Page<>(items, total, page, size);
    }

    @Override
    public Map<UUID, Saved> find(UUID owner, List<UUID> ids) {
        if (ids.isEmpty()) return Map.of();
        return db.sql("select * from saved_travelers where owner_user_id = :owner and id in (:ids)")
                .param("owner", owner).param("ids", ids)
                .query((row, i) -> new Saved(row.getObject("id", UUID.class), JdbcTripTravelerRepository.details(row)))
                .list().stream().collect(Collectors.toMap(Saved::id, Function.identity()));
    }

    @Override
    public Optional<Saved> findForUpdate(UUID owner, UUID id) {
        return db.sql("select * from saved_travelers where owner_user_id = ? and id = ? for update")
                .params(owner, id).query((row, i) -> new Saved(id, JdbcTripTravelerRepository.details(row))).optional();
    }

    @Override
    public void insert(UUID owner, Saved saved) {
        var fields = saved.details();
        db.sql("""
                insert into saved_travelers
                (name, age_group, notes, preferred_pace, mobility_accessibility, travel_interests, owner_user_id, id)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                """)
                .params(fields.name(), fields.ageGroup(), fields.notes(), fields.preferredPace(),
                        fields.mobilityAccessibility(), new SqlArrayValue("text", fields.travelInterests().toArray()),
                        owner, saved.id())
                .update();
    }

    @Override
    public boolean update(UUID owner, Saved saved) {
        var fields = saved.details();
        return db.sql("""
                update saved_travelers set name = ?, age_group = ?, notes = ?, preferred_pace = ?,
                mobility_accessibility = ?, travel_interests = ? where owner_user_id = ? and id = ?
                """)
                .params(fields.name(), fields.ageGroup(), fields.notes(), fields.preferredPace(),
                        fields.mobilityAccessibility(), new SqlArrayValue("text", fields.travelInterests().toArray()),
                        owner, saved.id())
                .update() > 0;
    }

    @Override
    public boolean delete(UUID owner, UUID id) {
        return db.sql("delete from saved_travelers where owner_user_id = ? and id = ?")
                .params(owner, id).update() > 0;
    }

    @Override
    public Page<Source> sources(UUID owner, LocalDate today, String query, int page, int size) {
        String scope = """
                from trips t where t.owner_user_id = :owner and t.end_date < :today
                and strpos(lower(t.name), lower(:query)) > 0
                and exists (select 1 from trip_travelers v where v.trip_id = t.id)
                """;
        var items = db.sql("select t.id, t.name, t.start_date, t.end_date " + scope
                        + " order by t.end_date desc, t.id limit :size offset :offset")
                .param("owner", owner).param("today", today).param("query", query)
                .param("size", size).param("offset", (long) page * size)
                .query((row, i) -> new Source(row.getObject("id", UUID.class), row.getString("name"),
                        row.getObject("start_date", LocalDate.class), row.getObject("end_date", LocalDate.class)))
                .list();
        long total = db.sql("select count(*) " + scope)
                .param("owner", owner).param("today", today).param("query", query).query(Long.class).single();
        return new Page<>(items, total, page, size);
    }
}
