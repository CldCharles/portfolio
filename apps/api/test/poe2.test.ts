import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';
import { installPoe2 } from '../src/poe2.js';
import type { CvRepository } from '../src/cv/repository.js';

test('the PoE2 page and every file it references are served, and only it may load external images', async () => {
  const app = createApp({ read: () => null } as unknown as CvRepository);
  installPoe2(app, fileURLToPath(new URL('../../web/public/poe2/', import.meta.url)));
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise(resolve => server.once('listening', resolve));
    const { port } = server.address() as { port: number };
    const get = (path: string) => fetch(`http://127.0.0.1:${port}${path}`);
    const page = await get('/poe2');
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type') ?? '', /text\/html/);
    const csp = page.headers.get('content-security-policy') ?? '';
    assert.match(csp, /img-src 'self' data: https:\/\/repoe-fork\.github\.io;/);
    assert.match(csp, /script-src 'self';/);
    assert.match(csp, /font-src 'self';/);
    assert.equal(csp.match(/https:/g)?.length, 1);
    const html = await page.text();
    assert.match(html, /This product isn't affiliated with or endorsed by Grinding Gear Games in any way\./);
    const files = [...html.matchAll(/"(\/poe2\/[^"]+)"/g)].map(match => match[1]!);
    assert.equal(files.length, 14);
    for (const file of files) assert.equal((await get(file)).status, 200, file);
    assert.doesNotMatch((await get('/api/health')).headers.get('content-security-policy') ?? '', /https:/);
    assert.equal((await get('/poe2/absent.js')).status, 404);
  } finally { server.close(); }
});
