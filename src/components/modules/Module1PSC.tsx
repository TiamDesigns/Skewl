import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, RefreshCw, Sparkles, XCircle, Zap } from 'lucide-react';
import {
  generateMod1PSCProblem,
  generateMod1RateProblem,
  generateMod1TellegenProblem,
  type Mod1PSCDrill,
  type Mod1RateDrill,
  type Mod1TellegenDrill,
} from '../../engine/circuitGenerators';
import { getDifficultyTier, isNumericClose, pickNaturalVariety } from '../../engine/curriculum';
import { solveCircuit } from '../../engine/solver';
import type { DifficultyTier } from '../../engine/types';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { TellegenBalanceBar } from '../schematic/TellegenBalanceBar';
import { MathTex } from '../common/MathTex';

type SubMode = 'psc' | 'tellegen' | 'rates';

export const Module1PSC: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subMode: SubMode =
    activeSubject === 'tellegen' || activeSubject === 'rates' ? activeSubject : 'psc';

  const [pscDrill, setPscDrill] = useState<Mod1PSCDrill>(() => generateMod1PSCProblem(tier));
  const [selectedChoice, setSelectedChoice] = useState<'absorbing' | 'delivering' | null>(null);
  const [vInput, setVInput] = useState('');
  const [iInput, setIInput] = useState('');
  const [powerInput, setPowerInput] = useState('');
  const [pscFeedback, setPscFeedback] = useState<{
    checked: boolean;
    correct: boolean;
    vCorrect?: boolean;
    iCorrect?: boolean;
    choiceCorrect: boolean;
    valueCorrect: boolean;
  } | null>(null);

  const [telDrill, setTelDrill] = useState<Mod1TellegenDrill>(() =>
    generateMod1TellegenProblem(pickNaturalVariety(tier), tier),
  );
  const [nodeInputs, setNodeInputs] = useState<Record<string, string>>({});
  const [branchPowerInputs, setBranchPowerInputs] = useState<Record<string, string>>({});
  const [revPowerInput, setRevPowerInput] = useState('');
  const [telInput, setTelInput] = useState('');
  const [telFeedback, setTelFeedback] = useState<{
    checked: boolean;
    correct: boolean;
    fieldOk: Record<string, boolean>;
  } | null>(null);

  const [rateDrill, setRateDrill] = useState<Mod1RateDrill>(() => generateMod1RateProblem(tier));
  const [rateInput, setRateInput] = useState('');
  const [rateFeedback, setRateFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const regenerateSubject = (mode: SubMode, targetTier: DifficultyTier) => {
    if (mode === 'psc') {
      setPscDrill(generateMod1PSCProblem(targetTier));
      setSelectedChoice(null);
      setVInput('');
      setIInput('');
      setPowerInput('');
      setPscFeedback(null);
    } else if (mode === 'tellegen') {
      setTelDrill(generateMod1TellegenProblem(pickNaturalVariety(targetTier), targetTier));
      setNodeInputs({});
      setBranchPowerInputs({});
      setRevPowerInput('');
      setTelInput('');
      setTelFeedback(null);
    } else {
      setRateDrill(generateMod1RateProblem(targetTier));
      setRateInput('');
      setRateFeedback(null);
    }
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subMode] ?? 0);
    regenerateSubject(subMode, subjTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subMode]);

  const pscSolved = useMemo(() => solveCircuit(pscDrill.netlist), [pscDrill]);
  const telSolved = useMemo(() => solveCircuit(telDrill.netlist), [telDrill]);

  const handleCheckPSC = (e: React.FormEvent) => {
    e.preventDefault();
    if (pscFeedback) return;
    const num = Number(powerInput);
    if (!selectedChoice || Number.isNaN(num) || powerInput.trim() === '') return;

    let vCorrect: boolean | undefined;
    let iCorrect: boolean | undefined;
    if (pscDrill.tier >= 2) {
      const vNum = Number(vInput);
      const iNum = Number(iInput);
      if (vInput.trim() === '' || iInput.trim() === '' || Number.isNaN(vNum) || Number.isNaN(iNum)) return;
      vCorrect = isNumericClose(vNum, pscDrill.vVal, 0.04, 0.08);
      iCorrect = isNumericClose(iNum, pscDrill.iVal, 0.04, 0.08);
    }

    const choiceCorrect =
      (selectedChoice === 'absorbing' && pscDrill.isAbsorbing) ||
      (selectedChoice === 'delivering' && !pscDrill.isAbsorbing);
    const valueCorrect = isNumericClose(num, pscDrill.absorbedPower, 0.03, 0.08);
    const correct =
      choiceCorrect &&
      valueCorrect &&
      (vCorrect ?? true) &&
      (iCorrect ?? true);
    setPscFeedback({ checked: true, correct, vCorrect, iCorrect, choiceCorrect, valueCorrect });
    onRecordAttempt('psc', correct);
  };

  const handleCheckTellegen = (e: React.FormEvent) => {
    e.preventDefault();
    if (telFeedback) return;

    const fieldOk: Record<string, boolean> = {};
    for (const p of telDrill.intermediatePrompts) {
      const raw = nodeInputs[p.id] ?? '';
      const val = Number(raw);
      if (raw.trim() === '' || Number.isNaN(val)) return;
      fieldOk[p.id] = isNumericClose(val, p.expected, 0.04, 0.12);
    }

    if (telDrill.reverseSolve) {
      const unkBr = telDrill.branchSummaries.find((x) => x.id === telDrill.unknownBranchId);
      if (telDrill.unknownKind !== 'power' && unkBr) {
        const pVal = Number(revPowerInput);
        if (revPowerInput.trim() === '' || Number.isNaN(pVal)) return;
        fieldOk['rev_p'] = isNumericClose(pVal, unkBr.absorbedP, 0.04, 0.15);
      }
      const num = Number(telInput);
      if (telInput.trim() === '' || Number.isNaN(num)) return;
      fieldOk['final'] = isNumericClose(num, telDrill.expectedValue, 0.04, 0.12);
    } else {
      for (const b of telDrill.branchSummaries) {
        const raw = branchPowerInputs[b.id] ?? '';
        const val = Number(raw);
        if (raw.trim() === '' || Number.isNaN(val)) return;
        fieldOk[`p_${b.id}`] = isNumericClose(val, b.absorbedP, 0.04, 0.15);
      }
    }

    const correct = Object.values(fieldOk).every(Boolean);
    setTelFeedback({ checked: true, correct, fieldOk });
    onRecordAttempt('tellegen', correct);
  };

  const enteredPowerSum = telDrill.branchSummaries.reduce((acc, b) => {
    const raw = branchPowerInputs[b.id] ?? '';
    const v = Number(raw);
    return acc + (raw.trim() !== '' && Number.isFinite(v) ? v : 0);
  }, 0);

  const handleCheckRate = (e: React.FormEvent) => {
    e.preventDefault();
    if (rateFeedback) return;
    const num = Number(rateInput);
    if (Number.isNaN(num) || rateInput.trim() === '') return;
    const correct = isNumericClose(num, rateDrill.expected, 0.03, 0.08);
    setRateFeedback({ checked: true, correct });
    onRecordAttempt('rates', correct);
  };

  const knownTelBranches = telDrill.branchSummaries.filter((x) => x.id !== telDrill.unknownBranchId);
  const unkTelBranch = telDrill.branchSummaries.find((x) => x.id === telDrill.unknownBranchId);
  const knownSumP = knownTelBranches.reduce((acc, x) => acc + x.absorbedP, 0);

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
      <div className="@[920px]:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 skewl-card p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['psc', '1. PSC Rapid Trainer'],
                ['tellegen', '2. Tellegen Network (∑p = 0)'],
                ['rates', '3. dq/dt & dw/dq'],
              ] as const
            ).map(([id, label]) => {
              const sStreak = subStreaks[id] ?? 0;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectSubject(id)}
                  className={`px-3 py-1.5 skewl-tactile-btn text-xs font-bold flex items-center gap-1.5 ${
                    subMode === id
                      ? 'skewl-accent-bg text-white'
                      : 'skewl-surface-soft opacity-80 hover:opacity-100'
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-mono-eng tabular-nums text-[10px] opacity-85">
                    ({Math.min(sStreak, 5)}/5)
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onNextQuestion}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn skewl-surface-soft text-xs font-bold font-mono-eng tabular-nums"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>New Tier {tier}</span>
          </button>
        </div>

        {subMode === 'psc' && (
          <div className="space-y-3">
            <CircuitSchematicSVG
              netlist={pscDrill.netlist}
              solved={pscDrill.tier >= 2 ? pscSolved : undefined}
              showSolvedValues={pscDrill.tier >= 2 && Boolean(pscFeedback?.checked)}
            />

            <div className="skewl-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs opacity-80 mb-2">
                <span className="font-mono-eng font-bold uppercase tracking-wider">
                  {pscDrill.tier === 1
                    ? 'Element Reference Measurements'
                    : `Circuit Target ${pscDrill.targetBranchLabel ? `· ${pscDrill.targetBranchLabel}` : ''}`}
                </span>
                <span className="font-mono-eng tabular-nums">
                  Orientation: {pscDrill.orientation}
                  {pscFeedback?.checked
                    ? ` · ${pscDrill.arrowEntersPositive ? 'Arrow enters +' : 'Arrow enters −'}`
                    : ' · Inspect + / − & arrow on schematic'}
                </span>
              </div>
              {pscDrill.contextHint && (
                <p className="text-[11px] opacity-80 mb-3">{pscDrill.contextHint}</p>
              )}
              {pscDrill.tier === 1 || pscFeedback?.checked ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className="skewl-plaque p-3 flex items-center justify-between"
                    style={{ boxShadow: '0 2px 0 var(--tactile-shadow)' }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full border shrink-0"
                        style={{ backgroundColor: 'var(--accent-terracotta)', borderColor: 'var(--border-color)' }}
                      />
                      <span className="text-xs font-semibold opacity-90">Reference Voltage (v)</span>
                    </div>
                    <span className="text-lg font-bold font-mono-eng tabular-nums">
                      {pscDrill.vVal} V
                    </span>
                  </div>

                  <div
                    className="skewl-plaque p-3 flex items-center justify-between"
                    style={{ boxShadow: '0 2px 0 var(--tactile-shadow)' }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full border shrink-0"
                        style={{ backgroundColor: 'var(--accent)', borderColor: 'var(--border-color)' }}
                      />
                      <span className="text-xs font-semibold opacity-90">Reference Current (i)</span>
                    </div>
                    <span className="text-lg font-bold font-mono-eng tabular-nums">
                      {pscDrill.iVal} A
                    </span>
                  </div>
                </div>
              ) : (
                <div className="skewl-plaque p-3 text-xs opacity-85">
                  Solve the circuit using KCL/KVL/Ohm’s Law for signed <strong className="font-mono-eng">v</strong> and{' '}
                  <strong className="font-mono-eng">i</strong> according to the schematic’s <strong className="text-rose-400">+</strong>/<strong className="text-sky-400">−</strong> markers and arrow on{' '}
                  <strong>{pscDrill.targetBranchLabel}</strong>.
                </div>
              )}
            </div>
          </div>
        )}

        {subMode === 'tellegen' && (
          <div className="space-y-3">
            <CircuitSchematicSVG
              netlist={telDrill.netlist}
              solved={telSolved}
              showSolvedValues={Boolean(telFeedback?.checked)}
            />
            <TellegenBalanceBar
              solved={telSolved}
              lockedMessage={
                telFeedback?.checked
                  ? undefined
                  : 'Solve the circuit node voltages and branch powers to unlock the Tellegen Power Balance breakdown.'
              }
            />
          </div>
        )}

        {subMode === 'rates' && (
          <div className="skewl-card p-6 space-y-5">
            <div className="flex items-center gap-2 text-xs font-mono-eng font-bold uppercase tracking-wider" style={{ color: 'var(--accent-gold)' }}>
              <Zap className="w-4 h-4" />
              <span>Fundamental Circuit Variables (Module 1 · Tier {rateDrill.tier})</span>
            </div>
            {rateDrill.plotData && (() => {
              const pd = rateDrill.plotData;
              const ySpan = Math.max(pd.yMax - pd.yMin, 1);
              const toX = (x: number) => 42 + (x / Math.max(pd.xMax, 0.1)) * 255;
              const toY = (y: number) => 122 - ((y - pd.yMin) / ySpan) * 95;
              const polyPts = pd.points.map((p) => `${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ');
              const zeroY = toY(Math.max(pd.yMin, Math.min(pd.yMax, 0)));
              const areaPts = `${toX(pd.points[0].x).toFixed(1)},${zeroY.toFixed(1)} ${polyPts} ${toX(pd.points[pd.points.length - 1].x).toFixed(1)},${zeroY.toFixed(1)}`;
              return (
                <div className="space-y-1.5">
                  <div className="text-xs font-display-ghibli font-bold">{pd.title}</div>
                  <svg viewBox="0 0 320 145" className="w-full h-40 rounded-lg skewl-plaque">
                    <line x1={42} y1={zeroY} x2={302} y2={zeroY} className="stroke-slate-400" strokeWidth={1.2} />
                    <line x1={42} y1={16} x2={42} y2={128} className="stroke-slate-400" strokeWidth={1.2} />
                    {pd.shadeArea && (
                      <polygon points={areaPts} fill="#5C8D62" fillOpacity={0.22} />
                    )}
                    <polyline points={polyPts} fill="none" stroke="#D4A359" strokeWidth={2.5} />
                    {pd.highlightX !== undefined && pd.highlightY !== undefined && (
                      <>
                        <line
                          x1={toX(pd.highlightX)}
                          y1={toY(pd.highlightY)}
                          x2={toX(pd.highlightX)}
                          y2={zeroY}
                          stroke="#5C8D62"
                          strokeWidth={1.3}
                          strokeDasharray="3 3"
                        />
                        <circle cx={toX(pd.highlightX)} cy={toY(pd.highlightY)} r={4.5} fill="#C85A48" />
                      </>
                    )}
                    <text x={302} y={zeroY - 5} textAnchor="end" className="fill-slate-400 text-[9px] font-mono-eng">
                      {pd.xLabel}
                    </text>
                    <text x={46} y={24} className="fill-slate-400 text-[9px] font-mono-eng">
                      {pd.yLabel}
                    </text>
                  </svg>
                </div>
              );
            })()}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 skewl-parchment">
                <div className="text-xs font-display-ghibli font-bold mb-1">Current</div>
                <MathTex tex="i = \frac{dq}{dt}" block />
                <p className="text-[11px] opacity-80 mt-1">Rate of positive charge flow (1 A = 1 C/s).</p>
              </div>
              <div className="p-3.5 skewl-parchment">
                <div className="text-xs font-display-ghibli font-bold mb-1">Voltage</div>
                <MathTex tex="v = \frac{dw}{dq}" block />
                <p className="text-[11px] opacity-80 mt-1">Energy per unit charge (1 V = 1 J/C).</p>
              </div>
              <div className="p-3.5 skewl-parchment">
                <div className="text-xs font-display-ghibli font-bold mb-1">Power</div>
                <MathTex tex="p = \frac{dw}{dt} = \pm v i" block />
                <p className="text-[11px] opacity-80 mt-1">Instantaneous energy rate (1 W = 1 J/s).</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right Pane */}
      <div className="@[920px]:col-span-5 space-y-4">
        {subMode === 'psc' && (
          <div className="skewl-card p-5 space-y-4">
            <div>
              <h3 className="text-lg font-display-ghibli font-bold">Passive Sign Convention (PSC) Check</h3>
              <p className="text-xs opacity-80 mt-1">
                Inspect where the reference arrow <span className="font-mono-eng font-bold" style={{ color: 'var(--accent)' }}>i</span> enters relative to{' '}
                <span className="font-bold" style={{ color: 'var(--accent-terracotta)' }}>+</span> and{' '}
                <span className="font-bold" style={{ color: 'var(--accent)' }}>−</span>.
              </p>
            </div>

            <form onSubmit={handleCheckPSC} className="space-y-4">
              {pscDrill.tier >= 2 && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold mb-1">1a. Signed Target v (V):</label>
                    <input
                      type="number"
                      step="any"
                      disabled={Boolean(pscFeedback)}
                      value={vInput}
                      onChange={(e) => setVInput(e.target.value)}
                      placeholder="v in V"
                      style={
                        pscFeedback
                          ? { borderColor: pscFeedback.vCorrect ? 'var(--accent)' : 'var(--accent-terracotta)' }
                          : undefined
                      }
                      className="w-full px-3 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">1b. Signed Target i (A):</label>
                    <input
                      type="number"
                      step="any"
                      disabled={Boolean(pscFeedback)}
                      value={iInput}
                      onChange={(e) => setIInput(e.target.value)}
                      placeholder="i in A"
                      style={
                        pscFeedback
                          ? { borderColor: pscFeedback.iCorrect ? 'var(--accent)' : 'var(--accent-terracotta)' }
                          : undefined
                      }
                      className="w-full px-3 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold mb-2">
                  {pscDrill.tier >= 2 ? '2.' : '1.'} Absorbing or delivering power?
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={Boolean(pscFeedback)}
                    onClick={() => setSelectedChoice('absorbing')}
                    style={
                      selectedChoice === 'absorbing'
                        ? {
                            borderColor: 'var(--accent-gold)',
                            backgroundColor: 'var(--bg-surface-soft)',
                            color: 'var(--accent-gold)',
                          }
                        : undefined
                    }
                    className={`py-2.5 px-3 skewl-tactile-btn text-xs font-bold ${
                      selectedChoice === 'absorbing'
                        ? ''
                        : 'skewl-surface-soft opacity-85 hover:opacity-100'
                    }`}
                  >
                    Absorbing (p_abs &gt; 0)
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(pscFeedback)}
                    onClick={() => setSelectedChoice('delivering')}
                    style={
                      selectedChoice === 'delivering'
                        ? {
                            borderColor: 'var(--accent)',
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }
                        : undefined
                    }
                    className={`py-2.5 px-3 skewl-tactile-btn text-xs font-bold ${
                      selectedChoice === 'delivering'
                        ? ''
                        : 'skewl-surface-soft opacity-85 hover:opacity-100'
                    }`}
                  >
                    Delivering (p_abs &lt; 0)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1.5">
                  {pscDrill.tier >= 2 ? '3.' : '2.'} Signed absorbed power (<MathTex tex="p_{\text{abs}}" /> in W):
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="any"
                    disabled={Boolean(pscFeedback)}
                    value={powerInput}
                    onChange={(e) => setPowerInput(e.target.value)}
                    placeholder="e.g. -48 or 48"
                    style={
                      pscFeedback
                        ? { borderColor: pscFeedback.valueCorrect ? 'var(--accent)' : 'var(--accent-terracotta)' }
                        : undefined
                    }
                    className="flex-1 px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums focus:outline-none focus:border-[var(--accent)]"
                  />
                  <span className="text-xs font-mono-eng font-bold opacity-75">W</span>
                </div>
              </div>

              {!pscFeedback ? (
                <button
                  type="submit"
                  disabled={
                    !selectedChoice ||
                    powerInput.trim() === '' ||
                    (pscDrill.tier >= 2 && (vInput.trim() === '' || iInput.trim() === ''))
                  }
                  className="w-full py-2.5 px-4 skewl-tactile-btn skewl-accent-bg disabled:opacity-45 text-white text-xs font-bold"
                >
                  Verify PSC Answer
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNextQuestion}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                >
                  <span>{pscFeedback.correct ? `Next Challenge (Tier ${tier})` : `Try Next (Tier ${tier})`}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {pscFeedback && (
              <div
                className="rounded-[10px] p-4 border-[1.5px] skewl-surface-soft text-xs space-y-2.5"
                style={{
                  borderColor: pscFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)',
                }}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  {pscFeedback.correct ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span style={{ color: 'var(--accent)' }}>Correct! PSC streak increased.</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-terracotta)' }} />
                      <span style={{ color: 'var(--accent-terracotta)' }}>
                        Expected {pscDrill.isAbsorbing ? 'Absorbing' : 'Delivering'} with {pscDrill.absorbedPower} W.
                      </span>
                    </>
                  )}
                </div>
                <MathTex
                  tex={
                    pscDrill.arrowEntersPositive
                      ? `p_{\\text{abs}} = +v i = +(${pscDrill.vVal})(${pscDrill.iVal}) = ${pscDrill.absorbedPower}\\text{ W}`
                      : `p_{\\text{abs}} = -v i = -(${pscDrill.vVal})(${pscDrill.iVal}) = ${pscDrill.absorbedPower}\\text{ W}`
                  }
                  block
                />
                {!pscFeedback.correct && (
                  <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                    <div className="font-display-ghibli font-bold text-xs">Step-by-Step Explanation:</div>
                    <p>
                      • <strong>Terminal check:</strong> The current arrow <em>i</em> enters the{' '}
                      <strong>{pscDrill.arrowEntersPositive ? '+ (positive)' : '− (negative)'}</strong> terminal, so the PSC formula uses{' '}
                      <strong>{pscDrill.arrowEntersPositive ? '+vi (active PSC)' : '−vi (non-PSC sign flip)'}</strong>.
                    </p>
                    <p>
                      • <strong>Substitute signed values:</strong>{' '}
                      {pscDrill.arrowEntersPositive ? '+' : '−'}({pscDrill.vVal} V)({pscDrill.iVal} A) ={' '}
                      <strong className="font-mono-eng">{pscDrill.absorbedPower} W</strong>.
                    </p>
                    <p>
                      • <strong>Absorbing vs. Delivering:</strong> Since p_abs = {pscDrill.absorbedPower} W is{' '}
                      {pscDrill.isAbsorbing ? '≥ 0 (positive), the element absorbs power.' : '< 0 (negative), the element delivers power.'}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {subMode === 'tellegen' && (
          <div className="skewl-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display-ghibli font-bold">
                Tellegen’s Theorem (Tier {telDrill.tier})
              </h3>
            </div>

            {telDrill.reverseSolve && telDrill.reverseGivenText ? (
              <div
                className="p-3 skewl-plaque text-xs font-semibold"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                {telDrill.reverseGivenText}
              </div>
            ) : (
              <p className="text-xs opacity-80">
                Solve the circuit by hand for node voltages and branch reference variables{' '}
                <span className="font-mono-eng">(vₖ, iₖ)</span>, apply PSC to every branch, and verify{' '}
                <MathTex tex="\sum p_{\text{abs},k} = 0" />.
              </p>
            )}

            <form onSubmit={handleCheckTellegen} className="space-y-4">
              {/* Step 1: Intermediate Node Voltages */}
              <div className="space-y-2">
                <div className="text-[11px] font-mono-eng font-bold uppercase tracking-wider skewl-accent-text">
                  Step 1 · Intermediate Node Voltages
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {telDrill.intermediatePrompts.map((p) => {
                    const ok = telFeedback?.fieldOk[p.id];
                    return (
                      <div key={p.id}>
                        <label className="block text-[11px] font-bold font-mono-eng mb-1">
                          {p.label} ({p.unit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          disabled={Boolean(telFeedback)}
                          value={nodeInputs[p.id] ?? ''}
                          onChange={(e) =>
                            setNodeInputs((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          placeholder={p.unit}
                          style={
                            telFeedback
                              ? { borderColor: ok ? 'var(--accent)' : 'var(--accent-terracotta)' }
                              : undefined
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums focus:outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {telDrill.reverseSolve ? (
                <div className="space-y-3 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[11px] font-mono-eng font-bold uppercase tracking-wider skewl-accent-text">
                    Step 2 · Element X Power &amp; Terminal Value
                  </div>
                  {telDrill.unknownKind !== 'power' && (
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Absorbed Power p_x of Element X via ∑p = 0 (W):
                      </label>
                      <input
                        type="number"
                        step="any"
                        disabled={Boolean(telFeedback)}
                        value={revPowerInput}
                        onChange={(e) => setRevPowerInput(e.target.value)}
                        placeholder="p_x in W"
                        style={
                          telFeedback
                            ? {
                                borderColor: telFeedback.fieldOk['rev_p']
                                  ? 'var(--accent)'
                                  : 'var(--accent-terracotta)',
                              }
                            : undefined
                        }
                        className="w-full px-3 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Solve for{' '}
                      <span className="font-mono-eng" style={{ color: 'var(--accent-terracotta)' }}>
                        {telDrill.unknownLabel}
                      </span>{' '}
                      ({telDrill.unit}):
                    </label>
                    <input
                      type="number"
                      step="any"
                      disabled={Boolean(telFeedback)}
                      value={telInput}
                      onChange={(e) => setTelInput(e.target.value)}
                      placeholder={`Enter ${telDrill.unknownLabel} in ${telDrill.unit}`}
                      style={
                        telFeedback
                          ? {
                              borderColor: telFeedback.fieldOk['final']
                                ? 'var(--accent)'
                                : 'var(--accent-terracotta)',
                            }
                          : undefined
                      }
                      className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono-eng font-bold uppercase tracking-wider skewl-accent-text">
                      Step 2 · Signed Absorbed Powers p_k (W)
                    </span>
                    <span className="text-[11px] font-mono-eng tabular-nums opacity-80">
                      Your ∑p = {enteredPowerSum.toFixed(2)} W
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                    {telDrill.branchSummaries.map((b, idx) => {
                      const ok = telFeedback?.fieldOk[`p_${b.id}`];
                      return (
                        <div key={b.id}>
                          <label className="block text-[11px] font-semibold truncate mb-1" title={b.label}>
                            p_{idx + 1} · {b.label} (W)
                          </label>
                          <input
                            type="number"
                            step="any"
                            disabled={Boolean(telFeedback)}
                            value={branchPowerInputs[b.id] ?? ''}
                            onChange={(e) =>
                              setBranchPowerInputs((prev) => ({ ...prev, [b.id]: e.target.value }))
                            }
                            placeholder={`p_${idx + 1} (W)`}
                            style={
                              telFeedback
                                ? { borderColor: ok ? 'var(--accent)' : 'var(--accent-terracotta)' }
                                : undefined
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums focus:outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {!telFeedback ? (
                <button
                  type="submit"
                  disabled={
                    telDrill.intermediatePrompts.some((p) => (nodeInputs[p.id] ?? '').trim() === '') ||
                    (telDrill.reverseSolve
                      ? telInput.trim() === '' ||
                        (telDrill.unknownKind !== 'power' && revPowerInput.trim() === '')
                      : telDrill.branchSummaries.some((b) => (branchPowerInputs[b.id] ?? '').trim() === ''))
                  }
                  className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg disabled:opacity-45 text-white text-xs font-bold"
                >
                  Verify Circuit &amp; Tellegen Balance
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNextQuestion}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                >
                  <span>{telFeedback.correct ? `Next Challenge (Tier ${tier})` : `Try Next (Tier ${tier})`}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {telFeedback && (
              <div
                className="rounded-[10px] p-3.5 border-[1.5px] skewl-surface-soft text-xs space-y-2"
                style={{
                  borderColor: telFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)',
                }}
              >
                <div
                  className="font-bold font-mono-eng tabular-nums"
                  style={{ color: telFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
                >
                  {telFeedback.correct
                    ? 'Verified! Circuit solved and ∑p = 0 conserved across all branches.'
                    : telDrill.reverseSolve
                      ? `Expected ${telDrill.unknownLabel} = ${telDrill.expectedValue.toFixed(2)} ${telDrill.unit}.`
                      : 'Check highlighted entries below against the worked circuit solution:'}
                </div>
                {!telFeedback.correct && (
                  <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                    <div className="font-display-ghibli font-bold text-xs">Worked Circuit &amp; PSC Breakdown:</div>
                    {telDrill.intermediatePrompts.map((p) => (
                      <p key={p.id} className="font-mono-eng tabular-nums">
                        • <strong>{p.label}:</strong> {p.expected} {p.unit}
                      </p>
                    ))}
                    {telDrill.branchSummaries.map((b, idx) => (
                      <p key={b.id} className="font-mono-eng tabular-nums">
                        • <strong>{b.label}:</strong> v={b.v}V, i={b.i}A ({b.arrowEntersPositive ? 'enters +' : 'enters −'}) ⇒{' '}
                        <strong>p_{idx + 1} = {b.absorbedP >= 0 ? `+${b.absorbedP}` : b.absorbedP} W</strong>
                      </p>
                    ))}
                    <p>
                      • <strong>Check ∑p = 0:</strong> Known non-target sum ={' '}
                      <span className="font-mono-eng">{knownSumP.toFixed(2)} W</span> ⇒{' '}
                      <strong>{unkTelBranch?.label} p = {unkTelBranch?.absorbedP.toFixed(2)} W</strong>.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {subMode === 'rates' && (
          <div className="skewl-card p-5 space-y-4">
            <h3 className="text-lg font-display-ghibli font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
              <span>Charge, Energy &amp; Rate Problem (Tier {tier})</span>
            </h3>
            <div className="p-4 skewl-parchment">
              <MathTex tex={rateDrill.promptTex} block />
            </div>

            <form onSubmit={handleCheckRate} className="space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="any"
                  disabled={Boolean(rateFeedback)}
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                  placeholder={`Answer in ${rateDrill.unit}`}
                  className="flex-1 px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums focus:outline-none focus:border-[var(--accent)]"
                />
                <span className="text-xs font-mono-eng font-bold opacity-75">{rateDrill.unit}</span>
                {!rateFeedback ? (
                  <button type="submit" className="px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold">
                    Check
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onNextQuestion}
                    className="px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                  >
                    Next
                  </button>
                )}
              </div>
            </form>

            {rateFeedback && (
              <div
                className="rounded-[10px] p-3.5 border-[1.5px] skewl-surface-soft text-xs space-y-2"
                style={{
                  borderColor: rateFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)',
                }}
              >
                <div
                  className="font-bold font-mono-eng tabular-nums"
                  style={{ color: rateFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
                >
                  {rateFeedback.correct ? 'Exact match!' : `Expected ${rateDrill.expected} ${rateDrill.unit}`}
                </div>
                <MathTex tex={rateDrill.formulaTex} block />
                {!rateFeedback.correct && (
                  <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                    <div className="font-display-ghibli font-bold text-xs">Step-by-Step Derivation:</div>
                    {rateDrill.explanationSteps.map((s, idx) => (
                      <p key={idx}>{s}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Warm Textured Parchment Reference Card */}
        <div className="skewl-parchment p-4 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-display-ghibli font-bold">
            <HelpCircle className="w-3.5 h-3.5" style={{ color: '#4B744F' }} />
            <span>Quick PSC Reference Card</span>
          </div>
          <p>• Current arrow enters <strong>+</strong>: <MathTex tex="p_{\text{abs}} = +vi" /></p>
          <p>• Current arrow enters <strong>−</strong>: <MathTex tex="p_{\text{abs}} = -vi" /></p>
        </div>
      </div>
    </div>
  );
};
