package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.TripTraveler;
import com.poente.api.trips.domain.port.TripTravelerRepository;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.SqlArrayValue;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcTripTravelerRepository implements TripTravelerRepository {

    private final JdbcClient db;

    public JdbcTripTravelerRepository(JdbcClient db) {
        this.db = db;
    }

    @Override
    public List<TripTraveler> findAll(UUID tripId) {
        return db.sql("select * from trip_travelers where trip_id = ? order by created_at, id")
                .param(tripId)
                .query(JdbcTripTravelerRepository::map)
                .list();
    }

    @Override
    public Optional<TripTraveler> find(UUID tripId, UUID travelerId) {
        return db.sql("select * from trip_travelers where trip_id = ? and id = ?")
                .params(tripId, travelerId)
                .query(JdbcTripTravelerRepository::map)
                .optional();
    }

    @Override
    public Map<UUID, Integer> countByTrip(List<UUID> tripIds) {
        if (tripIds.isEmpty()) return Map.of();
        return db.sql("select trip_id, count(*) from trip_travelers where trip_id in (:ids) group by trip_id")
                .param("ids", tripIds)
                .query(rs -> {
                    Map<UUID, Integer> counts = new HashMap<>();
                    while (rs.next()) counts.put(rs.getObject(1, UUID.class), rs.getInt(2));
                    return counts;
                });
    }

    @Override
    public void insert(TripTraveler traveler) {
        var details = traveler.details();
        db.sql("insert into trip_travelers (id, trip_id, name, age_group, notes, created_at, person_key, preferred_pace, mobility_accessibility, travel_interests) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
                .param(traveler.id())
                .param(traveler.tripId())
                .param(details.name())
                .param(details.ageGroup())
                .param(details.notes())
                .param(traveler.createdAt().atOffset(ZoneOffset.UTC))
                .param(traveler.personKey())
                .param(details.preferredPace())
                .param(details.mobilityAccessibility())
                .param(new SqlArrayValue("text", details.travelInterests().toArray()))
                .update();
    }

    @Override
    public void update(TripTraveler traveler) {
        var details = traveler.details();
        db.sql("update trip_travelers set name = ?, age_group = ?, notes = ?, preferred_pace = ?, mobility_accessibility = ?, travel_interests = ? where trip_id = ? and id = ?")
                .param(details.name())
                .param(details.ageGroup())
                .param(details.notes())
                .param(details.preferredPace())
                .param(details.mobilityAccessibility())
                .param(new SqlArrayValue("text", details.travelInterests().toArray()))
                .param(traveler.tripId())
                .param(traveler.id())
                .update();
    }

    @Override
    public boolean delete(UUID tripId, UUID travelerId) {
        return db.sql("delete from trip_travelers where trip_id = ? and id = ?")
                .params(tripId, travelerId)
                .update() > 0;
    }

    static TripTraveler.Details details(ResultSet row) throws SQLException {
        return new TripTraveler.Details(row.getString("name"), row.getString("age_group"), row.getString("notes"),
                row.getString("preferred_pace"), row.getString("mobility_accessibility"),
                List.of((String[]) row.getArray("travel_interests").getArray()));
    }

    private static TripTraveler map(ResultSet row, int rowNumber) throws SQLException {
        return new TripTraveler(
                row.getObject("id", UUID.class),
                row.getObject("trip_id", UUID.class),
                details(row),
                row.getObject("created_at", OffsetDateTime.class).toInstant(), row.getObject("person_key", UUID.class));
    }
}
