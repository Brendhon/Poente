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
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.*;
import com.poente.api.trips.domain.*;
import java.io.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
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

/** Move planning stages: itinerary lookup, retries, repeated reads and ambiguous targets. */
class AtlasMovePlanningTest extends AtlasTestSupport {
    @Test
    void aClickedTimeAdjustmentRecoversFromASameDayMoveAndRequiresItsOwnDecision() {
        var conversation = store.create(owner.id(), null).id();
        var trip = proposeTrip(conversation);
        var original = java.time.LocalDate.of(2027, 3, 10);
        var destination = original.plusDays(1);
        var afternoon = java.time.LocalTime.of(14, 30);
        var refuge = activity(trip, "Refúgio Biológico", original, afternoon, java.time.LocalTime.of(17, 0));
        var morning = java.time.LocalTime.of(8, 30);
        var end = java.time.LocalTime.of(11, 0);
        stubMove(refuge, original, false);

        var moveReply = reply(conversation, turn(conversation, "Mude para amanhã às 08h30"), ignored -> {});
        var move = json.treeToValue(moveReply.blocks().getFirst(), Card.class);
        var moveDecision = decision(move, "confirm", move.items().getFirst());
        var oldSchedule = getActivity.execute(principal(), trip, refuge.id());
        assertThat(oldSchedule.startDate()).isEqualTo(original);
        assertThat(oldSchedule.startTime()).isEqualTo(afternoon);
        assertThat(decisions.decide(principal(), move.id(), moveDecision, false).stale()).isFalse();

        String label = "Ajustar horário do Refúgio Biológico para 08h30";
        planAt(PlanningStage.GENERAL).thenAnswer(call -> {
            assertThat(lastMessage(call)).contains("Refúgio Biológico", "14:30", destination.toString());
            assertThat(lastMessage(call)).doesNotContain("\"token\"");
            return questionStep("single", "Quer revisar o novo horário?", label);
        });
        var receipt = chat.continuationReceipt(owner.id(), conversation, moveDecision.decisionId());
        var continuation = store.reserve(owner.id(), conversation, moveDecision.decisionId(), "").turn();
        var offer = chat.reply(principal(), conversation, continuation, null,
                ignored -> {}, AtlasProgress.NONE, new AtlasChat.TravelerMessage("", null, null), receipt);
        var choiceId = offer.blocks().getFirst().at("/choices/0/id").asString();
        var selected = chat.travelerMessage(owner.id(), conversation, null,
                new AtlasChat.Choice(continuation.id(), List.of(choiceId)));
        assertThat(selected.text()).contains(label);

        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom(destination.toString()));
        doReturn(movesStep(new Object[] {destination, destination, refuge.id()}))
                .doAnswer(call -> {
                    Golden.assertMatches("correction-same-day-move.txt", lastMessage(call));
                    List<AssistantMessage> context = call.getArgument(1);
                    assertThat(context).anyMatch(m -> m.content().contains("Resultado de itinerary")
                            && m.content().contains(refuge.id().toString()));
                    return proposalStep(new AtlasActions.Command(AtlasActions.Capability.updateActivity,
                            json.createObjectNode().put("activityId", refuge.id().toString())
                                    .put("startTime", morning.toString()).put("endTime", end.toString())));
                }).when(provider).plan(anyString(), anyList(), anyList(), anyBoolean(), eq(PlanningStage.GENERAL));
        var editReply = reply(conversation, turn(conversation, selected.text()), ignored -> {});
        var edit = json.treeToValue(editReply.blocks().getFirst(), Card.class);
        assertThat(edit.items().getFirst().preview().after().path("startDate").asString()).isEqualTo(destination.toString());
        var moved = getActivity.execute(principal(), trip, refuge.id());
        assertThat(moved.startDate()).isEqualTo(destination);
        assertThat(moved.startTime()).isEqualTo(afternoon);

        var editDecision = decision(edit, "confirm", edit.items().getFirst());
        assertThat(decisions.decide(principal(), edit.id(), editDecision, false).stale()).isFalse();
        var edited = getActivity.execute(principal(), trip, refuge.id());
        assertThat(edited.startDate()).isEqualTo(destination);
        assertThat(edited.startTime()).isEqualTo(morning);
        assertThat(edited.endTime()).isEqualTo(end);
    }

    @Test
    void retriesInvalidMoveWithTargetedFeedbackAndAcceptsArgumentlessItinerary() {
        var conversation = store.create(owner.id(), null).id();
        var trip = proposeTrip(conversation);
        var date = java.time.LocalDate.of(2027, 3, 10);
        var beach = activity(trip, "Praia", date);
        var arguments =
                json.createObjectNode()
                        .put("sourceDate", date.toString())
                        .put("destinationDate", date.plusDays(1).toString());
        arguments.putArray("activityIds").add("Praia");
        var invalidMove =
                proposalStep(
                        new AtlasActions.Command(
                                AtlasActions.Capability.moveActivities, arguments));
        var corrected = arguments.deepCopy();
        corrected.putArray("activityIds").add(beach.id().toString());
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStep("itinerary"));
        planAt(PlanningStage.GENERAL)
                .thenReturn(invalidMove)
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call))
                                    .contains("itinerary", "activityIds", "UUIDs");
                            return readStepFrom("2027-03-10");
                        })
                // The re-read adds no unseen day, so the planner resolves with the data it has.
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(1);
                            assertThat(context)
                                    .anyMatch(
                                            m ->
                                                    m.content().contains(beach.id().toString())
                                                            && m.content().contains("Praia"));
                            return proposalStep(
                                    new AtlasActions.Command(
                                            AtlasActions.Capability.moveActivities,
                                            corrected));
                        });

        var turn = turn(conversation, "Mova a Praia para amanhã");
        var reply = reply(conversation, turn, ignored -> {});
        assertThat(reply.blocks().getFirst().path("type").asString()).isEqualTo("proposal");
        assertThat(getActivity.execute(principal(), trip, beach.id()).startDate()).isEqualTo(date);
        // One classification per turn: the Dashboard trip-creation turn and the move turn.
        verify(provider, times(2)).classify(anyList());

        planAt(PlanningStage.GENERAL).thenReturn(step("{}"));
        var retry = turn(conversation, "Passe a Praia para amanhã");
        assertThat(reply(conversation, retry, ignored -> {}).blocks()).isEmpty();
        verify(provider, never())
                .streamReply(
                        eq(AiProvider.Operation.REPLY), anyString(), anyList(), anyInt(), any());
    }

    @Test
    void repeatedMoveLookupRequiresAStructuredDecision() {
        var conversation = store.create(owner.id(), null).id();
        proposeTrip(conversation);
        clearInvocations(provider);
        var read = readStepFrom("2027-03-10");
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(read);
        planAt(PlanningStage.GENERAL)
                .thenReturn(readStep("itinerary"))
                .thenReturn(
                        step(
                                "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Qual"
                                    + " atividade?\",\"choices\":[]}"));

        var turn = turn(conversation, "Mova a atividade para amanhã");
        var reply = reply(conversation, turn, ignored -> {});
        assertThat(reply.blocks().getFirst().path("type").asString()).isEqualTo("question");
        verifyPlan(times(1), PlanningStage.ITINERARY_LOOKUP);
        verifyPlan(times(2), PlanningStage.GENERAL);
    }

    @Test
    void outOfTripDateAndMissingActivityEndWithoutProposalOrDbChanges() {
        var c = store.create(owner.id(), null).id();
        UUID trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var beach = activity(trip, "Praia", day);
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.GENERAL, false));
        planAnyStage()
                .thenReturn(
                        step(
                                json.writeValueAsString(
                                        Map.of(
                                                "type",
                                                "proposal",
                                                "items",
                                                List.of(
                                                        Map.of(
                                                                "action",
                                                                "moveActivities",
                                                                "args",
                                                                Map.of(
                                                                        "activityIds",
                                                                        List.of(beach.id()),
                                                                        "sourceDate",
                                                                        day,
                                                                        "destinationDate",
                                                                        "2027-03-20")))))));

        var outTurn = turn(c, "Mova a Praia para 2027-03-20");
        assertThat(reply(c, outTurn, ignored -> {}).blocks()).isEmpty();
        assertThat(
                        db.sql("select count(*) from assistant_proposals where message_id=?")
                                .param(outTurn.id())
                                .query(Long.class)
                                .single())
                .isZero();
        assertThat(getActivity.execute(principal(), trip, beach.id()).startDate()).isEqualTo(day);

        planAnyStage()
                .thenReturn(
                        step(
                                json.writeValueAsString(
                                        Map.of(
                                                "type",
                                                "proposal",
                                                "items",
                                                List.of(
                                                        Map.of(
                                                                "action",
                                                                "deleteActivity",
                                                                "args",
                                                                Map.of(
                                                                        "activityId",
                                                                        UUID.randomUUID())))))));
        var missingTurn = turn(c, "Remova atividade inexistente");
        assertThat(reply(c, missingTurn, ignored -> {}).blocks()).isEmpty();
        assertThat(
                        db.sql("select count(*) from assistant_proposals where message_id=?")
                                .param(missingTurn.id())
                                .query(Long.class)
                                .single())
                .isZero();
        assertThat(getActivity.execute(principal(), trip, beach.id()).title()).isEqualTo("Praia");
    }

    @Test
    void overlappingItineraryReadsSendEachDayOnceAndResolveTheMove() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var beach = activity(trip, "Praia", day);
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStep("itinerary"));
        var contexts = new ArrayList<String>();
        planAt(PlanningStage.GENERAL)
                .thenReturn(readStepFrom("2027-03-11"))
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(1);
                            context.forEach(m -> contexts.add(m.content()));
                            return step(
                                    "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Qual dia?\",\"choices\":[]}");
                        });
        var turn = turn(c, "Mova a Praia para o dia 11");
        reply(c, turn, ignored -> {});
        long praiaListings =
                contexts.stream()
                        .filter(m -> m.startsWith("Resultado de itinerary"))
                        .mapToLong(m -> m.split(beach.id().toString(), -1).length - 1)
                        .sum();
        assertThat(praiaListings).isEqualTo(1);
    }

    @Test
    void ambiguousMovesBecomeServerQuestionsAndDegenerateQuestionsAreRejected() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var ids = new ArrayList<UUID>();
        for (var start :
                new java.time.LocalTime[] {
                    java.time.LocalTime.of(9, 0), java.time.LocalTime.of(15, 0)
                })
            ids.add(
                    activity(trip, "Passeio", day, start, null)
                            .id());
        String move =
                "{\"type\":\"proposal\",\"items\":[{\"action\":\"moveActivities\",\"args\":"
                        + "{\"sourceDate\":\"2027-03-10\",\"destinationDate\":\"2027-03-11\","
                        + "\"activityIds\":[%s]}}]}";
        String one = "\"" + ids.getFirst() + "\"";
        String both = one + ",\"" + ids.getLast() + "\"";
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        // Reading from the destination day leaves the source day out of the context; the server
        // still checks the owner's real itinerary.
        planAt(PlanningStage.ITINERARY_LOOKUP)
                .thenReturn(
                        readStepFrom("2027-03-11"));
        var decision = new java.util.concurrent.atomic.AtomicReference<String>();
        planAt(PlanningStage.GENERAL).thenAnswer(call -> step(decision.get()));

        // Picking one twin, or moving both for a singular request, becomes the server's question.
        for (var pick : List.of(one, both)) {
            decision.set(move.formatted(pick));
            var turn = turn(c, "Mova o Passeio para o dia 11");
            var block = reply(c, turn, ignored -> {}).blocks().getFirst();
            assertThat(block.path("type").asString()).isEqualTo("question");
            assertThat(block.toString()).contains("Passeio às 09:00", "Passeio às 15:00");
        }
        // A time or a plural tells the twins apart, so the same picks are accepted.
        for (var accepted :
                Map.of(
                                one, "Mova o Passeio das 9h para o dia 11",
                                both, "Mova os passeios para o dia 11")
                        .entrySet()) {
            decision.set(move.formatted(accepted.getKey()));
            var turn = store.reserve(owner.id(), c, UUID.randomUUID(), accepted.getValue()).turn();
            assertThat(reply(c, turn, ignored -> {}).blocks().getFirst().toString())
                    .contains("proposal", ids.getFirst().toString());
        }

        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        step(
                                "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Qual"
                                        + " atividade?\",\"choices\":[\"Passeio\"]}"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("pergunta real");
                            return step(
                                    "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Forneça"
                                            + " o JSON.\",\"choices\":[]}");
                        })
                .thenReturn(
                        step(
                                "{\"type\":\"question\",\"mode\":\"single\",\"text\":\"Ainda"
                                        + " inválido.\",\"choices\":[]}"));
        var degenerate = turn(c, "Mova a atividade para o dia 11");
        // Three rejected steps end the turn without a question block or a proposal.
        assertThat(reply(c, degenerate, ignored -> {}).blocks()).isEmpty();
        assertThat(getActivity.execute(principal(), trip, ids.getFirst()).startDate())
                .isEqualTo(day);
    }

    @Test
    void aMoveWithoutSourceDayIdsSeesThatDayAndTwinQuestionsTakeSeveralPicks() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var morning = activity(trip, "Passeio", day, java.time.LocalTime.of(9, 0), null);
        activity(trip, "Passeio", day, java.time.LocalTime.of(15, 0), null);
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        // Only the destination day is read, so the planner has no ID for the source day.
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom("2027-03-11"));
        planAt(PlanningStage.GENERAL)
                .thenReturn(moveStep("2027-03-10", "2027-03-11", "uuid-passeio-0900"))
                .thenAnswer(
                        call -> {
                            List<AssistantMessage> context = call.getArgument(1);
                            assertThat(context)
                                    .anyMatch(
                                            m ->
                                                    m.content().contains("2027-03-10")
                                                            && m.content()
                                                                    .contains(morning.id().toString()));
                            assertThat(lastMessage(call)).contains("UUIDs");
                            // The same ID in upper case still names the activity.
                            return moveStep(
                                    "2027-03-10",
                                    "2027-03-11",
                                    morning.id().toString().toUpperCase(Locale.ROOT));
                        });
        var turn = turn(c, "Escolha do turno 3 [1]: Passeio às 09:00");
        var block = reply(c, turn, ignored -> {}).blocks().getFirst();
        assertThat(block.path("type").asString()).isEqualTo("proposal");
        assertThat(block.toString()).contains(morning.id().toString());

        // The planner's own question about the twins lets the traveler pick both, even when it
        // read only the destination day; a question about dates stays as asked.
        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        questionStep("single", "Qual passeio?", "Passeio das 09:00", "Passeio das 15:00"))
                .thenReturn(
                        questionStep("single", "Para qual dia?", "Passeio no dia 11", "Passeio no dia 12"));
        var ask = turn(c, "Mova o Passeio para o dia 11");
        var question = reply(c, ask, ignored -> {}).blocks().getFirst();
        assertThat(question.path("type").asString()).isEqualTo("question");
        assertThat(question.path("mode").asString()).isEqualTo("multi");
        var dates = turn(c, "Escolha do turno 4 [1]: Passeio das 09:00");
        var dateQuestion = reply(c, dates, ignored -> {}).blocks().getFirst();
        assertThat(dateQuestion.path("mode").asString()).isEqualTo("single");
        assertThat(getActivity.execute(principal(), trip, morning.id()).startDate()).isEqualTo(day);
    }

    @Test
    void aPickOfBothTwinsIsNeitherAskedAgainNorNarrowedToOne() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var morning = activity(trip, "Passeio", day, java.time.LocalTime.of(9, 0), null);
        var afternoon = activity(trip, "Passeio", day, java.time.LocalTime.of(15, 0), null);
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom("2027-03-10"));
        planAt(PlanningStage.GENERAL)
                .thenReturn(questionStep("multi", "Qual passeio?", "Passeio às 09:00", "Passeio às 15:00"))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("já escolheu");
                            // Only one of the picked twins: the server moves both.
                            return moveStep("2027-03-10", "2027-03-11", morning.id());
                        });
        var turn =
                turn(c, "Escolha do turno 3 [1, 2]: Passeio às 09:00, Passeio às 15:00");
        var block = reply(c, turn, ignored -> {}).blocks().getFirst();
        assertThat(block.path("type").asString()).isEqualTo("proposal");
        assertThat(block.path("items").size()).isEqualTo(2);
        assertThat(block.toString()).contains(morning.id().toString(), afternoon.id().toString());
    }

    @Test
    void aRejectionThatShowsAnUnseenDayDoesNotUseUpTheRetryOncePerTurn() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var morning = activity(trip, "Passeio", day, java.time.LocalTime.of(9, 0), null);
        var afternoon = activity(trip, "Passeio", day, java.time.LocalTime.of(15, 0), null);
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom("2027-03-11"));
        var twins = questionStep("multi", "Qual passeio?", "Passeio às 09:00", "Passeio às 15:00");
        planAt(PlanningStage.GENERAL)
                // Rejected, and the source day joins the context: no error counted.
                .thenReturn(moveStep("2027-03-10", "2027-03-11", "uuid-passeio-0900"))
                // Rejected as a repeated question with nothing new to show: first counted error.
                .thenReturn(twins)
                .thenReturn(moveStep("2027-03-10", "2027-03-11", morning.id()));
        var turn =
                turn(c, "Escolha do turno 3 [1, 2]: Passeio às 09:00, Passeio às 15:00");
        var block = reply(c, turn, ignored -> {}).blocks().getFirst();
        assertThat(block.path("type").asString()).isEqualTo("proposal");
        assertThat(block.toString()).contains(morning.id().toString(), afternoon.id().toString());

        // Further errors in the same turn exhaust the retry budget (2 retries allowed).
        planAt(PlanningStage.GENERAL)
                .thenReturn(moveStep("2027-03-10", "2027-03-11", "uuid-a"))
                .thenReturn(moveStep("2027-03-12", "2027-03-11", "uuid-b"))
                .thenReturn(moveStep("2027-03-10", "2027-03-11", "uuid-c"))
                .thenReturn(moveStep("2027-03-10", "2027-03-11", "uuid-d"))
                .thenReturn(moveStep("2027-03-10", "2027-03-11", morning.id()));
        var again = turn(c, "Mova o Passeio das 9h para o dia 11");
        assertThat(reply(c, again, ignored -> {}).blocks()).isEmpty();
    }

    /** A proposal of several moves, each {@code {sourceDate, destinationDate, ids...}}. */
    private AiProvider.Step movesStep(Object[]... moves) {
        var step = json.createObjectNode().put("type", "proposal");
        var items = step.putArray("items");
        for (var move : moves) {
            var args = json.createObjectNode().put("sourceDate", move[0].toString());
            args.put("destinationDate", move[1].toString());
            var ids = args.putArray("activityIds");
            for (int i = 2; i < move.length; i++) ids.add(move[i].toString());
            items.addObject().put("action", "moveActivities").set("args", args);
        }
        return step(step.toString());
    }

    @Test
    void aDaySwapIsOneCardWhoseOverlapsIgnoreWhatLeavesTheDay() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var firstDay = java.time.LocalDate.of(2027, 3, 10);
        var lastDay = firstDay.plusDays(2);
        var boat = activity(trip, "Escuna", firstDay, java.time.LocalTime.of(9, 0), java.time.LocalTime.NOON);
        var lunch =
                activity(trip, "Ostras", firstDay, java.time.LocalTime.of(12, 30), java.time.LocalTime.of(14, 0));
        var hike = activity(trip, "Trilha", lastDay, java.time.LocalTime.of(8, 0), java.time.LocalTime.of(13, 0));
        var swap =
                movesStep(
                        new Object[] {firstDay, lastDay, boat.id(), lunch.id()},
                        new Object[] {lastDay, firstDay, hike.id()});
        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStep("itinerary"));
        // The same date pair twice is refused with a correction that teaches one move each way.
        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        movesStep(
                                new Object[] {firstDay, lastDay, boat.id()},
                                new Object[] {firstDay, lastDay, lunch.id()}))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call)).contains("um item moveActivities por sentido");
                            return swap;
                        });

        var reply =
                reply(c, turn(c, "Troque as atividades de domingo com as de terça"), ignored -> {});

        assertThat(reply.text()).contains("Os horários foram mantidos", "depois de confirmar");
        var items = reply.blocks().getFirst().path("items");
        assertThat(items).hasSize(3);
        var tokens = new HashSet<String>();
        for (var item : items) {
            tokens.add(item.at("/preview/after/token").asString());
            assertThat(item.at("/preview/after/conflicts")).as(item.path("id").asString()).isEmpty();
            boolean fromSunday = !item.path("id").asString().equals(hike.id().toString());
            assertThat(item.at("/preview/after/destinationDate").asString())
                    .isEqualTo((fromSunday ? lastDay : firstDay).toString());
        }
        assertThat(tokens).hasSize(1);
        assertThat(getActivity.execute(principal(), trip, boat.id()).startDate()).isEqualTo(firstDay);
        assertThat(getActivity.execute(principal(), trip, hike.id()).startDate()).isEqualTo(lastDay);
    }

    @Test
    void movesNeverShareACardWithOtherEditsNorMoveOneActivityTwice() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var beach = activity(trip, "Praia", day);
        var move = json.createObjectNode().put("sourceDate", day.toString());
        move.put("destinationDate", day.plusDays(1).toString());
        move.putArray("activityIds").add(beach.id().toString());
        var edit = json.createObjectNode().put("activityId", beach.id().toString()).put("notes", "Levar protetor");
        planAnyStage()
                .thenReturn(
                        proposalStep(
                                new AtlasActions.Command(AtlasActions.Capability.moveActivities, move),
                                new AtlasActions.Command(AtlasActions.Capability.updateActivity, edit)));
        var reply = reply(c, turn(c, "Mova a Praia e anote o protetor"), ignored -> {});
        assertThat(reply.blocks()).isEmpty();
        assertThat(reply.text()).startsWith("Não consegui validar");

        planAnyStage()
                .thenReturn(
                        movesStep(
                                new Object[] {day, day.plusDays(1), beach.id()},
                                new Object[] {day, day.plusDays(2), beach.id()}));
        var twice = reply(c, turn(c, "Mova a Praia para o dia 11 e o dia 12"), ignored -> {});
        assertThat(twice.blocks()).isEmpty();
        assertThat(getActivity.execute(principal(), trip, beach.id()).startDate()).isEqualTo(day);
    }

    /** Stubs a move turn that reads the itinerary and proposes moving {@code activity} a day on. */
    private void stubMove(Activity activity, java.time.LocalDate day, boolean extraQuestion) {
        var args =
                json.createObjectNode()
                        .put("sourceDate", day.toString())
                        .put("destinationDate", day.plusDays(1).toString());
        args.putArray("activityIds").add(activity.id().toString());
        when(provider.classify(anyList()))
                .thenReturn(new Classification(Intent.MOVE_ACTIVITY, extraQuestion));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom(day.toString()));
        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        proposalStep(
                                new AtlasActions.Command(
                                        AtlasActions.Capability.moveActivities, args)));
    }

    @Test
    void answersTheOtherQuestionOfAMoveMessageBeforeTheReviewText() {
        var c = store.create(owner.id(), null).id();
        UUID trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        var beach = activity(trip, "Praia", day);
        stubMove(beach, day, true);
        replyWith().thenReturn("O dia 11 fica tranquilo.");
        var streamed = new StringBuilder();

        var reply =
                reply(c,
                        turn(c, "Mova a Praia para amanhã? E o dia 11 fica cheio?"),
                        streamed::append);

        assertThat(reply.blocks().getFirst().path("type").asString()).isEqualTo("proposal");
        assertThat(reply.text()).startsWith("O dia 11 fica tranquilo.\n\nRevise a mudança de dia");
        verify(provider, times(1))
                .streamReply(
                        eq(AiProvider.Operation.REPLY),
                        contains(AtlasPrompts.REPLY_PROPOSAL),
                        anyList(),
                        anyInt(),
                        any());
        assertThat(getActivity.execute(principal(), trip, beach.id()).startDate()).isEqualTo(day);
    }

    @Test
    void aMoveOnlyMessageRunsNoReply() {
        var c = store.create(owner.id(), null).id();
        UUID trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        stubMove(activity(trip, "Praia", day), day, false);

        var reply = reply(c, turn(c, "Mova a Praia para amanhã"), ignored -> {});

        assertThat(reply.blocks().getFirst().path("type").asString()).isEqualTo("proposal");
        assertThat(reply.text()).startsWith("Revise a mudança de dia");
        verify(provider, never())
                .streamReply(
                        eq(AiProvider.Operation.REPLY), anyString(), anyList(), anyInt(), any());
    }

    @Test
    void aFailedFollowUpReplyKeepsTheProposalAndSavesWhatWasStreamed() {
        var c = store.create(owner.id(), null).id();
        UUID trip = proposeTrip(c);
        var day = java.time.LocalDate.of(2027, 3, 10);
        stubMove(activity(trip, "Praia", day), day, true);
        replyWith()
                .thenAnswer(
                        call -> {
                            Consumer<String> delta = call.getArgument(4);
                            delta.accept("Em março");
                            throw new ConversationFailure(
                                    ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
                        });
        var streamed = new StringBuilder();

        var reply = reply(c, turn(c, "Mova a Praia? E o dia 11?"), streamed::append);

        assertThat(reply.blocks().getFirst().path("type").asString()).isEqualTo("proposal");
        assertThat(reply.text())
                .startsWith("Em março\n\nNão consegui responder sua outra pergunta agora")
                .contains("Revise a mudança de dia")
                .isEqualTo(streamed.toString());
    }

    @Test
    void anExtraQuestionWithoutAProposalRepliesOnce() {
        var c = store.create(owner.id(), null).id();
        proposeTrip(c);
        when(provider.classify(anyList()))
                .thenReturn(new Classification(Intent.GENERAL, true));
        planAnyStage().thenReturn(textStep());
        replyWith().thenReturn("Resposta.");

        var reply = reply(c, turn(c, "O dia 11 fica cheio?"), ignored -> {});

        assertThat(reply.text()).isEqualTo("Resposta.");
        verify(provider, times(1))
                .streamReply(
                        eq(AiProvider.Operation.REPLY), anyString(), anyList(), anyInt(), any());
    }

    @Test
    void reorganizesAndSplitsActivityOnSameDayEvenWhenClassifiedAsMoveActivity() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = LocalDate.of(2027, 3, 10);
        var combined =
                activity(
                        trip,
                        "Itaipu Panorâmica e Templo Budista",
                        day,
                        LocalTime.of(9, 0),
                        LocalTime.of(12, 0));
        var lunch =
                activity(
                        trip,
                        "Restaurante Barracão",
                        day,
                        LocalTime.of(12, 30),
                        LocalTime.of(14, 0));
        var mosque =
                activity(
                        trip,
                        "Mesquita Omar Ibn Al-Khattab",
                        day,
                        LocalTime.of(15, 0),
                        LocalTime.of(16, 0));

        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom(day.toString()));
        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        proposalStep(
                                new AtlasActions.Command(
                                        AtlasActions.Capability.updateActivity,
                                        json.createObjectNode()
                                                .put("activityId", combined.id().toString())
                                                .put("title", "Itaipu Panorâmica")
                                                .put("startTime", "09:00")
                                                .put("endTime", "11:30")),
                                new AtlasActions.Command(
                                        AtlasActions.Capability.updateActivity,
                                        json.createObjectNode()
                                                .put("activityId", lunch.id().toString())
                                                .put("startTime", "12:00")
                                                .put("endTime", "13:30")),
                                new AtlasActions.Command(
                                        AtlasActions.Capability.createActivity,
                                        json.createObjectNode()
                                                .put("title", "Templo Budista")
                                                .put("type", "LEISURE")
                                                .put("startDate", day.toString())
                                                .put("endDate", day.toString())
                                                .put("startTime", "14:00")
                                                .put("endTime", "15:00")),
                                new AtlasActions.Command(
                                        AtlasActions.Capability.updateActivity,
                                        json.createObjectNode()
                                                .put("activityId", mosque.id().toString())
                                                .put("startTime", "15:30")
                                                .put("endTime", "16:30"))));

        var reply = reply(c, turn(c, "Faça esses ajustes"), ignored -> {});
        var card = json.treeToValue(reply.blocks().getFirst(), Card.class);
        assertThat(card.items()).hasSize(4);

        var decision = decision(card, "confirm", card.items().toArray(Item[]::new));
        assertThat(decisions.decide(principal(), card.id(), decision, false).stale()).isFalse();

        var updatedCombined = getActivity.execute(principal(), trip, combined.id());
        assertThat(updatedCombined.title()).isEqualTo("Itaipu Panorâmica");
        assertThat(updatedCombined.startTime()).isEqualTo(LocalTime.of(9, 0));
        assertThat(updatedCombined.endTime()).isEqualTo(LocalTime.of(11, 30));
        assertThat(getActivity.execute(principal(), trip, lunch.id()).startTime())
                .isEqualTo(LocalTime.of(12, 0));
        assertThat(getActivity.execute(principal(), trip, mosque.id()).startTime())
                .isEqualTo(LocalTime.of(15, 30));
        var dayActivities =
                itinerary.execute(principal(), trip).days().stream()
                        .filter(d -> d.date().equals(day))
                        .findFirst()
                        .orElseThrow()
                        .timedItems();
        assertThat(dayActivities)
                .extracting(item -> item.activity().title())
                .containsExactly(
                        "Itaipu Panorâmica",
                        "Restaurante Barracão",
                        "Templo Budista",
                        "Mesquita Omar Ibn Al-Khattab");
    }

    @Test
    void mixedProposalWithMoveAndEditsConfirmsAtomically() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = LocalDate.of(2027, 3, 10);
        var nextDay = day.plusDays(1);
        var mosque = activity(trip, "Mesquita", day, LocalTime.of(15, 0), LocalTime.of(16, 0));
        var lunch = activity(trip, "Barracão", day, LocalTime.of(12, 30), LocalTime.of(14, 0));

        var moveArgs =
                json.createObjectNode()
                        .put("sourceDate", day.toString())
                        .put("destinationDate", nextDay.toString());
        moveArgs.putArray("activityIds").add(mosque.id().toString());
        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        proposalStep(
                                new AtlasActions.Command(
                                        AtlasActions.Capability.moveActivities, moveArgs),
                                new AtlasActions.Command(
                                        AtlasActions.Capability.updateActivity,
                                        json.createObjectNode()
                                                .put("activityId", lunch.id().toString())
                                                .put("startTime", "12:00")
                                                .put("endTime", "13:30")),
                                new AtlasActions.Command(
                                        AtlasActions.Capability.createActivity,
                                        json.createObjectNode()
                                                .put("title", "Templo Budista")
                                                .put("type", "LEISURE")
                                                .put("startDate", day.toString())
                                                .put("endDate", day.toString())
                                                .put("startTime", "14:00")
                                                .put("endTime", "15:00"))));

        var reply =
                reply(
                        c,
                        turn(
                                c,
                                "Mova a Mesquita para amanhã, ajuste o Barracão para 12h e adicione"
                                        + " o Templo Budista às 14h"),
                        ignored -> {});
        var card = json.treeToValue(reply.blocks().getFirst(), Card.class);
        assertThat(card.items()).hasSize(3);
        assertThat(reply.text()).contains("Nas mudanças de dia, os horários foram mantidos");

        var decision = decision(card, "confirm", card.items().toArray(Item[]::new));
        assertThat(decisions.decide(principal(), card.id(), decision, false).stale()).isFalse();

        assertThat(getActivity.execute(principal(), trip, mosque.id()).startDate()).isEqualTo(nextDay);
        assertThat(getActivity.execute(principal(), trip, lunch.id()).startTime())
                .isEqualTo(LocalTime.of(12, 0));
        var created =
                itinerary.execute(principal(), trip).days().stream()
                        .filter(d -> d.date().equals(day))
                        .findFirst()
                        .orElseThrow()
                        .timedItems();
        assertThat(created)
                .extracting(item -> item.activity().title())
                .containsExactly("Barracão", "Templo Budista");
    }

    @Test
    void rejectsConflictingMoveAndUpdateOnSameActivityAndRecovers() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = LocalDate.of(2027, 3, 10);
        var beach = activity(trip, "Praia", day);
        var move =
                json.createObjectNode()
                        .put("sourceDate", day.toString())
                        .put("destinationDate", day.plusDays(1).toString());
        move.putArray("activityIds").add(beach.id().toString());
        var edit =
                json.createObjectNode()
                        .put("activityId", beach.id().toString())
                        .put("notes", "Levar protetor");

        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        proposalStep(
                                new AtlasActions.Command(
                                        AtlasActions.Capability.moveActivities, move),
                                new AtlasActions.Command(
                                        AtlasActions.Capability.updateActivity, edit)))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call))
                                    .contains("Não misture moveActivities com updateActivity");
                            return proposalStep(
                                    new AtlasActions.Command(
                                            AtlasActions.Capability.moveActivities, move));
                        });

        var reply = reply(c, turn(c, "Mova a Praia para amanhã e anote o protetor"), ignored -> {});
        var card = json.treeToValue(reply.blocks().getFirst(), Card.class);
        assertThat(card.items()).hasSize(1);
        assertThat(card.items().getFirst().preview().command().action())
                .isEqualTo(AtlasActions.Capability.moveActivities);
    }

    @Test
    void updateActivityCanChangePlaceId() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = LocalDate.of(2027, 3, 10);
        var lunch = activity(trip, "Almoço", day, LocalTime.NOON, LocalTime.of(13, 30));
        doReturn(
                        new Place(
                                "rest-new",
                                "Restaurante Barracão",
                                "Av. Silvio Américo Sasdelli, 1010",
                                -25.5,
                                -54.58,
                                "restaurant",
                                List.of("restaurant"),
                                4.6,
                                1200,
                                List.of(),
                                null,
                                null,
                                null,
                                null,
                                null,
                                List.of()))
                .when(placeDetails)
                .execute(eq(principal()), eq(new PlaceDetailsQuery("rest-new", null)));

        planAt(PlanningStage.GENERAL)
                .thenReturn(
                        proposalStep(
                                new AtlasActions.Command(
                                        AtlasActions.Capability.updateActivity,
                                        json.createObjectNode()
                                                .put("activityId", lunch.id().toString())
                                                .put("title", "Restaurante Barracão")
                                                .put("placeId", "rest-new"))));

        var reply = reply(c, turn(c, "Troque o almoço para o Restaurante Barracão"), ignored -> {});
        var card = json.treeToValue(reply.blocks().getFirst(), Card.class);
        var decision = decision(card, "confirm", card.items().getFirst());
        assertThat(decisions.decide(principal(), card.id(), decision, false).stale()).isFalse();

        var updated = getActivity.execute(principal(), trip, lunch.id());
        assertThat(updated.title()).isEqualTo("Restaurante Barracão");
        assertThat(updated.place()).isNotNull();
        assertThat(updated.place().placeId()).isEqualTo("rest-new");
        assertThat(updated.place().displayName()).isEqualTo("Restaurante Barracão");
    }

    @Test
    void sameDayMoveWithMultipleActivitiesRecoversToGeneral() {
        var c = store.create(owner.id(), null).id();
        var trip = proposeTrip(c);
        var day = LocalDate.of(2027, 3, 10);
        var first = activity(trip, "Itaipu", day, LocalTime.of(9, 0), LocalTime.of(11, 30));
        var second = activity(trip, "Mesquita", day, LocalTime.of(15, 0), LocalTime.of(16, 0));

        when(provider.classify(anyList())).thenReturn(new Classification(Intent.MOVE_ACTIVITY, false));
        planAt(PlanningStage.ITINERARY_LOOKUP).thenReturn(readStepFrom(day.toString()));
        planAt(PlanningStage.GENERAL)
                .thenReturn(movesStep(new Object[] {day, day, first.id(), second.id()}))
                .thenAnswer(
                        call -> {
                            assertThat(lastMessage(call))
                                    .contains("A atividade já está no dia informado");
                            return proposalStep(
                                    new AtlasActions.Command(
                                            AtlasActions.Capability.updateActivity,
                                            json.createObjectNode()
                                                    .put("activityId", second.id().toString())
                                                    .put("startTime", "15:30")
                                                    .put("endTime", "16:30")));
                        });

        var reply = reply(c, turn(c, "Ajuste a Mesquita para 15h30"), ignored -> {});
        var card = json.treeToValue(reply.blocks().getFirst(), Card.class);
        assertThat(card.items()).singleElement().satisfies(item -> {
            assertThat(item.preview().command().action())
                    .isEqualTo(AtlasActions.Capability.updateActivity);
            assertThat(item.preview().after().path("startTime").asString()).startsWith("15:30");
        });
    }
}
