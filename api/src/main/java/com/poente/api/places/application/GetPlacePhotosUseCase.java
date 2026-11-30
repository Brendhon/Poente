package com.poente.api.places.application;

import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlacePhotoImage;
import com.poente.api.places.domain.PlacesTimeoutException;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.places.domain.port.PlacesGateway;
import com.poente.api.shared.security.AuthPrincipal;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * Resolves a place's photos to image URLs. The photo names come from the cached place details, so
 * a card that already loaded its details adds only the media requests.
 */
@Service
public class GetPlacePhotosUseCase {

    private static final Logger log = LoggerFactory.getLogger(GetPlacePhotosUseCase.class);

    static final int MAX_WIDTH_PX = 800;

    private final PlacesGateway placesGateway;

    public GetPlacePhotosUseCase(PlacesGateway placesGateway) {
        this.placesGateway = placesGateway;
    }

    public List<PlacePhotoImage> execute(AuthPrincipal principal, String placeId) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        var place = placesGateway.getPlaceDetails(new PlaceDetailsQuery(placeId, null));
        var images = new ArrayList<PlacePhotoImage>();
        for (var photo : place.photos()) {
            // One expired or failing photo leaves the others visible.
            try {
                images.add(new PlacePhotoImage(
                        placesGateway.photoUri(photo.name(), MAX_WIDTH_PX),
                        photo.widthPx(),
                        photo.heightPx(),
                        photo.authors()));
            } catch (PlacesUnavailableException | PlacesTimeoutException ex) {
                log.warn("Place photo skipped error={}", ex.getClass().getSimpleName());
            }
        }
        return images;
    }
}
