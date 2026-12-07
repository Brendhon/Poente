package com.poente.api.places.infrastructure.web;

import com.poente.api.places.domain.PlacePhotos;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

@Schema(description = "Up to three place photos as short-lived image URLs; never store them")
public record PlacePhotosResponse(
        List<Photo> photos,
        @Schema(description = "True when the monthly photo budget stopped the list short") boolean budgetExhausted) {

    public record Photo(
            @Schema(example = "https://lh3.googleusercontent.com/places/AAcXr8q") String uri,
            @Schema(example = "4032", nullable = true) Integer widthPx,
            @Schema(example = "3024", nullable = true) Integer heightPx,
            @Schema(description = "Credit the provider requires next to the photo") List<Author> authors) {}

    public record Author(
            @Schema(example = "Maria Souza") String displayName,
            @Schema(example = "https://maps.google.com/maps/contrib/1234", nullable = true) String uri) {}

    static PlacePhotosResponse from(PlacePhotos result) {
        return new PlacePhotosResponse(
                result.photos().stream()
                .map(photo -> new Photo(
                        photo.uri(),
                        photo.widthPx(),
                        photo.heightPx(),
                        photo.authors().stream()
                                .map(author -> new Author(author.displayName(), author.uri()))
                                .toList()))
                        .toList(),
                result.budgetExhausted());
    }
}
