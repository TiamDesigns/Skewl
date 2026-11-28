import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderOpen,
  RefreshCw,
  Smartphone,
  Tablet,
  Wifi,
  X,
} from 'lucide-react';

interface TabletSyncModalProps {
  open: boolean;
  onClose: () => void;
  installPromptEvent: BeforeInstallPromptEvent | null;
  onClearInstallPrompt: () => void;
}

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// ============================================================================
// Minimal Spec-Compliant ISO 18004 QR Code Matrix Generator (Byte Mode, EC L)
// Supports Versions 1–6 (up to 134 bytes) with single RS block on V1–V5 & 2 blocks V6
// ============================================================================

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(ecCount: number): number[] {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeRsRemainder(data: number[], ecCount: number): number[] {
  const gen = buildRsGenerator(ecCount);
  const res = [...data, ...new Array<number>(ecCount).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return res.slice(data.length);
}

interface QrVersionSpec {
  version: number;
  size: number;
  totalData: number;
  ecPerBlock: number;
  blocks: number[];
  align: number[];
}

// ISO 18004 Table 9, EC Level L (single block for V1–V5; 2x68 for V6)
const QR_SPECS_L: QrVersionSpec[] = [
  { version: 1, size: 21, totalData: 19, ecPerBlock: 7, blocks: [19], align: [] },
  { version: 2, size: 25, totalData: 34, ecPerBlock: 10, blocks: [34], align: [6, 18] },
  { version: 3, size: 29, totalData: 55, ecPerBlock: 15, blocks: [55], align: [6, 22] },
  { version: 4, size: 33, totalData: 80, ecPerBlock: 20, blocks: [80], align: [6, 26] },
  { version: 5, size: 37, totalData: 108, ecPerBlock: 26, blocks: [108], align: [6, 30] },
  { version: 6, size: 41, totalData: 136, ecPerBlock: 18, blocks: [68, 68], align: [6, 34] },
];

function computeFormatInfoBits(ecLevelBits: number, mask: number): number {
  const data = (ecLevelBits << 3) | mask;
  let bch = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((bch >> i) & 1) {
      bch ^= poly << (i - 10);
    }
  }
  return ((data << 10) | bch) ^ 0x5412;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec =
    QR_SPECS_L.find((s) => bytes.length + 2 <= s.totalData) ?? QR_SPECS_L[QR_SPECS_L.length - 1];

  const payload = bytes.slice(0, spec.totalData - 2);
  const bitStream: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bitStream.push((val >> i) & 1);
    }
  };

  // Byte mode indicator (0100) + 8-bit character count (V1–V9)
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  payload.forEach((b) => pushBits(b, 8));

  const maxDataBits = spec.totalData * 8;
  pushBits(0, Math.min(4, maxDataBits - bitStream.length));
  while (bitStream.length % 8 !== 0) bitStream.push(0);

  const dataCodewords: number[] = [];
  for (let i = 0; i < bitStream.length; i += 8) {
    let cw = 0;
    for (let b = 0; b < 8; b++) cw = (cw << 1) | bitStream[i + b];
    dataCodewords.push(cw);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCodewords.length < spec.totalData) {
    dataCodewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  // Split into RS blocks and interleave
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (const count of spec.blocks) {
    const blk = dataCodewords.slice(offset, offset + count);
    offset += count;
    dataBlocks.push(blk);
    ecBlocks.push(computeRsRemainder(blk, spec.ecPerBlock));
  }

  const finalCodewords: number[] = [];
  const maxDataBlockLen = Math.max(...spec.blocks);
  for (let i = 0; i < maxDataBlockLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) finalCodewords.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (const ec of ecBlocks) {
      finalCodewords.push(ec[i]);
    }
  }

  const finalBits: number[] = [];
  finalCodewords.forEach((cw) => {
    for (let i = 7; i >= 0; i--) finalBits.push((cw >> i) & 1);
  });

  const n = spec.size;
  const grid: Array<Array<number | null>> = Array.from({ length: n }, () =>
    new Array<number | null>(n).fill(null),
  );
  const reserved: boolean[][] = Array.from({ length: n }, () =>
    new Array<boolean>(n).fill(false),
  );

  const setFixed = (r: number, c: number, val: number) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      grid[r][c] = val;
      reserved[r][c] = true;
    }
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inSeparator = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const inRing = !inSeparator && (dr === 0 || dr === 6 || dc === 0 || dc === 6);
        const inCore = !inSeparator && dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(r, c, inRing || inCore ? 1 : 0);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  if (spec.align.length >= 2) {
    for (const ar of spec.align) {
      for (const ac of spec.align) {
        if (reserved[ar][ac]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const onBorder = Math.abs(dr) === 2 || Math.abs(dc) === 2;
            const isCenter = dr === 0 && dc === 0;
            setFixed(ar + dr, ac + dc, onBorder || isCenter ? 1 : 0);
          }
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    const bit = i % 2 === 0 ? 1 : 0;
    if (!reserved[6][i]) setFixed(6, i, bit);
    if (!reserved[i][6]) setFixed(i, 6, bit);
  }

  // Dark module & reserve format info strips
  setFixed(n - 8, 8, 1);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) setFixed(8, i, 0);
    if (!reserved[i][8]) setFixed(i, 8, 0);
  }
  for (let i = n - 8; i < n; i++) {
    if (!reserved[8][i]) setFixed(8, i, 0);
  }
  for (let i = n - 7; i < n; i++) {
    if (!reserved[i][8]) setFixed(i, 8, 0);
  }

  // Place data bits in bottom-up / top-down 2-column zig-zag
  let bitIdx = 0;
  let dirUp = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const row = dirUp ? n - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (!reserved[row][c]) {
          grid[row][c] = bitIdx < finalBits.length ? finalBits[bitIdx++] : 0;
        }
      }
    }
    dirUp = !dirUp;
  }

  // Evaluate all 8 mask patterns and choose minimum penalty
  const applyMaskAndScore = (mask: number): { mat: boolean[][]; penalty: number } => {
    const mat: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let v = grid[r][c] ?? 0;
        if (!reserved[r][c]) {
          let flip = false;
          switch (mask) {
            case 0:
              flip = (r + c) % 2 === 0;
              break;
            case 1:
              flip = r % 2 === 0;
              break;
            case 2:
              flip = c % 3 === 0;
              break;
            case 3:
              flip = (r + c) % 3 === 0;
              break;
            case 4:
              flip = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
              break;
            case 5:
              flip = ((r * c) % 2) + ((r * c) % 3) === 0;
              break;
            case 6:
              flip = (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
              break;
            case 7:
              flip = (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
              break;
          }
          if (flip) v ^= 1;
        }
        mat[r][c] = v === 1;
      }
    }

    // Write 15-bit format string for EC Level L (0b01) + chosen mask
    const fmt = computeFormatInfoBits(0b01, mask);
    const fmtBit = (i: number) => ((fmt >> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) mat[8][i] = fmtBit(14 - i);
    mat[8][7] = fmtBit(8);
    mat[8][8] = fmtBit(7);
    mat[7][8] = fmtBit(6);
    for (let i = 0; i <= 5; i++) mat[5 - i][8] = fmtBit(5 - i);
    for (let i = 0; i < 8; i++) mat[8][n - 1 - i] = fmtBit(i);
    for (let i = 0; i < 7; i++) mat[n - 1 - i][8] = fmtBit(14 - i);

    // Penalty rule 1 (runs) + balance (simple and fast for choosing optimal mask)
    let penalty = 0;
    let darkCount = 0;
    for (let r = 0; r < n; r++) {
      let runLen = 1;
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) darkCount++;
        if (c > 0) {
          if (mat[r][c] === mat[r][c - 1]) runLen++;
          else {
            if (runLen >= 5) penalty += 3 + (runLen - 5);
            runLen = 1;
          }
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    for (let c = 0; c < n; c++) {
      let runLen = 1;
      for (let r = 1; r < n; r++) {
        if (mat[r][c] === mat[r - 1][c]) runLen++;
        else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);
    }
    const pct = (darkCount * 100) / (n * n);
    penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return { mat, penalty };
  };

  let best = applyMaskAndScore(0);
  for (let m = 1; m < 8; m++) {
    const cand = applyMaskAndScore(m);
    if (cand.penalty < best.penalty) best = cand;
  }
  return best.mat;
}

const DEFAULT_APK_FILENAME = `Skewl-${__APP_VERSION__}-Android.apk`;

export const TabletSyncModal: React.FC<TabletSyncModalProps> = ({
  open,
  onClose,
  installPromptEvent,
  onClearInstallPrompt,
}) => {
  const [serverUrls, setServerUrls] = useState<string[]>([]);
  const [hasApk, setHasApk] = useState(false);
  const [apkPath, setApkPath] = useState<string | null>(null);
  const [apkFilename, setApkFilename] = useState<string>(DEFAULT_APK_FILENAME);
  const [mode, setMode] = useState<'apk' | 'web'>('apk');
  const [selectedBaseUrl, setSelectedBaseUrl] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isDesktop = Boolean(window.desktopAPI?.isDesktop);

  const bootServer = async () => {
    setErrorMsg(null);
    if (window.desktopAPI?.startTabletServer) {
      setLoading(true);
      try {
        const res = await window.desktopAPI.startTabletServer();
        setServerUrls(res.urls);
        setSelectedBaseUrl(res.urls[0] ?? '');
        const apkAvailable = Boolean(res.hasApk);
        setHasApk(apkAvailable);
        setApkPath(res.apkPath ?? null);
        const resolvedFilename =
          res.apkFilename ||
          (res.apkPath ? res.apkPath.split(/[\\/]/).pop() : null) ||
          DEFAULT_APK_FILENAME;
        setApkFilename(resolvedFilename);
        setMode(apkAvailable ? 'apk' : 'web');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to start local Wi-Fi server.');
      } finally {
        setLoading(false);
      }
    } else {
      const originUrl = window.location.href.split('#')[0].replace(/\/$/, '');
      setServerUrls([originUrl]);
      setSelectedBaseUrl(originUrl);
      setHasApk(false);
      setMode('web');
    }
  };

  useEffect(() => {
    if (open) {
      bootServer();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const activeUrl = useMemo(() => {
    if (!selectedBaseUrl) return '';
    return mode === 'apk' && hasApk
      ? `${selectedBaseUrl}/${apkFilename}`
      : selectedBaseUrl;
  }, [selectedBaseUrl, mode, hasApk, apkFilename]);

  const qrMatrix = useMemo(() => {
    if (!activeUrl) return [];
    return generateQrMatrix(activeUrl);
  }, [activeUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    if (!activeUrl) return;
    try {
      await navigator.clipboard.writeText(activeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleRevealApk = async () => {
    try {
      await window.desktopAPI?.revealApkInFolder?.();
    } catch {
      // Ignore explorer failures
    }
  };

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    await installPromptEvent.userChoice;
    onClearInstallPrompt();
  };

  const qrSize = qrMatrix.length;
  const quiet = 4;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65"
    >
      <div
        className="w-full max-w-xl skewl-card p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Install Skewl Android App"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-lg border-[1.5px] flex items-center justify-center shrink-0 skewl-surface-soft"
              style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
            >
              <Tablet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-display-ghibli font-bold leading-tight">
                Install Skewl on Android Tablet
              </h2>
              <p className="text-xs opacity-75">
                Native Android app (.apk) &amp; offline tablet install via local Wi-Fi
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 skewl-tactile-btn skewl-surface-soft"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {installPromptEvent && (
          <div className="p-3.5 rounded-lg border-[1.5px] skewl-surface-soft flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <Download className="w-4 h-4 skewl-accent-text" />
                <span>Ready to install on this device</span>
              </div>
              <p className="opacity-75 mt-0.5">
                Install Skewl to your Android tablet home screen for full-screen offline study.
              </p>
            </div>
            <button
              type="button"
              onClick={handleInstallPwa}
              className="px-3.5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
            >
              Install App on Tablet
            </button>
          </div>
        )}

        {hasApk && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs">
            <div className="min-w-0 flex-1">
              <div className="font-bold flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                <span>Standalone Android APK Ready</span>
              </div>
              <div className="text-[11px] font-mono-eng opacity-75 truncate mt-0.5">
                {apkPath || `release\\${apkFilename}`}
              </div>
            </div>
            {isDesktop && (
              <button
                type="button"
                onClick={handleRevealApk}
                className="px-2.5 py-1.5 skewl-tactile-btn skewl-surface inline-flex items-center gap-1.5 text-[11px] font-bold shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                <span>Show APK in Folder</span>
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-5 items-center">
          {/* Scannable QR Code */}
          <div className="flex flex-col items-center justify-center p-3 rounded-xl border-[1.5px] bg-white border-stone-300 mx-auto">
            {loading ? (
              <div className="w-44 h-44 flex items-center justify-center text-xs text-stone-600">
                Starting Wi-Fi server...
              </div>
            ) : qrSize > 0 ? (
              <svg
                viewBox={`0 0 ${qrSize + quiet * 2} ${qrSize + quiet * 2}`}
                className="w-44 h-44"
                shapeRendering="crispEdges"
                aria-label={`QR Code for ${activeUrl}`}
              >
                <rect width={qrSize + quiet * 2} height={qrSize + quiet * 2} fill="#FFFFFF" />
                {qrMatrix.map((row, r) =>
                  row.map((dark, c) =>
                    dark ? (
                      <rect
                        key={`${r}-${c}`}
                        x={c + quiet}
                        y={r + quiet}
                        width={1}
                        height={1}
                        fill="#1B1714"
                      />
                    ) : null,
                  ),
                )}
              </svg>
            ) : (
              <div className="w-44 h-44 flex items-center justify-center text-xs text-stone-600 text-center p-2">
                {errorMsg || 'Run "npm run tablet" to generate Wi-Fi URL'}
              </div>
            )}
            <span className="mt-1.5 text-[10px] font-mono-eng font-semibold text-stone-700">
              {mode === 'apk' && hasApk ? 'Scan to Download .APK' : 'Scan with Android Camera'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            {hasApk && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode('apk')}
                  className={`flex-1 py-1.5 px-2.5 skewl-tactile-btn text-[11px] font-bold ${
                    mode === 'apk' ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                  }`}
                >
                  Native Android (.apk)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('web')}
                  className={`flex-1 py-1.5 px-2.5 skewl-tactile-btn text-[11px] font-bold ${
                    mode === 'web' ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                  }`}
                >
                  Instant Web App
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <div className="font-bold flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                  <span>{mode === 'apk' && hasApk ? 'Wi-Fi APK Download Link' : 'Local Wi-Fi Address'}</span>
                </span>
                {isDesktop && (
                  <button
                    type="button"
                    onClick={bootServer}
                    className="inline-flex items-center gap-1 text-[11px] opacity-80 hover:opacity-100"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Refresh IP</span>
                  </button>
                )}
              </div>

              {serverUrls.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {serverUrls.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setSelectedBaseUrl(u)}
                      className={`px-2 py-1 rounded border text-[11px] font-mono-eng ${
                        selectedBaseUrl === u ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                      }`}
                    >
                      {u.replace(/^https?:\/\//, '')}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={activeUrl}
                  className="flex-1 px-2.5 py-1.5 rounded-lg border font-mono-eng text-[11px] skewl-surface-soft"
                  style={{ borderColor: 'var(--border-color)' }}
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-2.5 py-1.5 skewl-tactile-btn skewl-surface-soft inline-flex items-center gap-1 text-[11px] font-bold"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <div className="skewl-parchment p-3 space-y-1.5 text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5" />
                <span>
                  {mode === 'apk' && hasApk
                    ? 'Install Native Android App'
                    : 'Install via Browser (No Play Store Needed)'}
                </span>
              </div>
              {mode === 'apk' && hasApk ? (
                <ol className="list-decimal list-inside space-y-1 opacity-90">
                  <li>
                    Connect your tablet to the same Wi-Fi and scan the QR code to download{' '}
                    <strong>{apkFilename}</strong> (or copy it over USB).
                  </li>
                  <li>
                    Tap the downloaded `.apk` file and allow installing from your browser/Files app.
                  </li>
                  <li>
                    Launch <strong>Skewl</strong> straight from your tablet app drawer — runs 100% offline!
                  </li>
                </ol>
              ) : (
                <ol className="list-decimal list-inside space-y-1 opacity-90">
                  <li>Make sure your Android tablet and this PC are on the same Wi-Fi network.</li>
                  <li>Scan the QR code above (or open the URL in Chrome on your tablet).</li>
                  <li>
                    Tap Chrome menu <strong>⋮ → Install app</strong> for full-screen offline study.
                  </li>
                </ol>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
