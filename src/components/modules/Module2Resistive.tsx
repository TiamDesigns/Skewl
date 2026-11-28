import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Gauge, RefreshCw, XCircle } from 'lucide-react';
import {
  buildTwoTerminalTask,
  gradeCircuitBuildTask,
  type CircuitGradeResult,
} from '../../engine/circuitBuilderGrader';
import {
  buildMod2MeteringNetlist,
  generateMod2ResistiveProblem,
  type Mod2ResistiveDrill,
  type Mod2Topology,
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
import { TellegenBalanceBar } from '../schematic/TellegenBalanceBar';

export const Module2Resistive: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subMode: 'circuits' | 'metering' = activeSubject === 'metering' ? 'metering' : 'circuits';
  const [topologyFilter, setTopologyFilter] = useState<Mod2Topology | 'all'>('all');

  const [drill, setDrill] = useState<Mod2ResistiveDrill>(() =>
    generateMod2ResistiveProblem(pickNaturalVariety(tier), undefined, tier),
  );
  const [interInputs, setInterInputs] = useState<Record<string, string>>({});
  const [answerInput, setAnswerInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  // Lyryx step states for Circuits mode
  const [stepIdx, setStepIdx] = useState(0);
  const [stepOutcomes, setStepOutcomes] = useState<Record<number, 'passed' | 'revealed'>>({});
  const [stepMistakes, setStepMistakes] = useState<Record<number, number>>({});
  const [stepError, setStepError] = useState<string | null>(null);
  const [reqGrade, setReqGrade] = useState<CircuitGradeResult | null>(null);

  // Metering Lab states
  const [meterType, setMeterType] = useState<'voltmeter' | 'ammeter'>('voltmeter');
  const [VsMeter, setVsMeter] = useState(12);
  const [R1Meter, setR1Meter] = useState(10000);
  const [R2Meter, setR2Meter] = useState(10000);
  const [R3Meter, setR3Meter] = useState(5000);
  const [R4Meter, setR4Meter] = useState(15000);
  const [rvOption, setRvOption] = useState<number>(50000);
  const [raOption, setRaOption] = useState<number>(10);
  const [meterIdealInput, setMeterIdealInput] = useState('');
  const [meterChallengeInput, setMeterChallengeInput] = useState('');
  const [meterStepIdx, setMeterStepIdx] = useState(0);
  const [meterOutcomes, setMeterOutcomes] = useState<Record<number, 'passed' | 'revealed'>>({});
  const [meterMistakes, setMeterMistakes] = useState<Record<number, number>>({});
  const [meterError, setMeterError] = useState<string | null>(null);
  const [meterFeedback, setMeterFeedback] = useState<{
    checked: boolean;
    correct: boolean;
  } | null>(null);

  const meteringTier = getDifficultyTier(subStreaks['metering'] ?? 0);

  const regenerateDrill = (topo = topologyFilter, targetTier = tier) => {
    setDrill(
      generateMod2ResistiveProblem(
        pickNaturalVariety(targetTier),
        topo === 'all' ? undefined : topo,
        targetTier,
      ),
    );
    setInterInputs({});
    setAnswerInput('');
    setShowHint(false);
    setFeedback(null);
    setStepIdx(0);
    setStepOutcomes({});
    setStepMistakes({});
    setStepError(null);
    setReqGrade(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subMode] ?? 0);
    if (subMode === 'circuits') {
      regenerateDrill(topologyFilter, subjTier);
    } else {
      setVsMeter([10, 12, 15, 20, 24][Math.floor(Math.random() * 5)]);
      const rChoice = [5000, 10000, 20000, 50000][Math.floor(Math.random() * 4)];
      setR1Meter(rChoice);
      setR2Meter(rChoice);
      setR3Meter(Math.round(rChoice * [0.5, 1, 1.5][Math.floor(Math.random() * 3)]));
      setR4Meter(Math.round(rChoice * [1, 1.5, 2][Math.floor(Math.random() * 3)]));
      setMeterType(Math.random() < 0.5 ? 'voltmeter' : 'ammeter');
      setMeterIdealInput('');
      setMeterChallengeInput('');
      setMeterStepIdx(0);
      setMeterOutcomes({});
      setMeterMistakes({});
      setMeterError(null);
      setMeterFeedback(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subMode]);

  const solved = useMemo(() => solveCircuit(drill.netlist), [drill]);

  // For pure-resistive single-source non-reverse drills, include an Equivalent Resistance R_eq Circuit Builder step
  const reqTask = useMemo(() => {
    if (drill.reverseSolve) return null;
    const hasDep = drill.netlist.branches.some(
      (b) => b.type === 'VCVS' || b.type === 'CCVS' || b.type === 'VCCS' || b.type === 'CCCS',
    );
    const indep = drill.netlist.branches.filter((b) => b.type === 'V' || b.type === 'I');
    if (hasDep || indep.length !== 1) return null;
    const bSol = solved.branches[indep[0].id];
    if (!bSol || Math.abs(bSol.current.re) < 1e-6) return null;
    const rEq = Math.abs(bSol.voltage.re / bSol.current.re);
    if (!Number.isFinite(rEq) || rEq < 0.01) return null;
    return buildTwoTerminalTask({
      kind: 'resistive-eq',
      title: `Simplify Network to Equivalent Resistance R_eq seen by ${indep[0].label}`,
      expectedRth: Math.round(rEq * 1000) / 1000,
    });
  }, [drill, solved]);

  const [reqPage, setReqPage] = useState<ScratchPageData>(
    () => reqTask?.starterPage ?? { strokes: [], components: [], wires: [] },
  );

  useEffect(() => {
    if (reqTask) setReqPage(reqTask.starterPage);
  }, [reqTask]);

  const meteringData = useMemo(() => {
    const scale = meterType === 'voltmeter' ? 1 : 0.001;
    const r1 = meterType === 'voltmeter' ? R1Meter : Math.max(1, Math.round(R1Meter * scale));
    const r2 = meterType === 'voltmeter' ? R2Meter : Math.max(1, Math.round(R2Meter * scale));
    const r3 = meterType === 'voltmeter' ? R3Meter : Math.max(1, Math.round(R3Meter * scale));
    const r4 = meterType === 'voltmeter' ? R4Meter : Math.max(1, Math.round(R4Meter * scale));
    const meterR = meterType === 'voltmeter' ? rvOption : raOption;
    return buildMod2MeteringNetlist({
      mode: meterType,
      Vs: VsMeter,
      R1: r1,
      R2: r2,
      R3: r3,
      R4: r4,
      meterR,
      tier: meteringTier,
    });
  }, [meterType, VsMeter, R1Meter, R2Meter, R3Meter, R4Meter, rvOption, raOption, meteringTier]);

  const meteringSolved = useMemo(() => solveCircuit(meteringData.netlist), [meteringData.netlist]);

  const recordStepMiss = (idx: number, msg: string | null) => {
    setStepMistakes((m) => ({ ...m, [idx]: (m[idx] ?? 0) + 1 }));
    setStepError(msg);
  };

  const advanceStep = (idx: number, outcome: 'passed' | 'revealed', total: number) => {
    const next = { ...stepOutcomes, [idx]: outcome };
    setStepOutcomes(next);
    setStepError(null);
    if (idx + 1 >= total) {
      setStepIdx(total);
      const anyRevealed = Object.values(next).some((o) => o === 'revealed');
      const totalMisses = Object.values(stepMistakes).reduce((a, b) => a + b, 0);
      const correct = !anyRevealed && totalMisses <= 2;
      setFeedback({ checked: true, correct });
      onRecordAttempt('circuits', correct);
    } else {
      setStepIdx(idx + 1);
    }
  };

  const buildCircuitSteps = (): LyryxStepDef[] => {
    const interFields = !drill.reverseSolve ? drill.intermediateFields ?? [] : [];
    const hasReqStep = Boolean(reqTask);
    const total = (hasReqStep ? 1 : 0) + interFields.length + 1;

    const statusOf = (idx: number): LyryxStepDef['status'] => {
      if (stepOutcomes[idx]) return stepOutcomes[idx];
      if (idx === stepIdx && !feedback) return 'active';
      return 'locked';
    };

    const steps: LyryxStepDef[] = [];

    interFields.forEach((f, i) => {
      const idx = i;
      const val = interInputs[f.id] ?? '';
      steps.push({
        id: `inter-${f.id}`,
        title: `Compute Intermediate ${f.label}`,
        status: statusOf(idx),
        summary: `${formatCleanNumber(f.expected, 2)} ${f.unit}`,
        errorMessage: stepIdx === idx ? stepError : null,
        renderBody: () => (
          <div>
            <label className="block text-xs font-bold mb-1">
              <EngText text={`${f.label} (${f.unit})`} />
            </label>
            <input
              type="number"
              step="any"
              disabled={statusOf(idx) !== 'active'}
              value={val}
              onChange={(e) => setInterInputs((prev) => ({ ...prev, [f.id]: e.target.value }))}
              placeholder={f.unit}
              className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
            />
          </div>
        ),
        onCheck: () => {
          const num = Number(val);
          if (!val.trim() || Number.isNaN(num)) {
            recordStepMiss(idx, 'Enter a valid numeric value.');
            return;
          }
          if (isNumericClose(num, f.expected, 0.04, 0.1)) advanceStep(idx, 'passed', total);
          else recordStepMiss(idx, `Recheck KCL/divider for ${f.label}.`);
        },
        onRevealAndContinue: () => {
          setInterInputs((p) => ({ ...p, [f.id]: String(formatCleanNumber(f.expected, 3)) }));
          advanceStep(idx, 'revealed', total);
        },
      });
    });

    if (reqTask) {
      const idx = interFields.length;
      steps.push({
        id: 'build-req',
        title: reqTask.title,
        subtitle: reqTask.prompt,
        status: statusOf(idx),
        summary: `R_eq = ${formatCleanNumber(reqTask.expectedRth ?? 0, 2)} Ω ✓`,
        errorMessage: stepIdx === idx ? stepError : null,
        renderBody: () => (
          <CircuitBuilderCanvas
            task={reqTask}
            value={reqPage}
            onChange={(pg) => {
              setReqPage(pg);
              setReqGrade(null);
              setStepError(null);
            }}
            disabled={statusOf(idx) !== 'active'}
            gradeResult={reqGrade}
          />
        ),
        onCheck: () => {
          const res = gradeCircuitBuildTask(reqTask, reqPage);
          setReqGrade(res);
          if (res.correct) advanceStep(idx, 'passed', total);
          else recordStepMiss(idx, null);
        },
        onRevealAndContinue: () => advanceStep(idx, 'revealed', total),
      });
    }

    const finalIdx = total - 1;
    steps.push({
      id: 'final-target',
      title: `Solve Final ${drill.targetLabel}`,
      status: statusOf(finalIdx),
      summary: `${formatCleanNumber(drill.expectedAnswer, 2)} ${drill.targetUnit}`,
      errorMessage: stepIdx === finalIdx ? stepError : null,
      renderBody: () => (
        <div>
          <label className="block text-xs font-bold mb-1">
            Enter{' '}
            <span className="font-mono-eng skewl-accent-text">
              <EngText text={drill.targetLabel} />
            </span>{' '}
            ({drill.targetUnit}):
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="any"
              disabled={statusOf(finalIdx) !== 'active'}
              value={answerInput}
              onChange={(e) => setAnswerInput(e.target.value)}
              placeholder={`Value in ${drill.targetUnit}`}
              className="flex-1 px-3 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums"
            />
            <span className="text-xs font-mono-eng font-bold opacity-75">{drill.targetUnit}</span>
          </div>
        </div>
      ),
      onCheck: () => {
        const num = Number(answerInput);
        if (!answerInput.trim() || Number.isNaN(num)) {
          recordStepMiss(finalIdx, 'Enter a valid numeric answer.');
          return;
        }
        if (isNumericClose(num, drill.expectedAnswer, 0.035, 0.08)) {
          advanceStep(finalIdx, 'passed', total);
        } else {
          recordStepMiss(finalIdx, 'Check your division/substitution — hint formula is available below.');
        }
      },
      onRevealAndContinue: () => {
        setAnswerInput(String(formatCleanNumber(drill.expectedAnswer, 3)));
        advanceStep(finalIdx, 'revealed', total);
      },
    });

    return steps;
  };

  const resetMeteringInputs = () => {
    setMeterFeedback(null);
    setMeterIdealInput('');
    setMeterChallengeInput('');
    setMeterStepIdx(0);
    setMeterOutcomes({});
    setMeterMistakes({});
    setMeterError(null);
  };

  const advanceMeterStep = (idx: number, outcome: 'passed' | 'revealed') => {
    const next = { ...meterOutcomes, [idx]: outcome };
    setMeterOutcomes(next);
    setMeterError(null);
    if (idx + 1 >= 2) {
      setMeterStepIdx(2);
      const anyRev = Object.values(next).some((o) => o === 'revealed');
      const misses = Object.values(meterMistakes).reduce((a, b) => a + b, 0);
      const correct = !anyRev && misses <= 1;
      setMeterFeedback({ checked: true, correct });
      onRecordAttempt('metering', correct);
    } else {
      setMeterStepIdx(1);
    }
  };

  const meterStatusOf = (idx: number): LyryxStepDef['status'] => {
    if (meterOutcomes[idx]) return meterOutcomes[idx];
    if (idx === meterStepIdx && !meterFeedback) return 'active';
    return 'locked';
  };

  const meterSteps: LyryxStepDef[] = [
    {
      id: 'm-ideal',
      title: `Compute Ideal Unloaded Reading (${meterType === 'voltmeter' ? 'V' : 'A'})`,
      status: meterStatusOf(0),
      summary: `${meteringData.idealReading.toFixed(3)} ${meterType === 'voltmeter' ? 'V' : 'A'}`,
      errorMessage: meterStepIdx === 0 ? meterError : null,
      renderBody: () => (
        <input
          type="number"
          step="any"
          disabled={meterStatusOf(0) !== 'active'}
          value={meterIdealInput}
          onChange={(e) => setMeterIdealInput(e.target.value)}
          placeholder={`Ideal reading in ${meterType === 'voltmeter' ? 'V' : 'A'}`}
          className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
        />
      ),
      onCheck: () => {
        const val = Number(meterIdealInput);
        if (!meterIdealInput.trim() || Number.isNaN(val)) {
          setMeterMistakes((m) => ({ ...m, 0: (m[0] ?? 0) + 1 }));
          setMeterError('Enter ideal meter reading.');
          return;
        }
        if (isNumericClose(val, meteringData.idealReading, 0.035, 0.08)) {
          advanceMeterStep(0, 'passed');
        } else {
          setMeterMistakes((m) => ({ ...m, 0: (m[0] ?? 0) + 1 }));
          setMeterError('Treat ideal voltmeter as ∞ Ω open (or ideal ammeter as 0 Ω short).');
        }
      },
      onRevealAndContinue: () => {
        setMeterIdealInput(meteringData.idealReading.toFixed(3));
        advanceMeterStep(0, 'revealed');
      },
    },
    {
      id: 'm-loaded',
      title: `Compute Non-Ideal Loaded Reading (${meterType === 'voltmeter' ? 'V' : 'A'})`,
      status: meterStatusOf(1),
      summary: `${meteringData.actualReading.toFixed(3)} ${meterType === 'voltmeter' ? 'V' : 'A'}`,
      errorMessage: meterStepIdx === 1 ? meterError : null,
      renderBody: () => (
        <input
          type="number"
          step="any"
          disabled={meterStatusOf(1) !== 'active'}
          value={meterChallengeInput}
          onChange={(e) => setMeterChallengeInput(e.target.value)}
          placeholder={`Loaded reading in ${meterType === 'voltmeter' ? 'V' : 'A'}`}
          className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
        />
      ),
      onCheck: () => {
        const val = Number(meterChallengeInput);
        if (!meterChallengeInput.trim() || Number.isNaN(val)) {
          setMeterMistakes((m) => ({ ...m, 1: (m[1] ?? 0) + 1 }));
          setMeterError('Enter loaded meter reading.');
          return;
        }
        if (isNumericClose(val, meteringData.actualReading, 0.035, 0.08)) {
          advanceMeterStep(1, 'passed');
        } else {
          setMeterMistakes((m) => ({ ...m, 1: (m[1] ?? 0) + 1 }));
          setMeterError(
            meterType === 'voltmeter'
              ? `Include parallel meter resistance (${rvOption === Infinity ? '∞' : `${rvOption}Ω`}) loading the node.`
              : `Include series ammeter burden (${raOption}Ω) in series resistance.`,
          );
        }
      },
      onRevealAndContinue: () => {
        setMeterChallengeInput(meteringData.actualReading.toFixed(3));
        advanceMeterStep(1, 'revealed');
      },
    },
  ];

  const branchPreview = Object.values(solved.branches)
    .filter((b) => b.type !== 'WIRE')
    .slice(0, 4);

  const circuitSteps = buildCircuitSteps();

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
      <div className="@[920px]:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 skewl-card p-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSelectSubject('circuits')}
              className={`px-3 py-1.5 skewl-tactile-btn text-xs font-bold flex items-center gap-1.5 ${
                subMode === 'circuits' ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80 hover:opacity-100'
              }`}
            >
              <span>1. Resistive &amp; Dependent Sources</span>
              <span className="font-mono-eng tabular-nums text-[10px] opacity-85">
                ({Math.min(subStreaks['circuits'] ?? 0, 5)}/5)
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSubject('metering')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn text-xs font-bold ${
                subMode === 'metering' ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80 hover:opacity-100'
              }`}
            >
              <Gauge className="w-3.5 h-3.5" />
              <span>2. Voltmeter &amp; Ammeter Lab</span>
              <span className="font-mono-eng tabular-nums text-[10px] opacity-85">
                ({Math.min(subStreaks['metering'] ?? 0, 5)}/5)
              </span>
            </button>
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

        {subMode === 'circuits' ? (
          <>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', `Auto Tier ${tier}`],
                  ['vdr-basic', 'Basic VDR/CDR'],
                  ['vdr-ladder', 'VDR Ladder'],
                  ['midterm16-vccs', 'MT16 VCCS'],
                  ['midterm24-hbridge', 'MT24 H-Bridge'],
                  ['cccs-bridge', 'CCCS'],
                  ['vcvs-loop', 'VCVS'],
                  ['assign1-dual-source', 'Assign 1 Dual'],
                  ['beyond-coupled', 'Honours Coupled'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTopologyFilter(id);
                    regenerateDrill(id, tier);
                  }}
                  style={
                    topologyFilter === id
                      ? {
                          borderColor: 'var(--accent-gold)',
                          backgroundColor: 'var(--bg-surface-soft)',
                          color: 'var(--accent-gold)',
                        }
                      : undefined
                  }
                  className={`px-2.5 py-1 skewl-tactile-btn text-[11px] font-bold ${
                    topologyFilter === id ? '' : 'skewl-surface opacity-75 hover:opacity-100'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <CircuitSchematicSVG
              netlist={drill.netlist}
              solved={solved}
              showSolvedValues={Boolean(feedback?.checked)}
            />
            <TellegenBalanceBar
              solved={solved}
              lockedMessage={
                feedback?.checked
                  ? undefined
                  : 'Complete all steps to unlock Tellegen power balance verification.'
              }
            />
          </>
        ) : (
          <>
            <CircuitSchematicSVG
              netlist={meteringData.netlist}
              solved={meteringSolved}
              showSolvedValues={Boolean(meterFeedback?.checked)}
            />
            <TellegenBalanceBar
              solved={meteringSolved}
              lockedMessage={
                meterFeedback?.checked
                  ? undefined
                  : 'Verify ideal and loaded meter readings to unlock power balance.'
              }
            />
          </>
        )}
      </div>

      {/* Right Pane */}
      <div className="@[920px]:col-span-5 space-y-4">
        {subMode === 'circuits' ? (
          <div className="skewl-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-display-ghibli font-bold">{drill.netlist.title}</h3>
            </div>

            <p className="text-xs opacity-85 leading-relaxed">
              <EngText text={drill.questionPrompt} />
            </p>

            {drill.givenInfo && (
              <div
                className="px-3 py-2 skewl-plaque text-xs font-mono-eng tabular-nums font-bold"
                style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
              >
                Given Measurement: <EngText text={drill.givenInfo} />
              </div>
            )}

            <LyryxStepper
              steps={circuitSteps}
              mistakesOnActiveStep={stepMistakes[stepIdx] ?? 0}
              headerBadge="One Step at a Time"
            />

            {feedback && (
              <div
                className="rounded-[10px] p-4 border-[1.5px] skewl-surface-soft text-xs space-y-2.5"
                style={{
                  borderColor: feedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)',
                }}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  {feedback.correct ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span className="font-mono-eng tabular-nums" style={{ color: 'var(--accent)' }}>
                        Verified! <EngText text={drill.targetLabel} /> = {formatCleanNumber(drill.expectedAnswer, 3)} {drill.targetUnit}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-terracotta)' }} />
                      <span className="font-mono-eng tabular-nums" style={{ color: 'var(--accent-terracotta)' }}>
                        Expected <EngText text={drill.targetLabel} /> = {formatCleanNumber(drill.expectedAnswer, 3)} {drill.targetUnit}
                      </span>
                    </>
                  )}
                </div>
                <MathTex tex={drill.hintFormula} block />
                {!feedback.correct && (
                  <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                    <div className="font-display-ghibli font-bold text-xs">Branch Breakdown:</div>
                    {branchPreview.map((b) => (
                      <p key={b.branchId} className="font-mono-eng tabular-nums">
                        • {b.label}: v = {b.voltage.re.toFixed(2)} V, i = {b.current.re.toFixed(3)} A
                      </p>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={onNextQuestion}
                  className="w-full inline-flex items-center justify-center gap-1 px-4 py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                >
                  <span>{feedback.correct ? 'Next' : 'Retry'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="skewl-parchment p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-display-ghibli font-bold">Field Notebook Hint</span>
                <button
                  type="button"
                  onClick={() => setShowHint((h) => !h)}
                  className="text-[11px] font-bold underline"
                >
                  {showHint ? 'Hide Method Hint' : 'Show Method Hint'}
                </button>
              </div>
              {showHint ? (
                <MathTex tex={drill.hintFormula} block />
              ) : (
                <p className="text-[11px] opacity-75">
                  Solve node voltages / currents step-by-step from the schematic, or reveal a general method hint if stuck.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="skewl-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono-eng font-bold uppercase tracking-wider skewl-accent-text">
                  Tier {meteringTier} · {meteringData.topologyTitle}
                </span>
                <h3 className="text-lg font-display-ghibli font-bold">Practical Meter Loading Sandbox</h3>
              </div>
              <div className="flex gap-1 skewl-plaque p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMeterType('voltmeter');
                    resetMeteringInputs();
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-xs font-bold ${
                    meterType === 'voltmeter' ? 'skewl-accent-bg text-white' : 'opacity-75'
                  }`}
                >
                  Voltmeter
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMeterType('ammeter');
                    resetMeteringInputs();
                  }}
                  className={`px-2.5 py-1 rounded-[6px] text-xs font-bold ${
                    meterType === 'ammeter' ? 'skewl-accent-bg text-white' : 'opacity-75'
                  }`}
                >
                  Ammeter
                </button>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Source Voltage Vs:</span>
                  <span className="font-mono-eng tabular-nums font-bold">{VsMeter} V</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={24}
                  value={VsMeter}
                  onChange={(e) => {
                    setVsMeter(Number(e.target.value));
                    resetMeteringInputs();
                  }}
                  className="w-full"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <span>R₁ = R₂ ({meterType === 'voltmeter' ? 'kΩ scale' : 'Ω scale'}):</span>
                  <span className="font-mono-eng tabular-nums font-bold">
                    {meterType === 'voltmeter'
                      ? `${R1Meter / 1000} kΩ`
                      : `${Math.max(1, Math.round(R1Meter / 1000))} Ω`}
                  </span>
                </div>
                <input
                  type="range"
                  min={1000}
                  max={100000}
                  step={1000}
                  value={R1Meter}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setR1Meter(v);
                    setR2Meter(v);
                    resetMeteringInputs();
                  }}
                  className="w-full"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </div>

              {meterType === 'voltmeter' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    [50000, '50 kΩ (Low Z)'],
                    [1000000, '1 MΩ (Bench)'],
                    [10000000, '10 MΩ (DMM)'],
                    [Infinity, '∞ Ω (Ideal)'],
                  ].map(([val, label]) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => {
                        setRvOption(Number(val));
                        resetMeteringInputs();
                      }}
                      style={
                        rvOption === Number(val)
                          ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
                          : undefined
                      }
                      className={`py-1.5 px-2.5 skewl-tactile-btn skewl-surface-soft text-xs font-mono-eng tabular-nums font-semibold ${
                        rvOption === Number(val) ? '' : 'opacity-80'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    [10, '10 Ω (High Burden)'],
                    [1, '1 Ω (Shunt)'],
                    [0.05, '0.05 Ω (Precision)'],
                    [0, '0 Ω (Ideal)'],
                  ].map(([val, label]) => (
                    <button
                      key={String(val)}
                      type="button"
                      onClick={() => {
                        setRaOption(Number(val));
                        resetMeteringInputs();
                      }}
                      style={
                        raOption === Number(val)
                          ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
                          : undefined
                      }
                      className={`py-1.5 px-2.5 skewl-tactile-btn skewl-surface-soft text-xs font-mono-eng tabular-nums font-semibold ${
                        raOption === Number(val) ? '' : 'opacity-80'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2.5 skewl-plaque">
                <div className="text-[10px] opacity-70 uppercase font-bold font-mono-eng">Ideal</div>
                <div className="text-sm font-bold font-mono-eng tabular-nums mt-0.5">
                  {meterFeedback?.checked ? meteringData.idealReading.toFixed(3) : '?.???'}{' '}
                  {meterType === 'voltmeter' ? 'V' : 'A'}
                </div>
              </div>
              <div className="p-2.5 skewl-plaque" style={{ borderColor: 'var(--accent)' }}>
                <div className="text-[10px] uppercase font-bold font-mono-eng" style={{ color: 'var(--accent)' }}>
                  Loaded
                </div>
                <div className="text-sm font-bold font-mono-eng tabular-nums mt-0.5">
                  {meterFeedback?.checked ? meteringData.actualReading.toFixed(3) : '?.???'}{' '}
                  {meterType === 'voltmeter' ? 'V' : 'A'}
                </div>
              </div>
              <div className="p-2.5 skewl-plaque">
                <div className="text-[10px] uppercase font-bold font-mono-eng opacity-75">Error</div>
                <div className="text-sm font-bold font-mono-eng tabular-nums mt-0.5">
                  {meterFeedback?.checked ? `${meteringData.percentError.toFixed(2)}%` : '?.?%'}
                </div>
              </div>
            </div>

            <LyryxStepper
              steps={meterSteps}
              mistakesOnActiveStep={meterMistakes[meterStepIdx] ?? 0}
              headerBadge="One Step at a Time"
            />

            {meterFeedback && (
              <div className="space-y-2.5">
                <div
                  className="text-xs font-semibold font-mono-eng tabular-nums"
                  style={{ color: meterFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
                >
                  {meterFeedback.correct
                    ? 'Exact! Both ideal and loaded meter readings verified.'
                    : `Expected Ideal = ${meteringData.idealReading.toFixed(3)}, Loaded = ${meteringData.actualReading.toFixed(3)} ${meterType === 'voltmeter' ? 'V' : 'A'}.`}
                </div>
                {!meterFeedback.correct && (
                  <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                    <div className="font-display-ghibli font-bold text-xs">
                      Loading Calculation Walkthrough ({meteringData.topologyTitle}):
                    </div>
                    {meteringData.walkthroughSteps.map((step, i) => (
                      <p key={i}>• {step}</p>
                    ))}
                  </div>
                )}
                <button
                  type="button"
                  onClick={onNextQuestion}
                  className="w-full py-2 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
