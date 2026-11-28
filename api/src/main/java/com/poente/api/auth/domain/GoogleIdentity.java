package com.poente.api.auth.domain;

import java.util.Locale;

/** Verified identity claims extracted from a Google ID token. */
public record GoogleIdentity(String googleSub, String email, String name, String pictureUrl, String nonce) {
    public GoogleIdentity(String googleSub, String email, String name, String pictureUrl) {
        this(googleSub, email, name, pictureUrl, null);
    }


    public GoogleIdentity {
        if (googleSub == null || googleSub.isBlank()) {
            throw new IllegalArgumentException("googleSub must not be blank");
        }
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("email must not be blank");
        }
        googleSub = googleSub.trim();
        email = email.trim().toLowerCase(Locale.ROOT);
        name = (name == null || name.isBlank()) ? email : name.trim();
        pictureUrl = (pictureUrl == null || pictureUrl.isBlank()) ? null : pictureUrl.trim();
    }
}
