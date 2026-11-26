import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import {
  generateMod5InitCondProblem,
  type Mod5InitCondProblem,
  type Mod5Stage,
} from '../../engine/circuitGenerators';
import { formatCleanNumber, getDifficultyTier, isNumericClose, pickNaturalVariety } from '../../engine/curriculum';
import { solveCircuit } from '../../engine/solver';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { MathTex } from '../common/MathTex';

export const Module5InitCond: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subjectId: 'lc-basic' | 'assign7-multi-storage' =
    activeSubject === 'assign7-multi-storage' ? 'assign7-multi-storage' : 'lc-basic';

  const [problem, setProblem] = useState<Mod5InitCondProblem>(() =>
    generateMod5InitCondProblem(pickNaturalVariety(tier), tier, subjectId),
  );
  const [stage, setStage] = useState<Mod5Stage>('t0-minus');

  const [inIL0, setInIL0] = useState('');
  const [inVC1, setInVC1] = useState('');
  const [inVC2, setInVC2] = useState('');
  const [inVL0Plus, setInVL0Plus] = useState('');
  const [inIC10Plus, setInIC10Plus] = useState('');
  const [inIaInf, setInIaInf] = useState('');
  const [inRev, setInRev] = useState('');
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const loadNew = (subj: 'lc-basic' | 'assign7-multi-storage', targetTier: typeof tier) => {
    setProblem(generateMod5InitCondProblem(pickNaturalVariety(targetTier), targetTier, subj));
    setStage('t0-minus');
    setInIL0('');
    setInVC1('');
    setInVC2('');
    setInVL0Plus('');
    setInIC10Plus('');
    setInIaInf('');
    setInRev('');
    setFeedback(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subjectId] ?? 0);
    loadNew(subjectId, subjTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subjectId]);

  const stageNetlist = useMemo(() => problem.buildNetlistForStage(stage), [problem, stage]);
  const stageSolved = useMemo(() => solveCircuit(stageNetlist), [stageNetlist]);

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback) return;

    if (problem.reverseSolve && problem.reverseExpected !== undefined) {
      const val = Number(inRev);
      if (Number.isNaN(val) || !inRev.trim()) return;
      const correct = isNumericClose(val, problem.reverseExpected, 0.04, 0.1);
      setFeedback({ checked: true, correct });
      onRecordAttempt(subjectId, correct);
      return;
    }

    const iL = Number(inIL0);
    const vc1 = Number(inVC1);
    const vlp = Number(inVL0Plus);
    const ic1p = Number(inIC10Plus);

    if (problem.kind === 'lc-basic') {
      if ([iL, vc1, vlp, ic1p].some(Number.isNaN) || !inIL0 || !inVC1 || !inVL0Plus || !inIC10Plus) return;
      const correct =
        isNumericClose(iL, problem.iL0Minus, 0.04, 0.08) &&
        isNumericClose(vc1, problem.vC10Minus, 0.04, 0.08) &&
        isNumericClose(vlp, problem.vL0Plus, 0.04, 0.08) &&
        isNumericClose(ic1p, problem.iC10Plus, 0.04, 0.08);
      setFeedback({ checked: true, correct });
      onRecordAttempt(subjectId, correct);
      return;
    }

    const vc2 = Number(inVC2);
    const iaInf = Number(inIaInf);
    if ([iL, vc1, vc2, vlp, ic1p, iaInf].some(Number.isNaN) || !inIL0 || !inVC1 || !inVC2 || !inVL0Plus || !inIC10Plus || !inIaInf) return;

    const correct =
      isNumericClose(iL, problem.iL0Minus, 0.04, 0.1) &&
      isNumericClose(vc1, problem.vC10Minus, 0.04, 0.1) &&
      isNumericClose(vc2, problem.vC20Minus, 0.04, 0.12) &&
      isNumericClose(vlp, problem.vL0Plus, 0.04, 0.1) &&
      isNumericClose(ic1p, problem.iC10Plus, 0.04, 0.1) &&
      isNumericClose(iaInf, problem.iaEqInf, 0.04, 0.1);

    setFeedback({ checked: true, correct });
    onRecordAttempt(subjectId, correct);
  };

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
      <div className="@[920px]:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 skewl-card p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['lc-basic', '1. Single-Pair LC Switching'],
                ['assign7-multi-storage', '2. Multi-Storage Equilibrium'],
              ] as const
            ).map(([id, lbl]) => {
              const sStreak = subStreaks[id] ?? 0;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectSubject(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn text-xs font-bold ${
                    subjectId === id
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

        {/* 3-stage Time-Machine Tactile Tiles */}
        <div className="grid grid-cols-3 gap-2">
          {(
            problem.switchAction === 'closes'
              ? ([
                  ['t0-minus', '1. t = 0⁻ (DC Steady)', 'L = Short, C = Open, Switch Open'],
                  ['t0-plus', '2. t = 0⁺ (Continuity)', 'Switch Closed; i_L & v_C Held Continuous'],
                  ['t-inf', '3. t → ∞ (Equilibrium)', 'Switch Closed; L = Short, C = Open'],
                ] as const)
              : ([
                  ['t0-minus', '1. t = 0⁻ (DC Steady)', 'L = Short, C = Open, Switch Closed'],
                  ['t0-plus', '2. t = 0⁺ (Continuity)', 'Switch Open; i_L & v_C Held Continuous'],
                  ['t-inf', '3. t → ∞ (Equilibrium)', 'Switch Open; L = Short, C = Open'],
                ] as const)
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
              <div className="text-[10px] opacity-80 mt-0.5 leading-tight">{sub}</div>
            </button>
          ))}
        </div>

        <CircuitSchematicSVG
          netlist={stageNetlist}
          solved={stageSolved}
          showSolvedValues={Boolean(feedback?.correct)}
        />

        <div className="skewl-parchment p-3.5 text-xs space-y-1">
          <div className="font-display-ghibli font-bold">Continuity &amp; Discontinuity Notebook</div>
          <p>
            • <MathTex tex="i_L(0^+) = i_L(0^-)" /> and <MathTex tex="v_C(0^+) = v_C(0^-)" /> remain continuous across <MathTex tex="t = 0" />.
          </p>
          <p>
            • <MathTex tex="v_L(0^+)" /> and <MathTex tex="i_C(0^+)" /> can jump instantaneously. At <MathTex tex="t = 0^+" />, replace <MathTex tex="L" /> by constant source <MathTex tex="i_L(0^+)" /> and <MathTex tex="C" /> by <MathTex tex="v_C(0^+)" />.
          </p>
        </div>
      </div>

      {/* Right Pane */}
      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-mono-eng font-bold uppercase tracking-wider skewl-accent-text">
                {stageNetlist.title.replace(/\s*\([^)]*\)$/, '')}
              </span>
              <h3 className="text-lg font-display-ghibli font-bold">Initial Conditions &amp; Switching Solver</h3>
            </div>
          </div>

          {problem.reverseSolve && problem.reversePrompt ? (
            <form onSubmit={handleVerify} className="space-y-3 text-xs">
              <div
                className="p-3 skewl-plaque"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                {problem.reversePrompt}
              </div>
              <label className="block font-bold">
                Enter <span className="font-mono-eng" style={{ color: 'var(--accent-terracotta)' }}>{problem.reverseSymbol}</span> ({problem.reverseUnit}):
              </label>
              <input
                type="number"
                step="any"
                disabled={Boolean(feedback)}
                value={inRev}
                onChange={(e) => setInRev(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums"
              />
              {!feedback ? (
                <button type="submit" className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold">
                  Verify Answer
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
                  <label className="block font-bold mb-1">1a. i_L(0⁻) [A]</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inIL0} onChange={(e) => setInIL0(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1">1b. v_C1(0⁻) [V]</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inVC1} onChange={(e) => setInVC1(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>

                {problem.kind === 'assign7-multi-storage' && (
                  <div>
                    <label className="block font-bold mb-1">1c. v_C2(0⁻) [V]</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inVC2} onChange={(e) => setInVC2(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                )}

                <div>
                  <label className="block font-bold mb-1">2a. v_L(0⁺) [V]</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inVL0Plus} onChange={(e) => setInVL0Plus(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1">2b. i_C1(0⁺) [A]</label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inIC10Plus} onChange={(e) => setInIC10Plus(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>

                {problem.kind === 'assign7-multi-storage' && (
                  <div>
                    <label className="block font-bold mb-1">3. i_a(∞) DC Eq. [A]</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inIaInf} onChange={(e) => setInIaInf(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                )}
              </div>

              {!feedback ? (
                <button type="submit" className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold">
                  Verify Initial &amp; Post-Switch Values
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
                className="flex items-center gap-2 font-bold"
                style={{ color: feedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
              >
                {feedback.correct ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                <span>{feedback.correct ? 'Verified! Continuity and switching states mastered.' : 'Worked Values:'}</span>
              </div>
              <div className="font-mono-eng tabular-nums text-[11px] space-y-0.5">
                {problem.reverseSolve ? (
                  <div>Expected {problem.reverseSymbol} = {problem.reverseExpected} {problem.reverseUnit}</div>
                ) : (
                  <>
                    <div>t=0⁻: i_L = {formatCleanNumber(problem.iL0Minus, 2)} A, v_C1 = {formatCleanNumber(problem.vC10Minus, 2)} V{problem.kind === 'assign7-multi-storage' ? `, v_C2 = ${formatCleanNumber(problem.vC20Minus, 2)} V` : ''}</div>
                    <div>t=0⁺: v_L = {formatCleanNumber(problem.vL0Plus, 2)} V, i_C1 = {formatCleanNumber(problem.iC10Plus, 2)} A</div>
                    {problem.kind === 'assign7-multi-storage' && <div>t→∞: i_a,eq = {formatCleanNumber(problem.iaEqInf, 2)} A</div>}
                  </>
                )}
              </div>
              {!feedback.correct && (
                <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                  <div className="font-display-ghibli font-bold text-xs">Step-by-Step Switching Walkthrough:</div>
                  <p>• <strong>Stage 1 (t = 0⁻ DC steady state):</strong> Replace L with a short circuit and C with an open circuit to solve pre-switch i_L(0⁻) = <strong>{problem.iL0Minus.toFixed(3)} A</strong> and v_C1(0⁻) = <strong>{problem.vC10Minus.toFixed(3)} V</strong>.</p>
                  <p>• <strong>Stage 2 (t = 0⁺ continuity):</strong> Toggle the switch to post-switch topology and substitute i_L(0⁺) = i_L(0⁻) (current source) and v_C1(0⁺) = v_C1(0⁻) (voltage source), then apply KCL/KVL to get v_L(0⁺) = <strong>{problem.vL0Plus.toFixed(3)} V</strong> and i_C1(0⁺) = <strong>{problem.iC10Plus.toFixed(3)} A</strong>.</p>
                  {problem.kind === 'assign7-multi-storage' && (
                    <p>• <strong>Stage 3 (t → ∞ equilibrium):</strong> Once transients decay, L shorts and C opens again under the post-switch topology → i_a,eq = <strong>{problem.iaEqInf.toFixed(3)} A</strong>.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
