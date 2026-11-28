import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Binary,
  Calculator,
  Check,
  Copy,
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
import { EngText } from './EngText';

interface EngineeringCalculatorProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: 'scientific' | 'programmer';
}

const CALC_STORAGE_KEY = 'skewl_calc_state_v1';

interface HistoryItem {
  expr: string;
  res: CalcEvalResult;
}

type CalcTab = 'scientific' | 'solver' | 'programmer';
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

function isEligibleAnswerInput(el: Element | null): el is HTMLInputElement {
  if (!(el instanceof HTMLInputElement)) return false;
  if (el.disabled || el.readOnly) return false;
  if (!el.closest('main')) return false;
  return el.type === 'number' || el.inputMode === 'decimal' || el.inputMode === 'numeric';
}

function resolveTapFillInput(target: EventTarget | null): HTMLInputElement | null {
  if (!(target instanceof Element)) return null;
  if (isEligibleAnswerInput(target)) return target;
  if (target.closest('button, a, select, textarea')) return null;
  const label = target.closest('label');
  if (label && isEligibleAnswerInput(label.control)) {
    return label.control;
  }
  return null;
}

export const EngineeringCalculator: React.FC<EngineeringCalculatorProps> = ({
  open,
  onClose,
  defaultTab = 'scientific',
}) => {
  const initial = useMemo(() => loadSavedCalcPrefs(), []);
  const [tab, setTab] = useState<CalcTab>(defaultTab);
  const [progWidth, setProgWidth] = useState<8 | 16 | 32>(32);
  const [progVal, setProgVal] = useState<number>(0);
  const [progBText, setProgBText] = useState<string>('0x0F');
  const [progCopied, setProgCopied] = useState<string | null>(null);
  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);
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
  const exprCursorRef = useRef<number | null>(null);
  const calcFocusedRef = useRef(true);
  const tapToFillRef = useRef(tapToFillEnabled);
  const activeScalarRef = useRef<number | null>(activeScalar);
  const pendingTouchFillRef = useRef<{
    input: HTMLInputElement;
    pointerId: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const lastFilledAtRef = useRef<{ input: HTMLInputElement; time: number } | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => dragCleanupRef.current?.(), []);

  useEffect(() => {
    calcFocusedRef.current = calcFocused;
  }, [calcFocused]);
  tapToFillRef.current = tapToFillEnabled;
  activeScalarRef.current = activeScalar;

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

  // Global Tap-to-Fill listener while calculator is open (suppresses mobile soft keyboard on tap-paste)
  useEffect(() => {
    if (!open) return;

    const canTapFillNow = () => {
      const val = activeScalarRef.current;
      return tapToFillRef.current && calcFocusedRef.current && val !== null && Number.isFinite(val);
    };

    const fillInput = (target: HTMLInputElement, opts: { preventKeyboard: boolean }) => {
      const val = activeScalarRef.current;
      if (val === null || !Number.isFinite(val)) return;
      const formatted = formatCalcNumber(val);

      if (opts.preventKeyboard) {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active !== document.body) {
          active.blur();
        }
      }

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

      if (opts.preventKeyboard) {
        lastFilledAtRef.current = { input: target, time: performance.now() };
      }
    };

    const handlePointerDownCapture = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (calcBoxRef.current && target && calcBoxRef.current.contains(target)) {
        calcFocusedRef.current = true;
        setCalcFocused(true);
        pendingTouchFillRef.current = null;
        lastFilledAtRef.current = null;
        return;
      }

      const input = resolveTapFillInput(e.target);
      if (!input || !canTapFillNow()) {
        pendingTouchFillRef.current = null;
        lastFilledAtRef.current = null;
        return;
      }

      if (e.pointerType === 'touch') {
        // Defer fill until touchend so touch-scrolling never accidentally pastes or opens the keyboard
        pendingTouchFillRef.current = {
          input,
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          moved: false,
        };
        return;
      }

      pendingTouchFillRef.current = null;
      e.preventDefault();
      fillInput(input, { preventKeyboard: true });
    };

    const handlePointerMoveCapture = (e: PointerEvent) => {
      const pending = pendingTouchFillRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;
      if (Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > 12) {
        pending.moved = true;
      }
    };

    const handlePointerCancelCapture = (e: PointerEvent) => {
      const pending = pendingTouchFillRef.current;
      if (pending && e.pointerId === pending.pointerId) {
        pendingTouchFillRef.current = null;
      }
    };

    const handleTouchEndCapture = (e: TouchEvent) => {
      const pending = pendingTouchFillRef.current;
      if (!pending) return;
      pendingTouchFillRef.current = null;
      if (pending.moved) return;

      const touch = e.changedTouches?.[0];
      if (touch && Math.hypot(touch.clientX - pending.x, touch.clientY - pending.y) > 12) {
        return;
      }
      if (!canTapFillNow()) return;

      // Cancel synthetic mousedown/click/focus so Android/iOS virtual keyboard never pops up
      e.preventDefault();
      fillInput(pending.input, { preventKeyboard: true });
    };

    const handleMouseDownCapture = (e: MouseEvent) => {
      const input = resolveTapFillInput(e.target);
      if (!input) return;

      if (lastFilledAtRef.current?.input === input && performance.now() - lastFilledAtRef.current.time < 500) {
        e.preventDefault();
        return;
      }

      const pending = pendingTouchFillRef.current;
      if (pending && !pending.moved && pending.input === input && canTapFillNow()) {
        pendingTouchFillRef.current = null;
        e.preventDefault();
        fillInput(input, { preventKeyboard: true });
      }
    };

    const handleClickCapture = (e: MouseEvent) => {
      const input = resolveTapFillInput(e.target);
      if (
        input &&
        lastFilledAtRef.current?.input === input &&
        performance.now() - lastFilledAtRef.current.time < 500
      ) {
        e.preventDefault();
        e.stopPropagation();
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

      if (
        lastFilledAtRef.current?.input === target &&
        performance.now() - lastFilledAtRef.current.time < 500
      ) {
        target.blur();
        return;
      }

      if (!canTapFillNow() || !isEligibleAnswerInput(target)) return;
      fillInput(target, { preventKeyboard: false });
    };

    document.addEventListener('pointerdown', handlePointerDownCapture, true);
    document.addEventListener('pointermove', handlePointerMoveCapture, true);
    document.addEventListener('pointercancel', handlePointerCancelCapture, true);
    document.addEventListener('touchend', handleTouchEndCapture, { capture: true, passive: false });
    document.addEventListener('mousedown', handleMouseDownCapture, true);
    document.addEventListener('click', handleClickCapture, true);
    document.addEventListener('focusin', handleFocusInCapture, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDownCapture, true);
      document.removeEventListener('pointermove', handlePointerMoveCapture, true);
      document.removeEventListener('pointercancel', handlePointerCancelCapture, true);
      document.removeEventListener('touchend', handleTouchEndCapture, true);
      document.removeEventListener('mousedown', handleMouseDownCapture, true);
      document.removeEventListener('click', handleClickCapture, true);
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
    const isInputFocused = Boolean(input && document.activeElement === input);
    if (!input) {
      setExpr((prev) => prev + token);
      return;
    }
    const start = isInputFocused ? input.selectionStart ?? expr.length : exprCursorRef.current ?? expr.length;
    const end = isInputFocused ? input.selectionEnd ?? start : start;
    const next = expr.slice(0, start) + token + expr.slice(end);
    const nextPos = Math.max(0, start + token.length - cursorOffsetBack);
    exprCursorRef.current = nextPos;
    setExpr(next);
    if (isInputFocused) {
      requestAnimationFrame(() => {
        if (document.activeElement === input) {
          input.setSelectionRange(nextPos, nextPos);
        }
      });
    }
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
          <button
            type="button"
            onClick={() => setTab('programmer')}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-bold ${
              tab === 'programmer' ? 'skewl-accent-bg text-white' : 'opacity-75'
            }`}
          >
            <Binary className="w-3 h-3" />
            <span>Prog</span>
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
                onChange={(e) => {
                  setExpr(e.target.value);
                  exprCursorRef.current = e.target.selectionStart;
                }}
                onSelect={(e) => {
                  exprCursorRef.current = e.currentTarget.selectionStart;
                }}
                onClick={(e) => {
                  exprCursorRef.current = e.currentTarget.selectionStart;
                }}
                onKeyUp={(e) => {
                  exprCursorRef.current = e.currentTarget.selectionStart;
                }}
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
                      const isInputFocused = Boolean(input && document.activeElement === input);
                      if (!input) {
                        setExpr((s) => s.slice(0, -1));
                        return;
                      }
                      const start = isInputFocused
                        ? input.selectionStart ?? expr.length
                        : exprCursorRef.current ?? expr.length;
                      const end = isInputFocused ? input.selectionEnd ?? start : start;
                      if (start !== end) {
                        exprCursorRef.current = start;
                        setExpr(expr.slice(0, start) + expr.slice(end));
                        if (isInputFocused) {
                          requestAnimationFrame(() => {
                            if (document.activeElement === input) {
                              input.setSelectionRange(start, start);
                            }
                          });
                        }
                      } else if (start > 0) {
                        const nextPos = start - 1;
                        exprCursorRef.current = nextPos;
                        setExpr(expr.slice(0, nextPos) + expr.slice(start));
                        if (isInputFocused) {
                          requestAnimationFrame(() => {
                            if (document.activeElement === input) {
                              input.setSelectionRange(nextPos, nextPos);
                            }
                          });
                        }
                      }
                    },
                  ],
                  [
                    'AC',
                    () => {
                      exprCursorRef.current = null;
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
                        exprCursorRef.current = null;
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
        ) : tab === 'solver' ? (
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
                        <EngText text={vn} />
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
                              <span>
                                <EngText text={sol.varName} /> =
                              </span>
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
        ) : null}

        {tab === 'programmer' && (() => {
          const widthMask = progWidth === 8 ? 0xff : progWidth === 16 ? 0xffff : 0xffffffff;
          const masked = (progVal >>> 0) & widthMask;
          const uVal = masked >>> 0;
          const signBit = progWidth === 32 ? 0x80000000 : 1 << (progWidth - 1);
          const sVal =
            progWidth === 32
              ? masked | 0
              : (masked & signBit) !== 0
                ? masked - (1 << progWidth)
                : masked;
          const hexDigits = progWidth / 4;
          const hexStr = `0x${uVal.toString(16).toUpperCase().padStart(hexDigits, '0')}`;
          const binRaw = uVal.toString(2).padStart(progWidth, '0');
          const binGrouped = binRaw.match(/.{1,4}/g)?.join(' ') ?? binRaw;
          const parseProgInput = (raw: string): number | null => {
            const s = raw.trim().replace(/[_\s]/g, '');
            if (!s) return 0;
            if (/^-?0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16) >>> 0;
            if (/^0b[01]+$/i.test(s)) return parseInt(s.slice(2), 2) >>> 0;
            if (/^-?\d+$/.test(s)) return Number(s) >>> 0;
            if (/^[0-9a-f]+$/i.test(s) && /[a-f]/i.test(s)) return parseInt(s, 16) >>> 0;
            return null;
          };
          const bVal = (parseProgInput(progBText) ?? 0) & widthMask;
          const applyVal = (next: number) => {
            const out = (next >>> 0) & widthMask;
            setProgVal(out);
            armScalarValue(out >>> 0, 'Prog');
          };
          const copyText = (lbl: string, text: string) => {
            navigator.clipboard?.writeText(text).catch(() => {});
            setProgCopied(lbl);
            setTimeout(() => setProgCopied(null), 1200);
          };
          return (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5 skewl-plaque p-0.5 text-[10px] font-mono font-bold">
                  {([8, 16, 32] as const).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => {
                        setProgWidth(w);
                        const wMask = w === 8 ? 0xff : w === 16 ? 0xffff : 0xffffffff;
                        setProgVal((v) => (v >>> 0) & wMask);
                      }}
                      className={`px-2 py-0.5 rounded ${
                        progWidth === w ? 'skewl-accent-bg text-white' : 'opacity-75'
                      }`}
                    >
                      {w}-bit
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => applyVal(0)}
                  className="px-2 py-0.5 skewl-tactile-btn skewl-surface-soft text-[10px] font-bold"
                >
                  Clear (0)
                </button>
              </div>

              <div className="skewl-plaque p-2 space-y-1.5 text-[11px] font-mono">
                <div className="flex items-center justify-between gap-2">
                  <span className="opacity-70 font-bold w-10">HEX</span>
                  <input
                    type="text"
                    value={hexStr}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/^0x/i, '').replace(/[^0-9a-f]/gi, '');
                      applyVal(clean ? parseInt(clean, 16) : 0);
                    }}
                    className="flex-1 px-1.5 py-0.5 rounded border skewl-surface font-bold"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                  <button
                    type="button"
                    onClick={() => copyText('HEX', hexStr)}
                    className="px-1.5 py-0.5 skewl-tactile-btn skewl-surface-soft text-[10px]"
                    title="Copy hex"
                  >
                    {progCopied === 'HEX' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <div className="text-[9px] opacity-65 uppercase">Unsigned DEC</div>
                    <input
                      type="text"
                      value={String(uVal >>> 0)}
                      onChange={(e) => {
                        const n = Number(e.target.value.trim());
                        if (Number.isFinite(n)) applyVal(Math.trunc(n));
                      }}
                      className="w-full px-1.5 py-0.5 rounded border skewl-surface font-bold"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div>
                    <div className="text-[9px] opacity-65 uppercase">Signed (2&apos;s comp)</div>
                    <input
                      type="text"
                      value={String(sVal)}
                      onChange={(e) => {
                        const n = Number(e.target.value.trim());
                        if (Number.isFinite(n)) applyVal(Math.trunc(n));
                      }}
                      className="w-full px-1.5 py-0.5 rounded border skewl-surface font-bold"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="opacity-70 font-bold">OCT</span>
                  <span className="font-bold">0{uVal.toString(8)}</span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => armScalarValue(uVal >>> 0, 'U-Dec')}
                      className="px-1.5 py-0.5 rounded border skewl-surface-soft font-bold"
                      title="Arm unsigned value for Tap-to-Fill"
                    >
                      Arm {uVal >>> 0}
                    </button>
                    <button
                      type="button"
                      onClick={() => armScalarValue(sVal, 'S-Dec')}
                      className="px-1.5 py-0.5 rounded border skewl-surface-soft font-bold"
                      title="Arm signed value for Tap-to-Fill"
                    >
                      Arm {sVal}
                    </button>
                  </div>
                </div>
              </div>

              <div className="skewl-surface-soft rounded-lg border p-2 space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="opacity-70 font-bold">BIN (click bit to toggle)</span>
                  <button
                    type="button"
                    onClick={() => copyText('BIN', `0b${binRaw}`)}
                    className="px-1.5 py-0.5 skewl-tactile-btn skewl-surface text-[10px]"
                  >
                    {progCopied === 'BIN' ? 'Copied' : 'Copy 0b'}
                  </button>
                </div>
                <div className="text-[10px] font-mono break-all leading-relaxed opacity-85">
                  {binGrouped}
                </div>
                <div className="grid grid-cols-8 gap-0.5">
                  {Array.from({ length: progWidth }, (_, idx) => {
                    const bit = progWidth - 1 - idx;
                    const set = ((uVal >>> bit) & 1) === 1;
                    return (
                      <button
                        key={bit}
                        type="button"
                        onClick={() => applyVal((uVal ^ (1 << bit)) >>> 0)}
                        className={`py-0.5 rounded border text-[9px] font-mono font-bold ${
                          set ? 'skewl-accent-bg text-white border-transparent' : 'skewl-surface opacity-75'
                        }`}
                        title={`Toggle bit ${bit}`}
                      >
                        {bit}:{set ? 1 : 0}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="skewl-plaque p-2 space-y-1.5 text-[10px] font-mono">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold opacity-75">Operand B:</span>
                  <input
                    type="text"
                    value={progBText}
                    onChange={(e) => setProgBText(e.target.value)}
                    placeholder="0x0F or 3"
                    className="flex-1 px-1.5 py-0.5 rounded border skewl-surface font-bold"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                  <span className="opacity-65">= 0x{(bVal >>> 0).toString(16).toUpperCase()}</span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  <button type="button" onClick={() => applyVal(uVal & bVal)} className="py-1 skewl-tactile-btn skewl-surface font-bold">A &amp; B</button>
                  <button type="button" onClick={() => applyVal(uVal | bVal)} className="py-1 skewl-tactile-btn skewl-surface font-bold">A | B</button>
                  <button type="button" onClick={() => applyVal(uVal ^ bVal)} className="py-1 skewl-tactile-btn skewl-surface font-bold">A ^ B</button>
                  <button type="button" onClick={() => applyVal(~uVal)} className="py-1 skewl-tactile-btn skewl-surface font-bold">~A</button>
                  <button type="button" onClick={() => applyVal(uVal << (bVal & 31))} className="py-1 skewl-tactile-btn skewl-surface font-bold">A &lt;&lt; B</button>
                  <button type="button" onClick={() => applyVal(uVal >>> (bVal & 31))} className="py-1 skewl-tactile-btn skewl-surface font-bold">LSR &gt;&gt;</button>
                  <button type="button" onClick={() => applyVal(sVal >> (bVal & 31))} className="py-1 skewl-tactile-btn skewl-surface font-bold">ASR &gt;&gt;</button>
                  <button type="button" onClick={() => applyVal((-sVal) >>> 0)} className="py-1 skewl-tactile-btn skewl-surface font-bold">2&apos;s (-A)</button>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
