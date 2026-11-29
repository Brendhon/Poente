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

    @Test
    void pickingOneTwinAsksWhichWithTheirTimes() {
        var ask = request("Mova o Passeio para o dia 11").check(ITINERARY, move(MORNING));
        assertThat(ask.text()).isEqualTo("Qual Passeio você quer mover?");
        assertThat(ask.choices()).containsExactly("Passeio às 09:00", "Passeio às 15:00");
    }

    @Test
    void movingEveryTwinNeedsAPluralRequest() {
        var singular = request("Mova o Passeio para o dia 11");
        assertThat(singular.check(ITINERARY, move(MORNING, AFTERNOON))).isNotNull();
        for (var plural : List.of("Mova os passeios para o dia 11", "Mova todos para o dia 11"))
            assertThat(request(plural).check(ITINERARY, move(MORNING, AFTERNOON))).isNull();
    }

    @Test
    void aNamedTimeTellsTheTwinsApart() {
        for (var timed :
                List.of("Mova o Passeio das 9h para o dia 11", "Mova o Passeio de 09:00 para o 11"))
            assertThat(request(timed).check(ITINERARY, move(MORNING))).isNull();
        // The context's own "Passeio 9h" is not the traveler's words.
        assertThat(request("Mova o Passeio das 15h").check(ITINERARY, move(MORNING))).isNotNull();
    }

    @Test
    void aSingleActivityOrAnotherDayIsNeverAmbiguous() {
        assertThat(request("Mova a Praia para o dia 11").check(ITINERARY, move(BEACH))).isNull();
        var elsewhere = move(MORNING);
        elsewhere.args().put("sourceDate", "2027-03-12");
        assertThat(request("Mova o Passeio").check(ITINERARY, elsewhere)).isNull();
    }
}
