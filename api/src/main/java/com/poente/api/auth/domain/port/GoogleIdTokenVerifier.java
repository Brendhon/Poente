package com.poente.api.auth.domain.port;

import com.poente.api.auth.domain.GoogleIdentity;

/** Outbound port validating Google Identity ID tokens against the configured client ID. */
public interface GoogleIdTokenVerifier {

    GoogleIdentity verify(String idToken);
}
