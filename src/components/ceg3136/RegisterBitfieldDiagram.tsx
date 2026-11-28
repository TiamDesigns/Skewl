import React from 'react';
import type { RegisterFieldSpec, RegisterMapSpec } from '../../engine/ceg3136/types';

interface RegisterBitfieldDiagramProps {
  spec: RegisterMapSpec;
  highlightBits?: number[];
}

function fieldColors(color?: RegisterFieldSpec['color']): {
  border: string;
  text: string;
  bg: string;
} {
  switch (color) {
    case 'accent':
      return {
        border: 'var(--accent)',
        text: 'var(--accent)',
        bg: 'rgba(92, 141, 98, 0.12)',
      };
    case 'gold':
      return {
        border: 'var(--accent-gold)',
        text: 'var(--accent-gold)',
        bg: 'rgba(212, 163, 89, 0.14)',
      };
    case 'terracotta':
      return {
        border: 'var(--accent-terracotta)',
        text: 'var(--accent-terracotta)',
        bg: 'rgba(200, 90, 72, 0.14)',
      };
    default:
      return {
        border: 'var(--border-color)',
        text: 'var(--text-main)',
        bg: 'var(--bg-surface-soft)',
      };
  }
}

export const RegisterBitfieldDiagram: React.FC<RegisterBitfieldDiagramProps> = ({
  spec,
  highlightBits,
}) => {
  const sorted = [...spec.fields].sort((a, b) => b.highBit - a.highBit);
  const highlightSet = new Set(highlightBits ?? []);

  // Build group spans if any field specifies `group`
  const hasGroups = sorted.some((f) => Boolean(f.group));
  const groups: Array<{ label: string; cols: number }> = [];
  if (hasGroups) {
    for (const f of sorted) {
      const span = f.highBit - f.lowBit + 1;
      const gName = f.group ?? '';
      const last = groups[groups.length - 1];
      if (last && last.label === gName) {
        last.cols += span;
      } else {
        groups.push({ label: gName, cols: span });
      }
    }
  }

  return (
    <div className="skewl-plaque p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-display-ghibli font-bold">{spec.name}</div>
        {spec.address && (
          <span className="font-mono-eng text-[11px] opacity-75">Addr: {spec.address}</span>
        )}
      </div>

      <div className="overflow-x-auto pb-1">
        <table className="w-full min-w-[680px] border-collapse text-center font-mono-eng text-[10px] tabular-nums">
          <thead>
            <tr>
              {Array.from({ length: spec.width }, (_, i) => {
                const bit = spec.width - 1 - i;
                const hi = highlightSet.has(bit);
                return (
                  <th
                    key={bit}
                    className="py-0.5 px-0.5 border font-bold"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: hi ? 'var(--accent-gold)' : 'var(--text-muted)',
                      backgroundColor: hi ? 'rgba(212, 163, 89, 0.16)' : undefined,
                    }}
                  >
                    {bit}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <tr>
              {sorted.map((f, idx) => {
                const span = f.highBit - f.lowBit + 1;
                const sty = fieldColors(f.color);
                return (
                  <td
                    key={`${f.name}-${idx}`}
                    colSpan={span}
                    className="py-1.5 px-1 border font-bold"
                    style={{
                      borderColor: sty.border,
                      color: sty.text,
                      backgroundColor: sty.bg,
                    }}
                    title={`${f.name}: bits [${f.highBit}${span > 1 ? `:${f.lowBit}` : ''}] (${f.access})`}
                  >
                    <div className="truncate">{f.name}</div>
                    <div className="text-[9px] opacity-75 font-normal uppercase">{f.access}</div>
                  </td>
                );
              })}
            </tr>
            {hasGroups && (
              <tr>
                {groups.map((g, idx) => (
                  <td
                    key={`${g.label}-${idx}`}
                    colSpan={g.cols}
                    className="py-0.5 px-1 border text-[9px] font-bold opacity-80"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    {g.label}
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {spec.note && <div className="text-[11px] opacity-80 leading-snug">{spec.note}</div>}
    </div>
  );
};
