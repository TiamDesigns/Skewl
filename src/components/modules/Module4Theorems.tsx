import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GripVertical,
  Lock,
  Power,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  generateMod4Problem,
  type Mod4Problem,
  type Mod4SandboxMode,
} from '../../engine/circuitGenerators';
import { formatCleanNumber, getDifficultyTier, isNumericClose, pickNaturalVariety } from '../../engine/curriculum';
import { solveCircuit } from '../../engine/solver';
import type { CircuitBranch, CircuitNetlist, DifficultyTier } from '../../engine/types';
import type { ModuleTrainerProps } from '../common/ModuleProps';
import { CircuitSchematicSVG } from '../schematic/CircuitSchematicSVG';
import { TellegenBalanceBar } from '../schematic/TellegenBalanceBar';
import { MathTex } from '../common/MathTex';

type Mod4Subject = 'superposition' | 'thevenin-indep' | 'thevenin-dep';

function pickModeForSubject(subj: Mod4Subject, t: DifficultyTier): Mod4SandboxMode {
  if (subj === 'superposition') return 'superposition';
  if (subj === 'thevenin-indep') {
    if (t >= 5) return 'assign4-bridge';
    if (t === 4) return 'midterm24-bridge';
    return 'thevenin-indep';
  }
  if (t >= 5) return 'assign5-neg-rth';
  if (t === 3) return 'midterm16-q2';
  if (t === 2) return 'midterm16-q3';
  return 'thevenin-dep';
}

export const Module4Theorems: React.FC<ModuleTrainerProps> = ({
  drillTrigger,
  tier,
  activeSubject,
  subStreaks,
  onSelectSubject,
  onRecordAttempt,
  onNextQuestion,
}) => {
  const subjectId: Mod4Subject =
    activeSubject === 'thevenin-indep' || activeSubject === 'thevenin-dep'
      ? activeSubject
      : 'superposition';

  const [modeOverride, setModeOverride] = useState<Mod4SandboxMode | null>(null);
  const [problem, setProblem] = useState<Mod4Problem>(() =>
    generateMod4Problem(pickModeForSubject(subjectId, tier), pickNaturalVariety(tier), tier),
  );

  const [sourceStates, setSourceStates] = useState<Record<string, 'active' | 'short' | 'open'>>({});
  const [promptBranch, setPromptBranch] = useState<CircuitBranch | null>(null);
  const [sourceAlert, setSourceAlert] = useState<{ kind: 'error' | 'info' | 'ok'; msg: string } | null>(null);

  const [attachedTestSource, setAttachedTestSource] = useState<'none' | 'TEST_V' | 'TEST_I'>('none');
  const [isDraggingTest, setIsDraggingTest] = useState(false);

  const [partialInputs, setPartialInputs] = useState<Record<string, string>>({});
  const [vocInput, setVocInput] = useState('');
  const [iscInput, setIscInput] = useState('');
  const [rthInput, setRthInput] = useState('');
  const [pmaxInput, setPmaxInput] = useState('');
  const [revInput, setRevInput] = useState('');
  const [feedback, setFeedback] = useState<{ checked: boolean; correct: boolean } | null>(null);

  const partialSources = useMemo(
    () =>
      problem.partialSourceOrder ?? [
        { id: 'vs1', label: 'Vs₁', type: 'V' as const },
        { id: 'is1', label: 'Is₁', type: 'I' as const },
      ],
    [problem.partialSourceOrder],
  );

  const loadNewProblem = (mode: Mod4SandboxMode, targetTier: DifficultyTier) => {
    const next = generateMod4Problem(mode, pickNaturalVariety(targetTier), targetTier);
    setProblem(next);
    setSourceStates({});
    setPromptBranch(null);
    setSourceAlert(null);
    setAttachedTestSource('none');
    setPartialInputs({});
    setVocInput('');
    setIscInput('');
    setRthInput('');
    setPmaxInput('');
    setRevInput('');
    setFeedback(null);
  };

  useEffect(() => {
    const subjTier = getDifficultyTier(subStreaks[subjectId] ?? 0);
    const chosen = modeOverride ?? pickModeForSubject(subjectId, subjTier);
    loadNewProblem(chosen, subjTier);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillTrigger, subjectId, modeOverride]);

  const activeNetlist: CircuitNetlist = useMemo(() => {
    const branches: CircuitBranch[] = problem.netlist.branches.map((b) => ({
      ...b,
      deactivatedState: sourceStates[b.id] ?? b.deactivatedState ?? 'active',
    }));

    if (attachedTestSource !== 'none' && problem.netlist.portNodes) {
      const [pa, pb] = problem.netlist.portNodes;
      const nodeA = problem.netlist.nodes.find((n) => n.id === pa);
      const nodeB = problem.netlist.nodes.find((n) => n.id === pb);
      const tx = (nodeA?.x ?? 480) + 55;
      branches.push({
        id: '__virtual_test',
        label: attachedTestSource === 'TEST_V' ? '1 V Test' : '1 A Test',
        type: attachedTestSource,
        fromNode: pa,
        toNode: pb,
        value: 1,
        currentArrowReversed: attachedTestSource === 'TEST_I',
        showCurrentArrow: true,
        currentLabel: 'i_test',
        showVoltageMarkers: true,
        voltageLabel: 'v_test',
        waypoints: [
          { x: tx, y: nodeA?.y ?? 80 },
          { x: tx, y: nodeB?.y ?? 275 },
        ],
      });
    }

    return { ...problem.netlist, branches };
  }, [problem, sourceStates, attachedTestSource]);

  const liveSolved = useMemo(() => solveCircuit(activeNetlist), [activeNetlist]);

  const allIndependentDeactivated = problem.independentSourceIds.every((id) => {
    const st = sourceStates[id] ?? 'active';
    return st === 'short' || st === 'open';
  });

  const handleSourceClick = (branch: CircuitBranch) => {
    if (
      branch.type === 'VCVS' ||
      branch.type === 'CCVS' ||
      branch.type === 'VCCS' ||
      branch.type === 'CCCS'
    ) {
      setPromptBranch(null);
      setSourceAlert({
        kind: 'error',
        msg: `Locked! Dependent source (${branch.label}) MUST remain ACTIVE during Superposition and Thévenin deactivation.`,
      });
      return;
    }
    setPromptBranch(branch);
    setSourceAlert(null);
  };

  const applyDeactivationChoice = (choice: 'active' | 'short' | 'open') => {
    if (!promptBranch) return;
    if (choice !== 'active') {
      const isV = promptBranch.type === 'V';
      if (isV && choice === 'open') {
        setSourceAlert({
          kind: 'error',
          msg: `Incorrect! Zeroing an independent Voltage Source sets v = 0 V, which is a SHORT CIRCUIT.`,
        });
        return;
      }
      if (!isV && choice === 'short') {
        setSourceAlert({
          kind: 'error',
          msg: `Incorrect! Zeroing an independent Current Source sets i = 0 A, which is an OPEN CIRCUIT.`,
        });
        return;
      }
    }

    setSourceStates((prev) => ({ ...prev, [promptBranch.id]: choice }));
    setSourceAlert({
      kind: 'ok',
      msg:
        choice === 'active'
          ? `${promptBranch.label} restored to ACTIVE.`
          : `${promptBranch.label} replaced by ${choice === 'short' ? 'Short Circuit (0 V)' : 'Open Circuit (0 A)'}.`,
    });
    setPromptBranch(null);
  };

  const handleVerifyAnswer = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedback) return;

    if (problem.reverseSolve && problem.reverseUnknown) {
      const val = Number(revInput);
      if (Number.isNaN(val) || revInput.trim() === '') return;
      const correct = isNumericClose(val, problem.reverseUnknown.expectedValue, 0.04, 0.1);
      setFeedback({ checked: true, correct });
      onRecordAttempt(subjectId, correct);
      return;
    }

    if (problem.sandboxMode === 'superposition') {
      const allEntered =
        partialSources.every((src) => {
          const valStr = partialInputs[src.id] ?? '';
          return valStr.trim() !== '' && !Number.isNaN(Number(valStr));
        }) &&
        vocInput.trim() !== '' &&
        !Number.isNaN(Number(vocInput));
      if (!allEntered) return;

      const partialsOk = partialSources.every((src) => {
        const expected = problem.partialResponses?.[src.id] ?? 0;
        return isNumericClose(Number(partialInputs[src.id]), expected, 0.04, 0.1);
      });
      const correct = partialsOk && isNumericClose(Number(vocInput), problem.totalResponse, 0.04, 0.1);
      setFeedback({ checked: true, correct });
      onRecordAttempt(subjectId, correct);
      return;
    }

    const v = Number(vocInput);
    const r = Number(rthInput);
    const isc = Number(iscInput);
    if (Number.isNaN(v) || Number.isNaN(r) || Number.isNaN(isc) || !vocInput || !rthInput || !iscInput) return;

    let pmaxOk = true;
    if (problem.pMax !== null) {
      const pm = Number(pmaxInput);
      if (Number.isNaN(pm) || !pmaxInput) return;
      pmaxOk = isNumericClose(pm, problem.pMax, 0.04, 0.12);
    }

    const correct =
      isNumericClose(v, problem.voc, 0.04, 0.1) &&
      isNumericClose(r, problem.rth, 0.04, 0.1) &&
      isNumericClose(isc, problem.isc, 0.04, 0.12) &&
      pmaxOk;
    setFeedback({ checked: true, correct });
    onRecordAttempt(subjectId, correct);
  };

  const maxPowerCurve = useMemo(() => {
    if (problem.pMax === null) return null;
    const rth = Math.max(0.5, Math.abs(problem.rth));
    const maxR = rth * 3;
    const pts: string[] = [];
    for (let i = 0; i <= 40; i++) {
      const rl = (i / 40) * maxR;
      const pl = (problem.voc * problem.voc * rl) / Math.pow(rth + rl, 2);
      const x = 30 + (rl / maxR) * 240;
      const y = 95 - (pl / Math.max(problem.pMax, 1e-6)) * 75;
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    return { pts: pts.join(' '), rthX: 30 + (rth / maxR) * 240, maxY: 20 };
  }, [problem.rth, problem.voc, problem.pMax]);

  const testBranchRes = liveSolved.branches['__virtual_test'];
  const livePortVoltage = useMemo(() => {
    const [pa, pb] = problem.netlist.portNodes ?? ['a', '0'];
    return (liveSolved.nodeVoltages[pa]?.re ?? 0) - (liveSolved.nodeVoltages[pb]?.re ?? 0);
  }, [liveSolved, problem.netlist.portNodes]);

  const measuredPortR = useMemo(() => {
    if (!testBranchRes || !allIndependentDeactivated) return null;
    const vTest = livePortVoltage;
    const iTest = attachedTestSource === 'TEST_V' ? -testBranchRes.current.re : 1;
    if (Math.abs(iTest) < 1e-9) return null;
    return { vTest, iTest, rEq: vTest / iTest };
  }, [testBranchRes, allIndependentDeactivated, livePortVoltage, attachedTestSource]);

  return (
    <div className="grid grid-cols-1 @[920px]:grid-cols-12 gap-5 items-start">
      <div className="@[920px]:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 skewl-card p-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['superposition', '1. Superposition Principle'],
                ['thevenin-indep', '2. Thévenin & Max Power'],
                ['thevenin-dep', '3. Dependent Test-Source R_Th'],
              ] as const
            ).map(([id, lbl]) => {
              const sStreak = subStreaks[id] ?? 0;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setModeOverride(null);
                    onSelectSubject(id);
                  }}
                  className={`px-2.5 py-1.5 skewl-tactile-btn text-[11px] font-bold flex items-center gap-1.5 ${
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

        {/* Benchmark Mode Quick Chips */}
        {subjectId !== 'superposition' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono-eng font-bold uppercase opacity-65 mr-1">
              Topology:
            </span>
            {(subjectId === 'thevenin-indep'
              ? ([
                  [null, `Auto Tier ${tier}`],
                  ['thevenin-indep', 'Standard Thévenin'],
                  ['midterm24-bridge', 'MT24 Bridge'],
                  ['assign4-bridge', 'Assign 4 Bridge'],
                ] as const)
              : ([
                  [null, `Auto Tier ${tier}`],
                  ['thevenin-dep', 'Dep. Test Source'],
                  ['midterm16-q3', 'MT16 Q3'],
                  ['midterm16-q2', 'MT16 Q2'],
                  ['assign5-neg-rth', 'Assign 5 Neg-RTh'],
                ] as const)
            ).map(([m, lbl]) => (
              <button
                key={String(m)}
                type="button"
                onClick={() => setModeOverride(m)}
                style={
                  modeOverride === m
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className="px-2.5 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 skewl-plaque px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Power className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
            <span>Click any source on the schematic to deactivate or restore it.</span>
          </div>
          {problem.netlist.portNodes && (
            <div className="flex items-center gap-2">
              <div
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', 'TEST_V');
                  setIsDraggingTest(true);
                }}
                onDragEnd={() => setIsDraggingTest(false)}
                onClick={() => setAttachedTestSource((s) => (s === 'TEST_V' ? 'none' : 'TEST_V'))}
                style={
                  attachedTestSource === 'TEST_V'
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold cursor-grab"
              >
                <GripVertical className="w-3 h-3" />
                <span>{attachedTestSource === 'TEST_V' ? 'Remove 1V Test' : 'Attach 1V Test'}</span>
              </div>
              <div
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', 'TEST_I');
                  setIsDraggingTest(true);
                }}
                onDragEnd={() => setIsDraggingTest(false)}
                onClick={() => setAttachedTestSource((s) => (s === 'TEST_I' ? 'none' : 'TEST_I'))}
                style={
                  attachedTestSource === 'TEST_I'
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold cursor-grab"
              >
                <GripVertical className="w-3 h-3" />
                <span>{attachedTestSource === 'TEST_I' ? 'Remove 1A Test' : 'Attach 1A Test'}</span>
              </div>
            </div>
          )}
        </div>

        <div
          onDragOver={(e) => {
            if (problem.netlist.portNodes) e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingTest(false);
            const kind = e.dataTransfer.getData('text/plain');
            if (kind === 'TEST_V' || kind === 'TEST_I') setAttachedTestSource(kind);
          }}
          className={`relative rounded-xl ${isDraggingTest ? 'outline-2 outline-dashed outline-[#D4A359]' : ''}`}
        >
          <CircuitSchematicSVG
            netlist={activeNetlist}
            solved={liveSolved}
            sandboxInteractive
            onSourceClick={handleSourceClick}
            showSolvedValues={Boolean(feedback?.correct)}
          />

          {promptBranch && (
            <div
              className="mt-2 p-3.5 rounded-[10px] border-[1.5px] skewl-surface-soft flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ borderColor: 'var(--accent-gold)' }}
            >
              <div className="font-bold" style={{ color: 'var(--accent-gold)' }}>
                Deactivate {promptBranch.label} ({promptBranch.type === 'V' ? 'Voltage' : 'Current'} Source):
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyDeactivationChoice('short')}
                  className="px-3 py-1.5 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                >
                  Short Circuit (v = 0)
                </button>
                <button
                  type="button"
                  onClick={() => applyDeactivationChoice('open')}
                  style={{ backgroundColor: 'var(--accent-gold)', color: '#1A1511' }}
                  className="px-3 py-1.5 skewl-tactile-btn font-bold"
                >
                  Open Circuit (i = 0)
                </button>
                <button
                  type="button"
                  onClick={() => applyDeactivationChoice('active')}
                  className="px-3 py-1.5 skewl-tactile-btn skewl-surface font-semibold"
                >
                  Keep Active
                </button>
              </div>
            </div>
          )}

          {sourceAlert && (
            <div
              className="mt-2 px-3.5 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-semibold flex items-center gap-2"
              style={{
                borderColor: sourceAlert.kind === 'error' ? 'var(--accent-terracotta)' : 'var(--accent)',
                color: sourceAlert.kind === 'error' ? 'var(--accent-terracotta)' : 'var(--accent)',
              }}
            >
              {sourceAlert.kind === 'error' ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{sourceAlert.msg}</span>
            </div>
          )}
        </div>

        {/* Analog Field Telemetry Plaques (numbers locked until answer checked) */}
        <div className="skewl-card p-3.5 text-xs space-y-2.5">
          <div className="flex items-center justify-between font-bold">
            <span className="font-mono-eng uppercase tracking-wider">
              {feedback?.checked ? 'Field Telemetry (Solved)' : 'Circuit Sandbox Status'}
            </span>
            {problem.dependentSourceIds.length > 0 && (
              <span className="inline-flex items-center gap-1 font-mono-eng" style={{ color: 'var(--accent-gold)' }}>
                <Lock className="w-3 h-3" /> Dependent Source Locked Active
              </span>
            )}
          </div>
          {problem.sandboxMode === 'superposition' ? (
            <div className="flex items-center justify-between skewl-plaque px-3 py-2 font-mono-eng tabular-nums">
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
                <span>Output across {problem.targetBranchId.toUpperCase()} ({problem.targetVarLabel}):</span>
              </span>
              <span className="font-bold skewl-accent-text">
                {feedback?.checked
                  ? allIndependentDeactivated
                    ? '0.00 V'
                    : `${(liveSolved.branches[problem.targetBranchId]?.voltage.re ?? 0).toFixed(2)} V`
                  : allIndependentDeactivated
                    ? 'All indep. zeroed (0 V)'
                    : 'Solve by hand'}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-eng tabular-nums">
              <div className="skewl-plaque px-3 py-2 flex justify-between items-center">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent)' }} />
                  <span>Port V_ab:</span>
                </span>
                <span className="font-bold skewl-accent-text">
                  {feedback?.checked ? `${livePortVoltage.toFixed(3)} V` : 'Solve on verify'}
                </span>
              </div>
              <div className="skewl-plaque px-3 py-2 flex justify-between items-center">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--accent-gold)' }} />
                  <span>Test Probe:</span>
                </span>
                <span className="font-bold" style={{ color: 'var(--accent-gold)' }}>
                  {attachedTestSource === 'none'
                    ? 'Detached'
                    : !allIndependentDeactivated
                      ? 'Disable indep. sources!'
                      : feedback?.checked && measuredPortR
                        ? attachedTestSource === 'TEST_V'
                          ? `i_test = ${measuredPortR.iTest.toFixed(3)} A`
                          : `v_test = ${measuredPortR.vTest.toFixed(3)} V`
                        : attachedTestSource === 'TEST_V'
                          ? '1V Attached (solve i_test)'
                          : '1A Attached (solve v_test)'}
                </span>
              </div>
            </div>
          )}
        </div>

        <TellegenBalanceBar
          solved={liveSolved}
          lockedMessage={
            feedback?.checked
              ? undefined
              : 'Submit your theorem calculations to unlock the full Tellegen power balance.'
          }
        />
      </div>

      {/* Right Pane */}
      <div className="@[920px]:col-span-5 space-y-4">
        <div className="skewl-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-lg font-display-ghibli font-bold">{problem.netlist.title}</h3>
          </div>

          {problem.reverseSolve && problem.reverseUnknown ? (
            <div
              className="p-3 skewl-plaque text-xs"
              style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
            >
              {problem.reverseUnknown.givenText}. Solve backward for{' '}
              <strong className="font-mono-eng">{problem.reverseUnknown.symbol}</strong>.
            </div>
          ) : problem.sandboxMode === 'superposition' ? (
            <p className="text-xs opacity-80">
              Deactivate independent sources so only one is active per partial response (keep any dependent sources LOCKED ACTIVE!), then sum for <MathTex tex="v_o" />.
            </p>
          ) : (
            <p className="text-xs opacity-80">
              Compute <MathTex tex="V_{\text{oc}}" />, <MathTex tex="R_{\text{Th}}" /> (dependent circuits can yield negative <MathTex tex="R_{\text{Th}}" />), and{' '}
              {problem.pMax !== null ? <MathTex tex="P_{\max} = V_{\text{oc}}^2 / (4R_{\text{Th}})" /> : <MathTex tex="I_{\text{sc}} = V_{\text{oc}} / R_{\text{Th}}" />}.
            </p>
          )}

          <form onSubmit={handleVerifyAnswer} className="space-y-3">
            {problem.reverseSolve && problem.reverseUnknown ? (
              <div>
                <label className="block text-xs font-bold mb-1">
                  Enter{' '}
                  <span className="font-mono-eng" style={{ color: 'var(--accent-terracotta)' }}>
                    {problem.reverseUnknown.symbol}
                  </span>{' '}
                  ({problem.reverseUnknown.unit}):
                </label>
                <input
                  type="number"
                  step="any"
                  disabled={Boolean(feedback)}
                  value={revInput}
                  onChange={(e) => setRevInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border-[1.5px] skewl-surface-soft text-sm font-mono-eng tabular-nums"
                />
              </div>
            ) : problem.sandboxMode === 'superposition' ? (
              <div className="space-y-2.5">
                {partialSources.map((src, idx) => (
                  <div key={src.id}>
                    <label className="block text-xs font-bold mb-1">
                      {idx + 1}. Partial v_o⁽{idx + 1}⁾ ({src.label} only active) [V]:
                    </label>
                    <input
                      type="number"
                      step="any"
                      disabled={Boolean(feedback)}
                      value={partialInputs[src.id] ?? ''}
                      onChange={(e) =>
                        setPartialInputs((prev) => ({ ...prev, [src.id]: e.target.value }))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
                    />
                  </div>
                ))}
                <div>
                  <label className="block text-xs font-bold mb-1">
                    {partialSources.length + 1}. Total {problem.targetVarLabel} [V]:
                  </label>
                  <input
                    type="number"
                    step="any"
                    disabled={Boolean(feedback)}
                    value={vocInput}
                    onChange={(e) => setVocInput(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold mb-1">V_oc (V)</label>
                  <input
                    type="number"
                    step="any"
                    disabled={Boolean(feedback)}
                    value={vocInput}
                    onChange={(e) => setVocInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">I_sc (A)</label>
                  <input
                    type="number"
                    step="any"
                    disabled={Boolean(feedback)}
                    value={iscInput}
                    onChange={(e) => setIscInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">R_Th (Ω)</label>
                  <input
                    type="number"
                    step="any"
                    disabled={Boolean(feedback)}
                    value={rthInput}
                    onChange={(e) => setRthInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
                  />
                </div>
                {problem.pMax !== null && (
                  <div>
                    <label className="block text-[11px] font-bold mb-1">P_max (W)</label>
                    <input
                      type="number"
                      step="any"
                      disabled={Boolean(feedback)}
                      value={pmaxInput}
                      onChange={(e) => setPmaxInput(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border-[1.5px] skewl-surface-soft text-xs font-mono-eng tabular-nums"
                    />
                  </div>
                )}
              </div>
            )}

            {!feedback ? (
              <button type="submit" className="w-full py-2.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold">
                Verify Solution
              </button>
            ) : (
              <button
                type="button"
                onClick={onNextQuestion}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 skewl-tactile-btn skewl-accent-bg text-white text-xs font-bold"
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
                className="flex items-center gap-2 font-bold font-mono-eng tabular-nums"
                style={{ color: feedback.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
              >
                {feedback.correct ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
                <span>
                  {problem.reverseSolve && problem.reverseUnknown
                    ? `Expected ${problem.reverseUnknown.symbol} = ${problem.reverseUnknown.expectedValue}`
                    : problem.sandboxMode === 'superposition'
                      ? `${partialSources
                          .map(
                            (s, idx) =>
                              `v_o(${idx + 1})=${formatCleanNumber(problem.partialResponses?.[s.id] ?? 0, 2)}V`,
                          )
                          .join(', ')}, total=${formatCleanNumber(problem.totalResponse, 2)}V`
                      : `V_oc=${formatCleanNumber(problem.voc, 2)}V, R_Th=${formatCleanNumber(problem.rth, 2)}Ω, I_sc=${formatCleanNumber(problem.isc, 2)}A${problem.pMax !== null ? `, P_max=${formatCleanNumber(problem.pMax, 2)}W` : ' (Active negative R_Th!)'}`}
                </span>
              </div>

              {!feedback.correct && (
                <div className="skewl-parchment p-3 space-y-1 text-[11px]">
                  <div className="font-display-ghibli font-bold text-xs">Why &amp; Worked Breakdown:</div>
                  {problem.reverseSolve && problem.reverseUnknown ? (
                    <p>
                      • Substitute the given measurement ({problem.reverseUnknown.givenText}) into the equivalent network equation to isolate{' '}
                      <strong className="font-mono-eng">{problem.reverseUnknown.symbol} = {problem.reverseUnknown.expectedValue} {problem.reverseUnknown.unit}</strong>.
                    </p>
                  ) : problem.sandboxMode === 'superposition' ? (
                    <>
                      {partialSources.map((src, idx) => {
                        const zeros = partialSources
                          .filter((o) => o.id !== src.id)
                          .map((o) => `${o.label} → ${o.type === 'V' ? 'SHORT' : 'OPEN'}`)
                          .join(', ');
                        return (
                          <p key={src.id}>
                            • <strong>Step {idx + 1}:</strong> Keep {src.label} active ({zeros}) → v_o⁽{idx + 1}⁾ ={' '}
                            <strong>{(problem.partialResponses?.[src.id] ?? 0).toFixed(3)} V</strong>.
                          </p>
                        );
                      })}
                      <p>
                        • <strong>Final Sum:</strong> Total v_o ={' '}
                        <strong>{problem.totalResponse.toFixed(3)} V</strong>.
                      </p>
                    </>
                  ) : (
                    <>
                      <p>• <strong>Step 1 (Open-circuit V_oc):</strong> With port a–b open, solve V_a − V_b = <strong>{problem.voc.toFixed(3)} V</strong>.</p>
                      <p>• <strong>Step 2 (Thévenin R_Th):</strong> Zero independent sources (V → Short, I → Open) while keeping any dependent sources ACTIVE, then apply a 1V/1A test source at port a–b (or compute V_oc / I_sc): R_Th = <strong>{problem.rth.toFixed(3)} Ω</strong>.</p>
                      <p>• <strong>Step 3 ({problem.pMax !== null ? 'Max Power' : 'Short-Circuit I_sc'}):</strong>{' '}
                        {problem.pMax !== null
                          ? `P_max = V_oc² / (4 · R_Th) = (${problem.voc.toFixed(2)})² / (4 · ${problem.rth.toFixed(2)}) = ${problem.pMax.toFixed(3)} W.`
                          : `I_sc = V_oc / R_Th = ${problem.voc.toFixed(2)} / ${problem.rth.toFixed(2)} = ${problem.isc.toFixed(3)} A (negative R_Th supplies extra power).`}
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {problem.sandboxMode !== 'superposition' && maxPowerCurve && (
            <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="font-display-ghibli">Maximum Power Transfer Curve (P_L vs. R_L)</span>
                <MathTex tex="R_L = R_{\text{Th}}" />
              </div>
              <svg viewBox="0 0 300 112" className="w-full h-28 rounded-lg skewl-plaque">
                <line x1={30} y1={95} x2={280} y2={95} className="stroke-slate-400" strokeWidth={1.2} />
                <line x1={30} y1={12} x2={30} y2={95} className="stroke-slate-400" strokeWidth={1.2} />
                <polyline points={maxPowerCurve.pts} fill="none" stroke="#D4A359" strokeWidth={2.5} />
                <line x1={maxPowerCurve.rthX} y1={maxPowerCurve.maxY} x2={maxPowerCurve.rthX} y2={95} stroke="#5C8D62" strokeWidth={1.5} strokeDasharray="3 3" />
                <circle cx={maxPowerCurve.rthX} cy={maxPowerCurve.maxY} r={4} fill="#5C8D62" />
                <text x={maxPowerCurve.rthX + 6} y={maxPowerCurve.maxY + 4} fill="#5C8D62" className="text-[9px] font-bold">
                  P_max at R_L = R_Th
                </text>
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
