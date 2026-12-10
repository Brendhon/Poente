package com.poente.api.shared.i18n;

import java.util.List;
import java.util.Locale;
import java.util.Optional;

/** Interface languages supported by Poente and resolution from account preference or HTTP headers. */
public enum SupportedLocale {
    PT_BR("pt-BR"),
    EN("en");

    private final String code;

    SupportedLocale(String code) {
        this.code = code;
    }

    public String code() {
        return code;
    }

    public static SupportedLocale defaultLocale() {
        return PT_BR;
    }

    /** Parses an exact supported locale code ({@code pt-BR} or {@code en}), trimming whitespace. */
    public static Optional<SupportedLocale> fromCode(String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        String trimmed = raw.trim();
        for (SupportedLocale locale : values()) {
            if (locale.code.equals(trimmed)) {
                return Optional.of(locale);
            }
        }
        return Optional.empty();
    }

    /** Resolves an {@code Accept-Language} header value to a supported locale, falling back to {@code pt-BR}. */
    public static SupportedLocale fromAcceptLanguage(String header) {
        if (header == null || header.isBlank()) {
            return defaultLocale();
        }
        List<Locale.LanguageRange> ranges;
        try {
            ranges = Locale.LanguageRange.parse(header);
        } catch (IllegalArgumentException ignored) {
            return defaultLocale();
        }
        for (Locale.LanguageRange range : ranges) {
            if (range.getWeight() <= 0.0) {
                continue;
            }
            String tag = range.getRange().toLowerCase(Locale.ROOT);
            if (tag.equals("en") || tag.startsWith("en-")) {
                return EN;
            }
            if (tag.equals("pt") || tag.startsWith("pt-")) {
                return PT_BR;
            }
        }
        return defaultLocale();
    }

    /** Resolves the effective request locale from explicit account preference, {@code Accept-Language}, then {@code pt-BR}. */
    public static SupportedLocale resolve(SupportedLocale preferredLocale, String acceptLanguageHeader) {
        return preferredLocale != null ? preferredLocale : fromAcceptLanguage(acceptLanguageHeader);
    }
}
