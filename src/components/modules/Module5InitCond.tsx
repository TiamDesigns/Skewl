import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import {
  buildSwitchingTask,
  gradeCircuitBuildTask,
  type CircuitGradeResult,
} from '../../engine/circuitBuilderGrader';
import {
  generateMod5InitCondProblem,
  type Mod5InitCondProblem,
  type Mod5Stage,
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

type Mod5Subject = 'lc-basic' | 'assign7-multi-storage';

export const Module5InitCond: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subjectId: Mod5Subject =
    activeSubject === 'assign7-multi-storage' ? 'assign7-multi-storage' : 'lc-basic';

  const [problem, setProblem] = useState<Mod5InitCondProblem>(() =>
    generateMod5InitCondProblem(pickNaturalVariety(tier), tier, subjectId),
  );
  const [stageView, setStageView] = useState<'original' | Mod5Stage>('original');

  const [inIL0, setInIL0] = useState('');
  const [inVC1, setInVC1] = useState('');
  const [inVC2, setInVC2] = useState('');
  const [inVL0Plus, setInVL0Plus] = useState('');
  const [inIC10Plus, setInIC10Plus] = useState('');
  const [inIaInf, setInIaInf] = useState('');
  const [inRev, setInRev] = useState('');

  const [stepIdx, setStepIdx] = useState(0);
  const [stepOutcomes, setStepOutcomes] = useState<Record<number, 'passed' | 'revealed'>>({});
  const [stepMistakes, setStepMistakes] = useState<Record<number, number>>({});
  const [stepError, setStepError] = useState<string | null>(null);
  const [circuitGrade0m, setCircuitGrade0m] = useState<CircuitGradeResult | null>(null);
  const [circuitGrade0p, setCircuitGrade0p] = useState<CircuitGradeResult | null>(null);
  const [circuitGradeInf, setCircuitGradeInf] = useState<CircuitGradeResult | null>(null);
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const isMulti = problem.kind === 'assign7-multi-storage';

  const tasks = useMemo(() => {
    const n0m = problem.buildNetlistForStage('t0-minus');
    const n0p = problem.buildNetlistForStage('t0-plus');
    const nInf = problem.buildNetlistForStage('t-inf');

    const t0m = buildSwitchingTask({
      stage: 't0-minus',
      baseNetlist: n0m,
      stageNetlist: n0m,
    });

    const capVoltages: Record<string, number> = { c1: problem.vC10Minus };
    if (isMulti && problem.vC20Minus !== undefined) {
      capVoltages.c2 = problem.vC20Minus;
    }

    const t0p = buildSwitchingTask({
      stage: 't0-plus',
      baseNetlist: n0m,
      stageNetlist: n0p,
      capacitorVoltages: capVoltages,
      inductorCurrents: { l1: problem.iL0Minus },
    });

    const tInf = buildSwitchingTask({
      stage: 't-inf',
      baseNetlist: n0m,
      stageNetlist: nInf,
    });

    return { t0m, t0p, tInf };
  }, [problem, isMulti]);

  const [page0m, setPage0m] = useState<ScratchPageData>(() => tasks.t0m.starterPage);
  const [page0p, setPage0p] = useState<ScratchPageData>(() => tasks.t0p.starterPage);
  const [pageInf, setPageInf] = useState<ScratchPageData>(() => tasks.tInf.starterPage);

  useEffect(() => {
    setPage0m(tasks.t0m.starterPage);
    setPage0p(tasks.t0p.starterPage);
    setPageInf(tasks.tInf.starterPage);
  }, [tasks]);

  const loadNew = (kind: Mod5Subject, targetTier: typeof tier) => {
    setProblem(generateMod5InitCondProblem(pickNaturalVariety(targetTier), targetTier, kind));
    setStageView('original');
    setInIL0('');
    setInVC1('');
    setInVC2('');
    setInVL0Plus('');
    setInIC10Plus('');
    setInIaInf('');
    setInRev('');
    setStepIdx(0);
    setStepOutcomes({});
    setStepMistakes({});
    setStepError(null);
    setCircuitGrade0m(null);
    setCircuitGrade0p(null);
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
    if (problem.reverseSolve) {
      const total = 2;
      const revSym = problem.reverseSymbol ?? 'Unknown';
      const revExp = problem.reverseExpected ?? 0;
      const revUnit = problem.reverseUnit ? ` [${problem.reverseUnit}]` : '';
      return [
        {
          id: 'm5-rev-build',
          title: 'Build t = 0⁻ Pre-Switch Steady-State Equivalent',
          subtitle: tasks.t0m.prompt,
          status: statusOf(0),
          summary: 't = 0⁻ Circuit ✓',
          errorMessage: stepIdx === 0 ? stepError : null,
          renderBody: () => (
            <CircuitBuilderCanvas
              task={tasks.t0m}
              value={page0m}
              onChange={(next) => {
                setPage0m(next);
                setCircuitGrade0m(null);
                setStepError(null);
              }}
              disabled={statusOf(0) !== 'active'}
              gradeResult={circuitGrade0m}
            />
          ),
          onCheck: () => {
            const res = gradeCircuitBuildTask(tasks.t0m, page0m);
            setCircuitGrade0m(res);
            if (res.correct) advanceStep(0, 'passed', total);
            else recordStepMiss(0, null);
          },
          onRevealAndContinue: () => advanceStep(0, 'revealed', total),
        },
        {
          id: 'm5-rev-solve',
          title: `Reverse-Solve Unknown ${revSym}`,
          subtitle:
            problem.reversePrompt ??
            `Use the measured continuity condition at t = 0⁻/0⁺ to solve for ${revSym}.`,
          status: statusOf(1),
          summary: `${revSym} = ${formatCleanNumber(revExp, 2)}${revUnit ? ` ${problem.reverseUnit}` : ''}`,
          errorMessage: stepIdx === 1 ? stepError : null,
          renderBody: () => (
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--accent-terracotta)' }}>
                <EngText text={`Solve ${revSym}${revUnit}`} />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(1) !== 'active'}
                value={inRev}
                onChange={(e) => setInRev(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums text-xs"
              />
            </div>
          ),
          onCheck: () => {
            const val = Number(inRev);
            if (!inRev.trim() || Number.isNaN(val)) {
              recordStepMiss(1, 'Enter a valid numeric value first.');
              return;
            }
            if (isNumericClose(val, revExp, 0.04, 0.15)) {
              advanceStep(1, 'passed', total);
            } else {
              recordStepMiss(1, `Not quite — solve the t = 0⁻ equivalent circuit backwards for ${revSym}.`);
            }
          },
          onRevealAndContinue: () => {
            setInRev(String(formatCleanNumber(revExp, 3)));
            advanceStep(1, 'revealed', total);
          },
        },
      ];
    }

    const total = isMulti ? 6 : 4;
    const steps: LyryxStepDef[] = [
      {
        id: 'm5-build-0m',
        title: 'Build t = 0⁻ Pre-Switch Steady-State Equivalent',
        subtitle: tasks.t0m.prompt,
        status: statusOf(0),
        summary: 't = 0⁻ Circuit ✓',
        errorMessage: stepIdx === 0 ? stepError : null,
        renderBody: () => (
          <CircuitBuilderCanvas
            task={tasks.t0m}
            value={page0m}
            onChange={(next) => {
              setPage0m(next);
              setCircuitGrade0m(null);
              setStepError(null);
            }}
            disabled={statusOf(0) !== 'active'}
            gradeResult={circuitGrade0m}
          />
        ),
        onCheck: () => {
          const res = gradeCircuitBuildTask(tasks.t0m, page0m);
          setCircuitGrade0m(res);
          if (res.correct) advanceStep(0, 'passed', total);
          else recordStepMiss(0, null);
        },
        onRevealAndContinue: () => advanceStep(0, 'revealed', total),
      },
      {
        id: 'm5-num-0m',
        title: 'Solve Continuity States at t = 0⁻ (= 0⁺)',
        subtitle: 'Solve your DC t = 0⁻ circuit for inductor current and capacitor voltage(s).',
        status: statusOf(1),
        summary: `i_L(0⁻)=${formatCleanNumber(problem.iL0Minus, 2)}A, v_C1=${formatCleanNumber(problem.vC10Minus, 2)}V`,
        errorMessage: stepIdx === 1 ? stepError : null,
        renderBody: () => (
          <div className={`grid ${isMulti ? 'grid-cols-3' : 'grid-cols-2'} gap-2.5 text-xs`}>
            <div>
              <label className="block font-bold mb-1">
                <EngText text="i_L(0⁻) [A]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(1) !== 'active'}
                value={inIL0}
                onChange={(e) => setInIL0(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">
                <EngText text={isMulti ? 'v_C1(0⁻) [V]' : 'v_C(0⁻) [V]'} />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(1) !== 'active'}
                value={inVC1}
                onChange={(e) => setInVC1(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
            {isMulti && (
              <div>
                <label className="block font-bold mb-1">
                  <EngText text="v_C2(0⁻) [V]" />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(1) !== 'active'}
                  value={inVC2}
                  onChange={(e) => setInVC2(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
            )}
          </div>
        ),
        onCheck: () => {
          const iL = Number(inIL0);
          const vC1 = Number(inVC1);
          const vC2 = Number(inVC2);
          if (!inIL0.trim() || !inVC1.trim() || Number.isNaN(iL) || Number.isNaN(vC1)) {
            recordStepMiss(1, 'Enter numeric values for i_L(0⁻) and v_C(0⁻).');
            return;
          }
          if (isMulti && (!inVC2.trim() || Number.isNaN(vC2))) {
            recordStepMiss(1, 'Enter v_C2(0⁻) as well.');
            return;
          }
          const ok =
            isNumericClose(iL, problem.iL0Minus, 0.04, 0.1) &&
            isNumericClose(vC1, problem.vC10Minus, 0.04, 0.15) &&
            (!isMulti || isNumericClose(vC2, problem.vC20Minus ?? 0, 0.04, 0.15));
          if (ok) advanceStep(1, 'passed', total);
          else {
            recordStepMiss(1, 'Check your t = 0⁻ circuit (C = open, L = short) using Ohm/KVL/KCL.');
          }
        },
        onRevealAndContinue: () => {
          setInIL0(String(formatCleanNumber(problem.iL0Minus, 3)));
          setInVC1(String(formatCleanNumber(problem.vC10Minus, 3)));
          if (isMulti && problem.vC20Minus !== undefined) {
            setInVC2(String(formatCleanNumber(problem.vC20Minus, 3)));
          }
          advanceStep(1, 'revealed', total);
        },
      },
      {
        id: 'm5-build-0p',
        title: 'Build t = 0⁺ Post-Switch Instantaneous Equivalent',
        subtitle: tasks.t0p.prompt,
        status: statusOf(2),
        summary: 't = 0⁺ Circuit ✓',
        errorMessage: stepIdx === 2 ? stepError : null,
        renderBody: () => (
          <CircuitBuilderCanvas
            task={tasks.t0p}
            value={page0p}
            onChange={(next) => {
              setPage0p(next);
              setCircuitGrade0p(null);
              setStepError(null);
            }}
            disabled={statusOf(2) !== 'active'}
            gradeResult={circuitGrade0p}
          />
        ),
        onCheck: () => {
          const res = gradeCircuitBuildTask(tasks.t0p, page0p);
          setCircuitGrade0p(res);
          if (res.correct) advanceStep(2, 'passed', total);
          else recordStepMiss(2, null);
        },
        onRevealAndContinue: () => advanceStep(2, 'revealed', total),
      },
      {
        id: 'm5-num-0p',
        title: 'Solve Discontinuous Post-Switch Values at t = 0⁺',
        subtitle: 'Solve your t = 0⁺ circuit for inductor voltage v_L(0⁺) and capacitor current i_C(0⁺).',
        status: statusOf(3),
        summary: `v_L(0⁺)=${formatCleanNumber(problem.vL0Plus, 2)}V, i_C(0⁺)=${formatCleanNumber(problem.iC10Plus, 2)}A`,
        errorMessage: stepIdx === 3 ? stepError : null,
        renderBody: () => (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-bold mb-1">
                <EngText text="v_L(0⁺) [V]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(3) !== 'active'}
                value={inVL0Plus}
                onChange={(e) => setInVL0Plus(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">
                <EngText text={isMulti ? 'i_C1(0⁺) [A]' : 'i_C(0⁺) [A]'} />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(3) !== 'active'}
                value={inIC10Plus}
                onChange={(e) => setInIC10Plus(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
          </div>
        ),
        onCheck: () => {
          const vL = Number(inVL0Plus);
          const iC = Number(inIC10Plus);
          if (!inVL0Plus.trim() || !inIC10Plus.trim() || Number.isNaN(vL) || Number.isNaN(iC)) {
            recordStepMiss(3, 'Enter both v_L(0⁺) and i_C(0⁺).');
            return;
          }
          const ok =
            isNumericClose(vL, problem.vL0Plus, 0.04, 0.15) &&
            isNumericClose(iC, problem.iC10Plus, 0.04, 0.15);
          if (ok) advanceStep(3, 'passed', total);
          else {
            recordStepMiss(3, 'Use your t = 0⁺ circuit: fixed v_C(0⁺) sources hold node voltages and fixed i_L(0⁺) holds inductor current.');
          }
        },
        onRevealAndContinue: () => {
          setInVL0Plus(String(formatCleanNumber(problem.vL0Plus, 3)));
          setInIC10Plus(String(formatCleanNumber(problem.iC10Plus, 3)));
          advanceStep(3, 'revealed', total);
        },
      },
    ];

    if (isMulti) {
      steps.push(
        {
          id: 'm5-build-inf',
          title: 'Build t → ∞ Final DC Equilibrium Equivalent',
          subtitle: tasks.tInf.prompt,
          status: statusOf(4),
          summary: 't → ∞ Circuit ✓',
          errorMessage: stepIdx === 4 ? stepError : null,
          renderBody: () => (
            <CircuitBuilderCanvas
              task={tasks.tInf}
              value={pageInf}
              onChange={(next) => {
                setPageInf(next);
                setCircuitGradeInf(null);
                setStepError(null);
              }}
              disabled={statusOf(4) !== 'active'}
              gradeResult={circuitGradeInf}
            />
          ),
          onCheck: () => {
            const res = gradeCircuitBuildTask(tasks.tInf, pageInf);
            setCircuitGradeInf(res);
            if (res.correct) advanceStep(4, 'passed', total);
            else recordStepMiss(4, null);
          },
          onRevealAndContinue: () => advanceStep(4, 'revealed', total),
        },
        {
          id: 'm5-num-inf',
          title: 'Solve Steady-State Output Current i_a(∞)',
          subtitle: 'Solve your post-switch t → ∞ DC equivalent circuit for i_a(∞).',
          status: statusOf(5),
          summary: `i_a(∞) = ${formatCleanNumber(problem.iaEqInf ?? 0, 2)} A`,
          errorMessage: stepIdx === 5 ? stepError : null,
          renderBody: () => (
            <div>
              <label className="block text-xs font-bold mb-1">
                <EngText text="i_a(∞) [A]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(5) !== 'active'}
                value={inIaInf}
                onChange={(e) => setInIaInf(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums text-xs"
              />
            </div>
          ),
          onCheck: () => {
            const val = Number(inIaInf);
            if (!inIaInf.trim() || Number.isNaN(val)) {
              recordStepMiss(5, 'Enter a valid numeric value for i_a(∞).');
              return;
            }
            if (isNumericClose(val, problem.iaEqInf ?? 0, 0.04, 0.12)) {
              advanceStep(5, 'passed', total);
            } else {
              recordStepMiss(5, 'Apply KVL/KCL on your t → ∞ circuit after switching (C = open, L = short).');
            }
          },
          onRevealAndContinue: () => {
            setInIaInf(String(formatCleanNumber(problem.iaEqInf ?? 0, 3)));
            advanceStep(5, 'revealed', total);
          },
        },
      );
    }

    return steps;
  };

  const lyryxSteps = buildSteps();

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5">
      <div className="@[920px]:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['lc-basic', '1. Single-Pair LC Switching'],
                ['assign7-multi-storage', '2. Multi-Storage Equilibrium'],
              ] as const
            ).map(([k, lbl]) => {
              const sStreak = subStreaks[k] ?? 0;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => onSelectSubject(k)}
                  style={
                    subjectId === k
                      ? { borderColor: 'var(--accent)', backgroundColor: 'var(--bg-surface-soft)', color: 'var(--accent)' }
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn text-xs font-bold ${
                    subjectId === k ? '' : 'skewl-surface opacity-75 hover:opacity-100'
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

        {/* Stage Previews Locked Until Built/Solved */}
        <div className={`grid grid-cols-2 ${isMulti ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-2`}>
          <button
            type="button"
            onClick={() => setStageView('original')}
            style={
              stageView === 'original'
                ? { borderColor: 'var(--accent-gold)', backgroundColor: 'var(--bg-surface-soft)', color: 'var(--accent-gold)' }
                : undefined
            }
            className={`p-2 skewl-tactile-btn text-left ${stageView === 'original' ? '' : 'skewl-surface opacity-85'}`}
          >
            <div className="text-[11px] font-bold font-mono-eng">Original</div>
            <div className="text-[10px] opacity-80">Full Circuit</div>
          </button>
          {(
            [
              ['t0-minus', '1. t = 0⁻', Boolean(stepOutcomes[0] || feedback)],
              ['t0-plus', '2. t = 0⁺', Boolean(stepOutcomes[2] || feedback)],
              ...(isMulti ? ([['t-inf', '3. t → ∞', Boolean(stepOutcomes[4] || feedback)]] as const) : []),
            ] as const
          ).map(([st, label, unlocked]) => (
            <button
              key={st}
              type="button"
              disabled={!unlocked}
              onClick={() => setStageView(st)}
              style={
                stageView === st
                  ? { borderColor: 'var(--accent-gold)', backgroundColor: 'var(--bg-surface-soft)', color: 'var(--accent-gold)' }
                  : undefined
              }
              className={`p-2 skewl-tactile-btn text-left disabled:opacity-40 ${
                stageView === st ? '' : 'skewl-surface opacity-80 hover:opacity-100'
              }`}
              title={unlocked ? 'Inspect stage equivalent schematic' : 'Complete this stage step to unlock'}
            >
              <div className="text-[11px] font-bold font-mono-eng">{label}</div>
              <div className="text-[10px] opacity-80">{unlocked ? 'Unlocked' : 'Locked 🔒'}</div>
            </button>
          ))}
        </div>

        <CircuitSchematicSVG
          netlist={displayNetlist}
          solved={stageView === 'original' ? undefined : stageSolved}
          showSolvedValues={Boolean(feedback?.checked) && stageView !== 'original'}
        />
      </div>

      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-display-ghibli font-bold">
              {isMulti ? `Multi-Storage Switching (Tier ${problem.tier})` : `LC Continuity & Switching (Tier ${problem.tier})`}
            </h3>
          </div>

          <div className="p-3 skewl-parchment">
            <MathTex
              tex="v_C(0^+) = v_C(0^-),\quad i_L(0^+) = i_L(0^-) \qquad (t = 0^-\text{ DC: } C\to\text{Open},\; L\to\text{Short})"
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
                        ? `Expected ${problem.reverseSymbol ?? 'Unknown'} = ${formatCleanNumber(problem.reverseExpected ?? 0, 2)}${problem.reverseUnit ? ` ${problem.reverseUnit}` : ''}`
                        : `i_L(0⁻)=${formatCleanNumber(problem.iL0Minus, 2)}A, v_C1(0⁻)=${formatCleanNumber(problem.vC10Minus, 2)}V, v_L(0⁺)=${formatCleanNumber(problem.vL0Plus, 2)}V, i_C1(0⁺)=${formatCleanNumber(problem.iC10Plus, 2)}A${isMulti && problem.iaEqInf !== undefined ? `, i_a(∞)=${formatCleanNumber(problem.iaEqInf, 2)}A` : ''}`
                    }
                  />
                </span>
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
