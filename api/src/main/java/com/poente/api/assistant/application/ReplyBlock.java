package com.poente.api.assistant.application;

import java.util.Arrays;

/**
 * The typed blocks an Atlas reply carries next to its text, by their wire {@code type}. Every
 * stored block must be one of these, and the live evaluation's checks must know each of them.
 */
public enum ReplyBlock {
    QUESTION("question"),
    OPTIONS("options"),
    LODGING("lodging"),
    PROPOSAL("proposal"),
    SOURCES("sources");

    public final String type;

    ReplyBlock(String type) {
        this.type = type;
    }

    public static boolean known(String type) {
        return Arrays.stream(values()).anyMatch(block -> block.type.equals(type));
    }
}
