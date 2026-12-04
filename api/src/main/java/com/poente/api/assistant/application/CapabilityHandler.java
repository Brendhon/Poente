package com.poente.api.assistant.application;

import com.poente.api.assistant.application.AtlasActions.Command;
import com.poente.api.assistant.application.AtlasActions.Preview;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.UUID;
import tools.jackson.databind.node.ObjectNode;

interface CapabilityHandler {
    default Object read(AuthPrincipal principal, UUID tripId, Command command) {
        throw new IllegalArgumentException();
    }

    default Preview preview(AuthPrincipal principal, UUID tripId, Command command, ObjectNode patch) {
        throw new IllegalArgumentException();
    }

    default UUID apply(AuthPrincipal principal, UUID tripId, Preview preview) {
        throw new IllegalArgumentException();
    }

    default String target(Command command) {
        return command.action().name();
    }
}
