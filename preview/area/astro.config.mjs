import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';

// Separate source tree. The normal project never discovers these pages.
export default defineConfig({
  srcDir: './preview/area',
  cacheDir: './node_modules/.astro-area',
  devToolbar: { enabled: false },
  vite: {
    cacheDir: 'node_modules/.vite-area',
    plugins: [{
      name: 'area-offline',
      // The contextual chat actions import PDF/auth eagerly. Only render shell navigation.
      resolveId(id, importer) {
        if (id === './chat/MobileChatDock.js' && importer?.endsWith('/AppMobileDock.tsx')) {
          return 'virtual:area-no-chat';
        }
      },
      load(id) {
        if (id === 'virtual:area-no-chat') return 'export const MobileChatDock = () => null';
      },
      enforce: 'pre',
      transform(css, path) {
        if (path.split('?')[0].endsWith('/src/styles/global.css')) {
          return css.split('\n').filter(line => !line.includes('fonts.googleapis.com')).join('\n');
        }
      },
    }],
  },
  integrations: [
    react(),
    tailwind({ configFile: './preview/area/tailwind.config.mjs', applyBaseStyles: false }),
    {
      name: 'area-local',
      hooks: {
        'astro:config:setup': ({ command }) => {
          if (command !== 'dev') throw new Error('Prévia exclusiva de desenvolvimento.');
        },
      },
    },
  ],
});
