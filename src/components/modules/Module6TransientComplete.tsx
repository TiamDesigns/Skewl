import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import {
  buildSwitchingTask,
  gradeCircuitBuildTask,
  type CircuitGradeResult,
} from '../../engine/circuitBuilderGrader';
import {
  generateMod6TransientProblem,
  type Mod5Stage,
  type Mod6TransientProblem,
} from '../../engine/circuitGenerators';
import {
  formatCleanNumber,
  getDifficultyTier,
  isNumericClose,
  pickNaturalVariety,
} from '../../engine/curriculum';
import type { ScratchPageData } from '../../engine/scratchpadStore';
import { solveCircuit } from '../../engine/solver';
import { CircuitBuilderCanvas } from '../common/CircuitBuilderCanvas';
import { EngText } from '../common/EngText';
import { LyryxStepper, type LyryxStepDef } from '../common/LyryxStepper';
import { MathTex } from '../common/MathTex';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';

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
  const [stageView, setStageView] = useState<'original' | Mod5Stage>('original');
  const [scrubFrac, setScrubFrac] = useState(1);

  const [inX0, setInX0] = useState('');
  const [inXInf, setInXInf] = useState('');
  const [inRth, setInRth] = useState('');
  const [inTau, setInTau] = useState('');
  const [inWInf, setInWInf] = useState('');
  const [inRevStorage, setInRevStorage] = useState('');

  // Lyryx step states: [build0Minus, numX0, buildInf, numXInf, numRthTau]
  // Or reverseSolve:    [build0Minus, numX0XInf, numRthRev]
  const [stepIdx, setStepIdx] = useState(0);
  const [stepOutcomes, setStepOutcomes] = useState<Record<number, 'passed' | 'revealed'>>({});
  const [stepMistakes, setStepMistakes] = useState<Record<number, number>>({});
  const [stepError, setStepError] = useState<string | null>(null);
  const [circuitGrade0, setCircuitGrade0] = useState<CircuitGradeResult | null>(null);
  const [circuitGradeInf, setCircuitGradeInf] = useState<CircuitGradeResult | null>(null);
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const tasks = useMemo(() => {
    const net0 = problem.buildNetlistForStage('t0-minus');
    const netInf = problem.buildNetlistForStage('t-inf');
    const t0 = buildSwitchingTask({
      stage: 't0-minus',
      baseNetlist: net0,
      stageNetlist: net0,
    });
    const tInf = buildSwitchingTask({
      stage: 't-inf',
      baseNetlist: net0,
      stageNetlist: netInf,
    });
    return { t0, tInf };
  }, [problem]);

  const [page0Minus, setPage0Minus] = useState<ScratchPageData>(() => tasks.t0.starterPage);
  const [pageInf, setPageInf] = useState<ScratchPageData>(() => tasks.tInf.starterPage);

  useEffect(() => {
    setPage0Minus(tasks.t0.starterPage);
    setPageInf(tasks.tInf.starterPage);
  }, [tasks]);

  const loadNew = (k: 'RC' | 'RL', targetTier: typeof tier) => {
    setProblem(generateMod6TransientProblem(k, pickNaturalVariety(targetTier), targetTier));
    setStageView('original');
    setInX0('');
    setInXInf('');
    setInRth('');
    setInTau('');
    setInWInf('');
    setInRevStorage('');
    setStepIdx(0);
    setStepOutcomes({});
    setStepMistakes({});
    setStepError(null);
    setCircuitGrade0(null);
    setCircuitGradeInf(null);
    setFeedback(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subjectId] ?? 0);
    loadNew(subjectId, subjTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subjectId]);

  const displayNetlist = useMemo(() => {
    if (stageView === 'original') {
      const base = problem.buildNetlistForStage('t0-minus');
      return {
        ...base,
        title: base.title.replace(/\s*\([^)]*\)$/, '') + ' (Original Circuit)',
        branches: base.branches.map((b) => ({
          ...b,
          transientMode: 'normal' as const,
          deactivatedState: 'active' as const,
        })),
      };
    }
    return problem.buildNetlistForStage(stageView);
  }, [problem, stageView]);

  const stageSolved = useMemo(() => solveCircuit(displayNetlist), [displayNetlist]);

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

  const isCap = problem.kind !== 'RL';

  const recordStepMiss = (idx: number, msg: string | null) => {
    setStepMistakes((m) => ({ ...m, [idx]: (m[idx] ?? 0) + 1 }));
    setStepError(msg);
  };

  const finishQuestion = (finalOutcomes: Record<number, 'passed' | 'revealed'>) => {
    const anyRevealed = Object.values(finalOutcomes).some((o) => o === 'revealed');
    const totalMisses = Object.values(stepMistakes).reduce((a, b) => a + b, 0);
    const correct = !anyRevealed && totalMisses <= 2;
    setFeedback({ checked: true, correct });
    onRecordAttempt(subjectId, correct);
  };

  const advanceStep = (
    idx: number,
    outcome: 'passed' | 'revealed',
    totalSteps: number,
  ) => {
    const nextOutcomes = { ...stepOutcomes, [idx]: outcome };
    setStepOutcomes(nextOutcomes);
    setStepError(null);
    if (idx + 1 >= totalSteps) {
      setStepIdx(totalSteps);
      finishQuestion(nextOutcomes);
    } else {
      setStepIdx(idx + 1);
    }
  };

  const statusOf = (idx: number): LyryxStepDef['status'] => {
    if (stepOutcomes[idx]) return stepOutcomes[idx];
    if (idx === stepIdx && !feedback) return 'active';
    return 'locked';
  };

  const buildSteps = (): LyryxStepDef[] => {
    const step0Unlocked = Boolean(stepOutcomes[0]);
    const step2Unlocked = problem.reverseSolve ? Boolean(stepOutcomes[0]) : Boolean(stepOutcomes[2]);

    if (problem.reverseSolve) {
      return [
        {
          id: 'rev-c0',
          title: 'Build t = 0⁻ Pre-Switch Equivalent Circuit',
          subtitle: tasks.t0.prompt,
          status: statusOf(0),
          summary: 't = 0⁻ Circuit ✓',
          errorMessage: stepIdx === 0 ? stepError : null,
          renderBody: () => (
            <CircuitBuilderCanvas
              task={tasks.t0}
              value={page0Minus}
              onChange={(next) => {
                setPage0Minus(next);
                setCircuitGrade0(null);
                setStepError(null);
              }}
              disabled={statusOf(0) !== 'active'}
              gradeResult={circuitGrade0}
            />
          ),
          onCheck: () => {
            const res = gradeCircuitBuildTask(tasks.t0, page0Minus);
            setCircuitGrade0(res);
            if (res.correct) advanceStep(0, 'passed', 3);
            else recordStepMiss(0, null);
          },
          onRevealAndContinue: () => advanceStep(0, 'revealed', 3),
        },
        {
          id: 'rev-endpoints',
          title: `Solve Initial ${isCap ? 'v_C(0⁺)' : 'i_L(0⁺)'} & Final ${isCap ? 'v_C(∞)' : 'i_L(∞)'}`,
          status: statusOf(1),
          summary: `x(0⁺)=${formatCleanNumber(problem.x0Plus, 2)}, x(∞)=${formatCleanNumber(problem.xInf, 2)}`,
          errorMessage: stepIdx === 1 ? stepError : null,
          renderBody: () => (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold mb-1">
                  <EngText text={isCap ? 'v_C(0⁺) [V]' : 'i_L(0⁺) [A]'} />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(1) !== 'active'}
                  value={inX0}
                  onChange={(e) => setInX0(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">
                  <EngText text={isCap ? 'v_C(∞) [V]' : 'i_L(∞) [A]'} />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(1) !== 'active'}
                  value={inXInf}
                  onChange={(e) => setInXInf(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
            </div>
          ),
          onCheck: () => {
            const v0 = Number(inX0);
            const vInf = Number(inXInf);
            if (!inX0.trim() || !inXInf.trim() || Number.isNaN(v0) || Number.isNaN(vInf)) {
              recordStepMiss(1, 'Enter both numerical endpoints first.');
              return;
            }
            const ok =
              isNumericClose(v0, problem.x0Plus, 0.04, 0.1) &&
              isNumericClose(vInf, problem.xInf, 0.04, 0.12);
            if (ok) advanceStep(1, 'passed', 3);
            else {
              recordStepMiss(
                1,
                `Check continuity from your t = 0⁻ circuit and post-switch t → ∞ DC equilibrium.`,
              );
            }
          },
          onRevealAndContinue: () => {
            setInX0(String(formatCleanNumber(problem.x0Plus, 3)));
            setInXInf(String(formatCleanNumber(problem.xInf, 3)));
            advanceStep(1, 'revealed', 3);
          },
        },
        {
          id: 'rev-storage',
          title: `Solve Post-Switch R_Th & Unknown ${isCap ? 'C_x' : 'L_x'}`,
          subtitle: `Measured at t = ${problem.reverseTimeT1} s: ${problem.varName} = ${problem.reverseValAtT1.toFixed(3)} ${problem.unit}`,
          status: statusOf(2),
          summary: `R_Th=${formatCleanNumber(problem.rTh, 2)}Ω, ${isCap ? 'C_x' : 'L_x'}=${problem.storageVal}`,
          errorMessage: stepIdx === 2 ? stepError : null,
          renderBody: () => (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold mb-1">
                  <EngText text="R_Th (t > 0) [Ω]" />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(2) !== 'active'}
                  value={inRth}
                  onChange={(e) => setInRth(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold mb-1" style={{ color: 'var(--accent-terracotta)' }}>
                  <EngText text={isCap ? 'Unknown C_x [F]' : 'Unknown L_x [H]'} />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(2) !== 'active'}
                  value={inRevStorage}
                  onChange={(e) => setInRevStorage(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
            </div>
          ),
          onCheck: () => {
            const vr = Number(inRth);
            const val = Number(inRevStorage);
            if (!inRth.trim() || !inRevStorage.trim() || Number.isNaN(vr) || Number.isNaN(val)) {
              recordStepMiss(2, 'Enter both R_Th and the storage value.');
              return;
            }
            const ok =
              isNumericClose(vr, problem.rTh, 0.04, 0.5) &&
              isNumericClose(val, problem.storageVal, 0.04, 0.005);
            if (ok) advanceStep(2, 'passed', 3);
            else {
              recordStepMiss(
                2,
                `Check post-switch R_Th across ${isCap ? 'C' : 'L'}, solve τ from x(t₁) = x(∞) + [x(0⁺)−x(∞)]e^(-t₁/τ), then extract ${isCap ? 'C_x = τ/R_Th' : 'L_x = τ·R_Th'}.`,
              );
            }
          },
          onRevealAndContinue: () => {
            setInRth(String(formatCleanNumber(problem.rTh, 2)));
            setInRevStorage(String(problem.storageVal));
            advanceStep(2, 'revealed', 3);
          },
        },
      ];
    }

    const total = 5;
    void step0Unlocked;
    void step2Unlocked;

    return [
      {
        id: 'build-t0m',
        title: 'Build t = 0⁻ Pre-Switch Equivalent Circuit',
        subtitle: tasks.t0.prompt,
        status: statusOf(0),
        summary: 't = 0⁻ Circuit ✓',
        errorMessage: stepIdx === 0 ? stepError : null,
        renderBody: () => (
          <CircuitBuilderCanvas
            task={tasks.t0}
            value={page0Minus}
            onChange={(next) => {
              setPage0Minus(next);
              setCircuitGrade0(null);
              setStepError(null);
            }}
            disabled={statusOf(0) !== 'active'}
            gradeResult={circuitGrade0}
          />
        ),
        onCheck: () => {
          const res = gradeCircuitBuildTask(tasks.t0, page0Minus);
          setCircuitGrade0(res);
          if (res.correct) advanceStep(0, 'passed', total);
          else recordStepMiss(0, null);
        },
        onRevealAndContinue: () => advanceStep(0, 'revealed', total),
      },
      {
        id: 'num-x0',
        title: `Compute Continuity Initial Condition ${isCap ? 'v_C(0⁺)' : 'i_L(0⁺)'}`,
        subtitle: `Solve your t = 0⁻ DC equivalent circuit to find ${isCap ? 'v_C(0⁻) = v_C(0⁺)' : 'i_L(0⁻) = i_L(0⁺)'}.`,
        status: statusOf(1),
        summary: `${formatCleanNumber(problem.x0Plus, 2)} ${problem.unit}`,
        errorMessage: stepIdx === 1 ? stepError : null,
        renderBody: () => (
          <div>
            <label className="block text-xs font-bold mb-1">
              <EngText text={isCap ? 'v_C(0⁺) [V]' : 'i_L(0⁺) [A]'} />
            </label>
            <input
              type="number"
              step="any"
              disabled={statusOf(1) !== 'active'}
              value={inX0}
              onChange={(e) => setInX0(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums text-xs"
            />
          </div>
        ),
        onCheck: () => {
          const v0 = Number(inX0);
          if (!inX0.trim() || Number.isNaN(v0)) {
            recordStepMiss(1, 'Enter a valid number.');
            return;
          }
          if (isNumericClose(v0, problem.x0Plus, 0.04, 0.1)) advanceStep(1, 'passed', total);
          else recordStepMiss(1, `Not quite — solve your t = 0⁻ circuit for ${isCap ? 'capacitor voltage v_C' : 'inductor current i_L'}.`);
        },
        onRevealAndContinue: () => {
          setInX0(String(formatCleanNumber(problem.x0Plus, 3)));
          advanceStep(1, 'revealed', total);
        },
      },
      {
        id: 'build-tinf',
        title: 'Build t → ∞ Post-Switch Equivalent Circuit',
        subtitle: tasks.tInf.prompt,
        status: statusOf(2),
        summary: 't → ∞ Circuit ✓',
        errorMessage: stepIdx === 2 ? stepError : null,
        renderBody: () => (
          <CircuitBuilderCanvas
            task={tasks.tInf}
            value={pageInf}
            onChange={(next) => {
              setPageInf(next);
              setCircuitGradeInf(null);
              setStepError(null);
            }}
            disabled={statusOf(2) !== 'active'}
            gradeResult={circuitGradeInf}
          />
        ),
        onCheck: () => {
          const res = gradeCircuitBuildTask(tasks.tInf, pageInf);
          setCircuitGradeInf(res);
          if (res.correct) advanceStep(2, 'passed', total);
          else recordStepMiss(2, null);
        },
        onRevealAndContinue: () => advanceStep(2, 'revealed', total),
      },
      {
        id: 'num-xinf',
        title: `Compute Post-Switch Equilibrium ${isCap ? 'v_C(∞)' : 'i_L(∞)'}`,
        subtitle: 'Solve your post-switch t → ∞ DC equivalent circuit.',
        status: statusOf(3),
        summary: `${formatCleanNumber(problem.xInf, 2)} ${problem.unit}`,
        errorMessage: stepIdx === 3 ? stepError : null,
        renderBody: () => (
          <div>
            <label className="block text-xs font-bold mb-1">
              <EngText text={isCap ? 'v_C(∞) [V]' : 'i_L(∞) [A]'} />
            </label>
            <input
              type="number"
              step="any"
              disabled={statusOf(3) !== 'active'}
              value={inXInf}
              onChange={(e) => setInXInf(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums text-xs"
            />
          </div>
        ),
        onCheck: () => {
          const vInf = Number(inXInf);
          if (!inXInf.trim() || Number.isNaN(vInf)) {
            recordStepMiss(3, 'Enter a valid number.');
            return;
          }
          if (isNumericClose(vInf, problem.xInf, 0.04, 0.12)) advanceStep(3, 'passed', total);
          else recordStepMiss(3, `Check KCL/divider on your post-switch t → ∞ equivalent circuit.`);
        },
        onRevealAndContinue: () => {
          setInXInf(String(formatCleanNumber(problem.xInf, 3)));
          advanceStep(3, 'revealed', total);
        },
      },
      {
        id: 'num-rth-tau',
        title: 'Compute Post-Switch R_Th & Time Constant τ',
        subtitle:
          problem.tier >= 5 && isCap
            ? 'Find Thévenin resistance across C, τ = R_Th·C, and final stored energy w_C(∞) = ½ C v_C(∞)².'
            : `Zero independent sources across ${isCap ? 'C' : 'L'} in the post-switch circuit to find R_Th and τ.`,
        status: statusOf(4),
        summary: `R_Th=${formatCleanNumber(problem.rTh, 1)}Ω, τ=${formatCleanNumber(problem.tau, 2)}s`,
        errorMessage: stepIdx === 4 ? stepError : null,
        renderBody: () => (
          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold mb-1">
                  <EngText text="R_Th (t > 0) [Ω]" />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(4) !== 'active'}
                  value={inRth}
                  onChange={(e) => setInRth(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Time Constant τ [s]</label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(4) !== 'active'}
                  value={inTau}
                  onChange={(e) => setInTau(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
            </div>
            {problem.tier >= 5 && isCap && (
              <div>
                <label className="block font-bold mb-1">Final Stored Energy w(∞) [J]:</label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(4) !== 'active'}
                  value={inWInf}
                  onChange={(e) => setInWInf(e.target.value)}
                  placeholder="Energy in J"
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
            )}
          </div>
        ),
        onCheck: () => {
          const vr = Number(inRth);
          const vt = Number(inTau);
          if (!inRth.trim() || !inTau.trim() || Number.isNaN(vr) || Number.isNaN(vt)) {
            recordStepMiss(4, 'Enter both R_Th and τ.');
            return;
          }
          let energyOk = true;
          if (problem.tier >= 5 && isCap) {
            const wVal = Number(inWInf);
            if (!inWInf.trim() || Number.isNaN(wVal)) {
              recordStepMiss(4, 'Also enter final stored energy w(∞).');
              return;
            }
            energyOk = isNumericClose(wVal, problem.wInfJ, 0.04, 0.01);
          }
          const ok =
            isNumericClose(vr, problem.rTh, 0.04, 0.5) &&
            isNumericClose(vt, problem.tau, 0.04, 0.06) &&
            energyOk;
          if (ok) advanceStep(4, 'passed', total);
          else {
            recordStepMiss(
              4,
              `Check post-switch R_Th across ${isCap ? 'C' : 'L'} and ${isCap ? 'τ = R_Th · C' : 'τ = L / R_Th'}${problem.tier >= 5 && isCap ? ', plus w(∞) = ½ C v_C(∞)²' : ''}.`,
            );
          }
        },
        onRevealAndContinue: () => {
          setInRth(String(formatCleanNumber(problem.rTh, 2)));
          setInTau(String(formatCleanNumber(problem.tau, 3)));
          if (problem.tier >= 5 && isCap) setInWInf(String(formatCleanNumber(problem.wInfJ, 4)));
          advanceStep(4, 'revealed', total);
        },
      },
    ];
  };

  const lyryxSteps = buildSteps();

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

        {/* Schematic Stage Selector (Equivalent stage views unlock as you build/pass them!) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => setStageView('original')}
            style={
              stageView === 'original'
                ? {
                    borderColor: 'var(--accent-gold)',
                    backgroundColor: 'var(--bg-surface-soft)',
                    color: 'var(--accent-gold)',
                  }
                : undefined
            }
            className={`p-2 skewl-tactile-btn text-left ${
              stageView === 'original' ? '' : 'skewl-surface opacity-85'
            }`}
          >
            <div className="text-[11px] font-bold font-mono-eng">Original</div>
            <div className="text-[10px] opacity-80">Full Circuit</div>
          </button>
          {(
            [
              ['t0-minus', '1. t = 0⁻', Boolean(stepOutcomes[0] || feedback)],
              ['t0-plus', '2. t = 0⁺', Boolean(feedback)],
              ['t-inf', '3. t → ∞', Boolean(stepOutcomes[problem.reverseSolve ? 0 : 2] || feedback)],
            ] as const
          ).map(([st, title, unlocked]) => (
            <button
              key={st}
              type="button"
              disabled={!unlocked}
              onClick={() => setStageView(st)}
              style={
                stageView === st
                  ? {
                      borderColor: 'var(--accent-gold)',
                      backgroundColor: 'var(--bg-surface-soft)',
                      color: 'var(--accent-gold)',
                    }
                  : undefined
              }
              className={`p-2 skewl-tactile-btn text-left disabled:opacity-40 ${
                stageView === st ? '' : 'skewl-surface opacity-80 hover:opacity-100'
              }`}
              title={unlocked ? 'Inspect solved stage schematic' : 'Complete this stage step to unlock'}
            >
              <div className="text-[11px] font-bold font-mono-eng">{title}</div>
              <div className="text-[10px] opacity-80">{unlocked ? 'Unlocked' : 'Locked 🔒'}</div>
            </button>
          ))}
        </div>

        <CircuitSchematicSVG
          netlist={displayNetlist}
          solved={stageView === 'original' ? undefined : stageSolved}
          showSolvedValues={Boolean(feedback?.checked) && stageView !== 'original'}
        />

        <div className="skewl-card p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-display-ghibli font-bold">
              Complete Response Trajectory: <MathTex tex={problem.varName} />
            </span>
            <span className="font-mono-eng tabular-nums skewl-accent-text font-bold">
              {feedback?.checked
                ? `t = ${waveform.scrubT.toFixed(2)} s (${scrubFrac.toFixed(1)}τ) → ${waveform.scrubVal.toFixed(2)} ${problem.unit}`
                : 'Complete all steps to unlock trajectory & exact τ'}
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
              Complete the step-by-step circuit builds and calculations (<EngText text={isCap ? 'v_C(0⁺), v_C(∞)' : 'i_L(0⁺), i_L(∞)'} />,{' '}
              <EngText text="R_Th" />, and <EngText text={problem.reverseSolve ? (isCap ? 'C_x' : 'L_x') : 'τ'} />) to unlock the live response plot.
            </div>
          )}
        </div>
      </div>

      {/* Right Pane: Lyryx Step-by-Step + Circuit Builder */}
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

          <LyryxStepper
            steps={lyryxSteps}
            mistakesOnActiveStep={stepMistakes[stepIdx] ?? 0}
            headerBadge="One Step at a Time"
          />

          {feedback && (
            <div
              className="rounded-[10px] p-3.5 border-[1.5px] skewl-surface-soft text-xs space-y-2.5"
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
                  <EngText
                    text={
                      problem.reverseSolve
                        ? `Expected ${problem.storageVal} (${problem.storageDisplay})`
                        : `x(0⁺)=${formatCleanNumber(problem.x0Plus, 2)}${problem.unit}, x(∞)=${formatCleanNumber(problem.xInf, 2)}${problem.unit}, R_Th=${formatCleanNumber(problem.rTh, 1)}Ω, τ=${formatCleanNumber(problem.tau, 2)}s${isCap && problem.tier >= 5 ? `, w(∞)=${formatCleanNumber(problem.wInfJ, 3)}J` : ''}`
                    }
                  />
                </span>
              </div>
              <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                <div className="font-display-ghibli font-bold text-xs">Complete Transient Summary:</div>
                <p>
                  • <strong>Step 1 (Pre-switch 0⁻ ⇒ 0⁺):</strong>{' '}
                  <EngText
                    text={`${isCap ? 'v_C(0⁺) = v_C(0⁻)' : 'i_L(0⁺) = i_L(0⁻)'} = ${problem.x0Plus.toFixed(3)} ${problem.unit}.`}
                  />
                </p>
                <p>
                  • <strong>Step 2 (Equilibrium ∞):</strong> {isCap ? 'C open' : 'L shorted'} → x(∞) = <strong>{problem.xInf.toFixed(3)} {problem.unit}</strong>.
                </p>
                <p>
                  • <strong>Step 3 (<EngText text="Post-switch R_Th & τ" />):</strong>{' '}
                  <EngText
                    text={`R_Th = ${problem.rTh.toFixed(2)} Ω, τ = ${problem.tau.toFixed(3)} s.`}
                  />
                </p>
              </div>
              <button
                type="button"
                onClick={onNextQuestion}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold"
              >
                <span>{feedback.correct ? `Next Challenge (Tier ${tier})` : `Try Next (Tier ${tier})`}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
