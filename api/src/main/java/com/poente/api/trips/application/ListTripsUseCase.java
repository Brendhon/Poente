package com.poente.api.trips.application;

import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.TripFilter;
import com.poente.api.trips.domain.TripPage;
import com.poente.api.trips.domain.port.TripRepository;
import java.time.LocalDate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Lists the authenticated user's trips filtered by derived status, with clamped pagination. */
@Service
public class ListTripsUseCase {

    static final int DEFAULT_PAGE_SIZE = 20;
    static final int MAX_PAGE_SIZE = 200;

    private final TripRepository tripRepository;

    public ListTripsUseCase(TripRepository tripRepository) {
        this.tripRepository = tripRepository;
    }

    @Transactional(readOnly = true)
    public TripPage execute(AuthPrincipal principal, TripFilter filter, LocalDate today, int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = size < 1 || size > MAX_PAGE_SIZE ? DEFAULT_PAGE_SIZE : size;
        TripFilter safeFilter = filter != null ? filter : TripFilter.ALL;
        return tripRepository.findPage(principal.userId(), safeFilter, today, safePage, safeSize);
    }
}
