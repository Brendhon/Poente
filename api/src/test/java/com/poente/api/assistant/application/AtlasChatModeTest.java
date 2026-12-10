package com.poente.api.assistant.application;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.port.AiMode;
import com.poente.api.assistant.application.port.AiProvider;
import org.junit.jupiter.api.Test;

class AtlasChatModeTest {
    private static AtlasChat chat(boolean deepSupported) {
        var ai = mock(AiProvider.class);
        when(ai.supports(AiMode.DEEP)).thenReturn(deepSupported);
        return new AtlasChat(null, ai, null, null, null, null, null, null, 8, 3000);
    }

    @Test
    void deepRunsOnlyWhenRequestedAndSupported() {
        assertThat(chat(true).mode("deep")).isEqualTo(AiMode.DEEP);
        assertThat(chat(false).mode("deep")).isEqualTo(AiMode.FAST);
    }

    @Test
    void anythingElseRunsFast() {
        assertThat(chat(true).mode(null)).isEqualTo(AiMode.FAST);
        assertThat(chat(true).mode("fast")).isEqualTo(AiMode.FAST);
    }
}
