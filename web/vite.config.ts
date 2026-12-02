import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { parseRuntimeConfig } from './src/shared/environment/runtime-config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({ mode, isPreview }) => {
  if (!isPreview) {
    parseRuntimeConfig(loadEnv(mode, __dirname, 'VITE_'));
  }

  return {
    plugins: [react(), tailwindcss()],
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
