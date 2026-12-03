package com.poente.api.trips.application;

import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceMoney;
import com.poente.api.places.domain.PlaceNotFoundException;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.places.domain.PlaceTextSearchQuery;
import com.poente.api.places.domain.PlacesTimeoutException;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ActivityNotFoundException;
import com.poente.api.trips.domain.ActivityPlace;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.ActivityRepository;
import com.poente.api.trips.domain.port.TripRepository;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Lazily enriches an eligible activity that has no linked Google Place using text search and place
 * details, recording the attempt so unresolved or generic titles are not queried repeatedly.
 */
@Service
public class EnrichActivityPlaceUseCase {

    private static final Pattern DIACRITICS = Pattern.compile("\\p{M}+");
    private static final Pattern NON_ALNUM = Pattern.compile("[^\\p{Alnum}]+");
    private static final Set<String> STOP_WORDS = Set.of(
            "de", "da", "do", "das", "dos", "em", "no", "na", "nos", "nas", "ao", "aos", "para",
            "por", "com", "sem", "the", "and", "for", "in", "at", "on", "of", "to");
    private static final Set<String> GENERIC_WORDS = Set.of(
            "almoco", "almocar", "jantar", "cafe", "manha", "lanche", "refeicao", "comida",
            "check", "checkin", "checkout", "out", "hospedagem", "estadia", "hotel", "pousada",
            "hostel", "resort", "apartamento", "quarto", "restaurante", "bar", "bistro", "padaria",
            "passeio", "tour", "visita", "visitar", "conhecer", "tempo", "livre", "descanso",
            "descansar", "atividade", "lazer", "compras", "praia", "piscina", "centro", "cidade",
            "museu", "parque", "teatro", "cinema", "show", "reserva");

    private final TripRepository tripRepository;
    private final ActivityRepository activityRepository;
    private final SearchPlacesUseCase searchPlacesUseCase;
    private final GetPlaceDetailsUseCase getPlaceDetailsUseCase;
    private final Clock clock;

    public EnrichActivityPlaceUseCase(
            TripRepository tripRepository,
            ActivityRepository activityRepository,
            SearchPlacesUseCase searchPlacesUseCase,
            GetPlaceDetailsUseCase getPlaceDetailsUseCase,
            Clock clock) {
        this.tripRepository = tripRepository;
        this.activityRepository = activityRepository;
        this.searchPlacesUseCase = searchPlacesUseCase;
        this.getPlaceDetailsUseCase = getPlaceDetailsUseCase;
        this.clock = clock;
    }

    public Activity execute(AuthPrincipal principal, UUID tripId, UUID activityId) {
        Trip trip = tripRepository
                .findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
        Activity activity = activityRepository
                .findByIdAndTripId(activityId, tripId)
                .orElseThrow(() -> new ActivityNotFoundException(activityId));

        if (!activity.canEnrichPlace()) {
            return activity;
        }

        if (isGenericTitle(activity.title())) {
            return markAttempted(activity, Instant.now(clock));
        }

        String textQuery = buildTextQuery(activity.title(), trip);
        List<PlaceSearchResult> results;
        try {
            results = searchPlacesUseCase.searchText(
                    principal, new PlaceTextSearchQuery(textQuery, null, null));
        } catch (PlacesUnavailableException | PlacesTimeoutException unavailable) {
            return activity;
        }

        Optional<PlaceSearchResult> bestMatch = findBestConfidentMatch(activity.title(), results);
        if (bestMatch.isEmpty()) {
            return markAttempted(activity, Instant.now(clock));
        }

        Place details;
        try {
            details = getPlaceDetailsUseCase.execute(
                    principal, new PlaceDetailsQuery(bestMatch.get().placeId(), null));
        } catch (PlaceNotFoundException notFound) {
            return markAttempted(activity, Instant.now(clock));
        } catch (PlacesUnavailableException | PlacesTimeoutException unavailable) {
            return activity;
        }

        // Re-check before writing so a concurrent user edit that attached a place is preserved.
        Activity current = activityRepository
                .findByIdAndTripId(activityId, tripId)
                .orElseThrow(() -> new ActivityNotFoundException(activityId));
        if (!current.canEnrichPlace()) {
            return current;
        }

        ActivityPlace snapshot = snapshot(details);
        String inferredSubType = current.type().allowsSubType(details.primaryType())
                ? details.primaryType()
                : null;
        return activityRepository.save(
                current.withEnrichedPlace(snapshot, inferredSubType, Instant.now(clock)));
    }

    private Activity markAttempted(Activity activity, Instant attemptedAt) {
        Activity current = activityRepository
                .findByIdAndTripId(activity.id(), activity.tripId())
                .orElse(activity);
        if (!current.canEnrichPlace()) {
            return current;
        }
        return activityRepository.save(current.withPlaceLookupAttempted(attemptedAt));
    }

    static boolean isGenericTitle(String title) {
        String normalized = normalize(title);
        if (normalized.replace(" ", "").length() < 3) {
            return true;
        }
        Set<String> tokens = significantTokens(normalized);
        if (tokens.isEmpty()) {
            return true;
        }
        return tokens.stream().allMatch(GENERIC_WORDS::contains);
    }

    static String buildTextQuery(String title, Trip trip) {
        String base = title.strip();
        String normalizedTitle = normalize(base);
        StringBuilder query = new StringBuilder(base);

        if (!trip.destinations().isEmpty()) {
            String destination = trip.destinations().getFirst().strip();
            if (!destination.isEmpty() && !normalizedTitle.contains(normalize(destination))) {
                appendIfFits(query, destination);
            }
        }

        String country = trip.country().name().strip();
        if (!country.isEmpty() && !normalizedTitle.contains(normalize(country))) {
            appendIfFits(query, country);
        }

        if (query.length() > PlaceTextSearchQuery.MAX_QUERY_LENGTH) {
            return query.substring(0, PlaceTextSearchQuery.MAX_QUERY_LENGTH).strip();
        }
        return query.toString();
    }

    private static void appendIfFits(StringBuilder query, String segment) {
        if (query.length() + 2 + segment.length() <= PlaceTextSearchQuery.MAX_QUERY_LENGTH) {
            query.append(", ").append(segment);
        }
    }

    static Optional<PlaceSearchResult> findBestConfidentMatch(
            String activityTitle, List<PlaceSearchResult> candidates) {
        if (candidates == null || candidates.isEmpty()) {
            return Optional.empty();
        }
        String normTitle = normalize(activityTitle);
        Set<String> titleTokens = significantTokens(normTitle);
        Set<String> distinctiveTitle = distinctiveTokens(titleTokens);

        return candidates.stream()
                .filter(candidate -> candidate != null && candidate.displayName() != null)
                .map(candidate -> new ScoredCandidate(
                        candidate, scoreCandidate(normTitle, titleTokens, distinctiveTitle, candidate.displayName())))
                .filter(scored -> scored.score() > 0)
                .max(Comparator.comparingInt(ScoredCandidate::score))
                .map(ScoredCandidate::result);
    }

    private static int scoreCandidate(
            String normTitle,
            Set<String> titleTokens,
            Set<String> distinctiveTitle,
            String displayName) {
        String normCandidate = normalize(displayName);
        if (normCandidate.isEmpty()) {
            return 0;
        }
        boolean substringMatch = (normTitle.length() >= 4 && normCandidate.contains(normTitle))
                || (normCandidate.length() >= 4 && normTitle.contains(normCandidate));

        Set<String> candidateTokens = significantTokens(normCandidate);
        Set<String> distinctiveCandidate = distinctiveTokens(candidateTokens);

        if (distinctiveTitle.isEmpty() || distinctiveCandidate.isEmpty()) {
            return substringMatch ? 100 : 0;
        }

        long sharedDistinctive = distinctiveTitle.stream()
                .filter(distinctiveCandidate::contains)
                .count();
        if (sharedDistinctive == 0) {
            return 0;
        }

        int minDistinctiveSize = Math.min(distinctiveTitle.size(), distinctiveCandidate.size());
        boolean enoughOverlap = sharedDistinctive * 2L >= minDistinctiveSize;
        if (!substringMatch && !enoughOverlap) {
            return 0;
        }

        int sharedAll = (int) titleTokens.stream().filter(candidateTokens::contains).count();
        return (substringMatch ? 100 : 0) + (int) (sharedDistinctive * 20) + sharedAll;
    }

    private static String normalize(String raw) {
        if (raw == null) {
            return "";
        }
        String decomposed = Normalizer.normalize(raw, Normalizer.Form.NFD);
        String withoutAccents = DIACRITICS.matcher(decomposed).replaceAll("");
        return NON_ALNUM.matcher(withoutAccents.toLowerCase(Locale.ROOT))
                .replaceAll(" ")
                .strip();
    }

    private static Set<String> significantTokens(String normalized) {
        if (normalized.isEmpty()) {
            return Set.of();
        }
        return Arrays.stream(normalized.split(" "))
                .filter(token -> token.length() >= 2 && !STOP_WORDS.contains(token))
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private static Set<String> distinctiveTokens(Set<String> tokens) {
        return tokens.stream()
                .filter(token -> !GENERIC_WORDS.contains(token))
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private static ActivityPlace snapshot(Place place) {
        var range = place.priceRange();
        return new ActivityPlace(
                place.placeId(),
                place.displayName(),
                place.formattedAddress(),
                place.latitude(),
                place.longitude(),
                place.primaryType(),
                place.types(),
                place.rating(),
                place.userRatingCount(),
                place.weekdayDescriptions(),
                place.priceLevel(),
                range == null
                        ? null
                        : new ActivityPlace.PriceRange(money(range.startPrice()), money(range.endPrice())),
                place.websiteUri(),
                place.internationalPhoneNumber(),
                place.googleMapsUri(),
                null);
    }

    private static ActivityPlace.Money money(PlaceMoney money) {
        return money == null ? null : new ActivityPlace.Money(money.currencyCode(), money.amount());
    }

    private record ScoredCandidate(PlaceSearchResult result, int score) {}
}
