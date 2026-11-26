import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, Waves, XCircle } from 'lucide-react';
import {
  generateMod7DampingProblem,
  generateMod7RLCSinusoidProblem,
  type Mod7DampingProblem,
  type Mod7RLCSinusoidProblem,
} from '../../engine/circuitGenerators';
import { formatCleanNumber, getDifficultyTier, isNumericClose, normalizeAngleDeg, pickNaturalVariety } from '../../engine/curriculum';
import { solveCircuit } from '../../engine/solver';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { TellegenBalanceBar } from '../schematic/TellegenBalanceBar';
import { MathTex } from '../common/MathTex';

export const Module7RLCSinusoid: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subMode: 'phasor-rlc' | 'damping' = activeSubject === 'damping' ? 'damping' : 'phasor-rlc';

  const [problem, setProblem] = useState<Mod7RLCSinusoidProblem>(() =>
    generateMod7RLCSinusoidProblem(pickNaturalVariety(tier), tier),
  );

  const [inXL, setInXL] = useState('');
  const [inXC, setInXC] = useState('');
  const [inSrcDeg, setInSrcDeg] = useState('');
  const [inVoMag, setInVoMag] = useState('');
  const [inVoDeg, setInVoDeg] = useState('');
  const [inIoMag, setInIoMag] = useState('');
  const [inRevL, setInRevL] = useState('');
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const [dampingProblem, setDampingProblem] = useState<Mod7DampingProblem>(() =>
    generateMod7DampingProblem(tier),
  );
  const [rlcChoice, setRlcChoice] = useState<'overdamped' | 'critically' | 'underdamped' | null>(null);
  const [rlcAlphaIn, setRlcAlphaIn] = useState('');
  const [rlcOmega0In, setRlcOmega0In] = useState('');
  const [rlcFeedback, setRlcFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const regenerateDamping = (targetTier = tier) => {
    setDampingProblem(generateMod7DampingProblem(targetTier));
    setRlcChoice(null);
    setRlcAlphaIn('');
    setRlcOmega0In('');
    setRlcFeedback(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subMode] ?? 0);
    if (subMode === 'phasor-rlc') {
      setProblem(generateMod7RLCSinusoidProblem(pickNaturalVariety(subjTier), subjTier));
      setInXL('');
      setInXC('');
      setInSrcDeg('');
      setInVoMag('');
      setInVoDeg('');
      setInIoMag('');
      setInRevL('');
      setFeedback(null);
    } else {
      regenerateDamping(subjTier);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subMode]);

  const solved = useMemo(() => solveCircuit(problem.netlist), [problem]);

  const rlcStats = useMemo(() => {
    const { alpha, omega0, regime } = dampingProblem;
    const diff = alpha * alpha - omega0 * omega0;
    const pts: string[] = [];
    const tMax = 6 / Math.max(omega0, 0.5);
    for (let i = 0; i <= 70; i++) {
      const t = (i / 70) * tMax;
      let y = 0;
      if (regime === 'underdamped') {
        const wd = Math.sqrt(Math.max(1e-6, omega0 * omega0 - alpha * alpha));
        y = Math.exp(-alpha * t) * (Math.cos(wd * t) + (alpha / wd) * Math.sin(wd * t));
      } else if (regime === 'critically') {
        y = Math.exp(-alpha * t) * (1 + alpha * t);
      } else {
        const sq = Math.sqrt(Math.max(0, diff));
        const s1 = -alpha + sq;
        const s2 = -alpha - sq;
        y = (s2 * Math.exp(s1 * t) - s1 * Math.exp(s2 * t)) / (s2 - s1);
      }
      const px = 30 + (i / 70) * 260;
      const py = 75 - y * 45;
      pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return { alpha, omega0, regime, pts: pts.join(' ') };
  }, [dampingProblem]);

  const handleVerifyPhasor = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback) return;

    if (problem.reverseSolve) {
      const lx = Number(inRevL);
      if (Number.isNaN(lx) || !inRevL) return;
      const correct = isNumericClose(lx, problem.L * 1000, 0.04, 0.25);
      setFeedback({ checked: true, correct });
      onRecordAttempt('phasor-rlc', correct);
      return;
    }

    const xlVal = Number(inXL);
    const sDeg = Number(inSrcDeg);
    const voM = Number(inVoMag);
    const voD = Number(inVoDeg);
    const ioM = Number(inIoMag);
    if ([xlVal, sDeg, voM, voD, ioM].some(Number.isNaN) || !inXL || !inSrcDeg || !inVoMag || !inVoDeg || !inIoMag) return;

    let xcOk = true;
    if (problem.hasCap !== false) {
      const xcVal = Number(inXC);
      if (Number.isNaN(xcVal) || !inXC) return;
      xcOk = isNumericClose(xcVal, Math.abs(problem.zC), 0.04, 0.12);
    }

    const angleDiff = (a: number, b: number) => Math.abs(normalizeAngleDeg(a - b));
    const correct =
      isNumericClose(xlVal, problem.zL, 0.04, 0.12) &&
      xcOk &&
      angleDiff(sDeg, problem.sourcePhasorAngleDeg) <= 2.5 &&
      isNumericClose(voM, problem.targetVoMag, 0.04, 0.12) &&
      angleDiff(voD, problem.targetVoDeg) <= 3.5 &&
      isNumericClose(ioM, problem.targetIoMag, 0.04, 0.08);

    setFeedback({ checked: true, correct });
    onRecordAttempt('phasor-rlc', correct);
  };

  const handleVerifyDamping = (e: React.FormEvent) => {
    e.preventDefault();
    if (rlcFeedback) return;
    const a = Number(rlcAlphaIn);
    const w = Number(rlcOmega0In);
    if (!rlcChoice || Number.isNaN(a) || Number.isNaN(w) || !rlcAlphaIn || !rlcOmega0In) return;
    const correct =
      rlcChoice === rlcStats.regime &&
      isNumericClose(a, rlcStats.alpha, 0.04, 0.08) &&
      isNumericClose(w, rlcStats.omega0, 0.04, 0.08);
    setRlcFeedback({ checked: true, correct });
    onRecordAttempt('damping', correct);
  };

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
      <div className="@[920px]:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 skewl-card p-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onSelectSubject('phasor-rlc')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 skewl-tactile-btn text-xs font-bold ${
                subMode === 'phasor-rlc' ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80 hover:opacity-100'
              }`}
            >
              <Waves className="w-3.5 h-3.5" />
              <span>1. Sinusoidal RLC Phasor Network</span>
              <span className="font-mono-eng tabular-nums text-[10px] opacity-85">
                ({Math.min(subStreaks['phasor-rlc'] ?? 0, 5)}/5)
              </span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSubject('damping')}
              className={`px-3 py-1.5 skewl-tactile-btn text-xs font-bold flex items-center gap-1.5 ${
                subMode === 'damping' ? 'skewl-accent-bg text-white' : 'skewl-surface-soft opacity-80 hover:opacity-100'
              }`}
            >
              <span>2. Second-Order RLC (α vs. ω₀)</span>
              <span className="font-mono-eng tabular-nums text-[10px] opacity-85">
                ({Math.min(subStreaks['damping'] ?? 0, 5)}/5)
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

        {subMode === 'phasor-rlc' ? (
          <>
            <CircuitSchematicSVG
              netlist={problem.netlist}
              solved={solved}
              showSolvedValues={Boolean(feedback?.correct)}
            />
            <TellegenBalanceBar
              solved={solved}
              lockedMessage={
                feedback?.checked
                  ? undefined
                  : 'Solve the sinusoidal steady-state phasors to unlock complex power conservation.'
              }
            />
          </>
        ) : (
          <div className="space-y-4">
            <CircuitSchematicSVG netlist={dampingProblem.netlist} />
            <div className="skewl-card p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-display-ghibli font-bold">
                  {dampingProblem.netlist.title}
                </h3>
                <span className="text-[11px] font-mono-eng font-bold uppercase opacity-75">
                  {dampingProblem.topology} RLC
                </span>
              </div>
              <p className="text-xs opacity-80">{dampingProblem.promptNote}</p>
              {rlcFeedback?.checked ? (
                <svg viewBox="0 0 320 130" className="w-full h-40 rounded-lg skewl-plaque">
                  <line x1={30} y1={75} x2={300} y2={75} className="stroke-slate-400" strokeWidth={1.2} />
                  <line x1={30} y1={15} x2={30} y2={115} className="stroke-slate-400" strokeWidth={1.2} />
                  <polyline points={rlcStats.pts} fill="none" stroke="#88B88E" strokeWidth={2.5} />
                  <text x={295} y={24} textAnchor="end" fill="#D4A359" className="text-[10px] font-mono-eng font-bold uppercase">
                    {rlcStats.regime}
                  </text>
                </svg>
              ) : (
                <div className="skewl-plaque p-6 text-center text-xs opacity-80">
                  Compute R_eq, α, and ω₀ from the schematic to classify the damping regime and unlock the waveform plot.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right Pane */}
      <div className="@[920px]:col-span-5 space-y-4">
        {subMode === 'phasor-rlc' ? (
          <div className="skewl-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-display-ghibli font-bold">
                RLC Sinusoidal Steady-State (ω = {problem.omega} rad/s)
              </h3>
            </div>

            <div className="p-3 skewl-parchment text-xs">
              <MathTex tex="Z_L = j\omega L,\quad Z_C = \frac{1}{j\omega C} = -j\frac{1}{\omega C}" block />
            </div>

            <form onSubmit={handleVerifyPhasor} className="space-y-3 text-xs">
              {problem.reverseSolve ? (
                <div className="space-y-2.5">
                  <div
                    className="p-3 skewl-plaque font-mono-eng tabular-nums font-semibold"
                    style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                  >
                    Measured V_o = {problem.targetVoMag.toFixed(2)} ∠ {problem.targetVoDeg.toFixed(1)}° V
                  </div>
                  <label className="block font-bold">
                    Solve backward for <span className="font-mono-eng" style={{ color: 'var(--accent-terracotta)' }}>L_x</span> (in mH):
                  </label>
                  <input type="number" step="any" disabled={Boolean(feedback)} value={inRevL} onChange={(e) => setInRevL(e.target.value)} className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums" />
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold mb-1">1a. X_L = ωL (Ω)</label>
                      <input type="number" step="any" disabled={Boolean(feedback)} value={inXL} onChange={(e) => setInXL(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                    </div>
                    {problem.hasCap !== false && (
                      <div>
                        <label className="block font-bold mb-1">1b. |X_C| = 1/(ωC) (Ω)</label>
                        <input type="number" step="any" disabled={Boolean(feedback)} value={inXC} onChange={(e) => setInXC(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block font-bold mb-1">
                      2. Source Cosine-Reference Angle ∠V_s (deg):
                    </label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inSrcDeg} onChange={(e) => setInSrcDeg(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold mb-1">3a. |V_o| Magnitude (V)</label>
                      <input type="number" step="any" disabled={Boolean(feedback)} value={inVoMag} onChange={(e) => setInVoMag(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">3b. ∠V_o Angle (deg)</label>
                      <input type="number" step="any" disabled={Boolean(feedback)} value={inVoDeg} onChange={(e) => setInVoDeg(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">4. Load Current Magnitude |I_o| (A):</label>
                    <input type="number" step="any" disabled={Boolean(feedback)} value={inIoMag} onChange={(e) => setInIoMag(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                  </div>
                </>
              )}

              {!feedback ? (
                <button type="submit" className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white font-bold">
                  Verify RLC Phasor Solution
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
                  <span>{feedback.correct ? 'Exact steady-state RLC phasor match!' : 'Solution Summary:'}</span>
                </div>
                <div className="font-mono-eng tabular-nums text-[11px] space-y-0.5">
                  <div>
                    Z_L = j{problem.zL} Ω{problem.hasCap !== false ? `, Z_C = −j${Math.abs(problem.zC)} Ω` : ''}, V_s = {problem.sourceMag}∠{problem.sourcePhasorAngleDeg}° V
                  </div>
                  <div>V_o = {formatCleanNumber(problem.targetVoMag, 2)}∠{formatCleanNumber(problem.targetVoDeg, 1)}° V, |I_o| = {formatCleanNumber(problem.targetIoMag, 2)} A</div>
                  {problem.reverseSolve && <div>L_x = {(problem.L * 1000).toFixed(2)} mH</div>}
                </div>
                {!feedback.correct && (
                  <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                    <div className="font-display-ghibli font-bold text-xs">Why &amp; Phasor Steps:</div>
                    <p>• <strong>Step 1 (Cosine phasor):</strong> {problem.sourceFunc === 'sin' ? `Convert sin to cos by subtracting 90°: ${problem.sourceTimeAngleDeg}° − 90° = ${problem.sourcePhasorAngleDeg}°.` : `Source is already cosine: ∠V_s = ${problem.sourcePhasorAngleDeg}°.`}</p>
                    <p>• <strong>Step 2 (Impedances at ω = {problem.omega} rad/s):</strong> Z_L = jωL = j{problem.zL} Ω{problem.hasCap !== false ? ` and Z_C = −j/(ωC) = −j${Math.abs(problem.zC)} Ω` : ''}.</p>
                    <p>• <strong>Step 3 (Complex nodal/divider solve):</strong> V_o = <strong>{problem.targetVoMag.toFixed(2)}∠{problem.targetVoDeg.toFixed(1)}° V</strong> and |I_o| = <strong>{problem.targetIoMag.toFixed(3)} A</strong>.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="skewl-card p-5 space-y-4">
            <h3 className="text-lg font-display-ghibli font-bold">
              Second-Order RLC Classification (Tier {dampingProblem.tier})
            </h3>
            <div className="p-3 skewl-parchment text-xs">
              <MathTex
                tex={
                  dampingProblem.topology === 'series'
                    ? '\\alpha = \\frac{R_{\\text{eq}}}{2L_{\\text{eq}}},\\quad \\omega_0 = \\frac{1}{\\sqrt{L_{\\text{eq}} C_{\\text{eq}}}}'
                    : '\\alpha = \\frac{1}{2R_{\\text{eq}} C_{\\text{eq}}},\\quad \\omega_0 = \\frac{1}{\\sqrt{L_{\\text{eq}} C_{\\text{eq}}}}'
                }
                block
              />
            </div>

            <form onSubmit={handleVerifyDamping} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold mb-1">α (Np/s)</label>
                  <input type="number" step="any" disabled={Boolean(rlcFeedback)} value={rlcAlphaIn} onChange={(e) => setRlcAlphaIn(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
                <div>
                  <label className="block font-bold mb-1">ω₀ (rad/s)</label>
                  <input type="number" step="any" disabled={Boolean(rlcFeedback)} value={rlcOmega0In} onChange={(e) => setRlcOmega0In(e.target.value)} className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft font-mono-eng tabular-nums" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['overdamped', 'Overdamped'],
                    ['critically', 'Critical'],
                    ['underdamped', 'Underdamped'],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    disabled={Boolean(rlcFeedback)}
                    onClick={() => setRlcChoice(id)}
                    style={
                      rlcChoice === id
                        ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                        : undefined
                    }
                    className={`py-2 px-2 skewl-tactile-btn skewl-surface-soft text-[11px] font-bold ${
                      rlcChoice === id ? '' : 'opacity-80'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {!rlcFeedback ? (
                <button type="submit" className="w-full py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold">
                  Verify RLC Damping
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNextQuestion}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                >
                  <span>{rlcFeedback.correct ? `Next Challenge (Tier ${tier})` : `Try Next (Tier ${tier})`}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {rlcFeedback && (
              <div
                className="p-3 rounded-[10px] border-[1.5px] skewl-surface-soft text-xs space-y-2"
                style={{
                  borderColor: rlcFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)',
                }}
              >
                <div
                  className="font-bold font-mono-eng tabular-nums"
                  style={{ color: rlcFeedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
                >
                  {rlcFeedback.correct
                    ? `Correct! α=${rlcStats.alpha.toFixed(2)}, ω₀=${rlcStats.omega0.toFixed(2)} (${rlcStats.regime})`
                    : `Expected α=${rlcStats.alpha.toFixed(2)} Np/s, ω₀=${rlcStats.omega0.toFixed(2)} rad/s → ${rlcStats.regime}`}
                </div>
                {!rlcFeedback.correct && (
                  <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                    <div className="font-display-ghibli font-bold text-xs">Why &amp; Classification Derivation:</div>
                    {dampingProblem.derivationSteps.map((s, idx) => (
                      <p key={idx}>• {s}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
