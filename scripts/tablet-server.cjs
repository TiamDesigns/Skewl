const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function getPackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
    return pkg.version || '1.3.0';
  } catch {
    return '1.3.0';
  }
}

function compareSemverFilenamesDesc(a, b) {
  const parseTuple = (name) => {
    const m = /Skewl-(\d+)\.(\d+)\.(\d+)-Android\.apk/i.exec(name);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
  };
  const ta = parseTuple(a);
  const tb = parseTuple(b);
  for (let i = 0; i < 3; i++) {
    if (tb[i] !== ta[i]) return tb[i] - ta[i];
  }
  return b.localeCompare(a);
}

const APK_FILENAME = `Skewl-${getPackageVersion()}-Android.apk`;

function getLanIPv4Addresses() {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const list of Object.values(nets)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        addresses.push(info.address);
      }
    }
  }
  return addresses;
}

function findAndroidApkPath() {
  const dirs = [
    process.env.PORTABLE_EXECUTABLE_DIR || null,
    path.dirname(process.execPath),
    path.join(path.dirname(process.execPath), '..'),
    path.join(__dirname, '../release'),
    path.join(process.cwd(), 'release'),
  ].filter(Boolean);

  for (const dir of dirs) {
    const exact = path.join(dir, APK_FILENAME);
    if (fs.existsSync(exact)) return exact;
  }

  for (const dir of dirs) {
    try {
      const match = fs
        .readdirSync(dir)
        .filter((name) => /^Skewl-.*-Android\.apk$/i.test(name))
        .sort(compareSemverFilenamesDesc)
        .shift();
      if (match) return path.join(dir, match);
    } catch {
      // Ignore unreadable or missing directories
    }
  }

  return null;
}

function createStaticHandler(distDir) {
  const resolvedRoot = path.resolve(distDir);
  return async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      let relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '');
      if (!relPath) relPath = 'index.html';

      if (relPath === APK_FILENAME || /^Skewl-[^/]+-Android\.apk$/i.test(relPath)) {
        const apkPath = findAndroidApkPath();
        if (!apkPath) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(`${APK_FILENAME} not found. Run "npm run android:build" first.`);
          return;
        }
        const downloadName = path.basename(apkPath);
        const apkData = await fs.promises.readFile(apkPath);
        res.writeHead(200, {
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Disposition': `attachment; filename="${downloadName}"`,
          'Content-Length': String(apkData.length),
          'Cache-Control': 'no-cache',
        });
        res.end(apkData);
        return;
      }

      let targetPath = path.resolve(resolvedRoot, relPath);
      if (!targetPath.startsWith(resolvedRoot)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let data;
      try {
        const stat = await fs.promises.stat(targetPath);
        if (stat.isDirectory()) {
          targetPath = path.join(targetPath, 'index.html');
        }
        data = await fs.promises.readFile(targetPath);
      } catch {
        targetPath = path.join(resolvedRoot, 'index.html');
        data = await fs.promises.readFile(targetPath);
      }

      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const cacheControl =
        ext === '.html' || ext === '.js' && targetPath.endsWith('sw.js')
          ? 'no-cache'
          : 'public, max-age=3600';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': cacheControl,
      });
      res.end(data);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`Server error: ${err instanceof Error ? err.message : String(err)}`);
    }
  };
}

function startTabletServer(distDir = path.join(__dirname, '../dist'), preferredPort = 4173) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(createStaticHandler(distDir));
    const listenOnPort = (port) => {
      server.once('error', (err) => {
        if (err && err.code === 'EADDRINUSE' && port !== 0) {
          listenOnPort(0);
        } else {
          reject(err);
        }
      });
      server.listen(port, '0.0.0.0', () => {
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : preferredPort;
        const ips = getLanIPv4Addresses();
        const urls = ips.map((ip) => `http://${ip}:${actualPort}`);
        if (urls.length === 0) {
          urls.push(`http://localhost:${actualPort}`);
        }
        resolve({ server, port: actualPort, urls });
      });
    };
    listenOnPort(preferredPort);
  });
}

if (require.main === module) {
  const distDir = path.join(__dirname, '../dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error('dist/index.html not found. Run "npm run build" first.');
    process.exit(1);
  }
  startTabletServer(distDir, 4173)
    .then(({ port, urls }) => {
      console.log(`Skewl Android Tablet Server listening on port ${port}`);
      const apkPath = findAndroidApkPath();
      if (apkPath) {
        console.log('Download native Android APK directly on your tablet (same Wi-Fi):');
        const downloadName = path.basename(apkPath);
        urls.forEach((u) => console.log(`  ${u}/${downloadName}`));
      }
      console.log('Or open as web app:');
      urls.forEach((u) => console.log(`  ${u}`));
    })
    .catch((err) => {
      console.error('Failed to start tablet server:', err);
      process.exit(1);
    });
}

module.exports = { startTabletServer, getLanIPv4Addresses, findAndroidApkPath, APK_FILENAME };
