import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// TODO(security): Local single-player client-side game; server auth/CSRF/TLS headers are N/A in local dev.
// Dev server is explicitly restricted to 127.0.0.1 (never 0.0.0.0) with strict security headers.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    headers: {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    },
  },
});
