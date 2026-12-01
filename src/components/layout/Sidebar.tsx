import React from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Download,
  Flame,
  Home,
  Notebook,
  NotebookPen,
  PanelLeftClose,
  RefreshCw,
  RotateCw,
  ScrollText,
  Settings,
  Stamp,
  X,
} from 'lucide-react';
import type { CourseModuleMeta, CoursePackPlugin } from '../../courses/coursePackTypes';
import type { CourseDefinition } from '../../courses/registry';
import {
  getDifficultyTier,
  getModuleSubjectCompletion,
  TIER_RARITY_COLORS,
} from '../../engine/progression';
import type { ModuleProgress } from '../../engine/types';
import { SkewlLogo } from '../common/SkewlLogo';

interface SidebarProps {
  courses: CourseDefinition[];
  installedPacks: Record<string, CoursePackPlugin>;
  activeCourseId: string | 'hub';
  activeView?: 'hub' | 'course' | 'notebook' | 'scratchpad';
  noteCount?: number;
  onOpenNotebook?: () => void;
  onOpenStandaloneScratchpad?: () => void;
  onSelectCourse: (courseId: string | 'hub') => void;
  activeModuleId: string;
  onSelectModule: (courseId: string, moduleId: string) => void;
  courseProgressMap: Record<string, Record<string, ModuleProgress>>;
  desktopOpen: boolean;
  onToggleDesktop: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  formulasOpen: boolean;
  onOpenFormulas: () => void;
  examZoneOpen: boolean;
  onOpenExamZone: () => void;
  onOpenSettings: () => void;
  updateState?: DesktopUpdateState | null;
  onOpenUpdateModal?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  courses,
  installedPacks,
  activeCourseId,
  activeView,
  noteCount = 0,
  onOpenNotebook,
  onOpenStandaloneScratchpad,
  onSelectCourse,
  activeModuleId,
  onSelectModule,
  courseProgressMap,
  desktopOpen,
  onToggleDesktop,
  mobileOpen,
  onCloseMobile,
  formulasOpen,
  onOpenFormulas,
  examZoneOpen,
  onOpenExamZone,
  onOpenSettings,
  updateState,
  onOpenUpdateModal,
}) => {
  const isHomeActive = activeView ? activeView === 'hub' : activeCourseId === 'hub';
  const activeCourse = courses.find((c) => c.id === activeCourseId) ?? null;
  const activePack = activeCourseId !== 'hub' ? installedPacks[activeCourseId] ?? null : null;
  const activeProgress = activePack ? courseProgressMap[activePack.id] ?? {} : {};

  const packModules = activePack?.modules ?? [];
  const completedModules = packModules.filter((m) =>
    getModuleSubjectCompletion(m, activeProgress[m.id]).allCompleted,
  ).length;
  const totalBadges = packModules.filter((m) => activeProgress[m.id]?.badgeEarned).length;
  const overallPct =
    packModules.length > 0 ? Math.round((completedModules / packModules.length) * 100) : 0;

  const renderQuestButton = (
    m: CourseModuleMeta,
    p: ModuleProgress | undefined,
    isActive: boolean,
    comp: { allCompleted: boolean; completedSubjects: number; totalSubjects: number },
    onClick: () => void,
  ) => {
    const mastered = comp.allCompleted;
    const badge = Boolean(p?.badgeEarned);
    const maxStreak = Math.max(0, ...m.subjects.map((s) => p?.subStreaks?.[s.id] ?? 0));
    const maxTier = getDifficultyTier(maxStreak);
    const rarity = TIER_RARITY_COLORS[mastered ? (badge ? 6 : 5) : maxTier];

    return (
      <button
        key={m.id}
        type="button"
        onClick={() => {
          onClick();
          onCloseMobile();
        }}
        style={
          isActive
            ? {
                backgroundColor: 'var(--bg-surface-soft)',
                borderColor: rarity.borderColor,
                boxShadow: '0 2px 0 var(--tactile-shadow)',
              }
            : { borderColor: 'transparent' }
        }
        className={`w-full text-left rounded-[10px] p-2.5 border-[1.5px] transition-colors ${
          isActive ? '' : 'hover:bg-black/15'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              style={
                isActive || mastered
                  ? {
                      backgroundColor: rarity.bgHex,
                      borderColor: rarity.borderColor,
                      color: rarity.color,
                      boxShadow: '0 1px 0 var(--tactile-shadow)',
                    }
                  : {
                      backgroundColor: 'var(--bg-surface-soft)',
                      borderColor: 'var(--border-color)',
                    }
              }
              className="w-6 h-6 rounded-[7px] border-[1.5px] flex items-center justify-center text-xs font-bold font-mono-eng tabular-nums shrink-0"
            >
              {m.number}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate">{m.shortTitle}</div>
              <div className="text-[10px] opacity-65 truncate font-mono-eng">{m.subtitleRef}</div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 mt-0.5">
            {badge && (
              <span
                className="skewl-stamp-seal text-[9px] font-bold"
                style={{ borderColor: TIER_RARITY_COLORS[6].color, color: TIER_RARITY_COLORS[6].color }}
                title={`Mastery Seal: ${m.badgeName}`}
              >
                <Stamp className="w-2.5 h-2.5" />
                <span>SEAL</span>
              </span>
            )}
            {!badge && mastered && (
              <CheckCircle2 className="w-3.5 h-3.5" style={{ color: TIER_RARITY_COLORS[5].color }} />
            )}
          </div>
        </div>

        {/* Multi-Subject MMO Rarity Progress Strip */}
        <div className="mt-2 flex items-center gap-2">
          <div className="flex-1 flex gap-1">
            {m.subjects.map((subj) => {
              const sStreak = p?.subStreaks?.[subj.id] ?? 0;
              const sTier = getDifficultyTier(sStreak);
              const sRarity = TIER_RARITY_COLORS[sStreak >= m.targetDrills ? (sStreak >= 6 ? 6 : 5) : sTier];
              const pct = Math.min(100, Math.round((sStreak / m.targetDrills) * 100));
              return (
                <div
                  key={subj.id}
                  title={`${subj.label}: ${sStreak}/${m.targetDrills} (${sRarity.quality})`}
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: sStreak > 0 ? sRarity.borderColor : 'var(--border-color)',
                  }}
                  className="flex-1 h-2 rounded-[3px] border overflow-hidden"
                >
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: sRarity.color,
                    }}
                  />
                </div>
              );
            })}
          </div>
          <span
            className="text-[10px] font-mono-eng tabular-nums font-bold"
            style={{ color: comp.completedSubjects > 0 || maxStreak > 0 ? rarity.color : 'var(--text-muted)' }}
          >
            {comp.completedSubjects}/{comp.totalSubjects} subj
          </span>
          {maxStreak >= 2 && (
            <span
              className="inline-flex items-center gap-0.5 text-[10px] font-mono-eng tabular-nums font-bold"
              style={{ color: rarity.color }}
            >
              <Flame className="w-3 h-3" />
              {maxStreak}
            </span>
          )}
        </div>
      </button>
    );
  };

  return (
    <>
      {mobileOpen && (
        <div onClick={onCloseMobile} className="fixed inset-0 bg-black/60 z-30 lg:hidden" />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 h-full shrink-0 flex flex-col border-r-[1.5px] skewl-wood-sidebar transition-transform duration-150 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        } ${desktopOpen ? 'lg:static lg:translate-x-0' : 'lg:hidden'}`}
      >
        <div
          className="h-[56px] sm:h-[64px] min-h-[56px] sm:min-h-[64px] px-4 border-b-[1.5px] flex items-center justify-between box-border"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <button
            type="button"
            onClick={() => {
              onSelectCourse('hub');
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left group"
          >
            <SkewlLogo size={36} className="shrink-0" />
            <div>
              <div className="text-base font-display-ghibli font-bold leading-none">Skewl</div>
            </div>
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleDesktop}
              className="hidden lg:inline-flex p-1.5 skewl-tactile-btn skewl-surface-soft"
              title="Hide sidebar"
              aria-label="Hide sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 skewl-tactile-btn skewl-surface-soft"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 border-b-[1.5px] space-y-2" style={{ borderColor: 'var(--border-color)' }}>
          <button
            type="button"
            onClick={() => {
              onSelectCourse('hub');
              onCloseMobile();
            }}
            style={
              isHomeActive
                ? {
                    backgroundColor: 'var(--bg-surface-soft)',
                    borderColor: 'var(--accent-gold)',
                    color: 'var(--accent-gold)',
                    boxShadow: '0 2px 0 var(--tactile-shadow)',
                  }
                : { borderColor: 'var(--border-color)' }
            }
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border-[1.5px] text-xs font-bold transition-colors ${
              isHomeActive ? '' : 'skewl-surface-soft opacity-85 hover:opacity-100'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Home className="w-3.5 h-3.5" />
              <span>Home · All Courses</span>
            </span>
            <span className="font-mono-eng tabular-nums text-[10px] px-1.5 py-0.5 rounded-[5px] border skewl-surface">
              {courses.length}
            </span>
          </button>

          {onOpenNotebook && (
            <button
              type="button"
              onClick={() => {
                onOpenNotebook();
                onCloseMobile();
              }}
              style={
                activeView === 'notebook'
                  ? {
                      backgroundColor: 'var(--bg-surface-soft)',
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)',
                      boxShadow: '0 2px 0 var(--tactile-shadow)',
                    }
                  : { borderColor: 'var(--border-color)' }
              }
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border-[1.5px] text-xs font-bold transition-colors ${
                activeView === 'notebook' ? '' : 'skewl-surface-soft opacity-85 hover:opacity-100'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Notebook className="w-3.5 h-3.5" />
                <span>Master Notebook</span>
              </span>
              <span className="font-mono-eng tabular-nums text-[10px] px-1.5 py-0.5 rounded-[5px] border skewl-surface">
                {noteCount}
              </span>
            </button>
          )}

          {onOpenStandaloneScratchpad && (
            <button
              type="button"
              onClick={() => {
                onOpenStandaloneScratchpad();
                onCloseMobile();
              }}
              style={
                activeView === 'scratchpad'
                  ? {
                      backgroundColor: 'var(--bg-surface-soft)',
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)',
                      boxShadow: '0 2px 0 var(--tactile-shadow)',
                    }
                  : { borderColor: 'var(--border-color)' }
              }
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border-[1.5px] text-xs font-bold transition-colors ${
                activeView === 'scratchpad' ? '' : 'skewl-surface-soft opacity-85 hover:opacity-100'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <NotebookPen className="w-3.5 h-3.5" />
                <span>Scratchpad</span>
              </span>
              <span className="font-mono-eng text-[10px] px-1.5 py-0.5 rounded-[5px] border skewl-surface opacity-80">
                Notes
              </span>
            </button>
          )}

          {courses.length > 0 && (
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {courses.map((c) => {
                const selected = (activeView ? activeView === 'course' : true) && activeCourseId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onSelectCourse(c.id);
                      onCloseMobile();
                    }}
                    style={
                      selected
                        ? { backgroundColor: 'var(--bg-surface-soft)', borderColor: 'var(--border-color)' }
                        : { borderColor: 'transparent' }
                    }
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      selected ? 'opacity-100' : 'opacity-70 hover:opacity-100 hover:bg-black/15'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-[3px] border shrink-0"
                      style={{ backgroundColor: c.accentHex, borderColor: 'var(--border-color)' }}
                    />
                    <span className="font-mono-eng tabular-nums text-[11px] shrink-0">{c.code}</span>
                    <span className="truncate opacity-85">{c.title}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {activePack ? (
          <>
            {/* Campaign Ledger Mastery Box */}
            <div className="p-3 mx-3 mt-3 skewl-plaque space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                  <span className="font-display-ghibli">Campaign Ledger</span>
                </span>
                <span
                  className="font-mono-eng tabular-nums font-bold"
                  style={{ color: 'var(--accent-gold)' }}
                >
                  {overallPct}%
                </span>
              </div>
              <div
                className="grid gap-1"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, Math.min(packModules.length, 8))}, minmax(0, 1fr))`,
                }}
              >
                {packModules.map((mod) => {
                  const comp = getModuleSubjectCompletion(mod, activeProgress[mod.id]);
                  const sealed = Boolean(activeProgress[mod.id]?.badgeEarned);
                  return (
                    <div
                      key={mod.id}
                      style={{
                        backgroundColor: sealed
                          ? TIER_RARITY_COLORS[6].color
                          : comp.allCompleted
                            ? TIER_RARITY_COLORS[5].color
                            : comp.completedSubjects > 0
                              ? TIER_RARITY_COLORS[3].color
                              : 'var(--bg-app)',
                        borderColor: 'var(--border-color)',
                      }}
                      className="h-2 rounded-[2px] border"
                      title={`Quest ${mod.number}: ${comp.completedSubjects}/${comp.totalSubjects} subjects mastered`}
                    />
                  );
                })}
              </div>
              <div className="text-[10px] opacity-85 flex justify-between font-mono-eng tabular-nums">
                <span>
                  {completedModules}/{packModules.length} quests clear
                </span>
                <span style={{ color: 'var(--accent-gold)' }}>
                  {totalBadges}/{packModules.length} seals
                </span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {activePack.phases.map((phase) => {
                const phaseModules = packModules.filter((m) => m.phase === phase.phase);
                if (phaseModules.length === 0) return null;
                return (
                  <div key={phase.phase}>
                    <div
                      className="px-2 mb-1.5 pb-1 border-b flex items-center gap-1.5 text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
                    >
                      {phase.phase === 1 ? (
                        <Compass className="w-3 h-3 shrink-0" />
                      ) : (
                        <ScrollText className="w-3 h-3 shrink-0" />
                      )}
                      <span>{phase.label}</span>
                    </div>
                    <div className="space-y-1">
                      {phaseModules.map((m) =>
                        renderQuestButton(
                          m,
                          activeProgress[m.id],
                          activeModuleId === m.id,
                          getModuleSubjectCompletion(m, activeProgress[m.id]),
                          () => onSelectModule(activePack.id, m.id),
                        ),
                      )}
                    </div>
                  </div>
                );
              })}

              <div>
                <div
                  className="px-2 mb-1.5 pb-1 border-b flex items-center gap-1.5 text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
                >
                  <ClipboardCheck className="w-3 h-3 shrink-0" />
                  <span>Assessments · Exam Zone</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenExamZone();
                    onCloseMobile();
                  }}
                  style={
                    examZoneOpen
                      ? { backgroundColor: 'var(--bg-surface-soft)', borderColor: 'var(--accent-gold)' }
                      : { borderColor: 'transparent' }
                  }
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                    examZoneOpen ? 'opacity-100 font-bold' : 'opacity-85 hover:opacity-100 hover:bg-black/15'
                  }`}
                >
                  <ClipboardCheck
                    className="w-4 h-4 shrink-0"
                    style={{ color: examZoneOpen ? 'var(--accent-gold)' : 'var(--accent)' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">Exam Zone Simulator</div>
                    <div className="text-[10px] opacity-65 truncate">
                      {activePack.manifest.examSubtitle}
                    </div>
                  </div>
                </button>
              </div>

              <div>
                <div
                  className="px-2 mb-1.5 pb-1 border-b flex items-center gap-1.5 text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
                >
                  <BookOpen className="w-3 h-3 shrink-0" />
                  <span>Reference · Compendium</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onOpenFormulas();
                    onCloseMobile();
                  }}
                  style={
                    formulasOpen
                      ? {
                          backgroundColor: 'var(--bg-surface-soft)',
                          borderColor: 'var(--accent-gold)',
                          color: 'var(--accent-gold)',
                        }
                      : undefined
                  }
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 skewl-tactile-btn skewl-surface-soft text-left"
                  title={`Open ${activePack.manifest.code} ${activePack.manifest.compendiumTitle}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {activePack.manifest.compendiumTitle}
                      </div>
                      <div className="text-[10px] font-mono-eng opacity-70 truncate">
                        {activePack.manifest.compendiumSubtitle}
                      </div>
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs opacity-80">
            <div className="flex items-center gap-2 font-bold opacity-100">
              <BookOpen className="w-4 h-4 skewl-accent-text" />
              <span className="font-mono-eng">{activeCourse ? activeCourse.code : 'Skewl Hub'}</span>
            </div>
            <p className="leading-relaxed">
              {activeCourse
                ? activeCourse.description
                : courses.length === 0
                  ? 'No courses installed yet. Choose courses from the GitHub Course Catalog on Home to install them on demand.'
                  : 'Select an installed course above to open its interactive quest log, or install more courses from the GitHub Catalog.'}
            </p>
          </div>
        )}

        <div
          className="shrink-0 p-3 border-t-[1.5px] space-y-2"
          style={{ borderColor: 'var(--border-color)' }}
        >
          {onOpenUpdateModal &&
            updateState &&
            (updateState.status === 'available' ||
              updateState.status === 'downloading' ||
              updateState.status === 'downloaded') && (
              <button
                type="button"
                onClick={() => {
                  onOpenUpdateModal();
                  onCloseMobile();
                }}
                style={
                  updateState.status === 'downloaded'
                    ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
                    : { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                }
                className="w-full flex items-center justify-between gap-2 px-3 py-2 skewl-tactile-btn skewl-surface-soft text-left text-xs font-bold"
                title="View Skewl update status"
              >
                <span className="inline-flex items-center gap-2">
                  {updateState.status === 'downloading' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : updateState.status === 'downloaded' ? (
                    <RotateCw className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Download className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {updateState.status === 'downloading'
                      ? `Updating ${Math.max(0, Math.min(100, Math.round(updateState.percent || 0)))}%`
                      : updateState.status === 'downloaded'
                        ? `Install v${updateState.availableVersion ?? 'update'}`
                        : `Update v${updateState.availableVersion ?? 'new'}`}
                  </span>
                </span>
                <span className="text-[10px] font-mono-eng uppercase opacity-80">New</span>
              </button>
            )}
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 skewl-tactile-btn skewl-surface-soft text-left"
            title="Settings, Themes, Tablet Sync, Scratchpads & Progress"
            aria-label="Settings"
          >
            <span className="inline-flex items-center gap-2 text-xs font-bold">
              <Settings className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
              <span>Settings</span>
            </span>
            <span className="text-[10px] font-mono-eng opacity-70">Themes · Pads · Sync</span>
          </button>
        </div>
      </aside>
    </>
  );
};
