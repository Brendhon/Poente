package com.poente.api.assistant.application;

import static org.assertj.core.api.Assertions.*;

import com.poente.api.assistant.application.AtlasActions.Capability;
import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.domain.AssistantMessage;
import com.poente.api.shared.i18n.SupportedLocale;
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
    void englishAmbiguityPreservesTitlesAndRecognizesTimesAndOldChoiceLabels() {
        var ask = request("Move Passeio to Tuesday").check(WITH_UNTIMED, move(UNTIMED), SupportedLocale.EN);
        assertThat(ask.text()).isEqualTo("Which Passeio do you want to move?");
        assertThat(ask.choices()).containsExactly("Passeio at 09:00", "Passeio with no time");
        assertThat(request("Move the one at 3 pm").check(ITINERARY, move(AFTERNOON), SupportedLocale.EN)).isNull();
        assertThat(request("Move Passeio at 09:00 PM").check(ITINERARY, move(MORNING), SupportedLocale.EN)).isNotNull();
        assertThat(request("Escolha do turno 7 [2]: Passeio with no time")
                .check(WITH_UNTIMED, move(UNTIMED), SupportedLocale.PT_BR)).isNull();
        assertThat(MoveAmbiguity.namesTimes(List.of("Passeio at 9 am", "Passeio with no time"))).isTrue();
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

    @Test
    void aLabelInTheModelsOwnWordsResolvesTheQuestion() {
        assertThat(
                        request("Escolha do turno 7 [2]: Passeio (sem horário)")
                                .check(WITH_UNTIMED, move(UNTIMED)))
                .isNull();
        assertThat(
                        request("Escolha do turno 7 [1]: Passeio (sem horário definido)")
                                .check(WITH_UNTIMED, move(MORNING)))
                .isNotNull();
    }

    @Test
    void theSourceDayListsItsActivityIds() {
        assertThat(MoveAmbiguity.activityIdsOn(ITINERARY, DAY))
                .containsExactlyInAnyOrder(MORNING, AFTERNOON, BEACH);
        assertThat(MoveAmbiguity.activityIdsOn(ITINERARY, "2027-03-11")).isEmpty();
    }

    @Test
    void choicesNamingSameTitledActivitiesOfferTwins() {
        List<Object> days = new ArrayList<>(ITINERARY);
        assertThat(MoveAmbiguity.offersTwins(days, List.of("Passeio das 09:00", "Passeio (15h)")))
                .isTrue();
        assertThat(MoveAmbiguity.offersTwins(days, List.of("Passeio às 09:00", "Praia")))
                .isFalse();
        assertThat(MoveAmbiguity.offersTwins(days, List.of("Passeio às 09:00"))).isFalse();
        assertThat(MoveAmbiguity.offersTwins(days, List.of("11 de março", "12 de março")))
                .isFalse();
        // Naming the title without telling the twins apart asks something else, such as a date.
        assertThat(
                        MoveAmbiguity.offersTwins(
                                days, List.of("Passeio no dia 11", "Passeio no dia 12")))
                .isFalse();
    }

    @Test
    void aPickOfSeveralTwinsMovesExactlyThose() {
        var both = request("Escolha do turno 7 [1, 2]: Passeio das 09:00, Passeio às 15:00");
        var adjusted = both.withChosenTwins(ITINERARY, move(MORNING));
        assertThat(adjusted.args().path("activityIds").valueStream().map(n -> n.asString()))
                .containsExactly(MORNING, AFTERNOON);
        assertThat(both.check(ITINERARY, adjusted)).isNull();
        // A pick of one twin drops the other, and a move of something else is left alone.
        var one = request("Escolha do turno 7 [2]: Passeio às 15:00");
        assertThat(
                        one.withChosenTwins(ITINERARY, move(MORNING, AFTERNOON))
                                .args()
                                .path("activityIds")
                                .valueStream()
                                .map(n -> n.asString()))
                .containsExactly(AFTERNOON);
        var beach = move(BEACH);
        assertThat(both.withChosenTwins(ITINERARY, beach)).isSameAs(beach);
        // Typed words are not a pick; the question rule handles them.
        var typed = move(MORNING);
        assertThat(request("Mova os dois passeios das 9h e 15h").withChosenTwins(ITINERARY, typed))
                .isSameAs(typed);
    }

    @Test
    void onlyTheSameTwinsAskedRightAfterAPickAmongThemRepeatTheQuestion() {
        List<Object> days = new ArrayList<>(ITINERARY);
        var twins = List.of("Passeio às 09:00", "Passeio às 15:00");
        var picked = request("Escolha do turno 7 [1]: Passeio às 09:00");
        assertThat(picked.repeatedTwinsDay(days, twins)).isEqualTo(DAY);
        assertThat(picked.repeatedTwinsDay(days, List.of("Passeio no dia 11", "Passeio no dia 12")))
                .isNull();
        assertThat(request("Escolha do turno 7 [1]: 11 de março").repeatedTwinsDay(days, twins))
                .isNull();
        assertThat(request("Mova o Passeio das 9h").repeatedTwinsDay(days, twins)).isNull();
    }

    @Test
    void titlesWithBracketsStillMatchWordByWord() {
        List<Object> shows =
                List.of(
                        Map.of(
                                "date",
                                DAY,
                                "activities",
                                List.of(
                                        Arrays.asList("s20", "Show (acústico)", LocalTime.of(20, 0), null),
                                        Arrays.asList("s22", "Show (acústico)", LocalTime.of(22, 0), null))));
        assertThat(
                        MoveAmbiguity.offersTwins(
                                shows, List.of("Show (acústico) às 20:00", "Show (acústico) às 22:00")))
                .isTrue();
        var move = move("s20");
        assertThat(request("Mova o Show acústico das 20h").check(shows, move)).isNull();
    }

    @Test
    void wordsTypedAfterThePickAreNoPick() {
        var picked = request("Escolha do turno 7 [1]: Passeio às 09:00 — menos o das 15h");
        assertThat(
                        picked.withChosenTwins(ITINERARY, move(MORNING, AFTERNOON))
                                .args()
                                .path("activityIds")
                                .valueStream()
                                .map(n -> n.asString()))
                .containsExactly(MORNING);
    }

    @Test
    void theSameTwinsOnSeveralDaysLeaveThePickedDayUnknown() {
        List<Object> days =
                List.of(
                        ITINERARY.getFirst(),
                        Map.of(
                                "date",
                                "2027-03-12",
                                "activities",
                                List.of(
                                        Arrays.asList("x9", "Passeio", LocalTime.of(9, 0), null),
                                        Arrays.asList("x15", "Passeio", LocalTime.of(15, 0), null))));
        var twins = List.of("Passeio às 09:00", "Passeio às 15:00");
        assertThat(MoveAmbiguity.offersTwins(days, twins)).isTrue();
        assertThat(request("Escolha do turno 7 [1]: Passeio às 09:00").repeatedTwinsDay(days, twins))
                .isNull();
    }

    @Test
    void onlyLabelsWithTimesCanNameTwins() {
        assertThat(MoveAmbiguity.namesTimes(List.of("Passeio às 09:00", "Trilha (sem horário)")))
                .isTrue();
        assertThat(MoveAmbiguity.namesTimes(List.of("Passeio no dia 11", "13/04"))).isFalse();
    }
}
