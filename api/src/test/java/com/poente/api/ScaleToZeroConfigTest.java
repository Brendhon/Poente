package com.poente.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.PropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.core.io.ClassPathResource;

class ScaleToZeroConfigTest {

    private static final YamlPropertySourceLoader YAML = new YamlPropertySourceLoader();

    @Test
    void serverPortHonorsPortBeforeSystemEnvServerPortAndDefaultsTo8080() throws IOException {
        StandardEnvironment defaultEnv = loadEnv(Map.of(), "application.yml");
        assertThat(bindPort(defaultEnv)).isEqualTo(8080);

        StandardEnvironment serverPortEnv = loadEnv(Map.of("SERVER_PORT", "9001"), "application.yml");
        assertThat(bindPort(serverPortEnv)).isEqualTo(9001);

        StandardEnvironment blankPortEnv =
                loadEnv(Map.of("PORT", "  ", "SERVER_PORT", "9001"), "application.yml");
        assertThat(bindPort(blankPortEnv)).isEqualTo(9001);

        StandardEnvironment portWinsEnv =
                loadEnv(Map.of("PORT", "9090", "SERVER_PORT", "9001"), "application.yml");
        assertThat(bindPort(portWinsEnv)).isEqualTo(9090);
    }

    @Test
    void actuatorExposesOnlyHealthWithoutDetails() throws IOException {
        StandardEnvironment env = loadEnv(Map.of(), "application.yml");
        assertThat(env.getProperty("management.endpoints.web.exposure.include")).isEqualTo("health");
        assertThat(env.getProperty("management.endpoint.health.show-details")).isEqualTo("never");
        assertThat(env.getProperty("management.metrics.tags.application")).isNull();
    }

    @Test
    void prodProfileConfiguresHikariForScaleToZeroDatabase() throws IOException {
        StandardEnvironment env = loadEnv(Map.of(), "application-prod.yml", "application.yml");
        assertThat(env.getProperty("spring.datasource.hikari.minimum-idle")).isEqualTo("0");
        assertThat(env.getProperty("spring.datasource.hikari.maximum-pool-size")).isEqualTo("5");
        assertThat(env.getProperty("spring.datasource.hikari.idle-timeout")).isEqualTo("60000");
        assertThat(env.getProperty("spring.datasource.hikari.max-lifetime")).isEqualTo("240000");
        assertThat(env.getProperty("spring.datasource.hikari.connection-timeout")).isEqualTo("15000");

        StandardEnvironment overridden = loadEnv(
                Map.of("HIKARI_MIN_IDLE", "1", "HIKARI_MAX_POOL_SIZE", "8"),
                "application-prod.yml",
                "application.yml");
        assertThat(overridden.getProperty("spring.datasource.hikari.minimum-idle")).isEqualTo("1");
        assertThat(overridden.getProperty("spring.datasource.hikari.maximum-pool-size")).isEqualTo("8");
    }

    private static int bindPort(StandardEnvironment env) {
        return Binder.get(env).bind("server.port", Integer.class).get();
    }

    private static StandardEnvironment loadEnv(
            Map<String, Object> envVars, String... classpathResources) throws IOException {
        StandardEnvironment env = new StandardEnvironment();
        MutablePropertySources sources = env.getPropertySources();
        sources.replace(
                StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                new SystemEnvironmentPropertySource(
                        StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME, envVars));
        for (String resource : classpathResources) {
            List<PropertySource<?>> loaded = YAML.load(resource, new ClassPathResource(resource));
            for (PropertySource<?> source : loaded) {
                sources.addLast(source);
            }
        }
        PoenteApiApplication.applyPortOverride(env);
        return env;
    }
}
