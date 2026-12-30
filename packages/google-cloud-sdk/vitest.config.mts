import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('./src', import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      {
        find: /^@anthropic-ai\/google-cloud-sdk\/(.*)$/,
        replacement: `${src}/$1`,
      },
      {
        find: /^@anthropic-ai\/google-cloud-sdk$/,
        replacement: `${src}/index.ts`,
      },
    ],
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
  },
});
