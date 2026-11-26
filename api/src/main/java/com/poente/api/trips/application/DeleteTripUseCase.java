package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.port.TripRepository;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Deletes a trip owned by the authenticated user. */
@Service
public class DeleteTripUseCase {

    private final TripRepository tripRepository;

    public DeleteTripUseCase(TripRepository tripRepository) {
        this.tripRepository = tripRepository;
    }

    @Transactional
    public void execute(AuthPrincipal principal, UUID tripId) {
        if (!tripRepository.deleteByIdAndOwner(tripId, principal.userId())) {
            throw new TripNotFoundException(tripId);
        }
    }
}
