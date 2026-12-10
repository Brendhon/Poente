package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.AtlasActions;
import com.poente.api.assistant.application.port.AiProvider.Classification;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.Operation;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import com.poente.api.assistant.application.port.AiProvider.Search;
import com.poente.api.assistant.application.port.ConversationRepository.HistoryTurn;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.assistant.infrastructure.web.AtlasController;
import com.poente.api.shared.i18n.SupportedLocale;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletResponse;

class AtlasLanguageTest extends AtlasTestSupport {
    @Autowired AtlasController controller;

    @Test
    void followsTheLatestTextAndReplaysStoredTextAfterAnAccountChange() throws Exception {
        var c = store.create(owner.id(), null).id();
        when(provider.classify(anyList())).thenReturn(
                new Classification(Intent.GENERAL, false, "en"),
                new Classification(Intent.GENERAL, false, "pt-BR"),
                new Classification(Intent.GENERAL, false, "undetermined"));
        localizedReply("Olá, posso ajudar.", "Hello, I can help.");

        var english = request("Hello, can you help with my trip?", null);
        assertThat(send(c, english)).contains("Hello, I can help.");
        assertThat(send(c, request("Agora fale da viagem.", null))).contains("Olá, posso ajudar.");
        users.updatePreferredLocale(owner.id(), SupportedLocale.EN);
        assertThat(send(c, request("Olá my friend, boa viagem and good luck!", null))).contains("Hello, I can help.");
        users.updatePreferredLocale(owner.id(), SupportedLocale.PT_BR);

        assertThat(send(c, english)).contains("event: done", "Hello, I can help.")
                .doesNotContain("event: delta", "reply_locale", "replyLocale");
        verify(provider, times(3)).classify(anyList());
        var turns = store.history(owner.id(), c, 0, 10).items();
        assertThat(turns).extracting(HistoryTurn::answer).containsExactly(
                "Hello, I can help.", "Olá, posso ajudar.", "Hello, I can help.");
        assertThat(turns).extracting(t -> locale(c, t.id())).containsExactly(
                SupportedLocale.EN, SupportedLocale.PT_BR, SupportedLocale.EN);
    }

    @Test
    void clickingAnOlderQuestionInheritsItsLanguageAndFreeTextTakesPrecedence() throws Exception {
        var c = store.create(owner.id(), null).id();
        when(provider.classify(anyList())).thenReturn(
                new Classification(Intent.GENERAL, false, "en"),
                new Classification(Intent.GENERAL, false, "pt-BR"),
                new Classification(Intent.GENERAL, false, "pt-BR"),
                new Classification(Intent.GENERAL, false, "pt-BR"),
                new Classification(Intent.GENERAL, false, "undetermined"));
        planAnyStage().thenReturn(questionStep("single", "Where should we go?", "Lisboa", "Porto"));
        send(c, request("Where should we go?", null));
        var offered = latest(c);
        assertThat(offered.blocks().getFirst().at("/choices/0/label").asString()).isEqualTo("Lisboa");
        planAnyStage().thenReturn(textStep());
        localizedReply("Vamos a Lisboa.", "Let's go to Lisboa.");
        send(c, request("Pode ser outro destino?", null));
        var choice = new AtlasController.Choice(offered.id(), List.of("1"));
        assertThat(send(c, request(null, choice))).contains("Let's go to Lisboa.");
        assertThat(send(c, request("Quero visitar Lisboa.", choice))).contains("Vamos a Lisboa.");
        verify(provider).classify(argThat(messages -> messages.getLast().content()
                .endsWith("Texto livre enviado junto à escolha:\nQuero visitar Lisboa.")));

        var legacy = turn(c, "Pergunta anterior");
        proposals.complete(principal(), c, legacy.id(), offered.answer(), offered.blocks(), List.of());
        assertThat(send(c, request("Lisboa, please. Lisboa, por favor.", choice))).contains("Vamos a Lisboa.");
        users.updatePreferredLocale(owner.id(), SupportedLocale.EN);
        assertThat(store.replyLocale(owner.id(), c, legacy.id())).isEmpty();
        assertThat(send(c, request(null, new AtlasController.Choice(legacy.id(), List.of("1")))))
                .contains("Let's go to Lisboa.");
        assertThatThrownBy(() -> store.replyLocale(user().id(), c, offered.id()))
                .isInstanceOf(ConversationFailure.class);
        assertThatThrownBy(() -> send(store.create(owner.id(), null).id(), request(null, choice)))
                .isInstanceOf(ConversationFailure.class);
    }

    @Test
    void deckClicksKeepTheirRoutingAndClassifyOnlySuppliedText() throws Exception {
        var c = store.create(owner.id(), null).id();
        var source = turn(c, "Choices");
        var options = json.readTree("""
                {"type":"options","mode":"multi","text":"Pick one","options":[{"placeId":"original","displayName":"Café São Bento"}]}
                """);
        proposals.complete(principal(), c, source.id(), "Pick one", List.of(options), List.of(), SupportedLocale.EN);
        var more = new AtlasController.Choice(source.id(), List.of("more-options"));
        var read = step("""
                {"type":"read","action":"placesText","args":{"textQuery":"cafes in Lisboa"}}
                """);
        when(places.searchText(any(), any())).thenReturn(List.of());
        planAt(PlanningStage.GENERAL).thenReturn(read, textStep(), read, textStep());
        localizedReply("Posso procurar outro bairro.", "I can try another neighborhood.");
        assertThat(send(c, request(null, more))).contains("I can try another neighborhood.");
        verify(provider, never()).classify(anyList());

        when(provider.classify(anyList())).thenReturn(new Classification(Intent.DESTINATION_INFO, true, "pt-BR"));
        assertThat(send(c, request("Pode buscar outro bairro?", more))).contains("Posso procurar outro bairro.");
        verify(provider).classify(anyList());
        verifyPlan(never(), PlanningStage.WEB_LOOKUP);
    }

    @Test
    void decisionOfferAndContinuationKeepTheProposalLanguage() throws Exception {
        var c = store.create(owner.id(), null).id();
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.GENERAL, false, "en"));
        UUID trip = proposeTrip(c);
        var offer = latest(c);
        assertThat(locale(c, offer.id())).isEqualTo(SupportedLocale.EN);
        assertThat(offer.blocks().getFirst().at("/choices/1/label").asString()).isEqualTo("Not now");
        clearInvocations(provider);
        var defer = new AtlasController.Choice(offer.id(), List.of("defer-itinerary"));
        assertThat(send(c, request(null, defer))).contains("We can plan the activities whenever you're ready.");
        verifyNoInteractions(provider);

        var activity = activity(trip, "Passeio", LocalDate.of(2027, 3, 10));
        var card = offer(c, """
                [{"action":"updateActivity","args":{"activityId":"%s","title":"Passeio do Recife"}}]
                """.formatted(activity.id()));
        var decision = decision(card, "confirm", card.items().getFirst());
        assertThat(decisions.decide(principal(), card.id(), decision, false).stale()).isFalse();
        when(provider.plan(anyString(), anyList(), anyList(), anyBoolean(), any()))
                .thenThrow(new IllegalStateException("planner unavailable"));
        clearInvocations(provider);
        var continuation = new AtlasController.Send(null, null, null, null, null, decision.decisionId());
        assertThat(send(c, continuation)).contains("I saved the change.", "I couldn’t finish the follow-up search");
        assertThat(locale(c, latest(c).id())).isEqualTo(SupportedLocale.EN);
        assertThat(send(c, continuation)).doesNotContain("event: delta").contains("I saved the change.");
        verify(provider, never()).classify(anyList());
        assertThat(getActivity.execute(principal(), trip, activity.id()).title()).isEqualTo("Passeio do Recife");
    }

    @Test
    void webQueryProgressAndSummaryUseTheTurnLanguage() throws Exception {
        var c = store.create(owner.id(), null).id();
        String query = "What is the weather in Recife in April?";
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.DESTINATION_INFO, false, "en"));
        planAt(PlanningStage.WEB_LOOKUP).thenReturn(step("""
                {"type":"read","action":"webSearch","args":{"query":"%s"}}
                """.formatted(query)));
        when(provider.search(eq(query), eq(SupportedLocale.EN))).thenReturn(new Search("April is rainy.", List.of(), ""));
        localizedReply("Abril é chuvoso.", "April is rainy.");
        assertThat(send(c, request(query, null))).contains(query, "April is rainy.");
        verify(provider).search(query, SupportedLocale.EN);

        for (int i = 0; i < 8; i++) store.finish(turn(c, "Vou para Recife.").id(), "Entendi.");
        when(provider.streamReply(eq(Operation.COMPACT), contains("Idioma desta resposta: en"), anyList(), anyInt(), any()))
                .thenReturn("Facts: Recife in April.");
        send(c, request(query, null));
        assertThat(store.memory(owner.id(), c).compactedSummary()).isEqualTo("Facts: Recife in April.");
    }

    @Test
    void englishConfirmationQuestionIsCorrectedAndTextDoesNotApplyAProposal() throws Exception {
        var c = store.create(owner.id(), null).id();
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.GENERAL, false, "en"));
        var review = step("""
                {"type":"proposal","items":[{"action":"createTrip","args":{"name":"Recife",
                "country":{"code":"BR","name":"Brasil"},"startDate":"2027-03-10","endDate":"2027-03-12"}}]}
                """);
        planAnyStage().thenReturn(questionStep("single", "Should I create this trip?", "Yes, confirm", "No, cancel"), review);
        assertThat(send(c, request("Create a trip to Recife.", null))).contains("Review the changes before confirming.");
        var proposed = latest(c);
        assertThat(proposed.blocks().getFirst().at("/items/0/preview/command/action").asString())
                .isEqualTo(AtlasActions.Capability.createTrip.name());
        planAnyStage().thenReturn(textStep());
        localizedReply("Revise a proposta.", "Confirm the proposal in the card.");
        assertThat(send(c, request("Yes, confirm it.", null))).contains("Confirm the proposal in the card.");
        assertThat(store.owned(owner.id(), c, false).tripId()).isNull();
        assertThat(proposals.blocks(owner.id(), c, proposed.id()).getFirst().at("/items/0/status").asString())
                .isEqualTo("pending");
    }

    private void localizedReply(String portuguese, String english) {
        replyWith().thenAnswer(call -> call.<String>getArgument(1).contains("Idioma desta resposta: en")
                ? english : portuguese);
    }

    private static AtlasController.Send request(String text, AtlasController.Choice choice) {
        return new AtlasController.Send(UUID.randomUUID(), text, choice, null, null, null);
    }

    private String send(UUID conversation, AtlasController.Send request) throws Exception {
        var response = new MockHttpServletResponse();
        controller.send(principal(), conversation, request, response);
        return response.getContentAsString();
    }

    private HistoryTurn latest(UUID conversation) {
        return store.history(owner.id(), conversation, 0, 1).items().getFirst();
    }

    private SupportedLocale locale(UUID conversation, long turn) {
        return store.replyLocale(owner.id(), conversation, turn).orElseThrow();
    }
}
