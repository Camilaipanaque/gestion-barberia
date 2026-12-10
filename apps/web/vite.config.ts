/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo, las rutas /api usan el proxy hacia NestJS local. En Pages, VITE_API_BASE_URL apunta a Railway.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: [],
    include: ['tests/**/*.spec.{ts,tsx}', 'src/**/*.spec.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: [
        'src/app/customer-landing.tsx',
        'src/app/inventory-app.tsx',
        'src/app/modules-app.tsx',
      ],
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: '../../apps/coverage/vitest_2026-12-10_final',
    },
  },
});
