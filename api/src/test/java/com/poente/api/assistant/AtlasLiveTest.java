package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import com.poente.api.assistant.application.*;
import com.poente.api.assistant.application.port.*;
import com.poente.api.auth.domain.*;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.*;
import com.poente.api.trips.domain.*;
import java.time.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

@EnabledIfSystemProperty(named = "atlas.live", matches = "true")
@SpringBootTest(properties = "app.gemini.api-key=${GEMINI_API_KEY}")
@ActiveProfiles("test")
class AtlasLiveTest {
    @Autowired AtlasChat chat;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean AiProvider provider;

    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean
    GetTripItineraryUseCase itinerary;

    @Autowired ConversationRepository store;
    @Autowired AuthUserRepository users;
    @Autowired CreateTripUseCase trips;
    @Autowired CreateActivityUseCase activities;
    @Autowired GetActivityUseCase getActivity;

    @Test
    void planningScenarios() {
        if (Boolean.getBoolean("atlas.trace")) {
            org.mockito.Mockito.doAnswer(
                            call -> {
                                var intent = call.callRealMethod();
                                System.out.println("Atlas fixture intent " + intent);
                                return intent;
                            })
                    .when(provider)
                    .classify(org.mockito.ArgumentMatchers.anyList());
            org.mockito.Mockito.doAnswer(
                            call -> {
                                var step = call.callRealMethod();
                                System.out.println("Atlas fixture step " + step);
                                return step;
                            })
                    .when(provider)
                    .plan(
                            org.mockito.ArgumentMatchers.anyString(),
                            org.mockito.ArgumentMatchers.anyList(),
                            org.mockito.ArgumentMatchers.anyList(),
                            org.mockito.ArgumentMatchers.anyBoolean(),
                            org.mockito.ArgumentMatchers.any(AiProvider.PlanningStage.class));
        }
        String key = UUID.randomUUID().toString();
        var owner =
                users.upsertByGoogleIdentity(
                        new GoogleIdentity(key, key + "@example.com", "Teste Atlas", null));
        var principal = new AuthPrincipal(owner.id(), owner.email(), owner.name());
        var day = LocalDate.of(2027, 4, 12);
        var trip =
                trips.execute(
                        principal,
                        new TripDetails(
                                "Recife",
                                null,
                                new TripCountry("BR", "Brasil"),
                                List.of("Recife"),
                                day,
                                day.plusDays(3),
                                null));
        int passeio = 0;
        UUID beachId = null;
        UUID museumId = null;
        for (String title : List.of("Museu", "Praia", "Mirante", "Passeio", "Passeio")) {
            var activity =
                    activities.execute(
                            principal,
                            trip.id(),
                            new ActivityDetails(
                                    ActivityType.LEISURE,
                                    null,
                                    title,
                                    null,
                                    day,
                                    day,
                                    title.equals("Museu")
                                            ? LocalTime.NOON
                                            : title.equals("Passeio")
                                                    ? LocalTime.of(passeio++ == 0 ? 9 : 15, 0)
                                                    : null,
                                    title.equals("Museu") ? LocalTime.of(14, 0) : null,
                                    null));
            if (title.equals("Praia")) beachId = activity.id();
            if (title.equals("Museu")) museumId = activity.id();
        }
        var cases =
                List.of(
                        List.of(
                                "Onde cabem a praia e o mirante? Mantenha o museu das 12h às 14h.",
                                "text"),
                        List.of(
                                "Qual horário sugere para a praia e o mirante sem mexer no museu?",
                                "text"),
                        List.of("Mova a atividade Praia de 12 para 13 de abril.", "proposal"),
                        List.of("Passe a Praia de segunda para terça desta viagem.", "proposal"),
                        List.of("Mova o Passeio para terça.", "question"),
                        List.of("Transfira a atividade Passeio para 13 de abril.", "question"),
                        List.of(
                                "Quero revisar uma viagem que já cadastrei. Como faço?",
                                "dashboard"),
                        List.of(
                                "Onde posso conversar sobre a minha viagem existente?",
                                "dashboard"));
        if (Boolean.getBoolean("atlas.extra")) {
            cases =
                    List.of(
                            List.of(
                                    "Transfira o Museu para 13 de abril e mantenha os horários.",
                                    "timedProposal"),
                            List.of(
                                    "Leve a Praia para o dia seguinte ao que ela está marcada.",
                                    "proposal"));
        }
        var failures = new ArrayList<String>();
        var choiceHours =
                Pattern.compile("\\b(0?9|15)(?:\\s*h(?:oras?)?(?:\\s*00)?\\b(?!\\s*\\d)|:00\\b)");
        int executed = 0;
        for (var scenario : cases) {
            if (!scenario.getFirst().contains(System.getProperty("atlas.scenario", ""))) continue;
            executed++;
            String expected = scenario.get(1);
            var c = store.create(owner.id(), expected.equals("dashboard") ? null : trip.id());
            var t =
                    store.reserve(owner.id(), c.id(), UUID.randomUUID(), scenario.getFirst())
                            .turn();
            org.mockito.Mockito.clearInvocations(itinerary);
            AtlasChat.Reply reply;
            try {
                reply = chat.reply(principal, c.id(), t, ignored -> {});
            } catch (com.poente.api.assistant.domain.ConversationFailure failure) {
                System.out.println(
                        "Atlas live " + scenario.getFirst() + " -> FAIL " + failure.reason());
                failures.add(scenario.getFirst() + " (" + failure.reason() + ")");
                continue;
            }
            var types = reply.blocks().stream().map(b -> b.path("type").asString()).toList();
            boolean consulted =
                    !org.mockito.Mockito.mockingDetails(itinerary).getInvocations().isEmpty();
            boolean valid =
                    switch (expected) {
                        case "proposal", "timedProposal" -> {
                            if (!consulted || !types.equals(List.of("proposal"))) yield false;
                            var items = reply.blocks().getFirst().path("items");
                            var item = items.path(0);
                            var preview = item.path("preview");
                            var args = preview.at("/command/args");
                            boolean timed = expected.equals("timedProposal");
                            var targetId = timed ? museumId : beachId;
                            var activity = getActivity.execute(principal, trip.id(), targetId);
                            yield items.size() == 1
                                    && item.path("id").asString().equals(targetId.toString())
                                    && preview.at("/command/action")
                                            .asString()
                                            .equals("moveActivities")
                                    && preview.at("/after/destinationDate")
                                            .asString()
                                            .equals(day.plusDays(1).toString())
                                    && args.path("sourceDate").asString().equals(day.toString())
                                    && args.size() == 3
                                    && activity.startDate().equals(day)
                                    && (timed
                                            ? LocalTime.NOON.equals(activity.startTime())
                                                    && LocalTime.of(14, 0)
                                                            .equals(activity.endTime())
                                                    && preview.at("/before/startTime")
                                                            .asString()
                                                            .startsWith("12:00")
                                                    && preview.at("/before/endTime")
                                                            .asString()
                                                            .startsWith("14:00")
                                            : activity.startTime() == null
                                                    && activity.endTime() == null
                                                    && preview.at("/before/startTime").isNull()
                                                    && preview.at("/before/endTime").isNull());
                        }
                        case "question" -> {
                            if (!consulted || !types.equals(List.of("question"))) yield false;
                            var question = reply.blocks().getFirst();
                            var hours = new HashSet<String>();
                            for (var choice : question.path("choices")) {
                                hours.add(
                                        choiceHours
                                                .matcher(choice.path("label").asString())
                                                .results()
                                                .map(
                                                        match ->
                                                                Integer.toString(
                                                                        Integer.parseInt(
                                                                                match.group(1))))
                                                .collect(Collectors.joining(",")));
                            }
                            yield question.path("mode").asString().equals("single")
                                    && question.path("choices").size() == 2
                                    && hours.equals(Set.of("9", "15"));
                        }
                        case "dashboard" ->
                                types.isEmpty()
                                        && reply.text().toLowerCase(Locale.ROOT).contains("viagem")
                                        && reply.text()
                                                .toLowerCase(Locale.ROOT)
                                                .matches("(?s).*(abr|acess|entr|selecion).*");
                        default ->
                                types.isEmpty()
                                        && reply.text().toLowerCase(Locale.ROOT).contains("museu")
                                        && consulted;
                    };
            System.out.println(
                    "Atlas live "
                            + scenario.getFirst()
                            + " -> "
                            + (valid ? "PASS " : "FAIL ")
                            + types
                            + " "
                            + reply.text());
            if (!valid) failures.add(scenario.getFirst());
        }
        System.out.println("Atlas live scenarios=" + executed + " failures=" + failures.size());
        assertThat(executed).isPositive();
        assertThat(failures).isEmpty();
    }
}
