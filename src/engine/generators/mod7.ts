import type { CircuitBranch, CircuitNetlist, CircuitNode, DifficultyTier } from '../types';
import { solveCircuit } from '../solver';
import { randChoice, roundClean, uid } from './helpers';

// ============================================================================
// MODULE 7: Sinusoidal RLC Steady-State & Second-Order Damping (Tiers 1–6)
// ============================================================================

export interface Mod7RLCSinusoidProblem {
  tier: DifficultyTier;
  netlist: CircuitNetlist;
  omega: number;
  sourceFunc: 'cos' | 'sin';
  sourceMag: number;
  sourceTimeAngleDeg: number;
  sourcePhasorAngleDeg: number;
  R1: number;
  R2: number;
  L: number;
  C: number;
  zL: number;
  zC: number;
  hasDependent: boolean;
  hasInd?: boolean;
  hasCap?: boolean;
  targetVoMag: number;
  targetVoDeg: number;
  targetIoMag: number;
  targetIoDeg: number;
  reverseSolve: boolean;
  topologySummary?: string;
}

export function generateMod7RLCSinusoidProblem(
  reverseSolve = false,
  tier: DifficultyTier = 2,
): Mod7RLCSinusoidProblem {
  const omega = randChoice([100, 200, 500, 1000]);
  const sourceFunc: 'cos' | 'sin' = tier === 1 ? 'cos' : randChoice(['cos', 'sin']);
  const sourceMag = randChoice([10, 12, 20, 24]);
  const sourceTimeAngleDeg = tier === 1 ? 0 : randChoice([-30, 0, 30, 45, 60]);
  const sourcePhasorAngleDeg = sourceFunc === 'sin' ? sourceTimeAngleDeg - 90 : sourceTimeAngleDeg;

  const R1 = randChoice([4, 6, 8, 10]);
  const R2 = randChoice([4, 6, 8, 12]);
  const XL = randChoice([4, 6, 8, 12]);
  const XC = randChoice([4, 6, 8, 12]);
  const L = XL / omega;
  const C = 1 / (omega * XC);

  let nodes: CircuitNode[];
  let branches: CircuitBranch[];
  let targetNodeId = '3';
  let loadBranchId = 'r2';
  let viewBox = { width: 560, height: 350 };
  let title = `Sinusoidal RLC Steady-State Network (Tier ${tier})`;
  let topologySummary = '';
  let hasDependent = false;
  let hasCap = true;

  if (tier === 1) {
    // Tier 1: Minimal 3-element RL AC divider (Vs -> L -> R2)
    targetNodeId = '2';
    loadBranchId = 'r2';
    hasCap = false;
    title = 'Tier 1 — Minimal Series RL Phasor Divider';
    topologySummary = 'Simple 2-impedance AC divider: Vs = Vm cos(ωt) → L → R_L.';
    nodes = [
      { id: '1', label: 'V₁', varName: 'v1', x: 100, y: 80, showBadge: true },
      { id: '2', label: 'V_o', varName: 'v2', x: 350, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 350, y: 275, isGround: true },
    ];
    branches = [
      {
        id: 'vs',
        label: 'vs(t)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: sourceMag,
        phasorAngleDeg: sourcePhasorAngleDeg,
        timeDomainFunc: sourceFunc,
        omega,
        customValueText: `${sourceMag}${sourceFunc}(${omega}t)`,
        waypoints: [
          { x: 100, y: 80 },
          { x: 100, y: 275 },
        ],
      },
      {
        id: 'l1',
        label: reverseSolve ? 'L_x' : 'L',
        type: 'L',
        fromNode: '1',
        toNode: '2',
        value: L,
        isUnknown: reverseSolve,
        unknownSymbol: 'L_x',
        customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
      },
      {
        id: 'r2',
        label: 'R_L',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        showVoltageMarkers: true,
        voltageLabel: 'V_o',
        showCurrentArrow: true,
        currentLabel: 'I_o',
      },
    ];
    viewBox = { width: 470, height: 345 };
  } else if (tier === 2) {
    // Tier 2: Series-Parallel L-Section (R1 + L top -> C || R2 shunt)
    targetNodeId = '3';
    loadBranchId = 'r2';
    title = 'Tier 2 — Series-Parallel RLC L-Section';
    topologySummary = 'R₁ + jωL in series feeding parallel C || R₂ load.';
    nodes = [
      { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
      { id: '2', label: 'V₂', x: 245, y: 80 },
      { id: '3', label: 'V_o', varName: 'v3', x: 405, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 405, y: 275, isGround: true },
    ];
    branches = [
      {
        id: 'vs',
        label: 'vs(t)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: sourceMag,
        phasorAngleDeg: sourcePhasorAngleDeg,
        timeDomainFunc: sourceFunc,
        omega,
        customValueText: `${sourceMag}${sourceFunc}(${omega}t${sourceTimeAngleDeg >= 0 ? `+${sourceTimeAngleDeg}` : sourceTimeAngleDeg}°)`,
        waypoints: [
          { x: 90, y: 80 },
          { x: 90, y: 275 },
        ],
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
      {
        id: 'l1',
        label: reverseSolve ? 'L_x' : 'L',
        type: 'L',
        fromNode: '2',
        toNode: '3',
        value: L,
        isUnknown: reverseSolve,
        unknownSymbol: 'L_x',
        customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
      },
      {
        id: 'c1',
        label: 'C',
        type: 'C',
        fromNode: '3',
        toNode: '0',
        value: C,
        customValueText: `${(C * 1e6).toFixed(1)} µF`,
      },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '3',
        toNode: '0',
        value: R2,
        showVoltageMarkers: true,
        voltageLabel: 'V_o',
        showCurrentArrow: true,
        currentLabel: 'I_o',
        waypoints: [
          { x: 550, y: 80 },
          { x: 550, y: 275 },
        ],
      },
    ];
    viewBox = { width: 645, height: 345 };
  } else if (tier === 3) {
    // Tier 3: Swapped T-Network (L1 + R1 top -> C shunt middle -> R2 right)
    targetNodeId = '3';
    loadBranchId = 'r2';
    title = 'Tier 3 — Swapped-Reactive T-Network RLC';
    topologySummary = 'L on top-left, shunt C in middle, R₁ + R₂ to load.';
    nodes = [
      { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
      { id: '2', label: 'V₂', varName: 'v2', x: 260, y: 80, showBadge: true },
      { id: '3', label: 'V_o', varName: 'v3', x: 440, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 260, y: 275, isGround: true },
    ];
    branches = [
      {
        id: 'vs',
        label: 'vs(t)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: sourceMag,
        phasorAngleDeg: sourcePhasorAngleDeg,
        timeDomainFunc: sourceFunc,
        omega,
        customValueText: `${sourceMag}${sourceFunc}(${omega}t${sourceTimeAngleDeg >= 0 ? `+${sourceTimeAngleDeg}` : sourceTimeAngleDeg}°)`,
        waypoints: [
          { x: 90, y: 80 },
          { x: 90, y: 275 },
        ],
      },
      {
        id: 'l1',
        label: reverseSolve ? 'L_x' : 'L',
        type: 'L',
        fromNode: '1',
        toNode: '2',
        value: L,
        isUnknown: reverseSolve,
        unknownSymbol: 'L_x',
        customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
      },
      { id: 'c1', label: 'C', type: 'C', fromNode: '2', toNode: '0', value: C, customValueText: `${(C * 1e6).toFixed(1)} µF` },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '3', value: R1 },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '3',
        toNode: '0',
        value: R2,
        showVoltageMarkers: true,
        voltageLabel: 'V_o',
        showCurrentArrow: true,
        currentLabel: 'I_o',
        waypoints: [
          { x: 440, y: 80 },
          { x: 440, y: 275 },
        ],
      },
    ];
    viewBox = { width: 550, height: 345 };
  } else if (tier === 4) {
    // Tier 4: AC Current-Source Bridged RLC Network (arching C across V1 - Vo!)
    targetNodeId = '2';
    loadBranchId = 'r2';
    title = 'Tier 4 — AC Current-Source Bridged RLC Network';
    topologySummary = 'Sinusoidal current source is(t) driving R₁ || bridged (L + R₂ || C).';
    const imag = Math.max(2, Math.round(sourceMag / 5));
    nodes = [
      { id: '1', label: 'V₁', varName: 'v1', x: 225, y: 120, showBadge: true },
      { id: '2', label: 'V_o', varName: 'v2', x: 430, y: 120, showBadge: true },
      { id: '0', label: 'GND', x: 325, y: 310, isGround: true },
    ];
    branches = [
      {
        id: 'is',
        label: 'is(t)',
        type: 'I',
        fromNode: '0',
        toNode: '1',
        value: imag,
        phasorAngleDeg: sourcePhasorAngleDeg,
        timeDomainFunc: sourceFunc,
        omega,
        customValueText: `${imag}${sourceFunc}(${omega}t${sourceTimeAngleDeg >= 0 ? `+${sourceTimeAngleDeg}` : sourceTimeAngleDeg}°)`,
        waypoints: [
          { x: 90, y: 310 },
          { x: 90, y: 120 },
        ],
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
      {
        id: 'l1',
        label: reverseSolve ? 'L_x' : 'L',
        type: 'L',
        fromNode: '1',
        toNode: '2',
        value: L,
        isUnknown: reverseSolve,
        unknownSymbol: 'L_x',
        customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
      },
      {
        id: 'c1',
        label: 'C',
        type: 'C',
        fromNode: '1',
        toNode: '2',
        value: C,
        customValueText: `${(C * 1e6).toFixed(1)} µF`,
        waypoints: [
          { x: 225, y: 35 },
          { x: 430, y: 35 },
        ],
        symbolSegmentIndex: 1,
      },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        showVoltageMarkers: true,
        voltageLabel: 'V_o',
        showCurrentArrow: true,
        currentLabel: 'I_o',
        waypoints: [
          { x: 430, y: 120 },
          { x: 430, y: 310 },
        ],
      },
    ];
    viewBox = { width: 540, height: 375 };
  } else {
    // Tier 5 (Final Exam 2024 Q4 2-Stage Cascaded RLC Ladder) & Tier 6 (+ Dependent AC VCCS!)
    hasDependent = tier >= 6;
    targetNodeId = '3';
    loadBranchId = 'r4';
    title = hasDependent
      ? 'Tier 6 — Honours 2-Stage RLC Ladder + Dependent AC VCCS'
      : 'Tier 5 — Final Exam 2024 Q4 · 2-Stage Cascaded RLC Ladder';
    topologySummary = hasDependent
      ? 'Two cascaded (R + jωL) / (R − j/ωC) stages plus active g V₁ injection.'
      : 'Exact Final Exam 2024 Q4: two cascaded series-(R+L), shunt-(R+C) sections.';

    const R3v = randChoice([4, 6, 8]);
    const R4v = R2;
    const g = 0.15;

    nodes = [
      { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 75, showBadge: true },
      { id: '1b', label: '', x: 205, y: 75 },
      { id: '2', label: 'V₂', varName: 'v2', x: 335, y: 75, showBadge: true },
      { id: '2m', label: '', x: 335, y: 190 },
      { id: '2b', label: '', x: 455, y: 75 },
      { id: '3', label: 'V_o', varName: 'v3', x: 585, y: 75, showBadge: true },
      { id: '3m', label: '', x: 585, y: 190 },
      { id: '0', label: 'GND', x: 335, y: 305, isGround: true },
    ];
    branches = [
      {
        id: 'vs',
        label: 'vs(t)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: sourceMag,
        phasorAngleDeg: sourcePhasorAngleDeg,
        timeDomainFunc: sourceFunc,
        omega,
        customValueText: `${sourceMag}${sourceFunc}(${omega}t${sourceTimeAngleDeg >= 0 ? `+${sourceTimeAngleDeg}` : sourceTimeAngleDeg}°)`,
        waypoints: [
          { x: 90, y: 75 },
          { x: 90, y: 305 },
        ],
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '1b', value: R1 },
      {
        id: 'l1',
        label: reverseSolve ? 'L_x' : 'L₁',
        type: 'L',
        fromNode: '1b',
        toNode: '2',
        value: L,
        isUnknown: reverseSolve,
        unknownSymbol: 'L_x',
        customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
      },
      { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '2m', value: R2 },
      { id: 'c1', label: 'C₁', type: 'C', fromNode: '2m', toNode: '0', value: C, customValueText: `${(C * 1e6).toFixed(1)} µF` },
      { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '2b', value: R3v },
      { id: 'l2', label: 'L₂', type: 'L', fromNode: '2b', toNode: '3', value: L, customValueText: `${(L * 1000).toFixed(1)} mH` },
      {
        id: 'r4',
        label: 'R₄',
        type: 'R',
        fromNode: '3',
        toNode: '3m',
        value: R4v,
        showCurrentArrow: true,
        currentLabel: 'I_o',
      },
      {
        id: 'c2',
        label: 'C₂',
        type: 'C',
        fromNode: '3m',
        toNode: '0',
        value: C,
        customValueText: `${(C * 1e6).toFixed(1)} µF`,
        showVoltageMarkers: false,
      },
    ];
    if (hasDependent) {
      branches.push({
        id: 'vccs',
        label: `${g} V₂`,
        type: 'VCCS',
        fromNode: '0',
        toNode: '3',
        value: g,
        controlNodes: ['2', '0'],
        waypoints: [
          { x: 715, y: 305 },
          { x: 715, y: 75 },
        ],
      });
    }
    viewBox = { width: hasDependent ? 810 : 685, height: 375 };
  }

  const netlist: CircuitNetlist = {
    id: uid('mod7-rlc'),
    title,
    mode: 'ac',
    omega,
    nodes,
    branches,
    viewBox,
  };

  const solved = solveCircuit(netlist);
  const vo = solved.nodeVoltages[targetNodeId];
  const io = solved.branches[loadBranchId].current;

  return {
    tier,
    netlist,
    omega,
    sourceFunc,
    sourceMag,
    sourceTimeAngleDeg,
    sourcePhasorAngleDeg,
    R1,
    R2,
    L,
    C,
    zL: XL,
    zC: -XC,
    hasDependent,
    hasInd: true,
    hasCap,
    targetVoMag: Math.hypot(vo.re, vo.im),
    targetVoDeg: (Math.atan2(vo.im, vo.re) * 180) / Math.PI,
    targetIoMag: Math.hypot(io.re, io.im),
    targetIoDeg: (Math.atan2(io.im, io.re) * 180) / Math.PI,
    reverseSolve,
    topologySummary,
  };
}

// ============================================================================
// Subject 2: Second-Order RLC Damping (Real Schematics Tiers 1–6)
// ============================================================================

export interface Mod7DampingProblem {
  tier: DifficultyTier;
  netlist: CircuitNetlist;
  topology: 'series' | 'parallel';
  rEq: number;
  lEq: number;
  cEq: number;
  alpha: number;
  omega0: number;
  regime: 'overdamped' | 'critically' | 'underdamped';
  promptNote: string;
  derivationSteps: string[];
}

export function generateMod7DampingProblem(tier: DifficultyTier = 1): Mod7DampingProblem {
  if (tier === 1) {
    // Tier 1: Source-free Single-Loop Series RLC
    const preset = randChoice([
      { R: 4, L: 1, C: 0.25 }, // critical: alpha=2, w0=2
      { R: 10, L: 1, C: 0.25 }, // overdamped: alpha=5, w0=2
      { R: 2, L: 1, C: 0.25 }, // underdamped: alpha=1, w0=2
      { R: 8, L: 2, C: 0.125 }, // critical: alpha=2, w0=2
    ]);
    const alpha = preset.R / (2 * preset.L);
    const omega0 = 1 / Math.sqrt(preset.L * preset.C);
    const diff = alpha * alpha - omega0 * omega0;
    const regime: Mod7DampingProblem['regime'] =
      Math.abs(diff) < 1e-3 ? 'critically' : diff > 0 ? 'overdamped' : 'underdamped';

    const netlist: CircuitNetlist = {
      id: uid('mod7-dmp-t1'),
      title: 'Tier 1 — Source-Free Series RLC',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 120, y: 80 },
        { id: '2', label: 'b', x: 350, y: 80 },
        { id: '0', label: 'GND', x: 350, y: 275, isGround: true },
      ],
      branches: [
        { id: 'r1', label: 'R', type: 'R', fromNode: '1', toNode: '2', value: preset.R },
        { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '0', value: preset.L, customValueText: `${preset.L} H` },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '1',
          toNode: '0',
          value: preset.C,
          customValueText: `${preset.C} F`,
          waypoints: [
            { x: 120, y: 80 },
            { x: 120, y: 275 },
          ],
        },
      ],
      viewBox: { width: 470, height: 345 },
    };

    return {
      tier,
      netlist,
      topology: 'series',
      rEq: preset.R,
      lEq: preset.L,
      cEq: preset.C,
      alpha,
      omega0,
      regime,
      promptNote: 'Single-loop series RLC: compute α = R / (2L) and ω₀ = 1 / √(LC).',
      derivationSteps: [
        `1. Series RLC Neper frequency: α = R / (2L) = ${preset.R} / (2·${preset.L}) = ${alpha.toFixed(3)} Np/s.`,
        `2. Resonant frequency: ω₀ = 1 / √(${preset.L}·${preset.C}) = ${omega0.toFixed(3)} rad/s.`,
        `3. Since α ${regime === 'critically' ? '= ω₀' : regime === 'overdamped' ? '> ω₀' : '< ω₀'}, the circuit is ${regime}.`,
      ],
    };
  }

  if (tier === 2) {
    // Tier 2: Source-free Parallel RLC
    const preset = randChoice([
      { R: 1, L: 1, C: 0.25 }, // critical: alpha=2, w0=2
      { R: 0.5, L: 1, C: 0.25 }, // overdamped: alpha=4, w0=2
      { R: 4, L: 1, C: 0.25 }, // underdamped: alpha=0.5, w0=2
      { R: 2, L: 2, C: 0.125 }, // critical: alpha=2, w0=2? 1/(2*2*0.125)=2, w0=1/sqrt(0.25)=2 -> critical!
    ]);
    const alpha = 1 / (2 * preset.R * preset.C);
    const omega0 = 1 / Math.sqrt(preset.L * preset.C);
    const diff = alpha * alpha - omega0 * omega0;
    const regime: Mod7DampingProblem['regime'] =
      Math.abs(diff) < 1e-3 ? 'critically' : diff > 0 ? 'overdamped' : 'underdamped';

    const netlist: CircuitNetlist = {
      id: uid('mod7-dmp-t2'),
      title: 'Tier 2 — Source-Free Parallel RLC',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v', x: 260, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 260, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'r1',
          label: 'R',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: preset.R,
          waypoints: [
            { x: 105, y: 80 },
            { x: 105, y: 275 },
          ],
        },
        { id: 'l1', label: 'L', type: 'L', fromNode: '1', toNode: '0', value: preset.L, customValueText: `${preset.L} H` },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '1',
          toNode: '0',
          value: preset.C,
          customValueText: `${preset.C} F`,
          waypoints: [
            { x: 415, y: 80 },
            { x: 415, y: 275 },
          ],
        },
      ],
      viewBox: { width: 520, height: 345 },
    };

    return {
      tier,
      netlist,
      topology: 'parallel',
      rEq: preset.R,
      lEq: preset.L,
      cEq: preset.C,
      alpha,
      omega0,
      regime,
      promptNote: 'Parallel RLC tank: compute α = 1 / (2RC) and ω₀ = 1 / √(LC).',
      derivationSteps: [
        `1. Parallel RLC Neper frequency: α = 1 / (2RC) = 1 / (2·${preset.R}·${preset.C}) = ${alpha.toFixed(3)} Np/s.`,
        `2. Resonant frequency: ω₀ = 1 / √(${preset.L}·${preset.C}) = ${omega0.toFixed(3)} rad/s.`,
        `3. Since α ${regime === 'critically' ? '= ω₀' : regime === 'overdamped' ? '> ω₀' : '< ω₀'}, the circuit is ${regime}.`,
      ],
    };
  }

  if (tier === 3) {
    // Tier 3: Switched Series RLC with 2 Resistors (Vs + opens sw disconnects left side -> R_eq = R1 + R2)
    const preset = randChoice([
      { R1: 2, R2: 2, L: 1, C: 0.25 },
      { R1: 4, R2: 6, L: 1, C: 0.25 },
      { R1: 1, R2: 1, L: 1, C: 0.25 },
      { R1: 3, R2: 5, L: 2, C: 0.125 },
    ]);
    const rEq = preset.R1 + preset.R2;
    const alpha = rEq / (2 * preset.L);
    const omega0 = 1 / Math.sqrt(preset.L * preset.C);
    const diff = alpha * alpha - omega0 * omega0;
    const regime: Mod7DampingProblem['regime'] =
      Math.abs(diff) < 1e-3 ? 'critically' : diff > 0 ? 'overdamped' : 'underdamped';

    const netlist: CircuitNetlist = {
      id: uid('mod7-dmp-t3'),
      title: 'Tier 3 — Switched Series RLC (Combine R₁ + R₂ for t > 0)',
      mode: 'dc',
      nodes: [
        { id: 'vs_n', label: '', x: 95, y: 80 },
        { id: '1', label: 'a', x: 225, y: 80 },
        { id: '2', label: 'b', x: 365, y: 80 },
        { id: '3', label: 'c', x: 515, y: 80 },
        { id: '0', label: 'GND', x: 365, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: 'vs_n',
          toNode: '0',
          value: 12,
          waypoints: [
            { x: 95, y: 80 },
            { x: 95, y: 275 },
          ],
        },
        { id: 'sw', label: 't=0 (opens)', type: 'SWITCH', fromNode: 'vs_n', toNode: '1', value: 0, switchState: 'open' },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: preset.R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: preset.R2 },
        { id: 'l1', label: 'L', type: 'L', fromNode: '3', toNode: '0', value: preset.L, customValueText: `${preset.L} H` },
        { id: 'c1', label: 'C', type: 'C', fromNode: '1', toNode: '0', value: preset.C, customValueText: `${preset.C} F` },
      ],
      viewBox: { width: 615, height: 345 },
    };

    return {
      tier,
      netlist,
      topology: 'series',
      rEq,
      lEq: preset.L,
      cEq: preset.C,
      alpha,
      omega0,
      regime,
      promptNote: 'For t > 0 the left source is disconnected; combine series R₁ + R₂ before computing α.',
      derivationSteps: [
        `1. With switch open at t > 0, series resistance R_eq = R₁ + R₂ = ${preset.R1} + ${preset.R2} = ${rEq} Ω.`,
        `2. α = R_eq / (2L) = ${rEq} / (2·${preset.L}) = ${alpha.toFixed(3)} Np/s; ω₀ = 1 / √(LC) = ${omega0.toFixed(3)} rad/s.`,
        `3. Comparison yields ${regime}.`,
      ],
    };
  }

  if (tier === 4) {
    // Tier 4: Switched Parallel RLC with 2 Parallel Resistors + 2 Parallel Capacitors (R1||R2, C1||C2)
    const preset = randChoice([
      { R1: 2, R2: 2, L: 1, C1: 0.15, C2: 0.1 }, // Req=1, Ceq=0.25 -> critical alpha=2, w0=2
      { R1: 1, R2: 1, L: 1, C1: 0.15, C2: 0.1 }, // Req=0.5 -> overdamped alpha=4, w0=2
      { R1: 6, R2: 12, L: 1, C1: 0.1, C2: 0.15 }, // Req=4 -> underdamped alpha=0.5, w0=2
    ]);
    const rEq = (preset.R1 * preset.R2) / (preset.R1 + preset.R2);
    const cEq = preset.C1 + preset.C2;
    const alpha = 1 / (2 * rEq * cEq);
    const omega0 = 1 / Math.sqrt(preset.L * cEq);
    const diff = alpha * alpha - omega0 * omega0;
    const regime: Mod7DampingProblem['regime'] =
      Math.abs(diff) < 1e-3 ? 'critically' : diff > 0 ? 'overdamped' : 'underdamped';

    const netlist: CircuitNetlist = {
      id: uid('mod7-dmp-t4'),
      title: 'Tier 4 — Multi-Branch Parallel RLC (R₁||R₂ & C₁||C₂)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v', x: 310, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 310, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'r1',
          label: 'R₁',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: preset.R1,
          waypoints: [
            { x: 95, y: 80 },
            { x: 95, y: 275 },
          ],
        },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: preset.R2,
          waypoints: [
            { x: 205, y: 80 },
            { x: 205, y: 275 },
          ],
        },
        { id: 'l1', label: 'L', type: 'L', fromNode: '1', toNode: '0', value: preset.L, customValueText: `${preset.L} H` },
        {
          id: 'c1',
          label: 'C₁',
          type: 'C',
          fromNode: '1',
          toNode: '0',
          value: preset.C1,
          customValueText: `${preset.C1} F`,
          waypoints: [
            { x: 425, y: 80 },
            { x: 425, y: 275 },
          ],
        },
        {
          id: 'c2',
          label: 'C₂',
          type: 'C',
          fromNode: '1',
          toNode: '0',
          value: preset.C2,
          customValueText: `${preset.C2} F`,
          waypoints: [
            { x: 540, y: 80 },
            { x: 540, y: 275 },
          ],
        },
      ],
      viewBox: { width: 645, height: 345 },
    };

    return {
      tier,
      netlist,
      topology: 'parallel',
      rEq,
      lEq: preset.L,
      cEq,
      alpha,
      omega0,
      regime,
      promptNote: 'Reduce parallel resistors R_eq = R₁ || R₂ and add parallel capacitances C_eq = C₁ + C₂.',
      derivationSteps: [
        `1. R_eq = R₁ || R₂ = ${rEq.toFixed(3)} Ω; C_eq = C₁ + C₂ = ${cEq} F.`,
        `2. α = 1 / (2 R_eq C_eq) = ${alpha.toFixed(3)} Np/s; ω₀ = 1 / √(L C_eq) = ${omega0.toFixed(3)} rad/s.`,
        `3. Regime is ${regime}.`,
      ],
    };
  }

  if (tier === 5) {
    // Tier 5 (Assignment): Switched 3-Resistor Ladder + Source Shorted (sw closes/grounded) -> R_eq = R1 || R2 + R3!
    const preset = randChoice([
      { R1: 4, R2: 4, R3: 2, L: 1, C: 0.25 }, // Rth = (4||4)+2 = 4 -> series critical alpha=2, w0=2
      { R1: 6, R2: 12, R3: 6, L: 1, C: 0.25 }, // Rth = 4+6 = 10 -> series overdamped alpha=5, w0=2
      { R1: 2, R2: 2, R3: 1, L: 1, C: 0.25 }, // Rth = 1+1 = 2 -> series underdamped alpha=1, w0=2
    ]);
    const rEq = (preset.R1 * preset.R2) / (preset.R1 + preset.R2) + preset.R3;
    const alpha = rEq / (2 * preset.L);
    const omega0 = 1 / Math.sqrt(preset.L * preset.C);
    const diff = alpha * alpha - omega0 * omega0;
    const regime: Mod7DampingProblem['regime'] =
      Math.abs(diff) < 1e-3 ? 'critically' : diff > 0 ? 'overdamped' : 'underdamped';

    const netlist: CircuitNetlist = {
      id: uid('mod7-dmp-t5'),
      title: 'Tier 5 — Assignment Thévenin-Ladder RLC Damping (t > 0)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', x: 100, y: 80 },
        { id: '2', label: 'v₂', x: 250, y: 80 },
        { id: '3', label: 'v₃', x: 405, y: 80 },
        { id: '4', label: 'v₄', x: 560, y: 80 },
        { id: '0', label: 'GND', x: 350, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: 15,
          waypoints: [
            { x: 100, y: 80 },
            { x: 100, y: 275 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: preset.R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: preset.R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: preset.R3 },
        { id: 'l1', label: 'L', type: 'L', fromNode: '3', toNode: '4', value: preset.L, customValueText: `${preset.L} H` },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '4',
          toNode: '0',
          value: preset.C,
          customValueText: `${preset.C} F`,
          waypoints: [
            { x: 560, y: 80 },
            { x: 560, y: 275 },
          ],
        },
      ],
      viewBox: { width: 655, height: 345 },
    };

    return {
      tier,
      netlist,
      topology: 'series',
      rEq,
      lEq: preset.L,
      cEq: preset.C,
      alpha,
      omega0,
      regime,
      promptNote: 'Zero Vs to compute R_Th seen by the series L–C branch: R_eq = (R₁ || R₂) + R₃.',
      derivationSteps: [
        `1. Shorting Vs places R₁ in parallel with R₂, then in series with R₃: R_eq = (${preset.R1} || ${preset.R2}) + ${preset.R3} = ${rEq.toFixed(3)} Ω.`,
        `2. For the series L–C loop seen by R_eq: α = R_eq / (2L) = ${alpha.toFixed(3)} Np/s.`,
        `3. ω₀ = 1 / √(LC) = ${omega0.toFixed(3)} rad/s → ${regime}.`,
      ],
    };
  }

  // Tier 6 (Honours): Active Dependent-Source (VCCS) Parallel RLC Network!
  const preset = randChoice([
    { R: 2, g: 0.5, L: 1, C: 0.25 }, // Geq = 0.5 + 0.5 = 1 => Req = 1 => alpha = 2, w0 = 2 (critical!)
    { R: 1, g: 1, L: 1, C: 0.25 }, // Geq = 1 + 1 = 2 => Req = 0.5 => alpha = 4 (overdamped!)
    { R: 4, g: 0.25, L: 1, C: 0.25 }, // Geq = 0.25 + 0.25 = 0.5 => Req = 2 => alpha = 1 (underdamped!)
  ]);
  const gEq = 1 / preset.R + preset.g;
  const rEq = roundClean(1 / gEq, 4);
  const alpha = 1 / (2 * rEq * preset.C);
  const omega0 = 1 / Math.sqrt(preset.L * preset.C);
  const diff = alpha * alpha - omega0 * omega0;
  const regime: Mod7DampingProblem['regime'] =
    Math.abs(diff) < 1e-3 ? 'critically' : diff > 0 ? 'overdamped' : 'underdamped';

  const netlist: CircuitNetlist = {
    id: uid('mod7-dmp-t6'),
    title: 'Tier 6 — Honours Dependent VCCS Parallel RLC Damping',
    mode: 'dc',
    nodes: [
      { id: '1', label: 'v', varName: 'v', x: 280, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 280, y: 275, isGround: true },
    ],
    branches: [
      {
        id: 'r1',
        label: 'R',
        type: 'R',
        fromNode: '1',
        toNode: '0',
        value: preset.R,
        showVoltageMarkers: true,
        voltageLabel: 'v',
        waypoints: [
          { x: 100, y: 80 },
          { x: 100, y: 275 },
        ],
      },
      {
        id: 'vccs',
        label: `${preset.g} v`,
        type: 'VCCS',
        fromNode: '1',
        toNode: '0',
        value: preset.g,
        controlNodes: ['1', '0'],
        controlVarLabel: 'v',
        waypoints: [
          { x: 220, y: 80 },
          { x: 220, y: 275 },
        ],
      },
      {
        id: 'l1',
        label: 'L',
        type: 'L',
        fromNode: '1',
        toNode: '0',
        value: preset.L,
        customValueText: `${preset.L} H`,
        waypoints: [
          { x: 355, y: 80 },
          { x: 355, y: 275 },
        ],
      },
      {
        id: 'c1',
        label: 'C',
        type: 'C',
        fromNode: '1',
        toNode: '0',
        value: preset.C,
        customValueText: `${preset.C} F`,
        waypoints: [
          { x: 485, y: 80 },
          { x: 485, y: 275 },
        ],
      },
    ],
    viewBox: { width: 590, height: 345 },
  };

  return {
    tier,
    netlist,
    topology: 'parallel',
    rEq,
    lEq: preset.L,
    cEq: preset.C,
    alpha,
    omega0,
    regime,
    promptNote: 'Dependent VCCS sinks current g·v from node v: effective conductance G_eq = 1/R + g!',
    derivationSteps: [
      `1. Apply 1 A test current into node v (open L, C): i_test = v/R + g·v ⇒ G_eq = 1/${preset.R} + ${preset.g} = ${gEq.toFixed(3)} S, so R_eq = ${rEq} Ω.`,
      `2. Parallel damping: α = 1 / (2 R_eq C) = ${alpha.toFixed(3)} Np/s.`,
      `3. ω₀ = 1 / √(${preset.L}·${preset.C}) = ${omega0.toFixed(3)} rad/s → ${regime}.`,
    ],
  };
}
