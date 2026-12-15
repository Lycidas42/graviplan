import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Generatorläufe sind teuer: Dateien nacheinander und ohne Isolation, damit tests/plans.ts
  // jeden Plan nur einmal berechnet.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000, fileParallelism: false, isolate: false },
});
