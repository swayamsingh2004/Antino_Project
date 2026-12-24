import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Builds the React app into /dist, which Express serves.
export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
});
