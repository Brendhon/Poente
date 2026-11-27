package com.poente.api.auth.infrastructure.web;

import com.poente.api.auth.domain.AuthUserNotFoundException;
import com.poente.api.auth.domain.InvalidGoogleTokenException;
import com.poente.api.auth.domain.UserProfileValidationException;
import com.poente.api.shared.web.ApiErrorResponse;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(basePackages = "com.poente.api.auth.infrastructure.web")
public class AuthExceptionHandler {

    @ExceptionHandler(InvalidGoogleTokenException.class)
    public ResponseEntity<ApiErrorResponse> handleInvalidGoogleToken(InvalidGoogleTokenException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(new ApiErrorResponse(
                        "Unauthorized",
                        "INVALID_GOOGLE_TOKEN",
                        "Google ID token is invalid or expired"));
    }

    @ExceptionHandler(AuthUserNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleAuthUserNotFound(AuthUserNotFoundException ex) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(new ApiErrorResponse("Unauthorized", "UNAUTHORIZED", "Authentication required"));
    }

    @ExceptionHandler(UserProfileValidationException.class)
    public ResponseEntity<ApiErrorResponse> handleUserProfileValidation(UserProfileValidationException ex) {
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

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> handleUnreadableBody(HttpMessageNotReadableException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new ApiErrorResponse("Bad Request", "INVALID_REQUEST", "Malformed request payload"));
    }
}
