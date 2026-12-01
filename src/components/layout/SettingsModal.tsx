import React, { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Check,
  Download,
  FolderOpen,
  Notebook,
  Palette,
  PenTool,
  Pin,
  RefreshCw,
  RotateCcw,
  Tablet,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CoursePackPlugin } from '../../courses/coursePackTypes';
import { getModuleSubjectCompletion } from '../../engine/progression';
import {
  exportPageToPng,
  exportScratchpadToJson,
  parseImportedScratchpadJson,
  triggerTextDownload,
  type EraserMode,
  type PaperPattern,
  type PaperTonePref,
  type PenStyle,
  type SavedScratchpad,
  type ScratchPagedStyle,
  type ScratchScrollDirection,
  type ScratchScrollMode,
  type ScratchpadPreferences,
  type StylusButtonAction,
  type TrashedScratchpad,
} from '../../engine/scratchpadStore';
import { APP_THEMES, type ThemeId } from '../../engine/themes';
import { formatLastCheckedRelative } from '../../engine/updateChecker';
import type { ModuleProgress } from '../../engine/types';

export type SettingsTab = 'appearance' | 'scratchpads' | 'tablet' | 'progress';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  themeId: ThemeId;
  onSelectTheme: (id: ThemeId) => void;
  scratchpadPrefs: ScratchpadPreferences;
  onUpdateScratchpadPrefs: (prefs: ScratchpadPreferences) => void;
  scratchpadLibrary: SavedScratchpad[];
  trashedScratchpads: TrashedScratchpad[];
  onLoadScratchpad: (pad: SavedScratchpad) => void;
  onRenameScratchpad: (id: string, title: string) => void;
  onDeleteScratchpad: (id: string) => void;
  onRestoreScratchpad: (id: string) => void;
  onPermanentlyDeleteScratchpad: (id: string) => void;
  onEmptyScratchpadTrash: () => void;
  onImportScratchpad: (pad: SavedScratchpad) => void;
  onOpenMasterNotebook?: () => void;
  onOpenTabletSync: () => void;
  activePack?: CoursePackPlugin | null;
  activeCourseProgress?: Record<string, ModuleProgress>;
  activeModuleId?: string;
  activeSubjectId?: string;
  onResetCurrentSection: () => void;
  onResetAllProgress: () => void;
  updateState?: DesktopUpdateState | null;
  onCheckForUpdates?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'appearance',
  onClose,
  themeId,
  onSelectTheme,
  scratchpadPrefs,
  onUpdateScratchpadPrefs,
  scratchpadLibrary,
  trashedScratchpads,
  onLoadScratchpad,
  onRenameScratchpad,
  onDeleteScratchpad,
  onRestoreScratchpad,
  onPermanentlyDeleteScratchpad,
  onEmptyScratchpadTrash,
  onImportScratchpad,
  onOpenMasterNotebook,
  onOpenTabletSync,
  activePack,
  activeCourseProgress,
  activeModuleId,
  activeSubjectId,
  onResetCurrentSection,
  onResetAllProgress,
  updateState,
  onCheckForUpdates,
}) => {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [libraryView, setLibraryView] = useState<'saved' | 'trash'>('saved');
  const [lastDeletedPad, setLastDeletedPad] = useState<SavedScratchpad | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [stylusProbeMsg, setStylusProbeMsg] = useState<string>(
    'Hover or press any S-Pen / EMR stylus button here to verify detection.',
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setLibraryView('saved');
      setLastDeletedPad(null);
      setConfirmEmptyTrash(false);
      setConfirmResetAll(false);
      setImportError(null);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const totalModules = activePack?.modules.length ?? 0;
  const completedQuests = activePack
    ? activePack.modules.filter((m) =>
        getModuleSubjectCompletion(m, activeCourseProgress?.[m.id]).allCompleted,
      ).length
    : 0;
  const activeMeta = activePack?.modules.find((m) => m.id === activeModuleId);
  const activeSubject = activeMeta?.subjects.find((s) => s.id === activeSubjectId);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = parseImportedScratchpadJson(txt);
      if (!parsed) {
        setImportError('Invalid Skewl Scratchpad JSON file.');
        return;
      }
      setImportError(null);
      onImportScratchpad(parsed);
    } catch {
      setImportError('Unable to read file.');
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65"
    >
      <div
        className="w-full max-w-2xl skewl-card flex flex-col max-h-[90dvh] overflow-hidden"
        role="dialog"
        aria-modal="true"
        aria-label="Skewl Settings"
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b-[1.5px] flex items-center justify-between gap-2 skewl-surface-soft"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="font-display-ghibli font-bold text-base">Settings &amp; Library</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 skewl-tactile-btn skewl-surface"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div
          className="px-4 py-2 border-b flex flex-wrap gap-1.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {(
            [
              ['appearance', 'Appearance & Pad', Palette],
              ['scratchpads', `Scratchpad Library (${scratchpadLibrary.length})`, BookMarked],
              ['tablet', 'Tablet & Sync', Tablet],
              ['progress', 'Progress & Reset', RotateCcw],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn text-xs font-bold ${
                tab === id ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80 hover:opacity-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs">
          {tab === 'appearance' && (
            <>
              <section className="space-y-2.5">
                <div className="font-mono-eng font-bold uppercase tracking-wider text-[11px] opacity-75">
                  Skewl Colour Themes
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {APP_THEMES.map((t) => {
                    const selected = t.id === themeId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onSelectTheme(t.id)}
                        style={
                          selected
                            ? {
                                backgroundColor: 'var(--bg-surface-soft)',
                                borderColor:
                                  t.id === 'bathhouse-ducks' ? 'var(--accent-gold)' : 'var(--accent)',
                              }
                            : undefined
                        }
                        className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border-[1.5px] text-left transition-colors ${
                          selected ? '' : 'skewl-surface hover:opacity-100 opacity-85'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex items-center gap-1 shrink-0">
                            {t.swatches.map((hex, i) => (
                              <span
                                key={i}
                                style={{ backgroundColor: hex, borderColor: 'var(--border-color)' }}
                                className="w-3 h-3 rounded-[3px] border"
                              />
                            ))}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold flex items-center gap-1.5">
                              <span className="truncate">{t.name}</span>
                              <span className="text-[9px] font-mono-eng uppercase px-1 rounded border skewl-surface-soft">
                                {t.mode}
                              </span>
                            </div>
                            <div className="text-[10px] opacity-70 truncate">{t.tagline}</div>
                          </div>
                        </div>
                        {selected && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />}
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="space-y-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-1.5 font-mono-eng font-bold uppercase tracking-wider text-[11px] opacity-75">
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Scratch Pad Defaults</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="skewl-plaque p-3 space-y-2">
                    <div className="font-bold">Default Paper Pattern</div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['grid', 'Grid'],
                          ['lined', 'Lined'],
                          ['dot', 'Dot'],
                          ['blank', 'Blank'],
                        ] as Array<[PaperPattern, string]>
                      ).map(([pId, lbl]) => (
                        <button
                          key={pId}
                          type="button"
                          onClick={() =>
                            onUpdateScratchpadPrefs({ ...scratchpadPrefs, defaultPattern: pId })
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                            scratchpadPrefs.defaultPattern === pId
                              ? 'skewl-accent-bg text-white'
                              : 'skewl-surface opacity-80'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="skewl-plaque p-3 space-y-2">
                    <div className="font-bold">Default Paper Tone</div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['auto', 'Match Theme'],
                          ['light', 'Paper White'],
                          ['dark', 'Dark Chalk'],
                        ] as Array<[PaperTonePref, string]>
                      ).map(([tId, lbl]) => (
                        <button
                          key={tId}
                          type="button"
                          onClick={() =>
                            onUpdateScratchpadPrefs({ ...scratchpadPrefs, tonePref: tId })
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                            scratchpadPrefs.tonePref === tId
                              ? 'skewl-accent-bg text-white'
                              : 'skewl-surface opacity-80'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="skewl-plaque p-3 space-y-2">
                    <div className="font-bold">Default Pen Tip Style</div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['fountain', 'Fountain'],
                          ['ballpoint', 'Ballpoint'],
                          ['pencil', 'Pencil'],
                          ['marker', 'Marker'],
                        ] as Array<[PenStyle, string]>
                      ).map(([psId, lbl]) => (
                        <button
                          key={psId}
                          type="button"
                          onClick={() =>
                            onUpdateScratchpadPrefs({ ...scratchpadPrefs, defaultPenStyle: psId })
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                            (scratchpadPrefs.defaultPenStyle ?? 'fountain') === psId
                              ? 'skewl-accent-bg text-white'
                              : 'skewl-surface opacity-80'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="skewl-plaque p-3 space-y-2">
                    <div className="font-bold">Default Eraser Mode</div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['stroke', 'Whole Stroke'],
                          ['area', 'Pixel Area'],
                        ] as Array<[EraserMode, string]>
                      ).map(([emId, lbl]) => (
                        <button
                          key={emId}
                          type="button"
                          onClick={() =>
                            onUpdateScratchpadPrefs({ ...scratchpadPrefs, defaultEraserMode: emId })
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                            (scratchpadPrefs.defaultEraserMode ?? 'stroke') === emId
                              ? 'skewl-accent-bg text-white'
                              : 'skewl-surface opacity-80'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScratchpadPrefs({
                        ...scratchpadPrefs,
                        snapToGrid: !scratchpadPrefs.snapToGrid,
                      })
                    }
                    className={`px-3 py-1.5 skewl-tactile-btn font-bold ${
                      scratchpadPrefs.snapToGrid ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                    }`}
                  >
                    Snap Components to 24px Grid: {scratchpadPrefs.snapToGrid ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateScratchpadPrefs({
                        ...scratchpadPrefs,
                        defaultPenOnly: !scratchpadPrefs.defaultPenOnly,
                      })
                    }
                    className={`px-3 py-1.5 skewl-tactile-btn font-bold ${
                      scratchpadPrefs.defaultPenOnly ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                    }`}
                  >
                    Default Stylus Palm Rejection: {scratchpadPrefs.defaultPenOnly ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="skewl-plaque p-3 space-y-2">
                    <div className="font-bold">Scroll Mode</div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['paged', 'Paged'],
                          ['infinite', 'Infinite'],
                        ] as Array<[ScratchScrollMode, string]>
                      ).map(([modeId, lbl]) => (
                        <button
                          key={modeId}
                          type="button"
                          onClick={() =>
                            onUpdateScratchpadPrefs({ ...scratchpadPrefs, scrollMode: modeId })
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                            scratchpadPrefs.scrollMode === modeId
                              ? 'skewl-accent-bg text-white'
                              : 'skewl-surface opacity-80'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="skewl-plaque p-3 space-y-2">
                    <div className="font-bold">Scroll Axis</div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['vertical', 'Vertical'],
                          ['horizontal', 'Horizontal'],
                        ] as Array<[ScratchScrollDirection, string]>
                      ).map(([dirId, lbl]) => (
                        <button
                          key={dirId}
                          type="button"
                          onClick={() =>
                            onUpdateScratchpadPrefs({ ...scratchpadPrefs, scrollDirection: dirId })
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                            scratchpadPrefs.scrollDirection === dirId
                              ? 'skewl-accent-bg text-white'
                              : 'skewl-surface opacity-80'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="skewl-plaque p-3 space-y-2">
                    <div className="font-bold">Paged Turn Style</div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['scroll', 'Scroll'],
                          ['flip', '3D Page Flip'],
                        ] as Array<[ScratchPagedStyle, string]>
                      ).map(([styleId, lbl]) => (
                        <button
                          key={styleId}
                          type="button"
                          onClick={() =>
                            onUpdateScratchpadPrefs({ ...scratchpadPrefs, pagedStyle: styleId })
                          }
                          className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                            scratchpadPrefs.pagedStyle === styleId
                              ? 'skewl-accent-bg text-white'
                              : 'skewl-surface opacity-80'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Stylus & EMR Pen Button Customizations */}
                <div className="skewl-plaque p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold">EMR / Stylus Button Mapping &amp; Pen Gestures</div>
                      <div className="text-[11px] opacity-75">
                        Configure S-Pen / EMR side buttons and smart drawing gestures on tablet &amp; desktop.
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block font-bold text-[11px]">
                        Primary EMR / S-Pen Button (bit 32 / btn 5)
                      </label>
                      <select
                        value={scratchpadPrefs.emrPrimaryAction}
                        onChange={(e) =>
                          onUpdateScratchpadPrefs({
                            ...scratchpadPrefs,
                            emrPrimaryAction: e.target.value as StylusButtonAction,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface text-xs font-semibold"
                        style={{ borderColor: 'var(--border-color)' }}
                      >
                        <option value="hold-eraser">Hold to Erase (Instant Release to Pen)</option>
                        <option value="toggle-eraser">Tap to Toggle Eraser / Pen</option>
                        <option value="undo">Undo Last Action</option>
                        <option value="redo">Redo Action</option>
                        <option value="switch-wire">Switch to Wire Tool</option>
                        <option value="switch-select">Switch to Move / Select</option>
                        <option value="none">Disabled</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block font-bold text-[11px]">
                        Secondary Barrel Button (bit 2 / btn 2)
                      </label>
                      <select
                        value={scratchpadPrefs.emrSecondaryAction}
                        onChange={(e) =>
                          onUpdateScratchpadPrefs({
                            ...scratchpadPrefs,
                            emrSecondaryAction: e.target.value as StylusButtonAction,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface text-xs font-semibold"
                        style={{ borderColor: 'var(--border-color)' }}
                      >
                        <option value="hold-eraser">Hold to Erase (Instant Release to Pen)</option>
                        <option value="toggle-eraser">Tap to Toggle Eraser / Pen</option>
                        <option value="undo">Undo Last Action</option>
                        <option value="redo">Redo Action</option>
                        <option value="switch-wire">Switch to Wire Tool</option>
                        <option value="switch-select">Switch to Move / Select</option>
                        <option value="none">Disabled</option>
                      </select>
                    </div>
                  </div>

                  {/* Interactive Stylus Hardware Test Pad */}
                  <div
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => {
                      const isPrimary = e.button === 5 || (e.buttons & 32) !== 0;
                      const isSecondary = e.button === 2 || (e.buttons & 2) !== 0;
                      const tag = isPrimary
                        ? `Primary EMR Button (button=${e.button}, buttons=${e.buttons}) -> ${scratchpadPrefs.emrPrimaryAction}`
                        : isSecondary
                          ? `Secondary Barrel Button (button=${e.button}, buttons=${e.buttons}) -> ${scratchpadPrefs.emrSecondaryAction}`
                          : `Tip / Click only (pointerType=${e.pointerType}, button=${e.button}, buttons=${e.buttons})`;
                      setStylusProbeMsg(tag);
                    }}
                    onPointerMove={(e) => {
                      if (e.pointerType !== 'pen') return;
                      const isPrimary = (e.buttons & 32) !== 0;
                      const isSecondary = (e.buttons & 2) !== 0;
                      if (isPrimary) {
                        setStylusProbeMsg(
                          `Hovering with Primary EMR Button held (buttons=${e.buttons}) -> ${scratchpadPrefs.emrPrimaryAction}`,
                        );
                      } else if (isSecondary) {
                        setStylusProbeMsg(
                          `Hovering with Secondary Barrel Button held (buttons=${e.buttons}) -> ${scratchpadPrefs.emrSecondaryAction}`,
                        );
                      }
                    }}
                    style={{ borderColor: 'var(--accent-gold)', touchAction: 'none' }}
                    className="p-2.5 rounded-lg border border-dashed skewl-surface text-[11px] font-mono-eng cursor-crosshair select-none"
                  >
                    <div className="text-[10px] uppercase font-bold opacity-70 mb-0.5">
                      Interactive Stylus Button Test Zone
                    </div>
                    <div style={{ color: 'var(--accent-gold)' }}>{stylusProbeMsg}</div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(
                      [
                        ['doubleTapBlankToPen', 'Double-Tap Blank -> Pen'],
                        ['doubleTapComponentRotate', 'Double-Tap Part -> Rotate 90°'],
                        ['holdNodeToWire', 'Hold Node -> Draw Wire'],
                        ['holdToStraightenShapes', 'Hold End of Stroke -> Straighten Shape'],
                      ] as const
                    ).map(([key, lbl]) => {
                      const active = scratchpadPrefs[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            onUpdateScratchpadPrefs({
                              ...scratchpadPrefs,
                              [key]: !active,
                            })
                          }
                          className={`px-2.5 py-1 skewl-tactile-btn text-[11px] font-bold ${
                            active ? 'skewl-accent-bg text-white' : 'skewl-surface opacity-80'
                          }`}
                        >
                          {lbl}: {active ? 'ON' : 'OFF'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {onCheckForUpdates && (
                <section className="space-y-2.5 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="font-mono-eng font-bold uppercase tracking-wider text-[11px] opacity-75">
                    App Version &amp; Updates
                  </div>
                  <div className="skewl-plaque p-3 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <div className="font-bold flex flex-wrap items-center gap-2">
                        <span>
                          Skewl v
                          {updateState?.currentVersion ??
                            (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '')}
                        </span>
                        {updateState?.status === 'checking' && (
                          <span
                            className="text-[10px] font-mono-eng px-1.5 py-0.5 rounded border font-bold opacity-80"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            Checking...
                          </span>
                        )}
                        {updateState?.status === 'available' && updateState.availableVersion && (
                          <span
                            className="text-[10px] font-mono-eng px-1.5 py-0.5 rounded border font-bold"
                            style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                          >
                            Update v{updateState.availableVersion} available
                          </span>
                        )}
                        {updateState?.status === 'downloading' && (
                          <span
                            className="text-[10px] font-mono-eng px-1.5 py-0.5 rounded border font-bold"
                            style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                          >
                            Downloading {Math.max(0, Math.min(100, Math.round(updateState.percent || 0)))}%
                          </span>
                        )}
                        {updateState?.status === 'downloaded' && updateState.availableVersion && (
                          <span
                            className="text-[10px] font-mono-eng px-1.5 py-0.5 rounded border font-bold"
                            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                          >
                            v{updateState.availableVersion} ready to install
                          </span>
                        )}
                        {updateState?.status === 'not-available' && (
                          <span
                            className="text-[10px] font-mono-eng px-1.5 py-0.5 rounded border font-bold opacity-80"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            Up to date
                          </span>
                        )}
                        {updateState?.status === 'error' && (
                          <span
                            className="text-[10px] font-mono-eng px-1.5 py-0.5 rounded border font-bold"
                            style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
                          >
                            Check failed
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] opacity-75">
                        Checks GitHub Releases (TiamDesigns/Skewl) for new versions.
                        {updateState?.lastCheckedAt
                          ? ` · Last checked: ${formatLastCheckedRelative(updateState.lastCheckedAt)}`
                          : ''}
                      </div>
                      {updateState?.status === 'error' && updateState.error && (
                        <div
                          className="text-[11px] opacity-90 pt-0.5 break-words"
                          style={{ color: 'var(--accent-terracotta)' }}
                        >
                          {updateState.error}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={onCheckForUpdates}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface font-bold shrink-0"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${updateState?.status === 'checking' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {updateState?.status === 'available' || updateState?.status === 'downloaded'
                          ? 'View Update'
                          : 'Check for Updates'}
                      </span>
                    </button>
                  </div>
                </section>
              )}
            </>
          )}

          {tab === 'scratchpads' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 skewl-plaque p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLibraryView('saved');
                      setConfirmEmptyTrash(false);
                    }}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                      libraryView === 'saved' ? 'skewl-accent-bg text-white' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    Saved ({scratchpadLibrary.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibraryView('trash')}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                      libraryView === 'trash' ? 'skewl-accent-bg text-white' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    Recently Deleted ({trashedScratchpads.length})
                  </button>
                </div>

                {libraryView === 'saved' ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenMasterNotebook && (
                      <button
                        type="button"
                        onClick={onOpenMasterNotebook}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                      >
                        <Notebook className="w-3.5 h-3.5" />
                        <span>Open Master Notebook</span>
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json,.json"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface-soft font-bold"
                    >
                      <Upload className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                      <span>Import JSON</span>
                    </button>
                  </div>
                ) : (
                  trashedScratchpads.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      {!confirmEmptyTrash ? (
                        <button
                          type="button"
                          onClick={() => setConfirmEmptyTrash(true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 skewl-tactile-btn skewl-surface-soft font-bold"
                          style={{ color: 'var(--accent-terracotta)' }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Empty Trash</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onEmptyScratchpadTrash();
                              setConfirmEmptyTrash(false);
                            }}
                            className="px-2.5 py-1.5 skewl-tactile-btn text-white font-bold"
                            style={{ backgroundColor: 'var(--accent-terracotta)' }}
                          >
                            Confirm Empty
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmEmptyTrash(false)}
                            className="px-2 py-1.5 skewl-tactile-btn skewl-surface font-bold"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  )
                )}
              </div>

              {importError && (
                <div
                  className="p-2.5 rounded-lg border text-xs font-semibold"
                  style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
                >
                  {importError}
                </div>
              )}

              {lastDeletedPad && libraryView === 'saved' && (
                <div
                  className="p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 skewl-surface-soft"
                  style={{ borderColor: 'var(--accent-gold)' }}
                >
                  <span>
                    Moved <strong>{lastDeletedPad.title}</strong> to Recently Deleted (recoverable for 30 days).
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onRestoreScratchpad(lastDeletedPad.id);
                        setLastDeletedPad(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setLastDeletedPad(null)}
                      className="p-1 opacity-70 hover:opacity-100"
                      aria-label="Dismiss notice"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {libraryView === 'saved' ? (
                scratchpadLibrary.length === 0 ? (
                  <div className="skewl-plaque p-6 text-center opacity-75">
                    No saved scratchpads yet. Open the Scratch Pad and click <strong>Save</strong> to build your library.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {scratchpadLibrary.map((pad) => (
                      <div
                        key={pad.id}
                        className="skewl-plaque p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          {editingId === pad.id ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editingTitle}
                                onChange={(e) => setEditingTitle(e.target.value)}
                                className="px-2 py-1 rounded border skewl-surface text-xs font-bold"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  onRenameScratchpad(pad.id, editingTitle);
                                  setEditingId(null);
                                }}
                                className="px-2 py-1 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-1.5">
                                {pad.pinned && (
                                  <Pin className="w-3 h-3 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(pad.id);
                                    setEditingTitle(pad.title);
                                  }}
                                  className="font-display-ghibli font-bold text-sm hover:underline text-left"
                                  title="Click to rename"
                                >
                                  {pad.title}
                                </button>
                                <span
                                  className="px-1.5 py-0.5 rounded border text-[9px] font-mono-eng font-bold"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                >
                                  {pad.courseCode ?? 'General'}
                                </span>
                              </div>
                              <div className="text-[10px] font-mono-eng opacity-70 mt-0.5">
                                {pad.pages.length} page(s) · {pad.pattern} · {pad.tone} ·{' '}
                                {new Date(pad.updatedAt).toLocaleDateString()}
                              </div>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onLoadScratchpad(pad);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                          >
                            <FolderOpen className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              exportPageToPng(
                                pad.pages[0],
                                960,
                                640,
                                pad.pattern,
                                pad.tone,
                                `${pad.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`,
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface font-bold"
                          >
                            <Download className="w-3 h-3" />
                            <span>PNG</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerTextDownload(
                                `${pad.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.skewlpad.json`,
                                exportScratchpadToJson(pad),
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface font-bold"
                          >
                            <Download className="w-3 h-3" />
                            <span>JSON</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteScratchpad(pad.id);
                              setLastDeletedPad(pad);
                            }}
                            className="p-1.5 skewl-tactile-btn skewl-surface"
                            style={{ color: 'var(--accent-terracotta)' }}
                            title="Move scratchpad to Recently Deleted"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="space-y-2.5">
                  <p className="opacity-80">
                    Deleted scratchpads stay recoverable for 30 days before permanent removal.
                  </p>
                  {trashedScratchpads.length === 0 ? (
                    <div className="skewl-plaque p-6 text-center opacity-75">
                      Recently Deleted is empty.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {trashedScratchpads.map((entry) => {
                        const daysLeft = Math.max(
                          1,
                          Math.ceil((entry.expiresAt - Date.now()) / (24 * 60 * 60 * 1000)),
                        );
                        return (
                          <div
                            key={entry.pad.id}
                            className="skewl-plaque p-3 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-display-ghibli font-bold text-sm truncate">
                                {entry.pad.title}
                              </div>
                              <div className="text-[10px] font-mono-eng opacity-75 mt-0.5">
                                {entry.pad.pages.length} page(s) · Deleted{' '}
                                {new Date(entry.deletedAt).toLocaleDateString()} ·{' '}
                                <span style={{ color: 'var(--accent-gold)' }}>
                                  {daysLeft} day{daysLeft === 1 ? '' : 's'} left
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onRestoreScratchpad(entry.pad.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Restore</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onPermanentlyDeleteScratchpad(entry.pad.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface font-bold"
                                style={{ color: 'var(--accent-terracotta)' }}
                                title="Delete forever"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete Forever</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'tablet' && (
            <div className="skewl-plaque p-4 space-y-3">
              <div className="flex items-center gap-2 font-display-ghibli font-bold text-sm">
                <Tablet className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                <span>Android Tablet App (.apk) &amp; Local Wi-Fi Sync</span>
              </div>
              <p className="opacity-85 leading-relaxed">
                Transfer or install the standalone offline Android app on your tablet over local Wi-Fi, or open the browser install QR code.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTabletSync();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
              >
                <Tablet className="w-4 h-4" />
                <span>Open Tablet QR &amp; APK Installer</span>
              </button>
            </div>
          )}

          {tab === 'progress' && (
            <div className="space-y-4">
              {activePack ? (
                <>
                  <div className="skewl-plaque p-4 space-y-1.5">
                    <div className="font-mono-eng font-bold text-[11px] uppercase tracking-wider opacity-75">
                      Campaign Summary
                    </div>
                    <div className="text-sm font-display-ghibli font-bold">
                      {completedQuests}/{totalModules} {activePack.manifest.code} Quests Completed
                    </div>
                    {activeMeta && activeSubject && (
                      <div className="opacity-80">
                        Current section: Quest {activeMeta.number} ·{' '}
                        {activeSubject.label.replace(/^\d+\.\s*/, '')}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="skewl-plaque p-3.5 space-y-2">
                      <div className="font-bold">Restart Current Section</div>
                      <p className="text-[11px] opacity-80">
                        Resets only the active section back to Tier 1 (0/5) with 3 fresh lives.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          onResetCurrentSection();
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface font-bold"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Section Streak</span>
                      </button>
                    </div>

                    <div
                      className="skewl-plaque p-3.5 space-y-2"
                      style={{ borderColor: 'var(--accent-terracotta)' }}
                    >
                      <div className="font-bold" style={{ color: 'var(--accent-terracotta)' }}>
                        Reset All Quest Progress
                      </div>
                      <p className="text-[11px] opacity-80">
                        Clears all streaks, completed quests, mastery seals, and section lives across {activePack.manifest.code} Modules 1–{totalModules}.
                      </p>
                      {!confirmResetAll ? (
                        <button
                          type="button"
                          onClick={() => setConfirmResetAll(true)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface font-bold"
                          style={{ color: 'var(--accent-terracotta)' }}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Quest Progress</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onResetAllProgress();
                              setConfirmResetAll(false);
                              onClose();
                            }}
                            className="px-3 py-1.5 skewl-tactile-btn text-white font-bold"
                            style={{ backgroundColor: 'var(--accent-terracotta)' }}
                          >
                            Confirm Full Reset
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetAll(false)}
                            className="px-2.5 py-1.5 skewl-tactile-btn skewl-surface font-bold"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              ) : (
                <div className="skewl-plaque p-4 space-y-1.5">
                  <div className="font-mono-eng font-bold text-[11px] uppercase tracking-wider opacity-75">
                    Campaign Summary
                  </div>
                  <div className="text-sm font-display-ghibli font-bold">No Course Active</div>
                  <p className="text-[11px] opacity-80">
                    Open an installed course to view or reset its quest progress.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
