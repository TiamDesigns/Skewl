import type { CircuitBranch, CircuitNetlist, CircuitNode, DifficultyTier } from '../types';
import { solveCircuit } from '../solver';
import { randChoice, uid } from './helpers';

// ============================================================================
// MODULE 8: Steady-State AC Power Analysis Parts I & II (Tiers 1–6)
// ============================================================================

export interface Mod8ACPowerProblem {
  tier: DifficultyTier;
  netlist: CircuitNetlist;
  omega: number;
  sourceFunc: 'cos' | 'sin';
  sourceMag: number;
  sourceTimeAngleDeg: number;
  sourcePhasorAngleDeg: number;
  R: number;
  L: number;
  C: number;
  zL: number;
  zC: number;
  targetVoRe: number;
  targetVoIm: number;
  targetVoMag: number;
  targetVoDeg: number;
  sourceP: number;
  sourceQ: number;
  sApparent: number;
  pf: number;
  pfType: 'leading' | 'lagging' | 'unity';
  zThRe: number;
  zThIm: number;
  zLoadConjRe: number;
  zLoadConjIm: number;
  pMaxAC: number;
  pfCorrC_mF: number;
  reverseSolve: boolean;
  topologySummary?: string;
}

export function generateMod8ACPowerProblem(
  reverseSolve = false,
  tier: DifficultyTier = 3,
  forceLaggingPF = false,
): Mod8ACPowerProblem {
  const omega = randChoice([100, 200, 500, 1000]);
  const sourceFunc: 'cos' | 'sin' = tier === 1 ? 'cos' : randChoice(['cos', 'sin']);
  const sourceMag = randChoice([10, 12, 20, 24]);
  const sourceTimeAngleDeg = tier === 1 ? 0 : randChoice([-30, 0, 30, 45, 60]);
  const sourcePhasorAngleDeg = sourceFunc === 'sin' ? sourceTimeAngleDeg - 90 : sourceTimeAngleDeg;

  const R = randChoice([4, 6, 8, 10]);
  const R2 = randChoice([6, 8, 12]);
  const XL = forceLaggingPF ? randChoice([3, 4, 6]) : randChoice([4, 6, 8, 12]);
  let XC = forceLaggingPF ? randChoice([12, 16, 24]) : randChoice([6, 8, 12, 16]);
  const L = XL / omega;
  let C = 1 / (omega * XC);

  let nodes: CircuitNode[];
  let branches: CircuitBranch[];
  let loadNodeId = '2';
  let viewBox = { width: 550, height: 350 };
  let title = `AC Power & Conjugate Matching Network (Tier ${tier})`;
  let topologySummary = '';

  const vsBranchDef: CircuitBranch = {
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
  };

  if (forceLaggingPF) {
    // ------------------------------------------------------------------------
    // SUBJECT 2: PF CORRECTION CAPACITOR SIZING (All 6 tiers strictly lagging!)
    // ------------------------------------------------------------------------
    if (tier === 1) {
      // Tier 1: Minimal 3-element Series R + L load (purest lagging PF triangle!)
      title = 'Tier 1 — Series RL Lagging Load PF Correction';
      topologySummary = 'Single series R₁ + L load across Vs (pure lagging power triangle).';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 340, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 340, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2',
          toNode: '0',
          value: L,
          isUnknown: reverseSolve,
          unknownSymbol: 'L_x',
          customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
        },
      ];
      viewBox = { width: 455, height: 345 };
    } else if (tier === 2) {
      // Tier 2: Parallel R1 || L1 fed through small feeder Rs
      title = 'Tier 2 — Parallel R || L Lagging Load PF Correction';
      topologySummary = 'Feeder R_s supplying parallel R₁ || L inductive load.';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 265, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 265, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'rs', label: 'R_s', type: 'R', fromNode: '1', toNode: '2', value: 2 },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '0', value: R },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2',
          toNode: '0',
          value: L,
          isUnknown: reverseSolve,
          unknownSymbol: 'L_x',
          customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [
            { x: 425, y: 80 },
            { x: 425, y: 275 },
          ],
        },
      ];
      viewBox = { width: 525, height: 345 };
    } else if (tier === 3) {
      // Tier 3 (Final Exam 2024 Q5): Two parallel inductive motor loads (R1+L1) || (R2+L2)
      title = 'Tier 3 — Final Exam 2024 Q5 Dual Parallel Inductive Loads';
      topologySummary = 'Sum S_tot = S₁ + S₂ across two parallel inductive motor branches.';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 245, y: 80, showBadge: true },
        { id: '2a', label: '', x: 245, y: 185 },
        { id: '2b', label: '', x: 430, y: 185 },
        { id: '0', label: 'GND', x: 245, y: 295, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'rs', label: 'R_s', type: 'R', fromNode: '1', toNode: '2', value: 1 },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '2a', value: R },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L₁',
          type: 'L',
          fromNode: '2a',
          toNode: '0',
          value: L,
          isUnknown: reverseSolve,
          unknownSymbol: 'L_x',
          customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
        },
        { id: 'w2b', label: 'Bus', type: 'WIRE', fromNode: '2', toNode: '2b', value: 0, waypoints: [{ x: 430, y: 80 }] },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '2b',
          toNode: '0',
          value: R2,
          waypoints: [{ x: 430, y: 295 }],
          symbolSegmentIndex: 0,
        },
        {
          id: 'l2',
          label: 'L₂',
          type: 'L',
          fromNode: '2',
          toNode: '0',
          value: L * 1.5,
          customValueText: `${(L * 1500).toFixed(1)} mH`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [
            { x: 575, y: 80 },
            { x: 575, y: 295 },
          ],
        },
      ];
      viewBox = { width: 675, height: 365 };
    } else if (tier === 4) {
      // Tier 4: Mixed inductive + capacitive plant (R1+L1) || (R2+C1) with Q_L > |Q_C|
      title = 'Tier 4 — Mixed Inductive & Capacitive Plant (Net Lagging)';
      topologySummary = 'Partial reactive cancellation between (R₁+L) and (R₂+C) leaving net Q > 0.';
      const r1T4 = Math.max(2, Math.round(R / 2));
      XC = Math.max(XC, Math.ceil(((r1T4 * r1T4 + XL * XL) / XL) * 3));
      C = 1 / (omega * XC);
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 255, y: 80, showBadge: true },
        { id: '2a', label: '', x: 255, y: 185 },
        { id: '0', label: 'GND', x: 255, y: 295, isGround: true },
      ];
      branches = [
        {
          ...vsBranchDef,
          waypoints: [
            { x: 90, y: 80 },
            { x: 90, y: 295 },
          ],
        },
        { id: 'rs', label: 'R_s', type: 'R', fromNode: '1', toNode: '2', value: 1 },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '2a', value: r1T4 },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2a',
          toNode: '0',
          value: L,
          isUnknown: reverseSolve,
          unknownSymbol: 'L_x',
          customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
        },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: R2 * 2,
          waypoints: [
            { x: 420, y: 80 },
            { x: 420, y: 295 },
          ],
        },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '2',
          toNode: '0',
          value: C,
          customValueText: `${(C * 1e6).toFixed(1)} µF`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [
            { x: 560, y: 80 },
            { x: 560, y: 295 },
          ],
        },
      ];
      viewBox = { width: 655, height: 365 };
    } else if (tier === 5) {
      // Tier 5: Assignment Benchmark Feeder + Dual Parallel Loads (L1 || R2 || C1)
      title = 'Tier 5 — Assignment Feeder + Industrial Plant PF Correction';
      topologySummary = 'Feeder line R₁ feeding parallel (L || R_L || C) industrial load.';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 280, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 280, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2',
          toNode: '0',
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
          waypoints: [
            { x: 420, y: 80 },
            { x: 420, y: 275 },
          ],
        },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '2',
          toNode: '0',
          value: C,
          customValueText: `${(C * 1e6).toFixed(1)} µF`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [
            { x: 560, y: 80 },
            { x: 560, y: 275 },
          ],
        },
      ];
      viewBox = { width: 660, height: 350 };
    } else {
      // Tier 6 (Honours): Inductive Feeder (R_f + L_f) + Mixed Parallel Plant!
      title = 'Tier 6 — Honours Inductive Feeder + Multi-Branch Plant PF Correction';
      topologySummary = 'Reactive transmission line (R_f + L_f) supplying parallel L || R_L || C.';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '1b', label: '', x: 215, y: 80 },
        { id: '2', label: 'V_o', varName: 'v2', x: 355, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 355, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'r1', label: 'R_f', type: 'R', fromNode: '1', toNode: '1b', value: R },
        {
          id: 'l_f',
          label: 'L_f',
          type: 'L',
          fromNode: '1b',
          toNode: '2',
          value: L * 0.5,
          customValueText: `${(L * 500).toFixed(1)} mH`,
        },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2',
          toNode: '0',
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
          waypoints: [
            { x: 495, y: 80 },
            { x: 495, y: 275 },
          ],
        },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '2',
          toNode: '0',
          value: C,
          customValueText: `${(C * 1e6).toFixed(1)} µF`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [
            { x: 635, y: 80 },
            { x: 635, y: 275 },
          ],
        },
      ];
      viewBox = { width: 730, height: 350 };
    }
  } else {
    // ------------------------------------------------------------------------
    // SUBJECT 1: AC COMPLEX POWER & CONJUGATE MATCHING (6 distinct topologies!)
    // ------------------------------------------------------------------------
    if (tier === 1) {
      // Tier 1: Minimal 3-element R1 -> L (Re(Z_Th) > 0 at node 2!)
      title = 'Tier 1 — Fundamental RL AC Power & Conjugate Match';
      topologySummary = 'Simple 3-element circuit: Vs → R₁ → shunt L at output port V_o.';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 95, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 335, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 335, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2',
          toNode: '0',
          value: L,
          isUnknown: reverseSolve,
          unknownSymbol: 'L_x',
          customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
        },
      ];
      viewBox = { width: 455, height: 345 };
    } else if (tier === 2) {
      // Tier 2: Series R1 + L top -> C || R2 shunt (4-element L-section)
      title = 'Tier 2 — Series-Reactive L-Section AC Power';
      topologySummary = 'R₁ + L series transmission path feeding C || R_L output.';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '1b', label: '', x: 215, y: 80 },
        { id: '2', label: 'V_o', varName: 'v2', x: 365, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 365, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '1b', value: R },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '1b',
          toNode: '2',
          value: L,
          isUnknown: reverseSolve,
          unknownSymbol: 'L_x',
          customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
        },
        { id: 'r2', label: 'R_L', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '2',
          toNode: '0',
          value: C,
          customValueText: `${(C * 1e6).toFixed(1)} µF`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [
            { x: 510, y: 80 },
            { x: 510, y: 275 },
          ],
        },
      ];
      viewBox = { width: 605, height: 345 };
    } else if (tier === 3) {
      // Tier 3 (Final Exam 2024 Q5): Dual Parallel Complex Loads across Bus 2
      title = 'Tier 3 — Final Exam 2024 Q5 Dual-Branch AC Power Bus';
      topologySummary = 'Feeder R_s feeding two parallel branches: (R₁ + L) || (R₂ + C).';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 255, y: 80, showBadge: true },
        { id: '2a', label: '', x: 255, y: 185 },
        { id: '2b', label: '', x: 430, y: 185 },
        { id: '0', label: 'GND', x: 255, y: 295, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'rs', label: 'R_s', type: 'R', fromNode: '1', toNode: '2', value: 2 },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '2a', value: R },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2a',
          toNode: '0',
          value: L,
          isUnknown: reverseSolve,
          unknownSymbol: 'L_x',
          customValueText: reverseSolve ? 'L_x = ?' : `${(L * 1000).toFixed(1)} mH`,
        },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '2',
          toNode: '2b',
          value: R2,
          waypoints: [{ x: 430, y: 80 }],
          symbolSegmentIndex: 0,
        },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '2b',
          toNode: '0',
          value: C,
          customValueText: `${(C * 1e6).toFixed(1)} µF`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [{ x: 430, y: 295 }],
          symbolSegmentIndex: 0,
        },
      ];
      viewBox = { width: 545, height: 365 };
    } else if (tier === 4) {
      // Tier 4: 2-Node T-Network AC Impedance Ladder
      title = 'Tier 4 — 2-Node T-Network AC Impedance Power';
      topologySummary = 'R₁ → shunt C → series L → load R_L (test V_o & Z_Th* at output).';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: 'm', label: 'V_m', x: 245, y: 80 },
        { id: '2', label: 'V_o', varName: 'v2', x: 415, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 245, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: 'm', value: R },
        { id: 'c1', label: 'C', type: 'C', fromNode: 'm', toNode: '0', value: C, customValueText: `${(C * 1e6).toFixed(1)} µF` },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: 'm',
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
          waypoints: [
            { x: 415, y: 80 },
            { x: 415, y: 275 },
          ],
        },
      ];
      viewBox = { width: 520, height: 345 };
    } else if (tier === 5) {
      // Tier 5: Assignment Benchmark R1 feeder + (L || R_L || C)
      title = 'Tier 5 — Assignment AC Complex Power & PF Correction';
      topologySummary = 'Feeder R₁ supplying parallel L || R_L || C network.';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 280, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 280, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2',
          toNode: '0',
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
          waypoints: [
            { x: 420, y: 80 },
            { x: 420, y: 275 },
          ],
        },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '2',
          toNode: '0',
          value: C,
          customValueText: `${(C * 1e6).toFixed(1)} µF`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [
            { x: 560, y: 80 },
            { x: 560, y: 275 },
          ],
        },
      ];
      viewBox = { width: 660, height: 350 };
    } else {
      // Tier 6 (Honours): Feeder + Dependent VCCS + Multi-Branch Reactive Load
      title = 'Tier 6 — Honours Dependent VCCS AC Power & Z_Th* Matching';
      topologySummary = 'Active dependent source 0.05 V_o alters input S and port Z_Th*.';
      loadNodeId = '2';
      nodes = [
        { id: '1', label: 'V₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'V_o', varName: 'v2', x: 390, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 390, y: 275, isGround: true },
      ];
      branches = [
        vsBranchDef,
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R, waypoints: [{ x: 250, y: 80 }], symbolSegmentIndex: 0 },
        {
          id: 'vccs',
          label: '0.05 V_o',
          type: 'VCCS',
          fromNode: '0',
          toNode: '2',
          value: 0.05,
          controlNodes: ['2', '0'],
          waypoints: [
            { x: 250, y: 275 },
            { x: 250, y: 80 },
          ],
          symbolSegmentIndex: 1,
        },
        {
          id: 'l1',
          label: reverseSolve ? 'L_x' : 'L',
          type: 'L',
          fromNode: '2',
          toNode: '0',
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
          waypoints: [
            { x: 520, y: 80 },
            { x: 520, y: 275 },
          ],
        },
        {
          id: 'c1',
          label: 'C',
          type: 'C',
          fromNode: '2',
          toNode: '0',
          value: C,
          customValueText: `${(C * 1e6).toFixed(1)} µF`,
          showVoltageMarkers: true,
          voltageLabel: 'V_o',
          waypoints: [
            { x: 650, y: 80 },
            { x: 650, y: 275 },
          ],
        },
      ];
      viewBox = { width: 750, height: 350 };
    }
  }

  const netlist: CircuitNetlist = {
    id: uid('mod8-ac'),
    title,
    mode: 'ac',
    omega,
    nodes,
    branches,
    viewBox,
  };

  const solved = solveCircuit(netlist);
  const vo = solved.nodeVoltages[loadNodeId];
  const targetVoMag = Math.hypot(vo.re, vo.im);
  const targetVoDeg = (Math.atan2(vo.im, vo.re) * 180) / Math.PI;

  const vsBranch = solved.branches['vs'];
  const sourceP = -vsBranch.powerP;
  const sourceQ = -vsBranch.powerQ;
  const sApparent = Math.hypot(sourceP, sourceQ);
  const pf = sApparent > 1e-9 ? Math.abs(sourceP) / sApparent : 1;
  const pfType: 'leading' | 'lagging' | 'unity' =
    Math.abs(sourceQ) < 1e-4 ? 'unity' : sourceQ > 0 ? 'lagging' : 'leading';

  const thNetlist: CircuitNetlist = {
    ...netlist,
    branches: [
      ...netlist.branches.map((b) => (b.id === 'vs' ? { ...b, deactivatedState: 'short' as const } : b)),
      { id: '__ti', label: '1∠0° A', type: 'TEST_I', fromNode: '0', toNode: loadNodeId, value: 1, phasorAngleDeg: 0 },
    ],
  };
  const thSolved = solveCircuit(thNetlist);
  const zTh = thSolved.nodeVoltages[loadNodeId];
  const zLoadConjRe = zTh.re;
  const zLoadConjIm = -zTh.im;
  const pMaxAC = zTh.re > 1e-9 ? (targetVoMag * targetVoMag) / (8 * zTh.re) : 0;

  const pfCorrC_mF = sourceQ > 0 ? ((2 * sourceQ) / (omega * sourceMag * sourceMag)) * 1000 : 0;

  return {
    tier,
    netlist,
    omega,
    sourceFunc,
    sourceMag,
    sourceTimeAngleDeg,
    sourcePhasorAngleDeg,
    R,
    L,
    C,
    zL: XL,
    zC: -XC,
    targetVoRe: vo.re,
    targetVoIm: vo.im,
    targetVoMag,
    targetVoDeg,
    sourceP,
    sourceQ,
    sApparent,
    pf,
    pfType,
    zThRe: zTh.re,
    zThIm: zTh.im,
    zLoadConjRe,
    zLoadConjIm,
    pMaxAC,
    pfCorrC_mF,
    reverseSolve,
    topologySummary,
  };
}
