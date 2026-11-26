import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Scale } from 'lucide-react';
import type { SolvedCircuitState } from '../../engine/types';

interface TellegenBalanceBarProps {
  solved: SolvedCircuitState | null;
  lockedMessage?: string;
}

export const TellegenBalanceBar: React.FC<TellegenBalanceBarProps> = ({
  solved,
  lockedMessage,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!solved || !solved.valid) {
    return (
      <div className="skewl-plaque px-4 py-3 text-xs opacity-80 flex items-center gap-2 font-mono-eng">
        <Scale className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
        <span>{solved?.error ?? 'Tellegen Power Balance ready once circuit is active.'}</span>
      </div>
    );
  }

  if (lockedMessage) {
    return (
      <div className="skewl-plaque px-4 py-3 text-xs opacity-90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <span>{lockedMessage}</span>
        </div>
        <span className="skewl-stamp-seal text-[11px] font-bold">
          ∑p = 0
        </span>
      </div>
    );
  }

  const branchList = Object.values(solved.branches).filter(
    (b) => b.type !== 'WIRE' && b.type !== 'OPEN' && b.type !== 'SHORT',
  );
  const absP = solved.totalAbsorbedP;
  const delP = solved.totalDeliveredP;
  const maxTotal = Math.max(absP, delP, 1e-6);

  return (
    <div className="skewl-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span className="text-xs font-display-ghibli font-bold tracking-wide">
            Tellegen Power Balance (∑p = 0)
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs font-mono-eng tabular-nums">
          <span className="font-bold" style={{ color: 'var(--accent-gold)' }}>
            Absorbed: +{absP.toFixed(2)} W
          </span>
          <span className="font-bold" style={{ color: 'var(--accent)' }}>
            Delivered: −{delP.toFixed(2)} W
          </span>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface-soft text-[11px] font-semibold"
          >
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{expanded ? 'Hide' : 'Breakdown'}</span>
          </button>
        </div>
      </div>

      {/* Dual solid brass & sage balance gauges */}
      <div className="grid grid-cols-2 gap-2">
        <div
          className="h-2.5 rounded-[4px] border overflow-hidden flex justify-end"
          style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-color)' }}
        >
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${Math.min(100, (absP / maxTotal) * 100)}%`,
              backgroundColor: 'var(--accent-gold)',
            }}
          />
        </div>
        <div
          className="h-2.5 rounded-[4px] border overflow-hidden"
          style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-color)' }}
        >
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${Math.min(100, (delP / maxTotal) * 100)}%`,
              backgroundColor: 'var(--accent)',
            }}
          />
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] font-mono-eng tabular-nums opacity-80">
        <span>
          Net balance error:{' '}
          <span className="font-bold" style={{ color: 'var(--accent)' }}>
            {solved.netPowerErrorP.toExponential(2)} W
          </span>
        </span>
        {solved.mode === 'ac' && (
          <span>
            Q_abs: {solved.totalAbsorbedQ.toFixed(2)} var | Q_del: {solved.totalDeliveredQ.toFixed(2)} var
          </span>
        )}
      </div>

      {expanded && (
        <div
          className="mt-3 pt-2.5 border-t grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {branchList.map((b) => (
            <div
              key={b.branchId}
              className="flex items-center justify-between text-[11px] px-2.5 py-1.5 skewl-plaque"
            >
              <span className="font-semibold truncate mr-2">{b.label}</span>
              <span
                className="font-mono-eng tabular-nums font-bold"
                style={{ color: b.powerP >= 0 ? 'var(--accent-gold)' : 'var(--accent)' }}
              >
                {b.powerP >= 0 ? `+${b.powerP.toFixed(2)}` : b.powerP.toFixed(2)} W
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
