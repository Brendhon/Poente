package com.poente.api.trips.domain;

import java.text.Normalizer;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/** Ranks the places of an owner's other trips so one can be reused in the current trip. */
public final class PreviousPlaces {

    public static final int LIMIT = 20;

    /** How closely the source trip's destination matches the current trip. */
    public enum Match {
        DESTINATION,
        COUNTRY,
        OTHER
    }

    /** A placed activity from another trip of the same owner. */
    public record Source(
            ActivityPlace place, String tripName, String countryCode, List<String> destinations, Instant usedAt) {}

    /** A reusable place; its opening hours are dated when they came from the earlier lookup. */
    public record PreviousPlace(ActivityPlace place, String tripName, Match match) {}

    private PreviousPlaces() {}

    /**
     * Keeps one entry per place: the best destination match, then the latest use. Opening hours
     * without a lookup date take the day the source activity was last saved.
     */
    public static List<PreviousPlace> rank(Trip current, List<Source> sources) {
        Set<String> currentDestinations = normalized(current.destinations());
        Set<String> seen = new HashSet<>();
        return sources.stream()
                .map(source -> new Ranked(source, match(current, currentDestinations, source)))
                .sorted(Comparator.comparing(Ranked::match)
                        .thenComparing(ranked -> ranked.source().usedAt(), Comparator.reverseOrder()))
                .filter(ranked -> seen.add(ranked.source().place().placeId()))
                .limit(LIMIT)
                .map(ranked -> new PreviousPlace(
                        ranked.source()
                                .place()
                                .withOpeningHoursAsOf(LocalDate.ofInstant(ranked.source().usedAt(), ZoneOffset.UTC)),
                        ranked.source().tripName(),
                        ranked.match()))
                .toList();
    }

    private record Ranked(Source source, Match match) {}

    private static Match match(Trip current, Set<String> currentDestinations, Source source) {
        if (normalized(source.destinations()).stream().anyMatch(currentDestinations::contains)) {
            return Match.DESTINATION;
        }
        return current.country().code().equals(source.countryCode()) ? Match.COUNTRY : Match.OTHER;
    }

    private static Set<String> normalized(List<String> destinations) {
        return destinations.stream()
                .map(destination -> Normalizer.normalize(destination, Normalizer.Form.NFD)
                        .replaceAll("\\p{M}", "")
                        .strip()
                        .toLowerCase(Locale.ROOT))
                .filter(destination -> !destination.isEmpty())
                .collect(Collectors.toSet());
    }
}
