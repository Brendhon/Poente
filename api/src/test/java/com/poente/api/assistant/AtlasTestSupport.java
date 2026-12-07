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
import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.PlaceNotFoundException;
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

/** Shared Spring context, mocks and fixtures for the Atlas integration tests. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
abstract class AtlasTestSupport {
    @MockitoBean AiProvider provider;
    @MockitoBean SearchPlacesUseCase places;
    @MockitoBean GetPlaceDetailsUseCase placeDetails;

    @Autowired AtlasChat chat;
    @Autowired AtlasActions actions;
    @Autowired ConversationRepository store;
    @Autowired ProposalRepository proposals;
    @Autowired AtlasDecisions decisions;
    @Autowired AuthUserRepository users;
    @Autowired SessionTokenService tokens;
    @Autowired com.poente.api.auth.application.GetUserProfileUseCase getProfile;
    @Autowired GetTripUseCase trips;
    @Autowired UpdateTripUseCase updateTrip;
    @Autowired GetTripItineraryUseCase itinerary;
    @Autowired CreateActivityUseCase createActivity;
    @Autowired GetActivityUseCase getActivity;
    @Autowired DeleteActivityUseCase deleteActivity;
    @Autowired ObjectMapper json;
    @Autowired JdbcClient db;

    @Value("${local.server.port}")
    int port;

    HttpClient client = HttpClient.newHttpClient();

    /** A fresh traveler for each test, whom every helper acts as. */
    AuthUser owner;

    @BeforeEach
    void setup() {
        owner = user();
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.GENERAL, false));
        planAnyStage().thenReturn(textStep());
        // Google resolves no place unless a test says otherwise.
        when(placeDetails.execute(any(), any())).thenThrow(new PlaceNotFoundException("Place not found"));
    }

    AuthUser user() {
        String sub = UUID.randomUUID().toString();
        return users.upsertByGoogleIdentity(
                new GoogleIdentity(sub, sub + "@example.com", "Viajante", null));
    }

    HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(
                        URI.create("http://localhost:" + port + "/assistant/conversations" + path))
                .timeout(java.time.Duration.ofSeconds(10))
                .header("Authorization", "Bearer " + tokens.issue(owner).accessToken())
                .header("Content-Type", "application/json");
    }

    HttpRequest send(UUID id, UUID key) {
        return request("/" + id + "/messages")
                .POST(
                        HttpRequest.BodyPublishers.ofString(
                                "{\"clientMessageId\":\"" + key + "\",\"text\":\"Olá\"}"))
                .build();
    }

    AuthPrincipal principal() {
        return new AuthPrincipal(owner.id(), owner.email(), owner.name());
    }

    AtlasChat.Reply reply(UUID conversation, Turn turn, Consumer<String> delta) {
        return chat.reply(principal(), conversation, turn, null, delta, AtlasProgress.NONE);
    }

    AiProvider.Step step(String raw) {
        return json.readValue(raw, AiProvider.Step.class);
    }

    Card offer(UUID conversation, String items) {
        when(provider.plan(
                        anyString(), anyList(), anyList(), anyBoolean(), any(PlanningStage.class)))
                .thenReturn(step("{\"type\":\"proposal\",\"items\":" + items + "}"));
        var t =
                store.reserve(owner.id(), conversation, UUID.randomUUID(), "Preparar proposta")
                        .turn();
        var reply = reply(conversation, t, ignored -> {});
        return json.treeToValue(reply.blocks().getFirst(), Card.class);
    }

    Decision decision(Card c, String action, Item... items) {
        return new Decision(
                UUID.randomUUID(),
                c.revision(),
                action,
                Arrays.stream(items).map(Item::id).toList(),
                false);
    }

    UUID proposeTrip(UUID c) {
        var card =
                offer(
                        c,
                        """
                        [{"action":"createTrip","args":{"name":"Recife","country":{"code":"BR","name":"Brasil"},"startDate":"2027-03-10","endDate":"2027-03-12"}}]
                        """);
        var d = decision(card, "confirm", card.items().getFirst());
        var result = decisions.decide(principal(), card.id(), d, false);
        assertThat(result.stale()).isFalse();
        assertThat(json.valueToTree(result.result()).toString()).isNotEmpty();
        assertThat(decisions.decide(principal(), card.id(), d, false).stale()).isFalse();
        UUID trip = store.owned(owner.id(), c, false).tripId();
        // The confirmed item names the created trip, live and in the stored history.
        var confirmed = json.treeToValue(json.valueToTree(result.result()), Card.class);
        assertThat(confirmed.items().getFirst().tripId()).isEqualTo(trip);
        String stored =
                db.sql(
                                "select m.blocks::text from assistant_messages m join"
                                        + " assistant_proposals p on p.message_id=m.id where p.id=?")
                        .param(card.id())
                        .query(String.class)
                        .single();
        assertThat(json.readTree(stored).get(0).at("/items/0/tripId").asString())
                .isEqualTo(trip.toString());
        return trip;
    }

    /** Stubs the planner's step for one stage. */
    org.mockito.stubbing.OngoingStubbing<AiProvider.Step> planAt(PlanningStage stage) {
        return when(provider.plan(anyString(), anyList(), anyList(), anyBoolean(), eq(stage)));
    }

    /** Stubs the planner's step for every stage. */
    org.mockito.stubbing.OngoingStubbing<AiProvider.Step> planAnyStage() {
        return when(
                provider.plan(
                        anyString(), anyList(), anyList(), anyBoolean(), any(PlanningStage.class)));
    }

    void verifyPlan(org.mockito.verification.VerificationMode mode, PlanningStage stage) {
        verify(provider, mode).plan(anyString(), anyList(), anyList(), anyBoolean(), eq(stage));
    }

    /** Stubs the streamed REPLY text. */
    org.mockito.stubbing.OngoingStubbing<String> replyWith() {
        return when(
                provider.streamReply(
                        eq(AiProvider.Operation.REPLY), anyString(), anyList(), anyInt(), any()));
    }

    org.mockito.stubbing.OngoingStubbing<AiProvider.OptionsReply> optionsReplyWith() {
        return when(provider.optionsReply(anyString(), anyList(), anyInt()));
    }

    AiProvider.Step textStep() {
        return step("{\"type\":\"text\"}");
    }

    AiProvider.Step readStep(String action) {
        return step("{\"type\":\"read\",\"action\":\"" + action + "\"}");
    }

    /** An itinerary read starting at {@code date}. */
    AiProvider.Step readStepFrom(String date) {
        return step(
                "{\"type\":\"read\",\"action\":\"itinerary\",\"args\":{\"date\":\""
                        + date
                        + "\"}}");
    }

    /** A single move proposal; {@code ids} may be any text, as a model could write it. */
    AiProvider.Step moveStep(String sourceDate, String destinationDate, Object... ids) {
        var args = json.createObjectNode().put("sourceDate", sourceDate);
        args.put("destinationDate", destinationDate);
        var list = args.putArray("activityIds");
        for (var id : ids) list.add(id.toString());
        var step = json.createObjectNode().put("type", "proposal");
        step.putArray("items").addObject().put("action", "moveActivities").set("args", args);
        return step(step.toString());
    }

    /** A planner question in {@code mode} offering {@code choices}. */
    AiProvider.Step questionStep(String mode, String text, String... choices) {
        var step = json.createObjectNode().put("type", "question").put("mode", mode);
        step.put("text", text);
        var list = step.putArray("choices");
        for (var choice : choices) list.add(choice);
        return step(step.toString());
    }

    /** A new turn in {@code conversation} with the traveler's {@code text}. */
    Turn turn(UUID conversation, String text) {
        return store.reserve(owner.id(), conversation, UUID.randomUUID(), text).turn();
    }

    /** The last message the planner received in a stubbed call, e.g. a correction. */
    static String lastMessage(org.mockito.invocation.InvocationOnMock call) {
        List<AssistantMessage> context = call.getArgument(1);
        return context.getLast().content();
    }

    /** A single-day leisure activity, untimed unless {@code times} gives start and end. */
    Activity activity(
            UUID trip, String title, java.time.LocalDate day, java.time.LocalTime... times) {
        return createActivity.execute(
                principal(),
                trip,
                new ActivityDetails(
                        ActivityType.LEISURE,
                        null,
                        title,
                        null,
                        day,
                        day,
                        times.length > 0 ? times[0] : null,
                        times.length > 1 ? times[1] : null,
                        null, null, null));
    }

    AiProvider.Step proposalStep(AtlasActions.Command... items) {
        return new AiProvider.Step("proposal", null, null, null, null, null, null, List.of(items));
    }
}
