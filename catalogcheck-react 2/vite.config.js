import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// server.js embeds Vite during development so the UI and API share one port.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
  },
});
