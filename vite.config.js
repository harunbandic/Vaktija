import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' da build radi i kad se učita iz lokalnog foldera (Android WebView / Capacitor)
export default defineConfig({
  base: './',
  plugins: [react()],
});
