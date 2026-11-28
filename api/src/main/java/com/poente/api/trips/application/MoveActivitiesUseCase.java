package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityNotFoundException;
import com.poente.api.trips.domain.InvalidActivityException;
import com.poente.api.trips.domain.ItineraryDay;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripItinerary;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MoveActivitiesUseCase {
    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;
    private final Clock clock;

    public MoveActivitiesUseCase(
            TripRepository tripRepository, ActivityRepository activityRepository, Clock clock) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
        this.clock = clock;
    }

    public record Selection(LocalDate sourceDate, LocalDate destinationDate, List<UUID> activityIds) {}

    public record Preview(String token, ItineraryDay destinationDay) {}

    private record Move(Preview preview, List<Activity> selected) {}

    public enum ConflictReason {
        ACTIVITY_MOVE_PREVIEW_STALE,
        ACTIVITY_MOVE_OVERLAPS_NOT_ACCEPTED
    }

    public static final class MoveConflictException extends RuntimeException {
        private final ConflictReason reason;

        public MoveConflictException(ConflictReason reason, String message) {
            super(message);
            this.reason = reason;
        }

        public ConflictReason reason() {
            return reason;
        }
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ, noRollbackFor = {ActivityNotFoundException.class, InvalidActivityException.class})
    public Preview preview(AuthPrincipal principal, UUID tripId, Selection selection) {
        Trip trip = tripRepository
                .findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        return prepare(trip, selection, null).preview();
    }

    @Transactional
    public List<Activity> confirm(
            AuthPrincipal principal, UUID tripId, Selection selection, String previewToken, boolean acceptOverlaps) {
        Trip trip = tripRepository
                .findByIdAndOwnerForUpdate(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Move move = prepare(trip, selection, previewToken);
        var selectedIds = new HashSet<>(selection.activityIds());
        if (!acceptOverlaps && move.preview().destinationDay().timedItems().stream()
                .anyMatch(item -> selectedIds.contains(item.activity().id()) && item.hasTimeConflict())) {
            throw new MoveConflictException(
                    ConflictReason.ACTIVITY_MOVE_OVERLAPS_NOT_ACCEPTED, "Accept the previewed overlaps before moving");
        }

        Instant now = clock.instant();
        return move.selected().stream()
                .map(activity -> reschedule(activity, selection.destinationDate(), now))
                .map(activityRepository::save)
                .toList();
    }

    private Move prepare(Trip trip, Selection selection, String expectedToken) {
        LocalDate source = selection.sourceDate();
        LocalDate destination = selection.destinationDate();
        List<UUID> ids = selection.activityIds().stream().sorted().toList();
        if (source.equals(destination) || ids.isEmpty() || new HashSet<>(ids).size() != ids.size()) {
            throw new InvalidActivityException("Select distinct activities and a different destination date");
        }

        List<Activity> activities = activityRepository.findAllByTripId(trip.id());
        var byId = activities.stream().collect(Collectors.toMap(Activity::id, Function.identity()));
        List<Activity> destinationActivities = activities.stream()
                .filter(activity -> activity.coversDate(destination))
                .toList();

        String token = token(trip, source, destination, ids, byId, destinationActivities);
        if (expectedToken != null && !expectedToken.equals(token)) {
            throw new MoveConflictException(
                    ConflictReason.ACTIVITY_MOVE_PREVIEW_STALE, "The itinerary changed after the move preview");
        }

        if (source.isBefore(trip.startDate()) || source.isAfter(trip.endDate())
                || destination.isBefore(trip.startDate()) || destination.isAfter(trip.endDate())) {
            throw new InvalidActivityException("Move dates must stay within the trip range");
        }
        List<Activity> selected = ids.stream()
                .map(id -> {
                    Activity activity = byId.get(id);
                    if (activity == null) {
                        throw new ActivityNotFoundException(id);
                    }
                    if (activity.isBannerItem() || !activity.startDate().equals(source)) {
                        throw new InvalidActivityException("Only single-day non-accommodation activities on the source date can move");
                    }
                    return activity;
                })
                .toList();

        int dayNumber = Math.toIntExact(ChronoUnit.DAYS.between(trip.startDate(), destination) + 1);
        List<Activity> simulated = new ArrayList<>(destinationActivities);
        selected.forEach(activity -> simulated.add(reschedule(activity, destination, activity.updatedAt())));
        return new Move(new Preview(token, TripItinerary.buildDay(dayNumber, destination, simulated)), selected);
    }

    private static Activity reschedule(Activity activity, LocalDate destination, Instant updatedAt) {
        return activity.withDetails(
                activity.type(), activity.subType(), activity.title(), activity.place(),
                destination, destination, activity.startTime(), activity.endTime(), activity.notes(), updatedAt);
    }

    private static String token(
            Trip trip, LocalDate source, LocalDate destination, List<UUID> ids,
            Map<UUID, Activity> byId, List<Activity> destinationActivities) {
        StringBuilder snapshot = new StringBuilder()
                .append(trip.id()).append('/').append(trip.startDate()).append('/').append(trip.endDate())
                .append('/').append(source).append('/').append(destination);
        for (UUID id : ids) {
            Activity activity = byId.get(id);
            if (activity == null) {
                snapshot.append('/').append(id).append("@missing");
            } else {
                appendSnapshot(snapshot, activity);
            }
        }
        snapshot.append('|');
        destinationActivities.stream()
                .sorted(Comparator.comparing(Activity::id))
                .forEach(activity -> appendSnapshot(snapshot, activity));
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(snapshot.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static void appendSnapshot(StringBuilder snapshot, Activity activity) {
        snapshot.append('/').append(activity.id())
                .append('@').append(activity.updatedAt())
                .append('/').append(activity.type())
                .append('/').append(activity.startDate())
                .append('/').append(activity.endDate())
                .append('/').append(activity.startTime())
                .append('/').append(activity.endTime())
                .append('/').append(activity.title().length()).append(':').append(activity.title());
    }
}
