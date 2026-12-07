package com.poente.api.places.domain;

/**
 * Validated request for a place's photos: the image width Google resizes to and how many photos to
 * resolve. Every photo resolved is a billed media request.
 */
public record PlacePhotosQuery(String placeId, int maxWidthPx, int limit) {

    /** Width for small previews such as itinerary cards and trip covers. */
    public static final int THUMBNAIL_WIDTH_PX = 400;

    /** Width for the photo carousel in the Atlas deck and the activity detail sheet. */
    public static final int GALLERY_WIDTH_PX = 800;

    public PlacePhotosQuery {
        placeId = new PlaceDetailsQuery(placeId, null).placeId();
        if (maxWidthPx != THUMBNAIL_WIDTH_PX && maxWidthPx != GALLERY_WIDTH_PX) {
            throw new InvalidPlaceQueryException("maxWidthPx must be a supported photo size");
        }
        if (limit < 1 || limit > PlacePhoto.LIMIT) {
            throw new InvalidPlaceQueryException("limit must be between 1 and " + PlacePhoto.LIMIT);
        }
    }

    /** Parses the optional request parameters; without them it is the gallery size, all photos. */
    public static PlacePhotosQuery of(String placeId, String size, Integer limit) {
        int width;
        if (size == null || size.isBlank() || size.trim().equals("gallery")) {
            width = GALLERY_WIDTH_PX;
        } else if (size.trim().equals("thumbnail")) {
            width = THUMBNAIL_WIDTH_PX;
        } else {
            throw new InvalidPlaceQueryException("size must be thumbnail or gallery");
        }
        return new PlacePhotosQuery(placeId, width, limit == null ? PlacePhoto.LIMIT : limit);
    }
}
