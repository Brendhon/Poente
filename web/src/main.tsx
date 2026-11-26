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
import { loadRuntimeConfig } from '@/shared/environment/runtime-config';

async function bootstrap() {
  const rootEl = document.getElementById('root');
  if (!rootEl) {
    throw new Error('Root element #root not found.');
  }

  try {
    const config = await loadRuntimeConfig();
    configureApiClient(config.apiBaseUrl);

    createRoot(rootEl).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Erro desconhecido';
    const wrapper = document.createElement('div');
    wrapper.style.cssText =
      "padding:2rem;font-family:'Plus Jakarta Sans',sans-serif;color:#f3efe8;background:#131210;min-height:100vh";

    const heading = document.createElement('h1');
    heading.style.fontFamily = 'Lora,Georgia,serif';
    heading.textContent = 'Falha ao iniciar o Poente';

    const message = document.createElement('p');
    message.style.color = '#b4aca2';
    message.textContent = detail;

    wrapper.append(heading, message);
    rootEl.replaceChildren(wrapper);
  }
}

void bootstrap();
