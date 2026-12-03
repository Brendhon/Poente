package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.port.TripShareRepository;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcTripShareRepository implements TripShareRepository {
    private final JdbcClient db;

    public JdbcTripShareRepository(JdbcClient db) {
        this.db = db;
    }

    @Override
    public Optional<Link> findByTrip(UUID tripId) {
        return db.sql("select token, include_costs, traveler_visibility from trip_shares where trip_id = ?")
                .param(tripId).query(JdbcTripShareRepository::link).optional();
    }

    @Override
    public Optional<Access> findAccess(String token) {
        return db.sql("""
                select s.trip_id, t.owner_user_id, s.include_costs, s.traveler_visibility
                from trip_shares s join trips t on t.id = s.trip_id
                where s.token = ?
                """)
                .param(token)
                .query((row, i) -> new Access(row.getObject("trip_id", UUID.class),
                        row.getObject("owner_user_id", UUID.class), row.getBoolean("include_costs"),
                        TravelerVisibility.valueOf(row.getString("traveler_visibility"))))
                .optional();
    }

    @Override
    public Link enable(UUID tripId, Link link) {
        return db.sql("""
                insert into trip_shares (trip_id, token, include_costs, traveler_visibility) values (?, ?, ?, ?)
                on conflict (trip_id) do update set include_costs = excluded.include_costs,
                    traveler_visibility = excluded.traveler_visibility
                returning token, include_costs, traveler_visibility
                """)
                .params(tripId, link.token(), link.includeCosts(), link.travelerVisibility().name())
                .query(JdbcTripShareRepository::link).single();
    }

    @Override
    public void revoke(UUID tripId) {
        db.sql("delete from trip_shares where trip_id = ?").param(tripId).update();
    }

    private static Link link(ResultSet row, int rowNumber) throws SQLException {
        return new Link(row.getString("token"), row.getBoolean("include_costs"),
                TravelerVisibility.valueOf(row.getString("traveler_visibility")));
    }
}
