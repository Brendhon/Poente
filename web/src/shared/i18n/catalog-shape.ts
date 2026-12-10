/** Same keys as the source catalog, with any string values: translations must not drift in shape. */
export type CatalogShape<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : CatalogShape<T[K]>;
};
