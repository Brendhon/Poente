package com.poente.api.places.domain;

/** Normalized price range bounds for a place. */
public record PlacePriceRange(PlaceMoney startPrice, PlaceMoney endPrice) {}
