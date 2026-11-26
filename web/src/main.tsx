import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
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
    rootEl.innerHTML = `<div style="padding:2rem;font-family:Poppins,sans-serif;color:#e0e1dd;background:#0d1b2a;min-height:100vh"><h1>Falha ao iniciar o Afora</h1><p style="color:#a9b4c2">${detail}</p></div>`;
  }
}

void bootstrap();
