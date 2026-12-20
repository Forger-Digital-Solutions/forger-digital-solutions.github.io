import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.JUNGLE_SWING_BASE ?? '/arcade/jungle-swing/',
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
  server: { host: '127.0.0.1', port: 5176 },
  preview: { host: '127.0.0.1', port: 4176 },
});
