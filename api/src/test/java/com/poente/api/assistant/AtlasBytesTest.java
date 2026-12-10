package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.AtlasChat;
import com.poente.api.assistant.application.AtlasProgress;
import com.poente.api.assistant.application.AtlasPrompts;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.AiProvider.Classification;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import com.poente.api.assistant.domain.AssistantMessage;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.trips.application.*;
import com.poente.api.trips.domain.*;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * Pins the bytes Atlas sends to the model: policies, the chat's context message, every
 * read result, the corrections and the choice message. Refactors keep these files unchanged;
 * a change here needs the Atlas live evaluation.
 */
class AtlasBytesTest extends AtlasTestSupport {
    private static final LocalDate DAY = LocalDate.of(2027, 3, 10);

    @Autowired TripTravelersUseCase travelerRosters;
    @Autowired CreateTripUseCase createTrip;
    @Autowired TripExpensesUseCase tripExpenses;
    @Autowired SavedTravelersUseCase savedTravelers;

    @Test
    void languageInstructionsForClassificationSearchMemoryAndContinuation() {
        Golden.assertMatches("policy-intent.txt", AtlasPrompts.INTENT);
        Golden.assertMatches("policy-english-search.txt", AtlasPrompts.localized(AtlasPrompts.SEARCH, SupportedLocale.EN));
        Golden.assertMatches("policy-english-compact.txt", AtlasPrompts.localized(AtlasPrompts.COMPACT, SupportedLocale.EN));
        Golden.assertMatches("policy-english-after-decision.txt",
                AtlasPrompts.localized(AtlasPrompts.AFTER_DECISION, SupportedLocale.EN));
    }

    @Test
    void plannerPolicyPerScopeAndStage() {
        var dashboard = store.create(owner.id(), null).id();
        reply(dashboard, turn(dashboard, "Olá"), ignored -> {});
        Golden.assertMatches("policy-dashboard.txt", policyAt(PlanningStage.GENERAL));

        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        activity(trip, "Museu", DAY, LocalTime.NOON, LocalTime.of(14, 0));
        clearInvocations(provider);
        reply(c, turn(c, "Olá"), ignored -> {});
        Golden.assertMatches("policy-trip.txt", policyAt(PlanningStage.GENERAL));

        when(provider.classify(anyList()))
                .thenReturn(new Classification(Intent.ITINERARY_ADVICE, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom(DAY.toString()));
        planAt(PlanningStage.GENERAL).thenReturn(textStep());
        clearInvocations(provider);
        reply(c, turn(c, "O que cabe no dia?"), ignored -> {});
        Golden.assertMatches(
                "policy-itinerary-lookup.txt", policyAt(PlanningStage.ITINERARY_LOOKUP));
        var replyPolicy = ArgumentCaptor.forClass(String.class);
        verify(provider).streamReply(
                eq(AiProvider.Operation.REPLY), replyPolicy.capture(), anyList(), anyInt(), any());
        Golden.assertMatches("reply-policy-trip.txt", replyPolicy.getValue());

        when(provider.classify(anyList()))
                .thenReturn(new Classification(Intent.DESTINATION_INFO, false));
        when(provider.search(anyString(), any()))
                .thenReturn(new AiProvider.Search("Chove pouco.", List.of(), ""));
        planAt(PlanningStage.WEB_LOOKUP)
                .thenReturn(
                        step(
                                """
                                {"type":"read","action":"webSearch","args":{"query":"Clima em Recife"}}
                                """));
        reply(c, turn(c, "Como é o clima?"), ignored -> {});
        Golden.assertMatches("policy-web-lookup.txt", policyAt(PlanningStage.WEB_LOOKUP));
    }

    @Test
    void chatContextMessageWithHistoryPerScope() {
        var dashboard = store.create(owner.id(), null).id();
        replyWith().thenReturn("Posso ajudar a planejar.");
        reply(dashboard, turn(dashboard, "Olá"), ignored -> {});
        // A cards turn: its reply text is only the intro, so the history shows the cards after it.
        when(places.searchText(eq(principal()), any()))
                .thenReturn(
                        List.of(
                                new PlaceSearchResult("orq-1", "Orquidário", "Petrópolis, RJ"),
                                new PlaceSearchResult("cerv-1", "Cervejaria", null)));
        planAnyStage()
                .thenReturn(
                        step(
                                """
                                {"type":"read","action":"placesText","args":{"textQuery":"Passeios em Petrópolis"}}
                                """),
                        step(
                                """
                                {"type":"options","text":"Escolha os passeios.","mode":"multi","ids":["orq-1","cerv-1"]}
                                """),
                        textStep());
        optionsReplyWith()
                .thenReturn(
                        new AiProvider.OptionsReply(
                                "Separei dois passeios na serra.",
                                List.of("Flores raras em estufa.", "Visita guiada com degustação.")));
        reply(dashboard, turn(dashboard, "O que fazer em Petrópolis?"), ignored -> {});
        var optionsPolicy = ArgumentCaptor.forClass(String.class);
        verify(provider).optionsReply(optionsPolicy.capture(), anyList(), eq(2));
        Golden.assertMatches("reply-policy-options.txt", optionsPolicy.getValue());
        clearInvocations(provider);
        reply(dashboard, turn(dashboard, "Quero viajar em março"), ignored -> {});
        Golden.assertMatches("context-dashboard.txt", firstPlanContext());

        var c = store.create(owner.id(), null).id();
        tripFixture(c);
        clearInvocations(provider);
        reply(c, turn(c, "O que falta planejar?"), ignored -> {});
        Golden.assertMatches("context-trip.txt", firstPlanContext());
    }

    @Test
    void everyReadResultAsThePlannerReceivesIt() {
        var c = store.create(owner.id(), null).id();
        var fixture = tripFixture(c);
        when(places.searchText(eq(principal()), any()))
                .thenReturn(
                        List.of(
                                new PlaceSearchResult("orq-1", "Orquidário", "Petrópolis, RJ"),
                                new PlaceSearchResult("cerv-1", "Cervejaria", null)));
        when(places.searchNearby(eq(principal()), any()))
                .thenReturn(List.of(new PlaceSearchResult("rest-1", "Restaurante", "Recife")));
        when(provider.search(anyString(), any()))
                .thenReturn(
                        new AiProvider.Search(
                                "Março tem pouca chuva.",
                                List.of(new AiProvider.Source("Guia Recife", "https://example.com")),
                                ""));

        var reads = new LinkedHashMap<String, String>();
        reads.put("profile", "{\"type\":\"read\",\"action\":\"profile\"}");
        reads.put("trip", "{\"type\":\"read\",\"action\":\"trip\"}");
        reads.put("travelers", "{\"type\":\"read\",\"action\":\"travelers\"}");
        reads.put(
                "travelerSources",
                "{\"type\":\"read\",\"action\":\"travelerSources\",\"args\":{\"query\":\"Natal\"}}");
        reads.put(
                "itinerary",
                "{\"type\":\"read\",\"action\":\"itinerary\",\"args\":{\"date\":\"2027-03-10\"}}");
        reads.put(
                "placesText",
                "{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Orquidário\"}}");
        reads.put(
                "webSearch",
                "{\"type\":\"read\",\"action\":\"webSearch\",\"args\":{\"query\":\"Chuva em março\"}}");
        reads.put(
                "placesNearby",
                "{\"type\":\"read\",\"action\":\"placesNearby\",\"args\":{\"activityId\":\""
                        + fixture
                        + "\",\"includedType\":\"restaurant\"}}");
        reads.put("previousPlaces", "{\"type\":\"read\",\"action\":\"previousPlaces\"}");
        reads.put("expenses", "{\"type\":\"read\",\"action\":\"expenses\"}");
        for (var read : reads.entrySet())
            Golden.assertMatches(
                    "read-" + read.getKey() + ".txt", readResult(c, step(read.getValue())));

        when(places.searchText(eq(principal()), any()))
                .thenThrow(new PlacesUnavailableException("down"));
        when(provider.search(anyString(), any()))
                .thenThrow(new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE));
        Golden.assertMatches(
                "read-placesText-unavailable.txt", readResult(c, step(reads.get("placesText"))));
        Golden.assertMatches(
                "read-webSearch-unavailable.txt", readResult(c, step(reads.get("webSearch"))));
    }

    @Test
    void savedTravelersReadHasOrderedKeys() {
        var c = store.create(owner.id(), null).id();
        savedTravelers.create(
                principal(), new TripTraveler.Details("Rui", "adult", "Vegetariano"));
        Golden.assertMatches(
                "read-savedTravelers.txt",
                Golden.stable(
                        plannerRetry(c, "Pode ajudar?", PlanningStage.GENERAL, readStep("savedTravelers"))));
    }

    @Test
    void correctionForEachRejection() {
        var corrections = new LinkedHashMap<String, String>();
        var c = store.create(owner.id(), null).id();
        var museum = tripFixture(c);

        corrections.put("format", retryMessage(c, PlanningStage.GENERAL, step("{}")));
        corrections.put(
                "confirmation",
                retryMessage(c, PlanningStage.GENERAL, questionStep("single", "Posso aplicar?", "Sim", "Não")));
        corrections.put(
                "degenerate",
                retryMessage(c, PlanningStage.GENERAL, questionStep("single", "Qual horário?", "Manhã")));
        corrections.put(
                "ungrounded_itinerary",
                retryMessage(c, PlanningStage.GENERAL, questionStep("single", "Qual atividade?", "Museu", "Praia")));
        corrections.put(
                "option_ids",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step("{\"type\":\"options\",\"text\":\"Escolha\",\"mode\":\"multi\",\"ids\":[\"inventado\"]}")));
        when(places.searchText(eq(principal()), any()))
                .thenReturn(List.of(new PlaceSearchResult("orq-1", "Orquidário", "Petrópolis, RJ")));
        corrections.put(
                "option_text",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Orquidário\"}}"),
                        step(
                                "{\"type\":\"options\",\"text\":\""
                                        + "x".repeat(501)
                                        + "\",\"mode\":\"multi\",\"ids\":[\"orq-1\"]}")));
        corrections.put(
                "duplicate",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step(
                                """
                                {"type":"proposal","items":[{"action":"createActivity","args":{"title":"Museu","type":"LEISURE","startDate":"2027-03-10","endDate":"2027-03-10"}}]}
                                """)));
        corrections.put(
                "capability",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step(
                                "{\"type\":\"read\",\"action\":\"placesNearby\",\"args\":{\"activityId\":\""
                                        + UUID.randomUUID()
                                        + "\",\"includedType\":\"restaurant\"}}")));

        when(provider.classify(anyList()))
                .thenReturn(new Classification(Intent.ITINERARY_ADVICE, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom(DAY.toString()));
        corrections.put(
                "advice",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step("{\"type\":\"proposal\",\"items\":[{\"action\":\"deleteActivity\",\"args\":{\"activityId\":\"" + museum + "\"}}]}")));

        when(provider.classify(anyList()))
                .thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom(DAY.toString()));
        corrections.put(
                "move",
                retryMessage(c, PlanningStage.GENERAL, moveStep("2027-03-10", "2027-03-11", "inexistente")));
        activity(trip(c), "Passeio", DAY, LocalTime.of(9, 0), null);
        activity(trip(c), "Passeio", DAY, LocalTime.of(15, 0), null);
        corrections.put(
                "repeated",
                plannerRetry(
                        c,
                        "Escolha do turno 3 [1, 2]: Passeio às 09:00, Passeio às 15:00",
                        PlanningStage.GENERAL,
                        questionStep("multi", "Qual passeio?", "Passeio às 09:00", "Passeio às 15:00")));

        when(provider.classify(anyList())).thenReturn(new Classification(Intent.GENERAL, false));
        corrections.put(
                "unproposed_pick",
                optionsChoiceRetry(
                        c,
                        new AtlasChat.OptionsChoice(false, "multi", List.of("orq-1"), Set.of()),
                        textStep()));
        corrections.put(
                "missing_picked_places",
                optionsChoiceRetry(
                        c,
                        new AtlasChat.OptionsChoice(false, "multi", List.of("orq-1"), Set.of()),
                        step(
                                "{\"type\":\"proposal\",\"items\":[{\"action\":\"createActivity\",\"args\":{\"title\":\"Orquidário\",\"type\":\"LEISURE\",\"startDate\":\"2027-03-10\"}}]}")));
        corrections.put(
                "more_options_search",
                optionsChoiceRetry(
                        c,
                        new AtlasChat.OptionsChoice(true, "multi", List.of(), Set.of("orq-1")),
                        textStep()));
        corrections.put(
                "trip_dates_conflict",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step(
                                """
                                {"type":"proposal","items":[{"action":"updateTrip","args":{"startDate":"2027-03-15","endDate":"2027-03-17"}}]}
                                """)));
        corrections.put(
                "use_move_activities",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step(
                                "{\"type\":\"proposal\",\"items\":[{\"action\":\"updateActivity\",\"args\":{\"activityId\":\""
                                        + museum
                                        + "\",\"startDate\":\"2027-03-11\"}}]}")));
        corrections.put(
                "duplicate_target",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step(
                                "{\"type\":\"proposal\",\"items\":[{\"action\":\"updateActivity\",\"args\":{\"activityId\":\""
                                        + museum
                                        + "\",\"title\":\"Museu A\"}},{\"action\":\"updateActivity\",\"args\":{\"activityId\":\""
                                        + museum
                                        + "\",\"notes\":\"Nota\"}}]}")));
        var moveSameArgs = json.createObjectNode().put("sourceDate", DAY.toString()).put("destinationDate", DAY.plusDays(1).toString());
        moveSameArgs.putArray("activityIds").add(museum.toString());
        corrections.put(
                "conflicting_target",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        proposalStep(
                                new com.poente.api.assistant.application.AtlasActions.Command(
                                        com.poente.api.assistant.application.AtlasActions.Capability.moveActivities,
                                        moveSameArgs),
                                new com.poente.api.assistant.application.AtlasActions.Command(
                                        com.poente.api.assistant.application.AtlasActions.Capability.updateActivity,
                                        json.createObjectNode().put("activityId", museum.toString()).put("notes", "Nota")))));
        corrections.put(
                "empty_edit",
                retryMessage(
                        c,
                        PlanningStage.GENERAL,
                        step(
                                "{\"type\":\"proposal\",\"items\":[{\"action\":\"updateActivity\",\"args\":{\"activityId\":\""
                                        + museum
                                        + "\"}}]}")));

        var golden = new StringBuilder();
        corrections.forEach((key, text) -> golden.append(key).append(": ").append(text).append('\n'));
        Golden.assertMatches("corrections.txt", golden.toString());
    }

    @Test
    void choiceMessageWithAndWithoutText() {
        assertThat(AtlasChat.choiceMessage(7, List.of("1", "3"), List.of("Museu", "Praia"), null))
                .isEqualTo("Escolha do turno 7 [1, 3]: Museu, Praia");
        assertThat(AtlasChat.choiceMessage(7, List.of("2"), List.of("Mirante"), "à tarde"))
                .isEqualTo("Escolha do turno 7 [2]: Mirante — à tarde");
    }

    /** The policy of the last planner call at {@code stage}. */
    private String policyAt(PlanningStage stage) {
        var policy = ArgumentCaptor.forClass(String.class);
        verify(provider, atLeastOnce())
                .plan(policy.capture(), anyList(), anyList(), anyBoolean(), eq(stage));
        return policy.getValue();
    }

    /** Every message of the turn's first planner call, the context message last. */
    @SuppressWarnings("unchecked")
    private String firstPlanContext() {
        ArgumentCaptor<List<AssistantMessage>> messages = ArgumentCaptor.forClass(List.class);
        verify(provider, atLeastOnce())
                .plan(anyString(), messages.capture(), anyList(), anyBoolean(), any());
        var text = new StringBuilder();
        for (var message : messages.getAllValues().getFirst())
            text.append("--- ").append(message.role()).append('\n').append(message.content()).append('\n');
        return Golden.stable(text.toString());
    }

    /** The message the planner receives after running {@code read}. */
    private String readResult(UUID c, AiProvider.Step read) {
        return retryMessage(c, PlanningStage.GENERAL, read);
    }

    private String retryMessage(UUID c, PlanningStage stage, AiProvider.Step... steps) {
        return Golden.stable(plannerRetry(c, "Pode ajudar?", stage, steps));
    }

    /**
     * The last message the planner receives after {@code steps} at {@code stage}: a read result,
     * or the correction for a rejected step.
     */
    private String plannerRetry(UUID c, String text, PlanningStage stage, AiProvider.Step... steps) {
        var captured = new AtomicReference<String>();
        var stub = planAt(stage);
        for (var step : steps) stub = stub.thenReturn(step);
        stub.thenAnswer(
                call -> {
                    if (captured.get() == null) captured.set(lastMessage(call));
                    return stage == PlanningStage.GENERAL
                            ? textStep()
                            : questionStep("single", "Para qual dia?", "11 de março", "12 de março");
                });
        replyWith().thenReturn("Certo.");
        reply(c, turn(c, text), ignored -> {});
        assertThat(captured.get()).as("planner retried after %s", List.of(steps)).isNotNull();
        return captured.get();
    }

    private String optionsChoiceRetry(UUID c, AtlasChat.OptionsChoice choice, AiProvider.Step bad) {
        var captured = new AtomicReference<String>();
        planAt(PlanningStage.GENERAL)
                .thenReturn(bad)
                .thenAnswer(
                        call -> {
                            if (captured.get() == null) captured.set(lastMessage(call));
                            return choice.moreOptions()
                                    ? step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Orquidário\"}}")
                                    : questionStep("single", "Para qual dia?", "10 de março", "11 de março");
                        })
                .thenReturn(textStep());
        replyWith().thenReturn("Não encontrei outras opções.");
        var msg = turn(c, "Escolha do turno 1 [orq-1]: Orquidário");
        chat.reply(principal(), c, msg, null, ignored -> {}, AtlasProgress.NONE,
                new AtlasChat.TravelerMessage(msg.question(), null, choice, null, null), null);
        assertThat(captured.get()).as("planner retried after %s", bad).isNotNull();
        return captured.get();
    }

    private UUID trip(UUID conversation) {
        return store.owned(owner.id(), conversation, false).tripId();
    }

    /**
     * A trip in {@code conversation} with a traveler, timed, untimed and multi-day activities, a
     * place with coordinates, a general expense, an ended trip with travelers and another trip in
     * the same country with a saved place; returns the activity holding the place.
     */
    private UUID tripFixture(UUID conversation) {
        var trip = proposeTrip(conversation);
        travelerRosters.add(
                principal(),
                trip,
                new TripTraveler.Details(
                        "Bia", "child", "Alérgica a amendoim", "relaxed", null, List.of("praia")),
                false);
        activity(trip, "Museu", DAY, LocalTime.NOON, LocalTime.of(14, 0));
        // Untimed items start on different days: the snapshot breaks such ties by random id.
        activity(trip, "Feira livre", DAY.plusDays(1));
        var place = place("pina-1", "Praia do Pina", -8.09, -34.88);
        var beach =
                createActivity
                        .execute(
                                principal(),
                                trip,
                                new ActivityDetails(
                                        ActivityType.LEISURE,
                                        null,
                                        "Praia do Pina",
                                        place,
                                        DAY,
                                        DAY,
                                        LocalTime.of(8, 0),
                                        LocalTime.of(11, 0),
                                        "Levar protetor",
                                        ActivityStatus.CHOSEN,
                                        new TripBudget.Cost("80.50", "BRL")))
                        .id();
        createActivity.execute(
                principal(),
                trip,
                new ActivityDetails(
                        ActivityType.ACCOMMODATION,
                        null,
                        "Hotel Boa Viagem",
                        null,
                        DAY,
                        DAY.plusDays(2),
                        null,
                        null,
                        null,
                        ActivityStatus.BOOKED,
                        null));
        tripExpenses.create(
                principal(),
                trip,
                new TripExpensesUseCase.Details(
                        "Seguro viagem",
                        ActivityType.OTHER,
                        new TripBudget.Cost("120.00", "BRL"),
                        "Cobertura total"));

        var christmas = LocalDate.of(2024, 12, 21);
        var ended =
                createTrip.execute(
                        principal(),
                        new TripDetails(
                                "Natal em família",
                                null,
                                new TripCountry("PT", "Portugal"),
                                List.of(),
                                christmas,
                                christmas.plusDays(3),
                                null,
                                null));
        travelerRosters.add(
                principal(), ended.id(), new TripTraveler.Details("Rui", "adult", null), false);

        var earlier =
                createTrip.execute(
                        principal(),
                        new TripDetails(
                                "Olinda",
                                null,
                                new TripCountry("BR", "Brasil"),
                                List.of("Olinda"),
                                LocalDate.of(2025, 1, 5),
                                LocalDate.of(2025, 1, 7),
                                null,
                                null));
        createActivity.execute(
                principal(),
                earlier.id(),
                new ActivityDetails(
                        ActivityType.FOOD,
                        null,
                        "Tapioca no Alto da Sé",
                        place("se-1", "Alto da Sé", -8.01, -34.85),
                        LocalDate.of(2025, 1, 5),
                        LocalDate.of(2025, 1, 5),
                        null,
                        null,
                        null,
                        null,
                        null));
        return beach;
    }

    private static ActivityPlace place(String id, String name, double latitude, double longitude) {
        return new ActivityPlace(
                id,
                name,
                name + ", Pernambuco",
                latitude,
                longitude,
                "tourist_attraction",
                List.of("tourist_attraction"),
                4.6,
                1200,
                List.of("segunda-feira: 08:00 – 18:00"),
                null,
                null,
                null,
                null,
                null,
                LocalDate.of(2026, 11, 1));
    }
}
