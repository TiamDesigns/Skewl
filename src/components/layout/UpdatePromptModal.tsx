import React, { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react';
import { formatLastCheckedRelative } from '../../engine/updateChecker';

interface UpdatePromptModalProps {
  open: boolean;
  state: DesktopUpdateState | null;
  onClose: () => void;
  onCheckAgain: () => void;
  onDownload: () => void;
  onInstall: () => void;
  onOpenReleasePage: () => void;
}

function formatMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0.0';
  return (bytes / (1024 * 1024)).toFixed(1);
}

export const UpdatePromptModal: React.FC<UpdatePromptModalProps> = ({
  open,
  state,
  onClose,
  onCheckAgain,
  onDownload,
  onInstall,
  onOpenReleasePage,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !state) return null;

  const pct = Math.max(0, Math.min(100, Math.round(state.percent || 0)));
  const canAutoInstall =
    state.canAutoInstall !== false &&
    !state.isPortable &&
    state.platform !== 'android' &&
    state.platform !== 'web' &&
    state.platform !== 'desktop-dev';

  const availableDescription = canAutoInstall
    ? 'Download and install the new release directly inside Skewl. Your local progress and scratchpads stay intact.'
    : state.platform === 'android'
      ? 'Download and install the latest Skewl Android APK from GitHub Releases.'
      : state.isPortable || state.platform === 'windows-portable'
        ? 'You are running the portable executable. Download the latest portable build directly from GitHub Releases.'
        : 'A newer version of Skewl is available on GitHub Releases.';

  const primaryActionLabel = canAutoInstall
    ? 'Download Update'
    : state.platform === 'android'
      ? 'Download Android APK'
      : state.isPortable || state.platform === 'windows-portable'
        ? 'Download Portable .exe'
        : state.downloadUrl && state.downloadUrl !== state.releaseUrl
          ? 'Download Installer'
          : 'Download from GitHub';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65"
    >
      <div
        className="w-full max-w-md skewl-card flex flex-col overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Skewl Software Update"
      >
        <div
          className="px-4 py-3 border-b-[1.5px] flex items-center justify-between gap-2 skewl-surface-soft"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-2 font-display-ghibli font-bold text-base">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <span>Skewl Updates</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close update dialog"
            className="p-1.5 skewl-tactile-btn skewl-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 text-xs">
          {state.status === 'checking' && (
            <div className="skewl-plaque p-4 flex items-center gap-3">
              <RefreshCw className="w-5 h-5 animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
              <div>
                <div className="font-bold text-sm">Checking GitHub Releases...</div>
                <div className="opacity-75 mt-0.5">
                  Current version: <span className="font-mono-eng">v{state.currentVersion}</span>
                </div>
              </div>
            </div>
          )}

          {state.status === 'available' && (
            <>
              <div className="skewl-plaque p-4 space-y-2" style={{ borderColor: 'var(--accent-gold)' }}>
                <div
                  className="text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ color: 'var(--accent-gold)' }}
                >
                  New Release Available
                </div>
                <div className="text-sm font-display-ghibli font-bold">
                  Skewl{' '}
                  <span className="font-mono-eng">
                    v{state.currentVersion} &rarr; v{state.availableVersion ?? 'latest'}
                  </span>
                </div>
                <p className="opacity-80 leading-relaxed">{availableDescription}</p>
              </div>

              {state.releaseNotes && (
                <div className="space-y-1.5">
                  <div className="font-mono-eng font-bold uppercase tracking-wider text-[10px] opacity-70">
                    Release Notes
                  </div>
                  <div className="skewl-surface-soft rounded-lg border p-3 max-h-40 overflow-y-auto whitespace-pre-wrap leading-relaxed opacity-90">
                    {state.releaseNotes}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 skewl-tactile-btn skewl-surface font-bold"
                >
                  Later
                </button>
                <button
                  type="button"
                  onClick={onOpenReleasePage}
                  className="inline-flex items-center gap-1.5 px-3 py-2 skewl-tactile-btn skewl-surface font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>GitHub Notes</span>
                </button>
                <button
                  type="button"
                  onClick={onDownload}
                  className="inline-flex items-center gap-1.5 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                >
                  {canAutoInstall ? (
                    <Download className="w-3.5 h-3.5" />
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5" />
                  )}
                  <span>{primaryActionLabel}</span>
                </button>
              </div>
            </>
          )}

          {state.status === 'downloading' && (
            <>
              <div className="skewl-plaque p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-sm">
                    Downloading v{state.availableVersion ?? 'update'}...
                  </div>
                  <div className="font-mono-eng font-bold" style={{ color: 'var(--accent)' }}>
                    {pct}%
                  </div>
                </div>
                <div
                  className="w-full h-2.5 rounded-full overflow-hidden border"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-soft)' }}
                >
                  <div
                    className="h-full transition-all duration-200"
                    style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono-eng opacity-75">
                  <span>
                    {formatMb(state.transferredBytes)} MB
                    {state.totalBytes > 0 ? ` / ${formatMb(state.totalBytes)} MB` : ''}
                  </span>
                  <span>
                    {state.bytesPerSecond > 0 ? `${formatMb(state.bytesPerSecond)} MB/s` : 'Starting...'}
                  </span>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 skewl-tactile-btn skewl-surface font-bold"
                >
                  Hide (Download in Background)
                </button>
              </div>
            </>
          )}

          {state.status === 'downloaded' && (
            <>
              <div className="skewl-plaque p-4 space-y-2" style={{ borderColor: 'var(--accent)' }}>
                <div className="flex items-center gap-2 font-display-ghibli font-bold text-sm">
                  <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span>
                    Skewl v{state.availableVersion ?? 'latest'} is ready to install
                  </span>
                </div>
                <p className="opacity-80 leading-relaxed">
                  Restart Skewl now to install the update. All your course progress, streaks, and scratchpads are preserved.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 skewl-tactile-btn skewl-surface font-bold"
                >
                  Install on Next Quit
                </button>
                <button
                  type="button"
                  onClick={onInstall}
                  className="inline-flex items-center gap-1.5 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Restart &amp; Install Now</span>
                </button>
              </div>
            </>
          )}

          {(state.status === 'not-available' || state.status === 'idle') && (
            <>
              <div className="skewl-plaque p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <div>
                  <div className="font-bold text-sm">
                    You&apos;re on the latest version (v{state.currentVersion}).
                  </div>
                  <div className="opacity-75 mt-0.5">
                    Checked against GitHub Releases (TiamDesigns/Skewl).
                    {state.lastCheckedAt
                      ? ` · Last checked: ${formatLastCheckedRelative(state.lastCheckedAt)}`
                      : ''}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onCheckAgain}
                  className="inline-flex items-center gap-1.5 px-3 py-2 skewl-tactile-btn skewl-surface font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Check Again</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                >
                  Close
                </button>
              </div>
            </>
          )}

          {state.status === 'unsupported' && (
            <>
              <div className="skewl-plaque p-4 space-y-1.5">
                <div className="font-bold text-sm">Packaged App Required</div>
                <p className="opacity-80 leading-relaxed">
                  {state.error || 'Auto-updates run in the installed Windows app.'}
                </p>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onOpenReleasePage}
                  className="inline-flex items-center gap-1.5 px-3 py-2 skewl-tactile-btn skewl-surface font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open GitHub Releases</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                >
                  Close
                </button>
              </div>
            </>
          )}

          {state.status === 'error' && (
            <>
              <div
                className="skewl-plaque p-4 flex items-start gap-3"
                style={{ borderColor: 'var(--accent-terracotta)' }}
              >
                <AlertTriangle
                  className="w-5 h-5 shrink-0 mt-0.5"
                  style={{ color: 'var(--accent-terracotta)' }}
                />
                <div className="space-y-1 min-w-0">
                  <div className="font-bold text-sm">Could not complete update check</div>
                  <div className="opacity-85 leading-relaxed break-words">
                    {state.error || 'An unexpected error occurred while checking GitHub Releases.'}
                  </div>
                  {state.lastCheckedAt && (
                    <div className="text-[11px] font-mono-eng opacity-65 pt-0.5">
                      Last attempted: {formatLastCheckedRelative(state.lastCheckedAt)}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 skewl-tactile-btn skewl-surface font-bold"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={onOpenReleasePage}
                  className="inline-flex items-center gap-1.5 px-3 py-2 skewl-tactile-btn skewl-surface font-bold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open GitHub Releases</span>
                </button>
                <button
                  type="button"
                  onClick={onCheckAgain}
                  className="inline-flex items-center gap-1.5 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Try Again</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
