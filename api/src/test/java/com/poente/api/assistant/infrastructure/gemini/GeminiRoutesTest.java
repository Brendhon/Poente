package com.poente.api.assistant.infrastructure.gemini;

import static org.assertj.core.api.Assertions.*;

import com.poente.api.assistant.application.port.AiMode;
import com.poente.api.assistant.application.port.AiProvider.Operation;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;

class GeminiRoutesTest {
    private static GeminiRoutes bind(Map<String, Object> env) throws Exception {
        var environment = new StandardEnvironment();
        // The machine's own GEMINI_* variables must not leak into the defaults under test.
        environment
                .getPropertySources()
                .remove(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME);
        environment.getPropertySources().addFirst(new MapPropertySource("env", env));
        for (var source :
                new YamlPropertySourceLoader()
                        .load("application", new ClassPathResource("application.yml")))
            environment.getPropertySources().addLast(source);
        return Binder.get(environment).bind("app.gemini", GeminiRoutes.class).get();
    }

    @Test
    void defaultsKeepLightWorkOnALightModelAndDeepOnPlanningAndReplies() throws Exception {
        var routes = bind(Map.of());
        assertThat(routes.route(Operation.CLASSIFY, AiMode.FAST))
                .isEqualTo(new GeminiRoutes.Route("gemini-3.5-flash-lite", "MINIMAL"));
        assertThat(routes.route(Operation.SEARCH, AiMode.DEEP))
                .isEqualTo(new GeminiRoutes.Route("gemini-3.5-flash-lite", "LOW"));
        assertThat(routes.route(Operation.PLAN, AiMode.FAST))
                .isEqualTo(new GeminiRoutes.Route("gemini-4-hydrogen", "LOW"));
        assertThat(routes.route(Operation.PLAN, AiMode.DEEP))
                .isEqualTo(new GeminiRoutes.Route("gemini-4-hydrogen", "HIGH"));
        assertThat(routes.route(Operation.REPLY, AiMode.FAST))
                .isEqualTo(new GeminiRoutes.Route("gemini-4-hydrogen", "MEDIUM"));
        assertThat(routes.deepAvailable()).isTrue();
    }

    @Test
    void groupVariablesOverrideTheirOperationsAndBlankDeepModelsHideTheMode() throws Exception {
        var routes =
                bind(
                        Map.of(
                                "GEMINI_LIGHT_MODEL", "gemini-light",
                                "GEMINI_PLAN_MODEL", "gemini-plan",
                                "GEMINI_DEEP_PLAN_MODEL", "",
                                "GEMINI_DEEP_REPLY_MODEL", ""));
        assertThat(routes.route(Operation.COMPACT, AiMode.FAST).model()).isEqualTo("gemini-light");
        assertThat(routes.route(Operation.SEARCH, AiMode.FAST).model()).isEqualTo("gemini-light");
        assertThat(routes.route(Operation.PLAN, AiMode.DEEP).model()).isEqualTo("gemini-plan");
        assertThat(routes.deepAvailable()).isFalse();
    }
}
