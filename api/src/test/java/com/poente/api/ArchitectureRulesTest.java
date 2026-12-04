package com.poente.api;

import static com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAnyPackage;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import jakarta.persistence.Entity;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.web.bind.annotation.RestController;

/** Enforces hexagonal layering and bounded-context boundaries across com.poente.api. */
class ArchitectureRulesTest {

    private static final List<String> CONTEXTS = List.of("auth", "trips", "places", "assistant");

    /**
     * Foreign {@code application} classes a context may use, keyed by source context. Atlas tools
     * reuse these use cases so assistant writes go through the same validation and ownership checks
     * as the REST endpoints. Nested classes match through their top-level class.
     */
    private static final Map<String, Set<String>> ALLOWED_APPLICATION_DEPENDENCIES = Map.of(
            "assistant",
            Set.of(
                    "com.poente.api.auth.application.GetUserProfileUseCase",
                    "com.poente.api.auth.application.UpdateUserProfileCommand",
                    "com.poente.api.auth.application.UpdateUserProfileUseCase",
                    "com.poente.api.trips.application.ActivityDetails",
                    "com.poente.api.trips.application.CreateActivityUseCase",
                    "com.poente.api.trips.application.CreateTripUseCase",
                    "com.poente.api.trips.application.DeleteActivityUseCase",
                    "com.poente.api.trips.application.DeleteTripUseCase",
                    "com.poente.api.trips.application.GetActivityUseCase",
                    "com.poente.api.trips.application.GetTripItineraryUseCase",
                    "com.poente.api.trips.application.GetTripUseCase",
                    "com.poente.api.trips.application.ListPreviousPlacesUseCase",
                    "com.poente.api.trips.application.MoveActivitiesUseCase",
                    "com.poente.api.trips.application.SavedTravelersUseCase",
                    "com.poente.api.trips.application.TripCalendar",
                    "com.poente.api.trips.application.TripDetails",
                    "com.poente.api.trips.application.TripExpensesUseCase",
                    "com.poente.api.trips.application.TripTravelersUseCase",
                    "com.poente.api.trips.application.UpdateActivityUseCase",
                    "com.poente.api.trips.application.UpdateTripUseCase",
                    "com.poente.api.places.application.GetPlaceDetailsUseCase",
                    "com.poente.api.places.application.SearchPlacesUseCase"));

    private static JavaClasses classes;

    @BeforeAll
    static void importClasses() {
        classes = new ClassFileImporter()
                .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
                .importPackages("com.poente.api");
    }

    @Test
    void domainShouldBePure() {
        noClasses()
                .that()
                .resideInAPackage("..domain..")
                .should()
                .dependOnClassesThat()
                .resideInAnyPackage(
                        "..application..",
                        "..infrastructure..",
                        "org.springframework..",
                        "jakarta.persistence..",
                        "io.swagger..",
                        "com.fasterxml.jackson..",
                        "tools.jackson..")
                .check(classes);
    }

    @Test
    void applicationShouldNotDependOnInfrastructure() {
        noClasses()
                .that()
                .resideInAPackage("..application..")
                .should()
                .dependOnClassesThat()
                .resideInAPackage("..infrastructure..")
                .check(classes);
    }

    @ParameterizedTest
    @MethodSource("contexts")
    void contextsIntegrateOnlyThroughDomain(String context) {
        Set<String> allowed = ALLOWED_APPLICATION_DEPENDENCIES.getOrDefault(context, Set.of());
        String[] foreignPackages = CONTEXTS.stream()
                .filter(other -> !other.equals(context))
                .flatMap(other -> Stream.of(
                        "com.poente.api." + other + ".application..",
                        "com.poente.api." + other + ".infrastructure.."))
                .toArray(String[]::new);
        DescribedPredicate<JavaClass> notAllowed = DescribedPredicate.describe(
                "are not in ALLOWED_APPLICATION_DEPENDENCIES",
                target -> !allowed.contains(target.getName().split("\\$")[0]));

        noClasses()
                .that()
                .resideInAPackage("com.poente.api." + context + "..")
                .should()
                .dependOnClassesThat(resideInAnyPackage(foreignPackages).and(notAllowed))
                .check(classes);
    }

    static Stream<String> contexts() {
        return CONTEXTS.stream();
    }

    @Test
    void restControllersOnlyInInfrastructureWeb() {
        classes()
                .that()
                .areAnnotatedWith(RestController.class)
                .should()
                .resideInAPackage("..infrastructure.web..")
                .check(classes);
    }

    @Test
    void entitiesOnlyInInfrastructurePersistence() {
        classes()
                .that()
                .areAnnotatedWith(Entity.class)
                .should()
                .resideInAPackage("..infrastructure.persistence..")
                .check(classes);
    }
}
