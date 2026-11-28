import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
// In dev, /api is proxied to the backend on :4000. In production the backend serves this build.
export default defineConfig({ plugins: [react()], server: { proxy: { '/api': 'http://localhost:4000' } } });
