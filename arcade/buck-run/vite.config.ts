import { defineConfig } from 'vite';

// Buck Run is published under /arcade/buck-run/ on forgerdigitalsolutions.com.
// The base path can be overridden for a standalone host with BUCK_RUN_BASE=./.
export default defineConfig({
  base: process.env.BUCK_RUN_BASE ?? '/arcade/buck-run/',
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
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
  },
});
