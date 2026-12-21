import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/shared/**/*.js', 'src/server/**/*.js', 'src/client/**/*.{js,jsx}'],
      exclude: ['src/client/main.jsx'],
      thresholds: { statements: 70, functions: 70, lines: 70, branches: 50 }
    }
  }
});
