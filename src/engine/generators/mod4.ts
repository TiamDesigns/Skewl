import type { CircuitBranch, CircuitNetlist, CircuitNode, DifficultyTier } from '../types';
import { solveCircuit } from '../solver';
import { randBool, randChoice, uid } from './helpers';

// ============================================================================
// MODULE 4: Superposition, Thévenin/Norton & Max Power (Tiers 1–6)
// ============================================================================

export type Mod4SandboxMode =
  | 'superposition'
  | 'thevenin-indep'
  | 'thevenin-dep'
  | 'midterm24-bridge'
  | 'midterm16-q2'
  | 'midterm16-q3'
  | 'assign4-bridge'
  | 'assign5-neg-rth';

export interface Mod4PartialSourceMeta {
  id: string;
  label: string;
  type: 'V' | 'I';
}

export interface Mod4Problem {
  tier: DifficultyTier;
  sandboxMode: Mod4SandboxMode;
  netlist: CircuitNetlist;
  independentSourceIds: string[];
  dependentSourceIds: string[];
  partialSourceOrder?: Mod4PartialSourceMeta[];
  targetBranchId: string;
  targetVarLabel: string;
  partialResponses?: Record<string, number>;
  totalResponse: number;
  voc: number;
  isc: number;
  rth: number;
  pMax: number | null;
  reverseSolve: boolean;
  reverseUnknown?: {
    symbol: string;
    unit: string;
    expectedValue: number;
    givenText: string;
  };
}

export function generateMod4Problem(
  sandboxModeOverride?: Mod4SandboxMode,
  reverseSolve = false,
  tier: DifficultyTier = 3,
): Mod4Problem {
  const autoMode: Mod4SandboxMode =
    tier === 1
      ? 'superposition'
      : tier === 2
        ? 'thevenin-indep'
        : tier === 3
          ? 'thevenin-dep'
          : tier === 4
            ? 'midterm24-bridge'
            : tier === 5
              ? 'assign4-bridge'
              : 'assign5-neg-rth';

  const sandboxMode = sandboxModeOverride ?? autoMode;

  const Vs = randChoice([10, 12, 18, 24, 30]);
  const Is = randChoice([2, 3, 4, 6]);
  const R1 = randChoice([4, 6, 8]);
  const R2 = randChoice([4, 6, 8, 12]);
  const R3 = randChoice([2, 4, 6]);
  const flipVs = tier >= 2 ? randBool() : false;
  const revIs = tier >= 2 ? randBool() : false;

  // --------------------------------------------------------------------------
  // 1. SUPERPOSITION (Tiers 1–6 evolving 2 indep -> 2 V/I moved -> ladder -> +dep -> 3 indep -> 3 indep+dep)
  // --------------------------------------------------------------------------
  if (sandboxMode === 'superposition') {
    if (tier === 1) {
      // Tier 1: Classic 4-element 2-source (Vs1, R1, R2, Is1)
      const netlist: CircuitNetlist = {
        id: uid('mod4-sp-t1'),
        title: 'Tier 1 — Superposition Foundation (Vs₁ + Is₁)',
        mode: 'dc',
        nodes: [
          { id: '1', label: 'v₁', varName: 'v1', x: 200, y: 80, showBadge: true },
          { id: '2', label: 'v₂', varName: 'v2', x: 400, y: 80, showBadge: true },
          { id: '0', label: 'GND', x: 300, y: 275, isGround: true },
        ],
        branches: [
          {
            id: 'vs1',
            label: 'Vs₁',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: false,
            deactivatedState: 'active',
            waypoints: [
              { x: 90, y: 80 },
              { x: 90, y: 275 },
            ],
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2, showVoltageMarkers: true, voltageLabel: 'v_o' },
          {
            id: 'is1',
            label: 'Is₁',
            type: 'I',
            fromNode: '0',
            toNode: '2',
            value: Is,
            currentArrowReversed: false,
            deactivatedState: 'active',
            waypoints: [
              { x: 540, y: 275 },
              { x: 540, y: 80 },
            ],
          },
        ],
        viewBox: { width: 640, height: 345 },
      };
      const totalVo = solveCircuit(netlist).branches['r2'].voltage.re;
      const vo1 = solveCircuit({ ...netlist, branches: netlist.branches.map((b) => (b.id === 'is1' ? { ...b, deactivatedState: 'open' } : b)) }).branches['r2'].voltage.re;
      const vo2 = solveCircuit({ ...netlist, branches: netlist.branches.map((b) => (b.id === 'vs1' ? { ...b, deactivatedState: 'short' } : b)) }).branches['r2'].voltage.re;
      if (reverseSolve) netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        sandboxMode,
        netlist,
        independentSourceIds: ['vs1', 'is1'],
        dependentSourceIds: [],
        partialSourceOrder: [
          { id: 'vs1', label: 'Vs₁', type: 'V' },
          { id: 'is1', label: 'Is₁', type: 'I' },
        ],
        targetBranchId: 'r2',
        targetVarLabel: 'v_o',
        partialResponses: { vs1: vo1, is1: vo2 },
        totalResponse: totalVo,
        voc: totalVo,
        isc: 0,
        rth: (R1 * R2) / (R1 + R2),
        pMax: null,
        reverseSolve,
        reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R2, givenText: `Target total v_o = ${totalVo.toFixed(2)} V` } : undefined,
      };
    }

    if (tier === 2) {
      // Tier 2: Dual-Voltage T-network (Vs1 left, Vs2 right, center shunt R2)
      const Vs2 = randChoice([6, 8, 12, 16]);
      const flip2 = randBool();
      const netlist: CircuitNetlist = {
        id: uid('mod4-sp-t2'),
        title: 'Tier 2 — Dual-Voltage T-Network Superposition (Vs₁ + Vs₂)',
        mode: 'dc',
        nodes: [
          { id: '1', label: 'v₁', x: 100, y: 80 },
          { id: '2', label: 'v₂', varName: 'v2', x: 300, y: 80, showBadge: true },
          { id: '3', label: 'v₃', x: 500, y: 80 },
          { id: '0', label: 'GND', x: 300, y: 275, isGround: true },
        ],
        branches: [
          {
            id: 'vs1',
            label: 'Vs₁',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: flipVs,
            deactivatedState: 'active',
            waypoints: [
              { x: 100, y: 80 },
              { x: 100, y: 275 },
            ],
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2, showVoltageMarkers: true, voltageLabel: 'v_o' },
          { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R3 },
          {
            id: 'vs2',
            label: 'Vs₂',
            type: 'V',
            fromNode: '3',
            toNode: '0',
            value: Vs2,
            polarityFlipped: flip2,
            deactivatedState: 'active',
            waypoints: [
              { x: 500, y: 80 },
              { x: 500, y: 275 },
            ],
          },
        ],
        viewBox: { width: 610, height: 345 },
      };
      const totalVo = solveCircuit(netlist).branches['r2'].voltage.re;
      const vo1 = solveCircuit({ ...netlist, branches: netlist.branches.map((b) => (b.id === 'vs2' ? { ...b, deactivatedState: 'short' } : b)) }).branches['r2'].voltage.re;
      const vo2 = solveCircuit({ ...netlist, branches: netlist.branches.map((b) => (b.id === 'vs1' ? { ...b, deactivatedState: 'short' } : b)) }).branches['r2'].voltage.re;
      if (reverseSolve) netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        sandboxMode,
        netlist,
        independentSourceIds: ['vs1', 'vs2'],
        dependentSourceIds: [],
        partialSourceOrder: [
          { id: 'vs1', label: 'Vs₁', type: 'V' },
          { id: 'vs2', label: 'Vs₂', type: 'V' },
        ],
        targetBranchId: 'r2',
        targetVarLabel: 'v_o',
        partialResponses: { vs1: vo1, vs2: vo2 },
        totalResponse: totalVo,
        voc: totalVo,
        isc: 0,
        rth: R2,
        pMax: null,
        reverseSolve,
        reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R2, givenText: `Target total v_o = ${totalVo.toFixed(2)} V` } : undefined,
      };
    }

    if (tier === 3) {
      // Tier 3: Interior Shunt Is1 Ladder with moved load v_o on R3!
      const netlist: CircuitNetlist = {
        id: uid('mod4-sp-t3'),
        title: 'Tier 3 — Interior-Source Ladder Superposition (v_o on R₃)',
        mode: 'dc',
        nodes: [
          { id: '1', label: 'v₁', x: 95, y: 80 },
          { id: '2', label: 'v₂', varName: 'v2', x: 265, y: 80, showBadge: true },
          { id: '3', label: 'v₃', varName: 'v3', x: 465, y: 80, showBadge: true },
          { id: '0', label: 'GND', x: 265, y: 275, isGround: true },
        ],
        branches: [
          {
            id: 'vs1',
            label: 'Vs₁',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: flipVs,
            deactivatedState: 'active',
            waypoints: [
              { x: 95, y: 80 },
              { x: 95, y: 275 },
            ],
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          { id: 'is1', label: 'Is₁', type: 'I', fromNode: '0', toNode: '2', value: Is, currentArrowReversed: revIs, deactivatedState: 'active' },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
          {
            id: 'r3',
            label: 'R₃',
            type: 'R',
            fromNode: '3',
            toNode: '0',
            value: R3,
            showVoltageMarkers: true,
            voltageLabel: 'v_o',
            waypoints: [
              { x: 465, y: 80 },
              { x: 465, y: 275 },
            ],
          },
        ],
        viewBox: { width: 575, height: 345 },
      };
      const totalVo = solveCircuit(netlist).branches['r3'].voltage.re;
      const vo1 = solveCircuit({ ...netlist, branches: netlist.branches.map((b) => (b.id === 'is1' ? { ...b, deactivatedState: 'open' } : b)) }).branches['r3'].voltage.re;
      const vo2 = solveCircuit({ ...netlist, branches: netlist.branches.map((b) => (b.id === 'vs1' ? { ...b, deactivatedState: 'short' } : b)) }).branches['r3'].voltage.re;
      if (reverseSolve) netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        sandboxMode,
        netlist,
        independentSourceIds: ['vs1', 'is1'],
        dependentSourceIds: [],
        partialSourceOrder: [
          { id: 'vs1', label: 'Vs₁', type: 'V' },
          { id: 'is1', label: 'Is₁', type: 'I' },
        ],
        targetBranchId: 'r3',
        targetVarLabel: 'v_o',
        partialResponses: { vs1: vo1, is1: vo2 },
        totalResponse: totalVo,
        voc: totalVo,
        isc: 0,
        rth: R3,
        pMax: null,
        reverseSolve,
        reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R3, givenText: `Target total v_o = ${totalVo.toFixed(2)} V` } : undefined,
      };
    }

    if (tier === 4) {
      // Tier 4: 2 independent sources + LOCKED dependent VCCS (stays active in every partial circuit!)
      const g = randChoice([0.2, 0.25, 0.5]);
      const netlist: CircuitNetlist = {
        id: uid('mod4-sp-t4'),
        title: 'Tier 4 — Superposition with Locked Dependent VCCS',
        mode: 'dc',
        nodes: [
          { id: '1', label: 'v₁', x: 95, y: 80 },
          { id: '2', label: 'v₂', varName: 'v2', x: 280, y: 80, showBadge: true },
          { id: '3', label: 'v₃', varName: 'v3', x: 460, y: 80, showBadge: true },
          { id: '0', label: 'GND', x: 280, y: 275, isGround: true },
        ],
        branches: [
          {
            id: 'vs1',
            label: 'Vs₁',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: flipVs,
            deactivatedState: 'active',
            waypoints: [{ x: 95, y: 275 }],
            symbolSegmentIndex: 0,
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1, showVoltageMarkers: true, voltageLabel: 'v_x' },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
          {
            id: 'vccs1',
            label: `${g} v_x`,
            type: 'VCCS',
            fromNode: '0',
            toNode: '3',
            value: g,
            controlNodes: ['1', '2'],
            controlVarLabel: 'v_x',
            locked: true,
            waypoints: [
              { x: 590, y: 275 },
              { x: 590, y: 80 },
            ],
            symbolSegmentIndex: 1,
          },
          { id: 'r_mid', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R3 },
          {
            id: 'r3',
            label: 'R₄',
            type: 'R',
            fromNode: '3',
            toNode: '0',
            value: R2,
            showVoltageMarkers: true,
            voltageLabel: 'v_o',
            waypoints: [{ x: 460, y: 275 }],
            symbolSegmentIndex: 0,
          },
          {
            id: 'is1',
            label: 'Is₁',
            type: 'I',
            fromNode: '0',
            toNode: '3',
            value: Is,
            currentArrowReversed: revIs,
            deactivatedState: 'active',
            waypoints: [
              { x: 720, y: 275 },
              { x: 720, y: 80 },
            ],
            symbolSegmentIndex: 1,
          },
        ],
        viewBox: { width: 815, height: 345 },
      };
      const totalVo = solveCircuit(netlist).branches['r3'].voltage.re;
      const vo1 = solveCircuit({ ...netlist, branches: netlist.branches.map((b) => (b.id === 'is1' ? { ...b, deactivatedState: 'open' } : b)) }).branches['r3'].voltage.re;
      const vo2 = solveCircuit({ ...netlist, branches: netlist.branches.map((b) => (b.id === 'vs1' ? { ...b, deactivatedState: 'short' } : b)) }).branches['r3'].voltage.re;
      if (reverseSolve) netlist.branches[5] = { ...netlist.branches[5], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        sandboxMode,
        netlist,
        independentSourceIds: ['vs1', 'is1'],
        dependentSourceIds: ['vccs1'],
        partialSourceOrder: [
          { id: 'vs1', label: 'Vs₁', type: 'V' },
          { id: 'is1', label: 'Is₁', type: 'I' },
        ],
        targetBranchId: 'r3',
        targetVarLabel: 'v_o',
        partialResponses: { vs1: vo1, is1: vo2 },
        totalResponse: totalVo,
        voc: totalVo,
        isc: 0,
        rth: R2,
        pMax: null,
        reverseSolve,
        reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R2, givenText: `Target total v_o = ${totalVo.toFixed(2)} V` } : undefined,
      };
    }

    if (tier === 5) {
      // Tier 5 (Assignment): 3 Independent Sources (Vs1, Is1, Vs2)
      const Vs2 = randChoice([6, 10, 12]);
      const flip2 = randBool();
      const netlist: CircuitNetlist = {
        id: uid('mod4-sp-t5'),
        title: 'Tier 5 — Assignment 3-Source Superposition (Vs₁ + Is₁ + Vs₂)',
        mode: 'dc',
        nodes: [
          { id: '1', label: 'v₁', x: 95, y: 80 },
          { id: '2', label: 'v₂', varName: 'v2', x: 270, y: 80, showBadge: true },
          { id: '3', label: 'v₃', varName: 'v3', x: 450, y: 80, showBadge: true },
          { id: '4', label: 'v₄', x: 630, y: 80 },
          { id: '0', label: 'GND', x: 360, y: 275, isGround: true },
        ],
        branches: [
          {
            id: 'vs1',
            label: 'Vs₁',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: flipVs,
            deactivatedState: 'active',
            waypoints: [
              { x: 95, y: 80 },
              { x: 95, y: 275 },
            ],
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          { id: 'is1', label: 'Is₁', type: 'I', fromNode: '0', toNode: '2', value: Is, currentArrowReversed: revIs, deactivatedState: 'active' },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
          { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R2, showVoltageMarkers: true, voltageLabel: 'v_o' },
          { id: 'r4', label: 'R₄', type: 'R', fromNode: '3', toNode: '4', value: R3 },
          {
            id: 'vs2',
            label: 'Vs₂',
            type: 'V',
            fromNode: '4',
            toNode: '0',
            value: Vs2,
            polarityFlipped: flip2,
            deactivatedState: 'active',
            waypoints: [
              { x: 630, y: 80 },
              { x: 630, y: 275 },
            ],
          },
        ],
        viewBox: { width: 730, height: 345 },
      };
      const totalVo = solveCircuit(netlist).branches['r3'].voltage.re;
      const solveOnly = (activeId: 'vs1' | 'is1' | 'vs2') =>
        solveCircuit({
          ...netlist,
          branches: netlist.branches.map((b) => {
            if (b.id === activeId) return b;
            if (b.id === 'vs1' || b.id === 'vs2') return { ...b, deactivatedState: 'short' as const };
            if (b.id === 'is1') return { ...b, deactivatedState: 'open' as const };
            return b;
          }),
        }).branches['r3'].voltage.re;

      const vo1 = solveOnly('vs1');
      const vo2 = solveOnly('is1');
      const vo3 = solveOnly('vs2');
      if (reverseSolve) netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        sandboxMode,
        netlist,
        independentSourceIds: ['vs1', 'is1', 'vs2'],
        dependentSourceIds: [],
        partialSourceOrder: [
          { id: 'vs1', label: 'Vs₁', type: 'V' },
          { id: 'is1', label: 'Is₁', type: 'I' },
          { id: 'vs2', label: 'Vs₂', type: 'V' },
        ],
        targetBranchId: 'r3',
        targetVarLabel: 'v_o',
        partialResponses: { vs1: vo1, is1: vo2, vs2: vo3 },
        totalResponse: totalVo,
        voc: totalVo,
        isc: 0,
        rth: R2,
        pMax: null,
        reverseSolve,
        reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R2, givenText: `Target total v_o = ${totalVo.toFixed(2)} V` } : undefined,
      };
    }

    // Tier 6 (Honours): 3 Independent Sources + 1 Locked Dependent VCCS
    const Vs2 = randChoice([8, 12, 16]);
    const g = randChoice([0.2, 0.25]);
    const netlist: CircuitNetlist = {
      id: uid('mod4-sp-t6'),
      title: 'Tier 6 — Honours 3-Source + Dependent VCCS Superposition',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', x: 95, y: 110 },
        { id: '2', label: 'v₂', varName: 'v2', x: 270, y: 110, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 450, y: 110, showBadge: true },
        { id: '4', label: 'v₄', x: 630, y: 110 },
        { id: '0', label: 'GND', x: 360, y: 300, isGround: true },
      ],
      branches: [
        {
          id: 'vs1',
          label: 'Vs₁',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          polarityFlipped: flipVs,
          deactivatedState: 'active',
          waypoints: [
            { x: 95, y: 110 },
            { x: 95, y: 300 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1, showVoltageMarkers: true, voltageLabel: 'v_x' },
        { id: 'is1', label: 'Is₁', type: 'I', fromNode: '0', toNode: '2', value: Is, currentArrowReversed: revIs, deactivatedState: 'active' },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R2, showVoltageMarkers: true, voltageLabel: 'v_o' },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: '3', toNode: '4', value: R3 },
        {
          id: 'vccs1',
          label: `${g} v_x`,
          type: 'VCCS',
          fromNode: '0',
          toNode: '3',
          value: g,
          controlNodes: ['1', '2'],
          controlVarLabel: 'v_x',
          locked: true,
          waypoints: [
            { x: 270, y: 35 },
            { x: 450, y: 35 },
          ],
          symbolSegmentIndex: 1,
        },
        {
          id: 'vs2',
          label: 'Vs₂',
          type: 'V',
          fromNode: '4',
          toNode: '0',
          value: Vs2,
          polarityFlipped: randBool(),
          deactivatedState: 'active',
          waypoints: [
            { x: 630, y: 110 },
            { x: 630, y: 300 },
          ],
        },
      ],
      viewBox: { width: 730, height: 370 },
    };
    const totalVo = solveCircuit(netlist).branches['r3'].voltage.re;
    const solveOnly = (activeId: 'vs1' | 'is1' | 'vs2') =>
      solveCircuit({
        ...netlist,
        branches: netlist.branches.map((b) => {
          if (b.id === activeId) return b;
          if (b.id === 'vs1' || b.id === 'vs2') return { ...b, deactivatedState: 'short' as const };
          if (b.id === 'is1') return { ...b, deactivatedState: 'open' as const };
          return b;
        }),
      }).branches['r3'].voltage.re;

    const vo1 = solveOnly('vs1');
    const vo2 = solveOnly('is1');
    const vo3 = solveOnly('vs2');
    if (reverseSolve) netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };
    return {
      tier,
      sandboxMode,
      netlist,
      independentSourceIds: ['vs1', 'is1', 'vs2'],
      dependentSourceIds: ['vccs1'],
      partialSourceOrder: [
        { id: 'vs1', label: 'Vs₁', type: 'V' },
        { id: 'is1', label: 'Is₁', type: 'I' },
        { id: 'vs2', label: 'Vs₂', type: 'V' },
      ],
      targetBranchId: 'r3',
      targetVarLabel: 'v_o',
      partialResponses: { vs1: vo1, is1: vo2, vs2: vo3 },
      totalResponse: totalVo,
      voc: totalVo,
      isc: 0,
      rth: R2,
      pMax: null,
      reverseSolve,
      reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R2, givenText: `Target total v_o = ${totalVo.toFixed(2)} V` } : undefined,
    };
  }

  // --------------------------------------------------------------------------
  // 2. MIDTERM 2024 Q4 4-RESISTOR WHEATSTONE BRIDGE
  // --------------------------------------------------------------------------
  if (sandboxMode === 'midterm24-bridge') {
    const preset = randChoice([
      { Vs: 20, R1: 96, R2: 32, R3: 120, R4: 30 }, // exact MidTerm 2024 Q4!
      { Vs: 24, R1: 60, R2: 20, R3: 90, R4: 60 },
      { Vs: 30, R1: 24, R2: 12, R3: 30, R4: 10 },
    ]);
    const flip = randBool(0.35);

    const netlist: CircuitNetlist = {
      id: uid('mod4-mt24-bridge'),
      title: 'MidTerm 2024 Benchmark · 4-Resistor Wheatstone Bridge Thévenin',
      mode: 'dc',
      portNodes: ['a', '0'],
      nodes: [
        { id: 'L', label: 'v_L', x: 110, y: 185, showBadge: true, badgeOffset: { dx: -26, dy: 0 } },
        { id: 'N', label: 'N', x: 305, y: 185, showBadge: true },
        { id: 'a', label: 'a', x: 500, y: 75, showBadge: true },
        { id: '0', label: 'b (GND)', x: 500, y: 295, isGround: true },
      ],
      branches: [
        {
          id: 'vs1',
          label: 'Vs',
          type: 'V',
          fromNode: 'L',
          toNode: 'N',
          value: preset.Vs,
          polarityFlipped: flip,
          deactivatedState: 'active',
        },
        {
          id: 'r1',
          label: 'R₁',
          type: 'R',
          fromNode: 'L',
          toNode: 'a',
          value: preset.R1,
          waypoints: [{ x: 110, y: 75 }],
          symbolSegmentIndex: 1,
        },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: 'N',
          toNode: 'a',
          value: preset.R2,
          waypoints: [
            { x: 305, y: 125 },
            { x: 455, y: 125 },
            { x: 455, y: 75 },
          ],
          symbolSegmentIndex: 1,
        },
        {
          id: 'r3',
          label: 'R₃',
          type: 'R',
          fromNode: 'L',
          toNode: '0',
          value: preset.R3,
          waypoints: [{ x: 110, y: 295 }],
          symbolSegmentIndex: 1,
        },
        {
          id: 'r4',
          label: 'R₄',
          type: 'R',
          fromNode: 'N',
          toNode: '0',
          value: preset.R4,
          waypoints: [
            { x: 305, y: 245 },
            { x: 455, y: 245 },
            { x: 455, y: 295 },
          ],
          symbolSegmentIndex: 1,
        },
      ],
      viewBox: { width: 675, height: 365 },
    };

    const voc = solveCircuit(netlist).nodeVoltages['a'].re;
    const isc = solveCircuit({
      ...netlist,
      branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    }).branches['__sc'].current.re;
    const testI = -solveCircuit({
      ...netlist,
      branches: [
        ...netlist.branches.map((b) => (b.id === 'vs1' ? { ...b, deactivatedState: 'short' as const } : b)),
        { id: '__tv', label: '1 V', type: 'TEST_V', fromNode: 'a', toNode: '0', value: 1 },
      ],
    }).branches['__tv'].current.re;
    const rth = 1 / testI;
    const pMax = rth > 0 ? (voc * voc) / (4 * rth) : null;
    if (reverseSolve) netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };

    return {
      tier,
      sandboxMode,
      netlist,
      independentSourceIds: ['vs1'],
      dependentSourceIds: [],
      targetBranchId: 'r4',
      targetVarLabel: 'V_oc',
      totalResponse: voc,
      voc,
      isc,
      rth,
      pMax,
      reverseSolve,
      reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: preset.R4, givenText: `Bridge R_Th = ${rth.toFixed(3)} Ω` } : undefined,
    };
  }

  // --------------------------------------------------------------------------
  // 3. ASSIGNMENT 4 BRIDGE (Tier 5 exact A4; Tier 6 adds Vs2 + R6 double-bridge)
  // --------------------------------------------------------------------------
  if (sandboxMode === 'assign4-bridge') {
    const R4 = randChoice([8, 10, 12]);
    const R5 = randChoice([8, 10, 12]);
    const isHonoursT6 = tier >= 6;
    const Vs2 = randChoice([6, 8, 12]);
    const R6 = randChoice([4, 6]);

    const nodes: CircuitNode[] = isHonoursT6
      ? [
          { id: '1', label: 'v₁', varName: 'v1', x: 110, y: 200, showBadge: true, badgeOffset: { dx: -28, dy: 0 } },
          { id: '2', label: 'v₂', varName: 'v2', x: 295, y: 200, showBadge: true },
          { id: '2b', label: '', x: 295, y: 290 },
          { id: 'a', label: 'a', varName: 'v3', x: 520, y: 200, showBadge: true, badgeOffset: { dx: 24, dy: -22 } },
          { id: '0', label: 'b (GND)', x: 520, y: 375, isGround: true },
        ]
      : [
          { id: '1', label: 'v₁', varName: 'v1', x: 110, y: 200, showBadge: true, badgeOffset: { dx: -28, dy: 0 } },
          { id: '2', label: 'v₂', varName: 'v2', x: 300, y: 200, showBadge: true },
          { id: 'a', label: 'v₃ (a)', varName: 'v3', x: 490, y: 200, showBadge: true, badgeOffset: { dx: 28, dy: -22 } },
          { id: '0', label: 'b (GND)', x: 300, y: 345, isGround: true },
        ];

    const branches: CircuitBranch[] = isHonoursT6
      ? [
          {
            id: 'vs1',
            label: 'Vs₁',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: flipVs,
            deactivatedState: 'active',
            waypoints: [{ x: 110, y: 375 }],
            symbolSegmentIndex: 0,
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '2b', value: R2 },
          {
            id: 'vs2',
            label: 'Vs₂',
            type: 'V',
            fromNode: '2b',
            toNode: '0',
            value: Vs2,
            polarityFlipped: randBool(),
            deactivatedState: 'active',
            waypoints: [{ x: 295, y: 375 }],
            symbolSegmentIndex: 0,
          },
          { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: 'a', value: R3 },
          { id: 'r4', label: 'R₄', type: 'R', fromNode: 'a', toNode: '0', value: R4 },
          {
            id: 'r5',
            label: 'R₅',
            type: 'R',
            fromNode: '1',
            toNode: 'a',
            value: R5,
            waypoints: [
              { x: 110, y: 120 },
              { x: 520, y: 120 },
            ],
            symbolSegmentIndex: 1,
          },
          {
            id: 'is1',
            label: 'Is',
            type: 'I',
            fromNode: '1',
            toNode: 'a',
            value: Is,
            currentArrowReversed: revIs,
            deactivatedState: 'active',
            waypoints: [
              { x: 110, y: 40 },
              { x: 520, y: 40 },
            ],
            symbolSegmentIndex: 1,
          },
          {
            id: 'r6',
            label: 'R₆',
            type: 'R',
            fromNode: '2',
            toNode: '0',
            value: R6,
            waypoints: [
              { x: 405, y: 250 },
              { x: 405, y: 375 },
            ],
            symbolSegmentIndex: 1,
          },
        ]
      : [
          {
            id: 'vs1',
            label: 'Vs',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: flipVs,
            deactivatedState: 'active',
            waypoints: [
              { x: 110, y: 200 },
              { x: 110, y: 345 },
            ],
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
          { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: 'a', value: R3 },
          {
            id: 'r4',
            label: 'R₄',
            type: 'R',
            fromNode: 'a',
            toNode: '0',
            value: R4,
            waypoints: [
              { x: 490, y: 200 },
              { x: 490, y: 345 },
            ],
          },
          {
            id: 'r5',
            label: 'R₅',
            type: 'R',
            fromNode: '1',
            toNode: 'a',
            value: R5,
            waypoints: [
              { x: 110, y: 120 },
              { x: 490, y: 120 },
            ],
            symbolSegmentIndex: 1,
          },
          {
            id: 'is1',
            label: 'Is',
            type: 'I',
            fromNode: '1',
            toNode: 'a',
            value: Is,
            currentArrowReversed: revIs,
            deactivatedState: 'active',
            waypoints: [
              { x: 110, y: 40 },
              { x: 490, y: 40 },
            ],
            symbolSegmentIndex: 1,
          },
        ];

    const netlist: CircuitNetlist = {
      id: uid('mod4-a4'),
      title: isHonoursT6
        ? 'Tier 6 — Honours 6-Resistor 3-Source Double Bridge Thévenin'
        : 'Assignment 4 Benchmark · 5-Resistor Bridge Thévenin/Norton',
      mode: 'dc',
      portNodes: ['a', '0'],
      nodes,
      branches,
      viewBox: { width: isHonoursT6 ? 700 : 670, height: isHonoursT6 ? 450 : 420 },
    };

    const voc = solveCircuit(netlist).nodeVoltages['a'].re;
    const isc = solveCircuit({
      ...netlist,
      branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    }).branches['__sc'].current.re;
    const rth = Math.abs(isc) > 1e-9 ? voc / isc : 0;
    const pMax = rth > 0 ? (voc * voc) / (4 * rth) : null;
    const indepIds = isHonoursT6 ? ['vs1', 'vs2', 'is1'] : ['vs1', 'is1'];
    if (reverseSolve) {
      const idxR4 = netlist.branches.findIndex((b) => b.id === 'r4');
      netlist.branches[idxR4] = { ...netlist.branches[idxR4], isUnknown: true, unknownSymbol: 'R_x' };
    }

    return {
      tier,
      sandboxMode,
      netlist,
      independentSourceIds: indepIds,
      dependentSourceIds: [],
      targetBranchId: 'r4',
      targetVarLabel: 'V_oc',
      totalResponse: voc,
      voc,
      isc,
      rth,
      pMax,
      reverseSolve,
      reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R4, givenText: `Measured bridge R_Th = ${rth.toFixed(3)} Ω` } : undefined,
    };
  }

  // --------------------------------------------------------------------------
  // 4. MIDTERM 2016 Q3 & Q2 TOPOLOGIES (Dependent Thévenin)
  // --------------------------------------------------------------------------
  if (sandboxMode === 'midterm16-q3') {
    const rGain = randChoice([4, 6]);
    const netlist: CircuitNetlist = {
      id: uid('mod4-mt16-q3'),
      title: 'MidTerm 2016 Q3 · Dependent CCVS Thévenin & Max Power',
      mode: 'dc',
      portNodes: ['a', '0'],
      nodes: [
        { id: '1', label: 'v₁', x: 100, y: 80 },
        { id: '2', label: 'v₂', varName: 'v2', x: 300, y: 80, showBadge: true },
        { id: 'a', label: 'a', x: 495, y: 80, showBadge: true },
        { id: '0', label: 'b (GND)', x: 495, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs1',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          deactivatedState: 'active',
          waypoints: [{ x: 100, y: 275 }],
          symbolSegmentIndex: 0,
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1, showCurrentArrow: true, currentLabel: 'i_a' },
        {
          id: 'ccvs1',
          label: `${rGain} i_a`,
          type: 'CCVS',
          fromNode: '2',
          toNode: '0',
          value: rGain,
          controlBranchId: 'r1',
          controlVarLabel: 'i_a',
          locked: true,
          waypoints: [{ x: 300, y: 275 }],
          symbolSegmentIndex: 0,
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: 'a', value: R2 },
      ],
      viewBox: { width: 660, height: 345 },
    };

    const voc = solveCircuit(netlist).nodeVoltages['a'].re;
    const isc = solveCircuit({
      ...netlist,
      branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    }).branches['__sc'].current.re;
    const testI = -solveCircuit({
      ...netlist,
      branches: [
        ...netlist.branches.map((b) => (b.id === 'vs1' ? { ...b, deactivatedState: 'short' as const } : b)),
        { id: '__tv', label: '1 V', type: 'TEST_V', fromNode: 'a', toNode: '0', value: 1 },
      ],
    }).branches['__tv'].current.re;
    const rth = 1 / testI;
    const pMax = rth > 0 ? (voc * voc) / (4 * rth) : null;
    if (reverseSolve) netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'R_x' };

    return {
      tier,
      sandboxMode,
      netlist,
      independentSourceIds: ['vs1'],
      dependentSourceIds: ['ccvs1'],
      targetBranchId: 'r2',
      targetVarLabel: 'V_oc',
      totalResponse: voc,
      voc,
      isc,
      rth,
      pMax,
      reverseSolve,
      reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R2, givenText: `Open-circuit V_oc = ${voc.toFixed(2)} V, I_sc = ${isc.toFixed(2)} A` } : undefined,
    };
  }

  if (sandboxMode === 'midterm16-q2') {
    // MidTerm 2016 Q2: Left parallel (R1 || Is up), top floating CCVS (r*i_x) + R2, shunt R3 (i_x down), series R4 to a-b
    const rGain = randChoice([2, 3]);
    const netlist: CircuitNetlist = {
      id: uid('mod4-mt16-q2'),
      title: 'MidTerm 2016 Q2 · Floating CCVS + Norton Thévenin',
      mode: 'dc',
      portNodes: ['a', '0'],
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 205, y: 80, showBadge: true },
        { id: '1m', label: '', x: 325, y: 80 },
        { id: '2', label: 'v₂', varName: 'v2', x: 455, y: 80, showBadge: true },
        { id: 'a', label: 'a', x: 585, y: 80, showBadge: true },
        { id: '0', label: 'b (GND)', x: 585, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'is1',
          label: 'Is',
          type: 'I',
          fromNode: '0',
          toNode: '1',
          value: Is,
          deactivatedState: 'active',
          waypoints: [
            { x: 90, y: 275 },
            { x: 90, y: 80 },
          ],
          symbolSegmentIndex: 1,
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1, waypoints: [{ x: 205, y: 275 }], symbolSegmentIndex: 0 },
        {
          id: 'ccvs1',
          label: `${rGain} i_x`,
          type: 'CCVS',
          fromNode: '1',
          toNode: '1m',
          value: rGain,
          controlBranchId: 'r3',
          controlVarLabel: 'i_x',
          locked: true,
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '1m', toNode: '2', value: R2 },
        {
          id: 'r3',
          label: 'R₃',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: R3,
          showCurrentArrow: true,
          currentLabel: 'i_x',
          waypoints: [{ x: 455, y: 275 }],
          symbolSegmentIndex: 0,
        },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: '2', toNode: 'a', value: 1 },
      ],
      viewBox: { width: 750, height: 345 },
    };

    const voc = solveCircuit(netlist).nodeVoltages['a'].re;
    const isc = solveCircuit({
      ...netlist,
      branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    }).branches['__sc'].current.re;
    const testI = -solveCircuit({
      ...netlist,
      branches: [
        ...netlist.branches.map((b) => (b.id === 'is1' ? { ...b, deactivatedState: 'open' as const } : b)),
        { id: '__tv', label: '1 V', type: 'TEST_V', fromNode: 'a', toNode: '0', value: 1 },
      ],
    }).branches['__tv'].current.re;
    const rth = 1 / testI;
    const pMax = rth > 0 ? (voc * voc) / (4 * rth) : null;
    if (reverseSolve) netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'r i_x', label: 'r i_x' };

    return {
      tier,
      sandboxMode,
      netlist,
      independentSourceIds: ['is1'],
      dependentSourceIds: ['ccvs1'],
      targetBranchId: 'r4',
      targetVarLabel: 'V_oc',
      totalResponse: voc,
      voc,
      isc,
      rth,
      pMax,
      reverseSolve,
      reverseUnknown: reverseSolve ? { symbol: 'r', unit: 'Ω (V/A)', expectedValue: rGain, givenText: `Port Thévenin R_Th = ${rth.toFixed(2)} Ω` } : undefined,
    };
  }

  // --------------------------------------------------------------------------
  // 5. ASSIGNMENT 5 NEGATIVE R_TH & HONOURS DUAL-DEPENDENT ACTIVE BRIDGE
  // --------------------------------------------------------------------------
  if (sandboxMode === 'assign5-neg-rth') {
    const E = randChoice([8, 10, 12]);
    const gain = tier >= 6 ? randChoice([2, 2.5, 3]) : 2;
    const rA = randChoice([10, 14, 16]);
    const rB = randChoice([10, 12, 14]);
    const rC = randChoice([8, 10, 12]);
    const rD = randChoice([6, 8, 10]);
    const isHonoursT6 = tier >= 6;
    const muV = 0.5;

    const nodes: CircuitNode[] = [
      { id: 'a', label: 'v₁ (a)', varName: 'v1', x: 520, y: 70, showBadge: true },
      { id: '3', label: 'v₃', varName: 'v3', x: 240, y: 190, showBadge: true, badgeOffset: { dx: -28, dy: 0 } },
      { id: '2', label: 'v₂', varName: 'v2', x: 520, y: 190, showBadge: true, badgeOffset: { dx: 28, dy: 0 } },
      { id: '0', label: 'b (GND)', x: 520, y: 315, isGround: true },
    ];
    if (isHonoursT6) {
      nodes.push({ id: '1b', label: '', x: 380, y: 190 });
    }

    const branches: CircuitBranch[] = [
      {
        id: 'vccs1',
        label: `${gain} v_a`,
        type: 'VCCS',
        fromNode: '0',
        toNode: 'a',
        value: gain,
        controlNodes: ['2', '0'],
        controlVarLabel: 'v_a',
        locked: true,
        waypoints: [
          { x: 90, y: 315 },
          { x: 90, y: 70 },
        ],
        symbolSegmentIndex: 1,
      },
      {
        id: 'r1',
        label: 'R₁',
        type: 'R',
        fromNode: 'a',
        toNode: '3',
        value: rA,
        waypoints: [{ x: 240, y: 70 }],
        symbolSegmentIndex: 1,
      },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '3',
        toNode: '0',
        value: rB,
        waypoints: [{ x: 240, y: 315 }],
        symbolSegmentIndex: 0,
      },
      ...(isHonoursT6
        ? [
            { id: 'es', label: 'E', type: 'V' as const, fromNode: '3', toNode: '1b', value: E, deactivatedState: 'active' as const },
            {
              id: 'vcvs1',
              label: `${muV} v_a`,
              type: 'VCVS' as const,
              fromNode: '1b',
              toNode: '2',
              value: muV,
              controlNodes: ['2', '0'] as [string, string],
              controlVarLabel: 'v_a',
              locked: true,
            },
          ]
        : [{ id: 'es', label: 'E', type: 'V' as const, fromNode: '3', toNode: '2', value: E, polarityFlipped: false, deactivatedState: 'active' as const }]),
      { id: 'r3', label: 'R₃', type: 'R', fromNode: 'a', toNode: '2', value: rC },
      { id: 'r4', label: 'R₄', type: 'R', fromNode: '2', toNode: '0', value: rD, showVoltageMarkers: true, voltageLabel: 'v_a' },
    ];

    const netlist: CircuitNetlist = {
      id: uid('mod4-a5'),
      title: isHonoursT6
        ? 'Tier 6 — Honours Dual-Dependent (VCCS + VCVS) Active Bridge'
        : 'Assignment 5 Benchmark · Supernode Dependent Thévenin',
      mode: 'dc',
      portNodes: ['a', '0'],
      nodes,
      branches,
      viewBox: { width: 720, height: 390 },
    };

    const voc = solveCircuit(netlist).nodeVoltages['a'].re;
    const isc = solveCircuit({
      ...netlist,
      branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    }).branches['__sc'].current.re;
    const testNet: CircuitNetlist = {
      ...netlist,
      branches: [
        ...netlist.branches.map((b) => (b.id === 'es' ? { ...b, deactivatedState: 'short' as const } : b)),
        { id: '__ti', label: '1A', type: 'TEST_I', fromNode: '0', toNode: 'a', value: 1 },
      ],
    };
    const rth = solveCircuit(testNet).nodeVoltages['a'].re;
    const pMax = rth > 0 ? (voc * voc) / (4 * rth) : null;
    if (reverseSolve) netlist.branches[0] = { ...netlist.branches[0], isUnknown: true, unknownSymbol: 'g v_a', label: 'g v_a' };

    return {
      tier,
      sandboxMode,
      netlist,
      independentSourceIds: ['es'],
      dependentSourceIds: isHonoursT6 ? ['vccs1', 'vcvs1'] : ['vccs1'],
      targetBranchId: 'r4',
      targetVarLabel: 'V_oc',
      totalResponse: voc,
      voc,
      isc,
      rth,
      pMax,
      reverseSolve,
      reverseUnknown: reverseSolve ? { symbol: 'g', unit: 'S (A/V)', expectedValue: gain, givenText: `Measured port resistance R_Th = ${rth.toFixed(3)} Ω` } : undefined,
    };
  }

  // --------------------------------------------------------------------------
  // 6. STANDARD THÉVENIN INDEP (Tiers 1–3) vs. THÉVENIN DEP (Tiers 1 & 4)
  // --------------------------------------------------------------------------
  if (sandboxMode === 'thevenin-indep') {
    if (tier === 1) {
      // Tier 1: Minimal 3-element divider Thévenin (Vs, R1, R2)
      const netlist: CircuitNetlist = {
        id: uid('mod4-th-t1'),
        title: 'Tier 1 — Minimal 3-Element Thévenin Divider',
        mode: 'dc',
        portNodes: ['a', '0'],
        nodes: [
          { id: '1', label: 'v₁', x: 100, y: 80 },
          { id: 'a', label: 'a', x: 350, y: 80, showBadge: true },
          { id: '0', label: 'b (GND)', x: 350, y: 275, isGround: true },
        ],
        branches: [
          {
            id: 'vs1',
            label: 'Vs',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            deactivatedState: 'active',
            waypoints: [
              { x: 100, y: 80 },
              { x: 100, y: 275 },
            ],
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: 'a', value: R1 },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: 'a', toNode: '0', value: R2 },
        ],
        viewBox: { width: 515, height: 345 },
      };
      const voc = solveCircuit(netlist).nodeVoltages['a'].re;
      const isc = solveCircuit({
        ...netlist,
        branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
      }).branches['__sc'].current.re;
      const rth = (R1 * R2) / (R1 + R2);
      const pMax = (voc * voc) / (4 * rth);
      if (reverseSolve) netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        sandboxMode,
        netlist,
        independentSourceIds: ['vs1'],
        dependentSourceIds: [],
        targetBranchId: 'r2',
        targetVarLabel: 'V_oc',
        totalResponse: voc,
        voc,
        isc,
        rth,
        pMax,
        reverseSolve,
        reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R2, givenText: `Port R_Th = ${rth.toFixed(2)} Ω` } : undefined,
      };
    }

    if (tier === 3) {
      // Tier 3: Moved-source Pi/T network (Is on left, series Vs+R3 in middle, R4 at port)
      const netlist: CircuitNetlist = {
        id: uid('mod4-th-t3'),
        title: 'Tier 3 — Norton-Left + Interior-Branch Vs Thévenin',
        mode: 'dc',
        portNodes: ['a', '0'],
        nodes: [
          { id: '1', label: 'v₁', varName: 'v1', x: 210, y: 80, showBadge: true },
          { id: '2', label: 'v₂', varName: 'v2', x: 375, y: 80, showBadge: true },
          { id: '2b', label: '', x: 375, y: 190 },
          { id: 'a', label: 'a', x: 540, y: 80, showBadge: true },
          { id: '0', label: 'b (GND)', x: 540, y: 310, isGround: true },
        ],
        branches: [
          {
            id: 'is1',
            label: 'Is',
            type: 'I',
            fromNode: '0',
            toNode: '1',
            value: Is,
            currentArrowReversed: revIs,
            deactivatedState: 'active',
            waypoints: [
              { x: 90, y: 310 },
              { x: 90, y: 80 },
            ],
            symbolSegmentIndex: 1,
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1, waypoints: [{ x: 210, y: 310 }], symbolSegmentIndex: 0 },
          { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '2', value: R2 },
          { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '2b', value: R3 },
          {
            id: 'vs1',
            label: 'Vs',
            type: 'V',
            fromNode: '2b',
            toNode: '0',
            value: Vs,
            polarityFlipped: flipVs,
            deactivatedState: 'active',
            waypoints: [{ x: 375, y: 310 }],
            symbolSegmentIndex: 0,
          },
          { id: 'r4', label: 'R₄', type: 'R', fromNode: '2', toNode: 'a', value: R1 },
        ],
        viewBox: { width: 705, height: 380 },
      };
      const voc = solveCircuit(netlist).nodeVoltages['a'].re;
      const isc = solveCircuit({
        ...netlist,
        branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
      }).branches['__sc'].current.re;
      const testI = -solveCircuit({
        ...netlist,
        branches: [
          ...netlist.branches.map((b) =>
            b.id === 'vs1' ? { ...b, deactivatedState: 'short' as const } : b.id === 'is1' ? { ...b, deactivatedState: 'open' as const } : b,
          ),
          { id: '__tv', label: '1 V', type: 'TEST_V', fromNode: 'a', toNode: '0', value: 1 },
        ],
      }).branches['__tv'].current.re;
      const rth = 1 / testI;
      const pMax = (voc * voc) / (4 * Math.abs(rth));
      if (reverseSolve) netlist.branches[5] = { ...netlist.branches[5], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        sandboxMode,
        netlist,
        independentSourceIds: ['is1', 'vs1'],
        dependentSourceIds: [],
        targetBranchId: 'r4',
        targetVarLabel: 'V_oc',
        totalResponse: voc,
        voc,
        isc,
        rth,
        pMax,
        reverseSolve,
        reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R1, givenText: `Port R_Th = ${rth.toFixed(2)} Ω` } : undefined,
      };
    }

    // Tier 2 (or direct chip selection): Dual-source ladder (Vs1, R1, R2, Is1, R3)
    const netlist: CircuitNetlist = {
      id: uid('mod4-thev-ind'),
      title: 'Thévenin / Norton Dual-Source Ladder',
      mode: 'dc',
      portNodes: ['a', '0'],
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 220, y: 80, showBadge: true },
        { id: 'a', label: 'a', x: 530, y: 80, showBadge: true },
        { id: '0', label: 'b (GND)', x: 530, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs1',
          label: 'Vs₁',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          polarityFlipped: flipVs,
          deactivatedState: 'active',
          waypoints: [
            { x: 90, y: 80 },
            { x: 90, y: 275 },
          ],
          symbolSegmentIndex: 1,
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: 'a', value: R1, waypoints: [{ x: 390, y: 80 }], symbolSegmentIndex: 0 },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: R2,
          waypoints: [{ x: 220, y: 275 }],
          symbolSegmentIndex: 0,
        },
        {
          id: 'is1',
          label: 'Is₁',
          type: 'I',
          fromNode: '0',
          toNode: 'a',
          value: Is,
          currentArrowReversed: revIs,
          deactivatedState: 'active',
          waypoints: [
            { x: 390, y: 275 },
            { x: 390, y: 80 },
          ],
          symbolSegmentIndex: 1,
        },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: 'a', toNode: '0', value: R3 },
      ],
      viewBox: { width: 690, height: 345 },
    };

    const voc = solveCircuit(netlist).nodeVoltages['a'].re;
    const isc = solveCircuit({
      ...netlist,
      branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    }).branches['__sc'].current.re;
    const testI = -solveCircuit({
      ...netlist,
      branches: [
        ...netlist.branches.map((b) =>
          b.id === 'vs1' ? { ...b, deactivatedState: 'short' as const } : b.id === 'is1' ? { ...b, deactivatedState: 'open' as const } : b,
        ),
        { id: '__tv', label: '1 V', type: 'TEST_V', fromNode: 'a', toNode: '0', value: 1 },
      ],
    }).branches['__tv'].current.re;
    const rth = 1 / testI;
    const pMax = (voc * voc) / (4 * Math.abs(rth));
    if (reverseSolve) netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };

    return {
      tier,
      sandboxMode,
      netlist,
      independentSourceIds: ['vs1', 'is1'],
      dependentSourceIds: [],
      targetBranchId: 'r3',
      targetVarLabel: 'V_oc',
      totalResponse: voc,
      voc,
      isc,
      rth,
      pMax,
      reverseSolve,
      reverseUnknown: reverseSolve ? { symbol: 'R_x', unit: 'Ω', expectedValue: R3, givenText: `Measured R_Th = ${rth.toFixed(2)} Ω` } : undefined,
    };
  }

  // 'thevenin-dep': Tier 1 minimal 4-elem VCCS; Tier 4 dual-indep + VCVS coupled ladder!
  if (tier >= 4) {
    const k = randChoice([1.5, 2]);
    const netlist: CircuitNetlist = {
      id: uid('mod4-th-dep4'),
      title: 'Tier 4 — Multi-Source + Dependent VCVS Coupled Ladder Thévenin',
      mode: 'dc',
      portNodes: ['a', '0'],
      nodes: [
        { id: 's', label: '', x: 95, y: 80 },
        { id: '1', label: 'v₁', varName: 'v1', x: 240, y: 80, showBadge: true },
        { id: '2', label: '', x: 400, y: 80 },
        { id: 'a', label: 'a', x: 560, y: 80, showBadge: true },
        { id: '0', label: 'b (GND)', x: 560, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs1',
          label: 'Vs',
          type: 'V',
          fromNode: 's',
          toNode: '0',
          value: Vs,
          polarityFlipped: flipVs,
          deactivatedState: 'active',
          waypoints: [{ x: 95, y: 275 }],
          symbolSegmentIndex: 0,
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: 's', toNode: '1', value: R1, showVoltageMarkers: true, voltageLabel: 'v_x' },
        {
          id: 'is1',
          label: 'Is',
          type: 'I',
          fromNode: '0',
          toNode: '1',
          value: Is,
          currentArrowReversed: revIs,
          deactivatedState: 'active',
          waypoints: [{ x: 240, y: 275 }],
          symbolSegmentIndex: 1,
        },
        {
          id: 'vcvs1',
          label: `${k} v_x`,
          type: 'VCVS',
          fromNode: '1',
          toNode: '2',
          value: k,
          controlNodes: ['s', '1'],
          controlVarLabel: 'v_x',
          locked: true,
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: 'a', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: 'a', toNode: '0', value: R3 },
      ],
      viewBox: { width: 725, height: 345 },
    };
    const voc = solveCircuit(netlist).nodeVoltages['a'].re;
    const isc = solveCircuit({
      ...netlist,
      branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    }).branches['__sc'].current.re;
    const testI = -solveCircuit({
      ...netlist,
      branches: [
        ...netlist.branches.map((b) =>
          b.id === 'vs1' ? { ...b, deactivatedState: 'short' as const } : b.id === 'is1' ? { ...b, deactivatedState: 'open' as const } : b,
        ),
        { id: '__tv', label: '1 V', type: 'TEST_V', fromNode: 'a', toNode: '0', value: 1 },
      ],
    }).branches['__tv'].current.re;
    const rth = 1 / testI;
    const pMax = rth > 0 ? (voc * voc) / (4 * rth) : null;
    if (reverseSolve) netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'k v_x', label: 'k v_x' };
    return {
      tier,
      sandboxMode,
      netlist,
      independentSourceIds: ['vs1', 'is1'],
      dependentSourceIds: ['vcvs1'],
      targetBranchId: 'r3',
      targetVarLabel: 'V_oc',
      totalResponse: voc,
      voc,
      isc,
      rth,
      pMax,
      reverseSolve,
      reverseUnknown: reverseSolve ? { symbol: 'k', unit: 'V/V', expectedValue: k, givenText: `Open-circuit V_oc = ${voc.toFixed(2)} V` } : undefined,
    };
  }

  // Default simple Dependent Test-Source Thévenin
  const g = randChoice([0.25, 0.5, 1]);
  const netlist: CircuitNetlist = {
    id: uid('mod4-thev-dep'),
    title: 'Thévenin with Dependent VCCS (1V / 1A Test Method)',
    mode: 'dc',
    portNodes: ['a', '0'],
    nodes: [
      { id: '1', label: 'v₁', varName: 'v1', x: 100, y: 80, showBadge: true },
      { id: 'a', label: 'a', x: 480, y: 80, showBadge: true },
      { id: '0', label: 'b (GND)', x: 480, y: 275, isGround: true },
    ],
    branches: [
      {
        id: 'vs1',
        label: 'Vs₁',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: flipVs,
        deactivatedState: 'active',
        waypoints: [{ x: 100, y: 275 }],
        symbolSegmentIndex: 0,
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: 'a', value: R1, showVoltageMarkers: true, voltageLabel: 'v_x', waypoints: [{ x: 310, y: 80 }], symbolSegmentIndex: 0 },
      {
        id: 'vccs1',
        label: `${g} v_x`,
        type: 'VCCS',
        fromNode: '0',
        toNode: 'a',
        value: g,
        controlNodes: ['1', 'a'],
        controlVarLabel: 'v_x',
        locked: true,
        waypoints: [
          { x: 310, y: 275 },
          { x: 310, y: 80 },
        ],
        symbolSegmentIndex: 1,
      },
      { id: 'r2', label: 'R₂', type: 'R', fromNode: 'a', toNode: '0', value: R2 },
    ],
    viewBox: { width: 650, height: 345 },
  };

  const voc = solveCircuit(netlist).nodeVoltages['a'].re;
  const isc = solveCircuit({
    ...netlist,
    branches: [...netlist.branches, { id: '__sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
  }).branches['__sc'].current.re;
  const testI = -solveCircuit({
    ...netlist,
    branches: [
      ...netlist.branches.map((b) => (b.id === 'vs1' ? { ...b, deactivatedState: 'short' as const } : b)),
      { id: '__tv', label: '1 V', type: 'TEST_V', fromNode: 'a', toNode: '0', value: 1 },
    ],
  }).branches['__tv'].current.re;
  const rth = 1 / testI;
  const pMax = rth > 0 ? (voc * voc) / (4 * rth) : null;
  if (reverseSolve) netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'g v_x', label: 'g v_x' };

  return {
    tier,
    sandboxMode,
    netlist,
    independentSourceIds: ['vs1'],
    dependentSourceIds: ['vccs1'],
    targetBranchId: 'r2',
    targetVarLabel: 'V_oc',
    totalResponse: voc,
    voc,
    isc,
    rth,
    pMax,
    reverseSolve,
    reverseUnknown: reverseSolve ? { symbol: 'g', unit: 'S (A/V)', expectedValue: g, givenText: `Measured port resistance R_Th = ${rth.toFixed(2)} Ω` } : undefined,
  };
}
