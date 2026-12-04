package com.poente.api.assistant.application;

import static com.poente.api.assistant.application.AtlasRecords.merge;

import com.poente.api.assistant.application.AtlasActions.*;
import com.poente.api.auth.application.GetUserProfileUseCase;
import com.poente.api.auth.application.UpdateUserProfileCommand;
import com.poente.api.auth.application.UpdateUserProfileUseCase;
import com.poente.api.auth.domain.UserProfile;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.UUID;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

@Component
class ProfileCapabilities implements CapabilityHandler {
    private final GetUserProfileUseCase profile;
    private final UpdateUserProfileUseCase updateProfile;
    private final ObjectMapper json;
    private final AtlasRecords records;

    ProfileCapabilities(
            GetUserProfileUseCase profile,
            UpdateUserProfileUseCase updateProfile,
            ObjectMapper json,
            AtlasRecords records) {
        this.profile = profile;
        this.updateProfile = updateProfile;
        this.json = json;
        this.records = records;
    }

    @Override
    public Object read(AuthPrincipal p, UUID t, Command c) {
        if (c.action() != Capability.profile) throw new IllegalArgumentException();
        var profileData = records.editable(profile.execute(p), UpdateUserProfileCommand.class);
        profileData.remove("birthDate");
        return profileData;
    }

    @Override
    public Preview preview(AuthPrincipal p, UUID t, Command c, ObjectNode patch) {
        if (c.action() != Capability.updateProfile) throw new IllegalArgumentException();
        if (patch.has("birthDate")) throw new IllegalArgumentException();
        var before = records.editable(profile.execute(p), UpdateUserProfileCommand.class);
        var command =
                json.treeToValue(
                        merge(before, patch, UpdateUserProfileCommand.class),
                        UpdateUserProfileCommand.class);
        UserProfile.normalizeNote(command.mobilityAccessibilityNote());
        UserProfile.normalizeInterests(command.travelInterests());
        return new Preview(c, before, json.valueToTree(command));
    }

    @Override
    public UUID apply(AuthPrincipal p, UUID t, Preview v) {
        if (v.command().action() != Capability.updateProfile) throw new IllegalArgumentException();
        updateProfile.execute(p, json.treeToValue(v.after(), UpdateUserProfileCommand.class));
        return null;
    }
}
