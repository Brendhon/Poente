package com.poente.api.trips.infrastructure.web;

import com.poente.api.shared.web.ApiErrorResponse;
import com.poente.api.trips.application.MoveActivitiesUseCase.MoveConflictException;
import com.poente.api.trips.domain.ActivityNotFoundException;
import com.poente.api.trips.domain.InvalidActivityException;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.InvalidTripExpenseException;
import com.poente.api.trips.domain.SavedTravelerNotFoundException;
import com.poente.api.trips.domain.TravelerNotFoundException;
import com.poente.api.trips.domain.TravelerReviewStaleException;
import com.poente.api.trips.domain.TripBudget.CurrencyLocked;
import com.poente.api.trips.domain.TripBudget.CurrencyMismatch;
import com.poente.api.trips.domain.TripDatesConflictWithActivitiesException;
import com.poente.api.trips.domain.TripExpenseNotFoundException;
import com.poente.api.trips.domain.TripNotFoundException;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(basePackages = "com.poente.api.trips.infrastructure.web")
public class TripsExceptionHandler {

    @ExceptionHandler(TripNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleTripNotFound(TripNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiErrorResponse("Not Found", "TRIP_NOT_FOUND", "Trip not found"));
    }

    @ExceptionHandler(ActivityNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleActivityNotFound(ActivityNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiErrorResponse("Not Found", "ACTIVITY_NOT_FOUND", "Activity not found"));
    }

    @ExceptionHandler(TripExpenseNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleTripExpenseNotFound(TripExpenseNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiErrorResponse("Not Found", "EXPENSE_NOT_FOUND", "Trip expense not found"));
    }

    @ExceptionHandler(TravelerNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleTravelerNotFound(TravelerNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiErrorResponse("Not Found", "TRAVELER_NOT_FOUND", "Traveler not found"));
    }

    @ExceptionHandler(SavedTravelerNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleSavedTravelerNotFound() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiErrorResponse("Not Found", "SAVED_TRAVELER_NOT_FOUND", "Saved traveler not found"));
    }

    @ExceptionHandler(TravelerReviewStaleException.class)
    public ResponseEntity<ApiErrorResponse> handleTravelerReviewStale() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiErrorResponse("Conflict", "TRAVELER_REVIEW_STALE", "Traveler details changed since review"));
    }

    @ExceptionHandler(TripDatesConflictWithActivitiesException.class)
    public ResponseEntity<ApiErrorResponse> handleTripDatesConflict(TripDatesConflictWithActivitiesException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiErrorResponse(
                        "Conflict",
                        "TRIP_DATES_CONFLICT_WITH_ACTIVITIES",
                        ex.getMessage(),
                        Map.of("affectedActivitiesCount", ex.affectedActivitiesCount())));
    }

    @ExceptionHandler(MoveConflictException.class)
    public ResponseEntity<ApiErrorResponse> handleMoveConflict(MoveConflictException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiErrorResponse("Conflict", ex.reason().name(), ex.getMessage()));
    }

    @ExceptionHandler(CurrencyLocked.class)
    public ResponseEntity<ApiErrorResponse> handleCurrencyLocked(CurrencyLocked ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiErrorResponse("Conflict", "TRIP_CURRENCY_LOCKED", ex.getMessage()));
    }

    @ExceptionHandler(CurrencyMismatch.class)
    public ResponseEntity<ApiErrorResponse> handleCurrencyMismatch(CurrencyMismatch ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiErrorResponse("Conflict", "ACTIVITY_COST_CURRENCY_MISMATCH", ex.getMessage()));
    }

    @ExceptionHandler({InvalidTripException.class, InvalidActivityException.class, InvalidTripExpenseException.class})
    public ResponseEntity<ApiErrorResponse> handleDomainValidation(RuntimeException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new ApiErrorResponse("Bad Request", "VALIDATION_ERROR", ex.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleValidationError(MethodArgumentNotValidException ex) {
        String details = ex.getBindingResult().getFieldErrors().stream()
                .map(error -> error.getField() + ": " + error.getDefaultMessage())
                .collect(Collectors.joining("; "));
        String message = details.isBlank() ? "Invalid request payload" : details;
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new ApiErrorResponse("Bad Request", "VALIDATION_ERROR", message));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ApiErrorResponse> handleInvalidRequest(Exception ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new ApiErrorResponse("Bad Request", "INVALID_REQUEST", "Malformed request payload or parameter"));
    }
}
