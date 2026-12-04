import { defineConfig } from 'vite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';

const offlineCsp = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  base: './',
  plugins: [
    react(),
    {
      name: 'bundled-license-notices',
      apply: 'build',
      generateBundle(_options, bundle) {
        const roots = new Set<string>();
        for (const output of Object.values(bundle)) {
          if (output.type !== 'chunk') continue;
          for (const id of output.moduleIds) {
            const normalized = id.replace(/\\/g, '/').replace(/^\0+/, '');
            const start = normalized.lastIndexOf('/node_modules/');
            if (start < 0) continue;
            const base = normalized.slice(0, start + '/node_modules/'.length);
            const parts = normalized.slice(base.length).split('/');
            const name = parts.slice(0, parts[0].startsWith('@') ? 2 : 1).join('/');
            if (name) roots.add(base + name);
          }
        }
        const notices = [...roots].sort().map((dir) => {
          const info = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as {
            name: string; version: string; license?: string;
          };
          const texts = readdirSync(dir, { withFileTypes: true })
            .filter((entry) => entry.isFile() && /licen[cs]e|^notice(?:\.|$)|copying|^feel-free(?:\.|$)/i.test(entry.name))
            .map((entry) => readFileSync(join(dir, entry.name), 'utf8').trim());
          return [`${info.name} ${info.version} (${info.license ?? 'see below'})`, ...texts].join('\n\n');
        });
        this.emitFile({ type: 'asset', fileName: 'third-party-notices.txt', source: notices.join('\n\n' + '='.repeat(72) + '\n\n') + '\n' });
      },
    },
    {
      name: 'offline-production-csp',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: offlineCsp }, injectTo: 'head-prepend' },
      ],
    },
  ],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
