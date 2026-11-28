import React from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Cpu,
  Flame,
  Home,
  PanelLeftClose,
  ScrollText,
  Settings,
  Stamp,
  X,
} from 'lucide-react';
import type { CourseDefinition } from '../../courses/registry';
import {
  CURRICULUM_MODULES,
  getDifficultyTier,
  getModuleSubjectCompletion,
  TIER_RARITY_COLORS,
} from '../../engine/curriculum';
import {
  CEG_CURRICULUM_MODULES,
  getCegModuleSubjectCompletion,
} from '../../engine/ceg3136/curriculum';
import type { CegModuleId, CegModuleMeta, CegProgress } from '../../engine/ceg3136/types';
import type { AppProgress, ModuleId, ModuleMeta, ModuleProgress } from '../../engine/types';
import { SkewlLogo } from '../common/SkewlLogo';

interface SidebarProps {
  courses: CourseDefinition[];
  activeCourseId: string | 'hub';
  onSelectCourse: (courseId: string | 'hub') => void;
  activeModule: ModuleId;
  onSelectModule: (id: ModuleId) => void;
  progress: AppProgress;
  activeCegModule?: CegModuleId;
  onSelectCegModule?: (id: CegModuleId) => void;
  cegProgress?: CegProgress;
  desktopOpen: boolean;
  onToggleDesktop: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  formulasOpen: boolean;
  onOpenFormulas: () => void;
  examZoneOpen: boolean;
  onOpenExamZone: () => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  courses,
  activeCourseId,
  onSelectCourse,
  activeModule,
  onSelectModule,
  progress,
  activeCegModule,
  onSelectCegModule,
  cegProgress,
  desktopOpen,
  onToggleDesktop,
  mobileOpen,
  onCloseMobile,
  formulasOpen,
  onOpenFormulas,
  examZoneOpen,
  onOpenExamZone,
  onOpenSettings,
}) => {
  const completedModules = CURRICULUM_MODULES.filter((m) =>
    getModuleSubjectCompletion(m, progress[m.id]).allCompleted,
  ).length;
  const totalBadges = CURRICULUM_MODULES.filter((m) => progress[m.id]?.badgeEarned).length;
  const overallPct = Math.round((completedModules / CURRICULUM_MODULES.length) * 100);

  const phase1 = CURRICULUM_MODULES.filter((m) => m.phase === 1);
  const phase2 = CURRICULUM_MODULES.filter((m) => m.phase === 2);

  const activeCourse = courses.find((c) => c.id === activeCourseId);
  const isCircuitCourse = activeCourse?.engine === 'circuit-theory-1';
  const isCegCourse = activeCourse?.engine === 'comp-arch-2';

  const cegCompletedModules = CEG_CURRICULUM_MODULES.filter((m) =>
    getCegModuleSubjectCompletion(m, cegProgress?.[m.id]).allCompleted,
  ).length;
  const cegTotalBadges = CEG_CURRICULUM_MODULES.filter((m) => cegProgress?.[m.id]?.badgeEarned).length;
  const cegOverallPct = Math.round((cegCompletedModules / CEG_CURRICULUM_MODULES.length) * 100);
  const cegPhase1 = CEG_CURRICULUM_MODULES.filter((m) => m.phase === 1);
  const cegPhase2 = CEG_CURRICULUM_MODULES.filter((m) => m.phase === 2);

  const renderQuestButton = (
    m: ModuleMeta | CegModuleMeta,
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
              <div className="text-[10px] opacity-65 truncate font-mono-eng">
                {'weekRef' in m ? m.weekRef : m.lectureRef}
              </div>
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

  const renderModuleButton = (m: (typeof CURRICULUM_MODULES)[number]) =>
    renderQuestButton(
      m,
      progress[m.id],
      isCircuitCourse && activeModule === m.id,
      getModuleSubjectCompletion(m, progress[m.id]),
      () => onSelectModule(m.id),
    );

  const renderCegModuleButton = (m: (typeof CEG_CURRICULUM_MODULES)[number]) =>
    renderQuestButton(
      m,
      cegProgress?.[m.id],
      isCegCourse && activeCegModule === m.id,
      getCegModuleSubjectCompletion(m, cegProgress?.[m.id]),
      () => onSelectCegModule?.(m.id),
    );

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
              activeCourseId === 'hub'
                ? {
                    backgroundColor: 'var(--bg-surface-soft)',
                    borderColor: 'var(--accent-gold)',
                    color: 'var(--accent-gold)',
                    boxShadow: '0 2px 0 var(--tactile-shadow)',
                  }
                : { borderColor: 'var(--border-color)' }
            }
            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border-[1.5px] text-xs font-bold transition-colors ${
              activeCourseId === 'hub' ? '' : 'skewl-surface-soft opacity-85 hover:opacity-100'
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

          <div className="space-y-1 max-h-24 overflow-y-auto">
            {courses.map((c) => {
              const selected = activeCourseId === c.id;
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
        </div>

        {isCircuitCourse ? (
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
              <div className="grid grid-cols-8 gap-1">
                {CURRICULUM_MODULES.map((mod) => {
                  const comp = getModuleSubjectCompletion(mod, progress[mod.id]);
                  const sealed = Boolean(progress[mod.id]?.badgeEarned);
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
                <span>{completedModules}/8 quests clear</span>
                <span style={{ color: 'var(--accent-gold)' }}>{totalBadges}/8 seals</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              <div>
                <div
                  className="px-2 mb-1.5 pb-1 border-b flex items-center gap-1.5 text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
                >
                  <Compass className="w-3 h-3 shrink-0" />
                  <span>Chapter I · DC &amp; Theorems (1–4)</span>
                </div>
                <div className="space-y-1">{phase1.map(renderModuleButton)}</div>
              </div>

              <div>
                <div
                  className="px-2 mb-1.5 pb-1 border-b flex items-center gap-1.5 text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
                >
                  <ScrollText className="w-3 h-3 shrink-0" />
                  <span>Chapter II · Storage &amp; AC (5–8)</span>
                </div>
                <div className="space-y-1">{phase2.map(renderModuleButton)}</div>
              </div>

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
                      Midterm · Final · Mini-Exams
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
                  <span>Reference · Formulas</span>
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
                  title="Open ELG 2138 Formula Compendium"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">Formula Compendium</div>
                      <div className="text-[10px] font-mono-eng opacity-70 truncate">
                        Mod 1–8 equations &amp; laws
                      </div>
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </>
        ) : isCegCourse ? (
          <>
            {/* Campaign Ledger Mastery Box (CEG 3136) */}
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
                  {cegOverallPct}%
                </span>
              </div>
              <div className="grid grid-cols-8 gap-1">
                {CEG_CURRICULUM_MODULES.map((mod) => {
                  const comp = getCegModuleSubjectCompletion(mod, cegProgress?.[mod.id]);
                  const sealed = Boolean(cegProgress?.[mod.id]?.badgeEarned);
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
                <span>{cegCompletedModules}/8 quests clear</span>
                <span style={{ color: 'var(--accent-gold)' }}>{cegTotalBadges}/8 seals</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              <div>
                <div
                  className="px-2 mb-1.5 pb-1 border-b flex items-center gap-1.5 text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
                >
                  <Cpu className="w-3 h-3 shrink-0" />
                  <span>Chapter I · Core ISA &amp; C (1–4)</span>
                </div>
                <div className="space-y-1">{cegPhase1.map(renderCegModuleButton)}</div>
              </div>

              <div>
                <div
                  className="px-2 mb-1.5 pb-1 border-b flex items-center gap-1.5 text-[10px] font-mono-eng font-bold uppercase tracking-wider"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-gold)' }}
                >
                  <ScrollText className="w-3 h-3 shrink-0" />
                  <span>Chapter II · Peripherals &amp; I/O (5–8)</span>
                </div>
                <div className="space-y-1">{cegPhase2.map(renderCegModuleButton)}</div>
              </div>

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
                      Midterm · Final · Code &amp; MCQ Blitz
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
                  <span>Reference · ISA &amp; Regs</span>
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
                  title="Open CEG 3136 Architecture Compendium"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">Architecture Compendium</div>
                      <div className="text-[10px] font-mono-eng opacity-70 truncate">
                        Mod 1–8 C, ISA &amp; registers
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
                : 'Select a course above to open its interactive quest log, or add another university course.'}
            </p>
          </div>
        )}

        <div
          className="shrink-0 p-3 border-t-[1.5px]"
          style={{ borderColor: 'var(--border-color)' }}
        >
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
