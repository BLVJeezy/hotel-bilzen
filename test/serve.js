// Lokale testserver: statische bestanden zoals Vercel (cleanUrls, /cast, /admin) + /api/ops met de in-memory store.
// Draaien: node test/serve.js [poort]   → http://localhost:4173/cast
delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.BLOB_STORE_ID;
const http = require('http'), fs = require('fs'), path = require('path');
const handler = require('../api/ops.js');
const ROOT = path.join(__dirname, '..');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', ico: 'image/x-icon', mp4: 'video/mp4', mp3: 'audio/mpeg', woff2: 'font/woff2' };
const REWRITE = { '/cast': '/cast/index.html', '/admin': '/ops/index.html', '/ontbijt': '/ontbijt.html' };
function start(port) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/api/ops') return handler(req, res);
    if (u.pathname === '/tv') { res.writeHead(307, { location: '/cast' }); return res.end(); }
    let p = REWRITE[u.pathname] || decodeURIComponent(u.pathname);
    let f = path.join(ROOT, p);
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) && fs.existsSync(f + '.html')) f += '.html';
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('Not found'); }
    const size = fs.statSync(f).size, type = TYPES[path.extname(f).slice(1)] || 'application/octet-stream';
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || '');
    if (m) { const a = +m[1], b = m[2] ? +m[2] : size - 1; res.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${b}/${size}`, 'accept-ranges': 'bytes', 'content-length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(res); }
    res.writeHead(200, { 'content-type': type, 'content-length': size, 'accept-ranges': 'bytes', 'cache-control': 'no-cache' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => srv.listen(port, () => r(srv)));
}
module.exports = { start, handler };
if (require.main === module) { const port = +process.argv[2] || 4173; start(port).then(() => console.log('Villa Amano testserver: http://localhost:' + port + '/cast  ·  Operations Center: /admin')); }
