package com.poente.api.places.domain;

import com.poente.api.shared.i18n.SupportedLocale;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.regex.Pattern;

/** Validated query parameters for Google Places v1 autocomplete. */
public record PlaceAutocompleteQuery(
        String input, GeoCircle locationBias, List<String> includedPrimaryTypes, String sessionToken, SupportedLocale locale) {

    public static final int MAX_INPUT_LENGTH = 200;
    public static final int MAX_PRIMARY_TYPES = 5;
    public static final int MAX_SESSION_TOKEN_LENGTH = 128;

    private static final Pattern PRIMARY_TYPE_PATTERN = Pattern.compile("^[a-z0-9_()]{1,64}$");
    private static final Pattern SESSION_TOKEN_PATTERN = Pattern.compile("^[A-Za-z0-9._:-]+$");

    public PlaceAutocompleteQuery(String input, GeoCircle locationBias, List<String> includedPrimaryTypes, String sessionToken) {
        this(input, locationBias, includedPrimaryTypes, sessionToken, SupportedLocale.defaultLocale());
    }

    public PlaceAutocompleteQuery {
        Objects.requireNonNull(locale, "locale is required");
        if (input == null) {
            throw new InvalidPlaceQueryException("input is required");
        }
        String trimmedInput = input.trim();
        if (trimmedInput.isEmpty() || trimmedInput.length() > MAX_INPUT_LENGTH) {
            throw new InvalidPlaceQueryException("input must be between 1 and 200 characters");
        }
        input = trimmedInput;
        includedPrimaryTypes = normalizePrimaryTypes(includedPrimaryTypes);
        sessionToken = normalizeSessionToken(sessionToken);
    }

    private static List<String> normalizePrimaryTypes(List<String> rawTypes) {
        if (rawTypes == null || rawTypes.isEmpty()) {
            return List.of();
        }
        if (rawTypes.size() > MAX_PRIMARY_TYPES) {
            throw new InvalidPlaceQueryException("includedPrimaryTypes must contain at most 5 items");
        }
        List<String> normalized = new ArrayList<>(rawTypes.size());
        for (String rawType : rawTypes) {
            if (rawType == null) {
                throw new InvalidPlaceQueryException("includedPrimaryTypes entries must not be blank");
            }
            String trimmed = rawType.trim();
            if (!PRIMARY_TYPE_PATTERN.matcher(trimmed).matches()) {
                throw new InvalidPlaceQueryException("includedPrimaryTypes contains an invalid place type");
            }
            normalized.add(trimmed);
        }
        return List.copyOf(normalized);
    }

    static String normalizeSessionToken(String rawToken) {
        if (rawToken == null) {
            return null;
        }
        String trimmed = rawToken.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.length() > MAX_SESSION_TOKEN_LENGTH
                || !SESSION_TOKEN_PATTERN.matcher(trimmed).matches()) {
            throw new InvalidPlaceQueryException("sessionToken format is invalid");
        }
        return trimmed;
    }
}
