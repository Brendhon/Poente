package com.poente.api.assistant.application;

import static com.poente.api.assistant.domain.ConversationFailure.Reason.*;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.assistant.application.port.ConversationRepository;
import com.poente.api.assistant.application.port.ProposalRepository;
import com.poente.api.assistant.application.port.ProposalRepository.*;
import com.poente.api.assistant.domain.ConversationFailure;
import com.poente.api.auth.domain.UserProfileValidationException;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.ActivityNotFoundException;
import com.poente.api.trips.domain.InvalidActivityException;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.InvalidTripExpenseException;
import com.poente.api.trips.domain.SavedTravelerNotFoundException;
import com.poente.api.trips.domain.TravelerNotFoundException;
import com.poente.api.trips.domain.TripDatesConflictWithActivitiesException;
import com.poente.api.trips.domain.TripExpenseNotFoundException;
import com.poente.api.trips.domain.TripNotFoundException;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.ObjectNode;

/** Confirms or rejects proposal items; the store only reads, locks and writes. */
@Service
public class AtlasDecisions {
    private final ProposalRepository proposals;
    private final ConversationRepository conversations;
    private final AtlasActions actions;
    private final ObjectMapper json;
    private final AtlasLanguage language;

    public AtlasDecisions(
            ProposalRepository proposals,
            ConversationRepository conversations,
            AtlasActions actions,
            ObjectMapper json, AtlasLanguage language) {
        this.proposals = proposals;
        this.conversations = conversations;
        this.actions = actions;
        this.json = json;
        this.language = language;
    }

    /** Failures that make an item unavailable at confirmation instead of failing the decision. */
    private static final List<Class<? extends RuntimeException>> UNAVAILABLE =
            List.of(
                    ActivityNotFoundException.class,
                    TripDatesConflictWithActivitiesException.class,
                    InvalidActivityException.class,
                    TripExpenseNotFoundException.class,
                    InvalidTripExpenseException.class,
                    TravelerNotFoundException.class,
                    SavedTravelerNotFoundException.class,
                    TripNotFoundException.class,
                    InvalidTripException.class,
                    UserProfileValidationException.class);

    private static boolean unavailable(RuntimeException failure) {
        return UNAVAILABLE.stream().anyMatch(type -> type.isInstance(failure));
    }

    /**
     * Locks in a fixed order (decision, proposal and conversation, trip, user, profile) so
     * concurrent decisions of one owner cannot deadlock; keep it when adding a lock.
     */
    @Transactional
    public Outcome decide(AuthPrincipal p, UUID id, Decision d, boolean dedicated) {
        if (d.decisionId() == null
                || d.itemIds() == null
                || d.itemIds().isEmpty()
                || new HashSet<>(d.itemIds()).size() != d.itemIds().size()
                || !Set.of("confirm", "reject").contains(Objects.toString(d.action(), "")))
            throw new IllegalArgumentException("Invalid decision");
        // The replay check compares these bytes with the stored request.
        String request = json.writeValueAsString(List.of(id, d, dedicated));
        var prior = proposals.lockDecision(p.userId(), d.decisionId(), request);
        if (prior.isPresent()) return new Outcome(false, prior.get());
        var s = proposals.lockProposal(p.userId(), id);
        var c = conversations.owned(p.userId(), s.conversation(), false);
        if (c.archived()) throw new ConversationFailure(CONFLICT);
        var items = new ArrayList<>(s.items());
        if (d.revision() != s.revision())
            return new Outcome(true, new Card(ReplyBlock.PROPOSAL.type, id, s.revision(), items));
        var selection = items.stream().filter(i -> d.itemIds().contains(i.id())).toList();
        if (selection.size() != d.itemIds().size()
                || selection.stream().anyMatch(i -> !i.status().equals(Item.PENDING)))
            throw new ConversationFailure(CONFLICT);
        boolean deleting =
                selection.stream()
                        .anyMatch(i -> i.preview().command().action() == Capability.deleteTrip);
        boolean confirm = d.action().equals("confirm");
        if (dedicated != (deleting && confirm) || deleting && selection.size() != 1)
            throw new ConversationFailure(CONFLICT);
        if (c.tripId() != null) proposals.lockTrip(p.userId(), c.tripId());
        proposals.lockUser(p.userId());
        if (confirm
                && c.tripId() != null
                && selection.stream()
                        .anyMatch(i -> i.preview().command().action() == Capability.createTrip)) {
            items.replaceAll(
                    i -> selection.contains(i) ? new Item(i.id(), Item.UNAVAILABLE, i.preview()) : i);
            var card = new Card(ReplyBlock.PROPOSAL.type, id, s.revision() + 1, items);
            proposals.saveCard(card, s.message());
            return new Outcome(true, card);
        }
        var moveSelection = selection.stream()
                .filter(i -> i.preview().command().action() == Capability.moveActivities)
                .toList();
        var movePreviews = new LinkedHashMap<String, Preview>();
        boolean stale = false;
        try {
            if (confirm && !moveSelection.isEmpty()) movePreviews = movePreviews(p, c.tripId(), moveSelection);
            if (confirm)
                for (var i : selection) {
                    boolean isMove = i.preview().command().action() == Capability.moveActivities;
                    var refreshed =
                            isMove
                                    ? moveItem(movePreviews.get(i.preview().command().moveDays()), i.id())
                                    : proposals.deletionImpact(
                                            p.userId(),
                                            c.tripId(),
                                            actions.preview(p, c.tripId(), i.preview().command()));
                    if (!json.readTree(json.writeValueAsBytes(refreshed))
                            .equals(json.valueToTree(i.preview()))) {
                        items.set(items.indexOf(i), new Item(i.id(), Item.PENDING, refreshed));
                        stale = true;
                    }
                }
        } catch (RuntimeException failure) {
            if (!unavailable(failure)) throw failure;
            for (var item : selection) {
                try {
                    actions.preview(p, c.tripId(), item.preview().command());
                } catch (RuntimeException invalid) {
                    if (!unavailable(invalid)) throw invalid;
                    items.replaceAll(
                            existing ->
                                    existing.id().equals(item.id())
                                            ? new Item(item.id(), Item.UNAVAILABLE, item.preview())
                                            : existing);
                }
            }
            stale = true;
        }
        if (!stale && confirm && !moveSelection.isEmpty())
            actions.applyMoves(
                    p, c.tripId(), List.copyOf(movePreviews.values()), d.acceptOverlaps());
        var additions = selection.stream().map(Item::preview)
                .filter(item -> item.command().action() == Capability.addTraveler
                        || item.command().action() == Capability.reuseTraveler)
                .toList();
        if (confirm && !stale && !additions.isEmpty()) {
            actions.validateTravelerBatch(p, c.tripId(), additions);
        }
        var reused = additions.stream()
                .filter(item -> item.command().action() == Capability.reuseTraveler).toList();
        if (confirm && !stale && !reused.isEmpty()) {
            int capacity = reused.getFirst().after().path("remainingTravelerCapacity").asInt();
            if (reused.size() > capacity) throw new IllegalArgumentException("Select only the available traveler slots");
            actions.applyTravelerReuse(p, c.tripId(), reused);
        }
        if (!stale)
            for (var i : selection) {
                UUID created = null;
                var action = i.preview().command().action();
                if (confirm
                        && action != Capability.moveActivities
                        && action != Capability.reuseTraveler) {
                    created = actions.apply(p, c.tripId(), i.preview());
                    if (created != null) {
                        conversations.linkCreatedTrip(p.userId(), c.id(), created);
                        SupportedLocale locale = conversations.replyLocale(p.userId(), c.id(), s.message())
                                .orElseGet(() -> language.account(p.userId()));
                        conversations.appendItineraryOffer(
                                c.id(),
                                json.valueToTree(
                                        AtlasPlanner.itineraryOffer(
                                                i.preview().command().agreesItinerary(), locale)), locale);
                    }
                }
                items.set(
                        items.indexOf(i),
                        new Item(
                                i.id(), confirm ? Item.CONFIRMED : Item.REJECTED, i.preview(), created));
            }
        if (confirm && !stale && !additions.isEmpty()) {
            int newSlotsUsed = (int) additions.stream()
                    .filter(item -> item.command().takesNewSlot())
                    .count();
            int baseCapacity = additions.getFirst().after().path("remainingTravelerCapacity").asInt();
            int remaining = Math.max(0, baseCapacity - newSlotsUsed);
            items.replaceAll(item -> {
                var action = item.preview().command().action();
                if (!item.status().equals(Item.PENDING)
                        || (action != Capability.reuseTraveler && action != Capability.addTraveler)
                        || !item.preview().after().has("remainingTravelerCapacity")) {
                    return item;
                }
                var preview = item.preview();
                var after = (ObjectNode) preview.after().deepCopy();
                after.put("remainingTravelerCapacity", remaining);
                return new Item(item.id(), item.status(), new Preview(preview.command(), preview.before(), after));
            });
        }
        var card = new Card(ReplyBlock.PROPOSAL.type, id, s.revision() + 1, items);
        if (!deleting || !confirm || stale) {
            proposals.saveCard(card, s.message());
        }
        if (stale) return new Outcome(true, card);
        Object result = deleting && confirm ? Map.of("id", id, "status", Item.CONFIRMED) : card;
        proposals.recordDecision(p.userId(), d.decisionId(), id, request, result);
        return new Outcome(false, result);
    }

    /**
     * The selected move items previewed again together, one move per date pair, as a swap of two
     * days holds one move each way; keyed by {@link Command#moveDays}.
     */
    private LinkedHashMap<String, Preview> movePreviews(
            AuthPrincipal p, UUID trip, List<Item> selection) {
        var groups = new LinkedHashMap<String, ObjectNode>();
        for (var item : selection) {
            var args =
                    groups.computeIfAbsent(
                            item.preview().command().moveDays(),
                            pair -> {
                                var copy = item.preview().command().args().deepCopy();
                                copy.putArray("activityIds");
                                return copy;
                            });
            ((ArrayNode) args.get("activityIds"))
                    .add(item.id().toString());
        }
        var previews =
                actions.previewMoves(
                        p,
                        trip,
                        groups.values().stream()
                                .map(args -> new Command(Capability.moveActivities, args))
                                .toList());
        var result = new LinkedHashMap<String, Preview>();
        for (var preview : previews) result.put(preview.command().moveDays(), preview);
        return result;
    }

    /** One activity's item cut from a moveActivities preview that moves several. */
    public static Preview moveItem(Preview group, UUID activityId) {
        var args = group.command().args().deepCopy();
        args.set("activityIds", JsonNodeFactory.instance.arrayNode().add(activityId.toString()));
        var after = (ObjectNode) group.after().deepCopy();
        var conflicts = JsonNodeFactory.instance.arrayNode();
        for (var entry : after.required("schedule")) {
            if (entry.required("id").asString().equals(activityId.toString()))
                conflicts.addAll(
                        (ArrayNode) entry.required("conflicts"));
        }
        after.remove("schedule");
        after.set("conflicts", conflicts);
        for (var activity : group.before().required("activities")) {
            if (activity.required("id").asString().equals(activityId.toString())) {
                var before = (ObjectNode) activity.deepCopy();
                before.retain("id", "title", "startDate", "endDate", "startTime", "endTime");
                return new Preview(new Command(Capability.moveActivities, args), before, after);
            }
        }
        throw new IllegalArgumentException();
    }
}
