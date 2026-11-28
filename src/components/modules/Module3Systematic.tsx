import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Delete,
  Grid3x3,
  Lasso,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  generateMod3Problem,
  type Mod3Problem,
  type Mod3ScenarioType,
} from '../../engine/circuitGenerators';
import {
  formatCleanNumber,
  getDifficultyTier,
  isNumericClose,
  pickNaturalVariety,
} from '../../engine/curriculum';
import { checkLinearEquationEquivalence } from '../../engine/equationChecker';
import { solveCircuit } from '../../engine/solver';
import type { DifficultyTier } from '../../engine/types';
import { EngText } from '../common/EngText';
import { LyryxStepper, type LyryxStepDef } from '../common/LyryxStepper';
import { MathTex } from '../common/MathTex';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';

type Mod3Subject = 'nodal-standard' | 'nodal-supernode' | 'mesh-supermesh';

function scenarioForSubject(subj: Mod3Subject, tier: DifficultyTier): Mod3ScenarioType {
  if (subj === 'nodal-standard') {
    if (tier >= 5) return 'nodal-honours-dual-dep';
    if (tier >= 3) return 'nodal-midterm24-q2';
    if (tier === 2) return 'nodal-3node-dep';
    return 'nodal-1node';
  }
  if (subj === 'nodal-supernode') {
    if (tier >= 6) return 'beyond-extended-supernode';
    if (tier === 5) return 'assign2-coupled-supernode';
    if (tier === 4) return 'nodal-dep-supernode';
    if (tier === 3) return 'nodal-supernode-bridge';
    if (tier === 2) return 'nodal-supernode';
    return 'nodal-supernode-2node';
  }
  if (tier >= 6) return 'mesh-honours-2x2';
  if (tier === 5) return 'mesh-final24-q1';
  if (tier === 4) return 'mesh-dep-supermesh';
  if (tier === 3) return 'mesh-2d-stacked';
  if (tier === 2) return 'mesh-supermesh';
  return 'mesh-2mesh-basic';
}

export const Module3Systematic: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subjectId: Mod3Subject =
    activeSubject === 'nodal-supernode' || activeSubject === 'mesh-supermesh'
      ? activeSubject
      : 'nodal-standard';

  const [problem, setProblem] = useState<Mod3Problem>(() =>
    generateMod3Problem(scenarioForSubject(subjectId, tier), pickNaturalVariety(tier), tier),
  );

  const [lassoIds, setLassoIds] = useState<string[]>([]);
  const [eqInputs, setEqInputs] = useState<Record<number, string>>({});
  const [numInputs, setNumInputs] = useState<Record<string, string>>({});
  const [reverseInput, setReverseInput] = useState('');
  const [openHints, setOpenHints] = useState<Record<number, boolean>>({});

  // Lyryx progressive state
  const [stepIdx, setStepIdx] = useState(0);
  const [stepOutcomes, setStepOutcomes] = useState<Record<number, 'passed' | 'revealed'>>({});
  const [stepMistakes, setStepMistakes] = useState<Record<number, number>>({});
  const [stepError, setStepError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const loadNew = (subj: Mod3Subject, targetTier: DifficultyTier) => {
    const sc = scenarioForSubject(subj, targetTier);
    setProblem(generateMod3Problem(sc, pickNaturalVariety(targetTier), targetTier));
    setLassoIds([]);
    setEqInputs({});
    setNumInputs({});
    setReverseInput('');
    setOpenHints({});
    setStepIdx(0);
    setStepOutcomes({});
    setStepMistakes({});
    setStepError(null);
    setFeedback(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subjectId] ?? 0);
    loadNew(subjectId, subjTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subjectId]);

  const solved = useMemo(() => solveCircuit(problem.netlist), [problem.netlist]);

  const insertEqToken = (eqIdx: number, token: string) => {
    setEqInputs((prev) => ({
      ...prev,
      [eqIdx]: `${prev[eqIdx] ?? ''}${token}`,
    }));
    setStepError(null);
  };

  const backspaceEqToken = (eqIdx: number) => {
    setEqInputs((prev) => {
      const cur = prev[eqIdx] ?? '';
      return { ...prev, [eqIdx]: cur.slice(0, -1) };
    });
  };

  const recordStepMiss = (idx: number, msg: string) => {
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

  const hasLasso = problem.requiresLasso && problem.lassoKind !== 'none';
  const eqOffset = hasLasso ? 1 : 0;
  const totalSteps = eqOffset + problem.equationSteps.length + 1;
  const isLassoStepActive = hasLasso && statusOf(0) === 'active';

  const buildSteps = (): LyryxStepDef[] => {
    const steps: LyryxStepDef[] = [];

    if (hasLasso) {
      steps.push({
        id: 'm3-lasso',
        title: `Draw ${problem.lassoKind === 'supernode' ? 'Supernode' : 'Supermesh'} Lasso`,
        subtitle: `Click or drag a lasso box on the schematic to enclose the ${
          problem.lassoKind === 'supernode'
            ? 'floating voltage source node pair'
            : 'meshes sharing a current source'
        }.`,
        status: statusOf(0),
        summary: `Selected: ${lassoIds.join(', ') || problem.requiredLassoIds.join(', ')}`,
        errorMessage: stepIdx === 0 ? stepError : null,
        renderBody: () => (
          <div className="space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg skewl-parchment">
              <div className="flex items-center gap-1.5 font-mono-eng font-bold">
                <Lasso className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
                <span>
                  Selected ({lassoIds.length}):{' '}
                  {lassoIds.length > 0 ? lassoIds.join(', ') : 'None yet — click schematic!'}
                </span>
              </div>
              {lassoIds.length > 0 && statusOf(0) === 'active' && (
                <button
                  type="button"
                  onClick={() => setLassoIds([])}
                  className="text-[11px] font-bold underline opacity-80 hover:opacity-100"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        ),
        onCheck: () => {
          const expectedSet = new Set(problem.requiredLassoIds);
          const gotSet = new Set(lassoIds);
          const exact =
            expectedSet.size === gotSet.size &&
            [...expectedSet].every((id) => gotSet.has(id));
          if (exact) advanceStep(0, 'passed', totalSteps);
          else {
            recordStepMiss(
              0,
              `Lasso must enclose the exact ${problem.lassoKind} elements (${problem.requiredLassoIds.length} items).`,
            );
          }
        },
        onRevealAndContinue: () => {
          setLassoIds([...problem.requiredLassoIds]);
          advanceStep(0, 'revealed', totalSteps);
        },
      });
    }

    problem.equationSteps.forEach((eqPrompt, eqIdx) => {
      const idx = eqOffset + eqIdx;
      const val = eqInputs[eqIdx] ?? '';
      const active = statusOf(idx) === 'active';

      steps.push({
        id: `m3-eq-${eqPrompt.id}`,
        title: eqPrompt.title,
        subtitle: 'Write the linear equation using numeric component values and the circuit variables below.',
        status: statusOf(idx),
        summary: val || eqPrompt.acceptedEquations[0],
        errorMessage: stepIdx === idx ? stepError : null,
        renderBody: () => (
          <div className="space-y-2.5 text-xs">
            <div className="p-2.5 rounded-lg skewl-parchment space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider opacity-70">
                  Method Hint
                </span>
                <button
                  type="button"
                  onClick={() => setOpenHints((p) => ({ ...p, [eqIdx]: !p[eqIdx] }))}
                  className="text-[11px] font-bold underline"
                >
                  {openHints[eqIdx] ? 'Hide Hint' : 'Show Hint'}
                </button>
              </div>
              {openHints[eqIdx] && <MathTex tex={eqPrompt.hintTex} block />}
            </div>

            <input
              type="text"
              disabled={!active}
              value={val}
              onChange={(e) => {
                setEqInputs((p) => ({ ...p, [eqIdx]: e.target.value }));
                setStepError(null);
              }}
              placeholder={eqPrompt.placeholder}
              className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng text-xs"
            />

            {val.trim() && (
              <div className="px-2.5 py-1.5 rounded-md skewl-surface-soft text-[11px] font-mono-eng opacity-90">
                Preview: <EngText text={val} />
              </div>
            )}

            {active && (
              <div className="flex flex-wrap gap-1.5">
                {eqPrompt.variables.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insertEqToken(eqIdx, v)}
                    className="px-2 py-1 rounded border text-[11px] font-mono-eng font-bold skewl-surface-soft hover:bg-black/5"
                  >
                    <EngText text={v} />
                  </button>
                ))}
                {[' + ', ' - ', ' = ', '(', ')', '/', '0'].map((op) => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => insertEqToken(eqIdx, op)}
                    className="px-2 py-1 rounded border text-[11px] font-mono-eng font-bold skewl-surface-soft hover:bg-black/5"
                  >
                    {op.trim() || op}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => backspaceEqToken(eqIdx)}
                  className="px-2 py-1 rounded border text-[11px] font-bold skewl-surface-soft hover:bg-black/5 inline-flex items-center"
                  title="Backspace"
                >
                  <Delete className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ),
        onCheck: () => {
          const checkRes = checkLinearEquationEquivalence(
            val,
            eqPrompt.acceptedEquations,
            eqPrompt.variables,
          );
          if (checkRes.isValid) {
            advanceStep(idx, 'passed', totalSteps);
          } else {
            recordStepMiss(idx, checkRes.message);
          }
        },
        onRevealAndContinue: () => {
          setEqInputs((p) => ({ ...p, [eqIdx]: eqPrompt.acceptedEquations[0] ?? '' }));
          advanceStep(idx, 'revealed', totalSteps);
        },
      });
    });

    // Final numerical step
    const finalIdx = eqOffset + problem.equationSteps.length;
    steps.push({
      id: 'm3-solve-values',
      title: problem.reverseUnknown
        ? `Solve Reverse-Engineered Unknown ${problem.reverseUnknown.symbol}`
        : 'Solve Linear System for Unknowns',
      subtitle: problem.reverseUnknown
        ? `Given ${problem.reverseUnknown.givenDisplay}, back-solve the system matrix for ${problem.reverseUnknown.symbol}.`
        : 'Solve the matrix system above numerically for each unknown.',
      status: statusOf(finalIdx),
      summary: problem.reverseUnknown
        ? `${problem.reverseUnknown.symbol} = ${formatCleanNumber(problem.reverseUnknown.expectedValue, 2)} ${problem.reverseUnknown.unit}`
        : problem.targetVars
            .map((tv) => `${tv.varName}=${formatCleanNumber(tv.value, 2)}${tv.unit}`)
            .join(', '),
      errorMessage: stepIdx === finalIdx ? stepError : null,
      renderBody: () => (
        <div className="space-y-3 text-xs">
          {problem.matrixLatex && (
            <div className="p-2.5 rounded-lg skewl-parchment overflow-x-auto">
              <MathTex tex={problem.matrixLatex} block />
            </div>
          )}

          {problem.reverseUnknown ? (
            <div>
              <div className="p-2 rounded-lg skewl-surface-soft mb-2 text-[11px] font-bold">
                Given Measurement: <EngText text={problem.reverseUnknown.givenDisplay} />
              </div>
              <label className="block font-bold mb-1" style={{ color: 'var(--accent-terracotta)' }}>
                <EngText text={`${problem.reverseUnknown.symbol} [${problem.reverseUnknown.unit}]`} />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(finalIdx) !== 'active'}
                value={reverseInput}
                onChange={(e) => setReverseInput(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {problem.targetVars.map((tv) => (
                <div key={tv.varName}>
                  <label className="block font-bold mb-1">
                    <EngText text={`${tv.label} (${tv.varName}) [${tv.unit}]`} />
                  </label>
                  <input
                    type="number"
                    step="any"
                    disabled={statusOf(finalIdx) !== 'active'}
                    value={numInputs[tv.varName] ?? ''}
                    onChange={(e) =>
                      setNumInputs((p) => ({ ...p, [tv.varName]: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      ),
      onCheck: () => {
        if (problem.reverseUnknown) {
          const val = Number(reverseInput);
          if (!reverseInput.trim() || Number.isNaN(val)) {
            recordStepMiss(finalIdx, 'Enter a valid numeric value.');
            return;
          }
          if (isNumericClose(val, problem.reverseUnknown.expectedValue, 0.04, 0.15)) {
            advanceStep(finalIdx, 'passed', totalSteps);
          } else {
            recordStepMiss(finalIdx, 'Substitute the given measurement directly into your KCL/KVL matrix equations.');
          }
          return;
        }

        const missing = problem.targetVars.some((tv) => {
          const raw = numInputs[tv.varName] ?? '';
          return !raw.trim() || Number.isNaN(Number(raw));
        });
        if (missing) {
          recordStepMiss(finalIdx, 'Fill in all target variables first.');
          return;
        }
        const allOk = problem.targetVars.every((tv) =>
          isNumericClose(Number(numInputs[tv.varName]), tv.value, 0.04, 0.12),
        );
        if (allOk) advanceStep(finalIdx, 'passed', totalSteps);
        else recordStepMiss(finalIdx, 'Solve the linear matrix carefully (check signs and Cramer’s rule / Gaussian elimination).');
      },
      onRevealAndContinue: () => {
        if (problem.reverseUnknown) {
          setReverseInput(String(formatCleanNumber(problem.reverseUnknown.expectedValue, 3)));
        } else {
          const filled: Record<string, string> = {};
          problem.targetVars.forEach((tv) => {
            filled[tv.varName] = String(formatCleanNumber(tv.value, 3));
          });
          setNumInputs(filled);
        }
        advanceStep(finalIdx, 'revealed', totalSteps);
      },
    });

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
                ['nodal-standard', '1. Standard Nodal'],
                ['nodal-supernode', '2. Supernode'],
                ['mesh-supermesh', '3. Mesh & Supermesh'],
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
                  <Grid3x3 className="w-3.5 h-3.5" />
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

        <CircuitSchematicSVG
          netlist={problem.netlist}
          solved={solved}
          showSolvedValues={Boolean(feedback?.checked)}
          lassoMode={isLassoStepActive && problem.lassoKind !== 'none' ? problem.lassoKind : null}
          selectedLassoIds={lassoIds}
          onToggleLassoId={(id) => {
            if (!isLassoStepActive) return;
            setLassoIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
            );
            setStepError(null);
          }}
          onLassoBatchSelect={(ids) => {
            if (!isLassoStepActive) return;
            setLassoIds(ids);
            setStepError(null);
          }}
        />
      </div>

      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-display-ghibli font-bold">
              {problem.analysisMode === 'nodal' ? 'Systematic Nodal Analysis' : 'Systematic Mesh Analysis'} (Tier {problem.tier})
            </h3>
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
                      problem.reverseUnknown
                        ? `Expected ${problem.reverseUnknown.symbol} = ${formatCleanNumber(problem.reverseUnknown.expectedValue, 2)} ${problem.reverseUnknown.unit}`
                        : `Solved: ${problem.targetVars.map((tv) => `${tv.varName}=${formatCleanNumber(tv.value, 2)}${tv.unit}`).join(', ')}`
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
