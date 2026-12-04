package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.*;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.auth.domain.*;
import com.poente.api.places.domain.*;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.*;
import com.poente.api.trips.domain.*;
import java.math.BigDecimal;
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
                                {"type":"options","text":"Escolha um local.","mode":"multi","ids":["cafe-anterior"]}
                                """),
                        step("{\"type\":\"read\",\"action\":\"previousPlaces\",\"args\":{}}"),
                        step(
                                """
                                {"type":"options","text":"Escolha um local.","mode":"multi","ids":["cafe-anterior"]}
                                """));
        replyWith().thenReturn("O Café Anterior combina com o seu pedido.");
        var reply = reply(c, turn(c, "Quero voltar naquele café"), ignored -> {});
        var blocks = reply.blocks();
        assertThat(blocks).hasSize(1);
        assertThat(blocks.getFirst().path("type").asString()).isEqualTo("options");
        assertThat(blocks.getFirst().at("/options/0/placeId").asString()).isEqualTo("cafe-anterior");
        // The cards come with the model's note on why each one fits, not just the block title.
        assertThat(reply.text()).isEqualTo("O Café Anterior combina com o seu pedido.");
        // Google's place names reach the model as a message, never as instruction text.
        verify(provider)
                .streamReply(
                        eq(AiProvider.Operation.REPLY),
                        endsWith(AtlasPrompts.REPLY_OPTIONS),
                        argThat(
                                messages ->
                                        messages.getLast()
                                                .content()
                                                .equals("Cards exibidos: Café Anterior.")),
                        anyInt(),
                        any());

        // A failed reply keeps the cards and falls back to the block's title.
        replyWith().thenThrow(new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE));
        var fallback = reply(c, turn(c, "E outro café?"), ignored -> {});
        assertThat(fallback.text()).isEqualTo("Escolha um local.");
        assertThat(fallback.blocks().getFirst().at("/options/0/placeId").asString())
                .isEqualTo("cafe-anterior");
    }

    @Test
    void createActivityAttachesASearchedOrChosenPlaceFromCurrentGoogleDetails() {
        UUID current = trip(owner, "Salvador", "BR", "Salvador");
        doReturn(
                        new Place(
                                "hotel-barra",
                                "Hotel da Barra",
                                "Av. Sete de Setembro, Salvador",
                                -13.0,
                                -38.5,
                                "hotel",
                                List.of("hotel", "lodging"),
                                4.3,
                                3134,
                                List.of(),
                                "PRICE_LEVEL_MODERATE",
                                new PlacePriceRange(new PlaceMoney("BRL", new BigDecimal("300")), null),
                                "https://hotel.example",
                                null,
                                "https://maps.google.com/?cid=1",
                                List.of(new PlacePhoto("places/hotel-barra/photos/a", 800, 600, List.of()))))
                .when(placeDetails)
                .execute(any(), argThat(q -> q != null && q.placeId().equals("hotel-barra")));

        var preview =
                actions.preview(
                        principal(),
                        current,
                        command(
                                "createActivity",
                                """
                                {"title":"Hotel da Barra","type":"ACCOMMODATION","startDate":"2027-03-10","endDate":"2027-03-12","placeId":"hotel-barra"}
                                """));

        assertThat(preview.after().at("/place/placeId").asString()).isEqualTo("hotel-barra");
        assertThat(preview.after().path("endDate").asString()).isEqualTo("2027-03-12");
        assertThat(preview.after().at("/place/rating").asDouble()).isEqualTo(4.3);
        assertThat(preview.after().at("/place/priceRange/startPrice/currencyCode").asString())
                .isEqualTo("BRL");
        assertThat(preview.after().at("/place/googleMapsUri").asString())
                .isEqualTo("https://maps.google.com/?cid=1");
        // Current details carry no "as of" date, and photo names are never stored.
        assertThat(preview.after().at("/place/openingHoursAsOf").isMissingNode()
                        || preview.after().at("/place/openingHoursAsOf").isNull())
                .isTrue();
        assertThat(preview.after().toString()).doesNotContain("photos");
    }

    @Test
    void createActivityResolvesOwnPreviousPlacesBeforeGoogle() {
        UUID current = trip(owner, "Recife", "BR", "Recife");
        placed(owner, trip(owner, "Recife 2025", "BR", "Recife"), "cafe-anterior", "Café Anterior");
        placed(owner, trip(owner, "Paris", "FR", "Paris"), "paris-bistro", "Bistrô");
        var stranger = user();
        placed(stranger, trip(stranger, "Recife alheio", "BR", "Recife"), "cafe-alheio", "Café Alheio");

        var card = offer(store.create(owner.id(), current).id(), """
                [{"action":"createActivity","args":{"title":"Café","type":"FOOD","startDate":"2027-03-10","startTime":"09:00","placeId":"cafe-anterior"}}]
                """);
        var item = card.items().getFirst();
        var preview = item.preview();
        assertThat(preview.after().at("/place/placeId").asString()).isEqualTo("cafe-anterior");
        assertThat(preview.after().at("/place/openingHoursAsOf").isMissingNode()).isFalse();
        assertThat(preview.after().path("endDate").asString()).isEqualTo("2027-03-10");
        assertThat(itinerary.execute(principal(), current).days().getFirst().timedItems()).isEmpty();
        assertThat(proposals.decide(principal(), card.id(), decision(card, "confirm", item), false).stale())
                .isFalse();
        assertThat(itinerary.execute(principal(), current).days().getFirst().timedItems())
                .extracting(scheduled -> scheduled.activity().endDate())
                .containsExactly(DAY);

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
        // Another traveler's or another country's snapshot is never reused; only Google could
        // resolve those IDs, and here it does not.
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
                                null, null))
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
                new ActivityDetails(ActivityType.FOOD, null, name, place, DAY, DAY, null, null, null, null, null));
    }
}
