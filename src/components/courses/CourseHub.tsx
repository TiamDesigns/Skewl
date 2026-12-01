import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Cpu,
  Download,
  Notebook,
  NotebookPen,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type {
  CourseCatalog,
  CoursePackManifest,
  CoursePackPlugin,
} from '../../courses/coursePackTypes';
import { COURSE_TEMPLATES, type CourseDefinition } from '../../courses/registry';
import { getModuleSubjectCompletion } from '../../engine/progression';
import {
  diffDaysIso,
  getLocalDateIso,
  type StudyPlannerState,
} from '../../engine/studyPlanner';
import type { SavedScratchpad } from '../../engine/scratchpadStore';
import type { ModuleProgress } from '../../engine/types';
import { SkewlLogo } from '../common/SkewlLogo';
import { StudyPlannerHub } from './StudyPlannerHub';

interface CourseHubProps {
  courses: CourseDefinition[];
  installedPacks: Record<string, CoursePackPlugin>;
  courseProgressMap: Record<string, Record<string, ModuleProgress>>;
  plannerState: StudyPlannerState;
  onChangePlannerState: (next: StudyPlannerState) => void;
  scratchpadLibrary?: SavedScratchpad[];
  onOpenNotebook?: (courseId?: string) => void;
  onOpenStandaloneScratchpad?: () => void;
  onOpenCourse: (courseId: string) => void;
  onOpenModule?: (courseId: string, moduleId?: string, subjectId?: string) => void;
  onAddCourse: (course: Omit<CourseDefinition, 'id' | 'engine'>) => void;
  onDeleteCustomCourse: (courseId: string) => void;
  catalog: CourseCatalog | null;
  catalogLoading: boolean;
  catalogFromCache: boolean;
  catalogError: string | null;
  installingIds: Record<string, boolean>;
  installErrors: Record<string, string>;
  savedProgressCourseIds: Set<string>;
  autoRestoreBanner: {
    restoring: string[];
    restored: string[];
    failed: string[];
  } | null;
  onRefreshCatalog: () => void;
  onInstallCourse: (manifest: CoursePackManifest) => void;
  onUninstallCourse: (courseId: string) => void;
  onRetryAutoRestore: () => void;
}

const ACCENT_PALETTE = ['#C85A48', '#5C8D62', '#D4A359', '#4E7B8C', '#8B6248', '#9D5263'];

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const CourseHub: React.FC<CourseHubProps> = ({
  courses,
  installedPacks,
  courseProgressMap,
  plannerState,
  onChangePlannerState,
  scratchpadLibrary = [],
  onOpenNotebook,
  onOpenStandaloneScratchpad,
  onOpenCourse,
  onOpenModule,
  onAddCourse,
  onDeleteCustomCourse,
  catalog,
  catalogLoading,
  catalogFromCache,
  catalogError,
  installingIds,
  installErrors,
  savedProgressCourseIds,
  autoRestoreBanner,
  onRefreshCatalog,
  onInstallCourse,
  onUninstallCourse,
  onRetryAutoRestore,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [plannerQuickTab, setPlannerQuickTab] = useState<'calendar' | 'goals' | 'exams' | 'plan' | undefined>(undefined);
  const [confirmUninstallId, setConfirmUninstallId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('ALL');

  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [topicsRaw, setTopicsRaw] = useState('');
  const [accentHex, setAccentHex] = useState(ACCENT_PALETTE[1]);

  const allCatalogTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const c of catalog?.courses ?? []) {
      for (const t of c.tags ?? []) tagSet.add(t);
    }
    return Array.from(tagSet);
  }, [catalog]);

  const filteredCatalogCourses = useMemo(() => {
    const list = catalog?.courses ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((c) => {
      if (selectedTag !== 'ALL' && !(c.tags ?? []).includes(selectedTag)) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [catalog, searchQuery, selectedTag]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !title.trim()) return;
    const topics = topicsRaw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((t, idx) => ({ id: `t-${Date.now()}-${idx}`, title: t, completed: false }));

    onAddCourse({
      code: code.trim().toUpperCase(),
      title: title.trim(),
      subtitle: subtitle.trim() || 'Interactive Study Workspace',
      description:
        description.trim() ||
        'Custom course hub inside Skewl ready for syllabus tracking, formula notes, and interactive trainers.',
      accentHex,
      topics: topics.length > 0 ? topics : [{ id: 't1', title: 'Unit 1 · Foundations', completed: false }],
      notes: '',
    });

    setCode('');
    setTitle('');
    setSubtitle('');
    setDescription('');
    setTopicsRaw('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Skewl Workshop Hero */}
      <div className="skewl-card p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <SkewlLogo size={64} className="shrink-0" />
          <div>
            <div
              className="inline-flex items-center gap-1.5 text-[11px] font-mono-eng font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-gold)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>On-Demand Course Studio</span>
            </div>
            <h2 className="text-2xl font-display-ghibli font-bold mt-0.5">
              Welcome to Skewl
            </h2>
            <p className="text-xs opacity-80 mt-1 max-w-2xl leading-relaxed">
              Install only the courses you want directly from GitHub. Any courses where you already have saved study progress are recognized and restored automatically.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenNotebook && (
            <button
              type="button"
              onClick={() => onOpenNotebook()}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
            >
              <Notebook className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
              <span>
                Master Notebook{scratchpadLibrary.length > 0 ? ` (${scratchpadLibrary.length})` : ''}
              </span>
            </button>
          )}
          {onOpenStandaloneScratchpad && (
            <button
              type="button"
              onClick={onOpenStandaloneScratchpad}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
            >
              <NotebookPen className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>Open Scratchpad</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              document.getElementById('course-hub-catalog')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
          >
            <Download className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>Browse GitHub Catalog</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPlannerQuickTab('plan');
              document.getElementById('course-hub-planner')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
          >
            <Calendar className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <span>Goals &amp; Study Plan</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{showAddForm ? 'Close Form' : 'Custom Course'}</span>
          </button>
        </div>
      </div>

      {/* Saved Progress Auto-Restore Banner */}
      {autoRestoreBanner &&
        (autoRestoreBanner.restoring.length > 0 ||
          autoRestoreBanner.restored.length > 0 ||
          autoRestoreBanner.failed.length > 0) && (
          <div className="space-y-2">
            {autoRestoreBanner.restoring.length > 0 && (
              <div
                className="skewl-plaque p-3.5 flex items-center gap-3 text-xs"
                style={{ borderColor: 'var(--accent-gold)' }}
              >
                <RefreshCw className="w-4 h-4 animate-spin shrink-0" style={{ color: 'var(--accent-gold)' }} />
                <span>
                  Found existing study progress — installing{' '}
                  <strong>{autoRestoreBanner.restoring.join(', ')}</strong> from GitHub...
                </span>
              </div>
            )}

            {autoRestoreBanner.restored.length > 0 && (
              <div
                className="skewl-plaque p-3.5 flex items-center gap-3 text-xs"
                style={{ borderColor: 'var(--accent)' }}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <span>
                  Recognized existing local progress and automatically installed:{' '}
                  <strong>{autoRestoreBanner.restored.join(', ')}</strong>.
                </span>
              </div>
            )}

            {autoRestoreBanner.failed.length > 0 && (
              <div
                className="skewl-plaque p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                style={{ borderColor: 'var(--accent-terracotta)' }}
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--accent-terracotta)' }}
                  />
                  <span>
                    Saved progress detected for <strong>{autoRestoreBanner.failed.join(', ')}</strong>,
                    but the course pack could not be downloaded from GitHub right now.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onRetryAutoRestore}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface font-bold"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Restore</span>
                </button>
              </div>
            )}
          </div>
        )}

      {/* Add Custom Course Form + Quick Templates */}
      {showAddForm && (
        <div className="skewl-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-display-ghibli font-bold">Add a Custom Syllabus Course</h3>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="opacity-70 font-mono-eng">Quick Templates:</span>
              {COURSE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.code}
                  type="button"
                  onClick={() => {
                    onAddCourse(tpl);
                    setShowAddForm(false);
                  }}
                  className="px-2.5 py-1 skewl-tactile-btn skewl-surface-soft font-mono-eng font-semibold"
                >
                  + {tpl.code}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Course Code *</label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. PHY 1122 or MAT 2384"
                className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft focus:outline-none focus:border-[var(--accent)] font-mono-eng"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Course Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Signals & Systems"
                className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Textbook / Subtitle</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. Oppenheim · Prof. Smith"
                className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft focus:outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Accent Wax Stamp Colour</label>
              <div className="flex items-center gap-2 pt-1">
                {ACCENT_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setAccentHex(hex)}
                    style={{
                      backgroundColor: hex,
                      borderColor: accentHex === hex ? 'var(--accent-gold)' : 'var(--border-color)',
                      boxShadow: '0 2px 0 var(--tactile-shadow)',
                    }}
                    className={`w-7 h-7 rounded-[6px] border-[1.5px] transition-transform ${
                      accentHex === hex ? 'scale-105' : 'opacity-75 hover:opacity-100'
                    }`}
                    aria-label={`Select color ${hex}`}
                  />
                ))}
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Syllabus Topics (one per line)</label>
              <textarea
                rows={3}
                value={topicsRaw}
                onChange={(e) => setTopicsRaw(e.target.value)}
                placeholder={'Module 1: Fundamentals\nModule 2: System Analysis\nModule 3: Transforms'}
                className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft focus:outline-none focus:border-[var(--accent)] font-mono-eng"
              />
            </div>
            <div className="md:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 skewl-tactile-btn skewl-surface-soft font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
              >
                Create Course
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Installed Courses Grid */}
      <div>
        <h3 className="text-xs font-mono-eng font-bold uppercase tracking-wider opacity-70 mb-3 tabular-nums">
          Your Installed Courses ({courses.length})
        </h3>

        {courses.length === 0 ? (
          <div className="skewl-card p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-base font-display-ghibli font-bold">
                No courses installed yet
              </div>
              <p className="text-xs opacity-80 max-w-xl leading-relaxed">
                Pick any course from the GitHub Course Catalog below to install its interactive lessons, drills, and exam simulator on demand.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                document.getElementById('course-hub-catalog')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Choose Courses Below</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {courses.map((course) => {
              const pack = installedPacks[course.id];
              const isCustom = course.engine === 'custom-syllabus';
              const packProg = courseProgressMap[course.id] ?? {};
              const packModules = pack?.modules ?? [];
              const solvedModules = pack
                ? packModules.filter(
                    (m) =>
                      getModuleSubjectCompletion(m, packProg[m.id]).allCompleted ||
                      packProg[m.id]?.badgeEarned,
                  ).length
                : 0;
              const goalModules = packModules.length;
              const totalTopics = course.topics?.length ?? 0;
              const doneTopics = course.topics?.filter((t) => t.completed).length ?? 0;
              const pct = pack
                ? goalModules > 0
                  ? Math.min(100, Math.round((solvedModules / goalModules) * 100))
                  : 0
                : totalTopics > 0
                  ? Math.round((doneTopics / totalTopics) * 100)
                  : 0;

              const catalogMatch = catalog?.courses.find((c) => c.id === course.id);
              const hasPackUpdate = Boolean(
                pack &&
                  catalogMatch &&
                  (catalogMatch.version !== pack.manifest.version ||
                    (catalogMatch.sha256 &&
                      pack.manifest.sha256 &&
                      catalogMatch.sha256 !== pack.manifest.sha256)),
              );
              const isUpdating = Boolean(installingIds[course.id]);
              const courseNoteCount = scratchpadLibrary.filter((p) => p.courseId === course.id).length;

              return (
                <div
                  key={course.id}
                  className="skewl-card p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent)] transition-colors"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          style={{
                            backgroundColor: 'var(--bg-surface-soft)',
                            borderColor: course.accentHex,
                            color: course.accentHex,
                            boxShadow: '0 2px 0 var(--tactile-shadow)',
                          }}
                          className="w-10 h-10 rounded-[9px] border-[1.5px] flex items-center justify-center shrink-0"
                        >
                          {pack ? <Cpu className="w-5 h-5" /> : <BookOpen className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              style={{ color: course.accentHex }}
                              className="text-[11px] font-bold font-mono-eng uppercase tracking-wider"
                            >
                              {course.code}
                            </span>
                            {pack && (
                              <span className="text-[10px] font-mono-eng opacity-65">
                                v{pack.manifest.version}
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-display-ghibli font-bold leading-snug truncate">
                            {course.title}
                          </h4>
                        </div>
                      </div>

                      {isCustom ? (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomCourse(course.id)}
                          className="p-1.5 rounded-lg opacity-50 hover:opacity-100 hover:text-[#D97261] transition-opacity shrink-0"
                          title="Remove course"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        confirmUninstallId === course.id ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmUninstallId(null);
                                onUninstallCourse(course.id);
                              }}
                              className="px-2 py-1 rounded text-[10px] font-bold text-white"
                              style={{ backgroundColor: 'var(--accent-terracotta)' }}
                              title="Uninstall course pack (progress stays saved)"
                            >
                              Uninstall
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmUninstallId(null)}
                              className="px-1.5 py-1 rounded text-[10px] font-bold skewl-surface-soft border"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmUninstallId(course.id)}
                            className="p-1.5 rounded-lg opacity-50 hover:opacity-100 hover:text-[#D97261] transition-opacity shrink-0"
                            title="Uninstall course pack (keeps your progress)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </div>

                    <p className="text-xs opacity-80 leading-relaxed">{course.description}</p>
                  </div>

                  <div className="space-y-3 pt-2.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    {(() => {
                      const todayIso = getLocalDateIso();
                      const nextExam = plannerState.exams
                        .filter((ex) => ex.courseId === course.id && diffDaysIso(todayIso, ex.examDate) >= 0)
                        .sort((a, b) => a.examDate.localeCompare(b.examDate))[0];
                      const activeGoals = plannerState.goals.filter(
                        (g) => g.courseId === course.id && !g.completed,
                      ).length;
                      if (!nextExam && activeGoals === 0) return null;
                      return (
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-eng">
                          {nextExam && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border skewl-surface-soft font-bold"
                              style={{ borderColor: course.accentHex, color: course.accentHex }}
                            >
                              <Calendar className="w-3 h-3" />
                              <span>
                                {nextExam.title}: {nextExam.examDate} ({diffDaysIso(todayIso, nextExam.examDate)}d)
                              </span>
                            </span>
                          )}
                          {activeGoals > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border skewl-surface-soft opacity-85">
                              <Target className="w-3 h-3" style={{ color: 'var(--accent-gold)' }} />
                              <span>{activeGoals} goal{activeGoals > 1 ? 's' : ''}</span>
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    <div>
                      <div className="flex justify-between text-[11px] font-mono-eng tabular-nums mb-1">
                        <span className="opacity-75">
                          {pack
                            ? `${solvedModules}/${goalModules} modules mastered`
                            : `${doneTopics}/${totalTopics} topics checked`}
                        </span>
                        <span className="font-bold">{pct}%</span>
                      </div>
                      <div
                        className="h-2 rounded-[4px] border overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-color)' }}
                      >
                        <div
                          className="h-full transition-all duration-200"
                          style={{ width: `${pct}%`, backgroundColor: course.accentHex }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {onOpenNotebook && courseNoteCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenNotebook(course.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-2 skewl-tactile-btn skewl-surface-soft text-xs font-bold shrink-0"
                          title={`Open ${course.code} notes in Master Notebook`}
                        >
                          <Notebook className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                          <span className="font-mono-eng">{courseNoteCount}</span>
                        </button>
                      )}
                      {hasPackUpdate && catalogMatch && (
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => onInstallCourse(catalogMatch)}
                          style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 skewl-tactile-btn skewl-surface-soft text-xs font-bold shrink-0"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                          <span>{isUpdating ? 'Updating...' : `Update v${catalogMatch.version}`}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenCourse(course.id)}
                        className="flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                      >
                        <span>
                          {pack
                            ? pack.manifest.openButtonLabel || 'Open Course'
                            : 'Open Course Workspace'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* GitHub Course Pack Catalog */}
      <div id="course-hub-catalog" className="skewl-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono-eng font-bold uppercase tracking-wider opacity-70">
              GitHub Course Catalog · TiamDesigns/Skewl
            </div>
            <h3 className="text-lg font-display-ghibli font-bold">
              Available Courses to Install
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {catalogFromCache && (
              <span className="text-[10px] font-mono-eng px-2 py-1 rounded border skewl-surface-soft opacity-80">
                Offline Cache
              </span>
            )}
            <button
              type="button"
              onClick={onRefreshCatalog}
              disabled={catalogLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${catalogLoading ? 'animate-spin' : ''}`} />
              <span>{catalogLoading ? 'Refreshing...' : 'Refresh Catalog'}</span>
            </button>
          </div>
        </div>

        {/* Search & Tag Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-55" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search course code, title, topic, or tag..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-xs focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {allCatalogTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedTag('ALL')}
                className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                  selectedTag === 'ALL' ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80'
                }`}
              >
                All ({catalog?.courses.length ?? 0})
              </button>
              {allCatalogTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSelectedTag(tag)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                    selectedTag === tag ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {catalogError && !catalog && (
          <div
            className="skewl-plaque p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{ borderColor: 'var(--accent-terracotta)' }}
          >
            <div>
              <div className="font-bold">Could not load GitHub Course Catalog</div>
              <div className="opacity-80 mt-0.5">{catalogError}</div>
            </div>
            <button
              type="button"
              onClick={onRefreshCatalog}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try Again</span>
            </button>
          </div>
        )}

        {catalogLoading && !catalog ? (
          <div className="skewl-plaque p-4 flex items-center gap-3 text-xs">
            <RefreshCw className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
            <span>Loading available courses from GitHub...</span>
          </div>
        ) : filteredCatalogCourses.length === 0 ? (
          <div className="skewl-plaque p-4 text-xs opacity-80">
            {catalog?.courses.length
              ? 'No catalog courses match your search or tag filter.'
              : 'No courses listed in the catalog yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredCatalogCourses.map((item) => {
              const installed = installedPacks[item.id];
              const isInstalling = Boolean(installingIds[item.id]);
              const installErr = installErrors[item.id];
              const hasSavedProgress = !installed && savedProgressCourseIds.has(item.id);
              const hasUpdate = Boolean(
                installed &&
                  (installed.manifest.version !== item.version ||
                    (item.sha256 &&
                      installed.manifest.sha256 &&
                      item.sha256 !== installed.manifest.sha256)),
              );

              return (
                <div
                  key={item.id}
                  className="skewl-plaque p-4 flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            style={{ color: item.accentHex }}
                            className="font-mono-eng font-bold uppercase tracking-wider text-[11px]"
                          >
                            {item.code}
                          </span>
                          <span className="font-mono-eng text-[10px] opacity-65">
                            v{item.version} · {item.moduleCount} mods · {formatSize(item.sizeBytes)}
                          </span>
                        </div>
                        <h4 className="text-sm font-display-ghibli font-bold mt-0.5">
                          {item.title}
                        </h4>
                        <div className="text-[11px] opacity-70">{item.subtitle}</div>
                      </div>

                      {hasSavedProgress && (
                        <span
                          className="px-2 py-0.5 rounded border text-[10px] font-mono-eng font-bold shrink-0"
                          style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                        >
                          Saved Progress Found
                        </span>
                      )}
                      {installed && !hasUpdate && (
                        <span
                          className="px-2 py-0.5 rounded border text-[10px] font-mono-eng font-bold shrink-0"
                          style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                        >
                          Installed
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] opacity-80 leading-relaxed">{item.description}</p>

                    {item.tags && item.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {item.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 rounded border skewl-surface text-[10px] font-mono-eng opacity-75"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    {installErr && (
                      <div
                        className="text-[11px] font-semibold"
                        style={{ color: 'var(--accent-terracotta)' }}
                      >
                        {installErr}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      {installed && !hasUpdate ? (
                        <button
                          type="button"
                          onClick={() => onOpenCourse(item.id)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 skewl-tactile-btn skewl-surface font-bold"
                        >
                          <span>Open Course</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : installed && hasUpdate ? (
                        <>
                          <button
                            type="button"
                            disabled={isInstalling}
                            onClick={() => onInstallCourse(item)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${isInstalling ? 'animate-spin' : ''}`} />
                            <span>{isInstalling ? 'Updating...' : `Update to v${item.version}`}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenCourse(item.id)}
                            className="px-3 py-2 skewl-tactile-btn skewl-surface font-bold"
                          >
                            Open
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isInstalling}
                          onClick={() => onInstallCourse(item)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                        >
                          {isInstalling ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Installing...</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {hasSavedProgress ? 'Install & Restore Progress' : 'Install from GitHub'}
                              </span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div id="course-hub-planner">
        <StudyPlannerHub
          courses={courses}
          courseProgressMap={courseProgressMap}
          plannerState={plannerState}
          onChangePlannerState={onChangePlannerState}
          onOpenModule={onOpenModule}
          activeTabExternal={plannerQuickTab}
        />
      </div>
    </div>
  );
};
