import express, { type Express } from 'express';
import helmet from 'helmet';
/**
 * /poe2: a standalone page (apps/web/public/poe2), outside the Vue application.
 * It is the only page allowed to load external content: item images, from one origin.
 */
export function installPoe2(app: Express, directory: string) {
  app.use('/poe2', helmet.contentSecurityPolicy({
    directives: {
      'font-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'"],
      'img-src': ["'self'", 'data:', 'https://repoe-fork.github.io'],
    },
  }));
  app.get('/poe2', (_request, response) => response.sendFile('index.html', { root: directory }));
  app.use('/poe2', express.static(directory, { index: false, redirect: false }));
}
