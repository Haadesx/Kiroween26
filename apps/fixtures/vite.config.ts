import { defineConfig } from 'vite';

// Relative base so the same build works at / (local preview, explorer) and under /<repo>/fixtures/ (Pages).
// wp1-fixtures adds each page's index.html to build.rollupOptions.input.
export default defineConfig({ base: './', build: { rollupOptions: { input: { index: 'index.html' } } } });
