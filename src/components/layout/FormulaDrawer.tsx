import React, { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';

interface FormulaDrawerProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  content?: React.ReactNode;
}

export const FormulaDrawer: React.FC<FormulaDrawerProps> = ({
  open,
  onClose,
  title = 'Reference Compendium',
  content,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
    >
      <div
        className="w-full max-w-md h-full skewl-surface border-l-[1.5px] flex flex-col"
        style={{ boxShadow: '-4px 0 0 var(--tactile-shadow)' }}
      >
        <div
          className="p-4 border-b-[1.5px] flex items-center justify-between"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-2 font-display-ghibli font-bold text-base">
            <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 skewl-tactile-btn skewl-surface-soft"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {content ?? (
            <div className="skewl-plaque p-4 text-xs opacity-80">
              Open an installed course to view its formula &amp; reference compendium.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
