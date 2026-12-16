/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// WSL can't see file changes on the Windows drive (/mnt/c/...), so the dev
// server would keep serving stale files there. Poll for changes in that case.
const onWindowsDriveFromWsl = process.platform === 'linux' && process.cwd().startsWith('/mnt/');

// GitHub Pages serves the app from /<repo-name>/. CI sets VITE_BASE
// (see the deploy workflow in stage 6); locally it is "/".
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  server: onWindowsDriveFromWsl ? { watch: { usePolling: true, interval: 300 } } : {},
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
