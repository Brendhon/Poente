package com.poente.api.assistant.application;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.shared.i18n.SupportedLocale;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class AtlasLanguage {
    private final AuthUserRepository users;

    AtlasLanguage(AuthUserRepository users) {
        this.users = users;
    }

    SupportedLocale account(UUID owner) {
        return users.findById(owner).map(AuthUser::preferredLocale).orElse(SupportedLocale.defaultLocale());
    }

    static String text(SupportedLocale locale, String portuguese, String english) {
        return locale == SupportedLocale.EN ? english : portuguese;
    }
}
