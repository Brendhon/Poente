package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.InvalidPlaceQueryException;
import com.poente.api.places.domain.PlaceNotFoundException;
import com.poente.api.places.domain.PlacesTimeoutException;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.shared.web.ApiErrorResponse;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(basePackages = "com.poente.api.places.infrastructure.web")
public class PlacesExceptionHandler {

    @ExceptionHandler(PlaceNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handlePlaceNotFound(PlaceNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiErrorResponse("Not Found", "PLACE_NOT_FOUND", "Place not found"));
    }

    @ExceptionHandler(InvalidPlaceQueryException.class)
    public ResponseEntity<ApiErrorResponse> handleInvalidQuery(InvalidPlaceQueryException ex) {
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
                .body(new ApiErrorResponse(
                        "Bad Request", "INVALID_REQUEST", "Malformed request payload or parameter"));
    }

    @ExceptionHandler(PlacesTimeoutException.class)
    public ResponseEntity<ApiErrorResponse> handleTimeout(PlacesTimeoutException ex) {
        return ResponseEntity.status(HttpStatus.GATEWAY_TIMEOUT)
                .body(new ApiErrorResponse(
                        "Gateway Timeout", "PLACES_TIMEOUT", "Upstream place search timed out"));
    }

    @ExceptionHandler(PlacesUnavailableException.class)
    public ResponseEntity<ApiErrorResponse> handleUnavailable(PlacesUnavailableException ex) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(new ApiErrorResponse(
                        "Service Unavailable",
                        "PLACES_UNAVAILABLE",
                        "Place search service is currently unavailable"));
    }
}
