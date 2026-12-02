import {cloudflare} from '@cloudflare/vite-plugin';
import {defineConfig} from 'vite';

export default defineConfig({
  plugins:[cloudflare()],
  // Keep the existing browser-native modules and import map intact on both hosts.
  publicDir:'dist',
  build:{outDir:'.cloudflare/atlas-client',rollupOptions:{input:'worker/client-entry.js'}}
});
