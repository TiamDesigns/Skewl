import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Check,
  Delete,
  Grid3X3,
  GripHorizontal,
  History,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_CALC_MEMORY,
  evaluateEngineeringExpr,
  formatCalcNumber,
  solveLinearEquationsText,
  solveLinearMatrixSystem,
  type AngleMode,
  type CalcEvalResult,
  type CalcMemoryState,
  type ComplexDisplayMode,
  type LinearSolutionEntry,
} from '../../engine/calculatorEngine';

interface EngineeringCalculatorProps {
  open: boolean;
  onClose: () => void;
}

const CALC_STORAGE_KEY = 'skewl_calc_state_v1';

interface HistoryItem {
  expr: string;
  res: CalcEvalResult;
}

type CalcTab = 'scientific' | 'solver';
type SolverMode = 'equations' | 'matrix';
type VarPreset = 'v' | 'i' | 'xy';

function loadSavedCalcPrefs(): {
  angleMode: AngleMode;
  complexMode: ComplexDisplayMode;
  memory: CalcMemoryState;
} {
  try {
    const raw = localStorage.getItem(CALC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        angleMode: parsed.angleMode === 'rad' ? 'rad' : 'deg',
        complexMode: parsed.complexMode === 'polar' ? 'polar' : 'rect',
        memory: { ...DEFAULT_CALC_MEMORY, ...(parsed.memory ?? {}) },
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    angleMode: 'deg',
    complexMode: 'rect',
    memory: { ...DEFAULT_CALC_MEMORY },
  };
}

function setNativeInputValue(input: HTMLInputElement, value: string): void {
  const nativeSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )?.set;
  if (nativeSetter) {
    nativeSetter.call(input, value);
  } else {
    input.value = value;
  }
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

export const EngineeringCalculator: React.FC<EngineeringCalculatorProps> = ({ open, onClose }) => {
  const initial = useMemo(() => loadSavedCalcPrefs(), []);
  const [tab, setTab] = useState<CalcTab>('scientific');
  const [angleMode, setAngleMode] = useState<AngleMode>(initial.angleMode);
  const [complexMode, setComplexMode] = useState<ComplexDisplayMode>(initial.complexMode);
  const [memory, setMemory] = useState<CalcMemoryState>(initial.memory);
  const [selectedSlot, setSelectedSlot] = useState<'A' | 'B' | 'C' | 'D'>('A');

  const [expr, setExpr] = useState('');
  const [lastResult, setLastResult] = useState<CalcEvalResult | null>(null);
  const [ans, setAns] = useState<number>(0);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  // Active numeric scalar value & tap-to-fill state
  const [activeScalar, setActiveScalar] = useState<number | null>(null);
  const [activeScalarLabel, setActiveScalarLabel] = useState<string>('Ans');
  const [tapToFillEnabled, setTapToFillEnabled] = useState(true);
  const [calcFocused, setCalcFocused] = useState(true);
  const [fillToast, setFillToast] = useState<string | null>(null);

  // Linear system solver state
  const [solverMode, setSolverMode] = useState<SolverMode>('equations');
  const [dim, setDim] = useState<2 | 3 | 4>(2);
  const [varPreset, setVarPreset] = useState<VarPreset>('v');
  const [eqLines, setEqLines] = useState<string[]>([
    'v1/6 + (v1 - v2)/4 = 3',
    'v2/8 + (v2 - v1)/4 = 0',
    '',
    '',
  ]);
  const [focusedEqIdx, setFocusedEqIdx] = useState(0);
  const [matrixA, setMatrixA] = useState<string[][]>(() =>
    Array.from({ length: 4 }, (_, r) =>
      Array.from({ length: 4 }, (__, c) => (r === c ? '1' : '0')),
    ),
  );
  const [vectorB, setVectorB] = useState<string[]>(['0', '0', '0', '0']);
  const [solverResult, setSolverResult] = useState<{
    ok: boolean;
    solutions?: LinearSolutionEntry[];
    error?: string;
  } | null>(null);

  // Floating position
  const [pos, setPos] = useState(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    const calcW = Math.min(390, Math.max(300, w - 24));
    return {
      x: Math.max(12, w - calcW - 20),
      y: Math.max(16, Math.min(h - 560, 72)),
    };
  });

  const calcBoxRef = useRef<HTMLDivElement | null>(null);
  const exprInputRef = useRef<HTMLInputElement | null>(null);
  const calcFocusedRef = useRef(true);
  const tapToFillRef = useRef(tapToFillEnabled);
  const activeScalarRef = useRef<number | null>(activeScalar);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => dragCleanupRef.current?.(), []);

  useEffect(() => {
    calcFocusedRef.current = calcFocused;
  }, [calcFocused]);
  useEffect(() => {
    tapToFillRef.current = tapToFillEnabled;
  }, [tapToFillEnabled]);
  useEffect(() => {
    activeScalarRef.current = activeScalar;
  }, [activeScalar]);

  useEffect(() => {
    if (open) {
      calcFocusedRef.current = true;
      setCalcFocused(true);
      setPos((p) => {
        const maxX = Math.max(12, window.innerWidth - 320);
        const maxY = Math.max(12, window.innerHeight - 160);
        return { x: Math.min(p.x, maxX), y: Math.min(p.y, maxY) };
      });
    }
  }, [open]);

  useEffect(() => {
    try {
      localStorage.setItem(CALC_STORAGE_KEY, JSON.stringify({ angleMode, complexMode, memory }));
    } catch {
      // ignore
    }
  }, [angleMode, complexMode, memory]);

  // Global Tap-to-Fill listener while calculator is open
  useEffect(() => {
    if (!open) return;

    const handlePointerDownCapture = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (calcBoxRef.current && target && calcBoxRef.current.contains(target)) {
        calcFocusedRef.current = true;
        setCalcFocused(true);
      }
    };

    const handleFocusInCapture = (e: FocusEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLInputElement)) return;

      if (calcBoxRef.current?.contains(target)) {
        calcFocusedRef.current = true;
        setCalcFocused(true);
        return;
      }

      if (!tapToFillRef.current || !calcFocusedRef.current) return;
      const val = activeScalarRef.current;
      if (val === null || !Number.isFinite(val)) return;
      if (target.type !== 'number' || target.disabled || target.readOnly) return;
      if (!target.closest('main')) return;

      const formatted = formatCalcNumber(val);
      setNativeInputValue(target, formatted);

      const prevOutline = target.style.outline;
      target.style.outline = '2px solid var(--accent-gold)';
      setTimeout(() => {
        target.style.outline = prevOutline;
      }, 750);

      // Consume once per focus cycle so repeated clicks inside same box allow manual editing
      calcFocusedRef.current = false;
      setCalcFocused(false);
      setFillToast(`Filled ${formatted}`);
      setTimeout(() => setFillToast(null), 1800);
    };

    document.addEventListener('pointerdown', handlePointerDownCapture, true);
    document.addEventListener('focusin', handleFocusInCapture, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownCapture, true);
      document.removeEventListener('focusin', handleFocusInCapture, true);
    };
  }, [open]);

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore if capture is unsupported
    }

    const sx = e.clientX;
    const sy = e.clientY;
    const start = { ...pos };
    const boxW = calcBoxRef.current?.offsetWidth ?? 370;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const minX = Math.min(8, window.innerWidth - boxW - 8);
      const maxX = Math.max(8, window.innerWidth - boxW - 8);
      const maxY = Math.max(8, window.innerHeight - 52);
      const nx = Math.max(minX, Math.min(maxX, start.x + (ev.clientX - sx)));
      const ny = Math.max(8, Math.min(maxY, start.y + (ev.clientY - sy)));
      setPos({ x: nx, y: ny });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const insertExprToken = (token: string, cursorOffsetBack = 0) => {
    const input = exprInputRef.current;
    if (!input) {
      setExpr((prev) => prev + token);
      return;
    }
    const start = input.selectionStart ?? expr.length;
    const end = input.selectionEnd ?? expr.length;
    const next = expr.slice(0, start) + token + expr.slice(end);
    setExpr(next);
    requestAnimationFrame(() => {
      const nextPos = Math.max(0, start + token.length - cursorOffsetBack);
      input.setSelectionRange(nextPos, nextPos);
    });
  };

  const handleEvaluate = () => {
    const res = evaluateEngineeringExpr(expr, { angleMode, ans, memory });
    setLastResult(res);
    calcFocusedRef.current = true;
    setCalcFocused(true);

    if (res.ok) {
      const primaryScalar = res.isComplex && complexMode === 'polar' ? res.magnitude : res.re;
      setAns(primaryScalar);
      setActiveScalar(primaryScalar);
      setActiveScalarLabel(res.isComplex && complexMode === 'polar' ? '|Z|' : 'Value');
      setHistory((prev) => [{ expr, res }, ...prev.slice(0, 7)]);
    }
  };

  const getCurrentScalar = (): number | null => {
    if (lastResult?.ok) {
      return lastResult.isComplex && complexMode === 'polar' ? lastResult.magnitude : lastResult.re;
    }
    return activeScalar;
  };

  const handleSolveLinear = () => {
    calcFocusedRef.current = true;
    setCalcFocused(true);
    if (solverMode === 'equations') {
      const res = solveLinearEquationsText(eqLines.slice(0, dim), complexMode);
      setSolverResult(res);
      if (res.ok && res.solutions && res.solutions.length > 0) {
        const first = res.solutions[0];
        const scalar = first.isComplex && complexMode === 'polar' ? first.magnitude : first.re;
        setActiveScalar(scalar);
        setActiveScalarLabel(first.varName);
      }
      return;
    }

    const varNames =
      varPreset === 'v'
        ? ['v1', 'v2', 'v3', 'v4'].slice(0, dim)
        : varPreset === 'i'
          ? ['i1', 'i2', 'i3', 'i4'].slice(0, dim)
          : ['x', 'y', 'z', 'w'].slice(0, dim);

    const subA = matrixA.slice(0, dim).map((row) => row.slice(0, dim));
    const subB = vectorB.slice(0, dim);
    const res = solveLinearMatrixSystem(subA, subB, varNames, {
      angleMode,
      complexMode,
      ans,
      memory,
    });
    setSolverResult(res);
    if (res.ok && res.solutions && res.solutions.length > 0) {
      const first = res.solutions[0];
      const scalar = first.isComplex && complexMode === 'polar' ? first.magnitude : first.re;
      setActiveScalar(scalar);
      setActiveScalarLabel(first.varName);
    }
  };

  const armScalarValue = (val: number, label: string) => {
    setActiveScalar(val);
    setActiveScalarLabel(label);
    calcFocusedRef.current = true;
    setCalcFocused(true);
    setTapToFillEnabled(true);
  };

  if (!open) return null;

  const resultDisplay = lastResult
    ? !lastResult.ok
      ? lastResult.error ?? 'Error'
      : lastResult.isComplex && complexMode === 'polar'
        ? lastResult.polarDisplay
        : lastResult.rectDisplay
    : '0';

  const varNamesPreview =
    varPreset === 'v'
      ? ['v1', 'v2', 'v3', 'v4'].slice(0, dim)
      : varPreset === 'i'
        ? ['i1', 'i2', 'i3', 'i4'].slice(0, dim)
        : ['x', 'y', 'z', 'w'].slice(0, dim);

  return (
    <div
      ref={calcBoxRef}
      data-skewl-calculator="true"
      style={{
        position: 'fixed',
        left: pos.x,
        top: pos.y,
        width: 'min(392px, calc(100vw - 16px))',
        maxHeight: 'calc(100dvh - 20px)',
        zIndex: 45,
        boxShadow: '0 14px 36px rgba(0,0,0,0.48)',
        borderColor: 'var(--border-color)',
      }}
      className="flex flex-col skewl-card overflow-hidden border-[2px]"
      role="dialog"
      aria-label="Engineering Calculator"
    >
      {/* Draggable Header */}
      <div
        onPointerDown={handleDragStart}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        className="px-3 py-2 border-b-[1.5px] flex items-center justify-between gap-2 cursor-move select-none skewl-surface-soft"
        style={{ borderColor: 'var(--border-color)', touchAction: 'none' }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 opacity-60 shrink-0" />
          <Calculator className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
          <span className="font-display-ghibli font-bold text-xs truncate">
            Engineering Calculator
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAngleMode((m) => (m === 'deg' ? 'rad' : 'deg'))}
            className="px-1.5 py-0.5 rounded border text-[10px] font-mono-eng font-bold skewl-surface"
            style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
            title="Toggle Degrees / Radians"
          >
            {angleMode.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={() => setComplexMode((m) => (m === 'rect' ? 'polar' : 'rect'))}
            className="px-1.5 py-0.5 rounded border text-[10px] font-mono-eng font-bold skewl-surface"
            title="Toggle Rectangular (a+jb) vs Polar (r∠θ)"
          >
            {complexMode === 'rect' ? 'a+jb' : 'r∠θ'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculator"
            className="p-1 skewl-tactile-btn skewl-surface"
            style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mode Tabs + Tap-to-Fill Banner */}
      <div
        className="px-2.5 py-1.5 border-b flex items-center justify-between gap-1.5 text-[11px]"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1 skewl-plaque p-0.5">
          <button
            type="button"
            onClick={() => setTab('scientific')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold ${
              tab === 'scientific' ? 'skewl-accent-bg text-white' : 'opacity-75'
            }`}
          >
            <Calculator className="w-3 h-3" />
            <span>Calc</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('solver')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold ${
              tab === 'solver' ? 'skewl-accent-bg text-white' : 'opacity-75'
            }`}
          >
            <Grid3X3 className="w-3 h-3" />
            <span>Eq Solver</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !tapToFillEnabled;
            setTapToFillEnabled(next);
            if (next) {
              calcFocusedRef.current = true;
              setCalcFocused(true);
            }
          }}
          style={
            tapToFillEnabled && calcFocused && activeScalar !== null
              ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
              : undefined
          }
          className="px-2 py-0.5 skewl-tactile-btn skewl-surface-soft text-[10px] font-mono-eng font-bold truncate max-w-[190px]"
          title="When active, tapping an answer box fills it with the highlighted calculator value"
        >
          {fillToast
            ? fillToast
            : !tapToFillEnabled
              ? 'Tap-Fill: OFF'
              : activeScalar !== null && calcFocused
                ? `Tap box → ${formatCalcNumber(activeScalar)}`
                : 'Tap-Fill Ready'}
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 text-xs">
        {tab === 'scientific' ? (
          <>
            {/* LCD Readout */}
            <div className="skewl-plaque p-2.5 space-y-1.5">
              <input
                ref={exprInputRef}
                type="text"
                value={expr}
                onChange={(e) => setExpr(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleEvaluate();
                  }
                }}
                placeholder="e.g. (12∠30) / (4+3j) or 6 || 12"
                className="w-full px-2 py-1 rounded border skewl-surface font-mono-eng text-xs focus:outline-none focus:border-[var(--accent-gold)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono-eng opacity-70 truncate">
                  {lastResult?.ok && lastResult.isComplex
                    ? complexMode === 'rect'
                      ? lastResult.polarDisplay
                      : lastResult.rectDisplay
                    : `Ans = ${formatCalcNumber(ans)}`}
                </span>
                <span
                  className="font-mono-eng tabular-nums font-bold text-base truncate"
                  style={{
                    color: lastResult && !lastResult.ok ? 'var(--accent-terracotta)' : 'var(--accent-gold)',
                  }}
                >
                  {resultDisplay}
                </span>
              </div>

              {lastResult?.ok && lastResult.isComplex && (
                <div className="flex flex-wrap gap-1 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  {(
                    [
                      ['Re', lastResult.re],
                      ['Im', lastResult.im],
                      ['|Z|', lastResult.magnitude],
                      ['∠°', lastResult.angleDeg],
                    ] as const
                  ).map(([lbl, val]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => armScalarValue(val, lbl)}
                      style={
                        activeScalar === val && activeScalarLabel === lbl
                          ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                          : undefined
                      }
                      className="px-1.5 py-0.5 rounded border text-[10px] font-mono-eng font-bold skewl-surface"
                      title={`Select ${lbl} (${formatCalcNumber(val)}) for tap-to-fill`}
                    >
                      {lbl}: {formatCalcNumber(val)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Memory Strip (M + A/B/C/D registers) */}
            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono-eng">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setMemory((m) => ({ ...m, M: 0 }))}
                  className="px-1.5 py-1 skewl-tactile-btn skewl-surface-soft font-bold"
                >
                  MC
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertExprToken('M')}
                  className="px-1.5 py-1 skewl-tactile-btn skewl-surface-soft font-bold"
                  title={`Recall M (${formatCalcNumber(memory.M)})`}
                >
                  MR
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const v = getCurrentScalar();
                    if (v !== null) setMemory((m) => ({ ...m, M: m.M + v }));
                  }}
                  className="px-1.5 py-1 skewl-tactile-btn skewl-surface-soft font-bold"
                >
                  M+
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const v = getCurrentScalar();
                    if (v !== null) setMemory((m) => ({ ...m, M: m.M - v }));
                  }}
                  className="px-1.5 py-1 skewl-tactile-btn skewl-surface-soft font-bold"
                >
                  M−
                </button>
              </div>

              <div className="flex items-center gap-1">
                {(['A', 'B', 'C', 'D'] as const).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setSelectedSlot(slot)}
                    style={
                      selectedSlot === slot
                        ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                        : undefined
                    }
                    className="px-1.5 py-1 rounded border text-[10px] font-bold skewl-surface"
                    title={`${slot} = ${formatCalcNumber(memory[slot])}`}
                  >
                    {slot}
                  </button>
                ))}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    const v = getCurrentScalar();
                    if (v !== null) setMemory((m) => ({ ...m, [selectedSlot]: v }));
                  }}
                  className="px-1.5 py-1 skewl-tactile-btn skewl-surface font-bold"
                  title={`Store current value into ${selectedSlot}`}
                >
                  STO→{selectedSlot}
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertExprToken(selectedSlot)}
                  className="px-1.5 py-1 skewl-tactile-btn skewl-surface font-bold"
                  title={`Insert ${selectedSlot} (${formatCalcNumber(memory[selectedSlot])})`}
                >
                  RCL
                </button>
              </div>
            </div>

            {/* Engineering Function Keys */}
            <div className="grid grid-cols-6 gap-1 text-[11px] font-mono-eng">
              {(
                [
                  ['j', 'j', 0],
                  ['∠', '∠', 0],
                  ['∥', ' || ', 0],
                  ['x²', '^2', 0],
                  ['√', 'sqrt()', 1],
                  ['1/x', '1/(', 0],
                  ['sin', 'sin()', 1],
                  ['cos', 'cos()', 1],
                  ['tan', 'tan()', 1],
                  ['ln', 'ln()', 1],
                  ['log', 'log()', 1],
                  ['^', '^', 0],
                  ['asin', 'asin()', 1],
                  ['acos', 'acos()', 1],
                  ['atan', 'atan()', 1],
                  ['π', 'π', 0],
                  ['m', 'm', 0],
                  ['µ', 'u', 0],
                  ['k', 'k', 0],
                  ['MΩ', 'M', 0],
                  ['eˣ', 'exp()', 1],
                  ['10ˣ', '10^', 0],
                  ['|z|', 'abs()', 1],
                  ['Ans', 'Ans', 0],
                ] as const
              ).map(([label, insertStr, back]) => (
                <button
                  key={label}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insertExprToken(insertStr, back)}
                  className="py-1 px-1 skewl-tactile-btn skewl-surface-soft font-bold text-center"
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Standard 4x5 Keypad */}
            <div className="grid grid-cols-4 gap-1.5 text-xs font-mono-eng font-bold">
              {(
                [
                  ['(', () => insertExprToken('(')],
                  [')', () => insertExprToken(')')],
                  [
                    '⌫',
                    () => {
                      const input = exprInputRef.current;
                      if (!input) {
                        setExpr((s) => s.slice(0, -1));
                        return;
                      }
                      const start = input.selectionStart ?? expr.length;
                      const end = input.selectionEnd ?? expr.length;
                      if (start !== end) {
                        setExpr(expr.slice(0, start) + expr.slice(end));
                      } else if (start > 0) {
                        setExpr(expr.slice(0, start - 1) + expr.slice(start));
                        requestAnimationFrame(() => input.setSelectionRange(start - 1, start - 1));
                      }
                    },
                  ],
                  [
                    'AC',
                    () => {
                      setExpr('');
                      setLastResult(null);
                    },
                  ],
                  ['7', () => insertExprToken('7')],
                  ['8', () => insertExprToken('8')],
                  ['9', () => insertExprToken('9')],
                  ['÷', () => insertExprToken('/')],
                  ['4', () => insertExprToken('4')],
                  ['5', () => insertExprToken('5')],
                  ['6', () => insertExprToken('6')],
                  ['×', () => insertExprToken('*')],
                  ['1', () => insertExprToken('1')],
                  ['2', () => insertExprToken('2')],
                  ['3', () => insertExprToken('3')],
                  ['−', () => insertExprToken('-')],
                  ['0', () => insertExprToken('0')],
                  ['.', () => insertExprToken('.')],
                  ['EE', () => insertExprToken('e')],
                  ['+', () => insertExprToken('+')],
                ] as const
              ).map(([lbl, handler]) => (
                <button
                  key={lbl}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handler}
                  className="py-1.5 skewl-tactile-btn skewl-surface hover:opacity-100"
                  style={
                    lbl === 'AC'
                      ? { color: 'var(--accent-terracotta)' }
                      : ['÷', '×', '−', '+'].includes(lbl)
                        ? { color: 'var(--accent-gold)' }
                        : undefined
                  }
                >
                  {lbl === '⌫' ? <Delete className="w-3.5 h-3.5 mx-auto" /> : lbl}
                </button>
              ))}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleEvaluate}
                className="col-span-4 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
              >
                = Evaluate
              </button>
            </div>

            {history.length > 0 && (
              <div className="pt-1.5 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center gap-1 text-[10px] font-mono-eng uppercase opacity-65 font-bold">
                  <History className="w-3 h-3" />
                  <span>Recent (click to reuse)</span>
                </div>
                <div className="max-h-24 overflow-y-auto space-y-1">
                  {history.slice(0, 4).map((item, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => {
                        setExpr(item.expr);
                        setLastResult(item.res);
                        if (item.res.ok) {
                          armScalarValue(
                            item.res.isComplex && complexMode === 'polar'
                              ? item.res.magnitude
                              : item.res.re,
                            'History',
                          );
                        }
                      }}
                      className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded border text-[11px] font-mono-eng skewl-surface-soft text-left"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="truncate opacity-80">{item.expr}</span>
                      <span className="font-bold shrink-0" style={{ color: 'var(--accent-gold)' }}>
                        {item.res.isComplex && complexMode === 'polar'
                          ? item.res.polarDisplay
                          : item.res.rectDisplay}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          /* Tab 2: Multi-Variable Linear System Solver (Equations or Ax=b Matrix) */
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-0.5 skewl-plaque p-0.5 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setSolverMode('equations')}
                  className={`px-2 py-0.5 rounded ${
                    solverMode === 'equations' ? 'skewl-accent-bg text-white' : 'opacity-75'
                  }`}
                >
                  Equations
                </button>
                <button
                  type="button"
                  onClick={() => setSolverMode('matrix')}
                  className={`px-2 py-0.5 rounded ${
                    solverMode === 'matrix' ? 'skewl-accent-bg text-white' : 'opacity-75'
                  }`}
                >
                  Matrix (Ax=b)
                </button>
              </div>

              <div className="flex items-center gap-1">
                {([2, 3, 4] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setDim(n);
                      setSolverResult(null);
                    }}
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono-eng font-bold ${
                      dim === n ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80'
                    }`}
                  >
                    {n}×{n}
                  </button>
                ))}
              </div>
            </div>

            {solverMode === 'equations' ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1">
                  {(['v1', 'v2', 'v3', 'v4', 'i1', 'i2', '+', '-', '/', '(', ')', '='] as const).map(
                    (tok) => (
                      <button
                        key={tok}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          setEqLines((prev) =>
                            prev.map((l, i) => (i === focusedEqIdx ? l + tok : l)),
                          )
                        }
                        className="px-1.5 py-0.5 skewl-tactile-btn skewl-surface-soft text-[10px] font-mono-eng font-bold"
                      >
                        {tok}
                      </button>
                    ),
                  )}
                  <button
                    type="button"
                    onClick={() => setEqLines(Array(4).fill(''))}
                    className="p-1 skewl-tactile-btn skewl-surface text-[10px]"
                    style={{ color: 'var(--accent-terracotta)' }}
                    title="Clear equations"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                {Array.from({ length: dim }, (_, idx) => (
                  <input
                    key={idx}
                    type="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={eqLines[idx] ?? ''}
                    onFocus={() => setFocusedEqIdx(idx)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEqLines((prev) => prev.map((l, i) => (i === idx ? val : l)));
                    }}
                    placeholder={`Eq ${idx + 1}: e.g. v1/6 + (v1-v2)/4 = 3`}
                    className="w-full px-2.5 py-1.5 rounded border skewl-surface-soft font-mono-eng text-[11px] focus:outline-none focus:border-[var(--accent-gold)]"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono-eng">
                  <span className="opacity-75">Supports fractions &amp; complex (e.g. 4+6j):</span>
                  <div className="flex gap-1">
                    {(
                      [
                        ['v', 'v₁..vₙ'],
                        ['i', 'i₁..iₙ'],
                        ['xy', 'x,y..'],
                      ] as const
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setVarPreset(id)}
                        className={`px-1.5 py-0.5 rounded border font-bold ${
                          varPreset === id ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <div
                    className="grid gap-1 items-center text-[10px] font-mono-eng"
                    style={{ gridTemplateColumns: `repeat(${dim}, minmax(48px, 1fr)) 14px minmax(48px, 1fr)` }}
                  >
                    {varNamesPreview.map((vn) => (
                      <div key={vn} className="text-center font-bold opacity-75">
                        {vn}
                      </div>
                    ))}
                    <div />
                    <div className="text-center font-bold" style={{ color: 'var(--accent-gold)' }}>
                      RHS
                    </div>

                    {Array.from({ length: dim }, (_, r) => (
                      <React.Fragment key={r}>
                        {Array.from({ length: dim }, (__, c) => (
                          <input
                            key={`${r}-${c}`}
                            type="text"
                            autoCapitalize="none"
                            value={matrixA[r]?.[c] ?? '0'}
                            onChange={(e) => {
                              const val = e.target.value;
                              setMatrixA((prev) =>
                                prev.map((row, ri) =>
                                  ri === r ? row.map((cell, ci) => (ci === c ? val : cell)) : row,
                                ),
                              );
                            }}
                            className="w-full px-1.5 py-1 rounded border skewl-surface-soft text-center font-mono-eng text-[11px]"
                            style={{ borderColor: 'var(--border-color)' }}
                          />
                        ))}
                        <span className="text-center font-bold">=</span>
                        <input
                          type="text"
                          autoCapitalize="none"
                          value={vectorB[r] ?? '0'}
                          onChange={(e) => {
                            const val = e.target.value;
                            setVectorB((prev) => prev.map((cell, ri) => (ri === r ? val : cell)));
                          }}
                          className="w-full px-1.5 py-1 rounded border skewl-surface-soft text-center font-mono-eng text-[11px]"
                          style={{ borderColor: 'var(--accent-gold)' }}
                        />
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleSolveLinear}
              className="w-full py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Solve {dim}-Variable System</span>
            </button>

            {solverResult && (
              <div
                className="skewl-plaque p-2.5 space-y-1.5"
                style={{
                  borderColor: solverResult.ok ? 'var(--accent)' : 'var(--accent-terracotta)',
                }}
              >
                {!solverResult.ok ? (
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-terracotta)' }}>
                    {solverResult.error}
                  </div>
                ) : (
                  <>
                    <div className="text-[10px] font-mono-eng opacity-75">
                      Click a value to arm Tap-to-Fill, then tap any answer input:
                    </div>
                    <div className="space-y-1">
                      {solverResult.solutions?.map((sol) => {
                        const mainVal = sol.isComplex && complexMode === 'polar' ? sol.magnitude : sol.re;
                        const isArmed =
                          activeScalar === mainVal && activeScalarLabel === sol.varName && calcFocused;
                        return (
                          <div
                            key={sol.varName}
                            className="flex items-center justify-between gap-1.5 p-1.5 rounded border skewl-surface"
                            style={{
                              borderColor: isArmed ? 'var(--accent-gold)' : 'var(--border-subtle)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => armScalarValue(mainVal, sol.varName)}
                              className="flex-1 flex items-center justify-between gap-2 text-left font-mono-eng text-xs font-bold"
                            >
                              <span>{sol.varName} =</span>
                              <span style={{ color: 'var(--accent-gold)' }}>{sol.display}</span>
                            </button>
                            {sol.isComplex && (
                              <button
                                type="button"
                                onClick={() => armScalarValue(sol.angleDeg, `${sol.varName}∠`)}
                                className="px-1.5 py-0.5 rounded border text-[10px] font-mono-eng font-bold skewl-surface-soft"
                                title="Arm angle in degrees for tap-to-fill"
                              >
                                ∠{formatCalcNumber(sol.angleDeg)}°
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setMemory((m) => ({ ...m, M: mainVal }))}
                              className="px-1.5 py-0.5 rounded border text-[10px] font-mono-eng skewl-surface-soft"
                              title="Store in Memory M"
                            >
                              <Plus className="w-2.5 h-2.5 inline" />M
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
