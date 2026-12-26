import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { siteConfig } from './src/config/site';

const publicArcadeDir = fileURLToPath(new URL('./public/arcade', import.meta.url));

/**
 * Serves static `public/arcade/<slug>/index.html` directories during `astro dev`
 * identically to static GitHub Pages hosting (including trailing-slash canonicalization
 * so relative `./logo.svg` and `./favicon.svg` assets resolve accurately).
 */
function staticArcadeDevIndexPlugin() {
  return {
    name: 'fds-static-arcade-dev-index',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) return next();
        const [pathname, query] = req.url.split('?');
        // GitHub Pages serves directory indexes for the legacy portfolio bookmarks.
        if (/^\/(models|products|studio)\/[a-z-]+(?:\/[a-z-]+)?\/$/.test(pathname)) {
          const index = fileURLToPath(new URL('./public' + pathname + 'index.html', import.meta.url));
          if (fs.existsSync(index)) {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(fs.readFileSync(index));
            return;
          }
        }
        if (!pathname.startsWith('/arcade/') || pathname === '/arcade/') return next();
        const sub = pathname.slice('/arcade/'.length).replace(/\/+$/, '');
        if (!sub || path.extname(sub)) return next();
        const candidateDir = path.resolve(publicArcadeDir, sub);
        if (!candidateDir.startsWith(publicArcadeDir)) return next();
        const indexHtml = path.join(candidateDir, 'index.html');
        if (!fs.existsSync(indexHtml)) return next();
        const qs = query ? `?${query}` : '';
        if (!pathname.endsWith('/')) {
          res.statusCode = 302;
          res.setHeader('Location', `${pathname}/${qs}`);
          res.end();
          return;
        }
        req.url = `/arcade/${sub}/index.html${qs}`;
        next();
      });
    },
  };
}

export default defineConfig({
  site: siteConfig.siteUrl,
  base: '/',
  vite: {
    plugins: [staticArcadeDevIndexPlugin()],
  },
  integrations: [
    sitemap({
      customPages: [
        `${siteConfig.siteUrl}/arcade/buck-run/`,
        `${siteConfig.siteUrl}/arcade/buck-run/press/`,
        `${siteConfig.siteUrl}/arcade/territory-rush/`,
        `${siteConfig.siteUrl}/arcade/ragdoll-rampage/`,
        `${siteConfig.siteUrl}/arcade/jungle-swing/`,
      ],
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
