import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Relative base so the static build works on GitHub Pages (/typely/) and locally (/).
  base: './',
  test: {
    include: ['src/__tests__/**/*.test.ts'],
    environment: 'node',
  },
});
