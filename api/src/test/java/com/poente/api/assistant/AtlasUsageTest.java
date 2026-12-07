package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.port.AiProvider.Classification;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.Operation;
import com.poente.api.assistant.application.port.UsageMeter;
import com.poente.api.assistant.application.port.UsageMeter.Failure;
import java.net.http.HttpResponse;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.JsonNode;

/** Per-turn usage records, their failure categories and the owner-only usage details. */
class AtlasUsageTest extends AtlasTestSupport {
    @Autowired UsageMeter meter;

    private void call(Operation op, String model, int in, int out, int reasoning, int searches) {
        meter.record(new UsageMeter.Usage(op, model, in, out, reasoning, 40, searches, null));
    }

    private JsonNode usage(UUID id) throws Exception {
        var response =
                client.send(
                        request("/" + id + "/usage").GET().build(),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        return json.readTree(response.body());
    }

    @Test
    void recordsEachCallOfATurnAndEstimatesItsCost() throws Exception {
        UUID id = store.create(owner.id(), null).id();
        when(provider.classify(anyList()))
                .thenAnswer(
                        c -> {
                            call(Operation.CLASSIFY, "test-model", 1000, 100, 0, 0);
                            return new Classification(Intent.GENERAL, false);
                        });
        planAnyStage()
                .thenAnswer(
                        c -> {
                            call(Operation.PLAN, "test-model", 2000, 0, 500, 0);
                            call(Operation.SEARCH, "test-model", 0, 0, 0, 2);
                            return textStep();
                        });
        replyWith()
                .thenAnswer(
                        c -> {
                            call(Operation.REPLY, "test-model", 1000, 1000, 0, 0);
                            return "Oi";
                        })
                .thenAnswer(
                        c -> {
                            call(Operation.REPLY, "unpriced-model", 10, 10, 0, 0);
                            return "Oi de novo";
                        });
        client.send(send(id, UUID.randomUUID()), HttpResponse.BodyHandlers.ofString());
        long first = store.history(owner.id(), id, 0, 20).items().getFirst().id();
        client.send(send(id, UUID.randomUUID()), HttpResponse.BodyHandlers.ofString());

        var body = usage(id);
        var turns = body.path("turns");
        assertThat(turns).hasSize(2);
        // Newest first: the second turn used a model without a rate, so its cost is unknown.
        assertThat(turns.get(0).path("estimatedCostUsd").isNull()).isTrue();
        var priced = turns.get(1);
        assertThat(priced.path("messageId").asLong()).isEqualTo(first);
        assertThat(priced.path("status").asString()).isEqualTo("completed");
        assertThat(priced.path("failure").isNull()).isTrue();
        assertThat(priced.path("latencyMs").asLong()).isEqualTo(160);
        assertThat(priced.path("operations").valueStream().map(o -> o.path("operation").asString()))
                .containsExactly("CLASSIFY", "PLAN", "SEARCH", "REPLY");
        var plan = priced.at("/operations/1");
        assertThat(plan.path("model").asString()).isEqualTo("test-model");
        assertThat(plan.path("inputTokens").asInt()).isEqualTo(2000);
        assertThat(plan.path("reasoningTokens").asInt()).isEqualTo(500);
        // 1 USD/M input, 2 USD/M output and reasoning, 10 USD per thousand searches.
        assertThat(plan.path("estimatedCostUsd").decimalValue()).isEqualByComparingTo("0.003");
        assertThat(priced.at("/operations/2/searches").asInt()).isEqualTo(2);
        assertThat(priced.at("/operations/2/estimatedCostUsd").decimalValue())
                .isEqualByComparingTo("0.02");
        assertThat(priced.path("estimatedCostUsd").decimalValue()).isEqualByComparingTo("0.0272");
        var totals = body.path("totals");
        assertThat(totals.path("inputTokens").asLong()).isEqualTo(7010);
        assertThat(totals.path("outputTokens").asLong()).isEqualTo(1210);
        assertThat(totals.path("reasoningTokens").asLong()).isEqualTo(1000);
        assertThat(totals.path("searches").asLong()).isEqualTo(4);
        assertThat(totals.path("estimatedCostUsd").isNull()).isTrue();
        assertThat(totals.path("models").valueStream().map(JsonNode::asString))
                .containsExactly("test-model", "unpriced-model");
    }

    @Test
    void failedTurnKeepsOnlyTheCategory() throws Exception {
        UUID id = store.create(owner.id(), null).id();
        replyWith()
                .thenAnswer(
                        c -> {
                            meter.record(
                                    new UsageMeter.Usage(
                                            Operation.REPLY,
                                            "test-model",
                                            null,
                                            null,
                                            null,
                                            50000,
                                            0,
                                            Failure.TIMEOUT));
                            throw new IllegalStateException("private upstream");
                        });
        client.send(send(id, UUID.randomUUID()), HttpResponse.BodyHandlers.ofString());
        var response =
                client.send(
                        request("/" + id + "/usage").GET().build(),
                        HttpResponse.BodyHandlers.ofString());
        assertThat(response.body()).doesNotContain("private upstream", "IllegalState");
        var turn = json.readTree(response.body()).at("/turns/0");
        assertThat(turn.path("status").asString()).isEqualTo("failed");
        assertThat(turn.path("failure").asString()).isEqualTo("TIMEOUT");
        assertThat(turn.at("/operations/0/inputTokens").isNull()).isTrue();
    }

    @Test
    void planThatNeverValidatesCompletesTheTurnWithInvalidPlan() throws Exception {
        UUID id = store.create(owner.id(), null).id();
        planAnyStage()
                .thenAnswer(
                        c -> {
                            call(Operation.PLAN, "test-model", 100, 10, 0, 0);
                            throw new IllegalArgumentException("bad plan");
                        });
        client.send(send(id, UUID.randomUUID()), HttpResponse.BodyHandlers.ofString());
        var turn = usage(id).at("/turns/0");
        assertThat(turn.path("status").asString()).isEqualTo("completed");
        assertThat(turn.path("failure").asString()).isEqualTo("INVALID_PLAN");
        var plans =
                turn.path("operations").valueStream()
                        .filter(o -> o.path("operation").asString().equals("PLAN"))
                        .map(o -> o.path("failure").asString(null))
                        .toList();
        assertThat(plans).containsExactly(null, null, "INVALID_PLAN");
        verify(provider, never())
                .streamReply(eq(Operation.REPLY), anyString(), anyList(), anyInt(), any());
    }

    @Test
    void manualCompactionIsRecordedWithoutATurn() throws Exception {
        UUID id = store.create(owner.id(), null).id();
        for (int i = 0; i < 5; i++) store.finish(turn(id, "Destino " + i).id(), "Entendido");
        when(provider.streamReply(eq(Operation.COMPACT), anyString(), anyList(), anyInt(), any()))
                .thenAnswer(
                        c -> {
                            call(Operation.COMPACT, "test-model", 500, 50, 0, 0);
                            return "Destinos registrados.";
                        });
        chat.compact(owner.id(), id);
        var turn = usage(id).at("/turns/0");
        assertThat(turn.path("messageId").isNull()).isTrue();
        assertThat(turn.path("status").isNull()).isTrue();
        assertThat(turn.at("/operations/0/operation").asString()).isEqualTo("COMPACT");
    }

    @Test
    void usageIsOwnerOnlyAndGoesWithTheAccount() throws Exception {
        var foreign = store.create(user().id(), null).id();
        for (UUID id : List.of(foreign, UUID.randomUUID())) {
            var response =
                    client.send(
                            request("/" + id + "/usage").GET().build(),
                            HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(404);
            assertThat(json.readTree(response.body()).path("code").asString())
                    .isEqualTo("ATLAS_NOT_FOUND");
        }
        UUID id = store.create(owner.id(), null).id();
        replyWith()
                .thenAnswer(
                        c -> {
                            call(Operation.REPLY, "test-model", 1, 1, 0, 0);
                            return "Oi";
                        });
        client.send(send(id, UUID.randomUUID()), HttpResponse.BodyHandlers.ofString());
        assertThat(usage(id).path("turns")).hasSize(1);
        assertThat(users.saveDeletionChallenge(owner.id(), "nonce")).isTrue();
        assertThat(users.deleteWithChallenge(owner.id(), owner.googleSub(), "nonce")).isTrue();
        assertThat(
                        db.sql("select count(*) from assistant_usage where conversation_id=?")
                                .param(id)
                                .query(Long.class)
                                .single())
                .isZero();
    }
}
