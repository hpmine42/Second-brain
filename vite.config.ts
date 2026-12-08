import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.BASE_PATH || '/';
if (!base.startsWith('/') || !base.endsWith('/') || base.includes('..')) {
  throw new Error('BASE_PATH must begin and end with / and must not contain ..');
}
// Pages cannot set response headers. Apply a restrictive meta policy to production
// HTML only; Vite's development client needs its own injected scripts and socket.
function productionCsp(): Plugin {
  return {
    name: 'production-content-security-policy', apply: 'build',
    transformIndexHtml: { order: 'pre', handler(html) {
      const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
      if (scripts.length !== 1 || !scripts[0]?.[1]) throw new Error('Expected exactly one inline theme script for CSP.');
      const hash = createHash('sha256').update(scripts[0][1], 'utf8').digest('base64');
      const policy = `default-src 'self'; script-src 'self' 'sha256-${hash}'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-src 'none'`;
      if (!html.includes('<meta charset="UTF-8" />')) throw new Error('Expected charset marker for production CSP.');
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`);
    } },
  };
}
export default defineConfig({
  base,
  plugins: [productionCsp(), react(), VitePWA({
    registerType: 'prompt',
    injectRegister: null,
    includeAssets: ['mark.svg', 'mark-maskable.svg', 'icons/*.png'],
    manifest: {
      name: 'SECOND BRAIN', short_name: 'Second Brain', description: 'Ein privater Ort für deine Notizen und Ideen.', lang: 'de',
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
