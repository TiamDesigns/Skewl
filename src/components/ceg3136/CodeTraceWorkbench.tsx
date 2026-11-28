import React, { useEffect, useState } from 'react';
import {
  Binary,
  Camera,
  Code2,
  Cpu,
  Download,
  HardDrive,
  Lock,
  Play,
  RotateCcw,
  StepForward,
  Trash2,
} from 'lucide-react';
import { simulateArmCode } from '../../engine/ceg3136/armSimulator';
import { formatHex32, formatHex8, parseNumericToken } from '../../engine/ceg3136/curriculum';
import type { ActiveCodeContextData, ArmFlags, ArmTraceStep } from '../../engine/ceg3136/types';

interface CodeTraceWorkbenchProps {
  activeCode?: ActiveCodeContextData | null;
}

type WorkbenchTab = 'tracer' | 'bitfield' | 'memory';

interface TraceSnapshotRow {
  id: number;
  label: string;
  regs: Record<string, number>;
  flags: ArmFlags;
}

const TRACE_REGS = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R13', 'R14', 'R15'] as const;

function makeInitialRegs(seed?: Record<string, number>): Record<string, number> {
  const base: Record<string, number> = {};
  for (let i = 0; i <= 15; i++) base[`R${i}`] = 0;
  base.R13 = 0x20000200;
  base.R14 = 0xfffffffe;
  base.R15 = 0x08000000;
  if (seed) {
    for (const [k, v] of Object.entries(seed)) {
      base[k.toUpperCase()] = v >>> 0;
    }
  }
  return base;
}

function makeInitialMemBytes(
  baseAddr: number,
  seed?: Array<{ address: number; value: number }>,
): Record<number, number> {
  const m: Record<number, number> = {};
  for (let i = 0; i < 24; i++) m[(baseAddr + i) >>> 0] = 0;
  if (seed) {
    for (const entry of seed) {
      m[entry.address >>> 0] = entry.value & 0xff;
    }
  }
  return m;
}

export const CodeTraceWorkbench: React.FC<CodeTraceWorkbenchProps> = ({ activeCode }) => {
  const [tab, setTab] = useState<WorkbenchTab>('tracer');

  // --- Tab 1: Code & Regs Tracer ---
  const [codeLang, setCodeLang] = useState<'arm' | 'c'>('arm');
  const [codeText, setCodeText] = useState<string>(
    `MOV  R3, #0\nMOV  R0, #10\nADD  R0, R0, #5\nCMP  R0, #12`,
  );
  const [activeLine, setActiveLine] = useState<number>(1);
  const [regs, setRegs] = useState<Record<string, number>>(() => makeInitialRegs());
  const [flags, setFlags] = useState<ArmFlags>({ N: 0, Z: 0, C: 0, V: 0 });
  const [simSteps, setSimSteps] = useState<ArmTraceStep[]>([]);
  const [simStepIdx, setSimStepIdx] = useState<number>(-1);
  const [simError, setSimError] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<TraceSnapshotRow[]>([]);
  const [editingReg, setEditingReg] = useState<string | null>(null);
  const [editingRegVal, setEditingRegVal] = useState('');

  // --- Tab 2: 32-Bit Bitfield & Number Formats ---
  const [bitVal, setBitVal] = useState<number>(0x00000000);
  const [maskVal, setMaskVal] = useState<number>(0x00000007);
  const [qIntBits, setQIntBits] = useState<number>(5);
  const [qFracBits, setQFracBits] = useState<number>(10);
  const [qSigned, setQSiged] = useState<boolean>(true);
  const [shiftAmt, setShiftAmt] = useState<number>(0);

  // --- Tab 3: Memory & Full-Descending Stack ---
  const [memBaseAddr, setMemBaseAddr] = useState<number>(0x20000000);
  const [memBytes, setMemBytes] = useState<Record<number, number>>(() =>
    makeInitialMemBytes(0x20000000),
  );
  const [endian, setEndian] = useState<'little' | 'big'>('little');
  const [stackSp, setStackSp] = useState<number>(0x20000200);
  const [stackWords, setStackWords] = useState<Array<{ addr: number; val: number; label?: string }>>([]);
  const [pushInput, setPushInput] = useState<string>('0x12345678');

  const canAutoStep = activeCode ? activeCode.allowAutoStep : true;

  // Reset cached sim steps when code text changes
  useEffect(() => {
    setSimSteps([]);
    setSimStepIdx(-1);
    setSimError(null);
  }, [codeText]);

  const handleImportProblem = () => {
    if (!activeCode) return;
    setCodeLang(activeCode.language);
    setCodeText(activeCode.code);
    setRegs(makeInitialRegs(activeCode.initialRegs));
    setFlags({ N: 0, Z: 0, C: 0, V: 0 });
    setActiveLine(1);
    setSnapshots([]);
    setSimSteps([]);
    setSimStepIdx(-1);
    setSimError(null);
    if (activeCode.endianness) setEndian(activeCode.endianness);
    if (activeCode.initialMemory && activeCode.initialMemory.length > 0) {
      const minAddr = Math.min(...activeCode.initialMemory.map((e) => e.address));
      setMemBaseAddr(minAddr);
      setMemBytes(makeInitialMemBytes(minAddr, activeCode.initialMemory));
    }
  };

  const ensureSimulatedSteps = (): ArmTraceStep[] | null => {
    if (simSteps.length > 0) return simSteps;
    const sim = simulateArmCode(codeText, {
      initialRegs: regs,
      initialFlags: flags,
      initialMemory: memBytes,
      endianness: endian,
    });
    if (!sim.ok) {
      setSimError(sim.error ?? 'Unable to trace assembly');
      return null;
    }
    setSimError(null);
    setSimSteps(sim.steps);
    return sim.steps;
  };

  const handleStepArm = () => {
    if (!canAutoStep || codeLang !== 'arm') return;
    const steps = ensureSimulatedSteps();
    if (!steps || steps.length === 0) return;
    const nextIdx = Math.min(steps.length - 1, simStepIdx + 1);
    const st = steps[nextIdx];
    setSimStepIdx(nextIdx);
    setActiveLine(st.lineNumber);
    setRegs({ ...st.regs });
    setFlags({ ...st.flags });
  };

  const handleRunArm = () => {
    if (!canAutoStep || codeLang !== 'arm') return;
    const sim = simulateArmCode(codeText, {
      initialRegs: regs,
      initialFlags: flags,
      initialMemory: memBytes,
      endianness: endian,
    });
    if (!sim.ok) {
      setSimError(sim.error ?? 'Assembly error');
      return;
    }
    setSimError(null);
    setSimSteps(sim.steps);
    setSimStepIdx(sim.steps.length - 1);
    if (sim.steps.length > 0) {
      setActiveLine(sim.steps[sim.steps.length - 1].lineNumber);
    }
    setRegs({ ...sim.regs });
    setFlags({ ...sim.flags });
    setMemBytes((prev) => ({ ...prev, ...sim.memory }));
  };

  const handleResetTracer = () => {
    setRegs(makeInitialRegs(activeCode?.initialRegs));
    setFlags({ N: 0, Z: 0, C: 0, V: 0 });
    setActiveLine(1);
    setSimSteps([]);
    setSimStepIdx(-1);
    setSimError(null);
  };

  const handleAddSnapshot = () => {
    setSnapshots((prev) => [
      ...prev,
      {
        id: Date.now() + prev.length,
        label: `L${activeLine}`,
        regs: { ...regs },
        flags: { ...flags },
      },
    ]);
  };

  const codeLines = codeText.split(/\r?\n/);

  // IEEE 754 Live Decoder for bitVal
  const ieeeSign = (bitVal >>> 31) & 1;
  const ieeeExpRaw = (bitVal >>> 23) & 0xff;
  const ieeeFracRaw = bitVal & 0x7fffff;
  const ieeeFloatView = (() => {
    const buf = new ArrayBuffer(4);
    const dv = new DataView(buf);
    dv.setUint32(0, bitVal >>> 0, false);
    const f = dv.getFloat32(0, false);
    if (Number.isNaN(f)) return 'NaN';
    if (!Number.isFinite(f)) return f > 0 ? '+Infinity' : '-Infinity';
    return String(Number(f.toPrecision(7)));
  })();

  // Q-format Live Decoder for lower (1+m+n) or (m+n) bits of bitVal
  const qTotalBits = Math.min(32, Math.max(1, (qSigned ? 1 : 0) + qIntBits + qFracBits));
  const qMask = qTotalBits === 32 ? 0xffffffff : ((1 << qTotalBits) - 1) >>> 0;
  const qRaw = (bitVal >>> 0) & qMask;
  const qSignedVal =
    qSigned && qTotalBits < 32 && (qRaw & (1 << (qTotalBits - 1))) !== 0
      ? qRaw - (1 << qTotalBits)
      : qSigned && qTotalBits === 32
        ? qRaw | 0
        : qRaw;
  const qFloatDecoded = qSignedVal / Math.pow(2, qFracBits);

  const handlePushStack = () => {
    const parsed = parseNumericToken(pushInput);
    const val = (parsed ?? 0) >>> 0;
    const nextSp = (stackSp - 4) >>> 0;
    setStackSp(nextSp);
    setStackWords((prev) => [{ addr: nextSp, val }, ...prev]);
  };

  const handlePopStack = () => {
    if (stackWords.length === 0) return;
    setStackSp((stackSp + 4) >>> 0);
    setStackWords((prev) => prev.slice(1));
  };

  return (
    <div className="flex flex-col h-full min-h-0 text-xs overflow-hidden">
      {/* Workbench Header Tabs */}
      <div
        className="px-2.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-1.5 shrink-0 skewl-surface-soft"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1 skewl-plaque p-0.5">
          {(
            [
              ['tracer', 'Code & Regs', Code2],
              ['bitfield', 'Bitfield / Q / f32', Binary],
              ['memory', 'Mem & Stack', HardDrive],
            ] as const
          ).map(([id, lbl, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-bold ${
                tab === id ? 'skewl-accent-bg text-white' : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{lbl}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={!activeCode}
          onClick={handleImportProblem}
          className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[10px] font-bold disabled:opacity-40"
          style={activeCode ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
          title="Load the active question's code & initial state into the trace workbench"
        >
          <Download className="w-3 h-3" />
          <span>Load Problem</span>
        </button>
      </div>

      {/* Workbench Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5">
        {tab === 'tracer' && (
          <>
            {/* Code Controls */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                {(['arm', 'c'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setCodeLang(lang)}
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono-eng font-bold uppercase ${
                      codeLang === lang ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                    }`}
                  >
                    {lang === 'arm' ? 'ARM T32' : 'C Trace'}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {codeLang === 'arm' && canAutoStep ? (
                  <>
                    <button
                      type="button"
                      onClick={handleStepArm}
                      className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[10px] font-bold"
                      style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                    >
                      <StepForward className="w-3 h-3" />
                      <span>Step</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleRunArm}
                      className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-accent-bg text-white text-[10px] font-bold"
                    >
                      <Play className="w-3 h-3" />
                      <span>Run</span>
                    </button>
                  </>
                ) : (
                  !canAutoStep && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono-eng"
                      style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                      title="Auto-stepping is disabled during Closed-Book Exams; click lines and log snapshots manually."
                    >
                      <Lock className="w-2.5 h-2.5" />
                      <span>Manual Trace Only</span>
                    </span>
                  )
                )}
                <button
                  type="button"
                  onClick={handleAddSnapshot}
                  className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[10px] font-bold"
                  style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                >
                  <Camera className="w-3 h-3" />
                  <span>+ Snapshot</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetTracer}
                  className="p-1 skewl-tactile-btn skewl-surface"
                  title="Reset registers and PC"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>

            {simError && (
              <div
                className="p-2 rounded border text-[11px] font-mono-eng"
                style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
              >
                {simError}
              </div>
            )}

            {/* Clickable PC Line Tracker + Editable Code */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="skewl-plaque p-1.5 max-h-40 overflow-y-auto font-mono-eng text-[11px]">
                <div className="text-[9px] uppercase opacity-70 px-1 mb-1">
                  Click line to move PC marker (Line {activeLine})
                </div>
                {codeLines.map((ln, idx) => {
                  const lno = idx + 1;
                  const isCur = activeLine === lno;
                  return (
                    <button
                      key={lno}
                      type="button"
                      onClick={() => setActiveLine(lno)}
                      className="w-full text-left px-1.5 py-0.5 rounded flex items-center gap-2 truncate"
                      style={
                        isCur
                          ? { backgroundColor: 'rgba(212, 163, 89, 0.22)', color: 'var(--accent-gold)' }
                          : undefined
                      }
                    >
                      <span className="w-4 opacity-50 shrink-0 text-right">{lno}</span>
                      <span className="truncate">{ln || ' '}</span>
                    </button>
                  );
                })}
              </div>

              <textarea
                rows={6}
                value={codeText}
                onChange={(e) => setCodeText(e.target.value)}
                spellCheck={false}
                placeholder="Paste ARM T32 assembly or C code to trace..."
                className="w-full p-2 rounded border skewl-surface font-mono-eng text-[11px] focus:outline-none focus:border-[var(--accent-gold)]"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </div>

            {/* NZCV Flags + Editable Register Grid */}
            <div className="skewl-plaque p-2 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono-eng uppercase font-bold opacity-75">
                  Registers (click to edit) &amp; xPSR Flags
                </span>
                <div className="flex items-center gap-1">
                  {(['N', 'Z', 'C', 'V'] as const).map((fKey) => (
                    <button
                      key={fKey}
                      type="button"
                      onClick={() => setFlags((f) => ({ ...f, [fKey]: f[fKey] ? 0 : 1 }))}
                      className="px-2 py-0.5 rounded border font-mono-eng text-[10px] font-bold"
                      style={
                        flags[fKey]
                          ? {
                              backgroundColor: 'var(--accent)',
                              borderColor: 'var(--accent)',
                              color: '#fff',
                            }
                          : { borderColor: 'var(--border-color)' }
                      }
                    >
                      {fKey}={flags[fKey]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1 font-mono-eng text-[10px] tabular-nums">
                {TRACE_REGS.map((rName) => {
                  const val = regs[rName] ?? 0;
                  const label =
                    rName === 'R13' ? 'SP' : rName === 'R14' ? 'LR' : rName === 'R15' ? 'PC' : rName;
                  const isEditing = editingReg === rName;
                  return (
                    <div
                      key={rName}
                      className="px-1.5 py-1 rounded border skewl-surface flex items-center justify-between gap-1"
                      style={{ borderColor: 'var(--border-subtle)' }}
                      title={`${label} = ${val | 0} (signed) / ${val >>> 0} (unsigned)`}
                    >
                      <span className="font-bold opacity-75">{label}</span>
                      {isEditing ? (
                        <input
                          autoFocus
                          type="text"
                          value={editingRegVal}
                          onChange={(e) => setEditingRegVal(e.target.value)}
                          onBlur={() => {
                            const parsed = parseNumericToken(editingRegVal);
                            if (parsed !== null) {
                              setRegs((prev) => ({ ...prev, [rName]: parsed >>> 0 }));
                            }
                            setEditingReg(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                          }}
                          className="w-20 px-1 rounded border skewl-surface-soft text-right"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingReg(rName);
                            setEditingRegVal(formatHex32(val));
                          }}
                          className="font-bold hover:underline"
                          style={{ color: 'var(--accent-gold)' }}
                        >
                          {formatHex32(val)}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Trace Snapshot Table */}
            {snapshots.length > 0 && (
              <div className="skewl-plaque p-2 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono-eng uppercase font-bold opacity-75">
                  <span>Trace Log ({snapshots.length})</span>
                  <button
                    type="button"
                    onClick={() => setSnapshots([])}
                    className="inline-flex items-center gap-1 hover:opacity-100"
                    style={{ color: 'var(--accent-terracotta)' }}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>
                <div className="overflow-x-auto max-h-32">
                  <table className="w-full text-left font-mono-eng text-[10px] border-collapse tabular-nums">
                    <thead>
                      <tr className="border-b opacity-70" style={{ borderColor: 'var(--border-subtle)' }}>
                        <th className="py-1 pr-2">Step</th>
                        <th className="py-1 pr-2">R0</th>
                        <th className="py-1 pr-2">R1</th>
                        <th className="py-1 pr-2">R2</th>
                        <th className="py-1 pr-2">R3</th>
                        <th className="py-1 pr-2">R4</th>
                        <th className="py-1">NZCV</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshots.map((row) => (
                        <tr key={row.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                          <td className="py-1 pr-2 font-bold">{row.label}</td>
                          <td className="py-1 pr-2">{formatHex32(row.regs.R0)}</td>
                          <td className="py-1 pr-2">{formatHex32(row.regs.R1)}</td>
                          <td className="py-1 pr-2">{formatHex32(row.regs.R2)}</td>
                          <td className="py-1 pr-2">{formatHex32(row.regs.R3)}</td>
                          <td className="py-1 pr-2">{formatHex32(row.regs.R4)}</td>
                          <td className="py-1 font-bold" style={{ color: 'var(--accent)' }}>
                            {row.flags.N}{row.flags.Z}{row.flags.C}{row.flags.V}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}

        {tab === 'bitfield' && (
          <div className="space-y-2.5">
            {/* Clickable 32-Bit Grid */}
            <div className="skewl-plaque p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono-eng font-bold uppercase opacity-75">
                  32-Bit Word Inspector (tap bits to flip)
                </span>
                <div className="flex items-center gap-2 font-mono-eng text-[11px]">
                  <span>Hex: <strong style={{ color: 'var(--accent-gold)' }}>{formatHex32(bitVal)}</strong></span>
                  <span>Int: <strong>{bitVal | 0}</strong></span>
                  <span>UInt: <strong>{bitVal >>> 0}</strong></span>
                </div>
              </div>

              <div className="grid grid-cols-8 gap-1 font-mono-eng text-[10px] tabular-nums">
                {Array.from({ length: 32 }, (_, idx) => {
                  const bit = 31 - idx;
                  const on = ((bitVal >>> bit) & 1) === 1;
                  return (
                    <button
                      key={bit}
                      type="button"
                      onClick={() => setBitVal((v) => (v ^ (1 << bit)) >>> 0)}
                      className="py-1 rounded border flex flex-col items-center leading-tight"
                      style={
                        on
                          ? {
                              backgroundColor: 'var(--accent)',
                              borderColor: 'var(--accent)',
                              color: '#fff',
                            }
                          : { borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }
                      }
                    >
                      <span className="text-[8px] opacity-70">{bit}</span>
                      <span className="font-bold">{on ? '1' : '0'}</span>
                    </button>
                  );
                })}
              </div>

              {/* Direct Input & Bitwise Mask Sandbox */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] font-mono-eng opacity-75 mb-0.5">
                    Data (hex / dec / 0b)
                  </label>
                  <input
                    type="text"
                    value={formatHex32(bitVal)}
                    onChange={(e) => {
                      const p = parseNumericToken(e.target.value);
                      if (p !== null) setBitVal(p >>> 0);
                    }}
                    className="w-full px-2 py-1 rounded border skewl-surface font-mono-eng text-xs"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono-eng opacity-75 mb-0.5">
                    Mask &lt;&lt; {shiftAmt} (hex / 0b)
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={formatHex32(maskVal)}
                      onChange={(e) => {
                        const p = parseNumericToken(e.target.value);
                        if (p !== null) setMaskVal(p >>> 0);
                      }}
                      className="flex-1 px-2 py-1 rounded border skewl-surface font-mono-eng text-xs"
                      style={{ borderColor: 'var(--border-color)' }}
                    />
                    <input
                      type="number"
                      min={0}
                      max={31}
                      value={shiftAmt}
                      onChange={(e) => setShiftAmt(Math.max(0, Math.min(31, Number(e.target.value) || 0)))}
                      className="w-14 px-1.5 py-1 rounded border skewl-surface font-mono-eng text-xs"
                      style={{ borderColor: 'var(--border-color)' }}
                      title="Shift amount"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 text-[10px] font-mono-eng font-bold">
                <button
                  type="button"
                  onClick={() => setBitVal((v) => (v | (maskVal << shiftAmt)) >>> 0)}
                  className="px-2 py-1 skewl-tactile-btn skewl-surface"
                >
                  Data |= (Mask &lt;&lt; {shiftAmt})
                </button>
                <button
                  type="button"
                  onClick={() => setBitVal((v) => (v & ~(maskVal << shiftAmt)) >>> 0)}
                  className="px-2 py-1 skewl-tactile-btn skewl-surface"
                >
                  Data &amp;= ~(Mask &lt;&lt; {shiftAmt})
                </button>
                <button
                  type="button"
                  onClick={() => setBitVal((v) => (v ^ (maskVal << shiftAmt)) >>> 0)}
                  className="px-2 py-1 skewl-tactile-btn skewl-surface"
                >
                  Data ^= Mask
                </button>
                <button
                  type="button"
                  onClick={() => setBitVal((v) => ((v >>> shiftAmt) & maskVal) >>> 0)}
                  className="px-2 py-1 skewl-tactile-btn skewl-surface"
                >
                  (Data &gt;&gt; {shiftAmt}) &amp; Mask
                </button>
                <button
                  type="button"
                  onClick={() => setBitVal((v) => ((~v) + 1) >>> 0)}
                  className="px-2 py-1 skewl-tactile-btn skewl-surface"
                >
                  2&apos;s Comp (-x)
                </button>
              </div>
            </div>

            {/* Live Q-Format & IEEE 754 Decoders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="skewl-plaque p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-mono-eng font-bold uppercase">
                  <span>Fixed-Point Decoder</span>
                  <button
                    type="button"
                    onClick={() => setQSiged((s) => !s)}
                    className="px-1.5 py-0.5 rounded border skewl-surface"
                  >
                    {qSigned ? `Q${qIntBits}.${qFracBits}` : `UQ${qIntBits}.${qFracBits}`}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-mono-eng">
                  <span>m:</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={qIntBits}
                    onChange={(e) => setQIntBits(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
                    className="w-12 px-1 py-0.5 rounded border skewl-surface"
                  />
                  <span>n:</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={qFracBits}
                    onChange={(e) => setQFracBits(Math.max(0, Math.min(24, Number(e.target.value) || 0)))}
                    className="w-12 px-1 py-0.5 rounded border skewl-surface"
                  />
                  <span className="opacity-75">({qTotalBits}b)</span>
                </div>
                <div className="font-mono-eng text-xs font-bold" style={{ color: 'var(--accent-gold)' }}>
                  Value = {Number(qFloatDecoded.toPrecision(7))}
                </div>
              </div>

              <div className="skewl-plaque p-2.5 space-y-1 font-mono-eng">
                <div className="text-[10px] font-bold uppercase opacity-75">IEEE 754 Single-Precision</div>
                <div className="text-[11px] flex flex-wrap gap-2">
                  <span>S: <strong>{ieeeSign}</strong></span>
                  <span>Exp: <strong>{ieeeExpRaw}</strong> ({ieeeExpRaw - 127})</span>
                  <span>Frac: <strong>0x{ieeeFracRaw.toString(16).toUpperCase()}</strong></span>
                </div>
                <div className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                  float = {ieeeFloatView}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'memory' && (
          <div className="space-y-2.5">
            {/* Endianness & Byte Memory Table */}
            <div className="skewl-plaque p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-eng">
                  <span className="font-bold uppercase">Base:</span>
                  <input
                    type="text"
                    value={formatHex32(memBaseAddr)}
                    onChange={(e) => {
                      const p = parseNumericToken(e.target.value);
                      if (p !== null) {
                        const aligned = (p >>> 0) & ~0x3;
                        setMemBaseAddr(aligned);
                        setMemBytes(makeInitialMemBytes(aligned));
                      }
                    }}
                    className="w-24 px-1.5 py-0.5 rounded border skewl-surface font-bold"
                  />
                </div>

                <div className="flex items-center gap-1">
                  {(['little', 'big'] as const).map((ed) => (
                    <button
                      key={ed}
                      type="button"
                      onClick={() => setEndian(ed)}
                      className={`px-2 py-0.5 rounded border text-[10px] font-mono-eng font-bold ${
                        endian === ed ? 'skewl-accent-bg text-white' : 'skewl-surface-soft'
                      }`}
                    >
                      {ed === 'little' ? 'Little-Endian' : 'Big-Endian'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1 font-mono-eng text-[10px] tabular-nums">
                {[0, 4, 8, 12].map((off) => {
                  const rowAddr = (memBaseAddr + off) >>> 0;
                  const b = [0, 1, 2, 3].map((i) => memBytes[(rowAddr + i) >>> 0] ?? 0);
                  const word =
                    endian === 'little'
                      ? (b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) >>> 0
                      : ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
                  return (
                    <div
                      key={rowAddr}
                      className="flex flex-wrap items-center justify-between gap-1.5 p-1.5 rounded border skewl-surface"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="opacity-75 font-bold">{formatHex32(rowAddr)}:</span>
                      <div className="flex items-center gap-1">
                        {[0, 1, 2, 3].map((i) => {
                          const addr = (rowAddr + i) >>> 0;
                          return (
                            <input
                              key={addr}
                              type="text"
                              maxLength={4}
                              value={formatHex8(b[i]).slice(2)}
                              onChange={(e) => {
                                const v = parseInt(e.target.value.replace(/[^0-9a-f]/gi, ''), 16);
                                setMemBytes((prev) => ({
                                  ...prev,
                                  [addr]: Number.isFinite(v) ? v & 0xff : 0,
                                }));
                              }}
                              className="w-7 px-1 py-0.5 text-center rounded border skewl-surface-soft font-bold"
                              title={`Byte at ${formatHex32(addr)}`}
                            />
                          );
                        })}
                      </div>
                      <span className="font-bold" style={{ color: 'var(--accent-gold)' }}>
                        Word = {formatHex32(word)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Full Descending Stack Simulator */}
            <div className="skewl-plaque p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-mono-eng font-bold">
                  <Cpu className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Full Descending Stack · SP = {formatHex32(stackSp)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={pushInput}
                    onChange={(e) => setPushInput(e.target.value)}
                    className="w-24 px-1.5 py-0.5 rounded border skewl-surface font-mono-eng text-[10px]"
                  />
                  <button
                    type="button"
                    onClick={handlePushStack}
                    className="px-2 py-0.5 skewl-tactile-btn skewl-accent-bg text-white text-[10px] font-bold"
                  >
                    PUSH
                  </button>
                  <button
                    type="button"
                    disabled={stackWords.length === 0}
                    onClick={handlePopStack}
                    className="px-2 py-0.5 skewl-tactile-btn skewl-surface text-[10px] font-bold disabled:opacity-40"
                  >
                    POP
                  </button>
                </div>
              </div>

              {stackWords.length === 0 ? (
                <div className="text-[11px] opacity-70 font-mono-eng">
                  Stack empty (SP = 0x20000200). Click PUSH to decrement SP by 4 and store a word.
                </div>
              ) : (
                <div className="space-y-1 font-mono-eng text-[10px]">
                  {stackWords.map((sw, idx) => (
                    <div
                      key={`${sw.addr}-${idx}`}
                      className="px-2 py-1 rounded border skewl-surface flex items-center justify-between"
                      style={
                        idx === 0
                          ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                          : { borderColor: 'var(--border-subtle)' }
                      }
                    >
                      <span>{formatHex32(sw.addr)}</span>
                      <span className="font-bold">{formatHex32(sw.val)}</span>
                      <span>{idx === 0 ? '← SP (Top)' : ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
