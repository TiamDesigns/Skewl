import React, { useEffect, useMemo, useState } from 'react';
import { Activity, ArrowRight, CheckCircle2, RefreshCw, Waves, XCircle } from 'lucide-react';
import {
  generateMod7DampingProblem,
  generateMod7RLCSinusoidProblem,
  type Mod7DampingProblem,
  type Mod7RLCSinusoidProblem,
} from '../../engine/circuitGenerators';
import {
  formatCleanNumber,
  getDifficultyTier,
  isNumericClose,
  pickNaturalVariety,
} from '../../engine/curriculum';
import { solveCircuit } from '../../engine/solver';
import type { DifficultyTier } from '../../engine/types';
import { EngText } from '../common/EngText';
import { LyryxStepper, type LyryxStepDef } from '../common/LyryxStepper';
import { MathTex } from '../common/MathTex';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';

type Mod7Subject = 'phasor-rlc' | 'damping';

function angleCloseDeg(a: number, b: number, tolDeg = 4): boolean {
  const diff = ((((a - b) % 360) + 540) % 360) - 180;
  return Math.abs(diff) <= tolDeg;
}

export const Module7RLCSinusoid: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subjectId: Mod7Subject = activeSubject === 'damping' ? 'damping' : 'phasor-rlc';

  const [phasorProb, setPhasorProb] = useState<Mod7RLCSinusoidProblem>(() =>
    generateMod7RLCSinusoidProblem(pickNaturalVariety(tier), tier),
  );
  const [dampingProb, setDampingProb] = useState<Mod7DampingProblem>(() =>
    generateMod7DampingProblem(tier),
  );

  // Phasor inputs
  const [inXL, setInXL] = useState('');
  const [inXC, setInXC] = useState('');
  const [inSrcDeg, setInSrcDeg] = useState('');
  const [inVoMag, setInVoMag] = useState('');
  const [inVoDeg, setInVoDeg] = useState('');
  const [inIoMag, setInIoMag] = useState('');
  const [inRevL, setInRevL] = useState('');

  // Damping inputs
  const [rlcAlphaIn, setRlcAlphaIn] = useState('');
  const [rlcOmega0In, setRlcOmega0In] = useState('');
  const [rlcChoice, setRlcChoice] = useState<'overdamped' | 'critically' | 'underdamped' | null>(null);

  // Lyryx progressive state
  const [stepIdx, setStepIdx] = useState(0);
  const [stepOutcomes, setStepOutcomes] = useState<Record<number, 'passed' | 'revealed'>>({});
  const [stepMistakes, setStepMistakes] = useState<Record<number, number>>({});
  const [stepError, setStepError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const loadNew = (subj: Mod7Subject, targetTier: DifficultyTier) => {
    if (subj === 'phasor-rlc') {
      setPhasorProb(generateMod7RLCSinusoidProblem(pickNaturalVariety(targetTier), targetTier));
    } else {
      setDampingProb(generateMod7DampingProblem(targetTier));
    }
    setInXL('');
    setInXC('');
    setInSrcDeg('');
    setInVoMag('');
    setInVoDeg('');
    setInIoMag('');
    setInRevL('');
    setRlcAlphaIn('');
    setRlcOmega0In('');
    setRlcChoice(null);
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

  const activeNetlist = subjectId === 'phasor-rlc' ? phasorProb.netlist : dampingProb.netlist;
  const solved = useMemo(() => solveCircuit(activeNetlist), [activeNetlist]);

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

  const buildSteps = (): LyryxStepDef[] => {
    if (subjectId === 'damping') {
      const total = 2;
      return [
        {
          id: 'm7-dmp-freq',
          title: 'Compute Neper Frequency α & Resonant Frequency ω₀',
          subtitle: dampingProb.promptNote,
          status: statusOf(0),
          summary: `α=${formatCleanNumber(dampingProb.alpha, 2)}, ω₀=${formatCleanNumber(dampingProb.omega0, 2)} rad/s`,
          errorMessage: stepIdx === 0 ? stepError : null,
          renderBody: () => (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold mb-1">
                  <EngText text="α [Np/s]" />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(0) !== 'active'}
                  value={rlcAlphaIn}
                  onChange={(e) => setRlcAlphaIn(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">
                  <EngText text="ω₀ [rad/s]" />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(0) !== 'active'}
                  value={rlcOmega0In}
                  onChange={(e) => setRlcOmega0In(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
            </div>
          ),
          onCheck: () => {
            const a = Number(rlcAlphaIn);
            const w0 = Number(rlcOmega0In);
            if (!rlcAlphaIn.trim() || !rlcOmega0In.trim() || Number.isNaN(a) || Number.isNaN(w0)) {
              recordStepMiss(0, 'Enter both α and ω₀.');
              return;
            }
            const ok =
              isNumericClose(a, dampingProb.alpha, 0.04, 0.1) &&
              isNumericClose(w0, dampingProb.omega0, 0.04, 0.1);
            if (ok) advanceStep(0, 'passed', total);
            else {
              recordStepMiss(
                0,
                dampingProb.topology === 'series'
                  ? 'Remember: Series RLC has α = R / (2L) and ω₀ = 1 / √(LC).'
                  : 'Remember: Parallel RLC has α = 1 / (2RC) and ω₀ = 1 / √(LC).',
              );
            }
          },
          onRevealAndContinue: () => {
            setRlcAlphaIn(String(formatCleanNumber(dampingProb.alpha, 3)));
            setRlcOmega0In(String(formatCleanNumber(dampingProb.omega0, 3)));
            advanceStep(0, 'revealed', total);
          },
        },
        {
          id: 'm7-dmp-regime',
          title: 'Classify Second-Order Damping Regime',
          subtitle: 'Compare α against ω₀ to classify the natural transient response.',
          status: statusOf(1),
          summary: dampingProb.regime,
          errorMessage: stepIdx === 1 ? stepError : null,
          renderBody: () => (
            <div className="grid grid-cols-3 gap-2 text-xs">
              {(
                [
                  ['overdamped', 'Overdamped', 'α > ω₀'],
                  ['critically', 'Critically', 'α = ω₀'],
                  ['underdamped', 'Underdamped', 'α < ω₀'],
                ] as const
              ).map(([val, lbl, cond]) => (
                <button
                  key={val}
                  type="button"
                  disabled={statusOf(1) !== 'active'}
                  onClick={() => setRlcChoice(val)}
                  style={
                    rlcChoice === val
                      ? { borderColor: 'var(--accent-gold)', backgroundColor: 'var(--bg-surface-soft)', color: 'var(--accent-gold)' }
                      : undefined
                  }
                  className={`p-2.5 skewl-tactile-btn text-center ${
                    rlcChoice === val ? '' : 'skewl-surface opacity-85'
                  }`}
                >
                  <div className="font-bold">{lbl}</div>
                  <div className="text-[10px] font-mono-eng opacity-75">{cond}</div>
                </button>
              ))}
            </div>
          ),
          onCheck: () => {
            if (!rlcChoice) {
              recordStepMiss(1, 'Select one damping regime.');
              return;
            }
            if (rlcChoice === dampingProb.regime) advanceStep(1, 'passed', total);
            else {
              recordStepMiss(
                1,
                `Compare your α = ${formatCleanNumber(dampingProb.alpha, 2)} with ω₀ = ${formatCleanNumber(dampingProb.omega0, 2)}.`,
              );
            }
          },
          onRevealAndContinue: () => {
            setRlcChoice(dampingProb.regime);
            advanceStep(1, 'revealed', total);
          },
        },
      ];
    }

    if (phasorProb.reverseSolve) {
      const targetLmH = phasorProb.L * 1000;
      return [
        {
          id: 'm7-rev-l',
          title: 'Back-Solve Unknown Inductance L_x',
          subtitle: `Given ω = ${phasorProb.omega} rad/s and measured |V_o| = ${formatCleanNumber(phasorProb.targetVoMag, 2)} V, solve for L_x.`,
          status: statusOf(0),
          summary: `L_x = ${formatCleanNumber(targetLmH, 2)} mH (${formatCleanNumber(phasorProb.L, 4)} H)`,
          errorMessage: stepIdx === 0 ? stepError : null,
          renderBody: () => (
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--accent-terracotta)' }}>
                <EngText text="Unknown Inductance L_x [mH]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(0) !== 'active'}
                value={inRevL}
                onChange={(e) => setInRevL(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums text-xs"
              />
            </div>
          ),
          onCheck: () => {
            const val = Number(inRevL);
            if (!inRevL.trim() || Number.isNaN(val)) {
              recordStepMiss(0, 'Enter L_x in mH.');
              return;
            }
            if (isNumericClose(val, targetLmH, 0.05, 0.5)) advanceStep(0, 'passed', 1);
            else recordStepMiss(0, 'Set up the phasor divider/nodal equation with Z_L = jωL_x and solve for L_x = X_L/ω.');
          },
          onRevealAndContinue: () => {
            setInRevL(String(formatCleanNumber(targetLmH, 3)));
            advanceStep(0, 'revealed', 1);
          },
        },
      ];
    }

    const total = 4;
    const hasCap = phasorProb.hasCap !== false;
    return [
      {
        id: 'm7-src-angle',
        title: 'Convert Source Waveform to Cosine Reference Phasor',
        subtitle: `Read ω = ${phasorProb.omega} rad/s and convert sin(ωt + θ) → cos(ωt + θ − 90°) if the source is a sine.`,
        status: statusOf(0),
        summary: `∠V_s = ${phasorProb.sourcePhasorAngleDeg}°`,
        errorMessage: stepIdx === 0 ? stepError : null,
        renderBody: () => (
          <div className="text-xs">
            <label className="block font-bold mb-1">
              <EngText text="Source Phasor Angle ∠V_s [deg]" />
            </label>
            <input
              type="number"
              step="any"
              disabled={statusOf(0) !== 'active'}
              value={inSrcDeg}
              onChange={(e) => setInSrcDeg(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
            />
          </div>
        ),
        onCheck: () => {
          const deg = Number(inSrcDeg);
          if (!inSrcDeg.trim() || Number.isNaN(deg)) {
            recordStepMiss(0, 'Enter source phasor angle in degrees.');
            return;
          }
          if (angleCloseDeg(deg, phasorProb.sourcePhasorAngleDeg, 3)) {
            advanceStep(0, 'passed', total);
          } else {
            recordStepMiss(0, 'Subtract 90° when converting sin(...) to cosine phasor reference.');
          }
        },
        onRevealAndContinue: () => {
          setInSrcDeg(String(phasorProb.sourcePhasorAngleDeg));
          advanceStep(0, 'revealed', total);
        },
      },
      {
        id: 'm7-reactance',
        title: `Compute Reactive Impedances at ω = ${phasorProb.omega} rad/s`,
        subtitle: `Calculate X_L = ωL${hasCap ? ' and X_C = 1/(ωC)' : ''} magnitudes (positive Ω).`,
        status: statusOf(1),
        summary: `X_L=${formatCleanNumber(phasorProb.zL, 2)}Ω${hasCap ? `, X_C=${formatCleanNumber(phasorProb.zC, 2)}Ω` : ''}`,
        errorMessage: stepIdx === 1 ? stepError : null,
        renderBody: () => (
          <div className={`grid ${hasCap ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5 text-xs`}>
            <div>
              <label className="block font-bold mb-1">
                <EngText text="|X_L| = ωL [Ω]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(1) !== 'active'}
                value={inXL}
                onChange={(e) => setInXL(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
            {hasCap && (
              <div>
                <label className="block font-bold mb-1">
                  <EngText text="|X_C| = 1/(ωC) [Ω]" />
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(1) !== 'active'}
                  value={inXC}
                  onChange={(e) => setInXC(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
            )}
          </div>
        ),
        onCheck: () => {
          const xl = Number(inXL);
          const xc = Number(inXC);
          if (!inXL.trim() || Number.isNaN(xl)) {
            recordStepMiss(1, 'Enter |X_L|.');
            return;
          }
          if (hasCap && (!inXC.trim() || Number.isNaN(xc))) {
            recordStepMiss(1, 'Enter |X_C| as well.');
            return;
          }
          const ok =
            isNumericClose(xl, phasorProb.zL, 0.04, 0.15) &&
            (!hasCap || isNumericClose(xc, phasorProb.zC, 0.04, 0.15));
          if (ok) advanceStep(1, 'passed', total);
          else recordStepMiss(1, 'Remember: Z_L = +jωL and Z_C = 1/(jωC) = −j/(ωC).');
        },
        onRevealAndContinue: () => {
          setInXL(String(formatCleanNumber(phasorProb.zL, 3)));
          if (hasCap) setInXC(String(formatCleanNumber(phasorProb.zC, 3)));
          advanceStep(1, 'revealed', total);
        },
      },
      {
        id: 'm7-vo',
        title: 'Solve Output Voltage Phasor V_o',
        subtitle: 'Apply AC voltage divider / phasor nodal analysis to find |V_o| and ∠V_o.',
        status: statusOf(2),
        summary: `|V_o|=${formatCleanNumber(phasorProb.targetVoMag, 2)}V ∠${formatCleanNumber(phasorProb.targetVoDeg, 1)}°`,
        errorMessage: stepIdx === 2 ? stepError : null,
        renderBody: () => (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-bold mb-1">
                <EngText text="|V_o| [V]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(2) !== 'active'}
                value={inVoMag}
                onChange={(e) => setInVoMag(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">
                <EngText text="∠V_o [deg]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(2) !== 'active'}
                value={inVoDeg}
                onChange={(e) => setInVoDeg(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
          </div>
        ),
        onCheck: () => {
          const mag = Number(inVoMag);
          const deg = Number(inVoDeg);
          if (!inVoMag.trim() || !inVoDeg.trim() || Number.isNaN(mag) || Number.isNaN(deg)) {
            recordStepMiss(2, 'Enter both |V_o| and ∠V_o.');
            return;
          }
          const ok =
            isNumericClose(mag, phasorProb.targetVoMag, 0.05, 0.2) &&
            angleCloseDeg(deg, phasorProb.targetVoDeg, 4);
          if (ok) advanceStep(2, 'passed', total);
          else recordStepMiss(2, 'Check complex impedance addition/division in phasor domain.');
        },
        onRevealAndContinue: () => {
          setInVoMag(String(formatCleanNumber(phasorProb.targetVoMag, 3)));
          setInVoDeg(String(formatCleanNumber(phasorProb.targetVoDeg, 1)));
          advanceStep(2, 'revealed', total);
        },
      },
      {
        id: 'm7-io',
        title: 'Solve Load Current Magnitude |I_o|',
        subtitle: phasorProb.tier >= 5 ? 'Compute |I_o| = |V_o| / |R₄ + Z_C2|.' : 'Compute |I_o| = |V_o| / R_load.',
        status: statusOf(3),
        summary: `|I_o|=${formatCleanNumber(phasorProb.targetIoMag, 2)} A`,
        errorMessage: stepIdx === 3 ? stepError : null,
        renderBody: () => (
          <div className="text-xs">
            <label className="block font-bold mb-1">
              <EngText text="|I_o| [A]" />
            </label>
            <input
              type="number"
              step="any"
              disabled={statusOf(3) !== 'active'}
              value={inIoMag}
              onChange={(e) => setInIoMag(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
            />
          </div>
        ),
        onCheck: () => {
          const mag = Number(inIoMag);
          if (!inIoMag.trim() || Number.isNaN(mag)) {
            recordStepMiss(3, 'Enter |I_o| in Amperes.');
            return;
          }
          if (isNumericClose(mag, phasorProb.targetIoMag, 0.05, 0.1)) {
            advanceStep(3, 'passed', total);
          } else {
            recordStepMiss(3, 'Divide |V_o| by load resistance R_L (or check complex branch current).');
          }
        },
        onRevealAndContinue: () => {
          setInIoMag(String(formatCleanNumber(phasorProb.targetIoMag, 3)));
          advanceStep(3, 'revealed', total);
        },
      },
    ];
  };

  const lyryxSteps = buildSteps();

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5">
      <div className="@[920px]:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['phasor-rlc', '1. Sinusoidal RLC Phasor'],
                ['damping', '2. Second-Order (α vs ω₀)'],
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
                  {k === 'phasor-rlc' ? <Waves className="w-3.5 h-3.5" /> : <Activity className="w-3.5 h-3.5" />}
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
          netlist={activeNetlist}
          solved={solved}
          showSolvedValues={Boolean(feedback?.checked)}
        />
      </div>

      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <h3 className="text-lg font-display-ghibli font-bold">
            {subjectId === 'damping'
              ? `Second-Order RLC Natural Response (Tier ${dampingProb.tier})`
              : `Phasor Steady-State Network (Tier ${phasorProb.tier})`}
          </h3>

          <div className="p-3 skewl-parchment">
            <MathTex
              tex={
                subjectId === 'damping'
                  ? '\\alpha_{\\text{series}}=\\frac{R}{2L},\\; \\alpha_{\\text{parallel}}=\\frac{1}{2RC},\\; \\omega_0=\\frac{1}{\\sqrt{LC}}'
                  : 'Z_L = j\\omega L,\\quad Z_C = \\frac{1}{j\\omega C} = -j\\frac{1}{\\omega C},\\quad \\sin(\\omega t+\\theta)=\\cos(\\omega t+\\theta-90^\\circ)'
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
                      subjectId === 'damping'
                        ? `α=${formatCleanNumber(dampingProb.alpha, 2)}, ω₀=${formatCleanNumber(dampingProb.omega0, 2)} (${dampingProb.regime})`
                        : `|V_o|=${formatCleanNumber(phasorProb.targetVoMag, 2)}V ∠${formatCleanNumber(phasorProb.targetVoDeg, 1)}°, |I_o|=${formatCleanNumber(phasorProb.targetIoMag, 2)}A`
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
