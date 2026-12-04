package com.poente.api.assistant.application.port;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.poente.api.assistant.application.AtlasActions.Preview;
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

    List<JsonNode> complete(
            AuthPrincipal principal,
            UUID conversation,
            long turn,
            String answer,
            List<JsonNode> blocks,
            List<Preview> proposals);

    Outcome decide(AuthPrincipal principal, UUID proposal, Decision decision, boolean dedicated);

    List<JsonNode> blocks(UUID owner, UUID conversation, long turn);
}
