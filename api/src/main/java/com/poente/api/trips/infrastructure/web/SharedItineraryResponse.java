package com.poente.api.trips.infrastructure.web;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.poente.api.trips.application.TripSharingUseCase.SharedItinerary;
import com.poente.api.trips.domain.Activity;
import com.poente.api.trips.domain.ItineraryDay;
import com.poente.api.trips.domain.ScheduledActivity;
import com.poente.api.trips.domain.TripExpense;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record SharedItineraryResponse(
        String title, String country, List<String> destinations, LocalDate startDate, LocalDate endDate,
        List<Day> days, Budget budget, List<Expense> expenses) {

    static SharedItineraryResponse from(SharedItinerary shared) {
        var trip = shared.trip();
        var itinerary = shared.itinerary();
        var budget = itinerary.budget();
        int fractionDigits = trip.currencyFractionDigits();
        return new SharedItineraryResponse(trip.name(), trip.country().name(), trip.destinations(),
                trip.startDate(), trip.endDate(),
                itinerary.days().stream().map(day -> Day.from(day, shared.includeCosts(), fractionDigits)).toList(),
                shared.includeCosts() ? new Budget(budget.currency(), budget.total()) : null,
                shared.includeCosts()
                        ? itinerary.expenses().stream().map(expense -> Expense.from(expense, fractionDigits)).toList()
                        : null);
    }

    public record Budget(String currency, String total) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Expense(String title, String category, String costAmount, String notes) {
        static Expense from(TripExpense expense, int fractionDigits) {
            return new Expense(
                    expense.title(),
                    expense.category().wireValue(),
                    expense.costAmount().setScale(fractionDigits).toPlainString(),
                    expense.notes());
        }
    }

    public record Day(LocalDate date, List<Item> spans, List<Item> timed, List<Item> untimed) {
        static Day from(ItineraryDay day, boolean includeCosts, int fractionDigits) {
            return new Day(day.date(),
                    day.banners().stream().map(activity -> Item.from(activity, includeCosts, fractionDigits)).toList(),
                    day.timedItems().stream().map(ScheduledActivity::activity)
                            .map(activity -> Item.from(activity, includeCosts, fractionDigits)).toList(),
                    day.untimedItems().stream().map(activity -> Item.from(activity, includeCosts, fractionDigits)).toList());
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Item(String title, LocalDate startDate, LocalDate endDate,
            @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "HH:mm") LocalTime startTime,
            @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "HH:mm") LocalTime endTime,
            Place place, String costAmount) {
        static Item from(Activity activity, boolean includeCosts, int fractionDigits) {
            var place = activity.place();
            return new Item(activity.title(), activity.startDate(), activity.endDate(), activity.startTime(), activity.endTime(),
                    place == null ? null : new Place(place.placeId(), place.displayName(), place.formattedAddress()),
                    includeCosts && activity.costAmount() != null
                            ? activity.costAmount().setScale(fractionDigits).toPlainString() : null);
        }
    }

    public record Place(String id, String name, String address) {}
}
