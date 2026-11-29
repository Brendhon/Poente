package com.poente.api.assistant.application;

import static org.assertj.core.api.Assertions.*;

import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.domain.AssistantMessage;
import java.time.Instant;
import java.time.LocalTime;
import java.util.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class MoveAmbiguityTest {
    private static final String DAY = "2027-03-10";
    private static final String MORNING = "a0000000-0000-0000-0000-000000000009";
    private static final String AFTERNOON = "a0000000-0000-0000-0000-000000000015";
    private static final String BEACH = "b0000000-0000-0000-0000-000000000001";

    /** The source day as the itinerary read returns it: two same-titled activities and one more. */
    private static final List<Map<String, Object>> ITINERARY =
            List.of(
                    Map.of(
                            "date",
                            DAY,
                            "activities",
                            List.of(
                                    Arrays.asList(MORNING, "Passeio", LocalTime.of(9, 0), null),
                                    Arrays.asList(AFTERNOON, "Passeio", LocalTime.of(15, 0), null),
                                    Arrays.asList(BEACH, "Praia", null, null))));

    private static MoveAmbiguity request(String words) {
        return new MoveAmbiguity(
                List.of(
                        new AssistantMessage(
                                AssistantMessage.Role.USER,
                                "Dados atuais:\nPasseio 9h\n"
                                        + AtlasPlanner.TRAVELER_MESSAGE
                                        + words,
                                Instant.now())));
    }

    private static Command move(String... ids) {
        var args = JsonMapper.shared().createObjectNode().put("sourceDate", DAY);
        args.put("destinationDate", "2027-03-11");
        var list = args.putArray("activityIds");
        for (var id : ids) list.add(id);
        return new Command(Capability.moveActivities, args);
    }

    /** The source day with an untimed Passeio as well, and two identical untimed Mirantes. */
    private static final String UNTIMED = "c0000000-0000-0000-0000-000000000001";

    private static final List<Map<String, Object>> WITH_UNTIMED =
            List.of(
                    Map.of(
                            "date",
                            DAY,
                            "activities",
                            List.of(
                                    Arrays.asList(MORNING, "Passeio", LocalTime.of(9, 0), null),
                                    Arrays.asList(UNTIMED, "Passeio", null, null),
                                    Arrays.asList("m1", "Mirante", null, null),
                                    Arrays.asList("m2", "Mirante", null, null))));

    private static MoveAmbiguity conversation(String... turns) {
        var messages = new ArrayList<AssistantMessage>();
        for (int i = 0; i < turns.length; i++)
            messages.add(
                    new AssistantMessage(
                            i % 2 == 0
                                    ? AssistantMessage.Role.USER
                                    : AssistantMessage.Role.ASSISTANT,
                            turns[i],
                            Instant.now()));
        return new MoveAmbiguity(messages);
    }

    @Test
    void pickingOneTwinAsksWhichWithTheirTimes() {
        var ask = request("Mova o Passeio para o dia 11").check(ITINERARY, move(MORNING));
        assertThat(ask.text()).isEqualTo("Qual Passeio você quer mover?");
        assertThat(ask.choices()).containsExactly("Passeio às 09:00", "Passeio às 15:00");
    }

    @Test
    void movingEveryTwinNeedsThePluralTitle() {
        var singular = request("Mova o Passeio para o dia 11");
        assertThat(singular.check(ITINERARY, move(MORNING, AFTERNOON))).isNotNull();
        for (var plural :
                List.of("Mova os passeios para o dia 11", "Mova ambos os passeios para o dia 11"))
            assertThat(request(plural).check(ITINERARY, move(MORNING, AFTERNOON))).isNull();
        // A quantifier about something else does not stand for the twins.
        assertThat(
                        request("Mova o passeio para o dia em que todos estão livres")
                                .check(ITINERARY, move(MORNING, AFTERNOON)))
                .isNotNull();
    }

    @Test
    void namingEveryTwinsTimeMovesThemAll() {
        assertThat(
                        request("Mova o passeio das 9h e o das 15h para o dia 11")
                                .check(ITINERARY, move(MORNING, AFTERNOON)))
                .isNull();
    }

    @Test
    void aTimeCountsOnlyNextToTheActivity() {
        for (var timed :
                List.of(
                        "Mova o Passeio das 9h para o dia 11",
                        "Mova o Passeio de 09:00 para o 11",
                        "Mova o das 9h para o dia 11"))
            assertThat(request(timed).check(ITINERARY, move(MORNING))).isNull();
        // The context's own "Passeio 9h" is not the traveler's words.
        assertThat(request("Mova o Passeio das 15h").check(ITINERARY, move(MORNING))).isNotNull();
        assertThat(
                        request("Mova o passeio para o dia 11, depois do almoço das 9h")
                                .check(ITINERARY, move(MORNING)))
                .isNotNull();
    }

    @Test
    void aChosenLabelResolvesTheQuestionEvenWithoutATime() {
        var ask = request("Mova o passeio").check(WITH_UNTIMED, move(UNTIMED));
        assertThat(ask.choices()).containsExactly("Passeio às 09:00", "Passeio sem horário");
        assertThat(
                        request("Escolha do turno 7 [2]: Passeio sem horário")
                                .check(WITH_UNTIMED, move(UNTIMED)))
                .isNull();
        assertThat(
                        request("Escolha do turno 7 [1, 2]: Passeio às 09:00, Passeio sem horário")
                                .check(WITH_UNTIMED, move(MORNING, UNTIMED)))
                .isNull();
    }

    @Test
    void identicalTwinsAreNeverAskedAbout() {
        assertThat(request("Mova o mirante").check(WITH_UNTIMED, move("m1"))).isNull();
    }

    @Test
    void anEarlierAnswerToAQuestionStillCounts() {
        var answered =
                conversation(
                        "Mova o passeio das 9h",
                        "Para qual dia você quer mover?",
                        "Dados atuais:\n" + AtlasPlanner.TRAVELER_MESSAGE + "Para o dia 11");
        assertThat(answered.check(ITINERARY, move(MORNING))).isNull();
        var unrelated =
                conversation(
                        "Mova o passeio das 9h",
                        "Pronto, proposta criada.",
                        "Mova o passeio para o dia 11");
        assertThat(unrelated.check(ITINERARY, move(MORNING))).isNotNull();
    }

    @Test
    void aSingleActivityOrAnotherDayIsNeverAmbiguous() {
        assertThat(request("Mova a Praia para o dia 11").check(ITINERARY, move(BEACH))).isNull();
        var elsewhere = move(MORNING);
        elsewhere.args().put("sourceDate", "2027-03-12");
        assertThat(request("Mova o Passeio").check(ITINERARY, elsewhere)).isNull();
    }
}
