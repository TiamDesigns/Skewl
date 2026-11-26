import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, Waves, XCircle } from 'lucide-react';
import {
  generateMod8ACPowerProblem,
  type Mod8ACPowerProblem,
} from '../../engine/circuitGenerators';
import { formatCleanNumber, getDifficultyTier, isNumericClose, normalizeAngleDeg, pickNaturalVariety } from '../../engine/curriculum';
import { solveCircuit } from '../../engine/solver';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { TellegenBalanceBar } from '../schematic/TellegenBalanceBar';
import { MathTex } from '../common/MathTex';

export const Module8ACPower: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subjectId: 'ac-power' | 'pf-correction' =
    activeSubject === 'pf-correction' ? 'pf-correction' : 'ac-power';

  const [problem, setProblem] = useState<Mod8ACPowerProblem>(() =>
    generateMod8ACPowerProblem(pickNaturalVariety(tier), tier, subjectId === 'pf-correction'),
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
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const loadNew = (subj: 'ac-power' | 'pf-correction', targetTier: typeof tier) => {
    setProblem(
      generateMod8ACPowerProblem(
        pickNaturalVariety(targetTier),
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
    setFeedback(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subjectId] ?? 0);
    loadNew(subjectId, subjTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subjectId]);

  const solved = useMemo(() => solveCircuit(problem.netlist), [problem]);

  const phasorVectors = useMemo(() => {
    const maxM = Math.max(problem.sourceMag, problem.targetVoMag, 1);
    const scale = 52 / maxM;
    const toXY = (mag: number, deg: number) => {
      const rad = (deg * Math.PI) / 180;
      return { x: 75 + mag * scale * Math.cos(rad), y: 75 - mag * scale * Math.sin(rad) };
    };
    return {
      vs: toXY(problem.sourceMag, problem.sourcePhasorAngleDeg),
      vo: toXY(problem.targetVoMag, problem.targetVoDeg),
    };
  }, [problem]);

  const needsPfCorrInput =
    subjectId === 'pf-correction' || (problem.tier >= 5 && problem.pfCorrC_mF > 0.01);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback) return;

    if (problem.reverseSolve) {
      const lx = Number(inRevL);
      if (Number.isNaN(lx) || !inRevL) return;
      const correct = isNumericClose(lx, problem.L * 1000, 0.04, 0.25);
      setFeedback({ checked: true, correct });
      onRecordAttempt(subjectId, correct);
      return;
    }

    const pVal = Number(inSourceP);
    const qVal = Number(inSourceQ);
    const pfVal = Number(inPF);

    if (subjectId === 'pf-correction') {
      const sVal = Number(inSApparent);
      const cVal = Number(inPfCorrC);
      if ([pVal, qVal, sVal, pfVal, cVal].some(Number.isNaN)) return;
      if (!inSourceP || !inSourceQ || !inSApparent || !inPF || !inPfCorrC) return;

      const correct =
        isNumericClose(pVal, problem.sourceP, 0.04, 0.15) &&
        isNumericClose(qVal, problem.sourceQ, 0.04, 0.15) &&
        isNumericClose(sVal, problem.sApparent, 0.04, 0.15) &&
        isNumericClose(pfVal, problem.pf, 0.04, 0.03) &&
        isNumericClose(cVal, problem.pfCorrC_mF, 0.04, 0.06);

      setFeedback({ checked: true, correct });
      onRecordAttempt(subjectId, correct);
      return;
    }

    const voM = Number(inVoMag);
    const voD = Number(inVoDeg);
    const zr = Number(inZLoadRe);
    const zi = Number(inZLoadIm);

    if ([voM, voD, pVal, qVal, pfVal, zr, zi].some(Number.isNaN)) return;
    if (!inVoMag || !inVoDeg || !inSourceP || !inSourceQ || !inPF || !inZLoadRe || !inZLoadIm) return;

    let pfCorrOk = true;
    if (needsPfCorrInput && problem.pfCorrC_mF > 0.01) {
      const cVal = Number(inPfCorrC);
      if (Number.isNaN(cVal) || !inPfCorrC) return;
      pfCorrOk = isNumericClose(cVal, problem.pfCorrC_mF, 0.04, 0.06);
    }

    const angleDiff = (a: number, b: number) => Math.abs(normalizeAngleDeg(a - b));
    const correct =
      isNumericClose(voM, problem.targetVoMag, 0.04, 0.12) &&
      angleDiff(voD, problem.targetVoDeg) <= 3.5 &&
      isNumericClose(pVal, problem.sourceP, 0.04, 0.15) &&
      isNumericClose(qVal, problem.sourceQ, 0.04, 0.15) &&
      isNumericClose(pfVal, problem.pf, 0.04, 0.03) &&
      isNumericClose(zr, problem.zLoadConjRe, 0.04, 0.15) &&
      isNumericClose(zi, problem.zLoadConjIm, 0.04, 0.15) &&
      pfCorrOk;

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
                ['ac-power', '1. Complex Power & Matching'],
                ['pf-correction', '2. PF Correction Capacitor Sizing'],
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
                  <Waves className="w-3.5 h-3.5" />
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
          showSolvedValues={Boolean(feedback?.correct)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="skewl-card p-3.5">
            <div className="text-[11px] font-mono-eng font-bold uppercase tracking-wider opacity-80 mb-2">
              Phasor Plane (ω = {problem.omega} rad/s)
            </div>
            <svg viewBox="0 0 150 150" className="w-full h-36 skewl-plaque">
              <defs>
                <marker id="ph8-vs" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#D4A359" />
                </marker>
                <marker id="ph8-vo" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#5C8D62" />
                </marker>
              </defs>
              <circle cx={75} cy={75} r={54} fill="none" className="stroke-slate-500/35" strokeDasharray="3 3" />
              <line x1={12} y1={75} x2={138} y2={75} className="stroke-slate-500/45" />
              <line x1={75} y1={12} x2={75} y2={138} className="stroke-slate-500/45" />
              <line x1={75} y1={75} x2={phasorVectors.vs.x} y2={phasorVectors.vs.y} stroke="#D4A359" strokeWidth={2.2} markerEnd="url(#ph8-vs)" />
              {feedback?.correct && (
                <line x1={75} y1={75} x2={phasorVectors.vo.x} y2={phasorVectors.vo.y} stroke="#5C8D62" strokeWidth={2.2} markerEnd="url(#ph8-vo)" />
              )}
              <text x={phasorVectors.vs.x} y={phasorVectors.vs.y - 4} fill="#D4A359" className="text-[9px] font-bold">Vs</text>
              {feedback?.correct && <text x={phasorVectors.vo.x} y={phasorVectors.vo.y - 4} fill="#5C8D62" className="text-[9px] font-bold">Vo</text>}
            </svg>
          </div>

          <div className="skewl-parchment p-3.5 flex flex-col justify-between">
            <div className="text-[11px] font-display-ghibli font-bold uppercase tracking-wider opacity-85">
              Complex Power &amp; PF Correction
            </div>
            <div className="space-y-1 text-xs py-2">
              <MathTex tex="\mathbf{S} = P + jQ = \frac{1}{2}\mathbf{V}\mathbf{I}^*,\quad \text{PF} = \frac{P}{|\mathbf{S}|}" block />
              <MathTex tex="C_{\text{corr}} = \frac{2 Q_{\text{lag}}}{\omega V_m^2},\quad \mathbf{Z}_{L,\text{opt}} = \mathbf{Z}_{\text{Th}}^*" block />
            </div>
          </div>
        </div>

        <TellegenBalanceBar
          solved={solved}
          lockedMessage={
            feedback?.checked
              ? undefined
              : 'Verify complex power values to unlock ∑P = 0 and ∑Q = 0 conservation.'
          }
        />
      </div>

      {/* Right Pane */}
      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              {problem.topologySummary && (
                <span className="text-[10px] font-mono-eng font-bold uppercase tracking-wider skewl-accent-text block">
                  {problem.topologySummary}
                </span>
              )}
              <h3 className="text-lg font-display-ghibli font-bold">
                {subjectId === 'pf-correction'
                  ? `PF Correction Capacitor Sizing (Tier ${problem.tier})`
                  : `AC Complex Power & Matching (Tier ${problem.tier})`}
              </h3>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            {problem.reverseSolve ? (
              <div className="space-y-3">
                <div
                  className="p-3 skewl-plaque font-mono-eng tabular-nums font-semibold"
                  style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                >
                  Measured |V_o| = {problem.targetVoMag.toFixed(2)} ∠ {problem.targetVoDeg.toFixed(1)}° V at ω = {problem.omega} rad/s
                </div>
                <label className="block font-bold">
                  Solve backward for <span className="font-mono-eng" style={{ color: 'var(--accent-terracotta)' }}>L_x</span> (mH):
                </label>
                <input type="number" step="any" disabled={Boolean(feedback)} value={inRevL} onChange={(e) => setInRevL(e.target.value)} className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums" />
              </div>
            ) : subjectId === 'pf-correction' ? (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold mb-1">1a. Source P (W)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inSourceP} onChange={(e) => setInSourceP(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">1b. Source Q (var)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inSourceQ} onChange={(e) => setInSourceQ(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">1c. Apparent |S| (VA)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inSApparent} onChange={(e) => setInSApparent(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">1d. Lagging PF</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inPF} onChange={(e) => setInPF(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                </div>
                <div>
                  <label className="block font-bold mb-1">
                    2. Parallel Capacitance across Vs to correct PF to 1.0 (mF):
                  </label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inPfCorrC} onChange={(e) => setInPfCorrC(e.target.value)} placeholder="mF" className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold mb-1">1a. |V_o| (V)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inVoMag} onChange={(e) => setInVoMag(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">1b. ∠V_o (deg)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inVoDeg} onChange={(e) => setInVoDeg(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-bold mb-1">2a. Source P (W)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inSourceP} onChange={(e) => setInSourceP(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">2b. Source Q (var)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inSourceQ} onChange={(e) => setInSourceQ(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">2c. PF (0..1)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inPF} onChange={(e) => setInPF(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold mb-1">3a. Optimal Re(Z_L*) (Ω)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inZLoadRe} onChange={(e) => setInZLoadRe(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">3b. Optimal Im(Z_L*) (Ω)</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inZLoadIm} onChange={(e) => setInZLoadIm(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                </div>

                {needsPfCorrInput && problem.pfCorrC_mF > 0.01 && (
                  <div>
                    <label className="block font-bold mb-1">
                      4. PF Correction Capacitance across Vs for Unity PF (mF):
                    </label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inPfCorrC} onChange={(e) => setInPfCorrC(e.target.value)} placeholder="mF" className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                )}
              </>
            )}

            {!feedback ? (
              <button type="submit" className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold">
                Verify AC Power Analysis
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
                <span>
                  {feedback.correct
                    ? 'Exact AC complex power & matching verified!'
                    : problem.reverseSolve
                      ? `Expected L_x = ${(problem.L * 1000).toFixed(2)} mH`
                      : 'Solution Breakdown:'}
                </span>
              </div>
              <div className="font-mono-eng tabular-nums text-[11px] pt-1 space-y-0.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>V_o = {formatCleanNumber(problem.targetVoMag, 2)}∠{formatCleanNumber(problem.targetVoDeg, 1)}° V</div>
                <div>P = {formatCleanNumber(problem.sourceP, 2)} W, Q = {formatCleanNumber(problem.sourceQ, 2)} var, PF = {problem.pf.toFixed(3)} ({problem.pfType})</div>
                <div>Z_L,opt = {formatCleanNumber(problem.zLoadConjRe, 2)} {problem.zLoadConjIm >= 0 ? `+ j${formatCleanNumber(problem.zLoadConjIm, 2)}` : `− j${formatCleanNumber(Math.abs(problem.zLoadConjIm), 2)}`} Ω (P_max = {problem.pMaxAC.toFixed(2)} W)</div>
                {problem.pfCorrC_mF > 0.01 && <div>PF Correction C_corr = {problem.pfCorrC_mF.toFixed(3)} mF</div>}
              </div>
              {!feedback.correct && (
                <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                  <div className="font-display-ghibli font-bold text-xs">Why &amp; Complex Power Method:</div>
                  <p>• <strong>Step 1 (Phasor output &amp; source current):</strong> At ω = {problem.omega} rad/s, Z_L = j{problem.zL} Ω and Z_C = −j{Math.abs(problem.zC)} Ω. Solve nodal V_o = <strong>{problem.targetVoMag.toFixed(2)}∠{problem.targetVoDeg.toFixed(1)}° V</strong>.</p>
                  <p>• <strong>Step 2 (Delivered Complex Power):</strong> S = ½ V_s I_s* = P + jQ ⇒ P = <strong>{problem.sourceP.toFixed(2)} W</strong>, Q = <strong>{problem.sourceQ.toFixed(2)} var</strong>, and PF = P / √(P²+Q²) = <strong>{problem.pf.toFixed(3)}</strong>.</p>
                  <p>• <strong>Step 3 (Conjugate Match &amp; PF Correction):</strong> Zero V_s to find Z_Th = {problem.zThRe.toFixed(2)} {problem.zThIm >= 0 ? `+ j${problem.zThIm.toFixed(2)}` : `− j${Math.abs(problem.zThIm).toFixed(2)}`} Ω, so Z_L,opt = Z_Th*.{problem.pfCorrC_mF > 0.01 ? ` For unity PF, C_corr = 2Q / (ω·|Vs|²) = ${problem.pfCorrC_mF.toFixed(3)} mF.` : ''}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
