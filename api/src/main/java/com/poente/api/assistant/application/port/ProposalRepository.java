package com.poente.api.assistant.application.port;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.poente.api.assistant.application.AtlasActions.Preview;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.*;
import tools.jackson.databind.JsonNode;

public interface ProposalRepository {
    /** {@code tripId} names the trip a confirmed {@code createTrip} item created. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    record Item(UUID id, String status, Preview preview, UUID tripId) {
        /** Wire values of {@code status}; web/ reads them as they are. */
        public static final String PENDING = "pending";

        public static final String CONFIRMED = "confirmed";
        public static final String REJECTED = "rejected";
        public static final String UNAVAILABLE = "unavailable";
        /** A trip draft replaced by a newer one in the same conversation. */
        public static final String SUPERSEDED = "superseded";

        public Item(UUID id, String status, Preview preview) {
            this(id, status, preview, null);
        }
    }

    record Card(String type, UUID id, int revision, List<Item> items) {}

    record Decision(
            UUID decisionId,
            int revision,
            String action,
            List<UUID> itemIds,
            boolean acceptOverlaps) {}

    record Outcome(boolean stale, Object result) {}

    default List<JsonNode> complete(
            AuthPrincipal principal,
            UUID conversation,
            long turn,
            String answer,
            List<JsonNode> blocks,
            List<Preview> proposals) {
        return complete(principal, conversation, turn, answer, blocks, proposals, null);
    }

    List<JsonNode> complete(
            AuthPrincipal principal,
            UUID conversation,
            long turn,
            String answer,
            List<JsonNode> blocks,
            List<Preview> proposals,
            SupportedLocale locale);

    /** A proposal card read under its row lock, with the message and conversation it belongs to. */
    record Locked(UUID conversation, long message, int revision, List<Item> items) {}

    /**
     * Serializes the owner's decisions, then returns the response stored for {@code decisionId};
     * the same id with a different {@code request} fails with CONFLICT.
     */
    Optional<JsonNode> lockDecision(UUID owner, UUID decisionId, String request);

    /** Locks the proposal and its conversation; fails with NOT_FOUND unless the owner holds it. */
    Locked lockProposal(UUID owner, UUID proposal);

    /** Fails with NOT_FOUND unless the owner holds the trip. */
    void lockTrip(UUID owner, UUID trip);

    /** Locks the owner's user row and, when present, the profile row. */
    void lockUser(UUID owner);

    void saveCard(Card card, long message);

    void recordDecision(UUID owner, UUID decisionId, UUID proposal, String request, Object response);

    record DecisionReceipt(Card card, SupportedLocale locale) {}

    Optional<DecisionReceipt> decisionReceipt(UUID owner, UUID conversation, UUID decisionId);

    /** A deleteTrip preview with the trip's conversation and message counts; others unchanged. */
    Preview deletionImpact(UUID owner, UUID trip, Preview preview);

    List<JsonNode> blocks(UUID owner, UUID conversation, long turn);

    /** The options block of each of the owned {@code turns} that showed cards, by turn ID. */
    Map<Long, JsonNode> discoveryBlocks(UUID owner, UUID conversation, List<Long> turns);
}
