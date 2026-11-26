import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import {
  generateMod6TransientProblem,
  type Mod5Stage,
  type Mod6TransientProblem,
} from '../../engine/circuitGenerators';
import { formatCleanNumber, getDifficultyTier, isNumericClose, pickNaturalVariety } from '../../engine/curriculum';
import { solveCircuit } from '../../engine/solver';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { MathTex } from '../common/MathTex';

export const Module6TransientComplete: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subjectId: 'RC' | 'RL' = activeSubject === 'RL' ? 'RL' : 'RC';

  const [problem, setProblem] = useState<Mod6TransientProblem>(() =>
    generateMod6TransientProblem(subjectId, pickNaturalVariety(tier), tier),
  );
  const [stage, setStage] = useState<Mod5Stage>('t0-minus');
  const [scrubFrac, setScrubFrac] = useState(1);

  const [inX0, setInX0] = useState('');
  const [inXInf, setInXInf] = useState('');
  const [inRth, setInRth] = useState('');
  const [inTau, setInTau] = useState('');
  const [inWInf, setInWInf] = useState('');
  const [inRevStorage, setInRevStorage] = useState('');
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const loadNew = (k: 'RC' | 'RL', targetTier: typeof tier) => {
    setProblem(generateMod6TransientProblem(k, pickNaturalVariety(targetTier), targetTier));
    setStage('t0-minus');
    setInX0('');
    setInXInf('');
    setInRth('');
    setInTau('');
    setInWInf('');
    setInRevStorage('');
    setFeedback(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subjectId] ?? 0);
    loadNew(subjectId, subjTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subjectId]);

  const stageNetlist = useMemo(() => problem.buildNetlistForStage(stage), [problem, stage]);
  const stageSolved = useMemo(() => solveCircuit(stageNetlist), [stageNetlist]);

  const waveform = useMemo(() => {
    const tMax = Math.max(problem.tau * 5, 0.5);
    const minYVal = Math.min(problem.x0Plus, problem.xInf, 0);
    const maxYVal = Math.max(problem.x0Plus, problem.xInf, 1);
    const span = Math.max(maxYVal - minYVal, 1);
    const yToSvg = (val: number) => 115 - ((val - minYVal) / span) * 90;
    const xToSvg = (t: number) => 35 + (t / tMax) * 265;

    const pts: string[] = [];
    for (let i = 0; i <= 50; i++) {
      const t = (i / 50) * tMax;
      const val = problem.xInf + (problem.x0Plus - problem.xInf) * Math.exp(-t / problem.tau);
      pts.push(`${xToSvg(t).toFixed(1)},${yToSvg(val).toFixed(1)}`);
    }
    const scrubT = scrubFrac * problem.tau;
    const scrubVal = problem.xInf + (problem.x0Plus - problem.xInf) * Math.exp(-scrubT / problem.tau);

    return {
      pts: pts.join(' '),
      x0Y: yToSvg(problem.x0Plus),
      xInfY: yToSvg(problem.xInf),
      tauX: xToSvg(problem.tau),
      scrubT,
      scrubVal,
      scrubX: xToSvg(scrubT),
      scrubY: yToSvg(scrubVal),
    };
  }, [problem, scrubFrac]);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback) return;

    const v0 = Number(inX0);
    const vInf = Number(inXInf);
    const vr = Number(inRth);

    if (problem.reverseSolve) {
      const val = Number(inRevStorage);
      if ([v0, vInf, vr, val].some(Number.isNaN) || !inX0 || !inXInf || !inRth || !inRevStorage) return;
      const correct =
        isNumericClose(v0, problem.x0Plus, 0.04, 0.1) &&
        isNumericClose(vInf, problem.xInf, 0.04, 0.12) &&
        isNumericClose(vr, problem.rTh, 0.04, 0.5) &&
        isNumericClose(val, problem.storageVal, 0.04, 0.005);
      setFeedback({ checked: true, correct });
      onRecordAttempt(subjectId, correct);
      return;
    }

    const vt = Number(inTau);
    if ([v0, vInf, vr, vt].some(Number.isNaN) || !inX0 || !inXInf || !inRth || !inTau) return;

    let energyOk = true;
    if (problem.tier >= 5 && isCap) {
      const wVal = Number(inWInf);
      if (Number.isNaN(wVal) || !inWInf) return;
      energyOk = isNumericClose(wVal, problem.wInfJ, 0.04, 0.01);
    }

    const correct =
      isNumericClose(v0, problem.x0Plus, 0.04, 0.1) &&
      isNumericClose(vInf, problem.xInf, 0.04, 0.12) &&
      isNumericClose(vr, problem.rTh, 0.04, 0.5) &&
      isNumericClose(vt, problem.tau, 0.04, 0.06) &&
      energyOk;
    setFeedback({ checked: true, correct });
    onRecordAttempt(subjectId, correct);
  };

  const isCap = problem.kind !== 'RL';

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
      <div className="@[920px]:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 skewl-card p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['RC', '1. First-Order RC Transients'],
                ['RL', '2. First-Order RL Transients'],
              ] as const
            ).map(([k, lbl]) => {
              const sStreak = subStreaks[k] ?? 0;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => onSelectSubject(k)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn text-xs font-bold ${
                    subjectId === k
                      ? 'skewl-accent-bg text-white'
                      : 'skewl-surface-soft opacity-80 hover:opacity-100'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{lbl}</span>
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

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['t0-minus', '1. t = 0⁻', 'Pre-Switch DC Steady State'],
              ['t0-plus', '2. t = 0⁺', 'Switching & Continuity'],
              ['t-inf', '3. t → ∞', 'Final Steady State & R_Th'],
            ] as const
          ).map(([st, title, sub]) => (
            <button
              key={st}
              type="button"
              onClick={() => setStage(st)}
              style={
                stage === st
                  ? {
                      borderColor: 'var(--accent-gold)',
                      backgroundColor: 'var(--bg-surface-soft)',
                      color: 'var(--accent-gold)',
                    }
                  : undefined
              }
              className={`p-2.5 skewl-tactile-btn text-left ${
                stage === st ? '' : 'skewl-surface opacity-80 hover:opacity-100'
              }`}
            >
              <div className="text-xs font-bold font-mono-eng">{title}</div>
              <div className="text-[10px] opacity-80 mt-0.5">{sub}</div>
            </button>
          ))}
        </div>

        <CircuitSchematicSVG
          netlist={stageNetlist}
          solved={stageSolved}
          showSolvedValues={Boolean(feedback?.correct)}
        />

        <div className="skewl-card p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-display-ghibli font-bold">
              Complete Response Trajectory: <MathTex tex={problem.varName} />
            </span>
            <span className="font-mono-eng tabular-nums skewl-accent-text font-bold">
              {feedback?.checked
                ? `t = ${waveform.scrubT.toFixed(2)} s (${scrubFrac.toFixed(1)}τ) → ${waveform.scrubVal.toFixed(2)} ${problem.unit}`
                : 'Solve circuit values to unlock trajectory & exact τ'}
            </span>
          </div>
          {feedback?.checked ? (
            <>
              <svg viewBox="0 0 320 135" className="w-full h-36 rounded-lg skewl-plaque">
                <line x1={35} y1={115} x2={305} y2={115} className="stroke-slate-400" strokeWidth={1.2} />
                <line x1={35} y1={15} x2={35} y2={115} className="stroke-slate-400" strokeWidth={1.2} />
                <line x1={35} y1={waveform.xInfY} x2={300} y2={waveform.xInfY} stroke="#5C8D62" strokeOpacity={0.65} strokeWidth={1.2} strokeDasharray="4 3" />
                <line x1={35} y1={waveform.x0Y} x2={waveform.tauX} y2={waveform.xInfY} stroke="#D4A359" strokeOpacity={0.75} strokeWidth={1.3} strokeDasharray="3 3" />
                <polyline points={waveform.pts} fill="none" stroke="#88B88E" strokeWidth={2.5} />
                <circle cx={waveform.scrubX} cy={waveform.scrubY} r={4.5} fill="#C85A48" />
                <text x={waveform.tauX} y={128} textAnchor="middle" fill="#D4A359" className="text-[9px] font-bold">τ</text>
                <text x={300} y={128} textAnchor="end" className="fill-slate-400 text-[9px]">5τ</text>
              </svg>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={scrubFrac}
                onChange={(e) => setScrubFrac(Number(e.target.value))}
                className="w-full"
                style={{ accentColor: 'var(--accent)' }}
              />
            </>
          ) : (
            <div className="skewl-plaque p-6 text-center text-xs opacity-80">
              Complete the circuit analysis ({isCap ? 'v_C(0⁺), v_C(∞)' : 'i_L(0⁺), i_L(∞)'}, R_Th, and{' '}
              {problem.reverseSolve ? (isCap ? 'C_x' : 'L_x') : 'τ'}) to unlock the live transient response curve.
            </div>
          )}
        </div>
      </div>

      {/* Right Pane */}
      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-display-ghibli font-bold">
              {problem.kind === 'assign8-supernode-rc'
                ? problem.tier >= 6
                  ? 'Honours Bridged RC'
                  : 'Assignment 8 Complete RC'
                : problem.kind === 'RL' && problem.tier >= 5
                  ? problem.tier >= 6
                    ? 'Honours Pre-Charged CCVS RL'
                    : 'Final Exam 2024 Complete RL'
                  : `First-Order ${problem.kind} (Tier ${problem.tier})`}
            </h3>
          </div>

          <div className="p-3 skewl-parchment">
            <MathTex
              tex={
                isCap
                  ? 'v_C(t) = v_C(\\infty) + [v_C(0^+) - v_C(\\infty)]e^{-t/\\tau},\\; \\tau = R_{\\text{Th}} C,\\; w_C = \\tfrac{1}{2}C v_C^2'
                  : 'i_L(t) = i_L(\\infty) + [i_L(0^+) - i_L(\\infty)]e^{-t/\\tau},\\; \\tau = \\frac{L}{R_{\\text{Th}}},\\; w_L = \\tfrac{1}{2}L i_L^2'
              }
              block
            />
          </div>

          {problem.reverseSolve ? (
            <form onSubmit={handleVerify} className="space-y-3 text-xs">
              <div
                className="p-3 skewl-plaque space-y-1 font-mono-eng tabular-nums"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                <div className="font-bold">Measured Transient Sample:</div>
                <div>
                  At t = {problem.reverseTimeT1} s, {problem.varName} = {problem.reverseValAtT1.toFixed(3)} {problem.unit}
                </div>
                <div className="text-[11px] opacity-85 font-sans">
                  First solve the circuit for x(0⁺), x(∞), and R_Th, then solve the exponential equation for {isCap ? 'C_x' : 'L_x'}.
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">{isCap ? 'v_C(0⁺) [V]' : 'i_L(0⁺) [A]'}</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inX0} onChange={(e) => setInX0(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1">{isCap ? 'v_C(∞) [V]' : 'i_L(∞) [A]'}</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inXInf} onChange={(e) => setInXInf(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1">R_Th (t &gt; 0) [Ω]</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inRth} onChange={(e) => setInRth(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1" style={{ color: 'var(--accent-terracotta)' }}>
                    {isCap ? 'Unknown C_x [F]' : 'Unknown L_x [H]'}
                  </label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inRevStorage} onChange={(e) => setInRevStorage(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
              </div>
              {!feedback ? (
                <button type="submit" className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold">
                  Verify Circuit &amp; {isCap ? 'C_x' : 'L_x'}
                </button>
              ) : (
                <button type="button" onClick={onNextQuestion} className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold">
                  {feedback.correct ? `Next Challenge (Tier ${tier})` : `Try Next (Tier ${tier})`}
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerify} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold mb-1">{isCap ? 'v_C(0⁺) [V]' : 'i_L(0⁺) [A]'}</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inX0} onChange={(e) => setInX0(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1">{isCap ? 'v_C(∞) [V]' : 'i_L(∞) [A]'}</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inXInf} onChange={(e) => setInXInf(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1">R_Th (t &gt; 0) [Ω]</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inRth} onChange={(e) => setInRth(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1">Time Constant τ [s]</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inTau} onChange={(e) => setInTau(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
              </div>

              {problem.tier >= 5 && isCap && (
                <div>
                  <label className="block font-bold mb-1">Final Stored Energy w(∞) [J] (Assignment 8):</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inWInf} onChange={(e) => setInWInf(e.target.value)} placeholder="e.g. 0.449" className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
              )}

              {!feedback ? (
                <button type="submit" className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold">
                  Verify Complete Transient Response
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNextQuestion}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                >
                  <span>{feedback.correct ? `Next Challenge (Tier ${tier})` : `Try Next (Tier ${tier})`}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </form>
          )}

          {feedback && (
            <div
              className="rounded-[10px] p-3.5 border-[1.5px] skewl-surface-soft text-xs space-y-2"
              style={{
                borderColor: feedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)',
              }}
            >
              <div
                className="flex items-center gap-2 font-bold font-mono-eng tabular-nums"
                style={{ color: feedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
              >
                {feedback.correct ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                <span>
                  {problem.reverseSolve
                    ? `Expected ${problem.storageVal} (${problem.storageDisplay})`
                    : `x(0⁺)=${formatCleanNumber(problem.x0Plus, 2)}${problem.unit}, x(∞)=${formatCleanNumber(problem.xInf, 2)}${problem.unit}, R_Th=${formatCleanNumber(problem.rTh, 1)}Ω, τ=${formatCleanNumber(problem.tau, 2)}s${isCap && problem.tier >= 5 ? `, w(∞)=${formatCleanNumber(problem.wInfJ, 3)}J` : ''}`}
                </span>
              </div>
              {!feedback.correct && (
                <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                  <div className="font-display-ghibli font-bold text-xs">Why &amp; Complete Transient Method:</div>
                  <p>• <strong>Step 1 (Pre-switch 0⁻ ⇒ 0⁺):</strong> Find DC steady-state at t = 0⁻ and carry by continuity: {isCap ? 'v_C(0⁺) = v_C(0⁻)' : 'i_L(0⁺) = i_L(0⁻)'} = <strong>{problem.x0Plus.toFixed(3)} {problem.unit}</strong>.</p>
                  <p>• <strong>Step 2 (Post-switch equilibrium ∞):</strong> Solve post-switch DC circuit with {isCap ? 'C open' : 'L shorted'} → x(∞) = <strong>{problem.xInf.toFixed(3)} {problem.unit}</strong>.</p>
                  <p>• <strong>Step 3 (Post-switch R_Th &amp; τ):</strong> Zero independent sources across {isCap ? 'C' : 'L'} to find R_Th = <strong>{problem.rTh.toFixed(2)} Ω</strong>. Then {isCap ? `τ = R_Th·C = (${problem.rTh.toFixed(1)})(${problem.storageVal}) = ${problem.tau.toFixed(3)} s` : `τ = L/R_Th = ${problem.storageVal}/${problem.rTh.toFixed(2)} = ${problem.tau.toFixed(3)} s`}.</p>
                  {isCap && <p>• <strong>Step 4 (Stored energy):</strong> w_C(∞) = ½ C v_C(∞)² = <strong>{problem.wInfJ.toFixed(4)} J</strong>.</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
