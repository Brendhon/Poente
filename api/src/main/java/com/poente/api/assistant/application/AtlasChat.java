package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasLanguage.text;

import com.poente.api.assistant.application.port.*;
import com.poente.api.assistant.application.port.ProposalRepository.DecisionReceipt;
import com.poente.api.assistant.application.port.ProposalRepository.Item;
import com.poente.api.assistant.domain.*;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.application.TripCalendar;
import java.time.Instant;
import java.time.format.TextStyle;
import java.util.*;
import java.util.function.Consumer;
import java.util.function.ToIntFunction;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

@Service
public class AtlasChat {
    private static final Logger log = LoggerFactory.getLogger(AtlasChat.class);
    private final ConversationRepository store;
    private final AiProvider ai;
    private final AtlasPlanner planner;
    private final ProposalRepository proposals;
    private final AtlasSnapshot snapshot;
    private final AtlasMeter meter;
    private final TripCalendar calendar;
    private final AtlasLanguage language;
    private final int maxTurns, historyTokens;

    public AtlasChat(
            ConversationRepository store,
            AiProvider ai,
            AtlasSnapshot snapshot,
            AtlasPlanner planner,
            ProposalRepository proposals,
            AtlasMeter meter,
            TripCalendar calendar,
            AtlasLanguage language,
            @Value("${app.atlas.compact-turns:8}") int maxTurns,
            @Value("${app.atlas.history-tokens:3000}") int historyTokens) {
        if (maxTurns < 4 || maxTurns > 32 || historyTokens < 256 || historyTokens > 16000)
            throw new IllegalArgumentException("Invalid Atlas history limits");
        this.store = store;
        this.ai = ai;
        this.planner = planner;
        this.proposals = proposals;
        this.snapshot = snapshot;
        this.meter = meter;
        this.calendar = calendar;
        this.language = language;
        this.maxTurns = maxTurns;
        this.historyTokens = historyTokens;
    }

    private static AssistantMessage message(AssistantMessage.Role role, String content) {
        return new AssistantMessage(role, content, Instant.now());
    }

    /** Today in the app time zone; without it the model resolves "julho" to a past year. */
    private String today(SupportedLocale locale) {
        var day = calendar.resolve(null);
        return "hoje="
                + day
                + " ("
                + day.getDayOfWeek().getDisplayName(TextStyle.FULL, Locale.forLanguageTag(locale.code()))
                + ")\n";
    }

    /**
     * What the model reads as the Atlas reply of each turn: a cards turn's text is only an intro,
     * so the cards it showed follow it.
     */
    private Map<Long, String> modelAnswers(UUID owner, UUID id, List<Turn> turns) {
        return modelAnswers(turns, proposals.discoveryBlocks(owner, id, turns.stream().map(Turn::id).toList()));
    }

    private static Map<Long, String> modelAnswers(List<Turn> turns, Map<Long, JsonNode> shown) {
        var answers = new HashMap<Long, String>();
        for (var t : turns) {
            var cards = shown.get(t.id());
            answers.put(t.id(), cards == null ? t.answer() : t.answer() + "\n\n" + shownCards(cards));
        }
        return answers;
    }

    /** Compacts on the traveler's request, recording the call as usage without a turn. */
    public ConversationRepository.Memory compact(UUID owner, UUID id) {
        meter.start();
        try {
            return compactHistory(owner, id, true, AtlasProgress.NONE, language.account(owner));
        } finally {
            recordUsage(id, null);
        }
    }

    /** Stores what the provider calls since {@link AtlasMeter#start()} consumed. */
    private void recordUsage(UUID id, Long turn) {
        var calls = meter.drain();
        if (calls.isEmpty()) return;
        try {
            store.recordUsage(id, turn, calls);
        } catch (RuntimeException failure) {
            // Usage is a report; losing it must not change the outcome the traveler sees.
            log.warn("Atlas usage not recorded error={}", failure.getClass().getSimpleName());
        }
    }

    /**
     * A failed or already-running automatic compaction must not fail the turn: it keeps the previous
     * memory, the reply reads the newest turns after it, and the next turn retries.
     */
    private ConversationRepository.Memory compactHistory(
            UUID owner, UUID id, boolean manual, AtlasProgress progress, SupportedLocale locale) {
        var memory = store.memory(owner, id);
        var turns = store.recent(id, memory.compactedUntilMessageId(), maxTurns + 1);
        var answers = modelAnswers(owner, id, turns);
        ToIntFunction<Turn> length = t -> t.question().length() + answers.get(t.id()).length();
        int chars = turns.stream().mapToInt(length).sum();
        if (!manual && turns.size() < maxTurns && chars <= historyTokens * 3) return memory;
        int cut = 0;
        while (cut < turns.size() && (turns.size() - cut > 3 || chars > historyTokens * 3)) {
            chars -= length.applyAsInt(turns.get(cut++));
        }
        if (cut == 0) return memory;
        var data = new StringBuilder(memory.compactedSummary());
        for (var t : turns.subList(0, cut)) {
            if (!t.question().isEmpty()) data.append("\nViajante: ").append(t.question());
            data.append("\nAtlas: ").append(answers.get(t.id()));
        }
        long until = turns.get(cut - 1).id();
        UUID lease = UUID.randomUUID();
        if (!store.claimCompaction(owner, id, memory.compactedUntilMessageId(), lease, manual)) {
            var latest = store.memory(owner, id);
            if (latest.compactedUntilMessageId() != memory.compactedUntilMessageId()) return latest;
            if (!manual) return memory;
            throw new ConversationFailure(ConversationFailure.Reason.CONFLICT);
        }
        try {
            progress.report(AtlasProgress.Step.MEMORY, null);
            String summary =
                    ai.streamReply(
                            AiProvider.Operation.COMPACT,
                            AtlasPrompts.localized(AtlasPrompts.COMPACT, locale),
                            List.of(message(AssistantMessage.Role.USER, data.toString())),
                            1536,
                            s -> {});
            store.updateMemory(owner, id, lease, until, summary);
        } catch (RuntimeException failure) {
            store.releaseCompaction(id, lease);
            if (manual) throw failure;
            log.warn("Atlas compaction skipped error={}", failure.getClass().getSimpleName());
            return memory;
        }
        return store.memory(owner, id);
    }

    public static final String MORE_OPTIONS_ID = "more-options";
    public static final String MORE_OPTIONS_LABEL = "Ver outras opções";

    private static final Pattern MORE_OPTIONS_CHAIN =
            Pattern.compile(
                    "^Escolha do turno (\\d+) \\[" + Pattern.quote(MORE_OPTIONS_ID) + "\\]:.*",
                    Pattern.DOTALL);

    /** Choice IDs the traveler picked from one block of turn {@code turnId}. */
    public record Choice(long turnId, List<String> ids) {}

    /** Structured intent extracted when a choice targets an {@code options} deck block. */
    public record OptionsChoice(
            boolean moreOptions,
            String mode,
            List<String> pickedPlaceIds,
            Set<String> excludedPlaceIds,
            long sourceTurnId) {
        public OptionsChoice(
                boolean moreOptions,
                String mode,
                List<String> pickedPlaceIds,
                Set<String> excludedPlaceIds) {
            this(moreOptions, mode, pickedPlaceIds, excludedPlaceIds, 0L);
        }
    }

    public static final String REFRESH_LODGING_ID = "refresh-lodging";
    private static final String LODGING_CHOICE = "lodging";

    public record TravelerMessage(
            String text, String singleChoiceId, OptionsChoice optionsChoice, Long sourceTurn, String typedText) {
        public TravelerMessage(String text, String singleChoiceId, OptionsChoice optionsChoice) {
            this(text, singleChoiceId, optionsChoice, null, text);
        }
    }

    static String canonicalPlaceId(String id) {
        String stripped = id == null ? "" : id.strip();
        return stripped.startsWith("places/") ? stripped.substring("places/".length()) : stripped;
    }

    /** Resolves stored labels from a single block because the choice payload has no block ID. */
    public TravelerMessage travelerMessage(UUID owner, UUID conversation, String text, Choice choice) {
        if (choice == null) {
            if (text == null || text.isBlank()) throw new IllegalArgumentException();
            return new TravelerMessage(text, null, null);
        }
        var picked = new HashSet<>(choice.ids());
        if (picked.isEmpty() || picked.size() != choice.ids().size())
            throw new IllegalArgumentException();
        var blocks = proposals.blocks(owner, conversation, choice.turnId());
        if (choice.ids().size() == 1 && MORE_OPTIONS_ID.equals(choice.ids().getFirst())) {
            OptionsChoice more = null;
            for (var block : blocks) {
                if (!block.path("type").asString("").equals(ReplyBlock.OPTIONS.type)) continue;
                var options = block.path("options");
                if (options.isEmpty()) continue;
                if (more != null) throw new IllegalArgumentException();
                var excluded = new LinkedHashSet<String>();
                for (var option : options) {
                    String pid = canonicalPlaceId(option.path("placeId").asString(""));
                    if (!pid.isEmpty()) excluded.add(pid);
                }
                if (excluded.isEmpty()) throw new IllegalArgumentException();
                more =
                        new OptionsChoice(
                                true,
                                block.path("mode").asString("multi"),
                                List.of(),
                                Set.copyOf(excluded),
                                choice.turnId());
            }
            if (more == null) throw new IllegalArgumentException();
            return new TravelerMessage(
                    choiceMessage(choice.turnId(), choice.ids(), List.of(MORE_OPTIONS_LABEL), text),
                    null,
                    more, choice.turnId(), text);
        }
        if (choice.ids().size() == 1) {
            String id = choice.ids().getFirst();
            for (var block : blocks) {
                if (!ReplyBlock.LODGING.type.equals(block.path("type").asString())) continue;
                var label = id.equals(REFRESH_LODGING_ID)
                        ? (block.path("portuguese").asBoolean(true) ? "Atualizar preços" : "Refresh prices")
                        : block.path("options").valueStream()
                        .filter(offer -> id.equals(offer.path("id").asString())).findFirst()
                        .map(offer -> offer.path("name").asString()).orElse(null);
                if (label != null) return new TravelerMessage(
                        choiceMessage(choice.turnId(), choice.ids(), List.of(label), text), null,
                        new OptionsChoice(false, LODGING_CHOICE, List.of(id), Set.of(), choice.turnId()), choice.turnId(), text);
            }
        }
        Map<String, String> selectedLabels = Map.of();
        String singleChoiceId = null;
        OptionsChoice optionsChoice = null;
        for (var block : blocks) {
            boolean question = block.path("type").asString("").equals(ReplyBlock.QUESTION.type);
            var blockLabels = new HashMap<String, String>();
            for (var option : block.path(question ? "choices" : "options")) {
                String id = option.path(question ? "id" : "placeId").asString();
                if (!picked.contains(id)) continue;
                String label = option.path(question ? "label" : "displayName").asString();
                if (blockLabels.putIfAbsent(id, label) != null) throw new IllegalArgumentException();
            }
            if (blockLabels.isEmpty()) continue;
            if (!selectedLabels.isEmpty() || blockLabels.size() != picked.size())
                throw new IllegalArgumentException();
            if (block.path("mode").asString("").equals("single") && picked.size() != 1)
                throw new IllegalArgumentException();
            selectedLabels = blockLabels;
            if (question && picked.size() == 1) singleChoiceId = choice.ids().getFirst();
            if (!question) {
                optionsChoice =
                        new OptionsChoice(
                                false,
                                block.path("mode").asString("multi"),
                                choice.ids().stream().map(AtlasChat::canonicalPlaceId).toList(),
                                Set.of(),
                                choice.turnId());
            }
        }
        if (selectedLabels.isEmpty()) throw new IllegalArgumentException();
        var labels = choice.ids().stream().map(selectedLabels::get).toList();
        return new TravelerMessage(
                choiceMessage(choice.turnId(), choice.ids(), labels, text),
                singleChoiceId,
                optionsChoice, choice.turnId(), text);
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

    /** DEEP only when asked for and its models are configured; anything else runs FAST. */
    public AiMode mode(String requested) {
        return "deep".equals(requested) && ai.supports(AiMode.DEEP) ? AiMode.DEEP : AiMode.FAST;
    }

    public record Reply(String text, List<JsonNode> blocks) {}

    public DecisionReceipt continuationReceipt(UUID owner, UUID conversation, UUID decisionId) {
        var receipt = proposals.decisionReceipt(owner, conversation, decisionId)
                .orElseThrow(() -> new ConversationFailure(ConversationFailure.Reason.NOT_FOUND));
        var card = receipt.card();
        if (store.owned(owner, conversation, false).archived()
                || card.items().stream().anyMatch(item -> Item.PENDING.equals(item.status()))
                || card.items().stream().noneMatch(item -> Item.CONFIRMED.equals(item.status()))
                || card.items().stream().anyMatch(item -> item.tripId() != null))
            throw new ConversationFailure(ConversationFailure.Reason.CONFLICT);
        return receipt;
    }

    public Reply reply(
            AuthPrincipal principal,
            UUID id,
            Turn turn,
            AtlasSnapshot.Focus focus,
            Consumer<String> delta,
            AtlasProgress progress) {
        return reply(principal, id, turn, focus, delta, progress,
                new TravelerMessage(turn.question(), null, null), null);
    }

    public Reply reply(
            AuthPrincipal principal, UUID id, Turn turn, AtlasSnapshot.Focus focus, Consumer<String> delta,
            AtlasProgress progress, TravelerMessage input, DecisionReceipt receipt) {
        UUID owner = principal.userId();
        meter.start();
        var saved = receipt == null ? List.<Item>of() : receipt.card().items().stream()
                .filter(item -> Item.CONFIRMED.equals(item.status())).toList();
        var streamed = new StringBuilder();
        Consumer<String> publish = receipt == null ? delta : chunk -> {
            streamed.append(chunk);
            delta.accept(chunk);
        };
        try {
            var conversation = store.owned(owner, id, false);
            var optionsChoice = input.optionsChoice();
            var singleChoiceId = input.singleChoiceId();
            boolean hasText = input.typedText() != null && !input.typedText().isBlank();
            boolean defer = AtlasPlanner.DEFER_ITINERARY_ID.equals(singleChoiceId);
            boolean lodgingPick = optionsChoice != null && LODGING_CHOICE.equals(optionsChoice.mode());
            boolean routeByIntent = receipt == null && optionsChoice == null && !defer;
            JsonNode lodgingBlock = null;
            if (lodgingPick) {
                if (conversation.tripId() == null || conversation.archived()) throw new IllegalArgumentException();
                lodgingBlock = proposals.blocks(owner, id, optionsChoice.sourceTurnId()).stream()
                        .filter(node -> ReplyBlock.LODGING.type.equals(node.path("type").asString()))
                        .findFirst().orElseThrow(IllegalArgumentException::new);
            }
            SupportedLocale inherited = receipt != null ? receipt.locale() :
                    !hasText && input.sourceTurn() != null
                            ? store.replyLocale(owner, id, input.sourceTurn()).orElse(null) : null;
            if (inherited == null && !hasText && lodgingBlock != null && lodgingBlock.path("portuguese").isBoolean())
                inherited = lodgingBlock.path("portuguese").asBoolean() ? SupportedLocale.PT_BR : SupportedLocale.EN;
            SupportedLocale fallback = inherited == null ? language.account(owner) : inherited;
            boolean needsContext = hasText || !defer && !lodgingPick;
            var context = needsContext ? snapshot.build(owner, conversation.tripId(), turn.question(), focus) : "";
            var before = needsContext ? store.memory(owner, id) : null;
            var history = before == null ? List.<Turn>of()
                    : store.latest(id, before.compactedUntilMessageId(), maxTurns);
            var shown = history.isEmpty() ? Map.<Long, JsonNode>of()
                    : proposals.discoveryBlocks(owner, id, history.stream().map(Turn::id).toList());
            // Classify before automatic compaction so the summary follows the current reply language.
            AiProvider.Classification classification = null;
            if (receipt == null && (hasText || routeByIntent)) {
                var classificationMessages = modelHistory(history, modelAnswers(history, shown));
                var request = requestContext(context, before, fallback);
                if (AtlasPlanner.PLAN_ACTIVITIES_ID.equals(singleChoiceId))
                    request.append(AtlasPrompts.PLAN_CREATED_TRIP_ACTIVITIES);
                request.append(AtlasPlanner.TRAVELER_MESSAGE).append(turn.question());
                if (input.sourceTurn() != null && hasText)
                    request.append("\nTexto livre enviado junto à escolha:\n").append(input.typedText());
                classificationMessages.add(message(AssistantMessage.Role.USER, request.toString()));
                classification = classify(classificationMessages, progress);
            }
            SupportedLocale locale = classification == null || !hasText ? fallback
                    : SupportedLocale.fromCode(classification.language()).orElse(fallback);
            String acknowledgement = saved.size() == 1
                    ? text(locale, "Salvei a alteração.", "I saved the change.")
                    : text(locale, "Salvei as " + saved.size() + " alterações.", "I saved " + saved.size() + " changes.");
            if (defer) {
                String answer = text(locale, "Tudo bem. Podemos planejar as atividades quando você quiser.",
                        "Sure. We can plan the activities whenever you're ready.");
                var blocks = proposals.complete(principal, id, turn.id(), answer, List.of(), List.of(), locale);
                delta.accept(answer);
                return new Reply(answer, blocks);
            }
            if (lodgingPick) {
                var result = planner.fromLodgingChoice(principal, conversation.tripId(), lodgingBlock,
                        optionsChoice.pickedPlaceIds().getFirst(), locale);
                var blocks = proposals.complete(principal, id, turn.id(), result.answer(), result.blocks(), result.proposals(), locale);
                publish.accept(result.answer());
                return new Reply(result.answer(), blocks);
            }
            if (receipt != null) publish.accept(acknowledgement);
            var memory = compactHistory(owner, id, false, progress, locale);
            if (memory.compactedUntilMessageId() != before.compactedUntilMessageId()) {
                history = store.latest(id, memory.compactedUntilMessageId(), maxTurns);
                shown = proposals.discoveryBlocks(owner, id, history.stream().map(Turn::id).toList());
            }
            var answers = modelAnswers(history, shown);
            var effectiveOptionsChoice = withChainedExcludedPlaces(optionsChoice, history, shown);
            var messages = modelHistory(history, answers);
            var question = requestContext(context, memory, locale);
            if (AtlasPlanner.PLAN_ACTIVITIES_ID.equals(singleChoiceId))
                question.append(AtlasPrompts.PLAN_CREATED_TRIP_ACTIVITIES);
            if (receipt == null) question.append(AtlasPlanner.TRAVELER_MESSAGE).append(turn.question());
            else {
                question.append("Alterações confirmadas:\n");
                for (var item : saved) {
                    var preview = item.preview();
                    var details = preview.after() == null ? preview.before() : preview.after();
                    if (preview.command().action() == AtlasActions.Capability.moveActivities) {
                        var moved = ((ObjectNode) preview.before()).deepCopy();
                        moved.set("destinationDate", details.required("destinationDate"));
                        moved.set("conflicts", details.path("conflicts"));
                        details = moved;
                    }
                    question.append(preview.command().action()).append(' ').append(details).append('\n');
                }
            }
            messages.add(message(AssistantMessage.Role.USER, question.toString()));
            AtlasPlanner.Result plan;
            String answer;
            try {
                plan =
                        planner.plan(
                                principal,
                                conversation.tripId(),
                                messages,
                                progress,
                                receipt != null,
                                effectiveOptionsChoice, classification, locale);
                answer = plan.answer();
                var cards = optionsBlock(plan.blocks());
                String instruction =
                        AtlasPrompts.localized(AtlasPrompts.REPLY
                                + " "
                                + (conversation.tripId() == null
                                        ? AtlasPrompts.REPLY_DASHBOARD
                                        : AtlasPrompts.REPLY_TRIP)
                                + (cards == null ? "" : " " + AtlasPrompts.REPLY_OPTIONS)
                                + (receipt == null ? "" : " " + AtlasPrompts.AFTER_DECISION), locale);
                if (answer == null || !answer.isBlank()) {
                    if (receipt != null) publish.accept("\n\n");
                    if (plan.followUp()) answer = followUp(instruction, messages, answer, publish, progress);
                    else if (answer != null) publish.accept(answer);
                    else if (cards != null)
                        answer = optionsReply(instruction, messages, cards, publish, progress);
                    else {
                        progress.report(AtlasProgress.Step.WRITING, null);
                        answer = ai.streamReply(AiProvider.Operation.REPLY, instruction, messages, 4096, publish);
                    }
                }
                if (receipt != null) {
                    if (answer == null)
                        throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
                    answer = answer.isBlank() ? acknowledgement : acknowledgement + "\n\n" + answer;
                }
            } catch (RuntimeException failure) {
                if (receipt == null) throw failure;
                log.warn("Atlas continuation generation failed turn={} error={}", turn.id(), failure.getClass().getSimpleName());
                String failedContinuation = text(locale, "Não consegui concluir a próxima consulta agora. Você pode seguir com outra pergunta.",
                        "I couldn’t finish the follow-up search right now. You can ask another question.");
                delta.accept(streamed.toString().endsWith("\n\n") ? failedContinuation : "\n\n" + failedContinuation);
                answer = streamed.toString().stripTrailing() + "\n\n" + failedContinuation;
                plan = new AtlasPlanner.Result(List.of(), List.of(), answer);
            }
            return new Reply(
                    answer,
                    proposals.complete(
                            principal, id, turn.id(), answer, plan.blocks(), plan.proposals(), locale));
        } catch (RuntimeException failure) {
            log.warn(
                    "Atlas reply failed turn={} error={}",
                    turn.id(),
                    failure.getClass().getSimpleName());
            try {
                store.finish(turn.id(), null);
            } catch (RuntimeException finishFailure) {
                if (finishFailure != failure) failure.addSuppressed(finishFailure);
                log.warn(
                        "Atlas failed turn not marked turn={} error={}",
                        turn.id(),
                        finishFailure.getClass().getSimpleName());
            }
            throw failure;
        } finally {
            recordUsage(id, turn.id());
        }
    }

    private AiProvider.Classification classify(List<AssistantMessage> messages, AtlasProgress progress) {
        progress.report(AtlasProgress.Step.UNDERSTANDING, null);
        var classification = ai.classify(messages);
        if (classification == null || classification.intent() == null)
            throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
        return classification;
    }

    private static ArrayList<AssistantMessage> modelHistory(List<Turn> history, Map<Long, String> answers) {
        var messages = new ArrayList<AssistantMessage>();
        for (var turn : history) {
            if (!turn.question().isEmpty()) messages.add(message(AssistantMessage.Role.USER, turn.question()));
            messages.add(message(AssistantMessage.Role.ASSISTANT, answers.get(turn.id())));
        }
        return messages;
    }

    private StringBuilder requestContext(String context, ConversationRepository.Memory memory, SupportedLocale locale) {
        var question = new StringBuilder("Dados atuais:\n").append(today(locale)).append(context).append('\n');
        if (!memory.compactedSummary().isEmpty())
            question.append("Memória:\n").append(memory.compactedSummary()).append('\n');
        return question;
    }

    private static OptionsChoice withChainedExcludedPlaces(
            OptionsChoice optionsChoice, List<Turn> history, Map<Long, JsonNode> shown) {
        if (optionsChoice == null || !optionsChoice.moreOptions()) return optionsChoice;
        var byId = new HashMap<Long, Turn>(history.size());
        for (var t : history) byId.put(t.id(), t);
        var excluded = new LinkedHashSet<>(optionsChoice.excludedPlaceIds());
        var visited = new HashSet<Long>();
        Long currentId = optionsChoice.sourceTurnId() > 0 ? optionsChoice.sourceTurnId() : null;
        while (currentId != null && visited.add(currentId)) {
            var block = shown.get(currentId);
            if (block != null) {
                for (var option : block.path("options")) {
                    String pid = canonicalPlaceId(option.path("placeId").asString(""));
                    if (!pid.isEmpty()) excluded.add(pid);
                }
            }
            var currentTurn = byId.get(currentId);
            if (currentTurn == null) break;
            var matcher = MORE_OPTIONS_CHAIN.matcher(currentTurn.question());
            currentId = matcher.matches() ? Long.parseLong(matcher.group(1)) : null;
        }
        return new OptionsChoice(
                true,
                optionsChoice.mode(),
                optionsChoice.pickedPlaceIds(),
                Set.copyOf(excluded),
                optionsChoice.sourceTurnId());
    }

    /** The reply's options block, or null when the turn shows no cards. */
    private static JsonNode optionsBlock(List<JsonNode> blocks) {
        for (var block : blocks)
            if (block.path("type").asString("").equals(ReplyBlock.OPTIONS.type)) return block;
        return null;
    }

    /** The longest card note kept; a longer one is cut at a word. */
    public static final int NOTE_MAX_LENGTH = 300;

    /**
     * Writes the intro and one note per card, stored on each option in card order. The cards are
     * already valid, so failed notes leave them without one and a failed reply falls back to the
     * block's own title, instead of failing the turn. Place names come from Google, so they reach
     * the model as a message and never as instruction text.
     */
    private String optionsReply(
            String instruction,
            List<AssistantMessage> messages,
            JsonNode cards,
            Consumer<String> delta,
            AtlasProgress progress) {
        messages.add(message(AssistantMessage.Role.USER, shownCards(cards)));
        progress.report(AtlasProgress.Step.WRITING, null);
        var options = cards.path("options");
        String intro = "";
        try {
            var reply = ai.optionsReply(instruction, messages, options.size());
            if (reply == null) throw new ConversationFailure(ConversationFailure.Reason.PROVIDER_UNAVAILABLE);
            intro = reply.intro() == null ? "" : reply.intro().strip();
            var notes = reply.notes() == null ? List.<String>of() : reply.notes();
            if (notes.size() == options.size()) {
                for (int i = 0; i < notes.size(); i++) {
                    String note = bounded(notes.get(i));
                    if (!note.isEmpty() && options.get(i) instanceof ObjectNode option)
                        option.put("note", note);
                }
            } else
                log.warn(
                        "Atlas options notes skipped cards={} notes={}", options.size(), notes.size());
        } catch (ConversationFailure | JacksonException failure) {
            log.warn("Atlas options reply skipped error={}", failure.getClass().getSimpleName());
        }
        if (intro.isEmpty()) intro = cards.path("text").asString("");
        delta.accept(intro);
        return intro;
    }

    /**
     * The cards a reply showed, as the model reads them: names in one line, or one line per card
     * with its note once the cards have notes.
     */
    private static String shownCards(JsonNode block) {
        var options = block.path("options");
        if (ReplyBlock.LODGING.type.equals(block.path("type").asString())) {
            var names = new StringJoiner("; ");
            for (var option : options) names.add(option.path("name").asString(""));
            return "Cotação anterior do trivago (somente para contexto): " + block.path("area").asString()
                    + " " + block.path("criteria") + ". Hospedagens exibidas: " + names;
        }
        if (options.valueStream().allMatch(option -> option.path("note").asString("").isEmpty())) {
            var names = new StringJoiner("; ", "Cards exibidos: ", ".");
            for (var option : options) names.add(option.path("displayName").asString(""));
            return names.toString();
        }
        var cards = new StringBuilder("Cards exibidos:");
        for (var option : options) {
            cards.append("\n- ").append(option.path("displayName").asString(""));
            String note = option.path("note").asString("");
            if (!note.isEmpty()) cards.append(": ").append(note);
        }
        return cards.toString();
    }

    /** The note stripped and cut to {@link #NOTE_MAX_LENGTH}, ending in an ellipsis when cut. */
    public static String bounded(String note) {
        String text = note == null ? "" : note.strip();
        if (text.length() <= NOTE_MAX_LENGTH) return text;
        int end = NOTE_MAX_LENGTH - 1;
        // Never split an emoji or another character outside the basic plane.
        if (Character.isHighSurrogate(text.charAt(end - 1))) end--;
        String cut = text.substring(0, end);
        int space = cut.lastIndexOf(' ');
        return (space > 0 ? cut.substring(0, space) : cut).stripTrailing() + "…";
    }

    static final String DEFERRED_QUESTION =
            "Não consegui responder sua outra pergunta agora; pergunte de novo depois de revisar.";

    /**
     * Answers what the message asked besides its change, then the proposal's review text. The
     * proposal is already valid and persists only after this, so a failed answer is deferred in
     * the text instead of failing the turn. The saved text is what was streamed, partial answer
     * included, so history matches what the traveler saw.
     */
    private String followUp(
            String instruction,
            List<AssistantMessage> messages,
            String review,
            Consumer<String> delta,
            AtlasProgress progress) {
        progress.report(AtlasProgress.Step.WRITING, null);
        var streamed = new StringBuilder();
        String answer;
        try {
            answer = streamCapturing(instruction + " " + AtlasPrompts.REPLY_PROPOSAL, messages, delta, streamed);
        } catch (ConversationFailure failure) {
            log.warn("Atlas follow-up reply skipped error={}", failure.reason());
            String deferred = (streamed.isEmpty() ? "" : "\n\n") + DEFERRED_QUESTION;
            delta.accept(deferred);
            answer = streamed + deferred;
        }
        delta.accept("\n\n" + review);
        return answer + "\n\n" + review;
    }

    /** Streams a reply while keeping what reached the traveler in {@code streamed}, for a fallback. */
    private String streamCapturing(
            String instruction, List<AssistantMessage> messages, Consumer<String> delta, StringBuilder streamed) {
        return ai.streamReply(
                AiProvider.Operation.REPLY,
                instruction,
                messages,
                4096,
                text -> {
                    streamed.append(text);
                    delta.accept(text);
                });
    }
}
