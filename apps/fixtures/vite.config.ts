import { defineConfig } from 'vite';

// Relative base so the same build works at / (local preview, explorer) and under /<repo>/fixtures/ (Pages).
// Every page is its own HTML input: nested folders keep their paths in dist/.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      input: {
        index: 'index.html',
        cursedCheckout: 'cursed-checkout/index.html',
        cursedConfirmation: 'cursed-checkout/confirmation/index.html',
        hauntedSettings: 'haunted-settings/index.html',
      },
    },
  },
});
