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
import com.poente.api.places.domain.PlaceSearchResult;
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
        assertThat(chat.reply(principal(), c, turn, ignored -> {}).blocks()).isEmpty();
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
        assertThat(chat.reply(principal(), c, invalid, ignored -> {}).blocks()).isEmpty();
        verify(provider, times(2))
                .plan(anyString(), anyList(), anyList(), anyBoolean(), any(PlanningStage.class));
        planAnyStage()
                .thenReturn(
                        step(
                                """
                                {"type":"read","action":"placesText","args":{"textQuery":"Parques"}}
                                """));
        var repeated = turn(c, "Quais parques?");
        assertThat(chat.reply(principal(), c, repeated, ignored -> {}).blocks()).isEmpty();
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
        var asked = chat.reply(principal(), conversation, turn(conversation, "Leva o grupo do Natal"), ignored -> {});
        assertThat(asked.blocks()).singleElement().satisfies(block -> {
            assertThat(block.path("type").asString()).isEqualTo("question");
            assertThat(block.at("/choices/0/label").asString()).isEqualTo("Natal de 2024");
        });

        var ungrounded = step("""
                {"type":"question","text":"Qual viagem?","mode":"single","choices":["Natal de 2024","Viagem inventada"]}
                """);
        planAnyStage().thenReturn(readSources, ungrounded, ungrounded);
        var refused = chat.reply(principal(), conversation, turn(conversation, "Qual era o grupo?"), ignored -> {});
        assertThat(refused.blocks()).isEmpty();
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
                proposals.decide(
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
                            assertThat(lastMessage(call))
                                    .contains("Consulte itinerary antes de oferecer opções");
                            return readStep("itinerary");
                        })
                .thenReturn(step(question));
        var asked = turn(c, "Exclua o mirante");
        assertThat(chat.reply(principal(), c, asked, ignored -> {}).blocks().getFirst().toString())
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
        var card = chat.reply(principal(), c, duplicate, ignored -> {}).blocks().getFirst();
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
        when(provider.search(anyString()))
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
        var found = chat.reply(principal(), c, turn(c, "Como é o clima em abril?"), ignored -> {});
        assertThat(found.blocks()).singleElement().satisfies(b -> assertThat(type(b)).isEqualTo("sources"));
        var failed = turn(c, "Tem eventos em abril?");
        var unavailable = chat.reply(principal(), c, failed, ignored -> {});
        assertThat(unavailable.text()).isEqualTo("Resposta.");
        assertThat(unavailable.blocks()).isEmpty();
        assertThat(historyBlocks(c, failed.id())).isEmpty();
        assertThat(contexts.get(0))
                .contains("webSearch", "Abril é chuvoso.", "site-a.com")
                .doesNotContain("https://");
        assertThat(contexts.get(1)).contains("webSearch", "indisponível");
        verify(provider).search("clima Recife abril");
    }

    @Test
    void webSearchSourcesAreCappedPersistedAndReplayedWithoutSuggestions() {
        var c = store.create(owner.id(), null).id();
        planAnyStage()
                .thenReturn(searchStep("eventos Recife abril"), searchStep("clima Recife abril"), textStep());
        when(provider.search(anyString()))
                .thenReturn(search("Festival em abril.", "<div>sugestões</div>", "a.com", "b.com", "a.com", "c.com"))
                .thenReturn(search("Chuvoso.", "", "c.com", "d.com", "e.com", "f.com"));
        replyWith().thenReturn("Há um festival.");
        var turn = turn(c, "Tem eventos em abril?");
        var live = chat.reply(principal(), c, turn, ignored -> {}).blocks();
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
        when(provider.search(anyString()))
                .thenReturn(search("Abril é chuvoso.", "<div>s</div>"))
                .thenReturn(search("Chove em abril.", ""));
        replyWith().thenReturn("Abril é chuvoso.");
        var suggested = turn(c, "Como é o clima em abril?");
        var live = chat.reply(principal(), c, suggested, ignored -> {}).blocks();
        assertThat(live).singleElement();
        assertThat(live.getFirst().path("sources").isEmpty()).isTrue();
        assertThat(live.getFirst().at("/searchSuggestions/0").asString()).isEqualTo("<div>s</div>");
        assertThat(historyBlocks(c, suggested.id())).isEmpty();
        var plain = turn(c, "Chove em abril?");
        assertThat(chat.reply(principal(), c, plain, ignored -> {}).blocks()).isEmpty();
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
        when(provider.search(anyString())).thenReturn(search("Março é seco.", "", "a.com"));
        var turn = turn(c, "Crie uma viagem para Recife na melhor época");
        var blocks = chat.reply(principal(), c, turn, ignored -> {}).blocks();
        assertThat(blocks).extracting(AtlasPlannerGuardsTest::type).containsExactly("sources", "proposal");
        var card = json.treeToValue(blocks.get(1), Card.class);
        assertThat(
                        proposals.decide(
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
        var reply = chat.reply(principal(), c, turn, ignored -> {});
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
        when(provider.search(anyString()))
                .thenReturn(search("Teleférico e Pico do Papagaio.", ""));
        replyWith()
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(2);
                            assertThat(context.getLast().content()).contains("Pico do Papagaio");
                            return "Suba o teleférico.";
                        });
        var turn = turn(c, "O que fazer em Triunfo?");
        assertThat(chat.reply(principal(), c, turn, ignored -> {}).text())
                .isEqualTo("Suba o teleférico.");
        verify(provider).search("o que fazer em Triunfo");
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
        assertThat(chat.reply(principal(), c, turn, ignored -> {}).blocks().getFirst().toString())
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
        assertThat(chat.reply(principal(), c, turn, ignored -> {}).blocks()).isEmpty();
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

        var rejectedCreate = chat.reply(principal(), dashboard, turn(dashboard, "Cria"), ignored -> {});
        assertThat(rejectedCreate.blocks()).isEmpty();

        var tripConv = store.create(owner.id(), null).id();
        proposeTrip(tripConv);

        // Multiple addTraveler items are accepted in one proposal card.
        planAnyStage()
                .thenReturn(
                        step(
                                "{\"type\":\"proposal\",\"items\":[{\"action\":\"addTraveler\",\"args\":{\"name\":\"Carlos\",\"ageGroup\":\"adult\"}},{\"action\":\"addTraveler\",\"args\":{\"name\":\"Helena\",\"ageGroup\":\"adult\"}}]}"));
        var multiAdd = chat.reply(principal(), tripConv, turn(tripConv, "Inclui Carlos e Helena"), ignored -> {});
        assertThat(multiAdd.blocks()).hasSize(1);
        assertThat(multiAdd.blocks().getFirst().path("items")).hasSize(2);

        // Mixing addTraveler with updateTrip.profile.travelerCount is still rejected.
        var mixed =
                step(
                        "{\"type\":\"proposal\",\"items\":[{\"action\":\"addTraveler\",\"args\":{\"name\":\"Ana\"}},{\"action\":\"updateTrip\",\"args\":{\"profile\":{\"travelerCount\":3}}}]}");
        planAnyStage().thenReturn(mixed, mixed);
        var mixedCount = chat.reply(principal(), tripConv, turn(tripConv, "Inclui Ana e ajusta"), ignored -> {});
        assertThat(mixedCount.blocks()).isEmpty();

        // updateTrip rejects inline travelers field.
        var badUpdate =
                step(
                        "{\"type\":\"proposal\",\"items\":[{\"action\":\"updateTrip\",\"args\":{\"travelers\":[{\"name\":\"Ana\"}]}}]}");
        planAnyStage().thenReturn(badUpdate, badUpdate);
        var rejectedUpdate = chat.reply(principal(), tripConv, turn(tripConv, "Coloca Ana"), ignored -> {});
        assertThat(rejectedUpdate.blocks()).isEmpty();
    }
}
