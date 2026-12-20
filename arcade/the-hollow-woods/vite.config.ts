import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.HOLLOW_WOODS_BASE ?? '/arcade/the-hollow-woods/',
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
