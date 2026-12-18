// @ts-check
import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';
import sitemap from '@astrojs/sitemap';

// Lee PUBLIC_SITE_URL desde .env (o desde las variables de Vercel).
// Si no está definida, usa el dominio actual del sitio.
const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');
const site = env.PUBLIC_SITE_URL || 'https://giovanelli.vercel.app';

// https://astro.build/config
export default defineConfig({
  site,
  integrations: [sitemap()],
  build: {
    inlineStylesheets: 'auto',
  },
});
