package com.poente.api;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import jakarta.persistence.Entity;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.RestController;

/** Enforces hexagonal layering and bounded-context boundaries across com.poente.api. */
class ArchitectureRulesTest {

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

    @Test
    void atlasUsesOnlyPublishedTripAndAuthDomains() {
        noClasses().that().resideInAPackage("..assistant..").should().dependOnClassesThat()
                .resideInAnyPackage("..auth.application..","..auth.infrastructure..","..trips.application..","..trips.infrastructure..","..places..")
                .check(classes);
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
