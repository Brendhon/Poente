package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.*;
import com.poente.api.assistant.application.port.*;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import com.poente.api.assistant.application.port.ProposalRepository.*;
import com.poente.api.assistant.domain.*;
import com.poente.api.assistant.infrastructure.web.AtlasController;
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
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.*;

/** Chat streaming, replay, compaction, conversation isolation and account cascade. */
class AtlasConversationTest extends AtlasTestSupport {
    @ParameterizedTest
    // A cards reply that fails or comes back empty keeps the cards under the block's title.
    @CsvSource({"options,Peskesi", "text,Salvei a alteração", "failure,Não consegui concluir", "null,Em Heraklion"})
    void closingDecisionStreamsOneReadOnlyReplyAndReplaysIt(String outcome, String expected) throws Exception {
        UUID conversation = store.create(owner.id(), null).id();
        proposeTrip(conversation);
        var card = offer(conversation, """
                [{"action":"createActivity","args":{"title":"Cafe Avissinia","type":"FOOD","startDate":"2027-03-10","endDate":"2027-03-10"}},
                 {"action":"createActivity","args":{"title":"Maiandros","type":"FOOD","startDate":"2027-03-11","endDate":"2027-03-11"}}]
                """);
        var partial = decision(card, "confirm", card.items().getFirst());
        var accepted = (Card) decisions.decide(principal(), card.id(), partial, false).result();
        assertThat(continueAfter(conversation, partial.decisionId()).statusCode()).isEqualTo(409);
        var closing = decision(accepted, "reject", accepted.items().getLast());
        decisions.decide(principal(), card.id(), closing, false);

        when(places.searchText(any(), any())).thenReturn(List.of(new PlaceSearchResult("heraklion-1", "Peskesi", "Heraklion")));
        planAnyStage().thenReturn(
                step("""
                        {"type":"read","action":"placesText","args":{"textQuery":"restaurantes tradicionais em Heraklion"}}
                        """),
                step(outcome.equals("text") ? "{\"type\":\"text\"}" : """
                        {"type":"options","mode":"multi","text":"Em Heraklion, veja esta opção.","ids":["heraklion-1"]}
                        """));
        when(provider.streamReply(any(), anyString(), anyList(), anyInt(), any()))
                .thenAnswer(call -> switch (outcome) {
                    case "failure" -> throw new IllegalStateException("Unexpected generation failure");
                    case "null" -> null;
                    default -> throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
                });
        when(provider.optionsReply(anyString(), anyList(), anyInt()))
                .thenAnswer(call -> switch (outcome) {
                    case "failure" -> throw new IllegalStateException("Unexpected generation failure");
                    case "null" -> null;
                    default -> throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
                });
        clearInvocations(provider, places);

        UUID other = store.create(user().id(), null).id();
        assertThat(continueAfter(other, closing.decisionId()).statusCode()).isEqualTo(404);
        var manual = store.reserve(owner.id(), conversation, UUID.randomUUID(), "Minha pergunta");
        assertThat(continueAfter(conversation, closing.decisionId()).statusCode()).isEqualTo(409);
        store.finish(manual.turn().id(), "Resposta à minha pergunta");

        var response = continueAfter(conversation, closing.decisionId());
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).contains("event: done", "Salvei a alteração", expected)
                .doesNotContain("Não consegui trazer opções de lugares");
        var replay = continueAfter(conversation, closing.decisionId());
        assertThat(replay.body()).contains("event: done", expected).doesNotContain("event: delta");
        verify(places).searchText(any(), any());
        verify(provider, times(2)).plan(anyString(), anyList(), argThat(caps -> caps.stream()
                .allMatch(AtlasActions.Capability::readOnly)), anyBoolean(), eq(PlanningStage.GENERAL));
        assertThat(store.history(owner.id(), conversation, 0, 20).items())
                .filteredOn(turn -> turn.clientMessageId().equals(closing.decisionId()))
                .singleElement().satisfies(turn -> {
                    assertThat(turn.question()).isEmpty();
                    assertThat(turn.answer()).contains("Salvei a alteração");
                });
    }

    private HttpResponse<String> continueAfter(UUID conversation, UUID decisionId) throws Exception {
        var req = request("/" + conversation + "/messages").header("Accept", "text/event-stream")
                .POST(HttpRequest.BodyPublishers.ofString("{\"afterDecisionId\":\"" + decisionId + "\"}"))
                .build();
        return client.send(req, HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void manualCompactionIsExclusiveAndFailureKeepsHistory() throws Exception {
        UUID id = store.create(owner.id(), null).id();
        for (int i = 0; i < 5; i++)
            store.finish(
                    store.reserve(owner.id(), id, UUID.randomUUID(), "Destino " + i).turn().id(),
                    "Entendido");
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        when(provider.streamReply(any(), anyString(), anyList(), anyInt(), any()))
                .thenAnswer(
                        call -> {
                            entered.countDown();
                            release.await(5, TimeUnit.SECONDS);
                            throw new ConversationFailure(
                                    ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
                        })
                .thenReturn("Destinos registrados.");
        var first = CompletableFuture.runAsync(() -> chat.compact(owner.id(), id));
        try {
            assertThat(entered.await(5, TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(() -> chat.compact(owner.id(), id))
                    .isInstanceOf(ConversationFailure.class);
            assertThatThrownBy(() -> store.reserve(owner.id(), id, UUID.randomUUID(), "nova"))
                    .isInstanceOf(ConversationFailure.class);
        } finally {
            release.countDown();
        }
        assertThatThrownBy(first::join).hasCauseInstanceOf(ConversationFailure.class);
        assertThat(store.memory(owner.id(), id).compactedUntilMessageId()).isZero();
        assertThat(chat.compact(owner.id(), id).compactedUntilMessageId()).isPositive();
        verify(provider, times(2)).streamReply(any(), anyString(), anyList(), anyInt(), any());
    }

    @Test
    void failedAutoCompactionAnswersFromRecentTurnsAndRetriesNextTurn() {
        var id = store.create(owner.id(), null).id();
        var principal = new AuthPrincipal(owner.id(), null, null);
        var steps = new ArrayList<AtlasProgress.Step>();
        var prompts = new ArrayList<String>();
        var compactions = new AtomicInteger();
        when(provider.streamReply(any(), anyString(), anyList(), anyInt(), any()))
                .thenAnswer(
                        call -> {
                            if (call.getArgument(0) == AiProvider.Operation.COMPACT) {
                                if (compactions.getAndIncrement() == 0)
                                    throw new ConversationFailure(
                                            ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
                                return "Fatos: viagem com criança.";
                            }
                            List<AssistantMessage> messages = call.getArgument(2);
                            prompts.add(
                                    String.join(
                                            "\n",
                                            messages.stream()
                                                    .map(AssistantMessage::content)
                                                    .toList()));
                            return "Entendido.";
                        });
        Consumer<String> ask =
                question ->
                        chat.reply(
                                principal,
                                id,
                                store.reserve(owner.id(), id, UUID.randomUUID(), question).turn(),
                                null,
                                s -> {},
                                (step, detail) -> steps.add(step));
        ask.accept("Turno 00");
        assertThat(steps).doesNotContain(AtlasProgress.Step.MEMORY);
        for (int i = 1; i < 10; i++)
            store.finish(
                    store.reserve(owner.id(), id, UUID.randomUUID(), "Turno 0" + i)
                            .turn()
                            .id(),
                    "Entendido.");

        ask.accept("Turno 10");

        assertThat(steps).contains(AtlasProgress.Step.MEMORY);
        // Ten completed turns, the reply window keeps the newest eight.
        assertThat(prompts.getLast())
                .contains("Turno 02", "Turno 09")
                .doesNotContain("Turno 00", "Turno 01");
        assertThat(store.memory(owner.id(), id).compactedUntilMessageId()).isZero();
        assertThat(
                        db.sql(
                                        "select count(*) from assistant_conversations where id=?"
                                                + " and compaction_lease is null")
                                .param(id)
                                .query(Long.class)
                                .single())
                .isOne();
        assertThat(store.history(owner.id(), id, 0, 1).items().getFirst().answer())
                .isEqualTo("Entendido.");

        ask.accept("Turno 11");

        assertThat(compactions.get()).isEqualTo(2);
        var memory = store.memory(owner.id(), id);
        assertThat(memory.compactedUntilMessageId()).isPositive();
        assertThat(memory.compactedSummary()).contains("criança");
    }

    @Test
    void invalidMessageBeforeStreamingHasJsonError() throws Exception {
        var id = store.create(owner.id(), null).id();
        var req =
                request("/" + id + "/messages")
                        .header("Accept", "text/event-stream")
                        .POST(HttpRequest.BodyPublishers.ofString("{}"))
                        .build();
        var response = client.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.body()).contains("VALIDATION_ERROR");
        assertThat(response.headers().firstValue("Content-Type").orElse(""))
                .startsWith("application/json");
    }

    @Test
    void focusNeedsTheConversationTripAndReachesTheContext() throws Exception {
        var dashboard = store.create(owner.id(), null).id();
        java.util.function.BiFunction<UUID, String, HttpRequest> focused =
                (conversation, focus) ->
                        request("/" + conversation + "/messages")
                                .POST(
                                        HttpRequest.BodyPublishers.ofString(
                                                "{\"clientMessageId\":\""
                                                        + UUID.randomUUID()
                                                        + "\",\"text\":\"Sugira algo\",\"focus\":"
                                                        + focus
                                                        + "}"))
                                .build();
        var noTrip =
                client.send(
                        focused.apply(dashboard, "{\"date\":\"2027-03-11\"}"),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(noTrip.statusCode()).isEqualTo(400);
        assertThat(noTrip.body()).contains("VALIDATION_ERROR");

        var c = store.create(owner.id(), null).id();
        proposeTrip(c);
        var outside =
                client.send(
                        focused.apply(c, "{\"date\":\"2027-04-01\"}"),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(outside.statusCode()).isEqualTo(400);
        var foreign =
                client.send(
                        focused.apply(c, "{\"activityId\":\"" + UUID.randomUUID() + "\"}"),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(foreign.statusCode()).isEqualTo(404);
        assertThat(foreign.body()).contains("ATLAS_NOT_FOUND");

        var ok =
                client.send(
                        focused.apply(c, "{\"date\":\"2027-03-11\"}"),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(ok.statusCode()).isEqualTo(200);
        assertThat(ok.body()).contains("event: done");
        // Progress precedes the reply: the planner reports before any text streams.
        assertThat(ok.body().indexOf("event: status\ndata: {\"step\":\"understanding\"}"))
                .isNotNegative()
                .isLessThan(ok.body().indexOf("event: done"));
        verify(provider, atLeastOnce())
                .plan(
                        anyString(),
                        argThat(
                                (List<AssistantMessage> messages) ->
                                        messages.getLast()
                                                .content()
                                                .contains("foco=dia 2027-03-11")
                                                && messages.getLast()
                                                        .content()
                                                        .contains("hoje=")),
                        anyList(),
                        anyBoolean(),
                        any(PlanningStage.class));
    }

    @Test
    void flushesFirstChunkThenFinishesAfterDisconnectAndReplays() throws Exception {
        var id = store.create(owner.id(), null).id();
        UUID key = UUID.randomUUID();
        var release = new CountDownLatch(1);
        when(provider.streamReply(any(), anyString(), anyList(), anyInt(), any()))
                .thenAnswer(
                        call -> {
                            Consumer<String> delta = call.getArgument(4);
                            delta.accept("Bom ");
                            if (!release.await(8, TimeUnit.SECONDS))
                                throw new IllegalStateException();
                            delta.accept("dia");
                            return "Bom dia";
                        });
        var res = client.send(send(id, key), HttpResponse.BodyHandlers.ofInputStream());
        assertThat(res.statusCode()).isEqualTo(200);
        try (var reader =
                new BufferedReader(new InputStreamReader(res.body(), StandardCharsets.UTF_8))) {
            assertThat(reader.readLine()).isEqualTo("event: accepted");
            reader.readLine();
            reader.readLine();
            // Progress events come first; the first text chunk is flushed after them.
            String event;
            while ((event = reader.readLine()).equals("event: status")) {
                reader.readLine();
                reader.readLine();
            }
            assertThat(event).isEqualTo("event: delta");
            assertThat(reader.readLine()).contains("Bom ");
            assertThat(
                            client.send(
                                            send(id, UUID.randomUUID()),
                                            HttpResponse.BodyHandlers.ofString())
                                    .statusCode())
                    .isEqualTo(409);
        } finally {
            release.countDown();
        }
        for (int i = 0;
                i < 100
                        && store.history(owner.id(), id, 0, 20)
                                .items()
                                .getFirst()
                                .status()
                                .equals("pending");
                i++) Thread.sleep(30);
        assertThat(client.send(send(id, key), HttpResponse.BodyHandlers.ofString()).body())
                .contains("event: done", "Bom dia");
        verify(provider, times(1)).streamReply(any(), anyString(), anyList(), anyInt(), any());
    }

    @Test
    void partialFailureIsSanitizedAndExpiredReservationCanBeRetried() throws Exception {
        var id = store.create(owner.id(), null).id();
        when(provider.streamReply(any(), anyString(), anyList(), anyInt(), any()))
                .thenAnswer(
                        call -> {
                            Consumer<String> delta = call.getArgument(4);
                            delta.accept("Parte");
                            throw new IllegalStateException("private upstream");
                        });
        String events =
                client.send(send(id, UUID.randomUUID()), HttpResponse.BodyHandlers.ofString())
                        .body();
        assertThat(events)
                .contains("event: error", "Parte")
                .doesNotContain("private upstream", "event: done");
        var failed = store.history(owner.id(), id, 0, 20).items().getFirst();
        assertThat(failed.status()).isEqualTo("failed");
        assertThat(failed.answer()).isNull();
        var expired = turn(id, "expira");
        db.sql("update assistant_messages set expires_at=now() where id=?")
                .param(expired.id())
                .update();
        assertThat(store.finish(expired.id(), "tarde")).isFalse();
        assertThat(store.reserve(owner.id(), id, UUID.randomUUID(), "tentar novamente").fresh())
                .isTrue();
    }

    @Test
    void doneSerializationFailureLeavesCompletedTurnAndProposalAvailableForReplay() throws Exception {
        var id = store.create(owner.id(), null).id();
        planAnyStage().thenReturn(
                step(
                        """
                        {"type":"proposal","items":[{"action":"createTrip","args":{
                          "name":"Recife","country":{"code":"BR","name":"Brasil"},
                          "startDate":"2027-03-10","endDate":"2027-03-12"}}]}
                        """));
        var eventJson = spy(json);
        doThrow(new IllegalStateException("Could not serialize done"))
                .doCallRealMethod()
                .when(eventJson)
                .writeValueAsString(
                        argThat(value -> value instanceof Map<?, ?> map && map.containsKey("blocks")));
        var controller = new AtlasController(store, chat, eventJson, proposals, null, null, provider);
        var request = new AtlasController.Send(UUID.randomUUID(), "Planejar Recife", null, null, null, null);
        var first = new MockHttpServletResponse();

        controller.send(principal(), id, request, first);

        var saved = store.history(owner.id(), id, 0, 1).items().getFirst();
        assertThat(saved.status()).isEqualTo("completed");
        var card = json.treeToValue(saved.blocks().getFirst(), Card.class);
        assertThat(card.type()).isEqualTo("proposal");
        assertThat(first.getContentAsString())
                .contains("event: accepted")
                .doesNotContain("event: error", "event: done");

        var replay = new MockHttpServletResponse();
        controller.send(principal(), id, request, replay);

        assertThat(replay.getContentAsString()).contains("event: done", card.id().toString());
        assertThat(store.history(owner.id(), id, 0, 20).items())
                .extracting(ConversationRepository.HistoryTurn::id)
                .containsExactly(saved.id());
    }

    @Test
    void finishFailureDoesNotReplaceTheOriginalReplyFailure() {
        var id = store.create(owner.id(), null).id();
        var pending = turn(id, "Olá");
        var unavailable = mock(ConversationRepository.class);
        var replyFailure = new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        var finishFailure = new IllegalStateException("Could not finish");
        when(unavailable.owned(owner.id(), id, false)).thenThrow(replyFailure);
        when(unavailable.finish(pending.id(), null)).thenThrow(finishFailure);
        var failingChat =
                new AtlasChat(unavailable, null, null, null, null, new AtlasMeter(), null, null, 8, 3000);

        assertThatThrownBy(
                        () -> failingChat.reply(principal(), id, pending, null, ignored -> {}, AtlasProgress.NONE))
                .isSameAs(replyFailure)
                .hasSuppressedException(finishFailure);
    }

    @Test
    void archivedListingShowsOnlyArchivedTurnsOfTheScopeNewestFirst() throws Exception {
        UUID trip = UUID.randomUUID();
        db.sql(
                        "insert into"
                            + " trips(id,owner_user_id,name,country_code,country_name,start_date,end_date,created_at,updated_at)"
                            + " values(?,?,'Viagem','BR','Brasil',current_date,current_date,now(),now())")
                .param(trip)
                .param(owner.id())
                .update();
        var older = store.create(owner.id(), null).id();
        store.finish(turn(older, "Praias no Nordeste").id(), "Boa ideia");
        store.finish(turn(older, "E em julho?").id(), "Ótimo mês");
        var newer = store.create(owner.id(), null).id();
        store.finish(turn(newer, "x".repeat(300)).id(), "Certo");
        db.sql("update assistant_conversations set updated_at=now()-interval '1 day' where id=?")
                .param(older)
                .update();
        store.create(owner.id(), null); // archives newer, and is archived empty below
        var active = store.create(owner.id(), null).id();
        store.finish(turn(active, "Conversa ativa").id(), "Ok");
        var inTrip = store.create(owner.id(), trip).id();
        store.finish(turn(inTrip, "Roteiro da viagem").id(), "Ok");
        store.create(owner.id(), trip);
        var foreign = user();
        var foreignArchived = store.create(foreign.id(), null).id();
        store.reserve(foreign.id(), foreignArchived, UUID.randomUUID(), "Alheia");
        store.create(foreign.id(), null);

        var dashboard =
                json.readTree(
                        client.send(
                                        request("?size=1").GET().build(),
                                        HttpResponse.BodyHandlers.ofString())
                                .body());
        assertThat(dashboard.path("total").asLong()).isEqualTo(2);
        var first = dashboard.path("items").get(0);
        assertThat(dashboard.path("items")).hasSize(1);
        assertThat(first.path("id").asString()).isEqualTo(newer.toString());
        assertThat(first.path("preview").asString()).isEqualTo("x".repeat(200));
        assertThat(first.path("messageCount").asLong()).isEqualTo(1);
        var second =
                json.readTree(
                                client.send(
                                                request("?size=1&page=1").GET().build(),
                                                HttpResponse.BodyHandlers.ofString())
                                        .body())
                        .path("items")
                        .get(0);
        assertThat(second.path("id").asString()).isEqualTo(older.toString());
        assertThat(second.path("preview").asString()).isEqualTo("Praias no Nordeste");
        assertThat(second.path("messageCount").asLong()).isEqualTo(2);

        assertThat(store.archived(owner.id(), trip, 0, 20).items())
                .singleElement()
                .satisfies(
                        c -> {
                            assertThat(c.id()).isEqualTo(inTrip);
                            assertThat(c.tripId()).isEqualTo(trip);
                            assertThat(c.preview()).isEqualTo("Roteiro da viagem");
                        });
        assertThat(store.archived(foreign.id(), null, 0, 20).items())
                .extracting(ConversationRepository.ArchivedConversation::id)
                .containsExactly(foreignArchived);
        owner = foreign;
        assertThat(
                        client.send(
                                        request("?tripId=" + trip).GET().build(),
                                        HttpResponse.BodyHandlers.ofString())
                                .statusCode())
                .isEqualTo(404);
    }

    @Test
    void archiveLinkIsolationAndAccountCascade() throws Exception {
        UUID other = user().id();
        UUID trip = UUID.randomUUID();
        db.sql(
                        "insert into"
                            + " trips(id,owner_user_id,name,country_code,country_name,start_date,end_date,created_at,updated_at)"
                            + " values(?,?,'Viagem','BR','Brasil',current_date,current_date,now(),now())")
                .param(trip)
                .param(owner.id())
                .update();
        var linked = store.create(owner.id(), null);
        store.linkCreatedTrip(owner.id(), linked.id(), trip);
        assertThat(store.active(owner.id(), trip).orElseThrow().id()).isEqualTo(linked.id());
        var archived = store.create(owner.id(), null);
        long previous =
                store.reserve(owner.id(), archived.id(), UUID.randomUUID(), "arquivada")
                        .turn()
                        .id();
        store.finish(previous, "sim");
        var draft = store.create(owner.id(), null);
        var pending = store.reserve(owner.id(), draft.id(), UUID.randomUUID(), "pendente").turn();
        assertThat(store.archived(owner.id(), null, 0, 20).items())
                .extracting(ConversationRepository.ArchivedConversation::id)
                .containsExactly(archived.id());
        assertThat(store.history(owner.id(), archived.id(), 0, 20).items()).hasSize(1);
        var otherDraft = store.create(other, null);
        assertThat(
                        client.send(
                                        request("/" + otherDraft.id() + "/messages").GET().build(),
                                        HttpResponse.BodyHandlers.ofString())
                                .statusCode())
                .isEqualTo(404);
        assertThat(
                        client.send(
                                        send(otherDraft.id(), UUID.randomUUID()),
                                        HttpResponse.BodyHandlers.ofString())
                                .statusCode())
                .isEqualTo(404);
        assertThat(
                        client.send(
                                        request("/" + otherDraft.id() + "/compact")
                                                .POST(HttpRequest.BodyPublishers.noBody())
                                                .build(),
                                        HttpResponse.BodyHandlers.ofString())
                                .statusCode())
                .isEqualTo(404);
        assertThatThrownBy(() -> store.create(other, trip)).isInstanceOf(ConversationFailure.class);
        assertThat(users.saveDeletionChallenge(owner.id(), "nonce")).isTrue();
        assertThat(users.deleteWithChallenge(owner.id(), owner.googleSub(), "nonce")).isTrue();
        assertThat(store.finish(pending.id(), "tarde")).isFalse();
        assertThat(
                        db.sql("select count(*) from assistant_conversations where owner_user_id=?")
                                .param(owner.id())
                                .query(Long.class)
                                .single())
                .isZero();
        assertThat(
                        db.sql("select count(*) from assistant_messages where id in (?,?)")
                                .param(previous)
                                .param(pending.id())
                                .query(Long.class)
                                .single())
                .isZero();
        assertThat(store.active(other, null)).isPresent();
    }

    @Test
    void boundsLongChatPreservesHistoryAndDoesNotPayForNoOpCompaction() {
        var id = store.create(owner.id(), null).id();
        var calls = new AtomicInteger();
        var maxSize = new AtomicInteger();
        when(provider.streamReply(any(), anyString(), anyList(), anyInt(), any()))
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> messages = call.getArgument(2);
                            maxSize.accumulateAndGet(
                                    messages.stream().mapToInt(m -> m.content().length()).sum(),
                                    Math::max);
                            if (call.getArgument(0) == AiProvider.Operation.COMPACT) {
                                calls.incrementAndGet();
                                return "Decisão: viajar com criança.";
                            }
                            return "Entendido.";
                        });
        for (int i = 0; i < 100; i++) {
            var turn =
                    store.reserve(
                                    owner.id(),
                                    id,
                                    UUID.randomUUID(),
                                    "Agora vamos com criança. Mensagem " + i)
                            .turn();
            chat.reply(
                    new com.poente.api.shared.security.AuthPrincipal(owner.id(), null, null),
                    id,
                    turn,
                    null,
                    s -> {},
                    AtlasProgress.NONE);
        }
        assertThat(store.history(owner.id(), id, 0, 1).total()).isEqualTo(100);
        assertThat(calls.get()).isBetween(1, 25);
        assertThat(maxSize.get()).isLessThan(1000);
        var mem = chat.compact(owner.id(), id);
        int before = calls.get();
        assertThat(chat.compact(owner.id(), id)).isEqualTo(mem);
        assertThat(calls.get()).isEqualTo(before);
        assertThat(mem.compactedSummary()).contains("criança");
    }
}
