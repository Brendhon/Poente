package com.poente.api.places.domain.port;

import com.poente.api.places.domain.PlacePhotoImage;
import com.poente.api.places.domain.PlacePhotosQuery;
import java.util.List;
import java.util.Optional;

/**
 * Short-lived, in-memory store of resolved photo URLs so repeat views skip the billed requests.
 * Implementations never persist: the provider's terms bar storing photo names and URLs.
 */
public interface PlacePhotoCache {

    Optional<List<PlacePhotoImage>> get(PlacePhotosQuery query);

    void put(PlacePhotosQuery query, List<PlacePhotoImage> photos);
}
