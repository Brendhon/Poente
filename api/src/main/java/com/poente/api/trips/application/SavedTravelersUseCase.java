package com.poente.api.trips.application;

import com.poente.api.auth.domain.MobilityAccessibility;
import com.poente.api.auth.domain.UserProfile;
import com.poente.api.auth.domain.port.UserProfileRepository;
import com.poente.api.shared.security.AuthPrincipal;
import com.poente.api.trips.domain.InvalidTripException;
import com.poente.api.trips.domain.SavedTravelerNotFoundException;
import com.poente.api.trips.domain.TravelerNotFoundException;
import com.poente.api.trips.domain.TravelerReviewStaleException;
import com.poente.api.trips.domain.TripNotFoundException;
import com.poente.api.trips.domain.TripTraveler.Details;
import com.poente.api.trips.domain.port.SavedTravelerRepository;
import com.poente.api.trips.domain.port.SavedTravelerRepository.Page;
import com.poente.api.trips.domain.port.SavedTravelerRepository.Saved;
import com.poente.api.trips.domain.port.SavedTravelerRepository.Source;
import com.poente.api.trips.domain.port.TripRepository;
import com.poente.api.trips.domain.port.TripTravelerRepository;
import java.time.Period;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SavedTravelersUseCase {
    public record Reference(UUID sourceTripId, UUID travelerId) {
        public Reference {
            if (travelerId == null) throw new InvalidTripException("A traveler ID is required");
        }
    }

    public record Candidate(Reference reference, UUID personKey, Details details) {}

    public record Reviewed(Reference reference, Details details) {
        public Reviewed {
            if (reference == null || details == null) throw new InvalidTripException("A traveler review is required");
        }
    }

    public record Selection(Details details, boolean saveForFuture, Reviewed reuse) {
        public Selection {
            if ((details == null) == (reuse == null) || saveForFuture && reuse != null) {
                throw new InvalidTripException("Send either a new traveler or a reviewed reuse reference");
            }
        }
    }

    public record Resolved(UUID personKey, Details details) {}

    private final SavedTravelerRepository saved;
    private final TripRepository trips;
    private final TripTravelerRepository roster;
    private final UserProfileRepository profiles;
    private final TripCalendar calendar;

    public SavedTravelersUseCase(SavedTravelerRepository saved, TripRepository trips, TripTravelerRepository roster,
            UserProfileRepository profiles, TripCalendar calendar) {
        this.saved = saved;
        this.trips = trips;
        this.roster = roster;
        this.profiles = profiles;
        this.calendar = calendar;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Page<Saved> list(AuthPrincipal principal, int page, int size) {
        return saved.list(principal.userId(), Math.max(0, page), size >= 1 && size <= 200 ? size : 20);
    }

    public Candidate self(AuthPrincipal principal) {
        var profile = profiles.findByUserId(principal.userId())
                .orElseGet(() -> UserProfile.empty(principal.userId()));
        String ageGroup = null;
        if (profile.birthDate() != null) {
            int age = Period.between(profile.birthDate(), calendar.resolve(null)).getYears();
            ageGroup = age < 13 ? "child" : age < 18 ? "teen" : age < 60 ? "adult" : "older_adult";
        }
        String name = principal.name().strip();
        if (name.length() > Details.NAME_MAX_LENGTH) name = name.substring(0, Details.NAME_MAX_LENGTH);
        var details = new Details(name, ageGroup, profile.mobilityAccessibilityNote(),
                profile.preferredPace() == null ? null : profile.preferredPace().code(),
                profile.mobilityAccessibility() == MobilityAccessibility.NONE ? null : profile.mobilityAccessibility().code(),
                profile.travelInterests());
        return new Candidate(new Reference(null, principal.userId()), principal.userId(), details);
    }

    public Saved get(AuthPrincipal principal, UUID id) {
        var result = saved.find(principal.userId(), List.of(id)).get(id);
        if (result == null) throw new SavedTravelerNotFoundException();
        return result;
    }

    @Transactional
    public Saved create(AuthPrincipal principal, Details details) {
        var entry = new Saved(UUID.randomUUID(), details);
        saved.insert(principal.userId(), entry);
        return entry;
    }

    @Transactional
    public Saved update(AuthPrincipal principal, UUID id, Details details) {
        var entry = new Saved(id, details);
        if (!saved.update(principal.userId(), entry)) throw new SavedTravelerNotFoundException();
        return entry;
    }

    @Transactional
    public void remove(AuthPrincipal principal, UUID id) {
        if (!saved.delete(principal.userId(), id)) throw new SavedTravelerNotFoundException();
    }

    @Transactional
    public void removeReviewed(AuthPrincipal principal, UUID id, Details expected) {
        var current = saved.findForUpdate(principal.userId(), id).orElseThrow(TravelerReviewStaleException::new);
        if (!current.details().equals(expected)) throw new TravelerReviewStaleException();
        remove(principal, id);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Page<Source> sources(AuthPrincipal principal, String query, int page, int size) {
        return saved.sources(principal.userId(), calendar.resolve(null), query.strip(), Math.max(0, page),
                size >= 1 && size <= 200 ? size : 20);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<Candidate> source(AuthPrincipal principal, UUID tripId) {
        var trip = trips.findByIdAndOwner(tripId, principal.userId()).orElseThrow(() -> new TripNotFoundException(tripId));
        if (!trip.endDate().isBefore(calendar.resolve(null))) {
            throw new InvalidTripException("The source trip must have ended");
        }
        var people = roster.findAll(tripId);
        var keys = people.stream().map(person -> person.identity()).toList();
        var profilesById = saved.find(principal.userId(), keys);
        var owner = keys.contains(principal.userId()) ? self(principal) : null;
        return people.stream().map(person -> {
            var key = person.identity();
            var profile = profilesById.get(key);
            var details = profile != null ? profile.details()
                    : owner != null && owner.personKey().equals(key) ? owner.details() : person.details();
            return new Candidate(new Reference(tripId, person.id()), key, details);
        }).toList();
    }

    public Candidate candidate(AuthPrincipal principal, Reference reference) {
        return candidates(principal, List.of(reference)).get(reference);
    }

    private Map<Reference, Candidate> candidates(AuthPrincipal principal, List<Reference> references) {
        var sources = new HashMap<UUID, Map<Reference, Candidate>>();
        var accountIds = references.stream().filter(ref -> ref.sourceTripId() == null)
                .map(Reference::travelerId).distinct().toList();
        var account = saved.find(principal.userId(), accountIds);
        Map<Reference, Candidate> candidates = new HashMap<>();
        for (var ref : references) {
            Candidate match;
            if (ref.sourceTripId() != null) {
                match = sources.computeIfAbsent(ref.sourceTripId(), tripId -> source(principal, tripId).stream()
                        .collect(Collectors.toMap(Candidate::reference, Function.identity()))).get(ref);
                if (match == null) throw new TravelerNotFoundException();
            } else if (ref.travelerId().equals(principal.userId())) {
                match = self(principal);
            } else {
                var profile = account.get(ref.travelerId());
                if (profile == null) throw new SavedTravelerNotFoundException();
                match = new Candidate(ref, profile.id(), profile.details());
            }
            candidates.put(ref, match);
        }
        return candidates;
    }

    List<Resolved> resolve(AuthPrincipal principal, UUID targetTripId, List<Selection> selections) {
        var references = selections.stream().filter(selection -> selection.reuse() != null)
                .map(selection -> selection.reuse().reference()).toList();
        if (targetTripId != null && references.stream().anyMatch(ref -> targetTripId.equals(ref.sourceTripId()))) {
            throw new InvalidTripException("A trip cannot import its own travelers");
        }
        var available = candidates(principal, references);
        return selections.stream().map(selection -> {
            if (selection.reuse() != null) {
                var person = available.get(selection.reuse().reference());
                if (!person.details().equals(selection.reuse().details())) throw new TravelerReviewStaleException();
                return new Resolved(person.personKey(), person.details());
            }
            UUID key = selection.saveForFuture() ? create(principal, selection.details()).id() : null;
            return new Resolved(key, selection.details());
        }).toList();
    }
}
