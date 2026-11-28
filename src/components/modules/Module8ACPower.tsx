import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Flame, Gauge, RefreshCw, XCircle } from 'lucide-react';
import { generateMod8ACPowerProblem, type Mod8ACPowerProblem } from '../../engine/circuitGenerators';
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
import { TellegenBalanceBar } from '../schematic/TellegenBalanceBar';

type Mod8Subject = 'ac-power' | 'pf-correction';

function angleCloseDeg(a: number, b: number, tolDeg = 4): boolean {
  const diff = ((((a - b) % 360) + 540) % 360) - 180;
  return Math.abs(diff) <= tolDeg;
}

export const Module8ACPower: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subjectId: Mod8Subject = activeSubject === 'pf-correction' ? 'pf-correction' : 'ac-power';

  const [problem, setProblem] = useState<Mod8ACPowerProblem>(() =>
    generateMod8ACPowerProblem(
      subjectId === 'ac-power' ? pickNaturalVariety(tier) : false,
      tier,
      subjectId === 'pf-correction',
    ),
  );

  const [inVoMag, setInVoMag] = useState('');
  const [inVoDeg, setInVoDeg] = useState('');
  const [inSourceP, setInSourceP] = useState('');
  const [inSourceQ, setInSourceQ] = useState('');
  const [inSApparent, setInSApparent] = useState('');
  const [inPF, setInPF] = useState('');
  const [inZLoadRe, setInZLoadRe] = useState('');
  const [inZLoadIm, setInZLoadIm] = useState('');
  const [inPfCorrC, setInPfCorrC] = useState('');
  const [inRevL, setInRevL] = useState('');

  const [stepIdx, setStepIdx] = useState(0);
  const [stepOutcomes, setStepOutcomes] = useState<Record<number, 'passed' | 'revealed'>>({});
  const [stepMistakes, setStepMistakes] = useState<Record<number, number>>({});
  const [stepError, setStepError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const loadNew = (subj: Mod8Subject, targetTier: DifficultyTier) => {
    setProblem(
      generateMod8ACPowerProblem(
        subj === 'ac-power' ? pickNaturalVariety(targetTier) : false,
        targetTier,
        subj === 'pf-correction',
      ),
    );
    setInVoMag('');
    setInVoDeg('');
    setInSourceP('');
    setInSourceQ('');
    setInSApparent('');
    setInPF('');
    setInZLoadRe('');
    setInZLoadIm('');
    setInPfCorrC('');
    setInRevL('');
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
    if (subjectId === 'pf-correction') {
      const total = 2;
      return [
        {
          id: 'm8-pf-s',
          title: 'Compute Existing Source Complex Power (P, Q, |S|, PF)',
          subtitle: `Compute delivered average P, reactive Q, apparent |S| = √(P²+Q²), and power factor (${problem.pfType}).`,
          status: statusOf(0),
          summary: `P=${formatCleanNumber(problem.sourceP, 2)}W, Q=${formatCleanNumber(problem.sourceQ, 2)}VAR, PF=${formatCleanNumber(problem.pf, 3)}`,
          errorMessage: stepIdx === 0 ? stepError : null,
          renderBody: () => (
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold mb-1">P [W]</label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(0) !== 'active'}
                  value={inSourceP}
                  onChange={(e) => setInSourceP(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Q [VAR]</label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(0) !== 'active'}
                  value={inSourceQ}
                  onChange={(e) => setInSourceQ(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">|S| [VA]</label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(0) !== 'active'}
                  value={inSApparent}
                  onChange={(e) => setInSApparent(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">PF (0–1)</label>
                <input
                  type="number"
                  step="any"
                  disabled={statusOf(0) !== 'active'}
                  value={inPF}
                  onChange={(e) => setInPF(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
                />
              </div>
            </div>
          ),
          onCheck: () => {
            const p = Number(inSourceP);
            const q = Number(inSourceQ);
            const s = Number(inSApparent);
            const pf = Number(inPF);
            if ([inSourceP, inSourceQ, inSApparent, inPF].some((x) => !x.trim()) || [p, q, s, pf].some(Number.isNaN)) {
              recordStepMiss(0, 'Fill in P, Q, |S|, and PF.');
              return;
            }
            const ok =
              isNumericClose(p, problem.sourceP, 0.05, 0.3) &&
              isNumericClose(q, problem.sourceQ, 0.05, 0.3) &&
              isNumericClose(s, problem.sApparent, 0.05, 0.3) &&
              isNumericClose(pf, problem.pf, 0.04, 0.03);
            if (ok) advanceStep(0, 'passed', total);
            else recordStepMiss(0, 'Use S = ½ V_s I_s* with peak phasor magnitudes: P = Re(S), Q = Im(S), |S| = √(P²+Q²).');
          },
          onRevealAndContinue: () => {
            setInSourceP(String(formatCleanNumber(problem.sourceP, 3)));
            setInSourceQ(String(formatCleanNumber(problem.sourceQ, 3)));
            setInSApparent(String(formatCleanNumber(problem.sApparent, 3)));
            setInPF(String(formatCleanNumber(problem.pf, 4)));
            advanceStep(0, 'revealed', total);
          },
        },
        {
          id: 'm8-pf-cap',
          title: 'Size Shunt Correction Capacitor C_corr for Unity PF',
          subtitle: `Select C_corr [mF] placed in parallel with the source so Q_C cancels Q (${formatCleanNumber(problem.sourceQ, 2)} VAR).`,
          status: statusOf(1),
          summary: `C_corr = ${formatCleanNumber(problem.pfCorrC_mF, 3)} mF`,
          errorMessage: stepIdx === 1 ? stepError : null,
          renderBody: () => (
            <div className="text-xs">
              <label className="block font-bold mb-1" style={{ color: 'var(--accent)' }}>
                <EngText text="Parallel Correction Capacitor C_corr [mF]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(1) !== 'active'}
                value={inPfCorrC}
                onChange={(e) => setInPfCorrC(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
          ),
          onCheck: () => {
            const c = Number(inPfCorrC);
            if (!inPfCorrC.trim() || Number.isNaN(c)) {
              recordStepMiss(1, 'Enter C_corr in mF.');
              return;
            }
            if (isNumericClose(c, problem.pfCorrC_mF, 0.06, 0.02)) advanceStep(1, 'passed', total);
            else recordStepMiss(1, 'Solve Q_C = −½ ω C V_m² = −Q ⇒ C = 2Q / (ω V_m²), then multiply by 1000 for mF.');
          },
          onRevealAndContinue: () => {
            setInPfCorrC(String(formatCleanNumber(problem.pfCorrC_mF, 4)));
            advanceStep(1, 'revealed', total);
          },
        },
      ];
    }

    if (problem.reverseSolve) {
      const targetLmH = problem.L * 1000;
      return [
        {
          id: 'm8-rev-l',
          title: 'Reverse-Solve Unknown Inductance L_x from Power Specs',
          subtitle: `Given ω = ${problem.omega} rad/s and source P = ${formatCleanNumber(problem.sourceP, 2)} W, solve for L_x.`,
          status: statusOf(0),
          summary: `L_x = ${formatCleanNumber(targetLmH, 2)} mH`,
          errorMessage: stepIdx === 0 ? stepError : null,
          renderBody: () => (
            <div className="text-xs">
              <label className="block font-bold mb-1" style={{ color: 'var(--accent-terracotta)' }}>
                <EngText text="Unknown Inductance L_x [mH]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(0) !== 'active'}
                value={inRevL}
                onChange={(e) => setInRevL(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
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
            else recordStepMiss(0, 'Use P = ½ V_m² Re(1/Z_in) to solve for X_L = ωL_x.');
          },
          onRevealAndContinue: () => {
            setInRevL(String(formatCleanNumber(targetLmH, 3)));
            advanceStep(0, 'revealed', 1);
          },
        },
      ];
    }

    const needPfStep = problem.pfType === 'lagging' && problem.pfCorrC_mF > 0.01;
    const total = needPfStep ? 4 : 3;

    const steps: LyryxStepDef[] = [
      {
        id: 'm8-vo',
        title: 'Solve Load Output Voltage Phasor V_o',
        subtitle: `Solve the phasor network at ω = ${problem.omega} rad/s for |V_o| and ∠V_o.`,
        status: statusOf(0),
        summary: `|V_o|=${formatCleanNumber(problem.targetVoMag, 2)}V ∠${formatCleanNumber(problem.targetVoDeg, 1)}°`,
        errorMessage: stepIdx === 0 ? stepError : null,
        renderBody: () => (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-bold mb-1">
                <EngText text="|V_o| [V]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(0) !== 'active'}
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
                disabled={statusOf(0) !== 'active'}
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
            recordStepMiss(0, 'Enter |V_o| and ∠V_o.');
            return;
          }
          const ok =
            isNumericClose(mag, problem.targetVoMag, 0.05, 0.25) &&
            angleCloseDeg(deg, problem.targetVoDeg, 4);
          if (ok) advanceStep(0, 'passed', total);
          else recordStepMiss(0, 'Check branch reactances (Z_L=jωL, Z_C=-j/(ωC)) and phasor divider/nodal equations.');
        },
        onRevealAndContinue: () => {
          setInVoMag(String(formatCleanNumber(problem.targetVoMag, 3)));
          setInVoDeg(String(formatCleanNumber(problem.targetVoDeg, 1)));
          advanceStep(0, 'revealed', total);
        },
      },
      {
        id: 'm8-pq',
        title: 'Compute Source Complex Power P, Q & Power Factor',
        subtitle: `Evaluate S = ½ V_s I_s* (source PF is ${problem.pfType}).`,
        status: statusOf(1),
        summary: `P=${formatCleanNumber(problem.sourceP, 2)}W, Q=${formatCleanNumber(problem.sourceQ, 2)}VAR, PF=${formatCleanNumber(problem.pf, 3)}`,
        errorMessage: stepIdx === 1 ? stepError : null,
        renderBody: () => (
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <label className="block font-bold mb-1">P [W]</label>
              <input
                type="number"
                step="any"
                disabled={statusOf(1) !== 'active'}
                value={inSourceP}
                onChange={(e) => setInSourceP(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Q [VAR]</label>
              <input
                type="number"
                step="any"
                disabled={statusOf(1) !== 'active'}
                value={inSourceQ}
                onChange={(e) => setInSourceQ(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">PF (0–1)</label>
              <input
                type="number"
                step="any"
                disabled={statusOf(1) !== 'active'}
                value={inPF}
                onChange={(e) => setInPF(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
          </div>
        ),
        onCheck: () => {
          const p = Number(inSourceP);
          const q = Number(inSourceQ);
          const pf = Number(inPF);
          if ([inSourceP, inSourceQ, inPF].some((x) => !x.trim()) || [p, q, pf].some(Number.isNaN)) {
            recordStepMiss(1, 'Fill in P, Q, and PF.');
            return;
          }
          const ok =
            isNumericClose(p, problem.sourceP, 0.05, 0.3) &&
            isNumericClose(q, problem.sourceQ, 0.05, 0.3) &&
            isNumericClose(pf, problem.pf, 0.04, 0.03);
          if (ok) advanceStep(1, 'passed', total);
          else recordStepMiss(1, 'Use S = ½ V_s I_s*: average power P = Re(S), reactive Q = Im(S), PF = P/|S|.');
        },
        onRevealAndContinue: () => {
          setInSourceP(String(formatCleanNumber(problem.sourceP, 3)));
          setInSourceQ(String(formatCleanNumber(problem.sourceQ, 3)));
          setInPF(String(formatCleanNumber(problem.pf, 4)));
          advanceStep(1, 'revealed', total);
        },
      },
      {
        id: 'm8-conj',
        title: 'Find Optimal Conjugate-Matched Load Z_L* = Z_Th*',
        subtitle: 'Compute the complex conjugate load impedance R_L + jX_L for maximum AC average power transfer.',
        status: statusOf(2),
        summary: `Z_L* = ${formatCleanNumber(problem.zLoadConjRe, 2)} ${problem.zLoadConjIm >= 0 ? '+' : '−'} j${formatCleanNumber(Math.abs(problem.zLoadConjIm), 2)} Ω`,
        errorMessage: stepIdx === 2 ? stepError : null,
        renderBody: () => (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-bold mb-1">
                <EngText text="R_L = Re(Z_L*) [Ω]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(2) !== 'active'}
                value={inZLoadRe}
                onChange={(e) => setInZLoadRe(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">
                <EngText text="X_L = Im(Z_L*) [Ω]" />
              </label>
              <input
                type="number"
                step="any"
                disabled={statusOf(2) !== 'active'}
                value={inZLoadIm}
                onChange={(e) => setInZLoadIm(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
              />
            </div>
          </div>
        ),
        onCheck: () => {
          const re = Number(inZLoadRe);
          const im = Number(inZLoadIm);
          if (!inZLoadRe.trim() || !inZLoadIm.trim() || Number.isNaN(re) || Number.isNaN(im)) {
            recordStepMiss(2, 'Enter both real and imaginary parts of Z_L*.');
            return;
          }
          const ok =
            isNumericClose(re, problem.zLoadConjRe, 0.05, 0.2) &&
            isNumericClose(im, problem.zLoadConjIm, 0.05, 0.2);
          if (ok) advanceStep(2, 'passed', total);
          else recordStepMiss(2, 'Remember: Z_Th = R_Th + jX_Th ⇒ conjugate load Z_L* = R_Th − jX_Th.');
        },
        onRevealAndContinue: () => {
          setInZLoadRe(String(formatCleanNumber(problem.zLoadConjRe, 3)));
          setInZLoadIm(String(formatCleanNumber(problem.zLoadConjIm, 3)));
          advanceStep(2, 'revealed', total);
        },
      },
    ];

    if (needPfStep) {
      steps.push({
        id: 'm8-corr',
        title: 'Size Parallel PF Correction Capacitor C_corr',
        subtitle: 'Select C_corr [mF] placed across the source to bring total PF to unity.',
        status: statusOf(3),
        summary: `C_corr = ${formatCleanNumber(problem.pfCorrC_mF, 3)} mF`,
        errorMessage: stepIdx === 3 ? stepError : null,
        renderBody: () => (
          <div className="text-xs">
            <label className="block font-bold mb-1">
              <EngText text="Parallel C_corr [mF]" />
            </label>
            <input
              type="number"
              step="any"
              disabled={statusOf(3) !== 'active'}
              value={inPfCorrC}
              onChange={(e) => setInPfCorrC(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums"
            />
          </div>
        ),
        onCheck: () => {
          const c = Number(inPfCorrC);
          if (!inPfCorrC.trim() || Number.isNaN(c)) {
            recordStepMiss(3, 'Enter C_corr in mF.');
            return;
          }
          if (isNumericClose(c, problem.pfCorrC_mF, 0.06, 0.02)) advanceStep(3, 'passed', total);
          else recordStepMiss(3, 'Solve C = 2Q / (ω V_m²), then convert F → mF (×1000).');
        },
        onRevealAndContinue: () => {
          setInPfCorrC(String(formatCleanNumber(problem.pfCorrC_mF, 4)));
          advanceStep(3, 'revealed', total);
        },
      });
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
                ['ac-power', '1. Complex Power & Matching'],
                ['pf-correction', '2. PF Correction'],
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
                  {k === 'ac-power' ? <Flame className="w-3.5 h-3.5" /> : <Gauge className="w-3.5 h-3.5" />}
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
        />

        {feedback?.checked && <TellegenBalanceBar solved={solved} />}
      </div>

      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <h3 className="text-lg font-display-ghibli font-bold">
            {subjectId === 'pf-correction'
              ? `Power Factor Correction Lab (Tier ${problem.tier})`
              : `AC Complex Power & Maximum Transfer (Tier ${problem.tier})`}
          </h3>

          <div className="p-3 skewl-parchment">
            <MathTex
              tex="S = \tfrac{1}{2}\mathbf{V}\mathbf{I}^* = P + jQ,\quad \text{PF} = \frac{P}{|S|},\quad \mathbf{Z}_L^* = \mathbf{Z}_{\text{Th}}^*"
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
                    text={`P=${formatCleanNumber(problem.sourceP, 2)}W, Q=${formatCleanNumber(problem.sourceQ, 2)}VAR, PF=${formatCleanNumber(problem.pf, 3)} (${problem.pfType}), Z_L*=${formatCleanNumber(problem.zLoadConjRe, 2)}${problem.zLoadConjIm >= 0 ? '+' : '−'}j${formatCleanNumber(Math.abs(problem.zLoadConjIm), 2)}Ω`}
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
