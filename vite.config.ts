import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const REFERENCED_AISTUDIO_ASSETS = new Set<string>();

export default defineConfig(() => {
  const rootDir = import.meta.dirname;
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.ico',
          'apple-touch-icon.png',
          'basis-logo.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'BASIS',
          short_name: 'BASIS',
          description:
            'Gerador corporativo de logs ARM, BRM e comunicações padrão para analistas SAP Basis.',
          theme_color: '#003865',
          background_color: '#F4F6F9',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          launch_handler: {
            client_mode: ['focus-existing', 'auto'],
          },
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
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            'assets/aistudio/WhatsApp_*',
            'assets/aistudio/image_*',
            'assets/aistudio/*.markdown',
            'assets/document-export-vendor-*.js',
            'assets/spreadsheet-vendor-*.js',
            'assets/pdfjs-vendor-*.js',
            'assets/html2canvas-*.js',
            'assets/ExtratorSu53View-*.js',
            'assets/MonitoramentoGrcView-*.js',
            'assets/su53ImageOcr-*.js',
            'assets/FileBackstageView-*.js',
            'tesseract/**',
            'pdfjs/**',
          ],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^\/assets\/.*\.js$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'app-lazy-chunks',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/(?:tesseract\.js-core|@tesseract\.js-data)\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'su53-ocr-cdn-assets',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/tesseract\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'su53-ocr-assets',
                expiration: {
                  maxEntries: 16,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^\/pdfjs\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'su53-pdfjs-assets',
                expiration: {
                  maxEntries: 8,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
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
          type: 'module',
        },
      }),
      // Serves and copies Tesseract OCR & PDF.js worker assets locally (same origin)
      {
        name: 'su53-local-runtime-assets',
        configureServer(server) {
          const mounts = [
            {prefix: '/tesseract/worker/', dir: path.resolve(rootDir, 'node_modules/tesseract.js/dist')},
            {prefix: '/tesseract/core/', dir: path.resolve(rootDir, 'node_modules/tesseract.js-core')},
            {prefix: '/tesseract/lang/', dir: path.resolve(rootDir, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int')},
            {prefix: '/pdfjs/', dir: path.resolve(rootDir, 'node_modules/pdfjs-dist/build')},
          ];
          const mimeFor = (filePath: string): string => {
            if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
            if (filePath.endsWith('.wasm')) return 'application/wasm';
            if (filePath.endsWith('.gz')) return 'application/gzip';
            if (filePath.endsWith('.json')) return 'application/json; charset=utf-8';
            return 'application/octet-stream';
          };
          server.middlewares.use((req, res, next) => {
            const urlPath = (req.url || '').split('?')[0];
            for (const mount of mounts) {
              if (!urlPath.startsWith(mount.prefix)) continue;
              const rel = decodeURIComponent(urlPath.slice(mount.prefix.length)).replace(/^\/+/, '');
              if (!rel || rel.includes('..')) break;
              const candidate = path.resolve(mount.dir, rel);
              if (!candidate.startsWith(mount.dir + path.sep) && candidate !== mount.dir) break;
              if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
                res.setHeader('Content-Type', mimeFor(candidate));
                res.setHeader('Cache-Control', 'public, max-age=86400');
                fs.createReadStream(candidate).pipe(res);
                return;
              }
            }
            next();
          });
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(rootDir, 'dist');
          if (!fs.existsSync(distDir)) return;
          const staticRuntimeMounts: Array<{
            src: string;
            dest: string;
            filter: (filePath: string) => boolean;
          }> = [
            {
              src: path.resolve(rootDir, 'node_modules/tesseract.js/dist'),
              dest: path.resolve(distDir, 'tesseract/worker'),
              filter: (filePath) =>
                fs.statSync(filePath).isDirectory() ||
                path.basename(filePath) === 'worker.min.js' ||
                path.basename(filePath) === 'worker.min.js.LICENSE.txt',
            },
            {
              src: path.resolve(rootDir, 'node_modules/tesseract.js-core'),
              dest: path.resolve(distDir, 'tesseract/core'),
              filter: (filePath) =>
                fs.statSync(filePath).isDirectory() ||
                /^tesseract-core(?:-(?:relaxed)?simd)?-lstm\.wasm\.js$/.test(
                  path.basename(filePath)
                ),
            },
            {
              src: path.resolve(rootDir, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int'),
              dest: path.resolve(distDir, 'tesseract/lang'),
              filter: (filePath) =>
                fs.statSync(filePath).isDirectory() ||
                filePath.endsWith('.traineddata.gz'),
            },
            {
              src: path.resolve(rootDir, 'node_modules/pdfjs-dist/build'),
              dest: path.resolve(distDir, 'pdfjs'),
              filter: (filePath) =>
                fs.statSync(filePath).isDirectory() ||
                path.basename(filePath) === 'pdf.worker.min.mjs',
            },
          ];
          for (const mount of staticRuntimeMounts) {
            if (fs.existsSync(mount.src)) {
              fs.cpSync(mount.src, mount.dest, {
                recursive: true,
                force: true,
                filter: mount.filter,
              });
            }
          }
        },
      },
      // Copies src/assets into dist/ and prunes unreferenced uploaded attachments
      // from dist/assets/aistudio so static deployments do not serve dead assets.
      {
        name: 'optimize-dist-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }

          const distAiStudioDir = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAiStudioDir)) {
            for (const entry of fs.readdirSync(distAiStudioDir)) {
              if (!REFERENCED_AISTUDIO_ASSETS.has(entry)) {
                fs.rmSync(path.join(distAiStudioDir, entry), {recursive: true, force: true});
              }
            }
          }
        },
      },
    ],
    build: {
      sourcemap: false,
      reportCompressedSize: true,
      rolldownOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'icons-vendor';
            }
            if (id.includes('node_modules/jspdf/') || id.includes('node_modules/docx/')) {
              return 'document-export-vendor';
            }
            if (id.includes('node_modules/xlsx/')) {
              return 'spreadsheet-vendor';
            }
            if (id.includes('node_modules/pdfjs-dist/')) {
              return 'pdfjs-vendor';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
