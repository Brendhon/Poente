package com.poente.api.assistant.infrastructure.trivago;

import static org.assertj.core.api.Assertions.assertThat;

import com.poente.api.assistant.application.port.LodgingSearch;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class TrivagoMcpTest {
    @Test
    void onlyKeepsThePricedOfferWithItsOwnConditionsAndSafeLink() {
        var rows = JsonMapper.builder().build().readTree("""
                [{
                  "accommodation_id":"a1", "accommodation_name":"Hotel", "latitude":-23.96, "longitude":-46.33, "arrival":"2027-05-12", "departure":"2027-05-16",
                  "main_image":"https://imgcy.trivago.com/c_fill,w_400/partner-images/a1.jpeg", "hotel_rating":4,
                  "review_rating":"8.9", "review_count":"9.841", "top_amenities":"Wi-Fi, Spa, Estacionamento, Ar-condicionado",
                  "deals":[
                    {"advertiser":"Other","currency":"BRL","price_per_stay":"R$1.200","deal_url":"https://www.trivago.com.br.evil.example/"},
                    {"advertiser":"Valid","currency":"BRL","price_per_night":"R$626","price_per_stay":"R$2.504",
                     "deal_url":"https://www.trivago.com.br/pt-BR/lm/hotel",
                     "price_attributes":[{"id":"freeCancellation","name":"Cancelamento gratuito"}]}
                  ]
                }]
                """);
        var request = new LodgingSearch.Request(-23.96, -46.33, null, LocalDate.parse("2027-05-12"),
                LocalDate.parse("2027-05-16"), 2, List.of(), 1, "BRL", false, Map.of(), null, true);
        var result = TrivagoMcp.offers(rows, request);

        assertThat(result.status()).isEqualTo(LodgingSearch.Status.FOUND);
        var offer = result.offers().getFirst();
        assertThat(offer.total()).isEqualByComparingTo("2504");
        assertThat(offer.distanceKm()).isZero();
        assertThat(offer.advertiser()).isEqualTo("Valid");
        assertThat(offer.conditions()).containsExactly("Cancelamento gratuito");
        assertThat(offer.imageUrl()).startsWith("https://imgcy.trivago.com/");
        assertThat(offer.stars()).isEqualTo(4);
        assertThat(offer.reviewRating()).isEqualByComparingTo("8.9");
        assertThat(offer.reviewCount()).isEqualTo(9841);
        assertThat(offer.amenities()).containsExactly("Wi-Fi", "Spa", "Estacionamento");
        assertThat(offer.latitude()).isEqualTo(-23.96);
    }

    @Test
    void dropsUntrustedImagesAndMalformedRatings() {
        assertThat(TrivagoMcp.imageUrl("https://imgcy.trivago.com.evil.example/a.jpg")).isNull();
        assertThat(TrivagoMcp.imageUrl("http://imgcy.trivago.com/a.jpg")).isNull();
        assertThat(TrivagoMcp.imageUrl("https://imgec.trivago.com/a.jpg")).isNotNull();
        assertThat(TrivagoMcp.reviewRating("8,9")).isEqualByComparingTo("8.9");
        assertThat(TrivagoMcp.reviewRating("11")).isNull();
        assertThat(TrivagoMcp.reviewRating("ótimo")).isNull();
        assertThat(TrivagoMcp.reviewCount("9,841")).isEqualTo(9841);
        assertThat(TrivagoMcp.reviewCount("98")).isEqualTo(98);
        assertThat(TrivagoMcp.reviewCount("9.84")).isNull();
        assertThat(TrivagoMcp.amenities(null)).isEmpty();
    }

    @Test
    void readsMonthlyTrendsAndIgnoresTheProviderPresentationText() {
        var destinations = JsonMapper.builder().build().readTree("""
                [{"name":"Santos","monthly_prices":[
                  {"month":"2027-01","star_rating_prices":[{"star_rating":3,"average_price":"R$679","minimum_price":"R$391","maximum_price":"R$975"}]},
                  {"month":"jan","star_rating_prices":[{"star_rating":3,"average_price":"R$1"}]},
                  {"month":"2027-02","star_rating_prices":[{"star_rating":9,"average_price":"R$1"}]}
                ]}]
                """);
        var trends = TrivagoMcp.trends(destinations);

        assertThat(trends.status()).isEqualTo(LodgingSearch.Status.FOUND);
        assertThat(trends.destination()).isEqualTo("Santos");
        assertThat(trends.months()).containsExactly(new LodgingSearch.Trend("2027-01", 3, "R$679", "R$391", "R$975"));
        assertThat(TrivagoMcp.trends(JsonMapper.builder().build().readTree("[]")).status())
                .isEqualTo(LodgingSearch.Status.EMPTY);
    }

    @Test
    void parsesMarketFormattingWithoutGuessingMalformedOrPartialTotals() {
        assertThat(TrivagoMcp.amount("R$ 2.504,30", "BRL", true)).isEqualByComparingTo("2504.30");
        assertThat(TrivagoMcp.amount("R$2,504.30", "BRL", false)).isEqualByComparingTo("2504.30");
        assertThat(TrivagoMcp.amount("R$2.500–R$3.000", "BRL", true)).isNull();
        assertThat(TrivagoMcp.amount("A partir de R$2.500", "BRL", true)).isNull();
        assertThat(TrivagoMcp.amount("R$2.500 estimados", "BRL", true)).isNull();
        assertThat(TrivagoMcp.amount(null, "BRL", true)).isNull();
    }
}
