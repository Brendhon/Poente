package com.poente.api.places.application;

import com.poente.api.auth.domain.AuthUser;
import com.poente.api.auth.domain.port.AuthUserRepository;
import com.poente.api.shared.i18n.SupportedLocale;
import com.poente.api.shared.security.AuthPrincipal;
import org.springframework.stereotype.Component;

@Component
public class PlaceLocaleResolver {

    private final AuthUserRepository users;

    public PlaceLocaleResolver(AuthUserRepository users) {
        this.users = users;
    }

    SupportedLocale resolve(AuthPrincipal principal, String acceptLanguage) {
        var preferred = users.findById(principal.userId()).map(AuthUser::preferredLocale).orElse(null);
        return SupportedLocale.resolve(preferred, acceptLanguage);
    }
}
