package com.poente.api.trips.infrastructure.persistence;

import com.poente.api.trips.domain.ActivityType;
import com.poente.api.trips.domain.TripExpense;
import com.poente.api.trips.domain.port.TripExpenseRepository;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcTripExpenseRepository implements TripExpenseRepository {

    private final JdbcClient db;

    public JdbcTripExpenseRepository(JdbcClient db) {
        this.db = db;
    }

    @Override
    public List<TripExpense> findAllByTripId(UUID tripId) {
        return db.sql("select * from trip_expenses where trip_id = ? order by created_at, id")
                .param(tripId)
                .query(JdbcTripExpenseRepository::map)
                .list();
    }

    @Override
    public Optional<TripExpense> findByIdAndTripId(UUID expenseId, UUID tripId) {
        return db.sql("select * from trip_expenses where trip_id = ? and id = ?")
                .params(tripId, expenseId)
                .query(JdbcTripExpenseRepository::map)
                .optional();
    }

    @Override
    public boolean hasRecordedCosts(UUID tripId) {
        return db.sql("select exists(select 1 from trip_expenses where trip_id = ?)")
                .param(tripId)
                .query(Boolean.class)
                .single();
    }

    @Override
    public void insert(TripExpense expense) {
        db.sql("insert into trip_expenses (id, trip_id, title, category, cost_amount, notes, created_at, updated_at) "
                        + "values (?, ?, ?, ?, ?, ?, ?, ?)")
                .param(expense.id())
                .param(expense.tripId())
                .param(expense.title())
                .param(expense.category().wireValue())
                .param(expense.costAmount())
                .param(expense.notes())
                .param(expense.createdAt().atOffset(ZoneOffset.UTC))
                .param(expense.updatedAt().atOffset(ZoneOffset.UTC))
                .update();
    }

    @Override
    public void update(TripExpense expense) {
        db.sql("update trip_expenses set title = ?, category = ?, cost_amount = ?, notes = ?, updated_at = ? "
                        + "where trip_id = ? and id = ?")
                .param(expense.title())
                .param(expense.category().wireValue())
                .param(expense.costAmount())
                .param(expense.notes())
                .param(expense.updatedAt().atOffset(ZoneOffset.UTC))
                .param(expense.tripId())
                .param(expense.id())
                .update();
    }

    @Override
    public boolean delete(UUID tripId, UUID expenseId) {
        return db.sql("delete from trip_expenses where trip_id = ? and id = ?")
                .params(tripId, expenseId)
                .update() > 0;
    }

    private static TripExpense map(ResultSet row, int rowNumber) throws SQLException {
        return new TripExpense(
                row.getObject("id", UUID.class),
                row.getObject("trip_id", UUID.class),
                row.getString("title"),
                ActivityType.fromWire(row.getString("category")),
                row.getBigDecimal("cost_amount").stripTrailingZeros(),
                row.getString("notes"),
                row.getObject("created_at", OffsetDateTime.class).toInstant(),
                row.getObject("updated_at", OffsetDateTime.class).toInstant());
    }
}
