package com.poente.api.places.infrastructure.client;

import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceMoney;
import com.poente.api.places.domain.PlacePhoto;
import com.poente.api.places.domain.PlacePrediction;
import com.poente.api.places.domain.PlacePriceRange;
import com.poente.api.places.domain.PlaceSearchResult;
import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;

/** Wire models and normalization helpers for Google Places API v1 JSON payloads. */
final class GooglePlacesWireModels {

    private static final Pattern PHOTO_NAME =
            Pattern.compile("^places/[A-Za-z0-9._-]+/photos/[A-Za-z0-9._-]+$");

    private GooglePlacesWireModels() {}

    record AutocompleteWireResponse(List<SuggestionWire> suggestions) {}

    record SearchWireResponse(List<SearchPlaceWire> places) {}

    record SearchPlaceWire(String id, LocalizedTextWire displayName, String formattedAddress) {

        PlaceSearchResult toDomain() {
            String placeId = trimToNull(id);
            String name = displayName == null ? null : trimToNull(displayName.text());
            if (placeId == null || name == null) {
                return null;
            }
            return new PlaceSearchResult(placeId, name, trimToNull(formattedAddress));
        }
    }

    record SuggestionWire(PlacePredictionWire placePrediction) {}

    record PlacePredictionWire(
            String placeId,
            FormattableTextWire text,
            StructuredFormatWire structuredFormat,
            List<String> types) {

        PlacePrediction toDomain() {
            if (placeId == null || placeId.isBlank()) {
                return null;
            }
            String fullText = text == null ? null : trimToNull(text.text());
            String mainText = structuredFormat == null || structuredFormat.mainText() == null
                    ? null
                    : trimToNull(structuredFormat.mainText().text());
            String secondaryText = structuredFormat == null || structuredFormat.secondaryText() == null
                    ? null
                    : trimToNull(structuredFormat.secondaryText().text());
            if (mainText == null && fullText == null) {
                return null;
            }
            String resolvedMain = mainText != null ? mainText : fullText;
            String resolvedText = fullText != null ? fullText : resolvedMain;
            return new PlacePrediction(placeId.trim(), resolvedText, resolvedMain, secondaryText, types);
        }
    }

    record StructuredFormatWire(FormattableTextWire mainText, FormattableTextWire secondaryText) {}

    record FormattableTextWire(String text) {}

    record PlaceDetailsWireResponse(
            String id,
            LocalizedTextWire displayName,
            String formattedAddress,
            LatLngWire location,
            String primaryType,
            List<String> types,
            Double rating,
            Integer userRatingCount,
            OpeningHoursWire regularOpeningHours,
            String priceLevel,
            PriceRangeWire priceRange,
            String websiteUri,
            String internationalPhoneNumber,
            String googleMapsUri,
            List<PhotoWire> photos) {

        Place toDomain(String fallbackPlaceId) {
            String resolvedId = trimToNull(id) != null ? id.trim() : fallbackPlaceId;
            String resolvedName = displayName == null ? null : trimToNull(displayName.text());
            if (resolvedId == null || resolvedName == null) {
                return null;
            }
            Double latitude = location == null ? null : location.latitude();
            Double longitude = location == null ? null : location.longitude();
            List<String> weekdayDescriptions = regularOpeningHours == null || regularOpeningHours.weekdayDescriptions() == null
                    ? List.of()
                    : regularOpeningHours.weekdayDescriptions().stream()
                            .filter(Objects::nonNull)
                            .map(String::trim)
                            .filter(s -> !s.isEmpty())
                            .toList();
            return new Place(
                    resolvedId,
                    resolvedName,
                    trimToNull(formattedAddress),
                    latitude,
                    longitude,
                    trimToNull(primaryType),
                    types == null ? List.of() : types,
                    rating,
                    userRatingCount,
                    weekdayDescriptions,
                    trimToNull(priceLevel),
                    priceRange == null ? null : priceRange.toDomain(),
                    trimToNull(websiteUri),
                    trimToNull(internationalPhoneNumber),
                    trimToNull(googleMapsUri),
                    photos == null
                            ? List.of()
                            : photos.stream()
                                    .filter(Objects::nonNull)
                                    .map(PhotoWire::toDomain)
                                    .filter(Objects::nonNull)
                                    .limit(PlacePhoto.LIMIT)
                                    .toList());
        }
    }

    record PhotoWire(
            String name, Integer widthPx, Integer heightPx, List<AuthorAttributionWire> authorAttributions) {

        PlacePhoto toDomain() {
            String resolvedName = trimToNull(name);
            // The name becomes a request path, so anything but the documented shape is dropped.
            if (resolvedName == null || !PHOTO_NAME.matcher(resolvedName).matches()) {
                return null;
            }
            List<PlacePhoto.Author> authors = authorAttributions == null
                    ? List.of()
                    : authorAttributions.stream()
                            .filter(Objects::nonNull)
                            .filter(author -> trimToNull(author.displayName()) != null)
                            .map(author -> new PlacePhoto.Author(
                                    author.displayName().trim(), trimToNull(author.uri())))
                            .toList();
            return new PlacePhoto(resolvedName, widthPx, heightPx, authors);
        }
    }

    record AuthorAttributionWire(String displayName, String uri) {}

    record PhotoMediaWire(String name, String photoUri) {}

    record LocalizedTextWire(String text, String languageCode) {}

    record LatLngWire(Double latitude, Double longitude) {}

    record OpeningHoursWire(List<String> weekdayDescriptions) {}

    record PriceRangeWire(MoneyWire startPrice, MoneyWire endPrice) {

        PlacePriceRange toDomain() {
            PlaceMoney start = startPrice == null ? null : startPrice.toDomain();
            PlaceMoney end = endPrice == null ? null : endPrice.toDomain();
            if (start == null && end == null) {
                return null;
            }
            return new PlacePriceRange(start, end);
        }
    }

    record MoneyWire(String currencyCode, String units, Integer nanos) {

        PlaceMoney toDomain() {
            String normalizedCurrency = trimToNull(currencyCode);
            if (normalizedCurrency == null) {
                return null;
            }
            long parsedUnits = 0L;
            if (units != null && !units.isBlank()) {
                try {
                    parsedUnits = Long.parseLong(units.trim());
                } catch (NumberFormatException ex) {
                    return null;
                }
            }
            int resolvedNanos = nanos == null ? 0 : nanos;
            BigDecimal amount = BigDecimal.valueOf(parsedUnits)
                    .add(BigDecimal.valueOf(resolvedNanos, 9))
                    .stripTrailingZeros();
            if (amount.scale() < 0) {
                amount = amount.setScale(0);
            }
            return new PlaceMoney(normalizedCurrency, amount);
        }
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
