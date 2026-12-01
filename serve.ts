// NEON SWARM — a tiny static server for local play-testing.
// Serves only the files under game/, on http://localhost:8080 by default,
// so the game can be opened in a desktop browser exactly as the grader's
// static host would serve it. No file outside game/ is ever served.
//
//   node serve.ts            (serves game/ at http://localhost:8080)
//   PORT=9000 node serve.ts  (same server, another port)

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = resolve(join(fileURLToPath(new URL('.', import.meta.url)), 'game'));
const port = Number.parseInt(process.env.PORT || '8080', 10) || 8080;

const mediaTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://localhost:${port}`);
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    // Resolve inside game/ and refuse anything that climbs out of it.
    const target = resolve(join(gameDir, normalize(rel).replace(/^(\.\.[/\\])+/, '')));
    if (target !== gameDir && !target.startsWith(gameDir + sep)) {
      res.writeHead(403, { 'content-type': 'text/plain' });
      res.end('forbidden\n');
      return;
    }
    const body = await readFile(target);
    res.writeHead(200, { 'content-type': mediaTypes[extname(target)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found\n');
  }
});

server.listen(port, () => {
  console.log(`NEON SWARM served at http://localhost:${port}/ (game/ only)`);
});
