package com.poente.api;

import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;

@SpringBootApplication
public class PoenteApiApplication {

    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(PoenteApiApplication.class);
        app.addInitializers(context -> applyPortOverride(context.getEnvironment()));
        app.run(args);
    }

    /**
     * Gives PaaS {@code PORT} precedence over {@code SERVER_PORT}, which Spring Boot's
     * {@code systemEnvironment} source otherwise binds directly to {@code server.port}.
     */
    static void applyPortOverride(ConfigurableEnvironment environment) {
        String port = environment.getProperty("PORT");
        if (port == null || port.isBlank()) {
            return;
        }
        var override = new MapPropertySource("portOverride", Map.of("server.port", port.trim()));
        var sources = environment.getPropertySources();
        if (sources.contains(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME)) {
            sources.addBefore(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME, override);
        } else {
            sources.addFirst(override);
        }
    }
}
