import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'FORM & FIT',
          short_name: 'FORM & FIT',
          description:
            "FORM & FIT — MEN'S WEAR. Perfect style for every man. Explore signature runway looks and in-store collections.",
          theme_color: '#080809',
          background_color: '#080809',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          // Precache only essential static app-shell assets (never all clothing photos)
          globPatterns: ['**/*.{js,css,html,ico,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**', '**/src/assets/images/**'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/sw\.js$/, /^\/workbox-.*\.js$/],
          runtimeCaching: [
            {
              urlPattern: ({url}) => url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({url}) => url.pathname.startsWith('/assets/aistudio/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'ff-store-photos',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 60 * 24, // 24 hours max so photos never stay stale indefinitely
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'guard-no-secret-leak',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          if (!fs.existsSync(distDir)) return;

          const runtimeSecrets = [
            process.env.SUPABASE_SECRET_KEY,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            process.env.FIREBASE_PRIVATE_KEY,
          ].filter((v): v is string => typeof v === 'string' && v.trim().length >= 12);

          const rawSecretPatterns = [
            /sb_secret_[A-Za-z0-9_-]{8,}/,
            /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
          ];

          const codeRefPatterns = [
            /process\.env\.SUPABASE_SECRET_KEY/,
            /import\.meta\.env\.SUPABASE_SECRET_KEY/,
            /process\.env\.SUPABASE_SERVICE_ROLE_KEY/,
            /import\.meta\.env\.SUPABASE_SERVICE_ROLE_KEY/,
            /process\.env\.FIREBASE_PRIVATE_KEY/,
            /import\.meta\.env\.FIREBASE_PRIVATE_KEY/,
          ];

          const stripJsComments = (src: string): string =>
            src
              .replace(/\/\*[\s\S]*?\*\//g, '')
              .replace(/^\s*\/\/.*$/gm, '');

          const walkJs = (dir: string): string[] => {
            const out: string[] = [];
            for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
              const full = path.join(dir, entry.name);
              if (entry.isDirectory()) out.push(...walkJs(full));
              else if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs') || entry.name.endsWith('.html')) {
                out.push(full);
              }
            }
            return out;
          };

          for (const file of walkJs(distDir)) {
            const content = fs.readFileSync(file, 'utf8');
            for (const pat of rawSecretPatterns) {
              if (pat.test(content)) {
                throw new Error(`Security guard blocked build: secret value pattern detected in ${path.relative(distDir, file)}`);
              }
            }
            const stripped = stripJsComments(content);
            for (const pat of codeRefPatterns) {
              if (pat.test(stripped)) {
                throw new Error(`Security guard blocked build: secret reference pattern detected in ${path.relative(distDir, file)}`);
              }
            }
            for (const secretVal of runtimeSecrets) {
              if (content.includes(secretVal.trim())) {
                throw new Error(`Security guard blocked build: server secret value leaked into ${path.relative(distDir, file)}`);
              }
            }
          }
        },
      },
      {
        name: 'dev-sw-kill-switch',
        apply: 'serve',
        configureServer(server) {
          const swKillSwitch = [
            'self.addEventListener("install", () => self.skipWaiting());',
            'self.addEventListener("activate", (event) => {',
            '  event.waitUntil((async () => {',
            '    try {',
            '      const keys = await caches.keys();',
            '      await Promise.all(keys.map((k) => caches.delete(k)));',
            '    } catch {}',
            '    try {',
            '      await self.registration.unregister();',
            '    } catch {}',
            '  })());',
            '});',
            '',
          ].join('\n');

          const devManifest = JSON.stringify(
            {
              id: '/',
              name: 'FORM & FIT',
              short_name: 'FORM & FIT',
              theme_color: '#080809',
              background_color: '#080809',
              display: 'standalone',
              start_url: '/',
              scope: '/',
              icons: [
                { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
                { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
              ],
            },
            null,
            2
          );

          server.middlewares.use((req, res, next) => {
            const rawUrl = req.url || '';
            const pathname = rawUrl.split('?')[0];
            if (pathname === '/dev-sw.js' || pathname === '/sw.js') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
              res.setHeader('Service-Worker-Allowed', '/');
              res.end(swKillSwitch);
              return;
            }
            if (pathname === '/registerSW.js') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
              res.end('// dev service worker registration disabled\n');
              return;
            }
            if (pathname === '/manifest.webmanifest') {
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-cache');
              res.end(devManifest);
              return;
            }
            next();
          });
        },
      },
    ],
    // Strictly allow only VITE_-prefixed public variables in browser bundles.
    envPrefix: ['VITE_'],
    build: {
      minify: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('/three/')) return 'vendor-three';
            if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase';
            if (id.includes('/@supabase/')) return 'vendor-supabase';
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router')) {
              return 'vendor-react';
            }
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: [
        'react',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-dom',
        'react-dom/client',
        'react-router-dom',
        'lucide-react',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'firebase/storage',
        '@supabase/supabase-js',
        'three',
        'three/addons/environments/RoomEnvironment.js',
      ],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
