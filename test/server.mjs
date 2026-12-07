// Kleiner Webserver für die Tests (liefert den Projektordner aus).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const TYP = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
export function starte(wurzel, port = 0) {
  return new Promise(res => {
    const s = http.createServer((q, a) => {
      const p = path.join(wurzel, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
      if (!p.startsWith(wurzel) || !fs.existsSync(p)) { a.writeHead(404); a.end(); return; }
      a.writeHead(200, { 'Content-Type': TYP[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(a);
    }).listen(port, () => res(s));
  });
}
