import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: {
    modulePreload: false,
    sourcemap: false,
    cssCodeSplit: false,
    rollupOptions: { output: { format: 'iife', inlineDynamicImports: true } },
  },
  plugins: [
    react(),
    {
      name: 'local-file-entry',
      apply: 'build',
      // file:// documents cannot rely on cross-origin module fetches.
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          return html
            .replace('<script type="module" crossorigin', '<script defer')
            .replace(
              '<link rel="stylesheet" crossorigin',
              '<link rel="stylesheet"',
            );
        },
      },
    },
  ],
});
