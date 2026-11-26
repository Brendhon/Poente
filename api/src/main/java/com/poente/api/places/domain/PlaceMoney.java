package com.poente.api.places.domain;

import java.math.BigDecimal;

/** Normalized monetary amount in a specific ISO currency code. */
public record PlaceMoney(String currencyCode, BigDecimal amount) {}
