import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { siteConfig } from './src/config/site';

export default defineConfig({
  site: siteConfig.siteUrl,
  base: '/',
  integrations: [
    sitemap({
      filter: (page) =>
        !page.endsWith('/lab/') &&
        !page.includes('/codeforge/upgrade') &&
        !page.includes('/codeforge/sign-in') &&
        !page.includes('/projects/codeforge') &&
        !page.includes('/projects/forge-control') &&
        !page.includes('/projects/dead-trails-west') &&
        !page.includes('/projects/kayla-ai-publisher') &&
        !page.includes('/projects/we-the-people') &&
        !page.includes('/projects/farmstand-finder'),
    }),
  ],
});
