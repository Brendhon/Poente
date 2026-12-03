package com.poente.api.trips.infrastructure.web;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.TripExpensesUseCase;
import com.poente.api.trips.domain.TripExpense;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
@RequestMapping("/trips/{tripId}/expenses")
@Tag(name = "Trips", description = "Trips owned by the authenticated user")
public class TripExpenseController {

    private final TripExpensesUseCase expenses;

    public TripExpenseController(TripExpensesUseCase expenses) {
        this.expenses = expenses;
    }

    @GetMapping
    @Operation(summary = "List general expenses of an owned trip")
    public List<TripExpenseResponse> listExpenses(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        return expenses.list(principal, tripId).stream()
                .map(TripExpenseResponse::from)
                .toList();
    }

    @PostMapping
    @Operation(summary = "Create a general expense in an owned trip")
    public ResponseEntity<TripExpenseResponse> createExpense(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @Valid @RequestBody TripExpenseRequest request) {
        TripExpense created = expenses.create(principal, tripId, request.toDetails());
        URI location = ServletUriComponentsBuilder.fromCurrentRequestUri()
                .path("/{expenseId}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(TripExpenseResponse.from(created));
    }

    @PutMapping("/{expenseId}")
    @Operation(summary = "Replace every editable field of a general trip expense")
    public TripExpenseResponse updateExpense(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @PathVariable UUID expenseId,
            @Valid @RequestBody TripExpenseRequest request) {
        return TripExpenseResponse.from(
                expenses.update(principal, tripId, expenseId, request.toDetails()));
    }

    @DeleteMapping("/{expenseId}")
    @Operation(summary = "Delete a general expense from an owned trip")
    public ResponseEntity<Void> deleteExpense(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID tripId,
            @PathVariable UUID expenseId) {
        expenses.delete(principal, tripId, expenseId);
        return ResponseEntity.noContent().build();
    }
}
