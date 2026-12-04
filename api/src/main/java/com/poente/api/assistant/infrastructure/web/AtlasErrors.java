package com.poente.api.assistant.infrastructure.web;

import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.shared.web.ApiErrorResponse;
import com.poente.api.trips.application.MoveActivitiesUseCase;
import com.poente.api.trips.domain.TravelerReviewStaleException;
import com.poente.api.trips.domain.TripDatesConflictWithActivitiesException;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(assignableTypes = {AtlasController.class, ProposalController.class})
public class AtlasErrors {
    @ExceptionHandler({
        IllegalArgumentException.class,
        MethodArgumentNotValidException.class
    })
    ResponseEntity<ApiErrorResponse> invalidFields() {
        return ResponseEntity.badRequest()
                .contentType(MediaType.APPLICATION_JSON)
                .body(
                        new ApiErrorResponse(
                                "Bad Request", "VALIDATION_ERROR", "Invalid message fields"));
    }

    @ExceptionHandler({
        HttpMessageNotReadableException.class,
        MethodArgumentTypeMismatchException.class
    })
    ResponseEntity<ApiErrorResponse> invalidRequest() {
        return ResponseEntity.badRequest()
                .contentType(MediaType.APPLICATION_JSON)
                .body(
                        new ApiErrorResponse(
                                "Bad Request",
                                "INVALID_REQUEST",
                                "Malformed request payload or parameter"));
    }

    @ExceptionHandler(
            MoveActivitiesUseCase.MoveConflictException.class)
    ResponseEntity<ApiErrorResponse> overlap(
            MoveActivitiesUseCase.MoveConflictException failure) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(
                        new ApiErrorResponse(
                                "Conflict",
                                failure.reason().name(),
                                "Revise os conflitos antes de confirmar."));
    }

    @ExceptionHandler(TripDatesConflictWithActivitiesException.class)
    ResponseEntity<ApiErrorResponse> tripDates() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(
                        new ApiErrorResponse(
                                "Conflict",
                                "TRIP_DATES_CONFLICT_WITH_ACTIVITIES",
                                "Há atividades fora das datas propostas."));
    }

    @ExceptionHandler(TravelerReviewStaleException.class)
    ResponseEntity<ApiErrorResponse> travelerReview() {
        return ResponseEntity.status(HttpStatus.CONFLICT)
                .body(new ApiErrorResponse("Conflict", "TRAVELER_REVIEW_STALE", "Traveler details changed since review"));
    }

    @ExceptionHandler(ConversationFailure.class)
    ResponseEntity<ApiErrorResponse> handle(ConversationFailure failure) {
        HttpStatus status =
                switch (failure.reason()) {
                    case NOT_FOUND -> HttpStatus.NOT_FOUND;
                    case CONFLICT -> HttpStatus.CONFLICT;
                    case PROVIDER_UNAVAILABLE -> HttpStatus.BAD_GATEWAY;
                };
        return ResponseEntity.status(status)
                .contentType(MediaType.APPLICATION_JSON)
                .body(
                        new ApiErrorResponse(
                                status.getReasonPhrase(),
                                "ATLAS_" + failure.reason().name(),
                                status.getReasonPhrase()));
    }
}
