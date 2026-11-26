import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Crops the Ghibli Spirited Away bathhouse ducks artwork (removing the outer white margin
 * and drop shadow), resamples to 256x256, applies an antialiased rounded-squircle alpha mask,
 * and generates build/icon.png, build/icon.ico, public/skewl-icon.png, public/icon.svg, and assets/icon.svg.
 */
const SIZE = 256;
const CROP_X = 152;
const CROP_Y = 152;
const CROP_W = 1696;
const CROP_H = 1696;

const srcPath = path.resolve('assets/source-duck-icon.jpg');
if (!fs.existsSync(srcPath)) {
  throw new Error(`Missing source icon artwork at ${srcPath}`);
}

const tmpBgraPath = path.join(os.tmpdir(), `skewl-crop-${process.pid}.bgra`);

const psScript = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Bitmap]::FromFile('${srcPath.replace(/'/g, "''")}')
$dst = New-Object System.Drawing.Bitmap(${SIZE}, ${SIZE}, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($dst)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
$dstRect = New-Object System.Drawing.Rectangle(0, 0, ${SIZE}, ${SIZE})
$g.DrawImage($src, $dstRect, ${CROP_X}, ${CROP_Y}, ${CROP_W}, ${CROP_H}, [System.Drawing.GraphicsUnit]::Pixel)
$g.Dispose()
$src.Dispose()
$bmpData = $dst.LockBits($dstRect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$byteCount = [Math]::Abs($bmpData.Stride) * ${SIZE}
$bytes = New-Object byte[] $byteCount
[System.Runtime.InteropServices.Marshal]::Copy($bmpData.Scan0, $bytes, 0, $byteCount)
$dst.UnlockBits($bmpData)
$dst.Dispose()
[System.IO.File]::WriteAllBytes('${tmpBgraPath.replace(/'/g, "''")}', $bytes)
`;

try {
  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  execFileSync('powershell', ['-NoProfile', '-EncodedCommand', encoded], {
    stdio: 'pipe',
  });
} finally {
  // Keep going if tmp file exists; cleanup handled below
}

const bgra = fs.readFileSync(tmpBgraPath);
fs.rmSync(tmpBgraPath, { force: true });

if (bgra.length !== SIZE * SIZE * 4) {
  throw new Error(`Expected ${SIZE * SIZE * 4} BGRA bytes, got ${bgra.length}`);
}

function sdRoundedBox(px, py, bx, by, r) {
  const qx = Math.abs(px) - bx + r;
  const qy = Math.abs(py) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function cov(d) {
  return Math.max(0, Math.min(1, 0.7 - d));
}

const rgba = Buffer.alloc(SIZE * SIZE * 4);
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const idx = (y * SIZE + x) * 4;
    const cx = x - 128 + 0.5;
    const cy = y - 128 + 0.5;
    const dBox = sdRoundedBox(cx, cy, 126, 126, 54);
    const mask = cov(dBox);

    // Source is BGRA in Format32bppArgb -> convert to RGBA with smooth rounded-squircle alpha
    rgba[idx] = bgra[idx + 2];
    rgba[idx + 1] = bgra[idx + 1];
    rgba[idx + 2] = bgra[idx];
    rgba[idx + 3] = Math.round(bgra[idx + 3] * mask);
  }
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

const rawRows = Buffer.alloc(SIZE * (1 + SIZE * 4));
for (let y = 0; y < SIZE; y++) {
  rawRows[y * (1 + SIZE * 4)] = 0;
  rgba.copy(rawRows, y * (1 + SIZE * 4) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8;
ihdr[9] = 6;

const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const idat = zlib.deflateSync(rawRows, { level: 9 });
const pngBuf = Buffer.concat([
  pngSig,
  pngChunk('IHDR', ihdr),
  pngChunk('IDAT', idat),
  pngChunk('IEND', Buffer.alloc(0)),
]);

const icoHeader = Buffer.alloc(6 + 16);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(1, 4);
icoHeader.writeUInt16LE(1, 10);
icoHeader.writeUInt16LE(32, 12);
icoHeader.writeUInt32LE(pngBuf.length, 14);
icoHeader.writeUInt32LE(22, 18);

const icoBuf = Buffer.concat([icoHeader, pngBuf]);

const buildDir = path.resolve('build');
const publicDir = path.resolve('public');
const assetsDir = path.resolve('assets');
fs.mkdirSync(buildDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });
fs.mkdirSync(assetsDir, { recursive: true });

fs.writeFileSync(path.join(buildDir, 'icon.png'), pngBuf);
fs.writeFileSync(path.join(buildDir, 'icon.ico'), icoBuf);
fs.writeFileSync(path.join(publicDir, 'skewl-icon.png'), pngBuf);

const svgWrapper = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">\n  <image href="data:image/png;base64,${pngBuf.toString('base64')}" width="256" height="256" />\n</svg>\n`;
fs.writeFileSync(path.join(publicDir, 'icon.svg'), svgWrapper);
fs.writeFileSync(path.join(assetsDir, 'icon.svg'), svgWrapper);

console.log('Generated cropped Ghibli Bathhouse Ducks icons (build/icon.png, build/icon.ico, public/skewl-icon.png, public/icon.svg, assets/icon.svg).');
