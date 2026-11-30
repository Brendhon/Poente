package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;

import com.poente.api.assistant.application.*;
import com.poente.api.auth.domain.*;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.*;
import com.poente.api.trips.domain.*;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import tools.jackson.databind.node.ObjectNode;

class AtlasPreviousPlacesTest extends AtlasTestSupport {
    @Autowired CreateTripUseCase createTrip;

    private static final LocalDate DAY = LocalDate.of(2027, 3, 10);

    @Test
    void readsOnlyMatchingPlacesOfTheOwnAccountAndOffersThemAsOptions() {
        UUID current = trip(owner, "Recife", "BR", "Recife");
        placed(owner, trip(owner, "Recife 2025", "BR", "recife"), "cafe-anterior", "Café Anterior");
        placed(owner, trip(owner, "Paris", "FR", "Paris"), "paris-bistro", "Bistrô");
        var stranger = user();
        placed(stranger, trip(stranger, "Recife alheio", "BR", "Recife"), "cafe-alheio", "Café Alheio");

        @SuppressWarnings("unchecked")
        var read =
                (List<AtlasActions.PreviousPlace>)
                        actions.read(principal(), current, command("previousPlaces", "{}"));
        assertThat(read).extracting(AtlasActions.PreviousPlace::placeId).containsExactly("cafe-anterior");
        assertThat(read.getFirst().openingHoursAsOf()).isNotNull();
        assertThatThrownBy(
                        () ->
                                actions.read(
                                        principalOf(stranger),
                                        current,
                                        command("previousPlaces", "{}")))
                .isInstanceOf(TripNotFoundException.class);

        var c = store.create(owner.id(), current).id();
        planAnyStage()
                .thenReturn(
                        step("{\"type\":\"read\",\"action\":\"previousPlaces\",\"args\":{}}"),
                        step(
                                """
                                {"type":"options","text":"Escolha um local.","ids":["cafe-anterior"]}
                                """));
        var blocks = chat.reply(principal(), c, turn(c, "Quero voltar naquele café"), ignored -> {}).blocks();
        assertThat(blocks).hasSize(1);
        assertThat(blocks.getFirst().path("type").asString()).isEqualTo("options");
        assertThat(blocks.getFirst().at("/options/0/placeId").asString()).isEqualTo("cafe-anterior");
    }

    @Test
    void createActivityResolvesOnlyOwnPreviousPlaceIds() {
        UUID current = trip(owner, "Recife", "BR", "Recife");
        placed(owner, trip(owner, "Recife 2025", "BR", "Recife"), "cafe-anterior", "Café Anterior");
        placed(owner, trip(owner, "Paris", "FR", "Paris"), "paris-bistro", "Bistrô");
        var stranger = user();
        placed(stranger, trip(stranger, "Recife alheio", "BR", "Recife"), "cafe-alheio", "Café Alheio");

        var preview =
                actions.preview(
                        principal(),
                        current,
                        command(
                                "createActivity",
                                """
                                {"title":"Café","type":"FOOD","startDate":"2027-03-10","endDate":"2027-03-10","placeId":"cafe-anterior"}
                                """));
        assertThat(preview.after().at("/place/placeId").asString()).isEqualTo("cafe-anterior");
        assertThat(preview.after().at("/place/openingHoursAsOf").isMissingNode()).isFalse();

        assertThatThrownBy(
                        () ->
                                actions.preview(
                                        principal(),
                                        current,
                                        command(
                                                "createActivity",
                                                """
                                                {"title":"Café","type":"FOOD","startDate":"2027-03-10","endDate":"2027-03-10","placeId":"cafe-alheio"}
                                                """)))
                .isInstanceOf(IllegalArgumentException.class);
        // A place from an unrelated country is never offered, so it cannot be attached either.
        assertThatThrownBy(
                        () ->
                                actions.preview(
                                        principal(),
                                        current,
                                        command(
                                                "createActivity",
                                                """
                                                {"title":"Café","type":"FOOD","startDate":"2027-03-10","endDate":"2027-03-10","placeId":"paris-bistro"}
                                                """)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(
                        () ->
                                actions.preview(
                                        principal(),
                                        current,
                                        command(
                                                "createActivity",
                                                """
                                                {"title":"Café","type":"FOOD","startDate":"2027-03-10","endDate":"2027-03-10","place":{"placeId":"x","displayName":"X"}}
                                                """)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private AtlasActions.Command command(String action, String args) {
        return new AtlasActions.Command(
                AtlasActions.Capability.valueOf(action), (ObjectNode) json.readTree(args));
    }

    private static AuthPrincipal principalOf(AuthUser user) {
        return new AuthPrincipal(user.id(), user.email(), user.name());
    }

    private UUID trip(AuthUser user, String name, String country, String destination) {
        return createTrip
                .execute(
                        principalOf(user),
                        new TripDetails(
                                name,
                                null,
                                new TripCountry(country, country),
                                List.of(destination),
                                DAY,
                                DAY.plusDays(2),
                                null))
                .id();
    }

    private void placed(AuthUser user, UUID trip, String placeId, String name) {
        var place =
                json.readValue(
                        "{\"placeId\":\""
                                + placeId
                                + "\",\"displayName\":\""
                                + name
                                + "\",\"weekdayDescriptions\":[\"segunda-feira: 08:00 – 18:00\"]}",
                        ActivityPlace.class);
        createActivity.execute(
                principalOf(user),
                trip,
                new ActivityDetails(ActivityType.FOOD, null, name, place, DAY, DAY, null, null, null));
    }
}
