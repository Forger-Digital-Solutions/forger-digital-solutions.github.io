import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.RAGDOLL_RAMPAGE_BASE ?? '/arcade/ragdoll-rampage/',
  build: {
    target: 'es2020',
    sourcemap: false,
    chunkSizeWarningLimit: 1800,
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
          matter: ['matter-js'],
        },
      },
    },
  },
  server: { host: '127.0.0.1', port: 5175 },
  preview: { host: '127.0.0.1', port: 4175 },
});
