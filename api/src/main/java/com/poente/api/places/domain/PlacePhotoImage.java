package com.poente.api.places.domain;

import java.util.List;

/** A place photo resolved to a short-lived image URL that carries no API key. */
public record PlacePhotoImage(
        String uri, Integer widthPx, Integer heightPx, List<PlacePhoto.Author> authors) {

    public PlacePhotoImage {
        authors = authors == null ? List.of() : List.copyOf(authors);
    }
}
