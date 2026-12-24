import { defineConfig } from 'vitest/config';

// Tests use their own database, so they never touch the app's data.
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error('TEST_DATABASE_URL is not set. Run: docker compose run --rm app npm test');
process.env.DATABASE_URL = testUrl;

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: 'tests/setup.ts',
    fileParallelism: false, // the test files share one database
  },
});
