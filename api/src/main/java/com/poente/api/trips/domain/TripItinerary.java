package com.poente.api.trips.domain;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Day-grouped trip itinerary assembling banners, untimed items, chronological schedule, and time conflicts. */
public record TripItinerary(
        UUID tripId,
        LocalDate startDate,
        LocalDate endDate,
        List<ItineraryDay> days,
        TripBudget budget,
        List<TripExpense> expenses) {

    private static final Comparator<Activity> BANNER_ORDER = Comparator.comparing(Activity::startDate)
            .thenComparing(Activity::endDate)
            .thenComparing(Activity::startTime, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Activity::createdAt)
            .thenComparing(Activity::id);

    private static final Comparator<Activity> UNTIMED_ORDER =
            Comparator.comparing(Activity::createdAt).thenComparing(Activity::id);

    private static final Comparator<Activity> TIMED_ORDER = Comparator.comparing(Activity::startTime)
            .thenComparing(Activity::endTime, Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Activity::createdAt)
            .thenComparing(Activity::id);

    public static TripItinerary assemble(Trip trip, List<Activity> activities, int namedTravelerCount) {
        return assemble(trip, activities, List.of(), namedTravelerCount);
    }

    public static TripItinerary assemble(
            Trip trip, List<Activity> activities, List<TripExpense> expenses, int namedTravelerCount) {
        List<ItineraryDay> days = new ArrayList<>();
        LocalDate cursor = trip.startDate();
        int dayNumber = 1;
        while (!cursor.isAfter(trip.endDate())) {
            days.add(buildDay(dayNumber, cursor, activities));
            cursor = cursor.plusDays(1);
            dayNumber++;
        }
        return new TripItinerary(
                trip.id(),
                trip.startDate(),
                trip.endDate(),
                List.copyOf(days),
                TripBudget.calculate(trip, activities, expenses, namedTravelerCount),
                List.copyOf(expenses));
    }

    public static ItineraryDay buildDay(int dayNumber, LocalDate date, List<Activity> activities) {
        List<Activity> banners = activities.stream()
                .filter(activity -> activity.isBannerItem() && activity.coversDate(date))
                .sorted(BANNER_ORDER)
                .toList();

        List<Activity> singleDayNonAccommodation = activities.stream()
                .filter(activity -> !activity.isBannerItem() && activity.startDate().equals(date))
                .toList();

        List<Activity> untimedItems = singleDayNonAccommodation.stream()
                .filter(activity -> activity.startTime() == null)
                .sorted(UNTIMED_ORDER)
                .toList();

        List<Activity> rawTimed = singleDayNonAccommodation.stream()
                .filter(activity -> activity.startTime() != null)
                .sorted(TIMED_ORDER)
                .toList();

        List<ScheduledActivity> timedItems = scheduleWithConflicts(rawTimed);
        long dailyDurationMinutes = timedItems.stream()
                .mapToLong(ScheduledActivity::durationMinutes)
                .sum();
        boolean hasTimeConflicts = timedItems.stream().anyMatch(ScheduledActivity::hasTimeConflict);

        return new ItineraryDay(
                dayNumber, date, dailyDurationMinutes, hasTimeConflicts, banners, untimedItems, timedItems);
    }

    private static List<ScheduledActivity> scheduleWithConflicts(List<Activity> sortedTimed) {
        Map<UUID, Set<UUID>> conflicts = new LinkedHashMap<>();
        for (Activity activity : sortedTimed) {
            conflicts.put(activity.id(), new LinkedHashSet<>());
        }

        for (int i = 0; i < sortedTimed.size(); i++) {
            Activity current = sortedTimed.get(i);
            for (int j = i + 1; j < sortedTimed.size(); j++) {
                Activity next = sortedTimed.get(j);
                boolean overlaps = current.endTime() != null
                        ? current.endTime().isAfter(next.startTime())
                        : current.startTime().equals(next.startTime());
                if (overlaps) {
                    conflicts.get(current.id()).add(next.id());
                    conflicts.get(next.id()).add(current.id());
                }
            }
        }

        return sortedTimed.stream()
                .map(activity -> {
                    List<UUID> conflictingIds = List.copyOf(conflicts.get(activity.id()));
                    return new ScheduledActivity(
                            activity, activity.durationMinutes(), !conflictingIds.isEmpty(), conflictingIds);
                })
                .toList();
    }
}
