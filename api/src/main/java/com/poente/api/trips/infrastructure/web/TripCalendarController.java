package com.poente.api.trips.infrastructure.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.shared.web.ApiErrorResponse;
import com.poente.api.trips.application.TripCalendarSubscriptionUseCase;
import com.poente.api.trips.application.TripCalendarSubscriptionUseCase.CalendarChangedException;
import com.poente.api.trips.application.TripCalendarSubscriptionUseCase.CalendarNotActiveException;
import com.poente.api.trips.application.TripCalendarSubscriptionUseCase.InvalidCalendarZoneException;
import com.poente.api.trips.domain.port.TripCalendarRepository.Settings;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Trips")
public class TripCalendarController {
    private static final Logger LOG = LoggerFactory.getLogger(TripCalendarController.class);
    private static final String SETTINGS_PATH = "/trips/{tripId}/calendar";
    private static final String FEED_PREFIX = "/calendar/";
    private static final String FEED_SUFFIX = ".ics";
    private static final String GENERATION_HEADER = "X-Trip-Calendar-Generation";
    private static final MediaType CALENDAR_TYPE = MediaType.parseMediaType("text/calendar; charset=UTF-8");
    private static final String HMAC = "HmacSHA256";
    private static final int TOKEN_LENGTH = 80;
    private static final Pattern TOKEN = Pattern.compile(
            "([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\\.([A-Za-z0-9_-]{43})");

    private final TripCalendarSubscriptionUseCase calendars;
    private final SecretKeySpec signingKey;

    public TripCalendarController(TripCalendarSubscriptionUseCase calendars,
            @Value("${app.calendar-feed-secret}") String secret) {
        this.calendars = calendars;
        byte[] key = secret.getBytes(StandardCharsets.UTF_8);
        if (secret.isBlank() || key.length < 32) {
            throw new IllegalArgumentException("app.calendar-feed-secret must be non-blank and at least 32 bytes");
        }
        this.signingKey = new SecretKeySpec(key, HMAC);
    }

    @GetMapping(SETTINGS_PATH)
    @Operation(summary = "Read an owned trip's calendar subscription settings")
    public ResponseEntity<Status> status(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(calendars.status(principal, tripId).map(this::active).orElse(new Status(false, null, null, null)));
    }

    @PutMapping(SETTINGS_PATH)
    @Operation(summary = "Enable a trip calendar or update its time zone")
    @ApiResponse(responseCode = "400", description = "Invalid IANA time zone")
    @ApiResponse(responseCode = "409", description = "The active calendar link has changed")
    public ResponseEntity<Status> configure(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @RequestHeader(name = GENERATION_HEADER, required = false) String expectedGeneration,
            @RequestBody Configuration request) {
        var settings = calendars.configure(principal, tripId, request.timeZone(), expectedGeneration);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(active(settings));
    }

    @PostMapping(SETTINGS_PATH + "/rotate")
    @Operation(summary = "Replace the current trip calendar link")
    @ApiResponse(responseCode = "409", description = "The calendar subscription is inactive or the link has changed")
    public ResponseEntity<Status> rotate(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @RequestHeader(name = GENERATION_HEADER, required = false) String expectedGeneration) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(active(calendars.rotate(principal, tripId, expectedGeneration)));
    }

    @DeleteMapping(SETTINGS_PATH)
    @Operation(summary = "Revoke the trip calendar link")
    @ApiResponse(responseCode = "204", description = "The calendar subscription is inactive")
    @ApiResponse(responseCode = "409", description = "The active calendar link has changed")
    public ResponseEntity<Void> revoke(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID tripId,
            @RequestHeader(name = GENERATION_HEADER, required = false) String expectedGeneration) {
        calendars.revoke(principal, tripId, expectedGeneration);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }

    @GetMapping(value = FEED_PREFIX + "{token}" + FEED_SUFFIX, produces = "text/calendar")
    @Operation(summary = "Read a trip calendar by subscription token")
    @ApiResponse(responseCode = "404", description = "The subscription token is invalid or inactive")
    public ResponseEntity<byte[]> read(@PathVariable String token,
            @RequestHeader(name = "User-Agent", defaultValue = "") String userAgent) {
        long started = System.nanoTime();
        String client = userAgent.toLowerCase(Locale.ROOT).contains("google") ? "google" : "other";
        try {
            var feed = verifiedGeneration(token).flatMap(calendars::read);
            if (feed.isEmpty()) {
                logRead(client, 404, started, 0);
                throw new FeedNotFoundException();
            }
            byte[] body = ICalendarWriter.write(feed.get());
            logRead(client, 200, started, body.length);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).contentType(CALENDAR_TYPE).body(body);
        } catch (FeedNotFoundException exception) {
            throw exception;
        } catch (RuntimeException exception) {
            logRead(client, 500, started, 0);
            throw exception;
        }
    }

    @ExceptionHandler(FeedNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> feedNotFound() {
        return error(404, "Not Found", "CALENDAR_FEED_NOT_FOUND", "Calendar feed not found");
    }

    @ExceptionHandler(InvalidCalendarZoneException.class)
    public ResponseEntity<ApiErrorResponse> invalidZone() {
        return error(400, "Bad Request", "INVALID_REQUEST", "An IANA time zone is required");
    }

    @ExceptionHandler(CalendarNotActiveException.class)
    public ResponseEntity<ApiErrorResponse> calendarNotActive() {
        return error(409, "Conflict", "CALENDAR_NOT_ACTIVE", "Trip calendar is inactive");
    }

    @ExceptionHandler(CalendarChangedException.class)
    public ResponseEntity<ApiErrorResponse> calendarChanged() {
        return error(409, "Conflict", "CALENDAR_CHANGED", "The active calendar link has changed");
    }

    private Status active(Settings settings) {
        String generation = settings.generation().toString();
        String signature = Base64.getUrlEncoder().withoutPadding().encodeToString(sign(generation));
        return new Status(true, settings.timeZone().getId(), FEED_PREFIX + generation + "." + signature + FEED_SUFFIX, generation);
    }

    private Optional<UUID> verifiedGeneration(String token) {
        if (token.length() != TOKEN_LENGTH) {
            return Optional.empty();
        }
        var matcher = TOKEN.matcher(token);
        if (!matcher.matches()) {
            return Optional.empty();
        }
        String generation = matcher.group(1);
        byte[] expected = Base64.getUrlEncoder().withoutPadding().encode(sign(generation));
        byte[] received = matcher.group(2).getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, received) ? Optional.of(UUID.fromString(generation)) : Optional.empty();
    }

    private byte[] sign(String generation) {
        try {
            Mac mac = Mac.getInstance(HMAC);
            mac.init(signingKey);
            return mac.doFinal(generation.getBytes(StandardCharsets.US_ASCII));
        } catch (GeneralSecurityException exception) {
            throw new IllegalStateException("Unable to sign calendar link", exception);
        }
    }

    private static ResponseEntity<ApiErrorResponse> error(int status, String error, String code, String message) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).contentType(MediaType.APPLICATION_JSON)
                .body(new ApiErrorResponse(error, code, message));
    }

    private static void logRead(String client, int status, long started, int bytes) {
        LOG.info("calendar_feed client={} status={} elapsed_ms={} feed_bytes={}", client, status,
                TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started), bytes);
    }

    public record Configuration(String timeZone) {}

    private static final class FeedNotFoundException extends RuntimeException {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Status(boolean active, String timeZone, String feedPath, String generation) {}
}
