package com.poente.api.assistant.infrastructure.web;

import com.poente.api.assistant.application.AtlasChat;
import com.poente.api.assistant.application.AtlasProgress;
import com.poente.api.assistant.application.AtlasSnapshot;
import com.poente.api.assistant.application.AtlasUsageReport;
import com.poente.api.assistant.application.ReplyBlock;
import com.poente.api.assistant.application.port.AiMode;
import com.poente.api.assistant.application.port.AiProvider;
import com.poente.api.assistant.application.port.ConversationRepository;
import com.poente.api.assistant.application.port.ProposalRepository;
import com.poente.api.assistant.domain.*;
import com.poente.api.shared.security.AuthPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/assistant/conversations")
@Tag(name = "Atlas", description = "Private travel planning conversations")
public class AtlasController {
    private final ConversationRepository store;
    private final AtlasChat chat;
    private final ObjectMapper json;
    private final ProposalRepository proposals;
    private final AtlasSnapshot snapshot;
    private final AtlasUsageReport usage;
    private final AiProvider ai;

    public AtlasController(
            ConversationRepository store,
            AtlasChat chat,
            ObjectMapper json,
            ProposalRepository proposals,
            AtlasSnapshot snapshot,
            AtlasUsageReport usage,
            AiProvider ai) {
        this.ai = ai;
        this.store = store;
        this.usage = usage;
        this.snapshot = snapshot;
        this.chat = chat;
        this.proposals = proposals;
        this.json = json;
    }

    public record Start(UUID tripId) {}

    public record Choice(long turnId, @NotEmpty @Size(max = 8) List<@NotBlank String> ids) {}

    /** {@code mode} is fast (default) or deep; deep runs as fast when it has no models. */
    public record Send(
            @NotNull UUID clientMessageId,
            @Size(max = 4000) String text,
            @Valid Choice choice,
            AtlasSnapshot.Focus focus,
            @Pattern(regexp = "fast|deep") String mode) {}

    public record Modes(List<String> modes) {}

    @GetMapping("/modes")
    @Operation(
            summary = "List the reply modes this server can run",
            description = "fast is always listed; deep only when its models are configured.")
    public Modes modes() {
        return new Modes(ai.supports(AiMode.DEEP) ? List.of("fast", "deep") : List.of("fast"));
    }

    private String travelerMessage(UUID owner, UUID conversation, Send send) {
        if (send.choice() == null) {
            if (send.text() == null || send.text().isBlank()) throw new IllegalArgumentException();
            return send.text();
        }
        var choice = send.choice();
        if (new HashSet<>(choice.ids()).size() != choice.ids().size())
            throw new IllegalArgumentException();
        var labelById = new HashMap<String, String>();
        for (var block : proposals.blocks(owner, conversation, choice.turnId())) {
            if (block.path("mode").asString("").equals("single") && choice.ids().size() != 1)
                throw new IllegalArgumentException();
            boolean question = block.path("type").asString("").equals(ReplyBlock.QUESTION.type);
            for (var option : block.path(question ? "choices" : "options")) {
                String id = option.path(question ? "id" : "placeId").asString();
                if (choice.ids().contains(id))
                    labelById.put(id, option.path(question ? "label" : "displayName").asString());
            }
        }
        if (labelById.size() != choice.ids().size()) throw new IllegalArgumentException();
        // Each label follows its ID, in the order the traveler sent them.
        var labels = choice.ids().stream().map(labelById::get).toList();
        return choiceMessage(choice.turnId(), choice.ids(), labels, send.text());
    }

    /**
     * The traveler message stored for picked choices; the live evaluation sends the same text.
     */
    public static String choiceMessage(
            long turnId, List<String> ids, List<String> labels, String text) {
        return "Escolha do turno "
                + turnId
                + " "
                + ids
                + ": "
                + String.join(", ", labels)
                + (text == null ? "" : " — " + text);
    }

    public record Cursor(long compactedUntilMessageId) {}

    @GetMapping("/active")
    @Operation(summary = "Resume the active conversation in a scope")
    public ResponseEntity<Conversation> active(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(required = false) UUID tripId) {
        return store.active(principal.userId(), tripId)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Archive the previous conversation and start a new one")
    public Conversation create(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestBody(required = false) Start start) {
        return store.create(principal.userId(), start == null ? null : start.tripId());
    }

    @GetMapping
    @Operation(
            summary = "List the archived conversations of a scope",
            description =
                    """
                    Lists archived conversations that have at least one message, most recently updated
                    first. The active conversation is read with /active instead. preview is the first
                    traveler message, cut to 200 characters; messageCount counts every turn. Archived
                    conversations are read-only: sending to them or deciding their proposals returns 409.
                    A foreign or unknown tripId returns 404.
                    """)
    public ConversationRepository.Page<ConversationRepository.ArchivedConversation> list(
            @AuthenticationPrincipal AuthPrincipal principal,
            @RequestParam(required = false) UUID tripId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return store.archived(
                principal.userId(), tripId, Math.max(0, page), Math.clamp(size, 1, 200));
    }

    @GetMapping("/{id}/messages")
    @Operation(summary = "Read conversation turns newest first")
    public ConversationRepository.History history(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return store.history(principal.userId(), id, Math.max(0, page), Math.clamp(size, 1, 200));
    }

    @PostMapping("/{id}/compact")
    @Operation(summary = "Compact older turns and return the current history marker")
    public Cursor compact(@AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return new Cursor(chat.compact(principal.userId(), id).compactedUntilMessageId());
    }

    @GetMapping("/{id}/usage")
    @Operation(
            summary = "Show the models, tokens, latency and estimated cost of a conversation",
            description =
                    """
                    totals sums every recorded provider call; turns lists them newest first, one entry per
                    turn or per manual compaction (messageId and status null). Each operation is one call:
                    CLASSIFY, PLAN, SEARCH, REPLY or COMPACT, with input, output and reasoning tokens (null
                    when the provider sent none), latencyMs and web searches. failure is a category only:
                    TRUNCATED, TIMEOUT, PROVIDER or INVALID_PLAN; a completed turn can carry INVALID_PLAN
                    or a failed search. estimatedCostUsd is an estimate from configured, dated rates, not
                    an invoice, and is null when a call has no rate. Foreign or unknown conversations
                    return 404.
                    """)
    public AtlasUsageReport.ConversationUsage usage(
            @AuthenticationPrincipal AuthPrincipal principal, @PathVariable UUID id) {
        return usage.report(principal.userId(), id);
    }

    @PostMapping(value = "/{id}/messages", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(
            summary = "Stream a reply or replay a previously submitted turn",
            description =
                    """
                    Each SSE data payload is JSON. accepted contains id and status, delta contains text,
                    and done contains id, persisted text and typed blocks (question, options, proposal, sources).
                    status reports work before text streams: step (memory, understanding, thinking, trip, places, web, writing)
                    and an optional detail with the search it runs; clients ignore unknown steps.
                    An optional mode (fast or deep) picks the models for the turn; see GET /modes.
                    A sources block lists the pages a web search cited; its searchSuggestions HTML comes only in a live done.
                    error carries ATLAS_GENERATION_FAILED.
                    Replaying a pending clientMessageId returns accepted only; consult history for completion.
                    Retry a failed turn explicitly with a new clientMessageId. An optional focus {date, activityId}
                    names the trip day or activity the traveler asked from; it is live context for that turn only.
                    Before streaming, invalid input
                    returns 400, unknown or foreign resources 404, and conflicting operations 409.
                    """)
    public void send(
            @AuthenticationPrincipal AuthPrincipal principal,
            @PathVariable UUID id,
            @Valid @RequestBody Send send,
            HttpServletResponse response)
            throws IOException {
        var reservation =
                store.reserve(
                        principal.userId(),
                        id,
                        send.clientMessageId(),
                        travelerMessage(principal.userId(), id, send));
        // Only a new turn reads the focus; a replay answers from what was stored.
        if (reservation.fresh() && send.focus() != null) {
            try {
                snapshot.check(
                        principal.userId(),
                        store.owned(principal.userId(), id, false).tripId(),
                        send.focus());
            } catch (RuntimeException invalid) {
                store.finish(reservation.turn().id(), null);
                throw invalid;
            }
        }
        response.setContentType("text/event-stream;charset=UTF-8");
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("X-Accel-Buffering", "no");
        var stream = new Events(response, json);
        var turn = reservation.turn();
        stream.emit("accepted", Map.of("id", turn.id(), "status", turn.status()));
        if (!reservation.fresh()) {
            if (turn.status().equals("completed"))
                stream.emit(
                        "done",
                        Map.of(
                                "id",
                                turn.id(),
                                "text",
                                turn.answer(),
                                "blocks",
                                proposals.blocks(principal.userId(), id, turn.id())));
            if (turn.status().equals("failed"))
                stream.emit("error", Map.of("code", "ATLAS_GENERATION_FAILED"));
            return;
        }
        var mode =
                "deep".equals(send.mode()) && ai.supports(AiMode.DEEP) ? AiMode.DEEP : AiMode.FAST;
        try {
            var answer =
                    AiMode.using(
                            mode,
                            () ->
                                    chat.reply(
                                            principal,
                                            id,
                                            turn,
                                            send.focus(),
                                            stream::delta,
                                            stream::status));
            stream.emit(
                    "done",
                    Map.of("id", turn.id(), "text", answer.text(), "blocks", answer.blocks()));
        } catch (RuntimeException failure) {
            stream.emit("error", Map.of("code", "ATLAS_GENERATION_FAILED"));
        }
    }

    private static class Events {
        private final HttpServletResponse response;
        private final ObjectMapper json;
        private boolean disconnected;

        Events(HttpServletResponse response, ObjectMapper json) {
            this.response = response;
            this.json = json;
        }

        void delta(String chunk) {
            emit("delta", Map.of("text", chunk));
        }

        void status(AtlasProgress.Step step, String detail) {
            emit(
                    "status",
                    detail == null
                            ? Map.of("step", step.code())
                            : Map.of("step", step.code(), "detail", detail));
        }

        void emit(String event, Object data) {
            if (disconnected) return;
            try {
                var out = response.getOutputStream();
                out.write(
                        ("event: " + event + "\ndata: " + json.writeValueAsString(data) + "\n\n")
                                .getBytes(StandardCharsets.UTF_8));
                response.flushBuffer();
            } catch (IOException ex) {
                disconnected = true;
            }
        }
    }
}
