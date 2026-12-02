import '@fontsource/lora/500.css';
import '@fontsource/lora/500-italic.css';
import '@fontsource/lora/600.css';
import '@fontsource/lora/700.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { configureApiClient } from '@/shared/api/http-client';
import { getRuntimeConfig } from '@/shared/environment/runtime-config';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found.');
}

configureApiClient(getRuntimeConfig().apiBaseUrl);

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
