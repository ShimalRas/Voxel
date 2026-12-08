import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Generation and meshing are CPU-heavy; avoid starving tests with one worker per suite.
    maxWorkers: 2,
  },
});
