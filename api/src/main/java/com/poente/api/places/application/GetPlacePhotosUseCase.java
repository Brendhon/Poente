package com.poente.api.places.application;

import com.poente.api.places.domain.PlaceDetailsQuery;
import com.poente.api.places.domain.PlacePhotoImage;
import com.poente.api.places.domain.PlacePhotos;
import com.poente.api.places.domain.PlacePhotosQuery;
import com.poente.api.places.domain.PlacesTimeoutException;
import com.poente.api.places.domain.PlacesUnavailableException;
import com.poente.api.places.domain.port.PlacePhotoCache;
import com.poente.api.places.domain.port.PlacePhotoUsageRepository;
import com.poente.api.places.domain.port.PlacesGateway;
import com.poente.api.shared.security.AuthPrincipal;
import java.time.Clock;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Resolves a place's photos to image URLs. A cached result costs no Google request; otherwise the
 * photo names come from the cached place details and each media request is billed, so each one is
 * first counted against the monthly photo budget (calendar months in UTC).
 */
@Service
public class GetPlacePhotosUseCase {

    private static final Logger log = LoggerFactory.getLogger(GetPlacePhotosUseCase.class);

    private final PlacesGateway placesGateway;
    private final GetPlaceDetailsUseCase placeDetails;
    private final PlacePhotoCache photoCache;
    private final PlacePhotoUsageRepository usageRepository;
    private final int monthlyBudget;
    private final Clock clock;

    public GetPlacePhotosUseCase(
            PlacesGateway placesGateway,
            GetPlaceDetailsUseCase placeDetails,
            PlacePhotoCache photoCache,
            PlacePhotoUsageRepository usageRepository,
            @Value("${app.places.photo-monthly-budget}") int monthlyBudget,
            Clock clock) {
        this.placesGateway = placesGateway;
        this.placeDetails = placeDetails;
        this.photoCache = photoCache;
        this.usageRepository = usageRepository;
        this.monthlyBudget = monthlyBudget;
        this.clock = clock;
    }

    public PlacePhotos execute(AuthPrincipal principal, PlacePhotosQuery query) {
        return execute(principal, query, null);
    }

    public PlacePhotos execute(AuthPrincipal principal, PlacePhotosQuery query, String acceptLanguage) {
        Objects.requireNonNull(principal, "Authenticated principal is required");
        Objects.requireNonNull(query, "query is required");
        // Media URLs and author credits are language-independent and share the photo budget.
        var cached = photoCache.get(query);
        if (cached.isPresent()) {
            return new PlacePhotos(cached.get(), false);
        }

        var place = placeDetails.execute(principal, new PlaceDetailsQuery(query.placeId(), null), acceptLanguage);
        var month = YearMonth.from(clock.instant().atZone(ZoneOffset.UTC));
        List<PlacePhotoImage> images = new ArrayList<>();
        boolean budgetExhausted = false;
        for (var photo : place.photos().stream().limit(query.limit()).toList()) {
            // Counted before the request, so a failed request still counts and the cap never
            // under-reports what Google may bill.
            if (!usageRepository.recordBilledPhoto(month, monthlyBudget)) {
                if (usageRepository.claimBudgetWarning(month)) {
                    log.warn("Monthly place photo budget reached budget={} month={}", monthlyBudget, month);
                }
                budgetExhausted = true;
                break;
            }
            // One expired or failing photo leaves the others visible.
            try {
                images.add(new PlacePhotoImage(
                        placesGateway.photoUri(photo.name(), query.maxWidthPx()),
                        photo.widthPx(),
                        photo.heightPx(),
                        photo.authors()));
            } catch (PlacesUnavailableException | PlacesTimeoutException ex) {
                log.warn("Place photo skipped error={}", ex.getClass().getSimpleName());
            }
        }
        // Partial lists are cached too: retrying a failing photo on every view would bill it again.
        // Only an empty list cut by the budget stays out, so photos return once the month turns.
        if (!budgetExhausted || !images.isEmpty()) {
            photoCache.put(query, images);
        }
        return new PlacePhotos(images, budgetExhausted);
    }
}
