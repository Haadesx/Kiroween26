import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BASE is set by the deploy workflow (e.g. /Kiroween26/); local dev and preview serve from /.
export default defineConfig({ base: process.env.BASE ?? '/', plugins: [react()] });
