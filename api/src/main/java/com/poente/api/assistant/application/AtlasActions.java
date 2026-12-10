package com.poente.api.assistant.application;

import com.poente.api.assistant.application.AtlasRecords.TripFields;
import com.poente.api.auth.domain.UserProfileValidationException;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.*;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

@Service
public class AtlasActions {
    private final TripCapabilities trip;
    private final TravelerCapabilities traveler;
    private final ActivityCapabilities activity;
    private final ExpenseCapabilities expense;
    private final ProfileCapabilities profile;
    private final MoveCapabilities move;
    private final LookupCapabilities lookup;

    AtlasActions(
            TripCapabilities trip,
            TravelerCapabilities traveler,
            ActivityCapabilities activity,
            ExpenseCapabilities expense,
            ProfileCapabilities profile,
            MoveCapabilities move,
            LookupCapabilities lookup) {
        this.trip = trip;
        this.traveler = traveler;
        this.activity = activity;
        this.expense = expense;
        this.profile = profile;
        this.move = move;
        this.lookup = lookup;
    }

    private enum Scope {
        ANY,
        TRIP,
        DASHBOARD
    }

    enum Family {
        TRIP,
        TRAVELER,
        ACTIVITY,
        EXPENSE,
        PROFILE,
        MOVE,
        LOOKUP
    }

    public enum Capability {
        profile("dados do viajante", Scope.ANY, Family.PROFILE, true, true, false),
        trip("viagem e perfil", Scope.TRIP, Family.TRIP, true, true, false),
        travelers("args {}; lista nominal com travelerId, nome, faixa etária e notas", Scope.TRIP, Family.TRAVELER, true, true, false),
        savedTravelers("args {page?}; viajantes salvos da conta, incluindo Eu", Scope.ANY, Family.TRAVELER, true, true, false),
        travelerSources("args {query, page?}; viagens encerradas com viajantes, por nome", Scope.TRIP, Family.TRAVELER, true, false, false),
        itinerary(
                "args {} ou {date: AAAA-MM-DD}; devolve até 7 dias com IDs das atividades",
                Scope.TRIP, Family.MOVE, true, true, false),
        placesText("textQuery", Scope.ANY, Family.LOOKUP, true, false, false, AtlasProgress.Step.PLACES, "textQuery"),
        webSearch(
                "query: pergunta objetiva no idioma da resposta sobre o destino (clima, época, eventos, dicas,"
                        + " funcionamento)",
                Scope.ANY, Family.LOOKUP, true, false, false, AtlasProgress.Step.WEB, "query"),
        lodgingSearch(
                "args {area ou activityId do roteiro, name? (nome de um hotel específico), arrival, departure (AAAA-MM-DD), adults, rooms,"
                        + " childAges (lista de idades exatas, vazio se só adultos), locale (pt-BR ou en da resposta), maxPrice? (inteiro na moeda da viagem),"
                        + " perNight? (false = total), filters? {airConditioning,breakfastIncluded,freeCancellation,"
                        + " freeWiFi,gym,kitchen,parking,petFriendly,pool,spa}}",
                Scope.TRIP, Family.LOOKUP, true, false, false, AtlasProgress.Step.WEB, null),
        lodgingPriceTrends(
                "args {area?, startMonth?, endMonth? (AAAA-MM)}; previsão mensal de diárias médias por estrela,"
                        + " para escolher época ou estimar orçamento de hospedagem",
                Scope.TRIP, Family.LOOKUP, true, false, false, AtlasProgress.Step.WEB, null),
        placesNearby("activityId de local salvo, includedType", Scope.TRIP, Family.LOOKUP, true, false, false, AtlasProgress.Step.PLACES, null),
        previousPlaces(
                "args {}; locais de outras viagens do viajante com o mesmo destino ou país",
                Scope.TRIP, Family.LOOKUP, true, true, false),
        createTrip(
                "name,country:{code,name},startDate,endDate,destinations,"
                        + TripFields.DETAILS
                        + ",travelers (lista opcional: {travelerId} de savedTravelers/self ou"
                        + " {name,ageGroup?,notes?,preferredPace?,mobilityAccessibility?,travelInterests?,saveForFuture?})"
                        + ",itineraryAgreed (true se a conversa já combinou atividades por dia)",
                Scope.DASHBOARD, Family.TRIP, false, false, false),
        updateTrip(
                "campos alterados: name,country,destinations,startDate,endDate,"
                        + TripFields.DETAILS
                        + ",shiftActivities (true para deslocar todas as atividades pelo mesmo número de dias ao remarcar a viagem)",
                Scope.TRIP, Family.TRIP, false, false, true),
        deleteTrip("exclusão dedicada", Scope.TRIP, Family.TRIP, false, false, false),
        addTraveler(
                "name, ageGroup (child,teen,adult,older_adult), notes, preferredPace"
                        + " (relaxed,balanced,intense), mobilityAccessibility"
                        + " (limited_walking,wheelchair,stroller,other), travelInterests (lista),"
                        + " saveForFuture (opcional, true para salvar na conta), alreadyCounted (true"
                        + " só para identificar vaga sem nome); faixa, notas e preferências opcionais",
                Scope.TRIP, Family.TRAVELER, false, false, false),
        reuseTraveler("travelerId lido em savedTravelers; inclui a pessoa na viagem", Scope.TRIP, Family.TRAVELER, false, false, false),
        importTravelers("sourceTripId lido em travelerSources; propõe o grupo para revisão pessoa a pessoa", Scope.TRIP, Family.TRAVELER, false, false, false),
        removeSavedTraveler("travelerId de savedTravelers; remove da lista salva e preserva as viagens", Scope.ANY, Family.TRAVELER, false, false, false),
        updateTraveler(
                "travelerId da lista e campos alterados: name, ageGroup, notes, preferredPace,"
                        + " mobilityAccessibility, travelInterests",
                Scope.TRIP, Family.TRAVELER, false, false, true),
        removeTraveler("travelerId da lista", Scope.TRIP, Family.TRAVELER, false, false, false),
        updateProfile(
                "travelInterests,preferredPace (RELAXED,BALANCED,INTENSE),mobilityAccessibility"
                    + " (NONE,LIMITED_WALKING,WHEELCHAIR,STROLLER,OTHER),mobilityAccessibilityNote",
                Scope.ANY, Family.PROFILE, false, false, true),
        createActivity(
                "title,type"
                    + " (LEISURE,FOOD,OTHER,ACCOMMODATION,TRANSPORTATION),startDate,endDate,startTime,endTime,notes,"
                    + "status (idea,quoted,chosen,booked),cost:{amount (string decimal com ponto),currency (moeda da viagem)},"
                    + "placeId (de previousPlaces, de uma busca de locais ou do local escolhido nas opções)",
                Scope.TRIP, Family.ACTIVITY, false, false, false),
        updateActivity(
                "activityId e campos alterados da atividade: title, type, subType, startTime,"
                        + " endTime, notes, placeId, status (idea,quoted,chosen,booked) ou"
                        + " cost:{amount (string decimal com ponto),currency (moeda da viagem)}",
                Scope.TRIP, Family.ACTIVITY, false, false, true),
        deleteActivity("activityId", Scope.TRIP, Family.ACTIVITY, false, false, false),
        expenses(
                "args {}; custos gerais da viagem fora do roteiro com expenseId, título, categoria, valor e notas",
                Scope.TRIP, Family.EXPENSE, true, true, false),
        createExpense(
                "title,category (ACCOMMODATION,TRANSPORTATION,FOOD,LEISURE,OTHER),"
                        + "cost:{amount (string decimal com ponto),currency (moeda da viagem)},notes",
                Scope.TRIP, Family.EXPENSE, false, false, false),
        updateExpense(
                "expenseId e campos alterados do custo geral: title, category, cost:{amount,currency}, notes",
                Scope.TRIP, Family.EXPENSE, false, false, true),
        deleteExpense("expenseId", Scope.TRIP, Family.EXPENSE, false, false, false),
        moveActivities(
                "sourceDate e destinationDate (AAAA-MM-DD), activityIds (lista de UUIDs do"
                        + " roteiro)",
                Scope.TRIP, Family.MOVE, false, false, false);
        final String description;
        final Scope scope;
        final Family family;
        private final boolean readOnly;
        private final boolean acceptsEmptyRead;
        private final boolean edit;
        final AtlasProgress.Step progress;
        final String progressArgument;

        Capability(String description, Scope scope, Family family, boolean readOnly, boolean acceptsEmptyRead,
                boolean edit) {
            this(description, scope, family, readOnly, acceptsEmptyRead, edit, AtlasProgress.Step.TRIP, null);
        }

        Capability(String description, Scope scope, Family family, boolean readOnly, boolean acceptsEmptyRead,
                boolean edit, AtlasProgress.Step progress, String progressArgument) {
            this.description = description;
            this.scope = scope;
            this.family = family;
            this.readOnly = readOnly;
            this.acceptsEmptyRead = acceptsEmptyRead;
            this.edit = edit;
            this.progress = progress;
            this.progressArgument = progressArgument;
        }

        public boolean readOnly() {
            return readOnly || acceptsEmptyRead;
        }

        boolean acceptsEmptyRead() {
            return acceptsEmptyRead;
        }

        boolean available(UUID trip) {
            return scope == Scope.ANY
                    || (scope == Scope.TRIP && trip != null)
                    || (scope == Scope.DASHBOARD && trip == null);
        }
    }

    /** The createTrip argument saying the conversation already agreed activities by day. */
    public static final String ITINERARY_AGREED = "itineraryAgreed";

    public record Command(Capability action, ObjectNode args) {
        /** A createTrip whose conversation agreed an itinerary the trip does not hold yet. */
        public boolean agreesItinerary() {
            return action == Capability.createTrip && args.path(ITINERARY_AGREED).asBoolean(false);
        }

        /** A move's source and destination days; a swap of two days is one move each way. */
        public String moveDays() {
            return args.path("sourceDate").asString("") + ">" + args.path("destinationDate").asString("");
        }

        /** An addition that opens a traveler slot instead of naming an already counted one. */
        public boolean takesNewSlot() {
            return action == Capability.reuseTraveler
                    || action == Capability.addTraveler && !args.path("alreadyCounted").asBoolean(false);
        }
    }

    /** A proposed activity repeats the title of one already scheduled on the same day. */
    public static final class DuplicateActivityException extends IllegalArgumentException {
        public DuplicateActivityException(String title) {
            super(title);
        }
    }

    /** An updateActivity tried to change dates instead of using moveActivities. */
    public static final class UseMoveActivitiesException extends IllegalArgumentException {}

    /** An edit action carried only IDs or flags with no fields to change. */
    public static final class EmptyEditException extends IllegalArgumentException {}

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

    private CapabilityHandler handler(Capability capability) {
        return switch (capability.family) {
            case TRIP -> trip;
            case TRAVELER -> traveler;
            case ACTIVITY -> activity;
            case EXPENSE -> expense;
            case PROFILE -> profile;
            case MOVE -> move;
            case LOOKUP -> lookup;
        };
    }

    public String target(Command command) {
        return handler(command.action()).target(command);
    }

    public Object read(AuthPrincipal p, UUID t, Command c) {
        return read(p, t, c, SupportedLocale.defaultLocale());
    }

    Object read(AuthPrincipal p, UUID t, Command c, SupportedLocale locale) {
        check(t, c);
        var selected = handler(c.action());
        return selected == lookup ? lookup.read(p, t, c, locale) : selected.read(p, t, c);
    }

    static void check(UUID t, Command c) {
        if (c == null || c.action() == null || c.args() == null || !c.action().available(t))
            throw new IllegalArgumentException();
    }

    // noRollbackFor matches AtlasDecisions.UNAVAILABLE, so confirming can mark an item unavailable.
    @Transactional(
            readOnly = true,
            isolation = Isolation.REPEATABLE_READ,
            noRollbackFor = {
                UserProfileValidationException.class,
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
        if (c.action().edit
                && patch.propertyNames().stream()
                        .allMatch(
                                k ->
                                        k.equals("activityId")
                                                || k.equals("expenseId")
                                                || k.equals("travelerId")
                                                || k.equals("allowDuplicate")
                                                || k.equals("shiftActivities")))
            throw new EmptyEditException();
        return handler(c.action()).preview(p, t, c, patch);
    }

    /** Validates combined capacity and unnamed slots for a multi-item traveler addition batch. */
    public void validateTravelerBatch(AuthPrincipal p, UUID t, List<Preview> additions) {
        traveler.validateTravelerBatch(p, t, additions);
    }

    public record ImportPreview(List<Preview> items, boolean full) {}

    @Transactional(readOnly = true,
            isolation = Isolation.REPEATABLE_READ)
    public ImportPreview previewImport(AuthPrincipal p, UUID tripId, Command command) {
        check(tripId, command);
        return traveler.previewImport(p, tripId, command);
    }

    public void applyTravelerReuse(AuthPrincipal p, UUID tripId, List<Preview> reviewed) {
        traveler.applyTravelerReuse(p, tripId, reviewed);
    }

    public UUID apply(AuthPrincipal p, UUID t, Preview v) {
        return handler(v.command().action()).apply(p, t, v);
    }

    /**
     * Previews moves that are confirmed together, as a swap of two days needs, in order; each
     * keeps the shape of a single move's preview, and all share one token.
     */
    @Transactional(
            readOnly = true,
            isolation = Isolation.REPEATABLE_READ,
            noRollbackFor = {ActivityNotFoundException.class, InvalidActivityException.class})
    public List<Preview> previewMoves(AuthPrincipal p, UUID t, List<Command> moves) {
        return move.previewMoves(p, t, moves);
    }

    /** Applies moves previewed together by {@link #previewMoves}, all or none. */
    public void applyMoves(AuthPrincipal p, UUID t, List<Preview> moves, boolean overlaps) {
        move.applyMoves(p, t, moves, overlaps);
    }
}
