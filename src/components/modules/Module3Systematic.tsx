import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Delete,
  Lasso,
  Lock,
  RefreshCw,
  Unlock,
  XCircle,
} from 'lucide-react';
import {
  generateMod3Problem,
  type Mod3Problem,
  type Mod3ScenarioType,
} from '../../engine/circuitGenerators';
import { checkLinearEquationEquivalence } from '../../engine/equationChecker';
import { formatCleanNumber, getDifficultyTier, isNumericClose, pickNaturalVariety } from '../../engine/curriculum';
import { solveCircuit } from '../../engine/solver';
import type { DifficultyTier, EquationCheckResult } from '../../engine/types';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { TellegenBalanceBar } from '../schematic/TellegenBalanceBar';
import { MathTex } from '../common/MathTex';

type Mod3Subject = 'nodal-standard' | 'nodal-supernode' | 'mesh-supermesh';

function pickScenarioForSubject(subj: Mod3Subject, t: DifficultyTier): Mod3ScenarioType {
  if (subj === 'nodal-standard') {
    if (t === 1) return 'nodal-1node';
    if (t === 2) return 'nodal-standard';
    if (t === 3) return 'nodal-grounded-v';
    if (t === 4) return 'nodal-3node-dep';
    if (t === 5) return 'nodal-midterm24-q2';
    return 'nodal-honours-dual-dep';
  }
  if (subj === 'nodal-supernode') {
    if (t === 1) return 'nodal-supernode-2node';
    if (t === 2) return 'nodal-supernode-right';
    if (t === 3) return 'nodal-supernode-bridge';
    if (t === 4) return 'nodal-dep-supernode';
    if (t === 5) return 'assign2-coupled-supernode';
    return 'beyond-extended-supernode';
  }
  // mesh-supermesh
  if (t === 1) return 'mesh-2mesh-basic';
  if (t === 2) return 'mesh-2mesh-supermesh';
  if (t === 3) return 'mesh-2d-stacked';
  if (t === 4) return 'mesh-dep-supermesh';
  if (t === 5) return 'mesh-final24-q1';
  return 'mesh-honours-2x2';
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

  const [scenarioOverride, setScenarioOverride] = useState<Mod3ScenarioType | null>(null);
  const [problem, setProblem] = useState<Mod3Problem>(() =>
    generateMod3Problem(pickScenarioForSubject(subjectId, tier), pickNaturalVariety(tier), tier),
  );

  const [selectedLassoIds, setSelectedLassoIds] = useState<string[]>([]);
  const [lassoVerified, setLassoVerified] = useState(!problem.requiresLasso);
  const [lassoFeedback, setLassoFeedback] = useState<string | null>(null);

  const [eqInputs, setEqInputs] = useState<Record<string, string>>({});
  const [eqResults, setEqResults] = useState<Record<string, EquationCheckResult>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [equationsUnlocked, setEquationsUnlocked] = useState(false);
  const [activeEqStepId, setActiveEqStepId] = useState<string | null>(() => problem.equationSteps[0]?.id ?? null);
  const eqInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const [numInputs, setNumInputs] = useState<Record<string, string>>({});
  const [reverseInput, setReverseInput] = useState('');
  const [finalFeedback, setFinalFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const loadNewProblem = (scenario: Mod3ScenarioType, targetTier: DifficultyTier) => {
    const next = generateMod3Problem(scenario, pickNaturalVariety(targetTier), targetTier);
    setProblem(next);
    setSelectedLassoIds([]);
    setLassoVerified(!next.requiresLasso);
    setLassoFeedback(null);
    setEqInputs({});
    setEqResults({});
    setRevealedHints({});
    setEquationsUnlocked(false);
    setActiveEqStepId(next.equationSteps[0]?.id ?? null);
    setNumInputs({});
    setReverseInput('');
    setFinalFeedback(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subjectId] ?? 0);
    const scen = scenarioOverride ?? pickScenarioForSubject(subjectId, subjTier);
    loadNewProblem(scen, subjTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subjectId, scenarioOverride]);

  const solved = useMemo(() => solveCircuit(problem.netlist), [problem]);

  const handleToggleLassoId = (id: string) => {
    if (lassoVerified) return;
    setSelectedLassoIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    setLassoFeedback(null);
  };

  const handleBatchLasso = (ids: string[]) => {
    if (lassoVerified) return;
    setSelectedLassoIds(ids);
    setLassoFeedback(null);
  };

  const handleVerifyLasso = () => {
    const req = new Set(problem.requiredLassoIds);
    const sel = new Set(selectedLassoIds);
    const exactMatch = req.size === sel.size && [...req].every((id) => sel.has(id));

    if (exactMatch) {
      setLassoVerified(true);
      setLassoFeedback(
        problem.lassoKind === 'supernode'
          ? `Supernode lasso verified (${problem.requiredLassoIds.length} nodes combined)!`
          : 'Supermesh lasso verified! Interior current source enclosed.',
      );
    } else {
      setLassoFeedback(
        problem.lassoKind === 'supernode'
          ? `Select the exact ${problem.requiredLassoIds.length} non-ground nodes linked by floating voltage source(s).`
          : 'Select the two adjacent meshes that share the interior current source.',
      );
    }
  };

  const handleCheckEquation = (stepId: string) => {
    const step = problem.equationSteps.find((s) => s.id === stepId);
    if (!step) return;
    const result = checkLinearEquationEquivalence(
      eqInputs[stepId] ?? '',
      step.acceptedEquations,
      step.variables,
    );
    const nextResults = { ...eqResults, [stepId]: result };
    setEqResults(nextResults);

    if (problem.equationSteps.every((s) => nextResults[s.id]?.isValid)) {
      setEquationsUnlocked(true);
    } else {
      const nextUnchecked = problem.equationSteps.find((s) => !nextResults[s.id]?.isValid);
      if (nextUnchecked) setActiveEqStepId(nextUnchecked.id);
    }
  };

  const insertEqToken = (stepId: string, token: string) => {
    const input = eqInputRefs.current[stepId];
    const current = eqInputs[stepId] ?? '';
    const start = input?.selectionStart ?? current.length;
    const end = input?.selectionEnd ?? current.length;
    const next = current.slice(0, start) + token + current.slice(end);
    setEqInputs((p) => ({ ...p, [stepId]: next }));
    setEqResults((p) => {
      const copy = { ...p };
      delete copy[stepId];
      return copy;
    });
    requestAnimationFrame(() => {
      const el = eqInputRefs.current[stepId];
      if (el) {
        el.focus();
        const pos = start + token.length;
        el.setSelectionRange(pos, pos);
      }
    });
  };

  const backspaceEqToken = (stepId: string) => {
    const input = eqInputRefs.current[stepId];
    const current = eqInputs[stepId] ?? '';
    const start = input?.selectionStart ?? current.length;
    const end = input?.selectionEnd ?? current.length;
    let next = current;
    let nextPos = start;
    if (start !== end) {
      next = current.slice(0, start) + current.slice(end);
    } else if (start > 0) {
      next = current.slice(0, start - 1) + current.slice(start);
      nextPos = start - 1;
    }
    setEqInputs((p) => ({ ...p, [stepId]: next }));
    requestAnimationFrame(() => {
      const el = eqInputRefs.current[stepId];
      if (el) {
        el.focus();
        el.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const handleCheckFinalNumbers = (e: React.FormEvent) => {
    e.preventDefault();
    if (finalFeedback) return;
    if (problem.reverseSolve && problem.reverseUnknown) {
      const val = Number(reverseInput);
      if (Number.isNaN(val) || reverseInput.trim() === '') return;
      const correct = isNumericClose(val, problem.reverseUnknown.expectedValue, 0.04, 0.1);
      setFinalFeedback({ checked: true, correct });
      onRecordAttempt(subjectId, correct);
      return;
    }

    const allEntered = problem.targetVars.every(
      (tv) => (numInputs[tv.varName] ?? '').trim() !== '' && !Number.isNaN(Number(numInputs[tv.varName])),
    );
    if (!allEntered) return;

    const correct = problem.targetVars.every((tv) =>
      isNumericClose(Number(numInputs[tv.varName]), tv.value, 0.04, 0.1),
    );
    setFinalFeedback({ checked: true, correct });
    onRecordAttempt(subjectId, correct);
  };

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
      <div className="@[920px]:col-span-7 space-y-4">
        {/* Per-Subject Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 skewl-card p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['nodal-standard', '1. Standard Nodal KCL'],
                ['nodal-supernode', '2. Supernode Analysis'],
                ['mesh-supermesh', '3. Mesh & Supermesh'],
              ] as const
            ).map(([id, lbl]) => {
              const sStreak = subStreaks[id] ?? 0;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setScenarioOverride(null);
                    onSelectSubject(id);
                  }}
                  className={`px-3 py-1.5 skewl-tactile-btn text-xs font-bold flex items-center gap-1.5 ${
                    subjectId === id
                      ? 'skewl-accent-bg text-white'
                      : 'skewl-surface-soft opacity-80 hover:opacity-100'
                  }`}
                >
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

        {/* Optional Benchmark Scenario Variants within Active Subject */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono-eng font-bold uppercase opacity-65 mr-1">
            Variant:
          </span>
          {(
            subjectId === 'nodal-supernode'
              ? ([
                  [null, `Auto Tier ${tier}`],
                  ['nodal-supernode-2node', '2-Node'],
                  ['nodal-supernode-right', 'Right Supernode'],
                  ['nodal-supernode-bridge', 'Bridged'],
                  ['nodal-dep-supernode', 'VCVS Supernode'],
                  ['assign2-coupled-supernode', 'Assign 2 Coupled'],
                  ['beyond-extended-supernode', 'Honours 3-Node'],
                ] as const)
              : subjectId === 'mesh-supermesh'
                ? ([
                    [null, `Auto Tier ${tier}`],
                    ['mesh-2mesh-basic', 'Basic 2-Mesh'],
                    ['mesh-2mesh-supermesh', '2-Mesh SM'],
                    ['mesh-2d-stacked', '2D Stacked'],
                    ['mesh-dep-supermesh', 'Dep. SM'],
                    ['mesh-final24-q1', 'Final 24 Q1'],
                    ['mesh-honours-2x2', 'Honours 2×2'],
                  ] as const)
                : ([
                    [null, `Auto Tier ${tier}`],
                    ['nodal-1node', '1-Node'],
                    ['nodal-standard', '2-Node KCL'],
                    ['nodal-grounded-v', 'Grounded V'],
                    ['nodal-3node-dep', '3-Node VCCS'],
                    ['nodal-midterm24-q2', 'MT24 Q2 4-Node'],
                    ['nodal-honours-dual-dep', 'Honours Dual-Dep'],
                  ] as const)
          ).map(([scen, lbl]) => (
            <button
              key={String(scen)}
              type="button"
              onClick={() => setScenarioOverride(scen)}
              style={
                scenarioOverride === scen
                  ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                  : undefined
              }
              className="px-2.5 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
            >
              {lbl}
            </button>
          ))}
        </div>

        {problem.requiresLasso && (
          <div
            className="rounded-[10px] px-4 py-2.5 border-[1.5px] skewl-surface-soft text-xs flex flex-wrap items-center justify-between gap-2"
            style={{
              borderColor: lassoVerified ? 'var(--accent)' : 'var(--accent-gold)',
              color: lassoVerified ? 'var(--accent)' : 'var(--accent-gold)',
            }}
          >
            <div className="flex items-center gap-2 font-bold">
              <Lasso className="w-4 h-4 shrink-0" />
              <span>
                {lassoVerified
                  ? `${problem.lassoKind === 'supernode' ? 'Supernode' : 'Supermesh'} Lasso Locked In!`
                  : problem.lassoKind === 'supernode'
                    ? `Click or drag a lasso box around the ${problem.requiredLassoIds.length} nodes forming the Supernode.`
                    : 'Click or drag a lasso box around the mesh loops forming the Supermesh.'}
              </span>
            </div>
            {!lassoVerified && (
              <button
                type="button"
                onClick={handleVerifyLasso}
                disabled={selectedLassoIds.length === 0}
                style={{ backgroundColor: 'var(--accent-gold)', color: '#1A1511' }}
                className="px-3 py-1 skewl-tactile-btn disabled:opacity-45 font-bold font-mono-eng tabular-nums text-xs"
              >
                Confirm Lasso ({selectedLassoIds.length})
              </button>
            )}
          </div>
        )}

        <CircuitSchematicSVG
          netlist={problem.netlist}
          solved={solved}
          showSolvedValues={Boolean(finalFeedback?.correct)}
          lassoMode={problem.requiresLasso ? (problem.lassoKind === 'none' ? null : problem.lassoKind) : null}
          selectedLassoIds={selectedLassoIds}
          onToggleLassoId={handleToggleLassoId}
          onLassoBatchSelect={handleBatchLasso}
        />

        {lassoFeedback && (
          <div
            className="px-3.5 py-2 rounded-lg text-xs font-semibold border-[1.5px] skewl-surface-soft"
            style={{
              borderColor: lassoVerified ? 'var(--accent)' : 'var(--accent-terracotta)',
              color: lassoVerified ? 'var(--accent)' : 'var(--accent-terracotta)',
            }}
          >
            {lassoFeedback}
          </div>
        )}

        <TellegenBalanceBar
          solved={solved}
          lockedMessage={
            finalFeedback?.checked
              ? undefined
              : 'Verify equations and numeric answers to unlock the Tellegen power balance check.'
          }
        />
      </div>

      {/* Right Pane */}
      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-mono-eng font-bold uppercase tracking-wider skewl-accent-text">
                {problem.analysisMode === 'nodal' ? 'Node Voltage Analysis' : 'Mesh Current Analysis'} · Tier {problem.tier}
              </span>
              <h3 className="text-lg font-display-ghibli font-bold">{problem.netlist.title}</h3>
            </div>
          </div>

          {problem.reverseSolve && problem.reverseUnknown && (
            <div
              className="p-3 skewl-plaque text-xs space-y-1"
              style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
            >
              <div className="font-bold">Given Solved Measurements:</div>
              <div className="font-mono-eng tabular-nums">{problem.reverseUnknown.givenDisplay}</div>
              <div>
                Solve backward for <strong className="font-mono-eng">{problem.reverseUnknown.symbol}</strong>.
              </div>
            </div>
          )}

          {/* Step 1: Equation Validator */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-mono-eng font-bold uppercase tracking-wider">
                {lassoVerified ? (
                  <Unlock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                ) : (
                  <Lock className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                )}
                <span>Step 1 · Algebraic Equation Validator</span>
              </div>
              {lassoVerified && (
                <span className="text-[10px] font-mono-eng opacity-70">
                  Solve equations to unlock Step 2
                </span>
              )}
            </div>

            {!lassoVerified ? (
              <div
                className="p-4 rounded-[10px] border-[1.5px] border-dashed skewl-surface-soft text-xs font-semibold"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                Lasso the {problem.lassoKind === 'supernode' ? 'Supernode nodes' : 'Supermesh loops'} on the schematic first to unlock the equation solver.
              </div>
            ) : (
              <div className="space-y-3">
                {problem.equationSteps.map((step) => {
                  const res = eqResults[step.id];
                  const showKeypad = !res?.isValid && activeEqStepId === step.id;
                  const shorthands: string[] = [];
                  if (step.variables.includes('v1') && step.variables.includes('v2')) {
                    shorthands.push('(v1-v2)/');
                  }
                  if (step.variables.includes('v2') && step.variables.includes('v3')) {
                    shorthands.push('(v2-v3)/');
                  }
                  if (step.variables.includes('i1') && step.variables.includes('i2')) {
                    shorthands.push('(i1-i2)');
                  }
                  return (
                    <div key={step.id} className="p-3 skewl-plaque space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-display-ghibli font-bold">{step.title}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedHints((p) => ({ ...p, [step.id]: !p[step.id] }))
                            }
                            className="text-[10px] font-bold skewl-accent-text hover:underline"
                          >
                            {revealedHints[step.id] ? 'Hide Hint' : 'Show Hint'}
                          </button>
                          {res?.isValid && (
                            <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                          )}
                        </div>
                      </div>
                      {revealedHints[step.id] && (
                        <div className="text-[11px] opacity-85 overflow-x-auto">
                          Template: <MathTex tex={step.hintTex} />
                        </div>
                      )}
                      <div className="flex gap-2">
                        <input
                          ref={(el) => {
                            eqInputRefs.current[step.id] = el;
                          }}
                          type="text"
                          autoCapitalize="none"
                          autoCorrect="off"
                          autoComplete="off"
                          spellCheck={false}
                          disabled={Boolean(res?.isValid)}
                          value={eqInputs[step.id] ?? ''}
                          onFocus={() => setActiveEqStepId(step.id)}
                          onChange={(e) => {
                            const val = e.target.value;
                            setEqInputs((p) => ({ ...p, [step.id]: val }));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCheckEquation(step.id);
                            }
                          }}
                          placeholder={`Equation in ${step.variables.join(', ')}`}
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface text-xs font-mono-eng focus:outline-none focus:border-[var(--accent)]"
                        />
                        <button
                          type="button"
                          onClick={() => handleCheckEquation(step.id)}
                          disabled={Boolean(res?.isValid)}
                          className="px-3 py-1.5 skewl-tactile-btn skewl-accent-bg disabled:opacity-45 text-white text-xs font-bold shrink-0"
                        >
                          Check
                        </button>
                      </div>

                      {showKeypad && (
                        <div className="space-y-1.5 pt-1">
                          <div className="flex flex-wrap gap-1">
                            {step.variables.map((v) => (
                              <button
                                key={v}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => insertEqToken(step.id, v)}
                                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                                className="px-2 py-0.5 skewl-tactile-btn skewl-surface text-[11px] font-mono-eng font-bold"
                              >
                                {v}
                              </button>
                            ))}
                            {shorthands.map((sh) => (
                              <button
                                key={sh}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => insertEqToken(step.id, sh)}
                                className="px-2 py-0.5 skewl-tactile-btn skewl-surface-soft text-[11px] font-mono-eng font-semibold"
                              >
                                {sh}
                              </button>
                            ))}
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {(['+', '-', '*', '/', '(', ')', '='] as const).map((op) => (
                              <button
                                key={op}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => insertEqToken(step.id, op)}
                                className="px-2 py-0.5 skewl-tactile-btn skewl-surface text-[11px] font-mono-eng font-bold"
                              >
                                {op}
                              </button>
                            ))}
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => backspaceEqToken(step.id)}
                              className="px-2 py-0.5 skewl-tactile-btn skewl-surface text-[11px] font-mono-eng font-bold"
                              title="Backspace"
                            >
                              <Delete className="w-3 h-3 inline" />
                            </button>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => setEqInputs((p) => ({ ...p, [step.id]: '' }))}
                              className="px-2 py-0.5 skewl-tactile-btn skewl-surface text-[10px] font-mono-eng font-bold"
                              style={{ color: 'var(--accent-terracotta)' }}
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                      )}

                      {res && (
                        <div
                          className="text-[11px] font-semibold"
                          style={{ color: res.isValid ? 'var(--accent)' : 'var(--accent-terracotta)' }}
                        >
                          {res.message}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Step 2: Matrix Form & Final Solve */}
          {equationsUnlocked && (
            <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs font-mono-eng font-bold uppercase tracking-wider skewl-accent-text">
                Step 2 · Matrix Form &amp; Final Solution
              </div>

              {!problem.reverseSolve && (
                <div className="p-3 skewl-parchment overflow-x-auto">
                  <MathTex tex={problem.matrixLatex} block />
                </div>
              )}

              <form onSubmit={handleCheckFinalNumbers} className="space-y-3">
                {problem.reverseSolve && problem.reverseUnknown ? (
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Solve for{' '}
                      <span className="font-mono-eng" style={{ color: 'var(--accent-terracotta)' }}>
                        {problem.reverseUnknown.symbol}
                      </span>{' '}
                      ({problem.reverseUnknown.unit}):
                    </label>
                    <input
                      type="number"
                      step="any"
                      disabled={Boolean(finalFeedback)}
                      value={reverseInput}
                      onChange={(e) => setReverseInput(e.target.value)}
                      placeholder={`Value in ${problem.reverseUnknown.unit}`}
                      className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums"
                    />
                  </div>
                ) : (
                  <div
                    className={`grid gap-2 ${
                      problem.targetVars.length >= 4
                        ? 'grid-cols-2'
                        : 'grid-cols-1 sm:grid-cols-3'
                    }`}
                  >
                    {problem.targetVars.map((tv) => (
                      <div key={tv.varName}>
                        <label className="block text-[11px] font-bold font-mono-eng opacity-85 mb-1">
                          {tv.label} ({tv.unit})
                        </label>
                        <input
                          type="number"
                          step="any"
                          disabled={Boolean(finalFeedback)}
                          value={numInputs[tv.varName] ?? ''}
                          onChange={(e) => setNumInputs((p) => ({ ...p, [tv.varName]: e.target.value }))}
                          placeholder="0.00"
                          className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {!finalFeedback ? (
                  <button type="submit" className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold">
                    Verify Numeric Solution
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onNextQuestion}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                  >
                    <span>{finalFeedback.correct ? `Next Challenge (Tier ${tier})` : `Try Next (Tier ${tier})`}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {finalFeedback && (
                <div
                  className="rounded-[10px] p-3.5 border-[1.5px] skewl-surface-soft text-xs space-y-2"
                  style={{
                    borderColor: finalFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)',
                  }}
                >
                  <div
                    className="flex items-center gap-2 font-bold font-mono-eng tabular-nums"
                    style={{ color: finalFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
                  >
                    {finalFeedback.correct ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {problem.reverseSolve && problem.reverseUnknown
                        ? finalFeedback.correct
                          ? `Verified! ${problem.reverseUnknown.symbol} = ${problem.reverseUnknown.expectedValue}`
                          : `Expected ${problem.reverseUnknown.symbol} = ${problem.reverseUnknown.expectedValue}`
                        : finalFeedback.correct
                          ? 'System Solved! Schematic & Tellegen bar unlocked.'
                          : `Expected: ${problem.targetVars.map((t) => `${t.label}=${formatCleanNumber(t.value, 2)} ${t.unit}`).join(', ')}`}
                    </span>
                  </div>
                  {!finalFeedback.correct && (
                    <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                      <div className="font-display-ghibli font-bold text-xs">Step-by-Step Explanation:</div>
                      {problem.equationSteps.map((s) => (
                        <p key={s.id} className="font-mono-eng">
                          • <strong>{s.title}:</strong> {s.acceptedEquations[0]}
                        </p>
                      ))}
                      {!problem.reverseSolve && (
                        <p className="font-mono-eng tabular-nums">
                          • Solving the linear system yields{' '}
                          {problem.targetVars
                            .map((t) => `${t.label} = ${t.value.toFixed(3)} ${t.unit}`)
                            .join('; ')}{' '}
                          (rounded inputs accepted).
                        </p>
                      )}
                    </div>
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
