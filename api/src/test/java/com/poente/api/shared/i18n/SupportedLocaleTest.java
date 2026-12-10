package com.poente.api.shared.i18n;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class SupportedLocaleTest {

    @Test
    void fromCodeParsesExactSupportedCodesTrimmingWhitespace() {
        assertThat(SupportedLocale.fromCode("pt-BR")).contains(SupportedLocale.PT_BR);
        assertThat(SupportedLocale.fromCode(" en ")).contains(SupportedLocale.EN);
        assertThat(SupportedLocale.fromCode(" pt-BR ")).contains(SupportedLocale.PT_BR);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   ", "pt", "en-US", "fr-FR", "PT-BR", "EN"})
    void fromCodeRejectsUnsupportedOrMalformedCodes(String raw) {
        assertThat(SupportedLocale.fromCode(raw)).isEmpty();
    }

    @Test
    void fromAcceptLanguageResolvesHighestWeightedSupportedTag() {
        assertThat(SupportedLocale.fromAcceptLanguage("en")).isEqualTo(SupportedLocale.EN);
        assertThat(SupportedLocale.fromAcceptLanguage("en-US")).isEqualTo(SupportedLocale.EN);
        assertThat(SupportedLocale.fromAcceptLanguage("en-GB")).isEqualTo(SupportedLocale.EN);
        assertThat(SupportedLocale.fromAcceptLanguage("en-US,en;q=0.9,pt-BR;q=0.8")).isEqualTo(SupportedLocale.EN);
        assertThat(SupportedLocale.fromAcceptLanguage("fr-FR,en-GB;q=0.8")).isEqualTo(SupportedLocale.EN);

        assertThat(SupportedLocale.fromAcceptLanguage("pt-BR,pt;q=0.9,en;q=0.8")).isEqualTo(SupportedLocale.PT_BR);
        assertThat(SupportedLocale.fromAcceptLanguage("fr-FR,es;q=0.8")).isEqualTo(SupportedLocale.PT_BR);
    }

    @Test
    void fromAcceptLanguageIgnoresZeroWeightAndFallsBackToPtBrOnBlankOrMalformedHeaders() {
        assertThat(SupportedLocale.fromAcceptLanguage(null)).isEqualTo(SupportedLocale.PT_BR);
        assertThat(SupportedLocale.fromAcceptLanguage("")).isEqualTo(SupportedLocale.PT_BR);
        assertThat(SupportedLocale.fromAcceptLanguage("   ")).isEqualTo(SupportedLocale.PT_BR);
        assertThat(SupportedLocale.fromAcceptLanguage("en;q=0,pt-BR;q=0.5")).isEqualTo(SupportedLocale.PT_BR);
        assertThat(SupportedLocale.fromAcceptLanguage("en;q=0")).isEqualTo(SupportedLocale.PT_BR);
        assertThat(SupportedLocale.fromAcceptLanguage("not_a_valid_header;;;")).isEqualTo(SupportedLocale.PT_BR);
    }

    @Test
    void resolvePrefersExplicitUserLocaleOverAcceptLanguage() {
        assertThat(SupportedLocale.resolve(SupportedLocale.EN, "pt-BR")).isEqualTo(SupportedLocale.EN);
        assertThat(SupportedLocale.resolve(SupportedLocale.PT_BR, "en-US")).isEqualTo(SupportedLocale.PT_BR);
        assertThat(SupportedLocale.resolve(null, "en-US,en;q=0.9")).isEqualTo(SupportedLocale.EN);
        assertThat(SupportedLocale.resolve(null, null)).isEqualTo(SupportedLocale.PT_BR);
    }
}
