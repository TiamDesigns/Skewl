import React, { useState } from 'react';
import { ArrowRight, BookOpen, Calendar, Cpu, Plus, Sparkles, Target, Trash2 } from 'lucide-react';
import { COURSE_TEMPLATES, type CourseDefinition } from '../../courses/registry';
import { CURRICULUM_MODULES, getModuleSubjectCompletion } from '../../engine/curriculum';
import {
  CEG_CURRICULUM_MODULES,
  getCegModuleSubjectCompletion,
} from '../../engine/ceg3136/curriculum';
import type { CegProgress } from '../../engine/ceg3136/types';
import {
  diffDaysIso,
  getLocalDateIso,
  type StudyPlannerState,
} from '../../engine/studyPlanner';
import type { AppProgress } from '../../engine/types';
import { SkewlLogo } from '../common/SkewlLogo';
import { StudyPlannerHub } from './StudyPlannerHub';

interface CourseHubProps {
  courses: CourseDefinition[];
  circuitProgress: AppProgress;
  cegProgress?: CegProgress;
  plannerState: StudyPlannerState;
  onChangePlannerState: (next: StudyPlannerState) => void;
  onOpenCourse: (courseId: string) => void;
  onOpenModule?: (courseId: string, moduleId?: string, subjectId?: string) => void;
  onAddCourse: (course: Omit<CourseDefinition, 'id' | 'engine'>) => void;
  onDeleteCustomCourse: (courseId: string) => void;
}

const ACCENT_PALETTE = ['#C85A48', '#5C8D62', '#D4A359', '#4E7B8C', '#8B6248', '#9D5263'];

export const CourseHub: React.FC<CourseHubProps> = ({
  courses,
  circuitProgress,
  cegProgress,
  plannerState,
  onChangePlannerState,
  onOpenCourse,
  onOpenModule,
  onAddCourse,
  onDeleteCustomCourse,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [plannerQuickTab, setPlannerQuickTab] = useState<'calendar' | 'goals' | 'exams' | 'plan' | undefined>(undefined);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [topicsRaw, setTopicsRaw] = useState('');
  const [accentHex, setAccentHex] = useState(ACCENT_PALETTE[1]);

  const elgSolved = CURRICULUM_MODULES.filter(
    (m) => getModuleSubjectCompletion(m, circuitProgress[m.id]).allCompleted || circuitProgress[m.id]?.badgeEarned,
  ).length;
  const elgGoal = CURRICULUM_MODULES.length;
  const elgPct = Math.min(100, Math.round((elgSolved / elgGoal) * 100));

  const cegSolved = CEG_CURRICULUM_MODULES.filter(
    (m) => getCegModuleSubjectCompletion(m, cegProgress?.[m.id]).allCompleted || cegProgress?.[m.id]?.badgeEarned,
  ).length;
  const cegGoal = CEG_CURRICULUM_MODULES.length;
  const cegPct = Math.min(100, Math.round((cegSolved / cegGoal) * 100));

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
              <span>Multi-Course Study Workspace</span>
            </div>
            <h2 className="text-2xl font-display-ghibli font-bold mt-0.5">
              Welcome back to Skewl
            </h2>
            <p className="text-xs opacity-80 mt-1 max-w-2xl leading-relaxed">
              Your university courses, interactive trainers, module deadlines, exam checklists, and balanced study calendar gathered in one workspace.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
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
            <span>{showAddForm ? 'Close Form' : 'Add New Course'}</span>
          </button>
        </div>
      </div>

      {/* Add Course Form + Quick Templates */}
      {showAddForm && (
        <div className="skewl-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-display-ghibli font-bold">Add a Course to Skewl</h3>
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

      {/* Enrolled Courses Grid */}
      <div>
        <h3 className="text-xs font-mono-eng font-bold uppercase tracking-wider opacity-70 mb-3 tabular-nums">
          Your Enrolled Courses ({courses.length})
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {courses.map((course) => {
            const isCircuit = course.engine === 'circuit-theory-1';
            const isCeg = course.engine === 'comp-arch-2';
            const isCustom = course.engine === 'custom-syllabus';
            const totalTopics = course.topics?.length ?? 0;
            const doneTopics = course.topics?.filter((t) => t.completed).length ?? 0;
            const pct = isCircuit
              ? elgPct
              : isCeg
                ? cegPct
                : totalTopics > 0
                  ? Math.round((doneTopics / totalTopics) * 100)
                  : 0;

            return (
              <div
                key={course.id}
                className="skewl-card p-5 flex flex-col justify-between gap-4 hover:border-[var(--accent)] transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        style={{
                          backgroundColor: 'var(--bg-surface-soft)',
                          borderColor: course.accentHex,
                          color: course.accentHex,
                          boxShadow: '0 2px 0 var(--tactile-shadow)',
                        }}
                        className="w-10 h-10 rounded-[9px] border-[1.5px] flex items-center justify-center shrink-0"
                      >
                        {isCircuit || isCeg ? <Cpu className="w-5 h-5" /> : <BookOpen className="w-5 h-5" />}
                      </div>
                      <div>
                        <span
                          style={{ color: course.accentHex }}
                          className="text-[11px] font-bold font-mono-eng uppercase tracking-wider"
                        >
                          {course.code}
                        </span>
                        <h4 className="text-base font-display-ghibli font-bold leading-snug">{course.title}</h4>
                      </div>
                    </div>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomCourse(course.id)}
                        className="p-1.5 rounded-lg opacity-50 hover:opacity-100 hover:text-[#D97261] transition-opacity"
                        title="Remove course"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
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
                        {isCircuit
                          ? `${elgSolved}/${elgGoal} modules mastered`
                          : isCeg
                            ? `${cegSolved}/${cegGoal} modules mastered`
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

                  <button
                    type="button"
                    onClick={() => onOpenCourse(course.id)}
                    className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                  >
                    <span>
                      {isCircuit
                        ? 'Open Interactive Trainers'
                        : isCeg
                          ? 'Open Architecture Studio'
                          : 'Open Course Workspace'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div id="course-hub-planner">
        <StudyPlannerHub
          courses={courses}
          circuitProgress={circuitProgress}
          cegProgress={cegProgress}
          plannerState={plannerState}
          onChangePlannerState={onChangePlannerState}
          onOpenModule={onOpenModule}
          activeTabExternal={plannerQuickTab}
        />
      </div>
    </div>
  );
};
