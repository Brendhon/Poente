package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.AtlasSnapshot;
import com.poente.api.auth.domain.*;
import com.poente.api.auth.domain.port.*;
import com.poente.api.trips.domain.*;
import com.poente.api.trips.domain.port.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;

class AtlasSnapshotTest {
    @Test
    void favorsRequestedDayAndIncludesOnlyUsefulProfileFields() {
        var profiles = mock(UserProfileRepository.class);
        var activities = mock(ActivityRepository.class);
        var trips = mock(TripRepository.class);
        var id = UUID.randomUUID();
        var owner = UUID.randomUUID();
        var monday = LocalDate.of(2030, 6, 3);
        var now = Instant.parse("2030-06-01T12:00:00Z");
        var snapshot =
                new AtlasSnapshot(trips, activities, profiles, Clock.fixed(now, ZoneOffset.UTC));
        assertThat(snapshot.build(owner, null, "Olá")).isEmpty();
        when(profiles.findByUserId(owner))
                .thenReturn(
                        Optional.of(
                                new UserProfile(
                                        owner,
                                        LocalDate.of(2000, 2, 1),
                                        MobilityAccessibility.LIMITED_WALKING,
                                        "Escadas",
                                        List.of("teatro"),
                                        null,
                                        null,
                                        null,
                                        now,
                                        now)));
        when(trips.findByIdAndOwner(id, owner))
                .thenReturn(
                        Optional.of(
                                new Trip(
                                        id,
                                        owner,
                                        "Recife",
                                        null,
                                        new TripCountry("BR", "Brasil"),
                                        List.of("Olinda"),
                                        monday,
                                        monday.plusDays(4),
                                        new TripProfile(
                                                2, null, null, null, List.of(), "Sem glúten"),
                                        now,
                                        now)));
        var agenda = new ArrayList<Activity>();
        for (int i = 0; i < 40; i++) {
            var date = i == 39 ? monday.plusDays(1) : monday;
            agenda.add(
                    new Activity(
                            UUID.randomUUID(),
                            id,
                            ActivityType.FOOD,
                            null,
                            i == 39 ? "Almoço reservado" : "Outro compromisso ".repeat(7),
                            null,
                            date,
                            date,
                            LocalTime.NOON,
                            LocalTime.of(13, 0),
                            "Private notes",
                            now,
                            now));
        }
        when(activities.findAllByTripId(id)).thenReturn(agenda);
        String result = snapshot.build(owner, id, "O que cabe na terça?");
        assertThat(result)
                .contains(
                        "idade=30",
                        "Escadas",
                        "teatro",
                        "Olinda",
                        "Sem glúten",
                        "12:00 13:00 Almoço reservado",
                        "Agenda parcial")
                .doesNotContain("Private notes", "2000-02-01", owner.toString());
        assertThat(result.indexOf("Almoço reservado"))
                .isLessThan(result.indexOf("Outro compromisso"));
    }
}
