import { defineConfig } from '@playwright/test';

export default defineConfig({
  testMatch: 'stories.spec.ts',
  outputDir: '../node_modules/.cache/storybook-playwright',
  fullyParallel: true,
  workers: 2,
  use: {
    baseURL: process.env.TARGET_URL,
  },
});
