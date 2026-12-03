package com.poente.api.assistant.application;

import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.auth.application.*;
import com.poente.api.places.application.GetPlaceDetailsUseCase;
import com.poente.api.places.application.SearchPlacesUseCase;
import com.poente.api.places.domain.*;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.*;
import com.poente.api.trips.application.SavedTravelersUseCase.Reference;
import com.poente.api.trips.application.SavedTravelersUseCase.Reviewed;
import com.poente.api.trips.application.SavedTravelersUseCase.Selection;
import com.poente.api.trips.domain.*;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import tools.jackson.databind.*;
import tools.jackson.databind.node.ObjectNode;

@Service
public class AtlasActions {
    private final GetUserProfileUseCase profile;
    private final GetTripUseCase trip;
    private final GetActivityUseCase activity;
    private final GetTripItineraryUseCase itinerary;
    private final SearchPlacesUseCase places;
    private final ListPreviousPlacesUseCase previousPlaces;
    private final GetPlaceDetailsUseCase placeDetails;
    private final CreateTripUseCase createTrip;
    private final UpdateTripUseCase updateTrip;
    private final DeleteTripUseCase deleteTrip;
    private final CreateActivityUseCase createActivity;
    private final UpdateActivityUseCase updateActivity;
    private final DeleteActivityUseCase deleteActivity;
    private final UpdateUserProfileUseCase updateProfile;
    private final MoveActivitiesUseCase move;
    private final TripTravelersUseCase travelers;
    private final SavedTravelersUseCase savedTravelers;
    private final TripExpensesUseCase tripExpenses;
    private final AiProvider ai;
    private final ObjectMapper json;

    public AtlasActions(
            GetUserProfileUseCase profile,
            GetTripUseCase trip,
            GetActivityUseCase activity,
            GetTripItineraryUseCase itinerary,
            SearchPlacesUseCase places,
            ListPreviousPlacesUseCase previousPlaces,
            GetPlaceDetailsUseCase placeDetails,
            CreateTripUseCase createTrip,
            UpdateTripUseCase updateTrip,
            DeleteTripUseCase deleteTrip,
            CreateActivityUseCase createActivity,
            UpdateActivityUseCase updateActivity,
            DeleteActivityUseCase deleteActivity,
            UpdateUserProfileUseCase updateProfile,
            MoveActivitiesUseCase move,
            TripTravelersUseCase travelers,
            SavedTravelersUseCase savedTravelers,
            TripExpensesUseCase tripExpenses,
            AiProvider ai,
            ObjectMapper json) {
        this.profile = profile;
        this.trip = trip;
        this.activity = activity;
        this.itinerary = itinerary;
        this.places = places;
        this.previousPlaces = previousPlaces;
        this.placeDetails = placeDetails;
        this.createTrip = createTrip;
        this.updateTrip = updateTrip;
        this.deleteTrip = deleteTrip;
        this.createActivity = createActivity;
        this.updateActivity = updateActivity;
        this.deleteActivity = deleteActivity;
        this.updateProfile = updateProfile;
        this.move = move;
        this.travelers = travelers;
        this.savedTravelers = savedTravelers;
        this.tripExpenses = tripExpenses;
        this.ai = ai;
        this.json = json;
    }

    private enum Scope {
        ANY,
        TRIP,
        DASHBOARD
    }

    public enum Capability {
        profile("dados do viajante", Scope.ANY),
        trip("viagem e perfil", Scope.TRIP),
        travelers("args {}; lista nominal com travelerId, nome, faixa etária e notas", Scope.TRIP),
        savedTravelers("args {page?}; viajantes salvos da conta, incluindo Eu", Scope.ANY),
        travelerSources("args {query, page?}; viagens encerradas com viajantes, por nome", Scope.TRIP),
        itinerary(
                "args {} ou {date: AAAA-MM-DD}; devolve até 7 dias com IDs das atividades",
                Scope.TRIP),
        placesText("textQuery", Scope.ANY),
        webSearch(
                "query: pergunta objetiva em pt-BR sobre o destino (clima, época, eventos, dicas,"
                        + " funcionamento)",
                Scope.ANY),
        placesNearby("activityId de local salvo, includedType", Scope.TRIP),
        previousPlaces(
                "args {}; locais de outras viagens do viajante com o mesmo destino ou país",
                Scope.TRIP),
        createTrip(
                "name,country:{code,name},startDate,endDate,destinations,"
                        + TripFields.DETAILS
                        + ",travelers (lista opcional: {travelerId} de savedTravelers/self ou"
                        + " {name,ageGroup?,notes?,preferredPace?,mobilityAccessibility?,travelInterests?,saveForFuture?})"
                        + ",itineraryAgreed (true se a conversa já combinou atividades por dia)",
                Scope.DASHBOARD),
        updateTrip(
                "campos alterados: name,country,destinations,startDate,endDate,"
                        + TripFields.DETAILS,
                Scope.TRIP),
        deleteTrip("exclusão dedicada", Scope.TRIP),
        addTraveler(
                "name, ageGroup (child,teen,adult,older_adult), notes, preferredPace"
                        + " (relaxed,balanced,intense), mobilityAccessibility"
                        + " (limited_walking,wheelchair,stroller,other), travelInterests (lista),"
                        + " saveForFuture (opcional, true para salvar na conta), alreadyCounted (true"
                        + " só para identificar vaga sem nome); faixa, notas e preferências opcionais",
                Scope.TRIP),
        reuseTraveler("travelerId lido em savedTravelers; inclui a pessoa na viagem", Scope.TRIP),
        importTravelers("sourceTripId lido em travelerSources; propõe o grupo para revisão pessoa a pessoa", Scope.TRIP),
        removeSavedTraveler("travelerId de savedTravelers; remove da lista salva e preserva as viagens", Scope.ANY),
        updateTraveler(
                "travelerId da lista e campos alterados: name, ageGroup, notes, preferredPace,"
                        + " mobilityAccessibility, travelInterests",
                Scope.TRIP),
        removeTraveler("travelerId da lista", Scope.TRIP),
        updateProfile(
                "travelInterests,preferredPace (RELAXED,BALANCED,INTENSE),mobilityAccessibility"
                    + " (NONE,LIMITED_WALKING,WHEELCHAIR,STROLLER,OTHER),mobilityAccessibilityNote",
                Scope.ANY),
        createActivity(
                "title,type"
                    + " (LEISURE,FOOD,OTHER,ACCOMMODATION,TRANSPORTATION),startDate,endDate,startTime,endTime,notes,"
                    + "status (idea,quoted,chosen,booked),cost:{amount (string decimal com ponto),currency (moeda da viagem)},"
                    + "placeId (de previousPlaces, de uma busca de locais ou do local escolhido nas opções)",
                Scope.TRIP),
        updateActivity(
                "activityId e campos alterados da atividade, incluindo status (idea,quoted,chosen,booked)"
                        + " ou cost:{amount (string decimal com ponto),currency (moeda da viagem)}",
                Scope.TRIP),
        deleteActivity("activityId", Scope.TRIP),
        expenses(
                "args {}; custos gerais da viagem fora do roteiro com expenseId, título, categoria, valor e notas",
                Scope.TRIP),
        createExpense(
                "title,category (ACCOMMODATION,TRANSPORTATION,FOOD,LEISURE,OTHER),"
                        + "cost:{amount (string decimal com ponto),currency (moeda da viagem)},notes",
                Scope.TRIP),
        updateExpense(
                "expenseId e campos alterados do custo geral: title, category, cost:{amount,currency}, notes",
                Scope.TRIP),
        deleteExpense("expenseId", Scope.TRIP),
        moveActivities(
                "sourceDate e destinationDate (AAAA-MM-DD), activityIds (lista de UUIDs do"
                        + " roteiro)",
                Scope.TRIP);
        final String description;
        final Scope scope;

        Capability(String description, Scope scope) {
            this.description = description;
            this.scope = scope;
        }

        public boolean readOnly() {
            return acceptsEmptyRead()
                    || this == travelerSources
                    || this == placesText
                    || this == placesNearby
                    || this == webSearch;
        }

        boolean acceptsEmptyRead() {
            return this == profile
                    || this == savedTravelers
                    || this == trip
                    || this == travelers
                    || this == itinerary
                    || this == previousPlaces
                    || this == expenses;
        }

        boolean available(UUID trip) {
            return scope == Scope.ANY
                    || (scope == Scope.TRIP && trip != null)
                    || (scope == Scope.DASHBOARD && trip == null);
        }
    }

    /**
     * Trip fields spelled for the planner. A holder class because Capability constants cannot read
     * AtlasActions statics: EDITS initializes Capability from AtlasActions.
     */
    private static final class TripFields {
        static final String DETAILS =
                "description (10 a 1000 caracteres),profile:{travelerCount (vagas sem nome, 1-99 ou null),groupComposition ("
                        + names(GroupComposition.values())
                        + "),budgetTier ("
                        + names(BudgetTier.values())
                        + "),pace ("
                        + names(TripPace.values())
                        + "),tripInterests (lista),groupConstraints (texto livre: alergias,"
                        + " restrições)}";

        private static String names(Enum<?>[] values) {
            return Arrays.stream(values).map(Enum::name).collect(Collectors.joining(","));
        }
    }

    private static final Set<Capability> EDITS =
            EnumSet.of(
                    Capability.updateTrip,
                    Capability.updateProfile,
                    Capability.updateActivity,
                    Capability.updateTraveler,
                    Capability.updateExpense);

    /** The createTrip argument saying the conversation already agreed activities by day. */
    public static final String ITINERARY_AGREED = "itineraryAgreed";

    public record Command(Capability action, ObjectNode args) {
        /** A createTrip whose conversation agreed an itinerary the trip does not hold yet. */
        public boolean agreesItinerary() {
            return action == Capability.createTrip && args.path(ITINERARY_AGREED).asBoolean(false);
        }
    }

    /** A proposed activity repeats the title of one already scheduled on the same day. */
    public static final class DuplicateActivityException extends IllegalArgumentException {
        public DuplicateActivityException(String title) {
            super(title);
        }
    }

    public record Preview(Command command, JsonNode before, JsonNode after) {}

    /**
     * A place from another trip as the planner reads it; {@code openingHoursAsOf} dates hours
     * looked up back then.
     */
    public record PreviousPlace(
            String placeId,
            String displayName,
            String formattedAddress,
            String tripName,
            List<String> weekdayDescriptions,
            LocalDate openingHoursAsOf) {}

    public Object read(AuthPrincipal p, UUID t, Command c) {
        check(t, c);
        var a = c.args();
        return switch (c.action()) {
            case profile -> {
                var profileData = editable(profile.execute(p), UpdateUserProfileCommand.class);
                profileData.remove("birthDate");
                yield profileData;
            }
            case trip -> {
                var roster = travelers.getRoster(p, t);
                var data = editable(roster.trip(), TripDetails.class);
                int count = roster.travelers().size();
                data.put("travelerCount", roster.trip().profile().effectiveTravelerCount(count));
                data.put("namedTravelerCount", count);
                yield data;
            }
            case travelers -> travelers.getRoster(p, t).travelers().stream().map(v -> {
                var data = editable(v.details(), TripTraveler.Details.class);
                return data.put("travelerId", v.id().toString());
            }).toList();
            case savedTravelers -> {
                var page = savedTravelers.list(p, a.path("page").asInt(0), 20);
                yield Map.of("self", savedTravelers.self(p), "items", page.items(), "total", page.total(),
                        "page", page.page(), "size", page.size());
            }
            case travelerSources -> {
                String query = a.path("query").asString("").strip();
                if (query.isEmpty() || query.length() > 100) throw new IllegalArgumentException("Expected a trip name");
                yield savedTravelers.sources(p, query, a.path("page").asInt(0), 20);
            }
            case itinerary -> {
                var plan = itinerary.execute(p, t);
                var start =
                        a.has("date")
                                ? LocalDate.parse(a.required("date").asString())
                                : plan.startDate();
                yield plan.days().stream()
                        .filter(d -> !d.date().isBefore(start))
                        .limit(7)
                        .map(
                                d -> {
                                    // Ordered keys keep the model's context identical across JVMs.
                                    var day = new LinkedHashMap<String, Object>();
                                    day.put("date", d.date());
                                    day.put(
                                            "activityFields",
                                            List.of("id", "title", "startTime", "endTime", "status", "costAmount"));
                                    day.put(
                                            "activities",
                                            java.util.stream.Stream.of(
                                                            d.banners().stream(),
                                                            d.untimedItems().stream(),
                                                            d.timedItems().stream()
                                                                    .map(ScheduledActivity::activity))
                                                    .flatMap(st -> st)
                                                    .map(
                                                            v ->
                                                                    Arrays.asList(
                                                                            v.id(),
                                                                            v.title(),
                                                                            v.startTime(),
                                                                            v.endTime(),
                                                                            v.status().wireValue(),
                                                                            v.costAmount() == null ? null : v.costAmount().toPlainString()))
                                                    .toList());
                                    return day;
                                })
                        .toList();
            }
            case placesText -> {
                try {
                    yield places.searchText(
                            p,
                            new PlaceTextSearchQuery(
                                    a.required("textQuery").asString(), null, null));
                } catch (PlacesUnavailableException | PlacesTimeoutException unavailable) {
                    yield Map.of("unavailable", "A busca de locais no Google Places está indisponível agora.");
                }
            }
            case webSearch -> {
                String query = a.required("query").asString().strip();
                if (query.isEmpty() || query.length() > 300) throw new IllegalArgumentException();
                try {
                    yield ai.search(query);
                } catch (com.poente.api.assistant.domain.ConversationFailure unavailable) {
                    yield Map.of("summary", "A busca na web está indisponível agora.");
                }
            }
            case placesNearby -> {
                var anchor = activity.execute(p, t, id(a)).place();
                if (anchor == null || anchor.latitude() == null)
                    throw new IllegalArgumentException();
                try {
                    yield places.searchNearby(
                            p,
                            new PlaceNearbySearchQuery(
                                    new GeoCircle(anchor.latitude(), anchor.longitude(), 2000),
                                    List.of(a.required("includedType").asString()),
                                    PlaceNearbySearchQuery.RankPreference.DISTANCE));
                } catch (PlacesUnavailableException | PlacesTimeoutException unavailable) {
                    yield Map.of("unavailable", "A busca de locais no Google Places está indisponível agora.");
                }
            }
            case previousPlaces ->
                    previousPlaces.execute(p, t).stream()
                            .filter(found -> found.match() != PreviousPlaces.Match.OTHER)
                            .map(
                                    found ->
                                            new PreviousPlace(
                                                    found.place().placeId(),
                                                    found.place().displayName(),
                                                    found.place().formattedAddress(),
                                                    found.tripName(),
                                                    found.place().weekdayDescriptions(),
                                                    found.place().openingHoursAsOf()))
                            .toList();
            case expenses ->
                    tripExpenses.list(p, t).stream()
                            .map(
                                    e -> {
                                        var item = new LinkedHashMap<String, Object>();
                                        item.put("expenseId", e.id());
                                        item.put("title", e.title());
                                        item.put("category", e.category().wireValue());
                                        item.put("costAmount", e.costAmount().stripTrailingZeros().toPlainString());
                                        if (e.notes() != null) item.put("notes", e.notes());
                                        return item;
                                    })
                            .toList();
            default -> throw new IllegalArgumentException();
        };
    }

    /**
     * The snapshot for a new activity's place: an earlier trip's own snapshot when the
     * previousPlaces read can return it, otherwise current Google details for a searched or chosen
     * place. An ID Google does not resolve goes back to the planner as a correction.
     */
    private ActivityPlace activityPlace(AuthPrincipal p, UUID t, String placeId) {
        var previous =
                previousPlaces.execute(p, t).stream()
                        .filter(found -> found.match() != PreviousPlaces.Match.OTHER)
                        .map(PreviousPlaces.PreviousPlace::place)
                        .filter(place -> place.placeId().equals(placeId))
                        .findFirst();
        if (previous.isPresent()) return previous.get();
        try {
            return snapshot(placeDetails.execute(p, new PlaceDetailsQuery(placeId, null)));
        } catch (PlaceNotFoundException | PlacesUnavailableException | PlacesTimeoutException e) {
            throw new IllegalArgumentException(e);
        }
    }

    private static ActivityPlace snapshot(Place place) {
        var range = place.priceRange();
        return new ActivityPlace(
                place.placeId(),
                place.displayName(),
                place.formattedAddress(),
                place.latitude(),
                place.longitude(),
                place.primaryType(),
                place.types(),
                place.rating(),
                place.userRatingCount(),
                place.weekdayDescriptions(),
                place.priceLevel(),
                range == null
                        ? null
                        : new ActivityPlace.PriceRange(money(range.startPrice()), money(range.endPrice())),
                place.websiteUri(),
                place.internationalPhoneNumber(),
                place.googleMapsUri(),
                null);
    }

    private static ActivityPlace.Money money(PlaceMoney money) {
        return money == null ? null : new ActivityPlace.Money(money.currencyCode(), money.amount());
    }

    private boolean hasTitleOn(AuthPrincipal p, UUID t, LocalDate date, String title) {
        String wanted = title.strip().toLowerCase(Locale.ROOT);
        return itinerary.execute(p, t).days().stream()
                .filter(d -> d.date().equals(date))
                .flatMap(
                        d ->
                                java.util.stream.Stream.of(
                                                d.banners().stream(),
                                                d.untimedItems().stream(),
                                                d.timedItems().stream()
                                                        .map(ScheduledActivity::activity))
                                        .flatMap(s -> s))
                .anyMatch(v -> v.title().strip().toLowerCase(Locale.ROOT).equals(wanted));
    }

    private static boolean isExactCostObject(JsonNode cost) {
        return cost != null
                && cost.isObject()
                && cost.size() == 2
                && cost.path("amount").isString()
                && cost.path("currency").isString();
    }

    private ObjectNode expenseSnapshot(
            String title,
            ActivityType category,
            java.math.BigDecimal costAmount,
            String notes,
            Trip scope) {
        var cost = new TripBudget.Cost(
                costAmount.setScale(scope.currencyFractionDigits()).toPlainString(),
                scope.defaultCurrency());
        return json.valueToTree(new TripExpensesUseCase.Details(title, category, cost, notes));
    }

    private static void check(UUID t, Command c) {
        if (c == null || c.action() == null || c.args() == null || !c.action().available(t))
            throw new IllegalArgumentException();
    }

    private static UUID id(ObjectNode a) {
        return UUID.fromString(a.required("activityId").asString());
    }

    private static UUID expenseId(ObjectNode a) {
        return UUID.fromString(a.required("expenseId").asString());
    }

    private ObjectNode editable(Object data, Class<?> type) {
        ObjectNode n = json.valueToTree(data);
        n.retain(
                Arrays.stream(type.getRecordComponents())
                        .map(java.lang.reflect.RecordComponent::getName)
                        .toList());
        return n;
    }

    private ObjectNode merge(ObjectNode before, ObjectNode patch, Class<?> type) {
        var allowed =
                Arrays.stream(type.getRecordComponents())
                        .map(java.lang.reflect.RecordComponent::getName)
                        .toList();
        var result = before.deepCopy();
        for (var e : patch.properties()) {
            if (!allowed.contains(e.getKey()) || e.getKey().equals("onboardingAction"))
                throw new IllegalArgumentException();
            if (e.getValue().isObject() && result.path(e.getKey()).isObject()) {
                var nested = (ObjectNode) result.get(e.getKey());
                nested.setAll((ObjectNode) e.getValue());
            } else result.set(e.getKey(), e.getValue());
        }
        return result;
    }

    @org.springframework.transaction.annotation.Transactional(
            readOnly = true,
            isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ,
            noRollbackFor = {
                ActivityNotFoundException.class,
                InvalidActivityException.class,
                TripExpenseNotFoundException.class,
                InvalidTripExpenseException.class,
                TravelerNotFoundException.class,
                SavedTravelerNotFoundException.class,
                TripNotFoundException.class,
                InvalidTripException.class,
                TripDatesConflictWithActivitiesException.class
            })
    public Preview preview(AuthPrincipal p, UUID t, Command c) {
        check(t, c);
        var patch = c.args().deepCopy();
        if (EDITS.contains(c.action())
                && patch.propertyNames().stream()
                        .allMatch(
                                k ->
                                        k.equals("activityId")
                                                || k.equals("expenseId")
                                                || k.equals("travelerId")
                                                || k.equals("allowDuplicate")))
            throw new IllegalArgumentException("Empty edit");
        ObjectNode before = json.createObjectNode();
        JsonNode after = json.createObjectNode();
        switch (c.action()) {
            case updateTrip, createTrip -> {
                // Kept in the command only: it decides whether confirming offers the itinerary.
                patch.remove(ITINERARY_AGREED);
                if (patch.has("defaultCurrency")) throw new IllegalArgumentException("Change currency in trip settings");
                var rawTravelers = patch.remove("travelers");
                if (c.action() == Capability.updateTrip && rawTravelers != null) {
                    throw new IllegalArgumentException("Use addTraveler, updateTraveler or removeTraveler");
                }
                var resolvedTravelers = rawTravelers != null && !rawTravelers.isNull()
                        ? resolveCreateTravelers(p, rawTravelers)
                        : List.<ObjectNode>of();
                var roster = t == null ? null : travelers.getRoster(p, t);
                if (roster != null) {
                    before = editable(roster.trip(), TripDetails.class);
                    before.remove("defaultCurrency");
                }
                var fields = merge(before, patch, TripDetails.class);
                var v = json.treeToValue(fields, TripDetails.class);
                var checked =
                        t != null
                                ? updateTrip.preview(p, t, v, patch.path("profile").has("travelerCount"))
                                : new Trip(
                                        p.userId(),
                                        p.userId(),
                                        v.name(),
                                        v.description(),
                                        v.country(),
                                        v.destinations(),
                                        v.startDate(),
                                        v.endDate(),
                                        v.profile(),
                                        Instant.EPOCH,
                                        Instant.EPOCH,
                                        v.defaultCurrency());
                checked.profile().validateTravelerCount(resolvedTravelers.size());
                var result = editable(checked, TripDetails.class);
                result.remove("defaultCurrency");
                if (!resolvedTravelers.isEmpty()) {
                    result.set("travelers", json.valueToTree(resolvedTravelers));
                    result.put("effectiveTravelerCount", checked.profile().effectiveTravelerCount(resolvedTravelers.size()));
                }
                if (roster != null && !roster.travelers().isEmpty() && patch.path("profile").has("travelerCount")) {
                    int named = roster.travelers().size();
                    before.put("effectiveTravelerCount", roster.trip().profile().effectiveTravelerCount(named));
                    result.put("effectiveTravelerCount", checked.profile().effectiveTravelerCount(named));
                }
                after = result;
            }
            case reuseTraveler -> {
                var person = savedTravelers.candidate(p, reuseReference(c));
                var group = travelers.getRoster(p, t);
                if (group.travelers().stream().anyMatch(existing -> existing.identity().equals(person.personKey()))) {
                    throw new InvalidTripException("This person is already on the trip");
                }
                var result = editable(person.details(), TripTraveler.Details.class);
                if (patch.has("sourceTrip")) result.set("sourceTrip", patch.get("sourceTrip"));
                int count = group.travelers().size();
                group.trip().profile().validateTravelerCount(count + 1);
                result.put("remainingTravelerCapacity", TripProfile.TRAVELER_COUNT_MAX
                        - Objects.requireNonNullElse(group.trip().profile().effectiveTravelerCount(count), 0));
                after = result;
            }
            case removeSavedTraveler -> {
                if (patch.size() != 1) throw new IllegalArgumentException("Only travelerId is allowed");
                var person = savedTravelers.get(p, UUID.fromString(patch.required("travelerId").asString()));
                before = editable(person.details(), TripTraveler.Details.class);
            }
            case addTraveler, updateTraveler, removeTraveler -> {
                var group = travelers.getRoster(p, t);
                var roster = group.travelers();
                boolean alreadyCounted = false;
                boolean saveForFuture = false;
                if (c.action() == Capability.addTraveler) {
                    var flag = patch.remove("alreadyCounted");
                    if (flag != null && !flag.isBoolean()) throw new IllegalArgumentException("Invalid alreadyCounted");
                    alreadyCounted = flag != null && flag.asBoolean();
                    var saveFlag = patch.remove("saveForFuture");
                    if (saveFlag != null && !saveFlag.isBoolean()) throw new IllegalArgumentException("Invalid saveForFuture");
                    saveForFuture = saveFlag != null && saveFlag.asBoolean();
                } else {
                    UUID travelerId = UUID.fromString(patch.required("travelerId").asString());
                    patch.remove("travelerId");
                    var target = roster.stream()
                            .filter(v -> v.id().equals(travelerId))
                            .findFirst()
                            .orElseThrow(TravelerNotFoundException::new);
                    before = editable(target.details(), TripTraveler.Details.class);
                }
                var result = json.createObjectNode();
                if (c.action() == Capability.removeTraveler && !patch.isEmpty()) {
                    throw new IllegalArgumentException("Only travelerId is allowed for removal");
                }
                if (c.action() != Capability.removeTraveler) {
                    var fields = merge(before, patch, TripTraveler.Details.class);
                    var details = json.treeToValue(fields, TripTraveler.Details.class);
                    result = editable(details, TripTraveler.Details.class);
                }
                if (c.action() != Capability.updateTraveler) {
                    var profile = group.trip().profile();
                    var nextProfile = alreadyCounted ? profile.identifyTraveler() : profile;
                    int nextCount = roster.size() + (c.action() == Capability.addTraveler ? 1 : -1);
                    nextProfile.validateTravelerCount(nextCount);
                    before.put("travelerCount", profile.effectiveTravelerCount(roster.size()));
                    result.put("travelerCount", nextProfile.effectiveTravelerCount(nextCount));
                    if (c.action() == Capability.addTraveler) {
                        if (saveForFuture) result.put("saveForFuture", true);
                        result.put("remainingTravelerCapacity", TripProfile.TRAVELER_COUNT_MAX
                                - Objects.requireNonNullElse(profile.effectiveTravelerCount(roster.size()), 0));
                    }
                }
                after = result;
            }
            case deleteTrip -> {
                before = editable(trip.execute(p, t), TripDetails.class);
                before.remove("defaultCurrency");
                before.set(
                        "activities",
                        json.valueToTree(
                                itinerary.execute(p, t).days().stream()
                                        .flatMap(
                                                d ->
                                                        java.util.stream.Stream.of(
                                                                        d.banners().stream(),
                                                                        d.untimedItems().stream(),
                                                                        d.timedItems().stream()
                                                                                .map(
                                                                                        ScheduledActivity
                                                                                                ::activity))
                                                                .flatMap(s -> s))
                                        .distinct()
                                        .map(v -> List.of(v.id(), v.title()))
                                        .toList()));
            }
            case updateProfile -> {
                if (patch.has("birthDate")) throw new IllegalArgumentException();
                before = editable(profile.execute(p), UpdateUserProfileCommand.class);
                var command =
                        json.treeToValue(
                                merge(before, patch, UpdateUserProfileCommand.class),
                                UpdateUserProfileCommand.class);
                com.poente.api.auth.domain.UserProfile.normalizeNote(
                        command.mobilityAccessibilityNote());
                com.poente.api.auth.domain.UserProfile.normalizeInterests(
                        command.travelInterests());
                after = json.valueToTree(command);
            }
            case updateActivity, deleteActivity, createActivity -> {
                boolean allowDuplicate = patch.path("allowDuplicate").asBoolean(false);
                patch.remove("allowDuplicate");
                var scope = trip.execute(p, t);
                Activity existing = null;
                if (c.action() != Capability.createActivity) {
                    existing = activity.execute(p, t, id(patch));
                    before = editable(existing, ActivityDetails.class);
                    patch.remove("activityId");
                }
                var cost = patch.remove("cost");
                if (cost != null
                        && ((c.action() != Capability.updateActivity && c.action() != Capability.createActivity)
                                || !isExactCostObject(cost))) {
                    throw new IllegalArgumentException("Provide an exact cost in the trip currency");
                }
                if (existing != null
                        && (cost != null || c.action() == Capability.deleteActivity)
                        && existing.costAmount() != null) {
                    before.set("cost", json.valueToTree(new TripBudget.Cost(
                            existing.costAmount().setScale(scope.currencyFractionDigits()).toPlainString(), scope.defaultCurrency())));
                }
                if (c.action() != Capability.deleteActivity) {
                    if (patch.has("place")) throw new IllegalArgumentException();
                    if (patch.has("placeId")) {
                        if (c.action() != Capability.createActivity)
                            throw new IllegalArgumentException();
                        patch.set(
                                "place",
                                json.valueToTree(
                                        activityPlace(p, t, patch.remove("placeId").asString())));
                    }
                    if (c.action() == Capability.updateActivity
                            && (patch.has("startDate")
                                            && !patch.get("startDate")
                                                    .equals(before.get("startDate"))
                                    || patch.has("endDate")
                                            && !patch.get("endDate").equals(before.get("endDate"))))
                        throw new IllegalArgumentException("Use moveActivities");
                    if (patch.has("status")) {
                        patch.put("status", ActivityStatus.fromWire(patch.path("status").asString("")).name());
                    }
                    var v =
                            json.treeToValue(
                                    merge(before, patch, ActivityDetails.class),
                                    ActivityDetails.class);
                    var costChange = cost == null ? null : json.treeToValue(cost, TripBudget.Cost.class);
                    var checked =
                            new Activity(
                                    p.userId(),
                                    t,
                                    v.type(),
                                    v.subType(),
                                    v.title(),
                                    v.place(),
                                    v.startDate(),
                                    v.endDate(),
                                    v.startTime(),
                                    v.endTime(),
                                    v.notes(),
                                    v.status(),
                                    Instant.EPOCH,
                                    Instant.EPOCH,
                                    costChange == null ? null : costChange.resolve(scope.defaultCurrency()));
                    checked.ensureWithinTripDates(scope.startDate(), scope.endDate());
                    if (c.action() == Capability.createActivity
                            && !allowDuplicate
                            && hasTitleOn(p, t, v.startDate(), v.title()))
                        throw new DuplicateActivityException(v.title());
                    var result = editable(checked, ActivityDetails.class);
                    if (costChange != null) {
                        result.set("cost", json.valueToTree(new TripBudget.Cost(
                                checked.costAmount().toPlainString(), scope.defaultCurrency())));
                    }
                    after = result;
                }
            }
            case createExpense, updateExpense, deleteExpense -> {
                var scope = trip.execute(p, t);
                TripExpense existing = null;
                if (c.action() != Capability.createExpense) {
                    existing = tripExpenses.get(p, t, expenseId(patch));
                    before = expenseSnapshot(
                            existing.title(),
                            existing.category(),
                            existing.costAmount(),
                            existing.notes(),
                            scope);
                    patch.remove("expenseId");
                } else if (patch.has("expenseId")) {
                    throw new IllegalArgumentException();
                }
                if (c.action() == Capability.deleteExpense) {
                    if (!patch.isEmpty()) throw new IllegalArgumentException("Only expenseId is allowed");
                } else {
                    var cost = patch.path("cost");
                    if (c.action() == Capability.createExpense
                            && (cost.isMissingNode() || !isExactCostObject(cost))) {
                        throw new IllegalArgumentException("Provide an exact cost in the trip currency");
                    }
                    if (patch.has("cost") && !isExactCostObject(cost)) {
                        throw new IllegalArgumentException("Provide an exact cost in the trip currency");
                    }
                    if (patch.has("category")) {
                        try {
                            patch.put("category", ActivityType.fromWire(patch.path("category").asString("")).name());
                        } catch (InvalidActivityException invalid) {
                            throw new InvalidTripExpenseException(invalid.getMessage());
                        }
                    }
                    var details =
                            json.treeToValue(
                                    merge(before, patch, TripExpensesUseCase.Details.class),
                                    TripExpensesUseCase.Details.class);
                    if (details.cost() == null || details.cost().amount() == null) {
                        throw new InvalidTripExpenseException("cost.amount is required");
                    }
                    var resolvedAmount = details.cost().resolve(scope.defaultCurrency());
                    var checked =
                            new TripExpense(
                                    existing == null ? UUID.randomUUID() : existing.id(),
                                    t,
                                    details.title(),
                                    details.category(),
                                    resolvedAmount,
                                    details.notes(),
                                    Instant.EPOCH,
                                    Instant.EPOCH);
                    after =
                            expenseSnapshot(
                                    checked.title(),
                                    checked.category(),
                                    checked.costAmount(),
                                    checked.notes(),
                                    scope);
                }
            }
            case moveActivities -> {
                return previewMoves(p, t, List.of(c)).getFirst();
            }
            default -> throw new IllegalArgumentException();
        }
        return new Preview(c, before, after);
    }

    private List<ObjectNode> resolveCreateTravelers(AuthPrincipal p, JsonNode raw) {
        if (!raw.isArray() || raw.size() > TripProfile.TRAVELER_COUNT_MAX) {
            throw new IllegalArgumentException("Invalid travelers");
        }
        var keys = new HashSet<UUID>();
        var nodes = new ArrayList<ObjectNode>();
        for (var item : raw) {
            if (!item.isObject()) throw new IllegalArgumentException("Invalid traveler");
            if (item.has("travelerId")) {
                if (item.size() != 1) {
                    throw new IllegalArgumentException("Send only travelerId for a saved traveler");
                }
                UUID travelerId = UUID.fromString(item.required("travelerId").asString());
                var person = savedTravelers.candidate(p, new Reference(null, travelerId));
                if (person.personKey() != null && !keys.add(person.personKey())) continue;
                var node = editable(person.details(), TripTraveler.Details.class);
                node.put("reused", true);
                node.put("travelerId", travelerId.toString());
                nodes.add(node);
            } else {
                var copy = (ObjectNode) item.deepCopy();
                var saveFlag = copy.remove("saveForFuture");
                if (saveFlag != null && !saveFlag.isBoolean()) {
                    throw new IllegalArgumentException("Invalid saveForFuture");
                }
                boolean saveForFuture = saveFlag != null && saveFlag.asBoolean();
                var fields = merge(json.createObjectNode(), copy, TripTraveler.Details.class);
                var details = json.treeToValue(fields, TripTraveler.Details.class);
                var node = editable(details, TripTraveler.Details.class);
                node.put("reused", false);
                if (saveForFuture) node.put("saveForFuture", true);
                nodes.add(node);
            }
        }
        return nodes;
    }

    /** Validates combined capacity and unnamed slots for a multi-item traveler addition batch. */
    public void validateTravelerBatch(AuthPrincipal p, UUID t, List<Preview> additions) {
        if (additions.isEmpty()) return;
        var group = travelers.getRoster(p, t);
        int named = group.travelers().size();
        var profile = group.trip().profile();
        int newSlots = 0;
        int identified = 0;
        for (var item : additions) {
            var cmd = item.command();
            if (cmd.action() == Capability.reuseTraveler) {
                newSlots++;
            } else if (cmd.action() == Capability.addTraveler) {
                if (cmd.args().path("alreadyCounted").asBoolean(false)) identified++;
                else newSlots++;
            }
        }
        if (identified > Objects.requireNonNullElse(profile.travelerCount(), 0)) {
            throw new InvalidTripException("There are not enough unnamed travelers to identify");
        }
        int total = Objects.requireNonNullElse(profile.effectiveTravelerCount(named), 0) + newSlots;
        if (total > TripProfile.TRAVELER_COUNT_MAX) {
            throw new InvalidTripException("Total travelers must not exceed " + TripProfile.TRAVELER_COUNT_MAX);
        }
    }

    private static Reference reuseReference(Command command) {
        var args = command.args();
        UUID source = args.hasNonNull("sourceTripId") ? UUID.fromString(args.required("sourceTripId").asString()) : null;
        return new Reference(source, UUID.fromString(args.required("travelerId").asString()));
    }

    public record ImportPreview(List<Preview> items, boolean full) {}

    @org.springframework.transaction.annotation.Transactional(readOnly = true,
            isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public ImportPreview previewImport(AuthPrincipal p, UUID tripId, Command command) {
        check(tripId, command);
        if (command.args().size() != 1) throw new IllegalArgumentException("Only sourceTripId is allowed");
        UUID sourceId = UUID.fromString(command.args().required("sourceTripId").asString());
        if (sourceId.equals(tripId)) throw new InvalidTripException("A trip cannot import its own travelers");
        var group = travelers.getRoster(p, tripId);
        var known = group.travelers().stream().map(TripTraveler::identity).collect(Collectors.toSet());
        int remaining = TripProfile.TRAVELER_COUNT_MAX - Objects.requireNonNullElse(
                group.trip().profile().effectiveTravelerCount(group.travelers().size()), 0);
        var sourceRoster = savedTravelers.source(p, sourceId);
        if (sourceRoster.isEmpty()) return new ImportPreview(List.of(), false);
        var sourceTrip = trip.execute(p, sourceId);
        var source = json.createObjectNode().put("name", sourceTrip.name())
                .put("startDate", sourceTrip.startDate().toString()).put("endDate", sourceTrip.endDate().toString());
        source.set("alreadyOnTrip", json.valueToTree(sourceRoster.stream()
                .filter(person -> known.contains(person.personKey())).map(person -> person.details().name()).toList()));
        if (remaining == 0) return new ImportPreview(List.of(), true);
        var results = sourceRoster.stream().filter(person -> !known.contains(person.personKey()))
                .map(person -> {
                    var args = json.createObjectNode().put("sourceTripId", sourceId.toString())
                            .put("travelerId", person.reference().travelerId().toString());
                    args.set("sourceTrip", source);
                    var fields = editable(person.details(), TripTraveler.Details.class);
                    fields.put("remainingTravelerCapacity", remaining);
                    fields.set("sourceTrip", source);
                    return new Preview(new Command(Capability.reuseTraveler, args), json.createObjectNode(), fields);
                }).toList();
        return new ImportPreview(results, false);
    }

    public void applyTravelerReuse(AuthPrincipal p, UUID tripId, List<Preview> reviewed) {
        travelers.addSelections(p, tripId, reviewed.stream().map(item ->
                new Selection(null, false, new Reviewed(reuseReference(item.command()), json.treeToValue(
                        editable(item.after(), TripTraveler.Details.class), TripTraveler.Details.class)))).toList(), false);
    }

    public UUID apply(AuthPrincipal p, UUID t, Preview v, boolean overlaps) {
        var c = v.command();
        switch (c.action()) {
            case createTrip -> {
                var details = json.treeToValue(editable(v.after(), TripDetails.class), TripDetails.class);
                var selections = new ArrayList<Selection>();
                var travelerNodes = v.after().path("travelers");
                if (travelerNodes.isArray()) {
                    for (var node : travelerNodes) {
                        var travelerDetails = json.treeToValue(
                                editable(node, TripTraveler.Details.class), TripTraveler.Details.class);
                        if (node.path("reused").asBoolean(false)) {
                            UUID travelerId = UUID.fromString(node.required("travelerId").asString());
                            selections.add(new Selection(
                                    null, false, new Reviewed(new Reference(null, travelerId), travelerDetails)));
                        } else {
                            selections.add(new Selection(
                                    travelerDetails, node.path("saveForFuture").asBoolean(false), null));
                        }
                    }
                }
                return createTrip.executeWithTravelers(p, details, selections).trip().id();
            }
            case updateTrip ->
                    updateTrip.execute(p, t, json.treeToValue(editable(v.after(), TripDetails.class), TripDetails.class),
                            c.args().path("profile").has("travelerCount"));
            case deleteTrip -> deleteTrip.execute(p, t);
            case addTraveler -> travelers.add(p, t,
                    new Selection(
                            json.treeToValue(editable(v.after(), TripTraveler.Details.class), TripTraveler.Details.class),
                            c.args().path("saveForFuture").asBoolean(false),
                            null),
                    c.args().path("alreadyCounted").asBoolean(false));
            case updateTraveler -> travelers.update(p, t,
                    UUID.fromString(c.args().required("travelerId").asString()),
                    json.treeToValue(editable(v.after(), TripTraveler.Details.class), TripTraveler.Details.class));
            case reuseTraveler -> applyTravelerReuse(p, t, List.of(v));
            case removeSavedTraveler -> savedTravelers.removeReviewed(p,
                    UUID.fromString(c.args().required("travelerId").asString()),
                    json.treeToValue(v.before(), TripTraveler.Details.class));
            case removeTraveler -> travelers.remove(p, t,
                    UUID.fromString(c.args().required("travelerId").asString()));
            case updateProfile ->
                    updateProfile.execute(
                            p, json.treeToValue(v.after(), UpdateUserProfileCommand.class));
            case createActivity ->
                    createActivity.execute(
                            p, t, json.treeToValue(v.after(), ActivityDetails.class));
            case updateActivity -> {
                var details = json.treeToValue(v.after(), ActivityDetails.class);
                if (c.args().has("status") && c.args().size() == 2) {
                    updateActivity.updateStatus(p, t, id(c.args()), details.status());
                } else {
                    updateActivity.execute(p, t, id(c.args()), details);
                }
            }
            case deleteActivity -> deleteActivity.execute(p, t, id(c.args()));
            case createExpense ->
                    tripExpenses.create(
                            p, t, json.treeToValue(v.after(), TripExpensesUseCase.Details.class));
            case updateExpense ->
                    tripExpenses.update(
                            p,
                            t,
                            expenseId(c.args()),
                            json.treeToValue(v.after(), TripExpensesUseCase.Details.class));
            case deleteExpense -> tripExpenses.delete(p, t, expenseId(c.args()));
            case moveActivities -> applyMoves(p, t, List.of(v), overlaps);
            default -> throw new IllegalArgumentException();
        }
        return null;
    }

    /**
     * Previews moves that are confirmed together, as a swap of two days needs, in order; each
     * keeps the shape of a single move's preview, and all share one token.
     */
    @org.springframework.transaction.annotation.Transactional(
            readOnly = true,
            isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ,
            noRollbackFor = {ActivityNotFoundException.class, InvalidActivityException.class})
    public List<Preview> previewMoves(AuthPrincipal p, UUID t, List<Command> moves) {
        var selections = new ArrayList<MoveActivitiesUseCase.Selection>();
        for (var c : moves) {
            check(t, c);
            if (c.action() != Capability.moveActivities) throw new IllegalArgumentException();
            var selection = json.treeToValue(c.args(), MoveActivitiesUseCase.Selection.class);
            if (selection.sourceDate() == null
                    || selection.destinationDate() == null
                    || selection.activityIds() == null
                    || selection.activityIds().isEmpty()
                    || selection.activityIds().stream().anyMatch(Objects::isNull))
                throw new IllegalArgumentException("Missing activity move arguments");
            selections.add(selection);
        }
        var previews = move.preview(p, t, selections);
        var result = new ArrayList<Preview>();
        for (int i = 0; i < moves.size(); i++) {
            var selection = selections.get(i);
            var preview = previews.get(i);
            ObjectNode before = json.createObjectNode();
            before.set(
                    "activities",
                    json.valueToTree(
                            selection.activityIds().stream()
                                    .map(id -> activity.execute(p, t, id))
                                    .toList()));
            ObjectNode impact = json.createObjectNode();
            impact.put("token", preview.token());
            impact.put("destinationDate", selection.destinationDate().toString());
            impact.set(
                    "schedule",
                    json.valueToTree(
                            preview.destinationDay().timedItems().stream()
                                    .filter(
                                            item ->
                                                    selection
                                                            .activityIds()
                                                            .contains(item.activity().id()))
                                    .map(
                                            item ->
                                                    Map.of(
                                                            "id",
                                                            item.activity().id(),
                                                            "conflicts",
                                                            item.conflictingActivityIds()))
                                    .toList()));
            result.add(new Preview(moves.get(i), before, impact));
        }
        return result;
    }

    /** Applies moves previewed together by {@link #previewMoves}, all or none. */
    public void applyMoves(AuthPrincipal p, UUID t, List<Preview> moves, boolean overlaps) {
        var tokens = moves.stream().map(v -> v.after().required("token").asString()).distinct().toList();
        if (tokens.size() != 1) throw new IllegalArgumentException("Moves were not previewed together");
        move.confirm(
                p,
                t,
                moves.stream()
                        .map(
                                v ->
                                        json.treeToValue(
                                                v.command().args(),
                                                MoveActivitiesUseCase.Selection.class))
                        .toList(),
                tokens.getFirst(),
                overlaps);
    }
}
