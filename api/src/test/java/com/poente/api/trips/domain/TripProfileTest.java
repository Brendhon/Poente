package com.poente.api.trips.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;

class TripProfileTest {

    @Test
    void emptyProfileHasNullScalarsAndEmptyInterests() {
        TripProfile empty = TripProfile.empty();

        assertThat(empty.travelerCount()).isNull();
        assertThat(empty.groupComposition()).isNull();
        assertThat(empty.budgetTier()).isNull();
        assertThat(empty.pace()).isNull();
        assertThat(empty.tripInterests()).isEmpty();
        assertThat(empty.groupConstraints()).isNull();
    }

    @Test
    void enforcesTravelerCountBounds() {
        assertThat(new TripProfile(1, null, null, null, null, null).travelerCount()).isEqualTo(1);
        assertThat(new TripProfile(99, null, null, null, null, null).travelerCount()).isEqualTo(99);

        assertThatThrownBy(() -> new TripProfile(0, null, null, null, null, null))
                .isInstanceOf(InvalidTripException.class)
                .hasMessageContaining("travelerCount");
        assertThatThrownBy(() -> new TripProfile(-2, null, null, null, null, null))
                .isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> new TripProfile(100, null, null, null, null, null))
                .isInstanceOf(InvalidTripException.class);
    }

    @Test
    void parsesEnumsCaseInsensitivelyAndRejectsInvalidCodes() {
        assertThat(GroupComposition.fromCode(" Couple ")).isEqualTo(GroupComposition.COUPLE);
        assertThat(GroupComposition.fromCode("FAMILY_WITH_KIDS")).isEqualTo(GroupComposition.FAMILY_WITH_KIDS);
        assertThat(BudgetTier.fromCode(" Moderate ")).isEqualTo(BudgetTier.MODERATE);
        assertThat(TripPace.fromCode(" BALANCED ")).isEqualTo(TripPace.BALANCED);

        assertThatThrownBy(() -> GroupComposition.fromCode("unknown"))
                .isInstanceOf(InvalidTripException.class)
                .hasMessageContaining("groupComposition");
        assertThatThrownBy(() -> GroupComposition.fromCode(" "))
                .isInstanceOf(InvalidTripException.class);
        assertThatThrownBy(() -> BudgetTier.fromCode("ultra"))
                .isInstanceOf(InvalidTripException.class)
                .hasMessageContaining("budgetTier");
        assertThatThrownBy(() -> TripPace.fromCode("fast"))
                .isInstanceOf(InvalidTripException.class)
                .hasMessageContaining("pace");
    }

    @Test
    void normalizesDeduplicatesAndCapsInterests() {
        TripProfile profile = new TripProfile(
                2,
                GroupComposition.COUPLE,
                BudgetTier.COMFORT,
                TripPace.RELAXED,
                List.of(" Gastronomy ", "culture", "GASTRONOMY", "   ", "Nature"),
                "  Sem escadas  ");

        assertThat(profile.tripInterests()).containsExactly("gastronomy", "culture", "nature");
        assertThat(profile.groupConstraints()).isEqualTo("Sem escadas");

        assertThatThrownBy(() -> new TripProfile(
                        null, null, null, null, List.of("x".repeat(51)), null))
                .isInstanceOf(InvalidTripException.class);

        List<String> tooMany = java.util.stream.IntStream.rangeClosed(1, 21)
                .mapToObj(i -> "tag-" + i)
                .toList();
        assertThatThrownBy(() -> new TripProfile(null, null, null, null, tooMany, null))
                .isInstanceOf(InvalidTripException.class);
    }

    @Test
    void normalizesBlankConstraintsToNullAndEnforcesMaxLength() {
        TripProfile blank = new TripProfile(null, null, null, null, Collections.emptyList(), "   ");
        assertThat(blank.groupConstraints()).isNull();

        TripProfile maxLen = new TripProfile(null, null, null, null, null, "a".repeat(500));
        assertThat(maxLen.groupConstraints()).hasSize(500);

        assertThatThrownBy(() -> new TripProfile(null, null, null, null, null, "a".repeat(501)))
                .isInstanceOf(InvalidTripException.class)
                .hasMessageContaining("groupConstraints");
    }
}
