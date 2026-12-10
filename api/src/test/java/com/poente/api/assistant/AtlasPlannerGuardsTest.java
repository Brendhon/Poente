package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.*;
import com.poente.api.assistant.application.port.*;
import com.poente.api.assistant.application.port.AiProvider.Classification;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import com.poente.api.assistant.application.port.ProposalRepository.*;
import com.poente.api.assistant.domain.*;
import com.poente.api.auth.domain.*;
import com.poente.api.auth.domain.port.*;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.places.domain.PlacesTimeoutException;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.*;
import com.poente.api.trips.domain.*;
import java.io.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.*;

/** Planner guards outside moves: grounding, confirmations, advice, searches and repeated reads. */
class AtlasPlannerGuardsTest extends AtlasTestSupport {
    @Autowired TripTravelersUseCase travelerRosters;
    @Autowired CreateTripUseCase createTrip;
    @Test
    void itinerarySuggestionUsesOwnerScheduleAndWritesNoProposal() {
        var c = store.create(owner.id(), null).id();
        var t = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        activity(t, "Museu", day, java.time.LocalTime.NOON, java.time.LocalTime.of(14, 0));
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.ITINERARY_ADVICE, false));
        planAt(PlanningStage.ITINERARY_LOOKUP)
                .thenReturn(
                        readStepFrom("2027-03-10"));
        planAt(PlanningStage.GENERAL).thenReturn(textStep());
        replyWith()
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(2);
                            assertThat(context.getLast().content())
                                    .contains("itinerary", "Museu", "12:00", "14:00");
                            return "Praia pela manhã e mirante depois do museu.";
                        });
        var turn = turn(c, "Onde cabem a praia e o mirante?");
        assertThat(reply(c, turn, ignored -> {}).blocks()).isEmpty();
        assertThat(
                        db.sql("select count(*) from assistant_proposals where message_id=?")
                                .param(turn.id())
                                .query(Long.class)
                                .single())
                .isZero();
    }

    @Test
    void ungroundedChoicesAndRepeatedToolCallsEndWithoutWrites() {
        var c = store.create(owner.id(), null).id();
        planAnyStage()
                .thenReturn(
                        step(
                                """
                                {"type":"options","text":"Escolha o local","mode":"multi","ids":["inventado"]}
                                """));
        var invalid = turn(c, "Sugira locais");
        assertThat(reply(c, invalid, ignored -> {}).blocks()).isEmpty();
        verify(provider, times(3))
                .plan(anyString(), anyList(), anyList(), anyBoolean(), any(PlanningStage.class));
        planAnyStage()
                .thenReturn(
                        step(
                                """
                                {"type":"read","action":"placesText","args":{"textQuery":"Parques"}}
                                """));
        var repeated = turn(c, "Quais parques?");
        assertThat(reply(c, repeated, ignored -> {}).blocks()).isEmpty();
        // An identical repeated read is not executed again; the reply uses the first result.
        verify(places, times(1)).searchText(eq(principal()), any());
    }

    @Test
    void choicesOfEarlierTripsAreGroundedWithoutReadingTheItinerary() {
        var conversation = store.create(owner.id(), null).id();
        proposeTrip(conversation);
        var day = java.time.LocalDate.of(2024, 12, 21);
        for (int year : List.of(2023, 2024)) {
            var old = createTrip.execute(principal(), new TripDetails("Natal de " + year, null,
                    new TripCountry("BR", "Brasil"), List.of(), day.withYear(year), day.withYear(year), null, null));
            travelerRosters.add(principal(), old.id(), new TripTraveler.Details("Bia", null, null), false);
        }
        var readSources = step("""
                {"type":"read","action":"travelerSources","args":{"query":"Natal"}}
                """);
        var options = step("""
                {"type":"question","text":"Qual viagem?","mode":"single","choices":["Natal de 2024","Natal de 2023"]}
                """);
        planAnyStage().thenReturn(readSources, options);
        var asked = reply(conversation, turn(conversation, "Leva o grupo do Natal"), ignored -> {});
        assertThat(asked.blocks()).singleElement().satisfies(block -> {
            assertThat(block.path("type").asString()).isEqualTo("question");
            assertThat(block.at("/choices/0/label").asString()).isEqualTo("Natal de 2024");
        });

        var ungrounded = step("""
                {"type":"question","text":"Qual viagem?","mode":"single","choices":["Natal de 2024","Viagem inventada"]}
                """);
        planAnyStage().thenReturn(readSources, ungrounded, ungrounded);
        var refused = reply(conversation, turn(conversation, "Qual era o grupo?"), ignored -> {});
        assertThat(refused.blocks()).isEmpty();
    }

    @Test
    void tripChoicesAskedBeforeReadingTheItineraryAreAskedAfterTheServerReadsIt() {
        var c = store.create(owner.id(), null).id();
        var t = proposeTrip(c);
        activity(t, "Hotel Central", java.time.LocalDate.of(2027, 3, 10));
        var offer = step("""
                {"type":"question","text":"Quer que eu pesquise hospedagens mais baratas?","mode":"single","choices":["Buscar hospedagem","Agora não"]}
                """);
        var seen = new ArrayList<String>();
        planAnyStage().thenAnswer(call -> {
            List<AssistantMessage> context = call.getArgument(1);
            seen.add(context.getLast().content());
            return offer;
        });

        var asked = reply(c, turn(c, "Não tem nada mais barato no centro?"), ignored -> {});

        assertThat(asked.blocks()).singleElement().satisfies(block -> {
            assertThat(block.path("type").asString()).isEqualTo("question");
            assertThat(block.at("/choices/0/label").asString()).isEqualTo("Buscar hospedagem");
        });
        // The retry sees the itinerary the server read, then the correction.
        assertThat(seen).hasSize(2);
        assertThat(seen.get(1)).isEqualTo(AtlasPrompts.correction("ungrounded_itinerary"));
        verify(provider, times(1))
                .plan(anyString(), argThat(context -> context.stream()
                        .anyMatch(m -> m.content().startsWith("Resultado de itinerary")
                                && m.content().contains("Hotel Central"))), anyList(), anyBoolean(), any());
    }

    @Test
    void nearbySearchUsesOwnedAnchorAndTripDateReviewIncludesNewCommitments() {
        var c = store.create(owner.id(), null).id();
        UUID t = proposeTrip(c);
        var card =
                offer(
                        c,
                        """
                        [{"action":"updateTrip","args":{"endDate":"2027-03-11"}}]
                        """);
        var day = java.time.LocalDate.of(2027, 3, 12);
        var place =
                json.readValue(
                        """
                        {"placeId":"anchor","displayName":"Museu","latitude":-8.06,"longitude":-34.87}
                        """,
                        ActivityPlace.class);
        var anchor =
                createActivity.execute(
                        principal(),
                        t,
                        new ActivityDetails(
                                ActivityType.LEISURE,
                                null,
                                "Museu",
                                place,
                                day,
                                day,
                                null,
                                null,
                                null, null, null));
        var read =
                json.readValue(
                        json.writeValueAsString(
                                Map.of(
                                        "action",
                                        "placesNearby",
                                        "args",
                                        Map.of(
                                                "activityId",
                                                anchor.id(),
                                                "includedType",
                                                "restaurant"))),
                        AtlasActions.Command.class);
        actions.read(principal(), t, read);
        verify(places)
                .searchNearby(
                        eq(principal()),
                        argThat(
                                query ->
                                        query.locationRestriction().latitude() == -8.06
                                                && query.locationRestriction().longitude()
                                                        == -34.87));
        var foreign = user();
        assertThatThrownBy(
                        () ->
                                actions.read(
                                        new AuthPrincipal(
                                                foreign.id(), foreign.email(), foreign.name()),
                                        t,
                                        read))
                .isInstanceOf(TripNotFoundException.class);
        var result =
                decisions.decide(
                        principal(),
                        card.id(),
                        decision(card, "confirm", card.items().getFirst()),
                        false);
        assertThat(result.stale()).isTrue();
        assertThat(((Card) result.result()).items().getFirst().status()).isEqualTo("unavailable");
        assertThat(trips.execute(principal(), t).endDate()).isEqualTo(day);
    }

    @Test
    void tripChoicesRequireItineraryAndDuplicateCreateIsRedirectedUnlessExplicit() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        activity(trip, "Mirante", day);
        String question =
                "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Qual?\","
                        + "\"choices\":[\"Mirante às 9h\",\"Mirante às 15h\"]}";
        planAt(PlanningStage.GENERAL)
                .thenReturn(step(question))
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(1);
                            assertThat(context.get(context.size() - 2).content())
                                    .startsWith("Resultado de itinerary")
                                    .contains("Mirante");
                            assertThat(lastMessage(call))
                                    .isEqualTo(AtlasPrompts.correction("ungrounded_itinerary"));
                            // Reading it again, as the planner may, does not end the turn.
                            return readStep("itinerary");
                        })
                .thenReturn(step(question));
        var asked = turn(c, "Exclua o mirante");
        assertThat(reply(c, asked, ignored -> {}).blocks().getFirst().toString())
                .contains("question", "Mirante às 9h");

        String create =
                "{\"type\":\"proposal\",\"items\":[{\"action\":\"createActivity\",\"args\":"
                        + "{\"title\":\" mirante \",\"type\":\"LEISURE\",\"startDate\":\"2027-03-10\","
                        + "\"endDate\":\"2027-03-10\"%s}}]}";
        planAt(PlanningStage.GENERAL)
                .thenReturn(step(create.formatted("")))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call))
                                    .contains("Já existe a atividade", "updateActivity");
                            return step(create.formatted(",\"allowDuplicate\":true"));
                        });
        var duplicate = turn(c, "Crie outro Mirante no dia 10");
        var card = reply(c, duplicate, ignored -> {}).blocks().getFirst();
        assertThat(card.at("/items/0/preview/command/action").asString())
                .isEqualTo("createActivity");
        assertThat(card.at("/items/0/preview/after/title").asString().strip()).isEqualTo("mirante");
        assertThat(itinerary.execute(principal(), trip).days().getFirst().untimedItems())
                .hasSize(1);
    }

    @Test
    void webSearchFeedsReplyAndDegradesWhenSearchIsUnavailable() {
        var c = store.create(owner.id(), null).id();
        planAnyStage()
                .thenReturn(
                        searchStep("clima Recife abril"),
                        textStep(),
                        searchStep("eventos Recife abril"),
                        textStep());
        when(provider.search(anyString(), any()))
                .thenReturn(search("Abril é chuvoso.", "", "site-a.com"))
                .thenThrow(new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE));
        var contexts = new ArrayList<String>();
        replyWith()
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(2);
                            contexts.add(context.getLast().content());
                            return "Resposta.";
                        });
        var found = reply(c, turn(c, "Como é o clima em abril?"), ignored -> {});
        assertThat(found.blocks()).singleElement().satisfies(b -> assertThat(type(b)).isEqualTo("sources"));
        var failed = turn(c, "Tem eventos em abril?");
        var unavailable = reply(c, failed, ignored -> {});
        assertThat(unavailable.text()).isEqualTo("Resposta.");
        assertThat(unavailable.blocks()).isEmpty();
        assertThat(historyBlocks(c, failed.id())).isEmpty();
        assertThat(contexts.get(0))
                .contains("webSearch", "Abril é chuvoso.", "site-a.com")
                .doesNotContain("https://");
        assertThat(contexts.get(1)).contains("webSearch", "indisponível");
        verify(provider).search("clima Recife abril", SupportedLocale.PT_BR);
    }

    @Test
    void webSearchSourcesAreCappedPersistedAndReplayedWithoutSuggestions() {
        var c = store.create(owner.id(), null).id();
        planAnyStage()
                .thenReturn(searchStep("eventos Recife abril"), searchStep("clima Recife abril"), textStep());
        when(provider.search(anyString(), any()))
                .thenReturn(search("Festival em abril.", "<div>sugestões</div>", "a.com", "b.com", "a.com", "c.com"))
                .thenReturn(search("Chuvoso.", "", "c.com", "d.com", "e.com", "f.com"));
        replyWith().thenReturn("Há um festival.");
        var turn = turn(c, "Tem eventos em abril?");
        var live = reply(c, turn, ignored -> {}).blocks();
        assertThat(live).singleElement();
        var block = live.getFirst();
        assertThat(type(block)).isEqualTo("sources");
        assertThat(block.path("sources").valueStream().map(s -> s.path("title").asString()))
                .containsExactly("a.com", "b.com", "c.com", "d.com", "e.com");
        assertThat(block.at("/sources/0/url").asString()).isEqualTo("https://redirect/a.com/0");
        assertThat(block.path("searchSuggestions").valueStream().map(JsonNode::asString))
                .containsExactly("<div>sugestões</div>");
        var stored = block.deepCopy();
        ((tools.jackson.databind.node.ObjectNode) stored).remove("searchSuggestions");
        assertThat(historyBlocks(c, turn.id())).containsExactly(stored);
        assertThat(proposals.blocks(owner.id(), c, turn.id())).containsExactly(stored);
    }

    @Test
    void webSearchWithoutSourcesShowsOnlyLiveSuggestionsAndPersistsNoBlock() {
        var c = store.create(owner.id(), null).id();
        planAnyStage()
                .thenReturn(searchStep("clima Recife abril"), textStep())
                .thenReturn(searchStep("chuva Recife abril"), textStep());
        when(provider.search(anyString(), any()))
                .thenReturn(search("Abril é chuvoso.", "<div>s</div>"))
                .thenReturn(search("Chove em abril.", ""));
        replyWith().thenReturn("Abril é chuvoso.");
        var suggested = turn(c, "Como é o clima em abril?");
        var live = reply(c, suggested, ignored -> {}).blocks();
        assertThat(live).singleElement();
        assertThat(live.getFirst().path("sources").isEmpty()).isTrue();
        assertThat(live.getFirst().at("/searchSuggestions/0").asString()).isEqualTo("<div>s</div>");
        assertThat(historyBlocks(c, suggested.id())).isEmpty();
        var plain = turn(c, "Chove em abril?");
        assertThat(reply(c, plain, ignored -> {}).blocks()).isEmpty();
        assertThat(historyBlocks(c, plain.id())).isEmpty();
    }

    @Test
    void decidingAProposalKeepsTheTurnsSourcesBlock() {
        var c = store.create(owner.id(), null).id();
        planAnyStage()
                .thenReturn(
                        searchStep("melhor época Recife"),
                        step(
                                """
                                {"type":"proposal","items":[{"action":"createTrip","args":{"name":"Recife","country":{"code":"BR","name":"Brasil"},"startDate":"2027-03-10","endDate":"2027-03-12"}}]}
                                """));
        when(provider.search(anyString(), any())).thenReturn(search("Março é seco.", "", "a.com"));
        var turn = turn(c, "Crie uma viagem para Recife na melhor época");
        var blocks = reply(c, turn, ignored -> {}).blocks();
        assertThat(blocks).extracting(AtlasPlannerGuardsTest::type).containsExactly("sources", "proposal");
        var card = json.treeToValue(blocks.get(1), Card.class);
        assertThat(
                        decisions.decide(
                                        principal(),
                                        card.id(),
                                        decision(card, "confirm", card.items().getFirst()),
                                        false)
                                .stale())
                .isFalse();
        var stored = historyBlocks(c, turn.id());
        assertThat(stored).extracting(AtlasPlannerGuardsTest::type).containsExactly("sources", "proposal");
        assertThat(stored.get(0)).isEqualTo(blocks.get(0));
        assertThat(stored.get(1).path("revision").asInt()).isGreaterThan(card.revision());
    }

    AiProvider.Step searchStep(String query) {
        var step = json.createObjectNode().put("type", "read").put("action", "webSearch");
        step.putObject("args").put("query", query);
        return step(step.toString());
    }

    /** A search citing {@code titles} in order, each through its own redirect link. */
    static AiProvider.Search search(String text, String suggestions, String... titles) {
        var sources = new ArrayList<AiProvider.Source>();
        for (var title : titles)
            sources.add(new AiProvider.Source(title, "https://redirect/" + title + "/" + sources.size()));
        return new AiProvider.Search(text, sources, suggestions);
    }

    static String type(JsonNode block) {
        return block.path("type").asString();
    }

    List<JsonNode> historyBlocks(UUID conversation, long turn) {
        return store.history(owner.id(), conversation, 0, 20).items().stream()
                .filter(t -> t.id() == turn)
                .findFirst()
                .orElseThrow()
                .blocks();
    }

    @Test
    void repeatedGeneralReadAnswersWithDataAlreadyRead() {
        var c = store.create(owner.id(), null).id();
        planAnyStage().thenReturn(step("{\"type\":\"read\",\"action\":\"profile\",\"args\":{}}"));
        replyWith().thenReturn("Abra a viagem para mover a atividade.");
        var turn = turn(c, "Mova a Praia para amanhã");
        var reply = reply(c, turn, ignored -> {});
        assertThat(reply.text()).isEqualTo("Abra a viagem para mover a atividade.");
        verify(provider, times(2))
                .plan(anyString(), anyList(), anyList(), anyBoolean(), any(PlanningStage.class));
    }

    @Test
    void destinationInfoIntentForcesWebSearchBeforeReplyEvenOnDashboard() {
        var c = store.create(owner.id(), null).id();
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.DESTINATION_INFO, false));
        planAt(PlanningStage.WEB_LOOKUP)
                .thenReturn(step("{\"type\":\"read\",\"action\":\"profile\",\"args\":{}}"))
                .thenReturn(
                        step(
                                "{\"type\":\"read\",\"action\":\"webSearch\",\"args\":{\"query\":\"o que fazer em Triunfo\"}}"));
        planAt(PlanningStage.GENERAL).thenReturn(textStep());
        when(provider.search(anyString(), any()))
                .thenReturn(search("Teleférico e Pico do Papagaio.", ""));
        replyWith()
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(2);
                            assertThat(context.getLast().content()).contains("Pico do Papagaio");
                            return "Suba o teleférico.";
                        });
        var turn = turn(c, "O que fazer em Triunfo?");
        assertThat(reply(c, turn, ignored -> {}).text())
                .isEqualTo("Suba o teleférico.");
        verify(provider).search("o que fazer em Triunfo", SupportedLocale.PT_BR);
        verifyPlan(times(2), PlanningStage.WEB_LOOKUP);
    }

    @Test
    void writeConfirmationQuestionsAreRedirectedButPlainYesNoQuestionsSurvive() {
        var c = store.create(owner.id(), null).id();
        planAnyStage()
                .thenReturn(
                        step(
                                "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Tem certeza que deseja excluir?\",\"choices\":[\"Sim, excluir\",\"Cancelar\"]}"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call))
                                    .contains("cartão de proposta");
                            return step(
                                    "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Há crianças no grupo?\",\"choices\":[\"Sim\",\"Não\"]}");
                        });
        var turn = turn(c, "Apague tudo");
        assertThat(reply(c, turn, ignored -> {}).blocks().getFirst().toString())
                .contains("Há crianças no grupo?");
    }

    @Test
    void adviceRequestsNeverBecomeProposals() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var beach = activity(trip, "Praia", day);
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.ITINERARY_ADVICE, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStep("itinerary"));
        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        step(
                                "{\"type\":\"proposal\",\"items\":[{\"action\":\"updateActivity\",\"args\":{\"activityId\":\""
                                        + beach.id()
                                        + "\",\"startTime\":\"07:00\"}}]}"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("só uma sugestão");
                            return textStep();
                        });
        replyWith().thenReturn("Praia às 7h.");
        var turn = turn(c, "Onde cabe a praia?");
        assertThat(reply(c, turn, ignored -> {}).blocks()).isEmpty();
    }

    @Test
    void guardsCreateTripTravelersAndMultiTravelerBatches() {
        var dashboard = store.create(owner.id(), null).id();
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.GENERAL, false));
        var badCreate =
                step(
                        "{\"type\":\"proposal\",\"items\":[{\"action\":\"createTrip\",\"args\":{\"name\":\"Petrópolis\",\"country\":{\"code\":\"BR\",\"name\":\"Brasil\"},\"startDate\":\"2027-07-17\",\"endDate\":\"2027-07-21\",\"travelers\":[{\"travelerId\":\"%s\",\"name\":\"Misturado\"}]}}]}"
                                .formatted(UUID.randomUUID()));
        planAnyStage().thenReturn(badCreate, badCreate);

        var rejectedCreate = reply(dashboard, turn(dashboard, "Cria"), ignored -> {});
        assertThat(rejectedCreate.blocks()).isEmpty();

        var tripConv = store.create(owner.id(), null).id();
        proposeTrip(tripConv);

        // Multiple addTraveler items are accepted in one proposal card.
        planAnyStage()
                .thenReturn(
                        step(
                                "{\"type\":\"proposal\",\"items\":[{\"action\":\"addTraveler\",\"args\":{\"name\":\"Carlos\",\"ageGroup\":\"adult\"}},{\"action\":\"addTraveler\",\"args\":{\"name\":\"Helena\",\"ageGroup\":\"adult\"}}]}"));
        var multiAdd = reply(tripConv, turn(tripConv, "Inclui Carlos e Helena"), ignored -> {});
        assertThat(multiAdd.blocks()).hasSize(1);
        assertThat(multiAdd.blocks().getFirst().path("items")).hasSize(2);

        // Mixing addTraveler with updateTrip.profile.travelerCount is still rejected.
        var mixed =
                step(
                        "{\"type\":\"proposal\",\"items\":[{\"action\":\"addTraveler\",\"args\":{\"name\":\"Ana\"}},{\"action\":\"updateTrip\",\"args\":{\"profile\":{\"travelerCount\":3}}}]}");
        planAnyStage().thenReturn(mixed, mixed);
        var mixedCount = reply(tripConv, turn(tripConv, "Inclui Ana e ajusta"), ignored -> {});
        assertThat(mixedCount.blocks()).isEmpty();

        // updateTrip rejects inline travelers field.
        var badUpdate =
                step(
                        "{\"type\":\"proposal\",\"items\":[{\"action\":\"updateTrip\",\"args\":{\"travelers\":[{\"name\":\"Ana\"}]}}]}");
        planAnyStage().thenReturn(badUpdate, badUpdate);
        var rejectedUpdate = reply(tripConv, turn(tripConv, "Coloca Ana"), ignored -> {});
        assertThat(rejectedUpdate.blocks()).isEmpty();
    }

    @Test
    void optionsValidationGivesSpecificCorrectionsAndDeduplicatesWithPrefix() {
        var c = store.create(owner.id(), null).id();
        when(places.searchText(eq(principal()), any()))
                .thenReturn(
                        List.of(
                                new PlaceSearchResult("orq-1", "Orquidário Binot", "Petrópolis, RJ"),
                                new PlaceSearchResult("cerv-1", "Cervejaria Bohemia", "Petrópolis, RJ")));

        // 1. Overlong options.text triggers option_text correction and recovers on retry.
        String longText = "x".repeat(501);
        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Orquidário Binot\"}}"),
                        step("{\"type\":\"options\",\"text\":\"" + longText + "\",\"mode\":\"multi\",\"ids\":[\"orq-1\"]}"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("até 500 caracteres");
                            return step("{\"type\":\"options\",\"text\":\"Veja os locais encontrados.\",\"mode\":\"multi\",\"ids\":[\"places/orq-1\",\"orq-1\",\"cerv-1\"]}");
                        });
        replyWith().thenReturn("Aqui estão os detalhes e imagens.");
        var textRecovered = reply(c, turn(c, "Fale sobre eles"), ignored -> {});
        assertThat(textRecovered.blocks()).singleElement().satisfies(block -> {
            assertThat(type(block)).isEqualTo("options");
            assertThat(block.path("options").valueStream().map(o -> o.path("placeId").asString()))
                    .containsExactly("orq-1", "cerv-1");
        });

        // 2. Unknown option ID triggers option_ids correction and recovers on retry.
        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Cervejaria Bohemia\"}}"),
                        step("{\"type\":\"options\",\"text\":\"Escolha:\",\"mode\":\"multi\",\"ids\":[\"inventado\"]}"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("placeIds exatos");
                            return step("{\"type\":\"options\",\"text\":\"Confira os locais.\",\"mode\":\"multi\",\"ids\":[\"cerv-1\"]}");
                        });
        replyWith().thenReturn("A Cervejaria Bohemia é uma cervejaria histórica.");
        var idsRecovered = reply(c, turn(c, "Mostre a cervejaria"), ignored -> {});
        assertThat(idsRecovered.blocks()).singleElement().satisfies(block -> {
            assertThat(type(block)).isEqualTo("options");
            assertThat(block.at("/options/0/placeId").asString()).isEqualTo("cerv-1");
        });
    }

    @Test
    void destinationInfoSupportsWebSearchPlusThreePlacesAndOptionsWithSources() {
        var c = store.create(owner.id(), null).id();
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.DESTINATION_INFO, false));
        when(provider.search(anyString(), any()))
                .thenReturn(search("Orquidário, Cervejaria e Museu em Petrópolis.", "", "guia-petropolis.com"));
        when(places.searchText(eq(principal()), any()))
                .thenReturn(List.of(new PlaceSearchResult("p1", "Orquidário Binot", "Petrópolis")))
                .thenReturn(List.of(new PlaceSearchResult("p2", "Cervejaria Bohemia", "Petrópolis")))
                .thenReturn(List.of(new PlaceSearchResult("p3", "Museu Imperial", "Petrópolis")));
        planAt(PlanningStage.WEB_LOOKUP).thenReturn(searchStep("Orquidário Bohemia Museu Petrópolis"));
        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Orquidário Binot\"}}"),
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Cervejaria Bohemia\"}}"),
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Museu Imperial\"}}"),
                        step("{\"type\":\"options\",\"text\":\"Confira os três locais:\",\"mode\":\"multi\",\"ids\":[\"p1\",\"p2\",\"p3\"]}"));
        optionsReplyWith()
                .thenReturn(
                        new AiProvider.OptionsReply(
                                "Explicação dos três locais.", List.of("Flores.", "Cerveja.", "História.")));

        var reply = reply(c, turn(c, "Me fale desses três e quero imagens"), ignored -> {});
        assertThat(reply.text()).isEqualTo("Explicação dos três locais.");
        assertThat(reply.blocks()).extracting(AtlasPlannerGuardsTest::type).containsExactly("options", "sources");
        assertThat(reply.blocks().getFirst().path("options")).hasSize(3);
    }

    @Test
    void exceedingGeneralReadLimitAnswersWithCollectedDataInsteadOfClarify() {
        var c = store.create(owner.id(), null).id();
        when(places.searchText(eq(principal()), any()))
                .thenReturn(List.of(new PlaceSearchResult("p", "Local", "Endereço")));
        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"L1\"}}"),
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"L2\"}}"),
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"L3\"}}"),
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"L4\"}}"),
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"L5\"}}"),
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"L6\"}}"));
        replyWith().thenReturn("Resumo com o que já consultei.");

        var reply = reply(c, turn(c, "Busque vários lugares"), ignored -> {});
        assertThat(reply.text()).isEqualTo("Resumo com o que já consultei.");
        assertThat(reply.blocks()).isEmpty();
        verify(places, times(5)).searchText(eq(principal()), any());
    }

    @Test
    void placesUnavailableAndTimeoutDegradeGracefullyWithoutFailingTurn() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var place =
                json.readValue(
                        "{\"placeId\":\"anchor\",\"displayName\":\"Museu\",\"latitude\":-22.5,\"longitude\":-43.17}",
                        ActivityPlace.class);
        var anchor =
                createActivity.execute(
                        principal(),
                        trip,
                        new ActivityDetails(
                                ActivityType.LEISURE, null, "Museu", place, day, day, null, null, null, null, null));
        when(places.searchText(eq(principal()), any()))
                .thenThrow(new PlacesUnavailableException("Google Places down"));
        when(places.searchNearby(eq(principal()), any()))
                .thenThrow(new PlacesTimeoutException("Google Places timeout", null));
        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Orquidário Binot\"}}"),
                        step(
                                "{\"type\":\"read\",\"action\":\"placesNearby\",\"args\":{\"activityId\":\""
                                        + anchor.id()
                                        + "\",\"includedType\":\"restaurant\"}}"),
                        textStep());
        replyWith()
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(2);
                            assertThat(context.getLast().content()).contains("Google Places está indisponível");
                            return "Não consegui buscar fotos agora; veja no Google.";
                        });

        var reply = reply(c, turn(c, "Quero fotos do Orquidário e restaurantes perto"), ignored -> {});
        assertThat(reply.text()).isEqualTo("Não consegui buscar fotos agora; veja no Google.");
        assertThat(reply.blocks()).isEmpty();
    }

    @Test
    void deckPicksRequireCreateActivityProposalWithPlaceIdOrSingleQuestion() {
        var c = store.create(owner.id(), null).id();
        proposeTrip(c);
        when(places.searchText(eq(principal()), any()))
                .thenReturn(
                        List.of(
                                new PlaceSearchResult("r1", "Tasca do Chico", "Lisboa"),
                                new PlaceSearchResult("r2", "Taberna da Rua", "Lisboa")));
        doReturn(simplePlace("r1", "Tasca do Chico"))
                .when(placeDetails)
                .execute(eq(principal()), eq(new PlaceDetailsQuery("r1", null)));
        doReturn(simplePlace("r2", "Taberna da Rua"))
                .when(placeDetails)
                .execute(eq(principal()), eq(new PlaceDetailsQuery("r2", null)));

        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Restaurantes\"}}"),
                        step("{\"type\":\"options\",\"text\":\"Escolha:\",\"mode\":\"multi\",\"ids\":[\"r1\",\"r2\"]}"));
        optionsReplyWith().thenReturn(new AiProvider.OptionsReply("Boas opções.", List.of("A.", "B.")));
        var deckTurn = turn(c, "Onde comer?");
        reply(c, deckTurn, ignored -> {});

        // 1. Prose is rejected with unproposed_pick and recovers with a full proposal.
        var pick = chat.travelerMessage(owner.id(), c, null, new AtlasChat.Choice(deckTurn.id(), List.of("r1", "r2")));
        planAnyStage()
                .thenReturn(textStep())
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("createActivity e o placeId exato");
                            return step(
                                    "{\"type\":\"proposal\",\"items\":["
                                            + "{\"action\":\"createActivity\",\"args\":{\"title\":\"Tasca do Chico\",\"type\":\"FOOD\",\"startDate\":\"2027-03-10\",\"placeId\":\"r1\"}},"
                                            + "{\"action\":\"createActivity\",\"args\":{\"title\":\"Taberna da Rua\",\"type\":\"FOOD\",\"startDate\":\"2027-03-11\",\"placeId\":\"r2\"}}"
                                            + "]}");
                        });
        var pickTurn1 = store.reserve(owner.id(), c, UUID.randomUUID(), pick.text()).turn();
        var proposed1 =
                chat.reply(principal(), c, pickTurn1, null, ignored -> {}, AtlasProgress.NONE, pick, null);
        assertThat(proposed1.blocks()).singleElement().satisfies(block -> {
            assertThat(type(block)).isEqualTo("proposal");
            assertThat(block.path("items")).hasSize(2);
            assertThat(block.at("/items/0/preview/after/place/placeId").asString()).isEqualTo("r1");
            assertThat(block.at("/items/1/preview/after/place/placeId").asString()).isEqualTo("r2");
        });

        // 2. Omitting one picked placeId is rejected with missing_picked_places and recovers on retry.
        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"proposal\",\"items\":[{\"action\":\"createActivity\",\"args\":{\"title\":\"Tasca do Chico\",\"type\":\"FOOD\",\"startDate\":\"2027-03-10\",\"placeId\":\"r1\"}}]}"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("cada local escolhido no deck");
                            return step(
                                    "{\"type\":\"proposal\",\"items\":["
                                            + "{\"action\":\"createActivity\",\"args\":{\"title\":\"Tasca do Chico\",\"type\":\"FOOD\",\"startDate\":\"2027-03-10\",\"placeId\":\"r1\"}},"
                                            + "{\"action\":\"createActivity\",\"args\":{\"title\":\"Taberna da Rua\",\"type\":\"FOOD\",\"startDate\":\"2027-03-11\",\"placeId\":\"r2\"}}"
                                            + "]}");
                        });
        var pickTurn2 = store.reserve(owner.id(), c, UUID.randomUUID(), pick.text()).turn();
        var proposed2 =
                chat.reply(principal(), c, pickTurn2, null, ignored -> {}, AtlasProgress.NONE, pick, null);
        assertThat(proposed2.blocks()).singleElement().satisfies(block -> {
            assertThat(type(block)).isEqualTo("proposal");
            assertThat(block.path("items")).hasSize(2);
        });

        // 3. A single clarifying question (with or without choices) is accepted when the day or time is missing.
        var missingDayTurn = store.reserve(owner.id(), c, UUID.randomUUID(), pick.text()).turn();
        planAnyStage().thenReturn(questionStep("single", "Para qual dia e horário?", "10 de março", "11 de março"));
        var asked =
                chat.reply(principal(), c, missingDayTurn, null, ignored -> {}, AtlasProgress.NONE, pick, null);
        assertThat(asked.blocks()).singleElement().satisfies(block -> assertThat(type(block)).isEqualTo("question"));
    }

    @Test
    void moreOptionsValidatesTargetAndExcludesShownPlacesAcrossChain() throws Exception {
        var c = store.create(owner.id(), null).id();
        proposeTrip(c);
        when(places.searchText(eq(principal()), any()))
                .thenReturn(
                        List.of(
                                new PlaceSearchResult("r1", "Tasca 1", "Lisboa"),
                                new PlaceSearchResult("r2", "Tasca 2", "Lisboa")))
                .thenReturn(
                        List.of(
                                new PlaceSearchResult("r1", "Tasca 1", "Lisboa"),
                                new PlaceSearchResult("r3", "Tasca 3", "Lisboa"),
                                new PlaceSearchResult("r4", "Tasca 4", "Lisboa")))
                .thenReturn(
                        List.of(
                                new PlaceSearchResult("r1", "Tasca 1", "Lisboa"),
                                new PlaceSearchResult("r3", "Tasca 3", "Lisboa"),
                                new PlaceSearchResult("r4", "Tasca 4", "Lisboa")))
                .thenReturn(
                        List.of(
                                new PlaceSearchResult("r1", "Tasca 1", "Lisboa"),
                                new PlaceSearchResult("r3", "Tasca 3", "Lisboa")));

        // Question turn rejects "more-options" with 400.
        planAnyStage().thenReturn(questionStep("single", "Qual região?", "Centro", "Beira-mar"));
        var questionTurn = turn(c, "Me ajude a escolher");
        reply(c, questionTurn, ignored -> {});
        var badQuestionChoice =
                request("/" + c + "/messages")
                        .POST(
                                HttpRequest.BodyPublishers.ofString(
                                        "{\"clientMessageId\":\""
                                                + UUID.randomUUID()
                                                + "\",\"choice\":{\"turnId\":"
                                                + questionTurn.id()
                                                + ",\"ids\":[\"more-options\"]}}"))
                        .build();
        assertThat(client.send(badQuestionChoice, HttpResponse.BodyHandlers.ofString()).statusCode())
                .isEqualTo(400);

        // Round 1 options turn: [r1, r2].
        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Restaurantes\"}}"),
                        step("{\"type\":\"options\",\"text\":\"Veja opções:\",\"mode\":\"multi\",\"ids\":[\"r1\",\"r2\"]}"));
        optionsReplyWith().thenReturn(new AiProvider.OptionsReply("Primeira leva.", List.of("N1.", "N2.")));
        var round1Turn = turn(c, "Onde comer?");
        reply(c, round1Turn, ignored -> {});

        // Mixing more-options with a placeId returns 400; another user's turn returns 404.
        var mixedChoice =
                request("/" + c + "/messages")
                        .POST(
                                HttpRequest.BodyPublishers.ofString(
                                        "{\"clientMessageId\":\""
                                                + UUID.randomUUID()
                                                + "\",\"choice\":{\"turnId\":"
                                                + round1Turn.id()
                                                + ",\"ids\":[\"more-options\",\"r1\"]}}"))
                        .build();
        assertThat(client.send(mixedChoice, HttpResponse.BodyHandlers.ofString()).statusCode())
                .isEqualTo(400);
        var foreignUser = user();
        assertThatThrownBy(
                        () ->
                                chat.travelerMessage(
                                        foreignUser.id(),
                                        c,
                                        null,
                                        new AtlasChat.Choice(round1Turn.id(), List.of(AtlasChat.MORE_OPTIONS_ID))))
                .isInstanceOf(ConversationFailure.class);

        // Round 2a more-options: rejects prose without search, filters out r1 before model, accepts [r3, r4].
        var more1 =
                chat.travelerMessage(
                        owner.id(), c, null, new AtlasChat.Choice(round1Turn.id(), List.of(AtlasChat.MORE_OPTIONS_ID)));
        assertThat(more1.optionsChoice().moreOptions()).isTrue();
        planAnyStage()
                .thenReturn(textStep())
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("nova busca com placesText");
                            return step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Bistrôs\"}}");
                        })
                .thenAnswer(
                        call -> {
                            String seen = lastMessage(call);
                            assertThat(seen).doesNotContain("r1").contains("r3", "r4");
                            return step("{\"type\":\"options\",\"text\":\"Mais opções:\",\"mode\":\"multi\",\"ids\":[\"r3\",\"r4\"]}");
                        });
        optionsReplyWith().thenReturn(new AiProvider.OptionsReply("Segunda leva.", List.of("N3.", "N4.")));
        var round2aTurn = store.reserve(owner.id(), c, UUID.randomUUID(), more1.text()).turn();
        var round2aReply =
                chat.reply(principal(), c, round2aTurn, null, ignored -> {}, AtlasProgress.NONE, more1, null);
        assertThat(round2aReply.blocks()).singleElement().satisfies(block -> {
            assertThat(type(block)).isEqualTo("options");
            assertThat(block.path("options").valueStream().map(o -> o.path("placeId").asString()))
                    .containsExactly("r3", "r4");
        });

        // Round 2b more-options on round1: rejects excluded r1 in options, then accepts [r3, r4].
        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Tabernas\"}}"),
                        step("{\"type\":\"options\",\"text\":\"Mais opções:\",\"mode\":\"multi\",\"ids\":[\"r1\",\"r3\"]}"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("placeIds exatos");
                            return step("{\"type\":\"options\",\"text\":\"Mais opções:\",\"mode\":\"multi\",\"ids\":[\"r3\",\"r4\"]}");
                        });
        optionsReplyWith().thenReturn(new AiProvider.OptionsReply("Segunda leva.", List.of("N3.", "N4.")));
        var round2Turn = store.reserve(owner.id(), c, UUID.randomUUID(), more1.text()).turn();
        var round2Reply =
                chat.reply(principal(), c, round2Turn, null, ignored -> {}, AtlasProgress.NONE, more1, null);
        assertThat(round2Reply.blocks()).singleElement().satisfies(block -> {
            assertThat(type(block)).isEqualTo("options");
            assertThat(block.path("options").valueStream().map(o -> o.path("placeId").asString()))
                    .containsExactly("r3", "r4");
        });

        // Round 3 chained more-options: excludes both round 1 (r1, r2) and round 2 (r3, r4), leaving [] -> text allowed.
        var more2 =
                chat.travelerMessage(
                        owner.id(), c, null, new AtlasChat.Choice(round2Turn.id(), List.of(AtlasChat.MORE_OPTIONS_ID)));
        planAnyStage()
                .thenReturn(step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"Cafés\"}}"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).endsWith(": []");
                            return textStep();
                        });
        replyWith().thenReturn("Não encontrei outros restaurantes diferentes por perto.");
        var round3Turn = store.reserve(owner.id(), c, UUID.randomUUID(), more2.text()).turn();
        var round3Reply =
                chat.reply(principal(), c, round3Turn, null, ignored -> {}, AtlasProgress.NONE, more2, null);
        assertThat(round3Reply.blocks()).isEmpty();
        assertThat(round3Reply.text()).contains("Não encontrei");
    }

    @Test
    void plannerRecoversFromTripDatesConflictWithDedicatedCorrectionAndShiftActivities() {
        var c = store.create(owner.id(), null).id();
        UUID tripId = proposeTrip(c);
        activity(tripId, "Museu", java.time.LocalDate.of(2027, 3, 10));
        activity(tripId, "Praia", java.time.LocalDate.of(2027, 3, 12));

        planAnyStage()
                .thenReturn(
                        step(
                                """
                                {"type":"proposal","items":[{"action":"updateTrip","args":{"startDate":"2027-03-05","endDate":"2027-03-07"}}]}
                                """))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("2 atividade(s)", "shiftActivities");
                            return step(
                                    """
                                    {"type":"proposal","items":[{"action":"updateTrip","args":{"startDate":"2027-03-05","endDate":"2027-03-07","shiftActivities":true}}]}
                                    """);
                        });

        var result = reply(c, turn(c, "Muda a viagem para 5 a 7 de março mantendo o roteiro"), ignored -> {});
        assertThat(result.blocks()).singleElement().satisfies(block -> {
            assertThat(type(block)).isEqualTo("proposal");
            assertThat(block.at("/items/0/preview/after/startDate").asString()).isEqualTo("2027-03-05");
            assertThat(block.at("/items/0/preview/after/shiftedActivitiesCount").asInt()).isEqualTo(2);
        });
    }

    private static Place simplePlace(String id, String name) {
        return new Place(
                id, name, "Lisboa, Portugal", null, null, "restaurant", List.of("restaurant"),
                4.5, 100, List.of(), null, null, null, null, null, List.of());
    }
}
