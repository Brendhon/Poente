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
        var expenses = mock(TripExpenseRepository.class);
        var trips = mock(TripRepository.class);
        var id = UUID.randomUUID();
        var owner = UUID.randomUUID();
        var monday = LocalDate.of(2030, 6, 3);
        var now = Instant.parse("2030-06-01T12:00:00Z");
        var snapshot =
                new AtlasSnapshot(trips, activities, expenses, profiles, mock(TripTravelerRepository.class), Clock.fixed(now, ZoneOffset.UTC));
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
                                        "Carnaval com amigos em Olinda.",
                                        new TripCountry("BR", "Brasil"),
                                        List.of("Olinda"),
                                        monday,
                                        monday.plusDays(4),
                                        new TripProfile(
                                                2, null, null, null, List.of(), "Sem glúten"),
                                        now,
                                        now, null)));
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
                            null,
                            now,
                            now, null));
        }
        when(activities.findAllByTripId(id)).thenReturn(agenda);
        String result = snapshot.build(owner, id, "O que cabe na terça?");
        assertThat(result)
                .contains(
                        "idade=30",
                        "Escadas",
                        "teatro",
                        "Olinda",
                        "descrição=Carnaval com amigos em Olinda.",
                        "Sem glúten",
                        "12:00 13:00 Almoço reservado",
                        "Agenda parcial")
                .doesNotContain("Private notes", "2000-02-01", owner.toString());
        assertThat(result.indexOf("Almoço reservado"))
                .isLessThan(result.indexOf("Outro compromisso"));
        for (String query : List.of("TUESDAY?", "E na terça-feira?", "E na terca?", "Maybe Tuesday, mas também quarta.")) {
            assertThat(snapshot.build(owner, id, query)).as(query).contains("Almoço reservado");
        }
        for (String query : List.of("Intercalado", "terçafeira", "superTuesday", "Tuesday123")) {
            assertThat(snapshot.build(owner, id, query)).as(query).doesNotContain("Almoço reservado");
        }
    }

    @Test
    void focusLeadsTheAgendaAndIsCheckedAgainstTheTrip() {
        var activities = mock(ActivityRepository.class);
        var expenses = mock(TripExpenseRepository.class);
        var trips = mock(TripRepository.class);
        var id = UUID.randomUUID();
        var owner = UUID.randomUUID();
        var day = LocalDate.of(2030, 6, 3);
        var now = Instant.parse("2030-06-01T12:00:00Z");
        var snapshot =
                new AtlasSnapshot(
                        trips,
                        activities,
                        expenses,
                        mock(UserProfileRepository.class),
                        mock(TripTravelerRepository.class),
                        Clock.fixed(now, ZoneOffset.UTC));
        when(trips.findByIdAndOwner(id, owner))
                .thenReturn(
                        Optional.of(
                                new Trip(
                                        id,
                                        owner,
                                        "Recife",
                                        null,
                                        new TripCountry("BR", "Brasil"),
                                        List.of(),
                                        day,
                                        day.plusDays(2),
                                        new TripProfile(null, null, null, null, List.of(), null),
                                        now,
                                        now, null)));
        var first = activity(id, "Praia", day, now);
        var museum = activity(id, "Museu", day.plusDays(2), now);
        when(activities.findAllByTripId(id)).thenReturn(List.of(first, museum));

        String result =
                snapshot.build(owner, id, "Sugira algo", new AtlasSnapshot.Focus(null, museum.id()));
        assertThat(result).contains("foco=atividade Museu 2030-06-05 12:00");
        assertThat(result.indexOf("Museu")).isLessThan(result.indexOf("Praia"));
        assertThat(snapshot.build(owner, id, "Sugira algo", new AtlasSnapshot.Focus(day, null)))
                .contains("foco=dia 2030-06-03");

        assertThatNoException()
                .isThrownBy(() -> snapshot.check(owner, id, new AtlasSnapshot.Focus(day, null)));
        assertThatIllegalArgumentException()
                .isThrownBy(
                        () -> snapshot.check(owner, null, new AtlasSnapshot.Focus(day, null)));
        assertThatIllegalArgumentException()
                .isThrownBy(() -> snapshot.check(owner, id, new AtlasSnapshot.Focus(null, null)));
        assertThatIllegalArgumentException()
                .isThrownBy(
                        () ->
                                snapshot.check(
                                        owner, id, new AtlasSnapshot.Focus(day.plusDays(3), null)));
        assertThatExceptionOfType(
                        com.poente.api.assistant.domain.ConversationFailure.class)
                .isThrownBy(
                        () ->
                                snapshot.check(
                                        owner,
                                        id,
                                        new AtlasSnapshot.Focus(null, UUID.randomUUID())));
        assertThatExceptionOfType(
                        com.poente.api.assistant.domain.ConversationFailure.class)
                .isThrownBy(
                        () ->
                                snapshot.check(
                                        UUID.randomUUID(),
                                        id,
                                        new AtlasSnapshot.Focus(day, null)));
    }

    @Test
    void includesGeneralExpensesInBudgetAndSnapshot() {
        var activities = mock(ActivityRepository.class);
        var expenses = mock(TripExpenseRepository.class);
        var trips = mock(TripRepository.class);
        var id = UUID.randomUUID();
        var owner = UUID.randomUUID();
        var day = LocalDate.of(2030, 6, 3);
        var now = Instant.parse("2030-06-01T12:00:00Z");
        var snapshot =
                new AtlasSnapshot(
                        trips,
                        activities,
                        expenses,
                        mock(UserProfileRepository.class),
                        mock(TripTravelerRepository.class),
                        Clock.fixed(now, ZoneOffset.UTC));
        when(trips.findByIdAndOwner(id, owner))
                .thenReturn(
                        Optional.of(
                                new Trip(
                                        id,
                                        owner,
                                        "Petrópolis",
                                        null,
                                        new TripCountry("BR", "Brasil"),
                                        List.of("Petrópolis"),
                                        day,
                                        day.plusDays(4),
                                        new TripProfile(2, null, null, null, List.of(), null),
                                        now,
                                        now,
                                        "BRL")));
        when(activities.findAllByTripId(id))
                .thenReturn(
                        List.of(
                                new Activity(
                                        UUID.randomUUID(),
                                        id,
                                        ActivityType.LEISURE,
                                        null,
                                        "Museu",
                                        null,
                                        day,
                                        day,
                                        null,
                                        null,
                                        null,
                                        ActivityStatus.CHOSEN,
                                        now,
                                        now,
                                        new java.math.BigDecimal("100.00"))));
        when(expenses.findAllByTripId(id))
                .thenReturn(
                        List.of(
                                new TripExpense(
                                        UUID.randomUUID(),
                                        id,
                                        "Combustível e pedágios",
                                        ActivityType.TRANSPORTATION,
                                        new java.math.BigDecimal("200.00"),
                                        null,
                                        now,
                                        now)));

        String result = snapshot.build(owner, id, "Quanto já registramos?");
        assertThat(result)
                .contains(
                        "total estimado dos itens com valor informado=300.00 BRL",
                        "média estimada por pessoa=150.00 BRL",
                        "custos gerais:",
                        "- Combustível e pedágios [transportation] 200.00");
    }

    private static Activity activity(UUID trip, String title, LocalDate date, Instant now) {
        return new Activity(
                UUID.randomUUID(),
                trip,
                ActivityType.LEISURE,
                null,
                title,
                null,
                date,
                date,
                LocalTime.NOON,
                LocalTime.of(13, 0),
                null,
                null,
                now,
                now, null);
    }
}
