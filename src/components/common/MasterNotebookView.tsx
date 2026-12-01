import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Code2,
  Copy,
  Cpu,
  Download,
  FileJson,
  FileText,
  Folder,
  LayoutGrid,
  List,
  Notebook,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Sigma,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CourseDefinition } from '../../courses/registry';
import {
  exportPageToPng,
  exportScratchpadToJson,
  extractScratchpadSearchText,
  inferDefaultToolkit,
  normalizeScratchpadCourseMeta,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  parseImportedScratchpadJson,
  SCRATCHPAD_TRASH_RETENTION_MS,
  triggerTextDownload,
  type SavedScratchpad,
  type ScratchToolkitId,
  type TrashedScratchpad,
} from '../../engine/scratchpadStore';
import { NoteThumbnail } from './NoteThumbnail';

export interface MasterNotebookViewProps {
  courses: CourseDefinition[];
  library: SavedScratchpad[];
  trash: TrashedScratchpad[];
  initialFolder?: string;
  onOpenNote: (pad: SavedScratchpad) => void;
  onNewNote: (courseId: string | null) => void;
  onUpdateNoteMeta: (
    id: string,
    patch: Partial<
      Pick<
        SavedScratchpad,
        'title' | 'courseId' | 'courseCode' | 'courseTitle' | 'courseAccentHex' | 'pinned' | 'toolkit'
      >
    >,
  ) => void;
  onDuplicateNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onRestoreTrash: (id: string) => void;
  onEmptyTrash: () => void;
  onImportJson: (pad: SavedScratchpad) => void;
}

interface CourseFolderItem {
  id: string;
  code: string;
  title: string;
  accentHex: string;
  count: number;
  archived?: boolean;
}

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 7 * 86400) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function ToolkitBadge({ toolkit }: { toolkit: ScratchToolkitId }) {
  if (toolkit === 'circuit') {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono-eng font-bold"
        style={{ borderColor: 'rgba(217, 119, 6, 0.35)', color: '#d97706' }}
      >
        <Cpu className="w-2.5 h-2.5" />
        <span>Circuits</span>
      </span>
    );
  }
  if (toolkit === 'code-trace') {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono-eng font-bold"
        style={{ borderColor: 'rgba(37, 99, 235, 0.35)', color: '#3b82f6' }}
      >
        <Code2 className="w-2.5 h-2.5" />
        <span>Code</span>
      </span>
    );
  }
  if (toolkit === 'math') {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono-eng font-bold"
        style={{ borderColor: 'rgba(139, 92, 246, 0.35)', color: '#8b5cf6' }}
      >
        <Sigma className="w-2.5 h-2.5" />
        <span>Math</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[9px] font-mono-eng font-bold opacity-75"
      style={{ borderColor: 'var(--border-subtle)' }}
    >
      <FileText className="w-2.5 h-2.5" />
      <span>Notes</span>
    </span>
  );
}

export const MasterNotebookView: React.FC<MasterNotebookViewProps> = ({
  courses,
  library,
  trash,
  initialFolder = 'all',
  onOpenNote,
  onNewNote,
  onUpdateNoteMeta,
  onDuplicateNote,
  onDeleteNote,
  onRestoreTrash,
  onEmptyTrash,
  onImportJson,
}) => {
  const [activeFolder, setActiveFolder] = useState<string>(initialFolder);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'pages'>('updated');
  const [allViewMode, setAllViewMode] = useState<'grouped' | 'grid'>('grouped');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [undoDeleteNote, setUndoDeleteNote] = useState<{ id: string; title: string } | null>(null);
  const [confirmEmptyTrash, setConfirmEmptyTrash] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const undoTimerRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveFolder(initialFolder || 'all');
  }, [initialFolder]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const normalizedNotes = useMemo(
    () => library.map((pad) => normalizeScratchpadCourseMeta(pad)),
    [library],
  );

  const courseFolders = useMemo<CourseFolderItem[]>(() => {
    const byId = new Map<string, CourseFolderItem>();
    for (const c of courses) {
      byId.set(c.id, {
        id: c.id,
        code: c.code,
        title: c.title,
        accentHex: c.accentHex || '#d97706',
        count: 0,
      });
    }
    for (const pad of normalizedNotes) {
      if (!pad.courseId) continue;
      const existing = byId.get(pad.courseId);
      if (existing) {
        existing.count += 1;
      } else {
        byId.set(pad.courseId, {
          id: pad.courseId,
          code: pad.courseCode || pad.courseId.toUpperCase(),
          title: pad.courseTitle || 'Archived Course',
          accentHex: pad.courseAccentHex || '#78716c',
          count: 1,
          archived: true,
        });
      }
    }
    return Array.from(byId.values());
  }, [courses, normalizedNotes]);

  const pinnedCount = useMemo(
    () => normalizedNotes.filter((p) => Boolean(p.pinned)).length,
    [normalizedNotes],
  );
  const generalCount = useMemo(
    () => normalizedNotes.filter((p) => !p.courseId).length,
    [normalizedNotes],
  );

  const sortNotes = (items: SavedScratchpad[]) => {
    return [...items].sort((a, b) => {
      const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
      if (pinDiff !== 0) return pinDiff;
      if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'pages') return b.pages.length - a.pages.length || b.updatedAt - a.updatedAt;
      return b.updatedAt - a.updatedAt;
    });
  };

  const searchFilteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = !q
      ? normalizedNotes
      : normalizedNotes.filter((pad) =>
          extractScratchpadSearchText(pad).toLowerCase().includes(q),
        );
    return sortNotes(list);
  }, [normalizedNotes, searchQuery, sortBy]);

  const folderNotes = useMemo(() => {
    if (activeFolder === 'trash') return [];
    if (activeFolder === 'all') return searchFilteredNotes;
    if (activeFolder === 'pinned') return searchFilteredNotes.filter((p) => Boolean(p.pinned));
    if (activeFolder === 'general') return searchFilteredNotes.filter((p) => !p.courseId);
    return searchFilteredNotes.filter((p) => p.courseId === activeFolder);
  }, [activeFolder, searchFilteredNotes]);

  const activeCourseFolder =
    courseFolders.find((cf) => cf.id === activeFolder) ?? null;

  const newNoteCourseTarget: string | null = activeCourseFolder ? activeCourseFolder.id : null;

  const handleStartRename = (pad: SavedScratchpad) => {
    setEditingNoteId(pad.id);
    setEditingTitle(pad.title);
  };

  const handleCommitRename = (pad: SavedScratchpad) => {
    const trimmed = editingTitle.trim();
    if (trimmed && trimmed !== pad.title) {
      onUpdateNoteMeta(pad.id, { title: trimmed });
    }
    setEditingNoteId(null);
  };

  const handleMoveCourse = (pad: SavedScratchpad, nextCourseIdRaw: string) => {
    const nextCourseId = nextCourseIdRaw || null;
    if (!nextCourseId) {
      onUpdateNoteMeta(pad.id, {
        courseId: null,
        courseCode: undefined,
        courseTitle: undefined,
        courseAccentHex: undefined,
      });
      return;
    }
    const target = courseFolders.find((cf) => cf.id === nextCourseId);
    onUpdateNoteMeta(pad.id, {
      courseId: nextCourseId,
      courseCode: target?.code,
      courseTitle: target?.title,
      courseAccentHex: target?.accentHex,
    });
  };

  const handleTrashNote = (pad: SavedScratchpad) => {
    onDeleteNote(pad.id);
    setUndoDeleteNote({ id: pad.id, title: pad.title || 'Untitled Note' });
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      setUndoDeleteNote(null);
      undoTimerRef.current = null;
    }, 5000);
  };

  const handleUndoTrash = () => {
    if (!undoDeleteNote) return;
    onRestoreTrash(undoDeleteNote.id);
    setUndoDeleteNote(null);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedScratchpadJson(text);
      if (!parsed) {
        setStatusMessage('Invalid .json scratchpad file.');
        window.setTimeout(() => setStatusMessage(null), 2600);
        return;
      }
      const matchedCourse = parsed.courseId
        ? courseFolders.find((cf) => cf.id === parsed.courseId)
        : activeCourseFolder;
      const hydrated: SavedScratchpad = {
        ...parsed,
        id: `pad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: Date.now(),
        courseId: parsed.courseId !== undefined ? parsed.courseId : (activeCourseFolder?.id ?? null),
        courseCode: parsed.courseCode ?? matchedCourse?.code,
        courseTitle: parsed.courseTitle ?? matchedCourse?.title,
        courseAccentHex: parsed.courseAccentHex ?? matchedCourse?.accentHex,
      };
      onImportJson(hydrated);
      setStatusMessage(`Imported "${hydrated.title}"`);
      window.setTimeout(() => setStatusMessage(null), 2400);
    } catch {
      setStatusMessage('Failed to read JSON file.');
      window.setTimeout(() => setStatusMessage(null), 2600);
    }
  };

  const renderNoteCard = (pad: SavedScratchpad) => {
    const toolkit = inferDefaultToolkit(pad);
    const isEditing = editingNoteId === pad.id;
    const courseBadge = pad.courseCode || 'General';
    const accentHex = pad.courseAccentHex || '#b45309';

    return (
      <article
        key={pad.id}
        className="skewl-card p-3 flex flex-col gap-2.5 group transition-transform hover:-translate-y-0.5"
        style={{ borderColor: pad.pinned ? 'var(--accent-gold)' : 'var(--border-color)' }}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpenNote(pad)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenNote(pad);
            }
          }}
          className="cursor-pointer focus:outline-none"
          title="Open note in full-screen Scratchpad"
        >
          <NoteThumbnail pad={pad} />
        </div>

        <div className="space-y-1.5 flex-1 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-1.5">
              {isEditing ? (
                <div className="flex-1 flex items-center gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={editingTitle}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCommitRename(pad);
                      if (e.key === 'Escape') setEditingNoteId(null);
                    }}
                    onBlur={() => handleCommitRename(pad)}
                    className="flex-1 min-w-0 px-1.5 py-0.5 rounded border text-xs font-bold skewl-surface focus:outline-none focus:border-[var(--accent-gold)]"
                    style={{ borderColor: 'var(--accent-gold)' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleCommitRename(pad)}
                    className="p-1 rounded skewl-surface-soft"
                    title="Save title"
                  >
                    <Check className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                  </button>
                </div>
              ) : (
                <div className="flex-1 min-w-0 flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onOpenNote(pad)}
                    onDoubleClick={() => handleStartRename(pad)}
                    className="text-left text-sm font-display-ghibli font-bold truncate hover:underline"
                    title={pad.title}
                  >
                    {pad.title || 'Untitled Note'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartRename(pad)}
                    className="opacity-0 group-hover:opacity-70 hover:!opacity-100 p-0.5 rounded shrink-0"
                    title="Rename note"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onUpdateNoteMeta(pad.id, { pinned: !pad.pinned })}
                className="p-1 rounded hover:bg-black/10 shrink-0"
                style={pad.pinned ? { color: 'var(--accent-gold)' } : undefined}
                title={pad.pinned ? 'Unpin note' : 'Pin note'}
              >
                {pad.pinned ? (
                  <Pin className="w-3.5 h-3.5" />
                ) : (
                  <PinOff className="w-3.5 h-3.5 opacity-45 group-hover:opacity-80" />
                )}
              </button>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono-eng">
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-bold"
                style={{ borderColor: `${accentHex}55`, color: accentHex }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: accentHex }}
                />
                <span>{courseBadge}</span>
              </span>
              <ToolkitBadge toolkit={toolkit} />
              <span className="inline-flex items-center gap-1 opacity-65 ml-auto">
                <Clock className="w-2.5 h-2.5" />
                <span>{formatRelativeTime(pad.updatedAt)}</span>
              </span>
            </div>
          </div>

          <div
            className="pt-2 border-t flex items-center justify-between gap-1.5 text-[10px]"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <select
              value={pad.courseId ?? ''}
              onChange={(e) => handleMoveCourse(pad, e.target.value)}
              aria-label={`Assign course folder for ${pad.title}`}
              title="Move note to course folder"
              className="min-w-0 max-w-[130px] px-1.5 py-1 rounded border text-[10px] font-bold skewl-surface-soft focus:outline-none focus:border-[var(--accent-gold)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <option value="">General / Textbook</option>
              {courseFolders.map((cf) => (
                <option key={cf.id} value={cf.id}>
                  {cf.code}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onDuplicateNote(pad.id)}
                className="p-1.5 rounded skewl-surface-soft hover:opacity-100 opacity-80"
                title="Duplicate note"
              >
                <Copy className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const firstPage = pad.pages[0] ?? { strokes: [], components: [], wires: [] };
                  const safe = (pad.title || 'note').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                  exportPageToPng(firstPage, PAGE_WIDTH, PAGE_HEIGHT, pad.pattern, pad.tone, `${safe}.png`);
                }}
                className="p-1.5 rounded skewl-surface-soft hover:opacity-100 opacity-80"
                title="Export Page 1 as PNG"
              >
                <Download className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const safe = (pad.title || 'note').toLowerCase().replace(/[^a-z0-9]+/g, '-');
                  triggerTextDownload(`${safe}.skewlpad.json`, exportScratchpadToJson(pad));
                }}
                className="p-1.5 rounded skewl-surface-soft hover:opacity-100 opacity-80"
                title="Export as JSON"
              >
                <FileJson className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleTrashNote(pad)}
                className="p-1.5 rounded skewl-surface-soft hover:opacity-100 opacity-80"
                style={{ color: 'var(--accent-terracotta)' }}
                title="Move to Recently Deleted"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  const activeFolderLabel =
    activeFolder === 'all'
      ? 'All Notes'
      : activeFolder === 'pinned'
        ? 'Pinned Notes'
        : activeFolder === 'general'
          ? 'General & Textbook Problems'
          : activeFolder === 'trash'
            ? 'Recently Deleted (30-Day Retention)'
            : activeCourseFolder
              ? `${activeCourseFolder.code} · ${activeCourseFolder.title}`
              : 'Course Notes';

  const pinnedInAll = allViewMode === 'grouped' ? folderNotes.filter((p) => Boolean(p.pinned)) : [];
  const generalInAll = allViewMode === 'grouped' ? folderNotes.filter((p) => !p.courseId) : [];
  const emptyCourses = courseFolders.filter((cf) => !cf.archived && cf.count === 0);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 flex flex-col lg:flex-row gap-5">
      {/* Left Folder Navigation Rail */}
      <aside className="lg:w-64 shrink-0 space-y-3">
        <div className="skewl-card p-3 space-y-1.5">
          <div className="px-2 pb-1 flex items-center gap-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <Notebook className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <span className="font-display-ghibli font-bold text-sm">Master Notebook</span>
          </div>

          <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {(
              [
                ['all', 'All Notes', normalizedNotes.length, Notebook, null],
                ['pinned', 'Pinned', pinnedCount, Pin, '#d97706'],
                ['general', 'General / Textbook', generalCount, FileText, '#059669'],
              ] as const
            ).map(([fId, fLabel, count, Icon, dotHex]) => {
              const selected = activeFolder === fId;
              return (
                <button
                  key={fId}
                  type="button"
                  onClick={() => setActiveFolder(fId)}
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-bold shrink-0 lg:w-full transition-colors ${
                    selected ? 'skewl-surface-soft' : 'border-transparent hover:bg-black/10'
                  }`}
                  style={selected ? { borderColor: 'var(--accent-gold)' } : undefined}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className="w-3.5 h-3.5 shrink-0"
                      style={selected ? { color: 'var(--accent-gold)' } : dotHex ? { color: dotHex } : undefined}
                    />
                    <span className="truncate">{fLabel}</span>
                  </span>
                  <span className="font-mono-eng text-[10px] opacity-70">{count}</span>
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="px-2 text-[10px] font-mono-eng uppercase font-bold opacity-65">
              Course Folders
            </div>
            <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
              {courseFolders.map((cf) => {
                const selected = activeFolder === cf.id;
                return (
                  <button
                    key={cf.id}
                    type="button"
                    onClick={() => setActiveFolder(cf.id)}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-bold shrink-0 lg:w-full transition-colors ${
                      selected ? 'skewl-surface-soft' : 'border-transparent hover:bg-black/10'
                    }`}
                    style={selected ? { borderColor: cf.accentHex } : undefined}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cf.accentHex }}
                      />
                      <span className="min-w-0 truncate">
                        <span className="font-mono-eng">{cf.code}</span>
                        <span className="hidden lg:inline opacity-75 font-normal"> · {cf.title}</span>
                      </span>
                    </span>
                    <span className="font-mono-eng text-[10px] opacity-70">{cf.count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => {
                setActiveFolder('trash');
                setConfirmEmptyTrash(false);
              }}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left text-xs font-bold w-full transition-colors ${
                activeFolder === 'trash'
                  ? 'skewl-surface-soft'
                  : 'border-transparent hover:bg-black/10'
              }`}
              style={
                activeFolder === 'trash'
                  ? { borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }
                  : undefined
              }
            >
              <span className="flex items-center gap-2">
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Recently Deleted</span>
              </span>
              <span className="font-mono-eng text-[10px] opacity-70">{trash.length}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <section className="flex-1 min-w-0 space-y-4">
        {/* Top Action & Filter Bar */}
        <div className="skewl-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                {activeCourseFolder ? (
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: activeCourseFolder.accentHex }}
                  />
                ) : (
                  <Folder className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                )}
                <h2 className="font-display-ghibli font-bold text-lg sm:text-xl">
                  {activeFolderLabel}
                </h2>
              </div>
              <p className="text-xs opacity-70 mt-0.5">
                {activeFolder === 'trash'
                  ? `${trash.length} deleted note${trash.length === 1 ? '' : 's'} · automatically purged after 30 days`
                  : `${folderNotes.length} note${folderNotes.length === 1 ? '' : 's'} shown`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeFolder !== 'trash' && (
                <>
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import .json</span>
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                  <button
                    type="button"
                    onClick={() => onNewNote(newNoteCourseTarget)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      New {activeCourseFolder ? `${activeCourseFolder.code} Note` : 'Note'}
                    </span>
                  </button>
                </>
              )}

              {activeFolder === 'trash' && trash.length > 0 && (
                confirmEmptyTrash ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onEmptyTrash();
                        setConfirmEmptyTrash(false);
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 text-white"
                    >
                      Confirm Purge All ({trash.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEmptyTrash(false)}
                      className="px-2.5 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyTrash(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
                    style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Empty Trash</span>
                  </button>
                )
              )}
            </div>
          </div>

          {activeFolder !== 'trash' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search note titles, course codes, typed text boxes & part labels..."
                  className="w-full pl-8 pr-8 py-1.5 rounded-lg border text-xs skewl-surface-soft focus:outline-none focus:border-[var(--accent-gold)]"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-1 absolute right-1.5 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100"
                    title="Clear search"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'updated' | 'title' | 'pages')}
                aria-label="Sort notes by"
                className="px-2.5 py-1.5 rounded-lg border text-xs font-bold skewl-surface-soft focus:outline-none focus:border-[var(--accent-gold)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <option value="updated">Sort: Recently Updated</option>
                <option value="title">Sort: Title A–Z</option>
                <option value="pages">Sort: Most Pages</option>
              </select>

              {activeFolder === 'all' && (
                <div className="flex items-center gap-0.5 skewl-plaque p-0.5 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setAllViewMode('grouped')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded ${
                      allViewMode === 'grouped' ? 'skewl-accent-bg text-white' : 'opacity-75'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span>By Course</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllViewMode('grid')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded ${
                      allViewMode === 'grid' ? 'skewl-accent-bg text-white' : 'opacity-75'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>All Grid</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {(undoDeleteNote || statusMessage) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg skewl-surface-soft border text-xs font-bold" style={{ borderColor: 'var(--accent-gold)' }}>
              <span>
                {statusMessage ?? `Moved "${undoDeleteNote?.title}" to Recently Deleted.`}
              </span>
              {undoDeleteNote && (
                <button
                  type="button"
                  onClick={handleUndoTrash}
                  className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-accent-bg text-white text-[11px] font-bold"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Undo</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Folder Content */}
        {activeFolder === 'trash' ? (
          trash.length === 0 ? (
            <div className="skewl-card p-10 text-center space-y-2">
              <Trash2 className="w-8 h-8 mx-auto opacity-35" />
              <div className="font-display-ghibli font-bold text-base">Recently Deleted is Empty</div>
              <p className="text-xs opacity-65">
                Deleted notes stay recoverable here for 30 days before permanent removal.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {trash.map((item) => {
                const ageMs = Date.now() - item.deletedAt;
                const daysLeft = Math.max(
                  1,
                  Math.ceil((SCRATCHPAD_TRASH_RETENTION_MS - ageMs) / (24 * 60 * 60 * 1000)),
                );
                return (
                  <article key={item.pad.id} className="skewl-card p-3 space-y-2.5 opacity-90">
                    <NoteThumbnail pad={item.pad} />
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-display-ghibli font-bold text-sm truncate">
                          {item.pad.title || 'Untitled Note'}
                        </div>
                        <div className="text-[11px] font-mono-eng opacity-70">
                          {item.pad.courseCode ?? 'General'} · {daysLeft}d remaining
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRestoreTrash(item.pad.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : folderNotes.length === 0 ? (
          <div className="skewl-card p-10 text-center space-y-3">
            <Notebook className="w-9 h-9 mx-auto opacity-35" style={{ color: 'var(--accent-gold)' }} />
            <div className="font-display-ghibli font-bold text-base">
              {searchQuery.trim()
                ? 'No notes match your search'
                : `No notes in ${activeFolderLabel} yet`}
            </div>
            <p className="text-xs opacity-70 max-w-md mx-auto">
              Solve textbook problems on a clean canvas or switch on Circuits, Code Trace, or Math
              Graph toolkits whenever you need them.
            </p>
            <button
              type="button"
              onClick={() => onNewNote(newNoteCourseTarget)}
              className="inline-flex items-center gap-1.5 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Note</span>
            </button>
          </div>
        ) : activeFolder === 'all' && allViewMode === 'grouped' ? (
          <div className="space-y-6">
            {pinnedInAll.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 px-1">
                  <Pin className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                  <h3 className="font-display-ghibli font-bold text-sm uppercase tracking-wide">
                    Pinned ({pinnedInAll.length})
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {pinnedInAll.map((pad) => renderNoteCard(pad))}
                </div>
              </div>
            )}

            {courseFolders.map((cf) => {
              const items = folderNotes.filter((p) => p.courseId === cf.id);
              if (items.length === 0) return null;
              return (
                <div key={cf.id} className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: cf.accentHex }}
                      />
                      <h3 className="font-display-ghibli font-bold text-sm">
                        <span className="font-mono-eng">{cf.code}</span> · {cf.title}
                      </h3>
                      <span className="text-xs font-mono-eng opacity-65">({items.length})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNewNote(cf.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
                    >
                      <Plus className="w-3 h-3" style={{ color: cf.accentHex }} />
                      <span>New Note</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {items.map((pad) => renderNoteCard(pad))}
                  </div>
                </div>
              );
            })}

            {generalInAll.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2">
                    <FileText className="w-4 h-4" style={{ color: '#059669' }} />
                    <h3 className="font-display-ghibli font-bold text-sm">
                      General &amp; Textbook Problems
                    </h3>
                    <span className="text-xs font-mono-eng opacity-65">({generalInAll.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNewNote(null)}
                    className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
                  >
                    <Plus className="w-3 h-3" style={{ color: '#059669' }} />
                    <span>New Note</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {generalInAll.map((pad) => renderNoteCard(pad))}
                </div>
              </div>
            )}

            {emptyCourses.length > 0 && !searchQuery.trim() && (
              <div className="skewl-card p-3.5 space-y-2">
                <div className="text-[11px] font-mono-eng uppercase font-bold opacity-70">
                  Start a Course Notebook
                </div>
                <div className="flex flex-wrap gap-2">
                  {emptyCourses.map((cf) => (
                    <button
                      key={cf.id}
                      type="button"
                      onClick={() => onNewNote(cf.id)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: cf.accentHex }}
                      />
                      <span>{cf.code}</span>
                      <Plus className="w-3 h-3 opacity-70" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {folderNotes.map((pad) => renderNoteCard(pad))}
          </div>
        )}
      </section>
    </div>
  );
};
