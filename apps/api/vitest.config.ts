import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    env: {
      DATABASE_URL: 'postgres://docchat:test@localhost:55432/docchat',
      SESSION_SECRET: 'test', UPLOAD_DIR: '/tmp/docchat-test-uploads', ANTHROPIC_API_KEY: '',
    },
    testTimeout: 120000, hookTimeout: 120000, fileParallelism: false,
  },
});
