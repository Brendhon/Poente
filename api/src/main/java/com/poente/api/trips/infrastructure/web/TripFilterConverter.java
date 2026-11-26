package com.poente.api.trips.infrastructure.web;

import com.poente.api.trips.domain.TripFilter;
import org.springframework.core.convert.converter.Converter;
import org.springframework.stereotype.Component;

/** Binds the lowercase {@code filter} query value; unknown values surface as 400 INVALID_REQUEST. */
@Component
public class TripFilterConverter implements Converter<String, TripFilter> {

    @Override
    public TripFilter convert(String source) {
        return TripFilter.fromValue(source);
    }
}
