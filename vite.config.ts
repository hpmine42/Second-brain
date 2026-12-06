import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.BASE_PATH || '/';
if (!base.startsWith('/') || !base.endsWith('/') || base.includes('..')) {
  throw new Error('BASE_PATH must begin and end with / and must not contain ..');
}
export default defineConfig({
  base,
  plugins: [react(), VitePWA({
    registerType: 'prompt',
    injectRegister: null,
    includeAssets: ['mark.svg', 'mark-maskable.svg', 'icons/*.png'],
    manifest: {
      name: 'SECOND BRAIN', short_name: 'Second Brain', description: 'A private home for notes and ideas.',
      id: './', start_url: './', scope: './', display: 'standalone',
      theme_color: '#f7f6f0', background_color: '#f7f6f0', categories: ['productivity', 'utilities'],
      icons: [
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: { globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,webmanifest}'], navigateFallback: 'index.html', cleanupOutdatedCaches: true },
  })],
  server: { host: '0.0.0.0', allowedHosts: true }, preview: { host: '0.0.0.0', allowedHosts: true },
});
