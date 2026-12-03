export const APP_STORAGE_PREFIX = 'poente:';

export const localStorageKeys = {
  accessToken: `${APP_STORAGE_PREFIX}accessToken`,
  user: `${APP_STORAGE_PREFIX}user`,
  atlasPanelClosed: `${APP_STORAGE_PREFIX}atlasPanelClosed`,
  atlasMode: `${APP_STORAGE_PREFIX}atlasMode`,
  itineraryView: `${APP_STORAGE_PREFIX}itineraryView`,
} as const;

export const sessionStorageKeys = {
  postLoginRedirect: `${APP_STORAGE_PREFIX}postLoginRedirect`,
  lazyRetry: `${APP_STORAGE_PREFIX}lazyRetry`,
} as const;
