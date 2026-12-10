package com.poente.api.assistant.application;

import com.poente.api.shared.i18n.SupportedLocale;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Properties;

/**
 * Atlas prompt texts, loaded once from {@code src/main/resources/atlas/prompts/}.
 *
 * <p>The models are sensitive to every byte of these texts, so a file's own line endings never
 * reach them: CRLF becomes LF and the file's final line break is dropped. A {@link #block} prompt
 * then ends with exactly one line break; a {@link #line} prompt ends without one. The planner
 * loads this class when it starts, so a missing file fails the application start instead of a
 * chat turn.
 */
public final class AtlasPrompts {
    public static final String PLANNER_POLICY = block("planner-policy");
    public static final String ITINERARY_LOOKUP = block("itinerary-lookup");
    public static final String PLAN_CREATED_TRIP_ACTIVITIES = block("plan-created-trip-activities");
    public static final String WEB_LOOKUP = block("web-lookup");
    public static final String INTENT = block("intent");
    public static final String SEARCH = line("search");
    public static final String REPLY = line("reply");
    public static final String REPLY_DASHBOARD = line("reply-dashboard");
    public static final String REPLY_TRIP = line("reply-trip");
    public static final String REPLY_PROPOSAL = line("reply-proposal");
    public static final String REPLY_OPTIONS = line("reply-options");
    public static final String AFTER_DECISION = block("after-decision");
    public static final String COMPACT = line("compact");
    public static final String TEXT_ONLY = line("text-only");
    private static final String RESPONSE_LANGUAGE = line("response-language");

    private static final Properties CORRECTIONS = corrections();

    private AtlasPrompts() {}

    public static String localized(String prompt, SupportedLocale locale) {
        return prompt + "\n" + RESPONSE_LANGUAGE.formatted(locale.code());
    }

    /**
     * The correction sent back to the planner after a rejected step, with {@code data} filling
     * its {@code %s} placeholders in order.
     */
    public static String correction(String key, Object... data) {
        String text = CORRECTIONS.getProperty(key);
        if (text == null) throw new IllegalStateException("Missing Atlas correction: " + key);
        return text.formatted(data);
    }

    private static String block(String name) {
        return line(name) + "\n";
    }

    private static String line(String name) {
        try (var in = open(name + ".txt")) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8)
                    .replace("\r\n", "\n")
                    .replaceFirst("\n+$", "");
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static Properties corrections() {
        var properties = new Properties();
        try (var in = open("corrections.properties")) {
            properties.load(new InputStreamReader(in, StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return properties;
    }

    private static InputStream open(String file) {
        var in = AtlasPrompts.class.getResourceAsStream("/atlas/prompts/" + file);
        if (in == null) throw new IllegalStateException("Missing Atlas prompt: " + file);
        return in;
    }
}
