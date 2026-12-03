/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BASE is set by the deploy workflow (e.g. /Kiroween26/); local dev and preview serve from /.
// The jsdom property suites render React 200 times per property; vitest's 5 s default flakes on a loaded
// machine or the CI runner, so the web unit tests get a 30 s per-test budget.
export default defineConfig({ base: process.env.BASE ?? '/', plugins: [react()], test: { testTimeout: 30_000 } });
