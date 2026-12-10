import { describe, expect, it } from 'vitest';
import type { ActivityType } from '../api/activities-api';
import {
  getActivityCategories,
  getAutocompletePrimaryTypes,
  getCategoryMeta,
  getSubTypeLabel,
  isValidActivitySubType,
} from './activity-categories';

const BACKEND_SUBTYPES: Record<ActivityType, readonly string[]> = {
  accommodation: ['hotel', 'motel', 'hostel', 'guest_house', 'bed_and_breakfast'],
  transportation: [
    'airport',
    'train_station',
    'bus_station',
    'subway_station',
    'transit_station',
    'ferry_terminal',
    'taxi_stand',
    'car_rental',
    'parking',
    'gas_station',
  ],
  food: [
    'restaurant',
    'cafe',
    'bar',
    'bakery',
    'meal_takeaway',
    'meal_delivery',
    'food',
    'seafood_restaurant',
    'steak_house',
    'italian_restaurant',
    'chinese_restaurant',
    'japanese_restaurant',
    'mexican_restaurant',
    'indian_restaurant',
    'thai_restaurant',
    'pizza_restaurant',
    'burger_restaurant',
    'sushi_restaurant',
    'vegetarian_restaurant',
    'vegan_restaurant',
    'fast_food_restaurant',
    'ice_cream_shop',
    'coffee_shop',
    'tea_house',
    'brewery',
    'winery',
    'distillery',
  ],
  leisure: [
    'tourist_attraction',
    'museum',
    'art_gallery',
    'amusement_park',
    'aquarium',
    'zoo',
    'park',
    'national_park',
    'historic_site',
    'monument',
    'statue',
    'castle',
    'palace',
    'church',
    'temple',
    'mosque',
    'synagogue',
    'library',
    'theater',
    'cinema',
    'stadium',
    'arena',
    'bowling_alley',
    'casino',
    'race_track',
    'golf_course',
    'ski_resort',
    'water_park',
    'hiking_trail',
    'beach',
    'mountain',
    'lake',
    'river',
    'waterfall',
    'forest',
    'cave',
    'volcano',
    'island',
  ],
  other: [
    'locality',
    'neighborhood',
    'street_address',
    'postal_code',
    'country',
    'point_of_interest',
    'establishment',
    'landmark',
    'shopping_mall',
    'grocery_store',
    'pharmacy',
    'bank',
    'atm',
    'post_office',
    'hospital',
    'police_station',
    'fire_station',
  ],
};

describe('activity-categories', () => {
  it('matches the exact backend subtype taxonomy for all 5 categories', () => {
    const categories = getActivityCategories('pt-BR');
    expect(categories.map((item) => item.value)).toEqual([
      'accommodation',
      'transportation',
      'food',
      'leisure',
      'other',
    ]);

    for (const category of categories) {
      const actual = [...category.subTypes.map((sub) => sub.value)].sort();
      const expected = [...BACKEND_SUBTYPES[category.value]].sort();
      expect(actual).toEqual(expected);
      expect(getCategoryMeta(category.value).label).toBeTruthy();
    }
  });

  it('validates subtypes per category and resolves pt-BR labels', () => {
    expect(isValidActivitySubType('leisure', 'museum')).toBe(true);
    expect(isValidActivitySubType('leisure', 'hotel')).toBe(false);
    expect(isValidActivitySubType('food', '')).toBe(true);
    expect(getSubTypeLabel('leisure', 'museum')).toBe('Museu');
    expect(getSubTypeLabel('leisure', 'museum', 'en')).toBe('Museum');
    expect(getCategoryMeta('food', 'en').label).toBe('Food');
    expect(getSubTypeLabel('food', null)).toBeNull();
  });

  it('never exceeds the backend limit of 5 includedPrimaryTypes for autocomplete', () => {
    expect(getAutocompletePrimaryTypes('accommodation', '')).toHaveLength(5);
    expect(getAutocompletePrimaryTypes('leisure', 'museum')).toEqual(['museum']);
    expect(getAutocompletePrimaryTypes('leisure', '')).toBeUndefined();
    expect(getAutocompletePrimaryTypes('food', '')).toBeUndefined();
  });
});
