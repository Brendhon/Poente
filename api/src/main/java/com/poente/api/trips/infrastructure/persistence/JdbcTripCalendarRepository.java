package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.port.TripCalendarRepository;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcTripCalendarRepository implements TripCalendarRepository {
    private final JdbcClient db;

    public JdbcTripCalendarRepository(JdbcClient db) {
        this.db = db;
    }

    @Override
    public Optional<Settings> findByTrip(UUID tripId) {
        return db.sql("select generation, time_zone, time_zone_changed_at from trip_calendars where trip_id = ?")
                .param(tripId)
                .query((row, index) -> new Settings(row.getObject("generation", UUID.class),
                        ZoneId.of(row.getString("time_zone")),
                        row.getObject("time_zone_changed_at", OffsetDateTime.class).toInstant()))
                .optional();
    }

    @Override
    public Optional<Subscription> findByGeneration(UUID generation) {
        return db.sql("""
                select c.trip_id, t.name, c.time_zone, c.time_zone_changed_at
                from trip_calendars c join trips t on t.id = c.trip_id
                where c.generation = ?
                """)
                .param(generation)
                .query((row, index) -> new Subscription(row.getObject("trip_id", UUID.class),
                        row.getString("name"), ZoneId.of(row.getString("time_zone")),
                        row.getObject("time_zone_changed_at", OffsetDateTime.class).toInstant()))
                .optional();
    }

    @Override
    public void save(UUID tripId, Settings settings) {
        db.sql("""
                insert into trip_calendars (trip_id, generation, time_zone, time_zone_changed_at) values (?, ?, ?, ?)
                on conflict (trip_id) do update set generation = excluded.generation, time_zone = excluded.time_zone,
                    time_zone_changed_at = excluded.time_zone_changed_at
                """)
                .params(tripId, settings.generation(), settings.timeZone().getId(), settings.timeZoneChangedAt().atOffset(ZoneOffset.UTC))
                .update();
    }

    @Override
    public void delete(UUID tripId) {
        db.sql("delete from trip_calendars where trip_id = ?").param(tripId).update();
    }
}
