package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasLanguage.text;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.AiProvider.Intent;
import com.poente.api.assistant.application.port.AiProvider.PlanningStage;
import com.poente.api.assistant.domain.AssistantMessage;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.auth.domain.UserProfileValidationException;
import com.poente.api.places.domain.InvalidPlaceQueryException;
import com.poente.api.places.domain.PlaceSearchResult;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.*;
import com.poente.api.trips.domain.port.SavedTravelerRepository.Page;
import com.poente.api.trips.domain.port.SavedTravelerRepository.Source;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.*;
import tools.jackson.databind.node.ObjectNode;

@Service
public class AtlasPlanner {
    private static final Logger log = LoggerFactory.getLogger(AtlasPlanner.class);
    private final AiProvider ai;
    private final AtlasActions tools;
    private final ObjectMapper json;
    private final AtlasMeter meter;

    private final LodgingCapabilities lodging;

    public AtlasPlanner(AiProvider ai, AtlasActions tools, ObjectMapper json, AtlasMeter meter,
            LodgingCapabilities lodging) {
        this.lodging = lodging;
        this.meter = meter;
        this.ai = ai;
        this.tools = tools;
        this.json = json;
    }

    /** Marks where the traveler's own words start inside the turn's context message. */
    static final String TRAVELER_MESSAGE = "Mensagem do viajante:\n";

    /**
     * {@code followUp} marks a proposal whose message also asked something else, which the chat
     * answers in its own reply before the proposal's review text.
     */
    public record Result(
            List<JsonNode> blocks, List<Preview> proposals, String answer, boolean followUp) {
        public Result(List<JsonNode> blocks, List<Preview> proposals, String answer) {
            this(blocks, proposals, answer, false);
        }
    }

    // Read when the planner bean is created, so a missing prompt file fails the application start.
    private static final String PLANNER_POLICY = AtlasPrompts.PLANNER_POLICY;

    /** What one turn has gathered across its planning steps. */
    private static final class PlanningTurn {
        final AuthPrincipal principal;
        final UUID trip;
        final List<AssistantMessage> messages;
        final SupportedLocale locale;
        final Result clarification;
        final List<Capability> capabilities;
        final String generalPolicy;
        final MoveAmbiguity ambiguity;
        final AtlasProgress progress;
        final boolean afterDecision;
        final AtlasChat.OptionsChoice optionsChoice;
        final Map<String, PlaceSearchResult> places = new HashMap<>();
        final Set<String> generalReads = new HashSet<>();
        final Set<Source> travelerSources = new LinkedHashSet<>();
        final Set<String> sentDays = new HashSet<>();
        /** Itinerary days already in the context, as the itinerary read returns them. */
        final List<Object> readDays = new ArrayList<>();
        final List<AiProvider.Search> searches = new ArrayList<>();
        Intent intent;
        boolean extraQuestion;
        boolean itineraryRead, webSearched, placeSearchAttempted;
        /**
         * The last rejection added a day the planner had not seen, so its retry is not counted as
         * an error, once per turn.
         */
        boolean dayAdded, freeRetryUsed;
        /** The server already read the itinerary for an ungrounded question this turn. */
        boolean itineraryGrounded;
        int reads, errors;

        PlanningTurn(
                AuthPrincipal principal,
                UUID trip,
                List<AssistantMessage> messages,
                AtlasProgress progress,
                boolean afterDecision,
                AtlasChat.OptionsChoice optionsChoice,
                AiProvider.Classification classification, SupportedLocale locale) {
            this.principal = principal;
            this.progress = progress;
            this.trip = trip;
            this.messages = messages;
            this.locale = locale;
            this.clarification = clarify(locale);
            this.afterDecision = afterDecision;
            this.optionsChoice = optionsChoice;
            this.capabilities =
                    Arrays.stream(Capability.values())
                            .filter(cap -> cap.available(trip) && (!afterDecision || cap.readOnly() && cap != Capability.lodgingSearch && cap != Capability.lodgingPriceTrends))
                            .toList();
            var policy = new StringBuilder(afterDecision ? AtlasPrompts.AFTER_DECISION : PLANNER_POLICY);
            for (var cap : capabilities)
                policy.append(cap.name()).append(": ").append(cap.description).append('\n');
            this.generalPolicy = policy.toString();
            this.ambiguity = new MoveAmbiguity(messages);
            this.intent = afterDecision || optionsChoice != null ? Intent.GENERAL : classification.intent();
            this.extraQuestion = !afterDecision && optionsChoice == null && classification.extraQuestion();
            if (trip == null && intent != Intent.DESTINATION_INFO) intent = Intent.GENERAL;
        }

        boolean moreOptions() {
            return optionsChoice != null && optionsChoice.moreOptions();
        }

        boolean hasDeckPicks() {
            return optionsChoice != null
                    && !optionsChoice.moreOptions()
                    && !optionsChoice.pickedPlaceIds().isEmpty();
        }

        boolean isExcludedPlace(String id) {
            return optionsChoice != null
                    && optionsChoice.excludedPlaceIds().contains(AtlasChat.canonicalPlaceId(id));
        }

        boolean isExcludedRow(Object row) {
            if (row instanceof PlaceSearchResult place) return isExcludedPlace(place.placeId());
            if (row instanceof AtlasActions.PreviousPlace place)
                return isExcludedPlace(place.placeId());
            return false;
        }
    }

    /** Where one planning step stopped, for the rejection log and the correction. */
    private static final class Attempt {
        String phase = "decode";
        String stepKind = "unknown";
        Capability capability;
        /** Options a rejected question offered; -1 for other steps. */
        int choices = -1;
    }

    Result plan(
            AuthPrincipal p,
            UUID trip,
            List<AssistantMessage> messages,
            AtlasProgress progress,
            boolean afterDecision,
            AtlasChat.OptionsChoice optionsChoice, AiProvider.Classification classification, SupportedLocale locale) {
        var turn = new PlanningTurn(p, trip, messages, progress, afterDecision, optionsChoice, classification, locale);
        while (true) {
            var attempt = new Attempt();
            try {
                var result = step(turn, attempt);
                if (result != null) return withFollowUp(turn, withSources(turn, result));
            } catch (JacksonException
                    | IllegalArgumentException
                    | DateTimeException
                    | ActivityNotFoundException
                    | InvalidActivityException
                    | TripExpenseNotFoundException
                    | InvalidTripExpenseException
                    | InvalidTripException
                    | SavedTravelerNotFoundException
                    | TripNotFoundException
                    | TravelerNotFoundException
                    | TripDatesConflictWithActivitiesException
                    | UserProfileValidationException
                    | InvalidPlaceQueryException invalid) {
                log.warn(
                        "Atlas planning rejected phase={} type={} action={} choices={} error={}",
                        attempt.phase,
                        attempt.stepKind,
                        attempt.capability,
                        attempt.choices,
                        invalid instanceof Rejected rejected
                                ? rejected.reason.logName
                                : invalid.getClass().getSimpleName());
                boolean free = turn.dayAdded && !turn.freeRetryUsed;
                turn.dayAdded = false;
                if (free) turn.freeRetryUsed = true;
                else if (++turn.errors > 2) {
                    meter.flagInvalidPlan();
                    if (afterDecision)
                        throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
                    return turn.clarification;
                }
                if (invalid instanceof Rejected rejected
                        && rejected.reason == Rejection.SAME_DAY_MOVE) {
                    turn.intent = Intent.GENERAL;
                }
                messages.add(
                        new AssistantMessage(
                                AssistantMessage.Role.USER,
                                correctionFor(invalid, attempt.capability),
                                Instant.now()));
            } catch (ConversationFailure unavailable) {
                throw unavailable;
            } catch (RuntimeException failure) {
                log.error(
                        "Atlas planning failed phase={} action={} error={}",
                        attempt.phase,
                        attempt.capability,
                        failure.getClass().getSimpleName());
                throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
            }
        }
    }

    /** Runs one planning step; null means the turn needs another step. */
    private Result step(PlanningTurn turn, Attempt attempt) {
        attempt.phase = "decode";
        var stage = stageFor(turn);
        turn.progress.report(AtlasProgress.Step.THINKING, null);
        var step =
                ai.plan(
                        AtlasPrompts.localized(policyFor(stage, turn), turn.locale),
                        List.copyOf(turn.messages),
                        turn.capabilities,
                        !turn.places.isEmpty(),
                        stage);
        if (step == null || step.type() == null) throw new IllegalArgumentException();
        log.info("Atlas plan intent={} stage={} step={}", turn.intent, stage, step.type());
        attempt.phase = "validate";
        JsonNode n = json.valueToTree(step);
        String type = step.type();
        if (Set.of("read", "text", "question", "options", "proposal").contains(type))
            attempt.stepKind = type;
        if (!allowed(stage, type)) throw new IllegalArgumentException();
        if (turn.afterDecision && type.equals("proposal")) throw new IllegalArgumentException();
        if (turn.intent == Intent.ITINERARY_ADVICE && type.equals("proposal"))
            throw new Rejected(Rejection.ADVICE_PROPOSAL);
        if (turn.moreOptions()) {
            if (!turn.placeSearchAttempted && !type.equals("read"))
                throw new Rejected(Rejection.MORE_OPTIONS_SEARCH);
            if (turn.placeSearchAttempted
                    && !turn.places.isEmpty()
                    && !type.equals("options")
                    && !type.equals("read"))
                throw new Rejected(Rejection.MORE_OPTIONS_SEARCH);
        }
        if (turn.hasDeckPicks()
                && turn.trip != null
                && !Set.of("read", "proposal", "question").contains(type))
            throw new Rejected(Rejection.UNPROPOSED_PICK);
        return switch (type) {
            case "text" -> textResult(turn);
            case "read" -> onRead(turn, attempt, stage, step);
            case "question" -> {
                attempt.choices = n.path("choices").size();
                yield onQuestion(turn, stage, n);
            }
            case "options" -> onOptions(turn, n);
            case "proposal" -> onProposal(turn, attempt, n);
            default -> throw new IllegalArgumentException();
        };
    }

    private static PlanningStage stageFor(PlanningTurn turn) {
        return switch (turn.intent) {
            case GENERAL -> PlanningStage.GENERAL;
            case MOVE_ACTIVITY, ITINERARY_ADVICE, ACTIVITY_COST ->
                    turn.itineraryRead ? PlanningStage.GENERAL : PlanningStage.ITINERARY_LOOKUP;
            case DESTINATION_INFO ->
                    turn.webSearched ? PlanningStage.GENERAL : PlanningStage.WEB_LOOKUP;
        };
    }

    private static String policyFor(PlanningStage stage, PlanningTurn turn) {
        return switch (stage) {
            case GENERAL -> turn.generalPolicy;
            case ITINERARY_LOOKUP -> AtlasPrompts.ITINERARY_LOOKUP;
            case WEB_LOOKUP -> AtlasPrompts.WEB_LOOKUP;
        };
    }

    private static boolean allowed(PlanningStage stage, String type) {
        return switch (stage) {
            case GENERAL -> true;
            case ITINERARY_LOOKUP, WEB_LOOKUP -> type.equals("read");
        };
    }

    private static void reportRead(AtlasProgress progress, Command cmd) {
        var capability = cmd.action();
        progress.report(capability.progress,
                capability.progressArgument == null ? null : progressDetail(cmd, capability.progressArgument));
    }

    private static String progressDetail(Command cmd, String field) {
        var value = cmd.args() == null ? "" : cmd.args().path(field).asString("").strip();
        if (value.isEmpty()) return null;
        return value.length() > 120 ? value.substring(0, 119) + "…" : value;
    }

    private static final int MAX_GENERAL_READS = 5;
    private static final int MAX_STAGE_READS = 3;

    private static Result textResult(PlanningTurn turn) {
        if (!turn.afterDecision || turn.webSearched) return new Result(List.of(), List.of(), null);
        return new Result(List.of(), List.of(), turn.placeSearchAttempted && turn.places.isEmpty()
                ? text(turn.locale, "Não consegui trazer opções de lugares para essa busca.",
                        "I couldn’t find any places for this search.")
                : "");
    }

    private Result onRead(
            PlanningTurn turn, Attempt attempt, PlanningStage stage, AiProvider.Step step) {
        var capability = Capability.valueOf(Objects.toString(step.action(), ""));
        attempt.capability = capability;
        if (turn.afterDecision && !turn.capabilities.contains(capability))
            throw new IllegalArgumentException();
        if (stage == PlanningStage.WEB_LOOKUP
                ? capability != Capability.webSearch
                : stage != PlanningStage.GENERAL && capability != Capability.itinerary)
            throw new IllegalArgumentException();
        Command cmd =
                new Command(
                        capability,
                        step.args() == null && capability.acceptsEmptyRead()
                                ? json.createObjectNode()
                                : step.args());
        // A repeated read adds no data; answer with what was already read.
        if (stage == PlanningStage.GENERAL && !turn.generalReads.add(capability + " " + cmd.args()))
            return textResult(turn);
        int limit = stage == PlanningStage.GENERAL ? MAX_GENERAL_READS : MAX_STAGE_READS;
        if (++turn.reads > limit)
            return stage == PlanningStage.GENERAL ? textResult(turn) : turn.clarification;
        attempt.phase = "read";
        reportRead(turn.progress, cmd);
        Object data = tools.read(turn.principal, turn.trip, cmd, turn.locale);
        if (data instanceof LodgingCapabilities.Search search) {
            if (!search.priceless()) return lodgingResult(search);
            // Without prices the traveler still gets well-rated stays from Google Places.
            turn.messages.add(new AssistantMessage(AssistantMessage.Role.USER,
                    "Resultado de lodgingSearch: preços de hospedagem indisponíveis agora. Para recomendar hotéis,"
                            + " use placesText com hotel e a região e diga em uma frase que não foi possível consultar preços.",
                    Instant.now()));
            return null;
        }
        if (capability == Capability.placesText || capability == Capability.placesNearby)
            turn.placeSearchAttempted = true;
        if (capability == Capability.travelerSources && data instanceof Page<?> page) {
            page.items().stream().map(Source.class::cast).forEach(turn.travelerSources::add);
        }
        if (capability == Capability.webSearch) turn.webSearched = true;
        // The planner reads the source titles only; the links go to the traveler in the sources
        // block.
        if (data instanceof AiProvider.Search found) {
            turn.searches.add(found);
            var result = new LinkedHashMap<String, Object>();
            result.put("summary", found.text());
            result.put(
                    "sources", found.sources().stream().map(AiProvider.Source::title).toList());
            data = result;
        }
        if (turn.moreOptions()
                && data instanceof List<?> list
                && (capability == Capability.placesText
                        || capability == Capability.placesNearby
                        || capability == Capability.previousPlaces)) {
            data = list.stream().filter(row -> !turn.isExcludedRow(row)).toList();
        }
        if (data instanceof List<?> list)
            for (var row : list)
                if (row instanceof PlaceSearchResult place) turn.places.put(place.placeId(), place);
                else if (row instanceof AtlasActions.PreviousPlace place)
                    turn.places.put(
                            place.placeId(),
                            new PlaceSearchResult(
                                    place.placeId(), place.displayName(), place.formattedAddress()));
        addReadResult(turn, cmd, data);
        return null;
    }

    /** Sends a read result to the planner as the next message. */
    private void addReadResult(PlanningTurn turn, Command cmd, Object data) {
        // Each itinerary day enters the context once per turn; repeated days read as duplicate
        // activities.
        if (cmd.action() == Capability.itinerary && data instanceof List<?> days) {
            var fresh =
                    days.stream()
                            .filter(
                                    d ->
                                            !(d instanceof Map<?, ?> day)
                                                    || turn.sentDays.add(
                                                            String.valueOf(day.get("date"))))
                            .toList();
            if (fresh.isEmpty()) {
                turn.itineraryRead = true;
                return;
            }
            data = fresh;
            turn.readDays.addAll(fresh);
        }
        String result = json.writeValueAsString(data);
        if (result.length() > 16000)
            result = "Resultado extenso. Peça um intervalo mais específico.";
        else if (cmd.action() == Capability.itinerary) {
            turn.itineraryRead = true;
        }
        turn.messages.add(
                new AssistantMessage(
                        AssistantMessage.Role.USER,
                        "Resultado de " + cmd.action() + " para " + cmd.args() + ": " + result,
                        Instant.now()));
    }

    /**
     * Reads the itinerary the planner skipped before offering trip choices, so its retry can
     * ground them. Policy-sanctioned choices (search offer, rooms) then pass on the retry instead
     * of failing the turn; the retry is free, as after {@link #sendDay}.
     */
    private boolean groundInItinerary(PlanningTurn turn) {
        if (turn.itineraryGrounded) return false;
        turn.itineraryGrounded = true;
        // Not recorded as a planner read: if the planner reads it again, the days already sent
        // are skipped and planning continues instead of ending the turn as a repeated read.
        var cmd = new Command(Capability.itinerary, json.createObjectNode());
        addReadResult(turn, cmd, tools.read(turn.principal, turn.trip, cmd, turn.locale));
        turn.dayAdded = true;
        return true;
    }

    Result fromLodgingChoice(AuthPrincipal principal, UUID tripId, JsonNode block, String id, SupportedLocale locale) {
        boolean portuguese = locale == SupportedLocale.PT_BR;
        if (id.equals(AtlasChat.REFRESH_LODGING_ID)) {
            var criteria = block.required("criteria");
            try {
                return lodgingResult(lodging.search(principal, tripId, criteria, locale));
            } catch (LodgingCapabilities.InvalidStayDates outdated) {
                return outdatedLodging(portuguese);
            } catch (IllegalArgumentException | InvalidPlaceQueryException unsearchable) {
                // The trip may have changed since the quote, e.g. a second destination makes the saved area ambiguous.
                return unsearchableLodging(portuguese);
            }
        }
        var offer = block.required("options").valueStream()
                .filter(option -> id.equals(option.path("id").asString()))
                .findFirst().orElseThrow(IllegalArgumentException::new);
        var quote = lodging.quote(principal, tripId, block, offer, locale);
        if (quote == null) return outdatedLodging(portuguese);
        try {
            var preview = previewQuote(principal, tripId, quote);
            String answer = portuguese
                    ? "Revise a hospedagem cotada. Se houver um valor no cartão, ele será somado ao orçamento estimado ao confirmar."
                    : "Review the lodging quote. Any amount shown on the card will be added to the estimated budget on confirmation.";
            return new Result(List.of(), List.of(preview), answer);
        } catch (DuplicateActivityException duplicate) {
            return new Result(List.of(), List.of(), portuguese
                    ? "Essa hospedagem já está no roteiro nesse dia. Revise a atividade existente para ajustar o valor."
                    : "This stay is already on the itinerary for that date. Review the existing activity to change its amount.");
        } catch (InvalidActivityException stale) {
            return unsearchableLodging(portuguese);
        }
    }

    /** A Google place that no longer resolves must not block saving the quote itself. */
    private Preview previewQuote(AuthPrincipal principal, UUID tripId, Command command) {
        boolean placed = command.args().has("placeId");
        try {
            return tools.preview(principal, tripId, command);
        } catch (DuplicateActivityException duplicate) {
            throw duplicate;
        } catch (IllegalArgumentException unresolved) {
            if (!placed) throw unresolved;
            command.args().remove("placeId");
            return tools.preview(principal, tripId, command);
        }
    }

    private static Result unsearchableLodging(boolean portuguese) {
        return new Result(List.of(), List.of(), portuguese
                ? "Não consegui usar esta cotação com o roteiro atual. Diga a cidade ou o bairro e as datas para pesquisar de novo."
                : "I couldn't use this quote with the current itinerary. Tell me the city or neighborhood and the dates to search again.");
    }

    private static Result outdatedLodging(boolean portuguese) {
        return new Result(List.of(), List.of(), portuguese
                ? "As datas desta cotação já não servem para a viagem. Informe o novo período para pesquisar."
                : "The dates in this quote no longer fit the trip. Provide new dates to search again.");
    }

    private Result lodgingResult(LodgingCapabilities.Search search) {
        boolean pt = search.portuguese();
        var result = search.result();
        var intro = result == null
                ? (pt ? "Não consegui localizar a região. Informe a cidade, o bairro ou outro ponto de referência."
                      : "I couldn't locate the area. Try a city, neighborhood, or another landmark.")
                : switch (result.status()) {
                    case FOUND -> pt ? "Encontrei estas opções de hospedagem no trivago."
                            : "I found these stays on trivago.";
                    case EMPTY -> pt ? "O trivago não encontrou ofertas. Experimente alterar as datas, a região ou os filtros."
                            : "Trivago found no offers. Try changing the dates, area, or filters.";
                    case RATE_LIMITED -> pt ? "O trivago limitou as consultas por enquanto. Tente novamente daqui a pouco."
                            : "Trivago is limiting searches right now. Try again later.";
                    case TIMEOUT -> pt ? "A consulta ao trivago demorou mais que o esperado. Você pode tentar novamente."
                            : "The trivago search timed out. You can try again.";
                    case INVALID_RESPONSE -> pt ? "O trivago respondeu, mas não consegui conferir os dados da cotação."
                            : "Trivago replied, but I couldn't validate the quote data.";
                    case UNAVAILABLE -> pt ? "A busca de hospedagem no trivago está indisponível agora."
                            : "Trivago lodging search is currently unavailable.";
                };
        if (result == null || result.offers().isEmpty()) return new Result(List.of(), List.of(), intro);
        var block = json.createObjectNode()
                .put("type", ReplyBlock.LODGING.type)
                .put("area", search.area())
                .put("arrival", search.arrival().toString())
                .put("departure", search.departure().toString())
                .put("adults", search.adults())
                .put("children", search.childAges().size())
                .put("rooms", search.rooms())
                .put("queriedAt", search.queriedAt().toString())
                .put("portuguese", pt);
        block.set("criteria", search.criteria());
        block.set("options", json.valueToTree(result.offers()));
        return new Result(List.of(block), List.of(), intro);
    }

    private Result onQuestion(PlanningTurn turn, PlanningStage stage, JsonNode n) {
        int offered = n.path("choices").size();
        if (turn.afterDecision) {
            var choices = array(n, "choices", 1, 1);
            return question(label(n.required("text")), "single", List.of(label(choices.iterator().next())));
        }
        if (confirmationOnly(n.path("choices"))
                && (turn.intent == Intent.MOVE_ACTIVITY
                        || CONFIRMATION_TEXT.matcher(n.path("text").asString("")).find()))
            throw new Rejected(Rejection.CONFIRMATION_QUESTION);
        if (offered == 1 || offered == 0 && !n.path("text").asString("").contains("?"))
            throw new Rejected(Rejection.DEGENERATE_QUESTION);
        String prompt = label(n.required("text"));
        String mode = n.required("mode").asString();
        if (!Set.of("single", "multi").contains(mode)) throw new IllegalArgumentException();
        var labels = new ArrayList<String>();
        for (var v : array(n, "choices", 0, 8)) labels.add(label(v));
        if (turn.trip != null && !turn.itineraryRead && offered > 0 && !turn.hasDeckPicks()
                && !groundedTravelerSources(turn, stage, labels)) {
            if (turn.travelerSources.isEmpty() && groundInItinerary(turn))
                throw new Rejected(Rejection.UNGROUNDED_ITINERARY_ADDED);
            throw new Rejected(Rejection.UNGROUNDED_QUESTION);
        }
        // Choosing among same-titled activities may mean several of them, as the move allows.
        if (turn.itineraryRead && labels.size() > 1) {
            // The planner may have read only the destination day; then the whole trip is checked.
            List<Object> days = turn.readDays;
            if (!MoveAmbiguity.offersTwins(days, labels) && MoveAmbiguity.namesTimes(labels))
                days = tripDays(turn);
            if (MoveAmbiguity.offersTwins(days, labels)) {
                String repeated = turn.ambiguity.repeatedTwinsDay(days, labels);
                if (repeated != null) {
                    sendDay(turn, repeated, days);
                    throw new Rejected(Rejection.REPEATED_QUESTION);
                }
                mode = "multi";
            }
        }
        return question(prompt, mode, labels);
    }

    private static boolean groundedTravelerSources(PlanningTurn turn, PlanningStage stage, List<String> labels) {
        if (stage != PlanningStage.GENERAL || turn.travelerSources.size() < 2) return false;
        var matched = new HashSet<UUID>();
        for (String label : labels) {
            var lower = label.toLowerCase(Locale.ROOT);
            var candidates = turn.travelerSources.stream()
                    .filter(source -> lower.contains(source.name().toLowerCase(Locale.ROOT))).toList();
            if (candidates.isEmpty()) return false;
            candidates.forEach(source -> matched.add(source.id()));
        }
        return matched.size() >= 2;
    }

    private Result onOptions(PlanningTurn turn, JsonNode n) {
        var rawIds = n.path("ids");
        if (!rawIds.isArray() || rawIds.isEmpty() || rawIds.size() > 8)
            throw new Rejected(Rejection.INVALID_OPTION_IDS);
        var options = new LinkedHashSet<PlaceSearchResult>();
        for (var v : rawIds) {
            String id = v.isString() ? v.asString().strip() : "";
            if (id.isBlank() || id.length() > 500 || turn.isExcludedPlace(id))
                throw new Rejected(Rejection.INVALID_OPTION_IDS);
            var place = turn.places.get(id);
            if (place == null && id.startsWith("places/"))
                place = turn.places.get(id.substring("places/".length()));
            if (place == null) throw new Rejected(Rejection.INVALID_OPTION_IDS);
            options.add(place);
        }
        var textNode = n.path("text");
        if (!textNode.isString() || textNode.asString().isBlank() || textNode.asString().length() > 500)
            throw new Rejected(Rejection.OPTION_TEXT_TOO_LONG);
        String prompt = textNode.asString();
        // single: one pick ends the choice, as for a stay; multi: picks add up.
        String mode = n.required("mode").asString();
        if (!Set.of("single", "multi").contains(mode)) throw new IllegalArgumentException();
        // No answer: the chat writes why each option fits, above the cards.
        return new Result(
                List.of(
                        json.valueToTree(
                                Map.of(
                                        "type",
                                        ReplyBlock.OPTIONS.type,
                                        "text",
                                        prompt,
                                        "mode",
                                        mode,
                                        "options",
                                        List.copyOf(options)))),
                List.of(),
                null);
    }

    private Result onProposal(PlanningTurn turn, Attempt attempt, JsonNode n) {
        var items = new ArrayList<Preview>();
        var moves = new ArrayList<Command>();
        var targets = new HashSet<String>();
        var movedActivityIds = new HashSet<String>();
        var editedActivityIds = new HashSet<String>();
        var planned = array(n, "items", 1, 12);
        if (turn.hasDeckPicks() && turn.trip != null) {
            var proposedPlaces = new HashSet<String>();
            for (var v : planned) {
                var cmd = json.treeToValue(v, Command.class);
                if (cmd.action() == Capability.createActivity && cmd.args() != null) {
                    String pid = AtlasChat.canonicalPlaceId(cmd.args().path("placeId").asString(""));
                    if (!pid.isEmpty()) proposedPlaces.add(pid);
                }
            }
            if (!turn.optionsChoice.pickedPlaceIds().stream()
                    .map(AtlasChat::canonicalPlaceId)
                    .allMatch(proposedPlaces::contains)) {
                throw new Rejected(Rejection.MISSING_PICKED_PLACES);
            }
        }
        for (var v : planned) {
            var cmd = json.treeToValue(v, Command.class);
            attempt.capability = cmd.action();
            if (cmd.action() == null || cmd.args() == null)
                throw new IllegalArgumentException();
            if (cmd.action() == Capability.importTravelers) {
                if (n.path("items").size() != 1) throw new IllegalArgumentException("Review the imported group separately");
                attempt.phase = "preview";
                var review = tools.previewImport(turn.principal, turn.trip, cmd);
                if (review.items().isEmpty()) {
                    return new Result(List.of(), List.of(), review.full()
                            ? text(turn.locale, "O grupo atingiu o limite de viajantes. Libere uma vaga para adicionar outra pessoa.",
                                    "The group is full. Free up a spot to add another traveler.")
                            : text(turn.locale, "Não há pessoas novas para adicionar dessa viagem. Você pode escolher outra viagem.",
                                    "There are no new travelers to add from this trip. You can choose another trip."));
                }
                return new Result(List.of(), review.items(), text(turn.locale, "Confira quem vai entrar no grupo e confirme as pessoas que deseja adicionar.",
                        "Review the group and confirm which travelers you want to add."));
            }
            if (cmd.action() == Capability.reuseTraveler && cmd.args().size() != 1) {
                throw new IllegalArgumentException("Use importTravelers for groups from earlier trips");
            }
            if (cmd.action() == Capability.moveActivities) cmd = withCanonicalIds(cmd);
            String target = tools.target(cmd);
            if (!targets.add(target)) {
                if (cmd.action() == Capability.updateActivity || cmd.action() == Capability.deleteActivity)
                    throw new Rejected(Rejection.DUPLICATE_TARGET);
                throw new IllegalArgumentException();
            }
            if (cmd.action() == Capability.moveActivities) {
                var source =
                        json.createObjectNode()
                                .put("date", cmd.args().path("sourceDate").asString(""));
                var sourceDay =
                        tools.read(
                                turn.principal, turn.trip, new Command(Capability.itinerary, source));
                cmd = turn.ambiguity.withChosenTwins(sourceDay, cmd);
                var ask = turn.ambiguity.check(sourceDay, cmd, turn.locale);
                if (ask != null) return question(ask.text(), "multi", ask.choices());
                if (!onSourceDay(turn, source, sourceDay, cmd))
                    throw new IllegalArgumentException("Move targets are not on their source day");
                if (source.path("date").equals(cmd.args().path("destinationDate"))) {
                    throw new Rejected(Rejection.SAME_DAY_MOVE);
                }
                for (var id : cmd.args().path("activityIds")) movedActivityIds.add(id.asString(""));
                moves.add(cmd);
                continue;
            }
            if (cmd.action() == Capability.updateActivity || cmd.action() == Capability.deleteActivity) {
                editedActivityIds.add(target);
            }
            attempt.phase = "preview";
            items.add(tools.preview(turn.principal, turn.trip, cmd));
        }
        if (movedActivityIds.stream().anyMatch(editedActivityIds::contains)) {
            throw new Rejected(Rejection.CONFLICTING_TARGET);
        }
        var additions = items.stream()
                .filter(i -> i.command().action() == Capability.addTraveler
                        || i.command().action() == Capability.reuseTraveler)
                .toList();
        long removals = items.stream()
                .filter(i -> i.command().action() == Capability.removeTraveler)
                .count();
        boolean manualCountEdit = items.stream().anyMatch(i ->
                i.command().action() == Capability.updateTrip && i.command().args().path("profile").has("travelerCount"));
        if (removals > 1 || (!additions.isEmpty() && removals > 0)
                || ((!additions.isEmpty() || removals > 0) && manualCountEdit)) {
            throw new IllegalArgumentException("Review traveler count changes separately");
        }
        if (additions.size() > 1) {
            attempt.phase = "preview";
            tools.validateTravelerBatch(turn.principal, turn.trip, additions);
        }
        if (moves.size() + items.size() > 1
                && items.stream()
                        .anyMatch(
                                i ->
                                        Set.of(Capability.deleteTrip, Capability.createTrip)
                                                .contains(i.command().action())))
            throw new IllegalArgumentException();
        if (!moves.isEmpty()) {
            attempt.phase = "preview";
            attempt.capability = Capability.moveActivities;
            var movePreviews = tools.previewMoves(turn.principal, turn.trip, moves);
            if (items.isEmpty()) {
                return new Result(List.of(), movePreviews, text(turn.locale,
                        "Revise a mudança de dia antes de confirmar. Os horários foram mantidos. Qualquer ajuste de horário é revisado depois de confirmar a mudança de dia.",
                        "Review the move before confirming. The times are unchanged. You can review time changes after confirming the move."));
            }
            var combined = new ArrayList<Preview>(movePreviews);
            combined.addAll(items);
            return new Result(List.of(), combined, text(turn.locale,
                    "Revise as alterações antes de confirmar. Nas mudanças de dia, os horários foram mantidos.",
                    "Review the changes before confirming. Activities moved to another day keep their original times."));
        }
        return new Result(List.of(), items, text(turn.locale,
                "Revise as alterações antes de confirmar.", "Review the changes before confirming."));
    }

    /**
     * Whether every activity the move names is on its source day. When one is not, the planner
     * never saw that day's IDs, so the day joins the context for its corrected step, unless it is
     * already there.
     */
    private boolean onSourceDay(PlanningTurn turn, JsonNode source, Object days, Command move) {
        String date = source.path("date").asString("");
        var onDay = MoveAmbiguity.activityIdsOn(days, date);
        boolean found = true;
        for (var id : move.args().path("activityIds")) found &= onDay.contains(id.asString(""));
        if (!found) sendDay(turn, date, days);
        return found;
    }

    /**
     * The move with each activity ID in its canonical lower-case UUID form, so every check
     * compares it with the itinerary's IDs; text that is no UUID is kept for those checks to
     * reject.
     */
    private Command withCanonicalIds(Command move) {
        if (!move.args().path("activityIds").isArray()) return move;
        var args = (ObjectNode) move.args().deepCopy();
        var ids = args.putArray("activityIds");
        for (var id : move.args().path("activityIds")) {
            String text = id.asString("");
            try {
                ids.add(UUID.fromString(text).toString());
            } catch (IllegalArgumentException notUuid) {
                ids.add(text);
            }
        }
        return new Command(move.action(), args);
    }

    /** Every day of the trip, read page by page as the planner's itinerary read returns them. */
    private List<Object> tripDays(PlanningTurn turn) {
        var days = new ArrayList<Object>();
        var args = json.createObjectNode();
        while (tools.read(turn.principal, turn.trip, new Command(Capability.itinerary, args))
                        instanceof List<?> page
                && !page.isEmpty()
                && page.getLast() instanceof Map<?, ?> last) {
            days.addAll(page);
            args =
                    json.createObjectNode()
                            .put(
                                    "date",
                                    LocalDate.parse(String.valueOf(last.get("date")))
                                            .plusDays(1)
                                            .toString());
        }
        return days;
    }

    /**
     * Adds {@code date} from an itinerary read to the context, as the planner's own read would,
     * unless that day is already there.
     */
    private void sendDay(PlanningTurn turn, String date, Object days) {
        if (!(days instanceof List<?> list)) return;
        var day =
                list.stream()
                        .filter(d -> d instanceof Map<?, ?> m && date.equals(String.valueOf(m.get("date"))))
                        .distinct()
                        .limit(1)
                        .toList();
        if (day.isEmpty() || !turn.sentDays.add(date)) return;
        turn.readDays.addAll(day);
        turn.dayAdded = true;
        turn.messages.add(
                new AssistantMessage(
                        AssistantMessage.Role.USER,
                        "Resultado de "
                                + Capability.itinerary
                                + " para "
                                + json.createObjectNode().put("date", date)
                                + ": "
                                + json.writeValueAsString(day),
                        Instant.now()));
    }

    private static String correctionFor(RuntimeException invalid, Capability capability) {
        return switch (invalid) {
            case Rejected rejected -> AtlasPrompts.correction(rejected.reason.correction);
            case DuplicateActivityException duplicate ->
                    AtlasPrompts.correction("duplicate", duplicate.getMessage());
            case UseMoveActivitiesException ignored ->
                    AtlasPrompts.correction("use_move_activities");
            case EmptyEditException ignored -> AtlasPrompts.correction("empty_edit");
            case TripDatesConflictWithActivitiesException conflict ->
                    AtlasPrompts.correction("trip_dates_conflict", conflict.affectedActivitiesCount());
            default ->
                    capability == null
                            ? AtlasPrompts.correction("format")
                            : capability == Capability.moveActivities
                                    ? AtlasPrompts.correction("move")
                                    : AtlasPrompts.correction(
                                            "capability",
                                            capability.name(),
                                            capability.description);
        };
    }

    /** A step the planner rule set refuses, with the correction key sent back to the model. */
    private enum Rejection {
        /** A change proposed for a request that only asked for advice. */
        ADVICE_PROPOSAL("AdviceProposalException", "advice"),
        SAME_DAY_MOVE("SameDayMoveException", "same_day_move"),
        /** Same activity targeted twice by edits/deletes in one proposal. */
        DUPLICATE_TARGET("DuplicateTargetException", "duplicate_target"),
        /** Same activity targeted by both moveActivities and updateActivity/deleteActivity. */
        CONFLICTING_TARGET("ConflictingTargetException", "conflicting_target"),
        /** A yes/no confirmation asked instead of returning the proposal. */
        CONFIRMATION_QUESTION("ConfirmationQuestionException", "confirmation"),
        /** Trip choices offered before reading the itinerary they should come from. */
        UNGROUNDED_QUESTION("UngroundedQuestionException", "ungrounded"),
        /** The same, answered by adding the itinerary to the context for the retry. */
        UNGROUNDED_ITINERARY_ADDED("UngroundedQuestionException", "ungrounded_itinerary"),
        /** A question with a single option, or with no options and no actual question. */
        DEGENERATE_QUESTION("DegenerateQuestionException", "degenerate"),
        /** The same-titled activities asked about again right after the traveler picked. */
        REPEATED_QUESTION("RepeatedQuestionException", "repeated"),
        /** Option IDs missing from this turn's read places or outside 1..8 bounds. */
        INVALID_OPTION_IDS("InvalidOptionIdsException", "option_ids"),
        /** Option prompt text missing, blank, or exceeding 500 characters. */
        OPTION_TEXT_TOO_LONG("OptionTextTooLongException", "option_text"),
        /** Deck picks answered with prose or another deck instead of a proposal or question. */
        UNPROPOSED_PICK("UnproposedPickException", "unproposed_pick"),
        /** Proposal after deck picks omitted createActivity or a picked placeId. */
        MISSING_PICKED_PLACES("MissingPickedPlacesException", "missing_picked_places"),
        /** "Ver outras opções" did not run a fresh search or failed to return new options. */
        MORE_OPTIONS_SEARCH("MoreOptionsSearchException", "more_options_search");

        /** Kept as the former exception names so rejection logs stay comparable. */
        final String logName;

        final String correction;

        Rejection(String logName, String correction) {
            this.logName = logName;
            this.correction = correction;
        }
    }

    private static final class Rejected extends IllegalArgumentException {
        final Rejection reason;

        Rejected(Rejection reason) {
            this.reason = reason;
        }
    }

    private static final Pattern CONFIRMATION_CHOICE =
            Pattern.compile("(?iu)^\\s*(sim|n[ãa]o|confirmar|confirmo|cancelar|ok|yes|no|confirm|cancel|approve|reject|decline|sure|go ahead|proceed|don['’]t proceed|not now)\\b.*");
    private static final Pattern CONFIRMATION_TEXT =
            Pattern.compile(
                    "(?iu)(tem certeza|confirma|posso (aplicar|salvar|mover|excluir)"
                            + "|deseja (mesmo )?(mover|excluir|apagar|remover|criar|alterar|aplicar|salvar)"
                            + "|are you sure|do you confirm|confirm (?:the|this|these)"
                            + "|(?:can I|may I|should I|shall I|would you like (?:me )?to|do you (?:really )?want (?:me )?to)"
                            + " (?:go ahead and )?(?:apply|save|move|delete|remove|create|change))");

    /** Yes/no choices that confirm a write duplicate the proposal card's own confirmation. */
    private static boolean confirmationOnly(JsonNode choices) {
        if (choices.size() == 0) return false;
        for (var choice : choices)
            if (!CONFIRMATION_CHOICE.matcher(choice.asString("")).matches()) return false;
        return true;
    }

    private Result question(String prompt, String mode, List<String> labels) {
        return new Result(
                List.of(json.valueToTree(questionBlock(prompt, mode, labels))), List.of(), prompt);
    }

    private static Map<String, Object> questionBlock(
            String prompt, String mode, List<String> labels) {
        var choices = new ArrayList<Map<String, String>>();
        for (var label : labels)
            choices.add(Map.of("id", Integer.toString(choices.size() + 1), "label", label));
        return Map.of(
                "type", ReplyBlock.QUESTION.type,
                "text", prompt,
                "mode", mode,
                "choices", choices,
                "allowFreeText", true);
    }

    public static final String ADD_AGREED_ITINERARY = "Adicionar o roteiro combinado";
    public static final String PLAN_ACTIVITIES = "Planejar as atividades agora";
    public static final String DEFER_ITINERARY = "Agora não";

    static final String ADD_AGREED_ITINERARY_ID = "add-agreed-itinerary";
    static final String PLAN_ACTIVITIES_ID = "plan-activities";
    static final String DEFER_ITINERARY_ID = "defer-itinerary";

    static Map<String, Object> itineraryOffer(boolean agreed, SupportedLocale locale) {
        return Map.of(
                "type", ReplyBlock.QUESTION.type,
                "text", agreed
                        ? text(locale, "Quer que eu adicione ao roteiro as atividades que combinamos?",
                                "Would you like me to add the activities we agreed on to the itinerary?")
                        : text(locale, "Quer planejar as atividades da viagem agora?", "Would you like to plan the trip activities now?"),
                "mode", "single",
                "choices", List.of(
                        Map.of(
                                "id", agreed ? ADD_AGREED_ITINERARY_ID : PLAN_ACTIVITIES_ID,
                                "label", agreed ? text(locale, ADD_AGREED_ITINERARY, "Add the agreed itinerary")
                                        : text(locale, PLAN_ACTIVITIES, "Plan activities now")),
                        Map.of("id", DEFER_ITINERARY_ID, "label", text(locale, DEFER_ITINERARY, "Not now"))),
                "allowFreeText", true);
    }

    /**
     * The result with a sources block listing the distinct pages the turn's web searches cited and
     * their search suggestions for the live reply, when they returned either. A clarification
     * states no searched facts, so it carries none.
     */
    private Result withSources(PlanningTurn turn, Result result) {
        if (result == turn.clarification) return result;
        var titles = new HashSet<String>();
        var sources =
                turn.searches.stream()
                        .flatMap(search -> search.sources().stream())
                        .filter(source -> titles.add(source.title()))
                        .limit(AiProvider.SEARCH_SOURCES)
                        .toList();
        var suggestions =
                turn.searches.stream()
                        .map(AiProvider.Search::suggestions)
                        .filter(html -> !html.isBlank())
                        .toList();
        if (sources.isEmpty() && suggestions.isEmpty()) return result;
        var block = new LinkedHashMap<String, Object>();
        block.put("type", ReplyBlock.SOURCES.type);
        block.put("sources", sources);
        if (!suggestions.isEmpty()) block.put(SEARCH_SUGGESTIONS, suggestions);
        var blocks = new ArrayList<>(result.blocks());
        blocks.add(json.valueToTree(block));
        return new Result(blocks, result.proposals(), result.answer());
    }

    private static Result withFollowUp(PlanningTurn turn, Result result) {
        if (!turn.extraQuestion || result.proposals().isEmpty()) return result;
        return new Result(result.blocks(), result.proposals(), result.answer(), true);
    }

    /** Sources block field shown only in the live reply; the provider's terms bar storing it. */
    public static final String SEARCH_SUGGESTIONS = "searchSuggestions";

    private static Iterable<JsonNode> array(JsonNode n, String key, int min, int max) {
        var a = n.required(key);
        if (!a.isArray() || a.size() < min || a.size() > max) throw new IllegalArgumentException();
        return a;
    }

    private static String label(JsonNode n) {
        if (!n.isString() || n.asString().isBlank() || n.asString().length() > 500)
            throw new IllegalArgumentException();
        return n.asString();
    }

    private static Result clarify(SupportedLocale locale) {
        return new Result(List.of(), List.of(), text(locale,
                "Não consegui validar os dados para este pedido. Você pode tentar novamente.",
                "I couldn’t verify the details for this request. You can try again."));
    }
}
