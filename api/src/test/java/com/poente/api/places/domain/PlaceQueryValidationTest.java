package com.poente.api.places.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;

class PlaceQueryValidationTest {

    @Test
    void geoCircleAcceptsBoundaryCoordinatesAndRadius() {
        GeoCircle min = new GeoCircle(-90.0, -180.0, 1.0);
        GeoCircle max = new GeoCircle(90.0, 180.0, 50_000.0);

        assertThat(min.latitude()).isEqualTo(-90.0);
        assertThat(min.longitude()).isEqualTo(-180.0);
        assertThat(min.radiusMeters()).isEqualTo(1.0);
        assertThat(max.latitude()).isEqualTo(90.0);
        assertThat(max.longitude()).isEqualTo(180.0);
        assertThat(max.radiusMeters()).isEqualTo(50_000.0);
    }

    @Test
    void geoCircleRejectsOutOfRangeOrNonFiniteValues() {
        assertThatThrownBy(() -> new GeoCircle(-90.001, 0, 1000))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new GeoCircle(90.001, 0, 1000))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new GeoCircle(Double.NaN, 0, 1000))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new GeoCircle(0, -180.001, 1000))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new GeoCircle(0, 180.001, 1000))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new GeoCircle(0, Double.POSITIVE_INFINITY, 1000))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new GeoCircle(0, 0, 0.9))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new GeoCircle(0, 0, 50_000.1))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new GeoCircle(0, 0, Double.NaN))
                .isInstanceOf(InvalidPlaceQueryException.class);
    }

    @Test
    void autocompleteQueryTrimsAndValidatesFields() {
        PlaceAutocompleteQuery query = new PlaceAutocompleteQuery(
                "  Museu do Prado  ",
                new GeoCircle(40.4138, -3.6921, 5000),
                List.of(" museum ", "tourist_attraction"),
                "  sess-123:abc  ");

        assertThat(query.input()).isEqualTo("Museu do Prado");
        assertThat(query.includedPrimaryTypes()).containsExactly("museum", "tourist_attraction");
        assertThat(query.sessionToken()).isEqualTo("sess-123:abc");

        PlaceAutocompleteQuery minimal = new PlaceAutocompleteQuery("Café", null, null, "   ");
        assertThat(minimal.includedPrimaryTypes()).isEmpty();
        assertThat(minimal.sessionToken()).isNull();
    }

    @Test
    void autocompleteQueryRejectsInvalidInputTypesOrSessionToken() {
        assertThatThrownBy(() -> new PlaceAutocompleteQuery(null, null, null, null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceAutocompleteQuery("   ", null, null, null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceAutocompleteQuery("a".repeat(201), null, null, null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceAutocompleteQuery(
                        "café", null, List.of("a", "b", "c", "d", "e", "f"), null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceAutocompleteQuery("café", null, List.of("  "), null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceAutocompleteQuery("café", null, List.of("BAD TYPE!"), null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceAutocompleteQuery("café", null, null, "bad token"))
                .isInstanceOf(InvalidPlaceQueryException.class);
    }

    @Test
    void placeDetailsQueryValidatesPlaceIdAndSessionToken() {
        PlaceDetailsQuery query = new PlaceDetailsQuery("  ChIJIQBpAG2ahYAR_6128GcTUEo  ", "tok-1");
        assertThat(query.placeId()).isEqualTo("ChIJIQBpAG2ahYAR_6128GcTUEo");
        assertThat(query.sessionToken()).isEqualTo("tok-1");

        assertThatThrownBy(() -> new PlaceDetailsQuery(null, null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceDetailsQuery("   ", null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceDetailsQuery("../etc/passwd", null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceDetailsQuery("places/ChIJ123", null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceDetailsQuery("ChIJ123?key=leak", null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlaceDetailsQuery("a".repeat(257), null))
                .isInstanceOf(InvalidPlaceQueryException.class);
    }

    @Test
    void photosQueryDefaultsToTheGallerySizeAndEveryPhoto() {
        assertThat(PlacePhotosQuery.of(" ChIJ1 ", null, null))
                .isEqualTo(new PlacePhotosQuery("ChIJ1", PlacePhotosQuery.GALLERY_WIDTH_PX, PlacePhoto.LIMIT));
        assertThat(PlacePhotosQuery.of("ChIJ1", "thumbnail", 1))
                .isEqualTo(new PlacePhotosQuery("ChIJ1", PlacePhotosQuery.THUMBNAIL_WIDTH_PX, 1));
        assertThat(PlacePhotosQuery.of("ChIJ1", "gallery", 3).maxWidthPx()).isEqualTo(800);
    }

    @Test
    void photosQueryRejectsUnknownSizesLimitsAndPlaceIds() {
        assertThatThrownBy(() -> PlacePhotosQuery.of("ChIJ1", "original", null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> PlacePhotosQuery.of("ChIJ1", null, 0))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> PlacePhotosQuery.of("ChIJ1", null, 4))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> PlacePhotosQuery.of("../etc", null, null))
                .isInstanceOf(InvalidPlaceQueryException.class);
        assertThatThrownBy(() -> new PlacePhotosQuery("ChIJ1", 1600, 1))
                .isInstanceOf(InvalidPlaceQueryException.class);
    }
}
