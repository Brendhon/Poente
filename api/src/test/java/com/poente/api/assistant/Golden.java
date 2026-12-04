package com.poente.api.assistant;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.regex.Pattern;

/**
 * Pins text sent to the model byte for byte against files in {@code
 * src/test/resources/atlas/golden/}. A mismatch means a change reaches the model and needs the
 * Atlas live evaluation; after an intended change, run the tests with {@code
 * -Dgolden.update=true} to rewrite the files and review their diff.
 */
public final class Golden {
    private static final Path DIR = Path.of("src/test/resources/atlas/golden");
    private static final Pattern UUID =
            Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final Pattern TODAY = Pattern.compile("hoje=\\d{4}-\\d{2}-\\d{2} \\([^)]+\\)");

    private Golden() {}

    public static void assertMatches(String name, String actual) {
        if (!Files.isDirectory(DIR))
            throw new IllegalStateException("Run from api/: " + DIR.toAbsolutePath() + " is missing");
        var file = DIR.resolve(name);
        try {
            if (Boolean.getBoolean("golden.update")) {
                Files.writeString(file, actual, StandardCharsets.UTF_8);
                return;
            }
            assertThat(file).as("golden file %s", file).exists();
            assertThat(actual).isEqualTo(Files.readString(file, StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /**
     * Replaces the random parts of a test's data: each distinct UUID becomes {@code <id-N>} in
     * order of first appearance, and the chat's current date becomes {@code hoje=<today>}.
     */
    public static String stable(String text) {
        var ids = new LinkedHashMap<String, String>();
        var withIds =
                UUID.matcher(text)
                        .replaceAll(
                                found ->
                                        ids.computeIfAbsent(
                                                found.group(), id -> "<id-" + (ids.size() + 1) + ">"));
        return TODAY.matcher(withIds).replaceAll("hoje=<today>");
    }
}
