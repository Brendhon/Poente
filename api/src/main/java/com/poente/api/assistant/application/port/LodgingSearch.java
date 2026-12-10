package com.poente.api.assistant.application.port;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;

public interface LodgingSearch {
    enum Status { FOUND, EMPTY, TIMEOUT, RATE_LIMITED, UNAVAILABLE, INVALID_RESPONSE }

    /**
     * A live search around a point, or for one property when {@code name} is set; the point then only
     * measures distances and may be absent.
     */
    record Request(
            Double latitude, Double longitude, String name, LocalDate arrival, LocalDate departure,
            int adults, List<Integer> childAges, int rooms, String currency, boolean portuguese,
            Map<String, Boolean> filters, Integer maxPrice, boolean pricePerStay) {
        public boolean brazilianMarket() {
            return portuguese || "BRL".equals(currency);
        }
    }

    record Offer(
            String id, String name, String location, Double latitude, Double longitude, Double distanceKm,
            String imageUrl, Integer stars, BigDecimal reviewRating, Integer reviewCount, List<String> amenities,
            String advertiser, String currency, String perNight, String perStay, BigDecimal total,
            List<String> conditions, String url) {}

    record Result(Status status, List<Offer> offers) {}

    record TrendsRequest(
            double latitude, double longitude, YearMonth start, YearMonth end, String currency, boolean portuguese) {
        public boolean brazilianMarket() {
            return portuguese || "BRL".equals(currency);
        }
    }

    /** Forecast nightly rates of one month for hotels of one star rating, as the provider formats them. */
    record Trend(String month, int stars, String average, String minimum, String maximum) {}

    record Trends(Status status, String destination, List<Trend> months) {}

    Result search(Request request);

    Trends priceTrends(TrendsRequest request);

    /** Great-circle distance in kilometers. */
    static double kilometers(double fromLatitude, double fromLongitude, double toLatitude, double toLongitude) {
        double from = Math.toRadians(fromLatitude);
        double to = Math.toRadians(toLatitude);
        double halfLatitude = Math.sin((to - from) / 2);
        double halfLongitude = Math.sin(Math.toRadians(toLongitude - fromLongitude) / 2);
        double arc = halfLatitude * halfLatitude + Math.cos(from) * Math.cos(to) * halfLongitude * halfLongitude;
        return 12_742 * Math.asin(Math.sqrt(Math.clamp(arc, 0, 1)));
    }
}
