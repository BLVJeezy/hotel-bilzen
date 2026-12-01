// Lokale testserver: statische bestanden + /api/ops met in-memory opslag. node tests/serve.js [poort]
delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.BLOB_STORE_ID;
const http = require('http'), fs = require('fs'), path = require('path');
const ops = require('../api/ops.js');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ico': 'image/x-icon' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/ops') return ops(req, res);
  let p = u.pathname; if (p === '/cast' || p === '/cast/') p = '/cast/index.html'; if (p === '/tv') { res.writeHead(302, { location: '/cast' }); return res.end(); }
  if (p === '/admin') p = '/ops/index.html'; if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, path.normalize(p)); if (!f.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
  fs.stat(f, (e, st) => {
    if (e || !st.isFile()) { res.statusCode = 404; return res.end('nf'); }
    const range = req.headers.range, type = TYPES[path.extname(f)] || 'application/octet-stream';
    if (range) { const [a, b] = range.replace('bytes=', '').split('-'); const s = +a, en = b ? +b : st.size - 1; res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${s}-${en}/${st.size}`, 'accept-ranges': 'bytes', 'content-length': en - s + 1 }); return fs.createReadStream(f, { start: s, end: en }).pipe(res); }
    res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'accept-ranges': 'bytes' }); fs.createReadStream(f).pipe(res);
  });
}).listen(+process.argv[2] || 8787, () => console.log('http://localhost:' + (+process.argv[2] || 8787)));
