package com.poente.api.shared.web;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.util.AntPathMatcher;

@Configuration
public class OpenApiConfig {

    public static final String BEARER_AUTH = "bearerAuth";

    @Bean
    public OpenAPI poenteOpenApi(
            @Value("${app.name:poente-api}") String name,
            @Value("${app.version:0.1.0}") String version,
            @Value("${app.description:Poente travel planner API}") String description) {
        return new OpenAPI()
                .info(new Info().title(name).version(version).description(description))
                .components(new Components()
                        .addSecuritySchemes(
                                BEARER_AUTH,
                                new SecurityScheme()
                                        .type(SecurityScheme.Type.HTTP)
                                        .scheme("bearer")
                                        .bearerFormat("JWT")));
    }

    @Bean
    public OpenApiCustomizer bearerSecurityCustomizer() {
        AntPathMatcher pathMatcher = new AntPathMatcher();
        return openApi -> {
            if (openApi.getPaths() == null) {
                return;
            }
            openApi.getPaths().forEach((path, pathItem) -> {
                boolean isPublic = PublicPaths.PATTERNS.stream()
                        .anyMatch(pattern -> pathMatcher.match(pattern, path));
                if (!isPublic) {
                    pathItem.readOperations()
                            .forEach(operation -> operation.addSecurityItem(
                                    new SecurityRequirement().addList(BEARER_AUTH)));
                }
            });
        };
    }
}
