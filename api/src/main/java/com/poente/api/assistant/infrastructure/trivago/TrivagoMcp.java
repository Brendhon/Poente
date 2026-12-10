package com.poente.api.assistant.infrastructure.trivago;

import com.poente.api.assistant.application.port.LodgingSearch;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.StreamSupport;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@Component
class TrivagoMcp implements LodgingSearch {
    private static final URI ENDPOINT = URI.create("https://mcp.trivago.com/mcp");
    private static final String PROTOCOL = "2025-11-25";
    private static final Set<String> OFFER_HOSTS = Set.of(
            "www.trivago.com", "www.trivago.com.br", "www.trivago.co.uk", "www.trivago.pt",
            "trivago.com", "trivago.com.br", "trivago.co.uk", "trivago.pt");
    private static final Pattern IMAGE_HOST = Pattern.compile("img[a-z0-9]*\\.trivago\\.com");
    private static final int MAX_OFFERS = 12;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).build();
    private final ObjectMapper json;

    TrivagoMcp(ObjectMapper json) {
        this.json = json;
    }

    @Override
    public Result search(Request request) {
        try {
            var result = tool(request.name() == null ? "trivago-accommodation-radius-search" : "trivago-accommodation-search",
                    arguments(request));
            if (result.path("isError").asBoolean(false)) return failed(Status.INVALID_RESPONSE);
            var structured = result.path("structuredContent");
            if ("No accommodations found".equalsIgnoreCase(structured.path("error").asString(""))
                    || "No accommodations found".equalsIgnoreCase(result.path("content").path(0).path("text").asString(""))) {
                return failed(Status.EMPTY);
            }
            return offers(structured.path("accommodations"), request);
        } catch (Failure failure) {
            return failed(failure.status);
        }
    }

    @Override
    public Trends priceTrends(TrendsRequest request) {
        try {
            var args = new LinkedHashMap<String, Object>();
            args.put("query", "lat:" + request.latitude() + ",long:" + request.longitude());
            args.put("start_month", request.start().toString());
            args.put("end_month", request.end().toString());
            args.put("country", request.brazilianMarket() ? "BR" : "US");
            args.put("currency", request.currency());
            args.put("language", request.portuguese() ? "PT_BR" : "EN_US");
            var result = tool("trivago-destination-price-trends", args);
            if (result.path("isError").asBoolean(false)) return new Trends(Status.INVALID_RESPONSE, null, List.of());
            return trends(result.path("structuredContent").path("destinations"));
        } catch (Failure failure) {
            return new Trends(failure.status, null, List.of());
        }
    }

    /** Opens a session and calls one tool, returning its JSON-RPC result. */
    private JsonNode tool(String name, Map<String, Object> arguments) throws Failure {
        try {
            var initialized = call("initialize", Map.of(
                    "protocolVersion", PROTOCOL, "capabilities", Map.of(),
                    "clientInfo", Map.of("name", "Poente", "version", "1.0")), 1, null);
            var protocol = payload(initialized).path("protocolVersion").asString("");
            if (!PROTOCOL.equals(protocol)) throw new Failure(Status.INVALID_RESPONSE);
            String session = initialized.headers().firstValue("Mcp-Session-Id").orElse(null);
            call("notifications/initialized", Map.of(), null, session);
            return payload(call("tools/call", Map.of("name", name, "arguments", arguments), 2, session));
        } catch (HttpTimeoutException timeout) {
            throw new Failure(Status.TIMEOUT);
        } catch (HttpStatus failure) {
            throw new Failure(failure.code == 429 ? Status.RATE_LIMITED : Status.UNAVAILABLE);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new Failure(Status.UNAVAILABLE);
        } catch (IOException unavailable) {
            throw new Failure(Status.UNAVAILABLE);
        } catch (JacksonException | IllegalArgumentException invalid) {
            throw new Failure(Status.INVALID_RESPONSE);
        }
    }

    private static Map<String, Object> arguments(Request request) {
        var args = new LinkedHashMap<String, Object>();
        if (request.name() == null) {
            args.put("latitude", request.latitude());
            args.put("longitude", request.longitude());
        } else {
            args.put("query", request.name());
        }
        args.put("arrival", request.arrival().toString());
        args.put("departure", request.departure().toString());
        args.put("adults", request.adults());
        args.put("rooms", request.rooms());
        args.put("children", request.childAges().size());
        if (!request.childAges().isEmpty()) {
            args.put("children_ages", String.join("-", request.childAges().stream().map(String::valueOf).toList()));
        }
        args.put("country", request.brazilianMarket() ? "BR" : "US");
        args.put("currency", request.currency());
        args.put("language", request.portuguese() ? "PT_BR" : "EN_US");
        if (!request.filters().isEmpty()) args.put("filters", request.filters());
        if (request.maxPrice() != null) {
            args.put("price_range", Map.of("maxPrice", request.maxPrice(),
                    "budgetType", request.pricePerStay() ? "PRICE_PER_STAY" : "PRICE_PER_NIGHT"));
        }
        return args;
    }

    private HttpResponse<String> call(String method, Map<String, ?> params, Integer id, String session)
            throws IOException, InterruptedException {
        var body = new LinkedHashMap<String, Object>();
        body.put("jsonrpc", "2.0");
        body.put("method", method);
        body.put("params", params);
        if (id != null) body.put("id", id);
        var request = HttpRequest.newBuilder(ENDPOINT)
                .timeout(Duration.ofSeconds(15))
                .header("Accept", "application/json, text/event-stream")
                .header("Content-Type", "application/json")
                .header("MCP-Protocol-Version", PROTOCOL);
        if (session != null) request.header("Mcp-Session-Id", session);
        var response = http.send(request.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build(),
                HttpResponse.BodyHandlers.ofString());
        if (response.statusCode() / 100 != 2) throw new HttpStatus(response.statusCode());
        return response;
    }

    private JsonNode payload(HttpResponse<String> response) {
        var body = response.body();
        if (response.headers().firstValue("Content-Type").orElse("").startsWith("text/event-stream")) {
            return body.lines().filter(line -> line.startsWith("data:"))
                    .map(line -> json.readTree(line.substring(5).strip()).path("result"))
                    .filter(JsonNode::isObject).findFirst().orElseThrow(IllegalArgumentException::new);
        }
        return json.readTree(body).required("result");
    }

    static Result offers(JsonNode accommodations, Request request) {
        if (!accommodations.isArray()) return failed(Status.INVALID_RESPONSE);
        if (accommodations.isEmpty()) return failed(Status.EMPTY);
        var offers = new ArrayList<Offer>();
        var seen = new HashSet<String>();
        for (var hotel : accommodations) {
            if (!request.arrival().toString().equals(hotel.path("arrival").asString(""))
                    || !request.departure().toString().equals(hotel.path("departure").asString(""))) continue;
            String id = text(hotel, "accommodation_id", 80);
            String name = text(hotel, "accommodation_name", 200);
            if (id == null || name == null || seen.contains(id)) continue;
            for (var deal : hotel.path("deals")) {
                String url = text(deal, "deal_url", 1600);
                String currency = text(deal, "currency", 3);
                String advertiser = text(deal, "advertiser", 100);
                String perNight = text(deal, "price_per_night", 50);
                String perStay = text(deal, "price_per_stay", 50);
                if (!offerUrl(url) || currency == null || !currency.matches("[A-Z]{3}") || advertiser == null
                        || (perNight == null && perStay == null)) continue;
                var conditions = StreamSupport.stream(deal.path("price_attributes").spliterator(), false)
                        .map(condition -> text(condition, "name", 80)).filter(Objects::nonNull)
                        .distinct().limit(3).toList();
                boolean located = coordinate(hotel, "latitude", 90) && coordinate(hotel, "longitude", 180);
                Double latitude = located ? hotel.path("latitude").asDouble() : null;
                Double longitude = located ? hotel.path("longitude").asDouble() : null;
                Double distance = located && request.latitude() != null && request.longitude() != null
                        ? LodgingSearch.kilometers(request.latitude(), request.longitude(), latitude, longitude) : null;
                offers.add(new Offer(id, name, text(hotel, "country_city", 140), latitude, longitude, distance,
                        imageUrl(text(hotel, "main_image", 600)), stars(hotel), reviewRating(text(hotel, "review_rating", 5)),
                        reviewCount(text(hotel, "review_count", 12)), amenities(text(hotel, "top_amenities", 300)),
                        advertiser, currency, perNight, perStay, amount(perStay, currency, request.brazilianMarket()),
                        conditions, url));
                seen.add(id);
                break;
            }
            if (offers.size() == MAX_OFFERS) break;
        }
        return offers.isEmpty() ? failed(Status.INVALID_RESPONSE) : new Result(Status.FOUND, offers);
    }

    static Trends trends(JsonNode destinations) {
        var destination = destinations.path(0);
        var months = new ArrayList<Trend>();
        for (var month : destination.path("monthly_prices")) {
            String name = text(month, "month", 7);
            if (name == null || !name.matches("[0-9]{4}-[0-9]{2}")) continue;
            for (var row : month.path("star_rating_prices")) {
                int stars = row.path("star_rating").asInt(0);
                String average = text(row, "average_price", 30);
                if (stars < 1 || stars > 5 || average == null) continue;
                months.add(new Trend(name, stars, average, text(row, "minimum_price", 30), text(row, "maximum_price", 30)));
            }
        }
        if (months.isEmpty()) return new Trends(destinations.isArray() ? Status.EMPTY : Status.INVALID_RESPONSE, null, List.of());
        return new Trends(Status.FOUND, text(destination, "name", 120), List.copyOf(months));
    }

    private static boolean coordinate(JsonNode hotel, String field, double limit) {
        var value = hotel.path(field);
        return value.isNumber() && Double.isFinite(value.asDouble()) && Math.abs(value.asDouble()) <= limit;
    }

    static String imageUrl(String url) {
        if (url == null) return null;
        try {
            var uri = URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && IMAGE_HOST.matcher(uri.getHost().toLowerCase(Locale.ROOT)).matches()
                    && uri.getUserInfo() == null && uri.getPort() == -1 ? url : null;
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    private static Integer stars(JsonNode hotel) {
        int stars = hotel.path("hotel_rating").asInt(0);
        return stars >= 1 && stars <= 5 ? stars : null;
    }

    static BigDecimal reviewRating(String value) {
        if (value == null || !value.matches("[0-9]{1,2}(?:[.,][0-9])?")) return null;
        var rating = new BigDecimal(value.replace(',', '.'));
        return rating.signum() > 0 && rating.compareTo(BigDecimal.TEN) <= 0 ? rating : null;
    }

    /** Counts are whole numbers, so either market's thousands separator can be dropped. */
    static Integer reviewCount(String value) {
        if (value == null || !value.matches("[0-9]{1,3}(?:[.,]?[0-9]{3})*")) return null;
        String digits = value.replaceAll("[.,]", "");
        return digits.length() > 9 ? null : Integer.valueOf(digits);
    }

    static List<String> amenities(String value) {
        if (value == null) return List.of();
        return Arrays.stream(value.split(",")).map(String::strip)
                .filter(name -> !name.isEmpty() && name.length() <= 40).distinct().limit(3).toList();
    }

    static BigDecimal amount(String value, String currency, boolean brazilianMarket) {
        if (value == null) return null;
        String marker = "(?:" + Pattern.quote(currency) + "|(?:R|US|CA|AU|NZ|HK|SG|MX|NT)?\\p{Sc})";
        var exact = Pattern.compile("^(?:" + marker + "\\h*)?([0-9][0-9.,]*)(?:\\h*" + marker + ")?$")
                .matcher(value.strip());
        if (!exact.matches()) return null;
        String number = exact.group(1);
        // trivago formats prices by the requested country, not the language: country BR uses "1.234,56".
        if (brazilianMarket) number = number.replace(".", "_").replace(",", ".").replace("_", ",");
        if (!number.matches("(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\\.[0-9]{1,3})?")) return null;
        return new BigDecimal(number.replace(",", ""));
    }

    private static String text(JsonNode node, String field, int limit) {
        var value = node.path(field).asString("").strip();
        return value.isEmpty() || value.length() > limit ? null : value;
    }

    private static boolean offerUrl(String url) {
        if (url == null) return false;
        try {
            var uri = URI.create(url);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && OFFER_HOSTS.contains(uri.getHost().toLowerCase(Locale.ROOT))
                    && uri.getUserInfo() == null && uri.getPort() == -1;
        } catch (IllegalArgumentException invalid) {
            return false;
        }
    }

    private static Result failed(Status status) {
        return new Result(status, List.of());
    }

    private static final class Failure extends Exception {
        final Status status;

        Failure(Status status) {
            super(null, null, false, false);
            this.status = status;
        }
    }

    private static final class HttpStatus extends IOException {
        final int code;

        HttpStatus(int code) {
            this.code = code;
        }
    }
}
