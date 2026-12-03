import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { buildSharedItineraryHtml, injectAppUrlMeta } from './src/shared/environment/html-meta';
import { parseRuntimeConfig } from './src/shared/environment/runtime-config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function poenteHtmlMetaPlugin(appUrl: string): Plugin {
  return {
    name: 'poente-html-meta',
    enforce: 'post',
    transformIndexHtml(html) {
      return injectAppUrlMeta(html, appUrl);
    },
    generateBundle(_options, bundle) {
      const indexAsset = bundle['index.html'];
      if (!indexAsset || indexAsset.type !== 'asset' || typeof indexAsset.source !== 'string') {
        throw new Error('Expected built index.html asset during Vite bundle generation.');
      }
      this.emitFile({
        type: 'asset',
        fileName: 'itinerary.html',
        source: buildSharedItineraryHtml(indexAsset.source, appUrl),
      });
    },
  };
}

export default defineConfig(({ mode, isPreview }) => {
  const config = isPreview ? null : parseRuntimeConfig(loadEnv(mode, __dirname, 'VITE_'));
  const appUrl = config?.appUrl ?? 'http://localhost:3000';

  return {
    plugins: [react(), tailwindcss(), poenteHtmlMetaPlugin(appUrl)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 3000,
      host: true,
      strictPort: true,
    },
    build: {
      target: 'es2022',
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
