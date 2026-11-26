package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.Trip;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.TripRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Fetches one trip owned by the authenticated user. */
@Service
public class GetTripUseCase {

    private final TripRepository tripRepository;

    public GetTripUseCase(TripRepository tripRepository) {
        this.tripRepository = tripRepository;
    }

    @Transactional(readOnly = true)
    public Trip execute(AuthPrincipal principal, UUID tripId) {
        return tripRepository
                .findByIdAndOwner(tripId, principal.userId())
                .orElseThrow(() -> new TripNotFoundException(tripId));
    }
}
