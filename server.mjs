import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = dirname(fileURLToPath(import.meta.url));
const candidateDirs = [
  { label: 'H5-Mobile/web-233', path: resolve(root, 'H5-Mobile/web-233') },
  { label: 'H5-Mobile/web', path: resolve(root, 'H5-Mobile/web') },
];

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const compressible = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt']);
const gzipCache = new Map();

function pickWebDir() {
  let best = null;
  let bestTime = -1;
  for (const dir of candidateDirs) {
    const idx = resolve(dir.path, 'index.html');
    if (!existsSync(idx)) continue;
    const t = statSync(idx).mtimeMs;
    if (t > bestTime) {
      best = dir;
      bestTime = t;
    }
  }
  return best;
}

function send(res, req, status, body, type, cache = 'no-cache', ext = '') {
  const raw = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
  const acceptsGzip = /\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''));
  const headers = {
    'Content-Type': type,
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
  };

  let payload = raw;
  if (acceptsGzip && compressible.has(ext) && raw.length > 1024) {
    const key = `${req.url}:${raw.length}`;
    const cached = gzipCache.get(key);
    if (cached && cached.size === raw.length) {
      payload = cached.buf;
    } else {
      payload = gzipSync(raw, { level: 6 });
      if (gzipCache.size > 32) gzipCache.clear();
      gzipCache.set(key, { size: raw.length, buf: payload });
    }
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
  }

  headers['Content-Length'] = payload.length;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(payload);
}

function renderWaitingPage() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0a142b">
<title>天府 GTA · Tianfu GTA</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;background:linear-gradient(180deg,#0b1733 0%,#0f203e 52%,#080f21 100%);color:#f5faff;font:16px/1.65 system-ui,"Microsoft YaHei UI","PingFang SC",sans-serif;display:flex;align-items:center;justify-content:center;padding:24px}
  main{width:100%;max-width:640px;background:#0d1c39cc;border:1px solid #8ec6ff38;border-radius:18px;padding:32px;box-shadow:0 16px 48px #020b2588}
  h1{margin:0 0 12px;font-size:clamp(24px,4vw,30px)}
  p{margin:0 0 12px;color:#cfe2fb}
  code{background:#09152b;border:1px solid #8ec6ff30;border-radius:6px;padding:2px 6px;color:#e6f1ff}
</style>
</head>
<body>
<main>
  <h1>天府 GTA · 等待构建产物</h1>
  <p>未找到 <code>H5-Mobile/web-233/index.html</code> 或 <code>H5-Mobile/web/index.html</code>。</p>
  <p>请运行 <code>npm run build</code> 生成 <code>H5-Mobile/web/</code>。</p>
</main>
</body>
</html>`;
}

const server = createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    send(res, req, 400, 'Bad Request', 'text/plain; charset=utf-8', 'no-store');
    return;
  }

  const active = pickWebDir();

  if (pathname === '/health' && (req.method === 'GET' || req.method === 'HEAD')) {
    send(
      res,
      req,
      200,
      JSON.stringify({ status: 'ok', activeDir: active?.label ?? null }),
      'application/json; charset=utf-8',
      'no-store'
    );
    return;
  }

  if (pathname === '/api/visit' && req.method === 'POST') {
    res.writeHead(204, { 'Cache-Control': 'no-store' });
    res.end();
    return;
  }

  if (pathname === '/test-qrcode' && (req.method === 'GET' || req.method === 'HEAD')) {
    const qrFile = resolve(root, 'H5-Mobile/.233-agent/last-test-qrcode.html');
    if (existsSync(qrFile)) {
      send(res, req, 200, readFileSync(qrFile), 'text/html; charset=utf-8', 'no-store', '.html');
      return;
    }
    send(res, req, 404, 'No test QR code generated yet.', 'text/plain; charset=utf-8', 'no-store');
    return;
  }

  if (pathname === '/download-233' && (req.method === 'GET' || req.method === 'HEAD')) {
    const zipFile = resolve(root, 'H5-Mobile/dist/gta-zombie-plus1-233.zip');
    if (existsSync(zipFile)) {
      const buf = readFileSync(zipFile);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="gta-zombie-plus1-233.zip"',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') res.end();
      else res.end(buf);
      return;
    }
    send(res, req, 404, 'No 233 zip package built yet.', 'text/plain; charset=utf-8', 'no-store');
    return;
  }

  if (pathname === '/download-zip' && (req.method === 'GET' || req.method === 'HEAD')) {
    const zipFile = resolve(root, 'H5-Mobile/dist/gta-zombie-plus1-h5-3.8.3.zip');
    if (existsSync(zipFile)) {
      const buf = readFileSync(zipFile);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="gta-zombie-plus1-h5-3.8.3.zip"',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') res.end();
      else res.end(buf);
      return;
    }
    send(res, req, 404, 'No H5 zip package built yet.', 'text/plain; charset=utf-8', 'no-store');
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, req, 405, 'Method Not Allowed', 'text/plain; charset=utf-8', 'no-store');
    return;
  }

  if (!active) {
    if (pathname === '/' || pathname === '/index.html') {
      send(res, req, 200, renderWaitingPage(), 'text/html; charset=utf-8', 'no-store', '.html');
      return;
    }
    send(res, req, 404, 'Not Found', 'text/plain; charset=utf-8', 'no-store');
    return;
  }

  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const target = resolve(active.path, rel);
  if (target !== active.path && !target.startsWith(active.path + sep)) {
    send(res, req, 403, 'Forbidden', 'text/plain; charset=utf-8', 'no-store');
    return;
  }

  let filePath = target;
  if (existsSync(filePath) && statSync(filePath).isDirectory()) {
    filePath = resolve(filePath, 'index.html');
  }

  if (existsSync(filePath) && statSync(filePath).isFile()) {
    const ext = extname(filePath).toLowerCase();
    const type = mimeTypes[ext] || 'application/octet-stream';
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=3600';
    send(res, req, 200, readFileSync(filePath), type, cache, ext);
    return;
  }

  send(res, req, 404, 'Not Found', 'text/plain; charset=utf-8', 'no-store');
});

const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';

server.listen(port, host, () => {
  const active = pickWebDir();
  console.log(
    `Tianfu GTA server listening on http://${host}:${port} (active: ${active?.label ?? 'none'})`
  );
});
