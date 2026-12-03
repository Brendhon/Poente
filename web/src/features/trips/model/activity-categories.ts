import type { ActivityType } from '../api/activities-api';

export interface ActivitySubTypeOption {
  value: string;
  label: string;
}

export interface ActivityCategoryMeta {
  value: ActivityType;
  label: string;
  description: string;
  badgeVariant: ActivityType;
  subTypes: readonly ActivitySubTypeOption[];
}

export const ACTIVITY_CATEGORIES: readonly ActivityCategoryMeta[] = [
  {
    value: 'accommodation',
    label: 'Acomodação',
    description: 'Hotéis, pousadas, hostels e estadias de vários dias.',
    badgeVariant: 'accommodation',
    subTypes: [
      { value: 'hotel', label: 'Hotel' },
      { value: 'motel', label: 'Motel' },
      { value: 'hostel', label: 'Hostel' },
      { value: 'guest_house', label: 'Casa de hóspedes' },
      { value: 'bed_and_breakfast', label: 'Pousada / B&B' },
    ],
  },
  {
    value: 'transportation',
    label: 'Transporte',
    description:
      'Voos, viagens de carro, ônibus, aeroportos, trens, traslados, aluguel e estacionamento.',
    badgeVariant: 'transportation',
    subTypes: [
      { value: 'airport', label: 'Aeroporto' },
      { value: 'train_station', label: 'Estação de trem' },
      { value: 'bus_station', label: 'Rodoviária' },
      { value: 'subway_station', label: 'Estação de metrô' },
      { value: 'transit_station', label: 'Terminal de transporte' },
      { value: 'ferry_terminal', label: 'Terminal marítimo / balsa' },
      { value: 'taxi_stand', label: 'Ponto de táxi' },
      { value: 'car_rental', label: 'Aluguel de carro' },
      { value: 'parking', label: 'Estacionamento' },
      { value: 'gas_station', label: 'Posto de combustível' },
    ],
  },
  {
    value: 'food',
    label: 'Alimentação',
    description: 'Restaurantes, cafés, padarias, bares e experiências gastronômicas.',
    badgeVariant: 'food',
    subTypes: [
      { value: 'restaurant', label: 'Restaurante' },
      { value: 'cafe', label: 'Café' },
      { value: 'bar', label: 'Bar' },
      { value: 'bakery', label: 'Padaria' },
      { value: 'coffee_shop', label: 'Cafeteria' },
      { value: 'tea_house', label: 'Casa de chá' },
      { value: 'ice_cream_shop', label: 'Sorveteria' },
      { value: 'pizza_restaurant', label: 'Pizzaria' },
      { value: 'burger_restaurant', label: 'Hamburgueria' },
      { value: 'steak_house', label: 'Churrascaria / Steakhouse' },
      { value: 'seafood_restaurant', label: 'Frutos do mar' },
      { value: 'italian_restaurant', label: 'Restaurante italiano' },
      { value: 'japanese_restaurant', label: 'Restaurante japonês' },
      { value: 'sushi_restaurant', label: 'Sushi' },
      { value: 'chinese_restaurant', label: 'Restaurante chinês' },
      { value: 'mexican_restaurant', label: 'Restaurante mexicano' },
      { value: 'indian_restaurant', label: 'Restaurante indiano' },
      { value: 'thai_restaurant', label: 'Restaurante tailandês' },
      { value: 'vegetarian_restaurant', label: 'Restaurante vegetariano' },
      { value: 'vegan_restaurant', label: 'Restaurante vegano' },
      { value: 'fast_food_restaurant', label: 'Fast food' },
      { value: 'meal_takeaway', label: 'Comida para viagem' },
      { value: 'meal_delivery', label: 'Entrega de refeições' },
      { value: 'brewery', label: 'Cervejaria' },
      { value: 'winery', label: 'Vinícola' },
      { value: 'distillery', label: 'Destilaria' },
      { value: 'food', label: 'Gastronomia em geral' },
    ],
  },
  {
    value: 'leisure',
    label: 'Lazer',
    description: 'Atrações turísticas, museus, parques, praias, trilhas e passeios.',
    badgeVariant: 'leisure',
    subTypes: [
      { value: 'tourist_attraction', label: 'Atração turística' },
      { value: 'museum', label: 'Museu' },
      { value: 'art_gallery', label: 'Galeria de arte' },
      { value: 'park', label: 'Parque' },
      { value: 'national_park', label: 'Parque nacional' },
      { value: 'historic_site', label: 'Sítio histórico' },
      { value: 'monument', label: 'Monumento' },
      { value: 'statue', label: 'Estátua' },
      { value: 'castle', label: 'Castelo' },
      { value: 'palace', label: 'Palácio' },
      { value: 'church', label: 'Igreja' },
      { value: 'temple', label: 'Templo' },
      { value: 'mosque', label: 'Mesquita' },
      { value: 'synagogue', label: 'Sinagoga' },
      { value: 'library', label: 'Biblioteca' },
      { value: 'theater', label: 'Teatro' },
      { value: 'cinema', label: 'Cinema' },
      { value: 'amusement_park', label: 'Parque de diversões' },
      { value: 'water_park', label: 'Parque aquático' },
      { value: 'aquarium', label: 'Aquário' },
      { value: 'zoo', label: 'Zoológico' },
      { value: 'stadium', label: 'Estádio' },
      { value: 'arena', label: 'Arena' },
      { value: 'bowling_alley', label: 'Boliche' },
      { value: 'casino', label: 'Cassino' },
      { value: 'race_track', label: 'Autódromo / pista' },
      { value: 'golf_course', label: 'Campo de golfe' },
      { value: 'ski_resort', label: 'Estação de esqui' },
      { value: 'hiking_trail', label: 'Trilha' },
      { value: 'beach', label: 'Praia' },
      { value: 'mountain', label: 'Montanha' },
      { value: 'lake', label: 'Lago' },
      { value: 'river', label: 'Rio' },
      { value: 'waterfall', label: 'Cachoeira' },
      { value: 'forest', label: 'Floresta' },
      { value: 'cave', label: 'Caverna' },
      { value: 'volcano', label: 'Vulcão' },
      { value: 'island', label: 'Ilha' },
    ],
  },
  {
    value: 'other',
    label: 'Outro',
    description: 'Compras, farmácia, câmbio, hospitais e serviços gerais.',
    badgeVariant: 'other',
    subTypes: [
      { value: 'shopping_mall', label: 'Shopping' },
      { value: 'grocery_store', label: 'Supermercado' },
      { value: 'pharmacy', label: 'Farmácia' },
      { value: 'bank', label: 'Banco' },
      { value: 'atm', label: 'Caixa eletrônico' },
      { value: 'post_office', label: 'Correios' },
      { value: 'hospital', label: 'Hospital' },
      { value: 'police_station', label: 'Delegacia' },
      { value: 'fire_station', label: 'Corpo de bombeiros' },
      { value: 'landmark', label: 'Ponto de referência' },
      { value: 'point_of_interest', label: 'Ponto de interesse' },
      { value: 'establishment', label: 'Estabelecimento' },
      { value: 'neighborhood', label: 'Bairro' },
      { value: 'locality', label: 'Localidade' },
      { value: 'street_address', label: 'Endereço' },
      { value: 'postal_code', label: 'Código postal' },
      { value: 'country', label: 'País' },
    ],
  },
] as const;

const CATEGORY_MAP = new Map<ActivityType, ActivityCategoryMeta>(
  ACTIVITY_CATEGORIES.map((category) => [category.value, category]),
);

const ACCOMMODATION_PRIMARY_TYPES = [
  'hotel',
  'motel',
  'hostel',
  'guest_house',
  'bed_and_breakfast',
];

export function getCategoryMeta(type: ActivityType): ActivityCategoryMeta {
  return CATEGORY_MAP.get(type) ?? ACTIVITY_CATEGORIES[ACTIVITY_CATEGORIES.length - 1];
}

export function isValidActivitySubType(
  type: ActivityType,
  subType: string | null | undefined,
): boolean {
  if (!subType || subType.trim() === '') {
    return true;
  }
  const normalized = subType.trim();
  return getCategoryMeta(type).subTypes.some((item) => item.value === normalized);
}

export function getSubTypeLabel(
  type: ActivityType,
  subType: string | null | undefined,
): string | null {
  if (!subType || subType.trim() === '') {
    return null;
  }
  const normalized = subType.trim();
  const match = getCategoryMeta(type).subTypes.find((item) => item.value === normalized);
  return match ? match.label : normalized.replaceAll('_', ' ');
}

/**
 * Returns at most 5 primary types matching the backend's PlaceAutocompleteQuery.MAX_PRIMARY_TYPES limit.
 */
export function getAutocompletePrimaryTypes(
  type: ActivityType,
  subType: string | null | undefined,
): string[] | undefined {
  const trimmed = subType?.trim();
  if (trimmed && isValidActivitySubType(type, trimmed)) {
    return [trimmed];
  }
  if (type === 'accommodation') {
    return ACCOMMODATION_PRIMARY_TYPES;
  }
  return undefined;
}
