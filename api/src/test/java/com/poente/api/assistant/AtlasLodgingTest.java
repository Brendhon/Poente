package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.poente.api.assistant.application.AtlasActions;
import com.poente.api.assistant.application.AtlasChat;
import com.poente.api.assistant.application.AtlasProgress;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.LodgingSearch;
import com.poente.api.assistant.application.port.ProposalRepository.Card;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.assistant.domain.Turn;
import com.poente.api.places.domain.Place;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.trips.application.CreateTripUseCase;
import com.poente.api.trips.application.TripCalendar;
import com.poente.api.trips.application.TripDetails;
import com.poente.api.trips.application.UpdateTripUseCase;
import com.poente.api.trips.domain.TripCountry;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.JsonNode;

class AtlasLodgingTest extends AtlasTestSupport {
    private static LodgingSearch.Offer offer() {
        return new LodgingSearch.Offer("hotel-1", "Hotel do Recife", "Centro", null, null, 0.7, null, null, null, null,
                List.of(), "Operador", "BRL", "R$500", "R$1.000", new BigDecimal("1000"), List.of(),
                "https://www.trivago.com.br/hotel");
    }

    @MockitoBean LodgingSearch lodging;
    @Autowired CreateTripUseCase createTrip;
    @Autowired TripCalendar calendar;
    @Autowired UpdateTripUseCase updateTrip;

    @Test
    void storesTheOwnedQuoteAndAddsOnlyItsConfirmedTotalOnce() {
        var arrival = calendar.resolve(null).plusMonths(2);
        var departure = arrival.plusDays(2);
        var trip = createTrip.execute(principal(), new TripDetails("Recife", null, new TripCountry("BR", "Brasil"),
                List.of("Recife"), arrival, departure, null, "BRL")).id();
        var conversation = store.create(owner.id(), trip).id();
        when(places.searchText(any(), any())).thenReturn(List.of(new PlaceSearchResult("recife", "Recife", null)));
        doReturn(new Place("recife", "Recife", null,
                -8.05, -34.88, null, null, null, null, null, null, null, null, null, null, null))
                .when(placeDetails).execute(any(), any());
        when(lodging.search(any())).thenReturn(new LodgingSearch.Result(LodgingSearch.Status.FOUND, List.of(
                offer())));
        planAnyStage().thenReturn(step("""
                {"type":"read","action":"lodgingSearch","args":{
                  "area":"Recife","arrival":"%s","departure":"%s",
                  "adults":2,"childAges":[7],"rooms":1}}
                """.formatted(arrival, departure)));
        var search = turn(conversation, "Cote hospedagem para 2 adultos e uma criança de 7 anos");
        assertThat(reply(conversation, search, ignored -> {}).blocks().getFirst().path("type").asString())
                .isEqualTo("lodging");
        verify(lodging).search(argThat(request -> request.childAges().equals(List.of(7))));
        assertThat(itinerary.execute(principal(), trip).budget().total()).isEqualTo("0.00");

        var choice = new AtlasChat.Choice(search.id(), List.of("hotel-1"));
        assertThatThrownBy(() -> chat.travelerMessage(user().id(), conversation, null, choice))
                .isInstanceOf(ConversationFailure.class);
        var pick = chat.travelerMessage(owner.id(), conversation, null, choice);
        var pickedTurn = turn(conversation, pick.text());
        var proposed = chat.reply(principal(), conversation, pickedTurn, null, ignored -> {}, AtlasProgress.NONE, pick, null);
        var card = json.treeToValue(proposed.blocks().getFirst(), Card.class);
        var item = card.items().getFirst();
        assertThat(item.preview().after().at("/cost/amount").asString()).isEqualTo("1000.00");
        assertThat(itinerary.execute(principal(), trip).budget().total()).isEqualTo("0.00");

        var decision = decision(card, "confirm", item);
        assertThat(decisions.decide(principal(), card.id(), decision, false).stale()).isFalse();
        decisions.decide(principal(), card.id(), decision, false);
        var finalItinerary = itinerary.execute(principal(), trip);
        assertThat(finalItinerary.budget().total()).isEqualTo("1000.00");
        assertThat(finalItinerary.days().getFirst().banners()).singleElement()
                .satisfies(stay -> assertThat(stay.status().wireValue()).isEqualTo("quoted"));
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void acceptsNullOptionalArgumentsAndAnswersWhenARefreshNoLongerHasAnArea(boolean legacyEnglishQuote) {
        var arrival = calendar.resolve(null).plusMonths(2);
        var departure = arrival.plusDays(2);
        var trip = createTrip.execute(principal(), new TripDetails("Recife", null, new TripCountry("BR", "Brasil"),
                List.of("Recife"), arrival, departure, null, "BRL")).id();
        var conversation = store.create(owner.id(), trip).id();
        when(places.searchText(any(), any())).thenReturn(List.of(new PlaceSearchResult("recife", "Recife", null)));
        doReturn(new Place("recife", "Recife", null,
                -8.05, -34.88, null, null, null, null, null, null, null, null, null, null, null))
                .when(placeDetails).execute(any(), any());
        when(lodging.search(any())).thenReturn(new LodgingSearch.Result(LodgingSearch.Status.FOUND, List.of(
                offer())));
        planAnyStage().thenReturn(step("""
                {"type":"read","action":"lodgingSearch","args":{
                  "area":null,"activityId":null,"maxPrice":null,"filters":null,"perNight":null,
                  "arrival":"%s","departure":"%s","adults":2,"childAges":[],"rooms":1}}
                """.formatted(arrival, departure)));
        if (legacyEnglishQuote) {
            users.updatePreferredLocale(owner.id(), SupportedLocale.PT_BR);
            when(provider.classify(anyList())).thenReturn(
                    new AiProvider.Classification(AiProvider.Intent.GENERAL, false, "en"));
        }
        var search = turn(conversation, legacyEnglishQuote ? "Find lodging for two adults" : "Cote hospedagem para 2 adultos");
        assertThat(reply(conversation, search, ignored -> {}).blocks().getFirst().path("type").asString())
                .isEqualTo("lodging");
        if (legacyEnglishQuote)
            db.sql("update assistant_messages set reply_locale=null where id=?").param(search.id()).update();
        verify(lodging).search(argThat(request -> request.maxPrice() == null && request.filters().isEmpty()));

        updateTrip.execute(principal(), trip, new TripDetails("Recife", null, new TripCountry("BR", "Brasil"),
                List.of("Recife", "Olinda"), arrival, departure, null, "BRL"));
        var refresh = new AtlasChat.Choice(search.id(), List.of(AtlasChat.REFRESH_LODGING_ID));
        var pick = chat.travelerMessage(owner.id(), conversation, null, refresh);
        var refreshed = chat.reply(principal(), conversation, turn(conversation, pick.text()), null, ignored -> {}, AtlasProgress.NONE, pick, null);
        assertThat(refreshed.text()).startsWith(legacyEnglishQuote
                ? "I couldn't use this quote" : "Não consegui usar esta cotação");
        verify(lodging, times(1)).search(any());
    }

    @Test
    void savesAQuoteWithTheGooglePlaceOnlyWhenItIsNextToTheHotel() {
        var arrival = calendar.resolve(null).plusMonths(2);
        var departure = arrival.plusDays(2);
        var trip = createTrip.execute(principal(), new TripDetails("Recife", null, new TripCountry("BR", "Brasil"),
                List.of("Recife"), arrival, departure, null, "BRL")).id();
        var conversation = store.create(owner.id(), trip).id();
        when(places.searchText(any(), any())).thenReturn(List.of(new PlaceSearchResult("hotel-place", "Hotel Mar", null)));
        doReturn(new Place("hotel-place", "Hotel Mar", "Av. Boa Viagem, Recife",
                -8.05, -34.88, null, null, null, null, null, null, null, null, null, null, null))
                .when(placeDetails).execute(any(), any());
        when(lodging.search(any())).thenReturn(new LodgingSearch.Result(LodgingSearch.Status.FOUND, List.of(
                located("near", "Hotel Mar", -8.0505), located("far", "Hotel Longe", -8.2))));
        planAnyStage().thenReturn(step("""
                {"type":"read","action":"lodgingSearch","args":{
                  "arrival":"%s","departure":"%s","adults":2,"childAges":[],"rooms":1}}
                """.formatted(arrival, departure)));
        var search = turn(conversation, "Onde ficar em Recife?");
        var block = reply(conversation, search, ignored -> {}).blocks().getFirst();
        assertThat(block.at("/options/0/imageUrl").asString()).startsWith("https://imgcy.trivago.com/");
        assertThat(block.at("/options/0/stars").asInt()).isEqualTo(4);

        assertThat(proposedPlace(conversation, search, "near").asString()).isEqualTo("hotel-place");
        assertThat(proposedPlace(conversation, search, "far").isMissingNode()).isTrue();
    }

    @Test
    void fallsBackToGooglePlacesWhenTrivagoCannotPrice() {
        var arrival = calendar.resolve(null).plusMonths(2);
        var departure = arrival.plusDays(2);
        var trip = createTrip.execute(principal(), new TripDetails("Recife", null, new TripCountry("BR", "Brasil"),
                List.of("Recife"), arrival, departure, null, "BRL")).id();
        var conversation = store.create(owner.id(), trip).id();
        when(places.searchText(any(), any())).thenReturn(List.of(new PlaceSearchResult("hotel-place", "Hotel Mar", null)));
        doReturn(new Place("hotel-place", "Hotel Mar", null,
                -8.05, -34.88, null, null, null, null, null, null, null, null, null, null, null))
                .when(placeDetails).execute(any(), any());
        when(lodging.search(any())).thenReturn(new LodgingSearch.Result(LodgingSearch.Status.UNAVAILABLE, List.of()));
        planAnyStage().thenReturn(
                step("""
                        {"type":"read","action":"lodgingSearch","args":{
                          "arrival":"%s","departure":"%s","adults":2,"childAges":[],"rooms":1}}
                        """.formatted(arrival, departure)),
                step("{\"type\":\"read\",\"action\":\"placesText\",\"args\":{\"textQuery\":\"hotel Recife\"}}"),
                step("{\"type\":\"options\",\"text\":\"Escolha um hotel.\",\"mode\":\"single\",\"ids\":[\"hotel-place\"]}"),
                textStep());
        optionsReplyWith().thenReturn(new AiProvider.OptionsReply(
                "Não consegui consultar preços agora; estes hotéis são bem avaliados.", List.of("Perto da praia")));

        var blocks = reply(conversation, turn(conversation, "Qual hotel em Recife?"), ignored -> {}).blocks();

        assertThat(blocks).singleElement().satisfies(block -> {
            assertThat(block.path("type").asString()).isEqualTo("options");
            assertThat(block.at("/options/0/placeId").asString()).isEqualTo("hotel-place");
        });
    }

    @Test
    void readsPriceTrendsForTheTripDestinationInItsCurrency() {
        var arrival = calendar.resolve(null).plusMonths(2);
        var trip = createTrip.execute(principal(), new TripDetails("Recife", null, new TripCountry("BR", "Brasil"),
                List.of("Recife"), arrival, arrival.plusDays(2), null, "BRL")).id();
        when(places.searchText(any(), any())).thenReturn(List.of(new PlaceSearchResult("recife", "Recife", null)));
        doReturn(new Place("recife", "Recife", null,
                -8.05, -34.88, null, null, null, null, null, null, null, null, null, null, null))
                .when(placeDetails).execute(any(), any());
        var month = new LodgingSearch.Trend("2027-01", 3, "R$679", "R$391", "R$975");
        when(lodging.priceTrends(any())).thenReturn(new LodgingSearch.Trends(LodgingSearch.Status.FOUND, "Recife", List.of(month)));

        var read = (java.util.Map<?, ?>) actions.read(principal(), trip, new AtlasActions.Command(
                AtlasActions.Capability.lodgingPriceTrends, json.createObjectNode()));

        assertThat(read.get("meses")).isEqualTo(List.of(month));
        assertThat(read.get("moeda")).isEqualTo("BRL");
        verify(lodging).priceTrends(argThat(request -> request.currency().equals("BRL") && request.latitude() == -8.05
                && !request.end().isBefore(request.start())));
    }

    private static LodgingSearch.Offer located(String id, String name, double latitude) {
        return new LodgingSearch.Offer(id, name, "Recife", latitude, -34.88, 0.1,
                "https://imgcy.trivago.com/c_fill,w_400/" + id + ".jpeg", 4, new BigDecimal("8.9"), 120,
                List.of("Wi-Fi"), "Operador", "BRL", "R$500", "R$1.000", new BigDecimal("1000"), List.of(),
                "https://www.trivago.com.br/" + id);
    }

    private JsonNode proposedPlace(UUID conversation, Turn search, String offer) {
        var pick = chat.travelerMessage(owner.id(), conversation, null, new AtlasChat.Choice(search.id(), List.of(offer)));
        var proposed = chat.reply(principal(), conversation, turn(conversation, pick.text()), null, ignored -> {}, AtlasProgress.NONE, pick, null);
        var card = json.treeToValue(proposed.blocks().getFirst(), Card.class);
        return card.items().getFirst().preview().after().at("/place/placeId");
    }
}
