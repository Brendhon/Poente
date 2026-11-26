package com.poente.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** Guards production profile invariants so API docs stay disabled and secrets never carry defaults. */
class ProdProfileConfigTest {

    @Test
    void prodProfileDisablesDocsAndRequiresSecretsWithoutDefaults() throws IOException {
        String yaml = new ClassPathResource("application-prod.yml")
                .getContentAsString(StandardCharsets.UTF_8);

        assertThat(yaml).contains("enabled: false");
        assertThat(yaml).contains("${CORS_ALLOWED_ORIGINS}");
        assertThat(yaml).contains("${SESSION_JWT_SECRET}");
        assertThat(yaml).contains("${GOOGLE_CLIENT_ID}");
        assertThat(yaml).contains("${GEMINI_API_KEY}");
        assertThat(yaml).contains("${GOOGLE_PLACES_API_KEY}");
        assertThat(yaml).doesNotContain("${CORS_ALLOWED_ORIGINS:");
        assertThat(yaml).doesNotContain("${SESSION_JWT_SECRET:");
        assertThat(yaml).doesNotContain("${GOOGLE_CLIENT_ID:");
        assertThat(yaml).doesNotContain("${GEMINI_API_KEY:");
        assertThat(yaml).doesNotContain("${GOOGLE_PLACES_API_KEY:");
    }
}
