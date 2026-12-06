// Serves the repository root the way GitHub Pages does, for checking a branch before it is published.
//
//   node serve.mjs [--port 8000]
//
// A path that names a folder serves its index.html; a folder asked without its trailing slash answers 301 to the
// slashed path; anything else that is not a file answers 404. No compression, so its byte counts are larger than the
// published site's.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const i = process.argv.indexOf('--port');
const PORT = Number(i >= 0 ? process.argv[i + 1] : 8000);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown',
};

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = decodeURIComponent(url.pathname);
  const abs = path.join(ROOT, rel);
  if (!abs.startsWith(ROOT) || rel.split('/').includes('.git')) { res.writeHead(404).end(); return; }
  let file = abs;
  if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
    if (!rel.endsWith('/')) { res.writeHead(301, { location: `${rel}/` }).end(); return; }
    file = path.join(abs, 'index.html');
  }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }).end('404'); return; }
  // Read whole, not streamed: a stream a browser abandons can keep the file open, and on Windows an open file cannot be
  // replaced, so the next edit or build fails.
  const body = fs.readFileSync(file);
  res.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
  res.end(body);
}).listen(PORT, () => console.log(`serving ${ROOT} at http://localhost:${PORT}/`));
