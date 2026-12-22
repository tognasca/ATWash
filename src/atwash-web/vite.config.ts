import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
 plugins: [
  react(),
  VitePWA({
   registerType: 'autoUpdate',
   includeAssets: ['favicon.svg','images/lavagem-simples.jpg'],
   manifest: {
    name: 'ATWashControl - Gestão de Lava-Rápido',
    short_name: 'ATWashControl',
    description: 'Seu lava-rápido na palma da mão',
    start_url: '/app',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#64107b',
    icons: [
     {src:'/icon-192.svg',sizes:'any',type:'image/svg+xml',purpose:'any'},
     {src:'/icon-512.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}
    ]
   },
   workbox: {
    navigateFallback: '/index.html',
    maximumFileSizeToCacheInBytes: 7000000,
    globPatterns: ['**/*.{js,css,html,svg,png,woff2,gz}'],
    runtimeCaching: [],
    // The public landing page must always be fetched from the network; do not serve a stale precached index.html for '/'.
    // Keep offline navigation fallback for the authenticated application routes.
    navigateFallbackDenylist: [/^\/$/, /^\/api\//]
   }
  })
 ],
 server: { proxy: { '/api': { target: 'http://localhost:5098', changeOrigin: true } } }
});
