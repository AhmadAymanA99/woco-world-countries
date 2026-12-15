import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Arabic messages are their own file (src/i18n/config.js), fetched once the app starts.
// This writes that file's hashed name into index.html as
// <meta name="woco-ar-messages" content="/assets/translation-….js">, and renderPage
// (utils/pageHtml.js) turns it into a preload on Arabic pages, so the file downloads
// alongside the app instead of after it.
function arabicMessagesHint() {
  return {
    name: 'woco-arabic-messages-hint',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunk = Object.values(ctx.bundle || {}).find((c) =>
          c.type === 'chunk' && c.facadeModuleId?.replace(/\\/g, '/').endsWith('/src/locales/ar/translation.json'));
        if (!chunk) throw new Error('arabicMessagesHint: no chunk for src/locales/ar/translation.json');
        return [{ tag: 'meta', attrs: { name: 'woco-ar-messages', content: `/${chunk.fileName}` }, injectTo: 'head' }];
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), arabicMessagesHint()],
  server: {
    port: 3000,
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
  preview: { port: 3000 },
  build: {
    // Vercel serves this folder (see vercel.json).
    outDir: 'build',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              // The libraries every page needs go in their own file. It changes only when
              // one of them is upgraded, so browsers keep it cached across deploys and
              // re-download just the app's own code. Libraries used by one page (charts,
              // maps, the editor) stay in that page's file.
              name: 'vendor',
              test: /node_modules[\\/](react|react-dom|scheduler|react-router|@tanstack|i18next|react-i18next|html-parse-stringify|void-elements|axios|react-hot-toast|goober|lucide-react)[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    include: ['src/**/*.test.{js,jsx}', 'tests/**/*.test.js'],
  },
});
