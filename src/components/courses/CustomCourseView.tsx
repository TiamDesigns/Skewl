import React, { useState } from 'react';
import { CheckCircle2, Circle, Plus, Stamp, StickyNote } from 'lucide-react';
import type { CourseDefinition } from '../../courses/registry';

interface CustomCourseViewProps {
  course: CourseDefinition;
  onUpdateCourse: (updated: CourseDefinition) => void;
}

export const CustomCourseView: React.FC<CustomCourseViewProps> = ({ course, onUpdateCourse }) => {
  const [newTopic, setNewTopic] = useState('');

  const topics = course.topics ?? [];

  const toggleTopic = (id: string) => {
    onUpdateCourse({
      ...course,
      topics: topics.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
    });
  };

  const addTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopic.trim()) return;
    onUpdateCourse({
      ...course,
      topics: [
        ...topics,
        { id: `t-${Date.now()}`, title: newTopic.trim(), completed: false },
      ],
    });
    setNewTopic('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <div className="xl:col-span-7 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span
                style={{ color: course.accentHex }}
                className="text-xs font-bold font-mono-eng uppercase"
              >
                {course.code}
              </span>
              <h2 className="text-lg font-display-ghibli font-bold">{course.title}</h2>
              <p className="text-xs opacity-75">{course.subtitle}</p>
            </div>
            <span className="skewl-stamp-seal text-[10px] font-bold uppercase">
              <Stamp className="w-3 h-3" />
              <span>Workspace Ready</span>
            </span>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-mono-eng font-bold uppercase tracking-wider opacity-75">
              Syllabus &amp; Quest Tracker
            </div>
            {topics.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => toggleTopic(t.id)}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 skewl-plaque text-left text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                {t.completed ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                ) : (
                  <Circle className="w-4 h-4 opacity-45 shrink-0" />
                )}
                <span className={t.completed ? 'line-through opacity-55' : ''}>{t.title}</span>
              </button>
            ))}

            <form onSubmit={addTopic} className="flex gap-2 pt-2">
              <input
                type="text"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="Add another syllabus module or exam topic..."
                className="flex-1 px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-xs focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3.5 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </form>
          </div>
        </div>
      </div>

      <div className="xl:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono-eng font-bold uppercase tracking-wider opacity-85">
            <StickyNote className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <span>Field Journal Notes &amp; Equations</span>
          </div>
          <textarea
            rows={12}
            value={course.notes ?? ''}
            onChange={(e) => onUpdateCourse({ ...course, notes: e.target.value })}
            placeholder="Jot down key formulas, lecture notes, or drill ideas to build next for this course..."
            className="w-full p-3.5 rounded-[10px] border-[1.5px] skewl-parchment text-xs font-mono-eng leading-relaxed focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>
    </div>
  );
};
