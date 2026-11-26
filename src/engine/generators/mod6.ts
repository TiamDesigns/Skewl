import type { CircuitBranch, CircuitNetlist, CircuitNode, DifficultyTier } from '../types';
import { solveCircuit } from '../solver';
import { randChoice } from './helpers';
import type { Mod5Stage } from './mod5';

// ============================================================================
// MODULE 6: First-Order Complete Transient Response (RC & RL, Tiers 1–6)
// ============================================================================

export interface Mod6TransientProblem {
  tier: DifficultyTier;
  kind: 'RC' | 'RL' | 'assign8-supernode-rc';
  Vs1: number;
  Vs2: number;
  R1: number;
  R2: number;
  storageVal: number;
  storageDisplay: string;
  switchAction: 'opens' | 'closes';
  x0Minus: number;
  x0Plus: number;
  xInf: number;
  rTh: number;
  tau: number;
  w0J: number;
  wInfJ: number;
  varName: 'v_C(t)' | 'i_L(t)';
  unit: 'V' | 'A';
  reverseSolve: boolean;
  reverseTimeT1: number;
  reverseValAtT1: number;
  buildNetlistForStage: (stage: Mod5Stage) => CircuitNetlist;
}

export function generateMod6TransientProblem(
  kindOverride?: 'RC' | 'RL',
  reverseSolve = false,
  tier: DifficultyTier = 3,
): Mod6TransientProblem {
  // --------------------------------------------------------------------------
  // RC TIERS 5–6: Assignment 8 Benchmark (Tier 5 exact) + Bridged Supernode (Tier 6)
  // --------------------------------------------------------------------------
  if (tier >= 5 && (!kindOverride || kindOverride === 'RC')) {
    const isT6 = tier >= 6;
    const Es = tier === 5 ? 10 : randChoice([10, 12, 16]);
    const Is = tier === 5 ? 0.01 : randChoice([0.01, 0.02]);
    const R1 = 1000;
    const R2 = 1000;
    const R3 = 4000;
    const R4 = 4000;
    const R5 = 4000;
    const Rb = 2000;
    const mu = tier === 5 ? 2 : randChoice([1.5, 2]);
    const C = 0.001;

    const buildA8Stage = (stage: Mod5Stage): CircuitNetlist => {
      const swClosed = stage !== 't0-minus';
      const morphDC = stage === 't0-minus' || stage === 't-inf';

      const nodes: CircuitNode[] = [
        { id: '2', label: 'v₂', varName: 'v2', x: 100, y: 70, showBadge: true },
        { id: '1', label: 'v₁', varName: 'v1', x: 100, y: 195, showBadge: true, badgeOffset: { dx: -26, dy: 0 } },
        { id: '3', label: 'v₃', varName: 'v3', x: 360, y: 70, showBadge: true },
        { id: '4', label: 'v₄', varName: 'v4', x: 360, y: 195, showBadge: true, badgeOffset: { dx: 26, dy: 0 } },
        { id: '5', label: 'v₅', varName: 'v5', x: 540, y: 195, showBadge: true, badgeOffset: { dx: -26, dy: 0 } },
        { id: '0', label: 'GND', x: 360, y: 330, isGround: true },
      ];

      const branches: CircuitBranch[] = [
        {
          id: 'r1',
          label: 'R₁ (1kΩ)',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: R1,
          customValueText: '1 kΩ',
          waypoints: [{ x: 100, y: 330 }],
          symbolSegmentIndex: 0,
        },
        { id: 'es', label: 'Es', type: 'V', fromNode: '2', toNode: '1', value: Es },
        {
          id: 'r2',
          label: 'R₂ (1kΩ)',
          type: 'R',
          fromNode: '2',
          toNode: '3',
          value: R2,
          customValueText: '1 kΩ',
          showVoltageMarkers: true,
          voltageLabel: 'v_γ',
        },
        {
          id: 'vccs',
          label: `${mu} v_γ`,
          type: 'VCCS',
          fromNode: '4',
          toNode: '3',
          value: mu,
          controlNodes: ['2', '3'],
          controlVarLabel: 'v_γ',
        },
        {
          id: 'r3',
          label: 'R₃ (4kΩ)',
          type: 'R',
          fromNode: '4',
          toNode: '0',
          value: R3,
          customValueText: '4 kΩ',
          waypoints: [
            { x: 240, y: 195 },
            { x: 240, y: 330 },
          ],
          symbolSegmentIndex: 1,
        },
        {
          id: 'c1',
          label: reverseSolve ? 'C_x' : 'C (1mF)',
          type: 'C',
          fromNode: '4',
          toNode: '0',
          value: C,
          customValueText: reverseSolve ? 'C_x = ?' : '1 mF',
          transientMode: morphDC ? 'open-cap' : 'normal',
          showVoltageMarkers: true,
          voltageLabel: 'v_C',
        },
        {
          id: 'r4',
          label: 'R₄ (4kΩ)',
          type: 'R',
          fromNode: '3',
          toNode: '5',
          value: R4,
          customValueText: '4 kΩ',
          waypoints: [{ x: 540, y: 70 }],
          symbolSegmentIndex: 1,
        },
        {
          id: 'is',
          label: `${Is * 1000} mA`,
          type: 'I',
          fromNode: '5',
          toNode: '3',
          value: Is,
          customValueText: '',
          waypoints: [
            { x: 680, y: 195 },
            { x: 680, y: 70 },
          ],
          symbolSegmentIndex: 1,
        },
        {
          id: 'sw',
          label: 't=0 (closes)',
          type: 'SWITCH',
          fromNode: '5',
          toNode: '0',
          value: 0,
          switchState: swClosed ? 'closed' : 'open',
          waypoints: [{ x: 540, y: 330 }],
          symbolSegmentIndex: 0,
        },
        {
          id: 'r5',
          label: 'R₅ (4kΩ)',
          type: 'R',
          fromNode: '5',
          toNode: '0',
          value: R5,
          customValueText: '4 kΩ',
          waypoints: [
            { x: 680, y: 195 },
            { x: 680, y: 330 },
          ],
          symbolSegmentIndex: 1,
        },
      ];

      if (isT6) {
        // Tier 6 Honours addition: bridging resistor Rb coupling node 4 (C) to node 5!
        branches.push({
          id: 'rb',
          label: 'R_b (2kΩ)',
          type: 'R',
          fromNode: '4',
          toNode: '5',
          value: Rb,
          customValueText: '2 kΩ',
        });
      }

      return {
        id: `mod6-a8-${stage}`,
        title: isT6
          ? `Tier 6 — Honours Bridged Assignment-8 RC (${stage})`
          : `Assignment 8 Benchmark · Supernode + VCCS RC Complete Response (${stage})`,
        mode: 'dc',
        nodes,
        branches,
        viewBox: { width: 780, height: 400 },
      };
    };

    const x0Minus = solveCircuit(buildA8Stage('t0-minus')).nodeVoltages['4'].re;
    const xInf = solveCircuit(buildA8Stage('t-inf')).nodeVoltages['4'].re;

    const rthNet: CircuitNetlist = {
      ...buildA8Stage('t-inf'),
      branches: [
        ...buildA8Stage('t-inf')
          .branches.filter((b) => b.id !== 'c1')
          .map((b) =>
            b.id === 'es'
              ? { ...b, deactivatedState: 'short' as const }
              : b.id === 'is'
                ? { ...b, deactivatedState: 'open' as const }
                : b,
          ),
        { id: '__ti', label: '1A', type: 'TEST_I', fromNode: '0', toNode: '4', value: 1 },
      ],
    };
    const rTh = Math.abs(solveCircuit(rthNet).nodeVoltages['4'].re);
    const tau = rTh * C;
    const w0J = 0.5 * C * x0Minus * x0Minus;
    const wInfJ = 0.5 * C * xInf * xInf;
    const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
    const reverseValAtT1 = xInf + (x0Minus - xInf) * Math.exp(-reverseTimeT1 / tau);

    return {
      tier,
      kind: 'assign8-supernode-rc',
      Vs1: Es,
      Vs2: Is * R4,
      R1,
      R2,
      storageVal: C,
      storageDisplay: '1 mF',
      switchAction: 'closes',
      x0Minus,
      x0Plus: x0Minus,
      xInf,
      rTh,
      tau,
      w0J,
      wInfJ,
      varName: 'v_C(t)',
      unit: 'V',
      reverseSolve,
      reverseTimeT1,
      reverseValAtT1,
      buildNetlistForStage: buildA8Stage,
    };
  }

  const kind = kindOverride ?? randChoice<'RC' | 'RL'>(['RC', 'RL']);
  const Vs1 = randChoice([12, 18, 24, 30]);
  const Vs2 = randChoice([6, 8, 10]);
  const Is = randChoice([3, 4, 6]);
  const R1 = randChoice([4, 6, 8, 10]);
  const R2 = randChoice([4, 6, 8, 12]);
  const R3 = randChoice([4, 6, 8]);

  // --------------------------------------------------------------------------
  // RL TIERS 5 & 6 (Final Exam 2024 Q3 + Honours Dual-Source CCVS RL!)
  // --------------------------------------------------------------------------
  if (kind === 'RL' && tier >= 5) {
    const isT6 = tier >= 6;
    // Final Exam 2024 Q3 values (scaled L=4H or 6H so tau >= 0.45 s for clean numerical verification)
    const R_a = tier === 5 ? 3 : randChoice([3, 4]);
    const R_b = tier === 5 ? 9 : randChoice([6, 9]);
    const R_c = tier === 5 ? 4.5 : randChoice([4, 6]);
    const R_4 = 100;
    const R_5 = 200;
    const mu = tier === 5 ? 50 : randChoice([40, 50]);
    const Lval = randChoice([4, 6, 8]);
    const switchAction: 'opens' | 'closes' = isT6 ? 'opens' : 'closes';

    const buildRL56 = (stage: Mod5Stage): CircuitNetlist => {
      const swClosed = stage === 't0-minus' ? switchAction === 'opens' : switchAction === 'closes';
      const morphDC = stage === 't0-minus' || stage === 't-inf';

      const nodes: CircuitNode[] = [
        { id: '1', label: 'a', x: 90, y: 80 },
        { id: '1b', label: '', x: 205, y: 80 },
        { id: '2', label: 'v₂', varName: 'v2', x: 320, y: 80, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 465, y: 80, showBadge: true },
        { id: '4', label: 'v₄', varName: 'v4', x: 635, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 465, y: 280, isGround: true },
      ];
      if (isT6) nodes.push({ id: '4b', label: '', x: 760, y: 80 });

      const branches: CircuitBranch[] = [
        {
          id: 'vs1',
          label: 'Vs₁',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs1,
          waypoints: [
            { x: 90, y: 80 },
            { x: 90, y: 280 },
          ],
        },
        {
          id: 'sw',
          label: switchAction === 'closes' ? 't=0 (closes)' : 't=0 (opens)',
          type: 'SWITCH',
          fromNode: '1',
          toNode: '1b',
          value: 0,
          switchState: swClosed ? 'closed' : 'open',
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1b', toNode: '2', value: R_a },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R_b },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R_c },
        {
          id: 'elem',
          label: reverseSolve && stage !== 't0-minus' ? 'L_x' : 'L',
          type: 'L',
          fromNode: '3',
          toNode: '0',
          value: Lval,
          customValueText: reverseSolve ? 'L_x = ?' : `${Lval} H`,
          transientMode: morphDC ? 'short-ind' : 'normal',
          showCurrentArrow: true,
          currentLabel: 'i_L',
        },
        {
          id: 'ccvs',
          label: `${mu} i_a`,
          type: 'CCVS',
          fromNode: '3',
          toNode: '4',
          value: mu,
          controlBranchId: 'r4',
          controlVarLabel: 'i_a',
        },
        {
          id: 'r4',
          label: 'R₄',
          type: 'R',
          fromNode: '4',
          toNode: '0',
          value: R_4,
          showCurrentArrow: true,
          currentLabel: 'i_a',
        },
        isT6
          ? { id: 'r5', label: 'R₅', type: 'R', fromNode: '4', toNode: '4b', value: R_5 }
          : {
              id: 'r5',
              label: 'R₅',
              type: 'R',
              fromNode: '4',
              toNode: '0',
              value: R_5,
              waypoints: [
                { x: 760, y: 80 },
                { x: 760, y: 280 },
              ],
            },
      ];
      if (isT6) {
        branches.push({
          id: 'vs2',
          label: 'Vs₂',
          type: 'V',
          fromNode: '4b',
          toNode: '0',
          value: Vs2,
          waypoints: [
            { x: 760, y: 80 },
            { x: 760, y: 280 },
          ],
        });
      }

      return {
        id: `mod6-rl-t${tier}-${stage}`,
        title: isT6
          ? `Tier 6 — Honours Pre-Charged Dual-Source CCVS RL (${stage})`
          : `Tier 5 — Final Exam 2024 Q3 T-Ladder + CCVS RL (${stage})`,
        mode: 'dc',
        nodes,
        branches,
        viewBox: { width: 855, height: 350 },
      };
    };

    const s0m = solveCircuit(buildRL56('t0-minus'));
    const sInf = solveCircuit(buildRL56('t-inf'));
    const x0Minus = s0m.branches['elem'].current.re;
    const x0Plus = x0Minus;
    const xInf = sInf.branches['elem'].current.re;

    const rthNet: CircuitNetlist = {
      ...buildRL56('t-inf'),
      branches: [
        ...buildRL56('t-inf')
          .branches.filter((b) => b.id !== 'elem')
          .map((b) => (b.type === 'V' ? { ...b, deactivatedState: 'short' as const } : b)),
        { id: '__ti', label: '1A', type: 'TEST_I', fromNode: '0', toNode: '3', value: 1 },
      ],
    };
    const rTh = Math.abs(solveCircuit(rthNet).nodeVoltages['3'].re);
    const tau = Lval / rTh;
    const w0J = 0.5 * Lval * x0Plus * x0Plus;
    const wInfJ = 0.5 * Lval * xInf * xInf;
    const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
    const reverseValAtT1 = xInf + (x0Plus - xInf) * Math.exp(-reverseTimeT1 / tau);

    return {
      tier,
      kind: 'RL',
      Vs1,
      Vs2,
      R1: R_a,
      R2: R_b,
      storageVal: Lval,
      storageDisplay: `${Lval} H`,
      switchAction,
      x0Minus,
      x0Plus,
      xInf,
      rTh,
      tau,
      w0J,
      wInfJ,
      varName: 'i_L(t)',
      unit: 'A',
      reverseSolve,
      reverseTimeT1,
      reverseValAtT1,
      buildNetlistForStage: buildRL56,
    };
  }

  // --------------------------------------------------------------------------
  // RC & RL TIERS 1–4 (Each tier genuinely changes circuit structure!)
  // --------------------------------------------------------------------------
  if (kind === 'RC') {
    const C = randChoice([0.3, 0.4, 0.5, 0.8]);
    const cDisplay = `${Math.round(C * 1000)} mF`;

    if (tier === 1) {
      // Tier 1 RC: Minimal single-source RC (Vs1 + opens sw, R1 top, R2 shunt, C shunt)
      const buildRC1 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage === 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod6-rc1-${stage}`,
          title: `Tier 1 — Fundamental Single-Source RC (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'a', x: 90, y: 80 },
            { id: '2', label: 'b', x: 225, y: 80 },
            { id: '3', label: 'c', x: 365, y: 80, showBadge: true },
            { id: '0', label: 'GND', x: 365, y: 270, isGround: true },
          ],
          branches: [
            {
              id: 'vs1',
              label: 'Vs₁',
              type: 'V',
              fromNode: '1',
              toNode: '0',
              value: Vs1,
              waypoints: [
                { x: 90, y: 80 },
                { x: 90, y: 270 },
              ],
            },
            { id: 'sw', label: 't = 0 (opens)', type: 'SWITCH', fromNode: '1', toNode: '2', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '3', value: R1 },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '3', toNode: '0', value: R2 },
            {
              id: 'elem',
              label: reverseSolve && stage !== 't0-minus' ? 'C_x' : 'C',
              type: 'C',
              fromNode: '3',
              toNode: '0',
              value: C,
              customValueText: reverseSolve ? 'C_x = ?' : cDisplay,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C',
              waypoints: [
                { x: 500, y: 80 },
                { x: 500, y: 270 },
              ],
            },
          ],
          viewBox: { width: 595, height: 340 },
        };
      };
      const x0Minus = solveCircuit(buildRC1('t0-minus')).branches['elem'].voltage.re;
      const xInf = solveCircuit(buildRC1('t-inf')).branches['elem'].voltage.re;
      const rTh = R2;
      const tau = rTh * C;
      const w0J = 0.5 * C * x0Minus * x0Minus;
      const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
      return {
        tier,
        kind: 'RC',
        Vs1,
        Vs2: 0,
        R1,
        R2,
        storageVal: C,
        storageDisplay: cDisplay,
        switchAction: 'opens',
        x0Minus,
        x0Plus: x0Minus,
        xInf,
        rTh,
        tau,
        w0J,
        wInfJ: 0,
        varName: 'v_C(t)',
        unit: 'V',
        reverseSolve,
        reverseTimeT1,
        reverseValAtT1: xInf + (x0Minus - xInf) * Math.exp(-reverseTimeT1 / tau),
        buildNetlistForStage: buildRC1,
      };
    }

    if (tier === 3) {
      // Tier 3 RC: Current Source Is + Closing Switch + FLOATING HORIZONTAL Capacitor between v2 & v3!
      const buildRC3 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage !== 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod6-rc3-${stage}`,
          title: `Tier 3 — Floating-Capacitor RC + Current Source (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', x: 200, y: 75 },
            { id: '2', label: 'v₂', varName: 'v2', x: 350, y: 75, showBadge: true },
            { id: '3', label: 'v₃', varName: 'v3', x: 540, y: 75, showBadge: true },
            { id: '0', label: 'GND', x: 350, y: 275, isGround: true },
          ],
          branches: [
            {
              id: 'is',
              label: 'Is',
              type: 'I',
              fromNode: '0',
              toNode: '1',
              value: Is,
              waypoints: [
                { x: 85, y: 275 },
                { x: 85, y: 75 },
              ],
            },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
            { id: 'sw', label: 't=0 (closes)', type: 'SWITCH', fromNode: '1', toNode: '2', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
            {
              id: 'elem',
              label: reverseSolve && stage !== 't0-minus' ? 'C_x' : 'C',
              type: 'C',
              fromNode: '2',
              toNode: '3',
              value: C,
              customValueText: reverseSolve ? 'C_x = ?' : cDisplay,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C',
            },
            {
              id: 'vs2',
              label: 'Vs₂',
              type: 'V',
              fromNode: '3',
              toNode: '0',
              value: Vs2,
              waypoints: [
                { x: 660, y: 75 },
                { x: 660, y: 275 },
              ],
            },
            { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
          ],
          viewBox: { width: 755, height: 345 },
        };
      };
      const x0Minus = solveCircuit(buildRC3('t0-minus')).branches['elem'].voltage.re;
      const xInf = solveCircuit(buildRC3('t-inf')).branches['elem'].voltage.re;
      const rthSolved = solveCircuit({
        ...buildRC3('t-inf'),
        branches: [
          ...buildRC3('t-inf').branches.filter((b) => b.id !== 'elem').map((b) =>
            b.type === 'V' ? { ...b, deactivatedState: 'short' as const } : b.type === 'I' ? { ...b, deactivatedState: 'open' as const } : b,
          ),
          { id: '__ti', label: '1A', type: 'TEST_I', fromNode: '3', toNode: '2', value: 1 },
        ],
      });
      const rTh = Math.abs(rthSolved.nodeVoltages['2'].re - rthSolved.nodeVoltages['3'].re);
      const tau = rTh * C;
      const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
      return {
        tier,
        kind: 'RC',
        Vs1: Is * R1,
        Vs2,
        R1,
        R2,
        storageVal: C,
        storageDisplay: cDisplay,
        switchAction: 'closes',
        x0Minus,
        x0Plus: x0Minus,
        xInf,
        rTh,
        tau,
        w0J: 0.5 * C * x0Minus * x0Minus,
        wInfJ: 0.5 * C * xInf * xInf,
        varName: 'v_C(t)',
        unit: 'V',
        reverseSolve,
        reverseTimeT1,
        reverseValAtT1: xInf + (x0Minus - xInf) * Math.exp(-reverseTimeT1 / tau),
        buildNetlistForStage: buildRC3,
      };
    }

    if (tier === 4) {
      // Tier 4 RC: Dependent VCCS RC Ladder (requires test-source R_Th!)
      const g = randChoice([0.1, 0.2]);
      const buildRC4 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage !== 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod6-rc4-${stage}`,
          title: `Tier 4 — Dependent-VCCS RC Ladder (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', x: 95, y: 80 },
            { id: '2', label: 'v₂', varName: 'v2', x: 260, y: 80, showBadge: true },
            { id: '3', label: 'v₃', varName: 'v3', x: 430, y: 80, showBadge: true },
            { id: '0', label: 'GND', x: 430, y: 275, isGround: true },
          ],
          branches: [
            {
              id: 'vs1',
              label: 'Vs',
              type: 'V',
              fromNode: '1',
              toNode: '0',
              value: Vs1,
              waypoints: [
                { x: 95, y: 80 },
                { x: 95, y: 275 },
              ],
            },
            { id: 'sw', label: 't=0 (closes)', type: 'SWITCH', fromNode: '1', toNode: '2', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '0', value: R1, showVoltageMarkers: true, voltageLabel: 'v_x' },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
            {
              id: 'vccs',
              label: `${g} v_x`,
              type: 'VCCS',
              fromNode: '0',
              toNode: '3',
              value: g,
              controlNodes: ['2', '0'],
              waypoints: [
                { x: 560, y: 275 },
                { x: 560, y: 80 },
              ],
            },
            { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
            {
              id: 'elem',
              label: reverseSolve && stage !== 't0-minus' ? 'C_x' : 'C',
              type: 'C',
              fromNode: '3',
              toNode: '0',
              value: C,
              customValueText: reverseSolve ? 'C_x = ?' : cDisplay,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C',
              waypoints: [
                { x: 690, y: 80 },
                { x: 690, y: 275 },
              ],
            },
          ],
          viewBox: { width: 785, height: 345 },
        };
      };
      const x0Minus = solveCircuit(buildRC4('t0-minus')).branches['elem'].voltage.re;
      const xInf = solveCircuit(buildRC4('t-inf')).branches['elem'].voltage.re;
      const rTh = Math.abs(
        solveCircuit({
          ...buildRC4('t-inf'),
          branches: [
            ...buildRC4('t-inf').branches.filter((b) => b.id !== 'elem').map((b) => (b.type === 'V' ? { ...b, deactivatedState: 'short' as const } : b)),
            { id: '__ti', label: '1A', type: 'TEST_I', fromNode: '0', toNode: '3', value: 1 },
          ],
        }).nodeVoltages['3'].re,
      );
      const tau = rTh * C;
      const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
      return {
        tier,
        kind: 'RC',
        Vs1,
        Vs2: 0,
        R1,
        R2,
        storageVal: C,
        storageDisplay: cDisplay,
        switchAction: 'closes',
        x0Minus,
        x0Plus: x0Minus,
        xInf,
        rTh,
        tau,
        w0J: 0.5 * C * x0Minus * x0Minus,
        wInfJ: 0.5 * C * xInf * xInf,
        varName: 'v_C(t)',
        unit: 'V',
        reverseSolve,
        reverseTimeT1,
        reverseValAtT1: xInf + (x0Minus - xInf) * Math.exp(-reverseTimeT1 / tau),
        buildNetlistForStage: buildRC4,
      };
    }
  } else {
    // RL Tiers 1, 2, 3, 4
    const L = randChoice([6, 8, 12]);
    const lDisplay = `${L} H`;

    if (tier === 1) {
      // Tier 1 RL: Minimal single-source RL (Vs1 + sw, R1, R2, L shunt)
      const buildRL1 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage === 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod6-rl1-${stage}`,
          title: `Tier 1 — Fundamental Single-Source RL (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'a', x: 90, y: 80 },
            { id: '2', label: 'b', x: 225, y: 80 },
            { id: '3', label: 'c', x: 365, y: 80, showBadge: true },
            { id: '0', label: 'GND', x: 365, y: 270, isGround: true },
          ],
          branches: [
            {
              id: 'vs1',
              label: 'Vs₁',
              type: 'V',
              fromNode: '1',
              toNode: '0',
              value: Vs1,
              waypoints: [
                { x: 90, y: 80 },
                { x: 90, y: 270 },
              ],
            },
            { id: 'sw', label: 't = 0 (opens)', type: 'SWITCH', fromNode: '1', toNode: '2', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '3', value: R1 },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '3', toNode: '0', value: R2 },
            {
              id: 'elem',
              label: reverseSolve && stage !== 't0-minus' ? 'L_x' : 'L',
              type: 'L',
              fromNode: '3',
              toNode: '0',
              value: L,
              customValueText: reverseSolve ? 'L_x = ?' : lDisplay,
              transientMode: morphDC ? 'short-ind' : 'normal',
              showCurrentArrow: true,
              currentLabel: 'i_L',
              waypoints: [
                { x: 505, y: 80 },
                { x: 505, y: 270 },
              ],
            },
          ],
          viewBox: { width: 600, height: 340 },
        };
      };
      // Note: if sw opens and R2||L are right: Wait: at t=0-, L is SHORT so i_L(0-) = Vs1/R1, and after opening t>0 R_Th = R2!
      const x0Minus = solveCircuit(buildRL1('t0-minus')).branches['elem'].current.re;
      const xInf = solveCircuit(buildRL1('t-inf')).branches['elem'].current.re;
      const rTh = R2;
      const tau = L / rTh;
      const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
      return {
        tier,
        kind: 'RL',
        Vs1,
        Vs2: 0,
        R1,
        R2,
        storageVal: L,
        storageDisplay: lDisplay,
        switchAction: 'opens',
        x0Minus,
        x0Plus: x0Minus,
        xInf,
        rTh,
        tau,
        w0J: 0.5 * L * x0Minus * x0Minus,
        wInfJ: 0,
        varName: 'i_L(t)',
        unit: 'A',
        reverseSolve,
        reverseTimeT1,
        reverseValAtT1: xInf + (x0Minus - xInf) * Math.exp(-reverseTimeT1 / tau),
        buildNetlistForStage: buildRL1,
      };
    }

    if (tier === 3) {
      // Tier 3 RL: Current-Source Is + Closing Bypass Switch + T-Ladder (R1, R2, R3) + Shunt L
      const L3 = randChoice([6, 8, 10]);
      const buildRL3 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage !== 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod6-rl3-${stage}`,
          title: `Tier 3 — Current-Source T-Ladder RL (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', x: 205, y: 80 },
            { id: '2', label: 'v₂', varName: 'v2', x: 375, y: 80, showBadge: true },
            { id: '3', label: 'v₃', varName: 'v3', x: 545, y: 80, showBadge: true },
            { id: '0', label: 'GND', x: 375, y: 275, isGround: true },
          ],
          branches: [
            {
              id: 'is',
              label: 'Is',
              type: 'I',
              fromNode: '0',
              toNode: '1',
              value: Is,
              waypoints: [
                { x: 90, y: 275 },
                { x: 90, y: 80 },
              ],
            },
            { id: 'sw', label: 't=0 (closes)', type: 'SWITCH', fromNode: '1', toNode: '0', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
            { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R3 },
            {
              id: 'elem',
              label: reverseSolve && stage !== 't0-minus' ? 'L_x' : 'L',
              type: 'L',
              fromNode: '3',
              toNode: '0',
              value: L3,
              customValueText: reverseSolve ? 'L_x = ?' : `${L3} H`,
              transientMode: morphDC ? 'short-ind' : 'normal',
              showCurrentArrow: true,
              currentLabel: 'i_L',
              waypoints: [
                { x: 545, y: 80 },
                { x: 545, y: 275 },
              ],
            },
            // Keep R0 shunt at node 1 so Is has finite voltage at t=0- when sw open!
            {
              id: 'r0',
              label: 'R₀',
              type: 'R',
              fromNode: '1',
              toNode: '0',
              value: R2,
              waypoints: [
                { x: 280, y: 175 },
                { x: 280, y: 275 },
              ],
              symbolSegmentIndex: 1,
            },
          ],
          viewBox: { width: 650, height: 345 },
        };
      };
      const x0Minus = solveCircuit(buildRL3('t0-minus')).branches['elem'].current.re;
      const xInf = solveCircuit(buildRL3('t-inf')).branches['elem'].current.re;
      const rTh = Math.abs(
        solveCircuit({
          ...buildRL3('t-inf'),
          branches: [
            ...buildRL3('t-inf').branches.filter((b) => b.id !== 'elem').map((b) => (b.type === 'I' ? { ...b, deactivatedState: 'open' as const } : b)),
            { id: '__ti', label: '1A', type: 'TEST_I', fromNode: '0', toNode: '3', value: 1 },
          ],
        }).nodeVoltages['3'].re,
      );
      const tau = L3 / rTh;
      const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
      return {
        tier,
        kind: 'RL',
        Vs1: Is * R1,
        Vs2: 0,
        R1,
        R2,
        storageVal: L3,
        storageDisplay: `${L3} H`,
        switchAction: 'closes',
        x0Minus,
        x0Plus: x0Minus,
        xInf,
        rTh,
        tau,
        w0J: 0.5 * L3 * x0Minus * x0Minus,
        wInfJ: 0,
        varName: 'i_L(t)',
        unit: 'A',
        reverseSolve,
        reverseTimeT1,
        reverseValAtT1: xInf + (x0Minus - xInf) * Math.exp(-reverseTimeT1 / tau),
        buildNetlistForStage: buildRL3,
      };
    }

    if (tier === 4) {
      // Tier 4 RL: Dependent VCCS + Series-Parallel RL Ladder (tau >= 0.37s guaranteed)
      const L4 = randChoice([10, 12, 16]);
      const g = randChoice([0.1, 0.2]);
      const buildRL4 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage === 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod6-rl4-${stage}`,
          title: `Tier 4 — Dependent-VCCS RL Ladder (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'a', x: 90, y: 80 },
            { id: '2', label: 'v₂', varName: 'v2', x: 260, y: 80, showBadge: true },
            { id: '3', label: 'v₃', varName: 'v3', x: 430, y: 80, showBadge: true },
            { id: '4', label: 'v₄', x: 615, y: 80 },
            { id: '0', label: 'GND', x: 430, y: 275, isGround: true },
          ],
          branches: [
            {
              id: 'vs1',
              label: 'Vs₁',
              type: 'V',
              fromNode: '1',
              toNode: '0',
              value: Vs1,
              waypoints: [{ x: 90, y: 275 }],
              symbolSegmentIndex: 0,
            },
            { id: 'sw', label: 't=0 (opens)', type: 'SWITCH', fromNode: '1', toNode: '2', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '0', value: R1 },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2, showVoltageMarkers: true, voltageLabel: 'v_x' },
            { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
            {
              id: 'elem',
              label: reverseSolve && stage !== 't0-minus' ? 'L_x' : 'L',
              type: 'L',
              fromNode: '3',
              toNode: '4',
              value: L4,
              customValueText: reverseSolve ? 'L_x = ?' : `${L4} H`,
              transientMode: morphDC ? 'short-ind' : 'normal',
              showCurrentArrow: true,
              currentLabel: 'i_L',
            },
            {
              id: 'vccs',
              label: `${g} v_x`,
              type: 'VCCS',
              fromNode: '0',
              toNode: '4',
              value: g,
              controlNodes: ['2', '3'],
              controlVarLabel: 'v_x',
              waypoints: [
                { x: 615, y: 275 },
                { x: 615, y: 80 },
              ],
              symbolSegmentIndex: 1,
            },
            {
              id: 'r4',
              label: 'R₄',
              type: 'R',
              fromNode: '4',
              toNode: '0',
              value: R2,
              waypoints: [
                { x: 735, y: 80 },
                { x: 735, y: 275 },
              ],
              symbolSegmentIndex: 1,
            },
          ],
          viewBox: { width: 830, height: 345 },
        };
      };
      const x0Minus = solveCircuit(buildRL4('t0-minus')).branches['elem'].current.re;
      const xInf = solveCircuit(buildRL4('t-inf')).branches['elem'].current.re;
      const rthSolved = solveCircuit({
        ...buildRL4('t-inf'),
        branches: [
          ...buildRL4('t-inf').branches.filter((b) => b.id !== 'elem').map((b) => (b.type === 'V' ? { ...b, deactivatedState: 'short' as const } : b)),
          { id: '__ti', label: '1A', type: 'TEST_I', fromNode: '4', toNode: '3', value: 1 },
        ],
      });
      const rTh = Math.abs(rthSolved.nodeVoltages['3'].re - rthSolved.nodeVoltages['4'].re);
      const tau = L4 / rTh;
      const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
      return {
        tier,
        kind: 'RL',
        Vs1,
        Vs2: 0,
        R1,
        R2,
        storageVal: L4,
        storageDisplay: `${L4} H`,
        switchAction: 'opens',
        x0Minus,
        x0Plus: x0Minus,
        xInf,
        rTh,
        tau,
        w0J: 0.5 * L4 * x0Minus * x0Minus,
        wInfJ: 0,
        varName: 'i_L(t)',
        unit: 'A',
        reverseSolve,
        reverseTimeT1,
        reverseValAtT1: xInf + (x0Minus - xInf) * Math.exp(-reverseTimeT1 / tau),
        buildNetlistForStage: buildRL4,
      };
    }
  }

  // Tier 2 Dual-Source RC / RL (original classic 2-source topology)
  const switchAction: 'opens' | 'closes' = randChoice(['closes', 'opens']);
  const storageVal = kind === 'RC' ? randChoice([0.3, 0.4, 0.5, 0.8]) : randChoice([6, 8, 12]);
  const storageDisplay = kind === 'RC' ? `${Math.round(storageVal * 1000)} mF` : `${storageVal} H`;

  const buildNetlistForStage = (stage: Mod5Stage): CircuitNetlist => {
    const swClosed = stage === 't0-minus' ? switchAction === 'opens' : switchAction === 'closes';
    const morphStorage = stage === 't0-minus' || stage === 't-inf';

    return {
      id: `mod6-${kind}-${stage}`,
      title: `Tier ${tier} — Dual-Source ${kind} Complete Response (${stage})`,
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 85, y: 80 },
        { id: '2', label: 'b', x: 225, y: 80 },
        { id: '3', label: 'c', x: 365, y: 80, showBadge: true },
        { id: '4', label: 'd', x: kind === 'RC' ? 650 : 540, y: 80 },
        { id: '0', label: 'GND', x: 365, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'vs1',
          label: 'Vs₁',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs1,
          waypoints: [
            { x: 85, y: 80 },
            { x: 85, y: 270 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        {
          id: 'sw',
          label: switchAction === 'closes' ? 't = 0 (closes)' : 't = 0 (opens)',
          type: 'SWITCH',
          fromNode: '2',
          toNode: '3',
          value: 0,
          switchState: swClosed ? 'closed' : 'open',
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '3', toNode: '0', value: R2 },
        ...(kind === 'RC'
          ? [
              {
                id: 'elem',
                label: reverseSolve && stage !== 't0-minus' ? 'C_x' : 'C',
                type: 'C' as const,
                fromNode: '3',
                toNode: '0',
                value: storageVal,
                customValueText: reverseSolve ? 'C_x = ?' : storageDisplay,
                transientMode: morphStorage ? ('open-cap' as const) : ('normal' as const),
                showVoltageMarkers: true,
                voltageLabel: 'v_C',
                waypoints: [
                  { x: 495, y: 80 },
                  { x: 495, y: 270 },
                ],
              },
              {
                id: 'r3',
                label: 'R₃',
                type: 'R' as const,
                fromNode: '3',
                toNode: '4',
                value: R1,
                waypoints: [{ x: 495, y: 80 }],
                symbolSegmentIndex: 1,
              },
              {
                id: 'vs2',
                label: 'Vs₂',
                type: 'V' as const,
                fromNode: '4',
                toNode: '0',
                value: Vs2,
                waypoints: [
                  { x: 650, y: 80 },
                  { x: 650, y: 270 },
                ],
              },
            ]
          : [
              {
                id: 'elem',
                label: reverseSolve && stage !== 't0-minus' ? 'L_x' : 'L',
                type: 'L' as const,
                fromNode: '3',
                toNode: '4',
                value: storageVal,
                customValueText: reverseSolve ? 'L_x = ?' : storageDisplay,
                transientMode: morphStorage ? ('short-ind' as const) : ('normal' as const),
                showCurrentArrow: true,
                currentLabel: 'i_L',
              },
              {
                id: 'vs2',
                label: 'Vs₂',
                type: 'V' as const,
                fromNode: '4',
                toNode: '0',
                value: Vs2,
                waypoints: [
                  { x: 540, y: 80 },
                  { x: 540, y: 270 },
                ],
              },
            ]),
      ],
      viewBox: { width: kind === 'RC' ? 740 : 630, height: 340 },
    };
  };

  const s0m = solveCircuit(buildNetlistForStage('t0-minus'));
  const sInf = solveCircuit(buildNetlistForStage('t-inf'));
  const x0Minus = kind === 'RC' ? s0m.branches['elem'].voltage.re : s0m.branches['elem'].current.re;
  const x0Plus = x0Minus;
  const xInf = kind === 'RC' ? sInf.branches['elem'].voltage.re : sInf.branches['elem'].current.re;

  const tPlusSwitchClosed = switchAction === 'closes';
  const nInf = buildNetlistForStage('t-inf');
  const rthSolved = solveCircuit({
    id: 'mod6-rth',
    title: 'R_Th calculation',
    mode: 'dc',
    nodes: nInf.nodes,
    branches: [
      ...nInf.branches
        .filter((b) => b.id !== 'elem')
        .map((b) =>
          b.type === 'V'
            ? { ...b, deactivatedState: 'short' as const }
            : b.id === 'sw'
              ? { ...b, switchState: tPlusSwitchClosed ? ('closed' as const) : ('open' as const) }
              : b,
        ),
      {
        id: '__ti',
        label: '1A',
        type: 'TEST_I',
        fromNode: kind === 'RC' ? '0' : '4',
        toNode: '3',
        value: 1,
      },
    ],
  });
  const rTh =
    kind === 'RC'
      ? Math.abs(rthSolved.nodeVoltages['3'].re)
      : Math.abs(rthSolved.nodeVoltages['3'].re - rthSolved.nodeVoltages['4'].re);

  const tau = kind === 'RC' ? rTh * storageVal : storageVal / rTh;
  const w0J = 0.5 * storageVal * x0Plus * x0Plus;
  const wInfJ = 0.5 * storageVal * xInf * xInf;
  const reverseTimeT1 = Number((tau * 0.8).toFixed(2));
  const reverseValAtT1 = xInf + (x0Plus - xInf) * Math.exp(-reverseTimeT1 / tau);

  return {
    tier,
    kind,
    Vs1,
    Vs2,
    R1,
    R2,
    storageVal,
    storageDisplay,
    switchAction,
    x0Minus,
    x0Plus,
    xInf,
    rTh,
    tau,
    w0J,
    wInfJ,
    varName: kind === 'RC' ? 'v_C(t)' : 'i_L(t)',
    unit: kind === 'RC' ? 'V' : 'A',
    reverseSolve,
    reverseTimeT1,
    reverseValAtT1,
    buildNetlistForStage,
  };
}
