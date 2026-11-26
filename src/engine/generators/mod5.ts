import type { CircuitBranch, CircuitNetlist, CircuitNode, DifficultyTier } from '../types';
import { solveCircuit } from '../solver';
import { randBool, randChoice } from './helpers';

// ============================================================================
// MODULE 5: Energy Storage, Switching & Initial Conditions (0-, 0+, inf)
// ============================================================================

export type Mod5Stage = 't0-minus' | 't0-plus' | 't-inf';

export interface Mod5InitCondProblem {
  tier: DifficultyTier;
  kind: 'lc-basic' | 'assign7-multi-storage';
  switchAction?: 'opens' | 'closes';
  Es: number;
  mu: number;
  iL0Minus: number;
  vC10Minus: number;
  vC20Minus: number;
  iR40Plus: number;
  vL0Plus: number;
  iC10Plus: number;
  iaEqInf: number;
  reverseSolve: boolean;
  reversePrompt?: string;
  reverseExpected?: number;
  reverseSymbol?: string;
  reverseUnit?: string;
  buildNetlistForStage: (stage: Mod5Stage) => CircuitNetlist;
}

export function generateMod5InitCondProblem(
  reverseSolve = false,
  tier: DifficultyTier = 3,
  kindOverride?: 'lc-basic' | 'assign7-multi-storage',
): Mod5InitCondProblem {
  const kind: Mod5InitCondProblem['kind'] =
    kindOverride ?? (tier >= 4 ? 'assign7-multi-storage' : 'lc-basic');

  // --------------------------------------------------------------------------
  // SUBJECT 1: SINGLE-PAIR LC SWITCHING (Tiers 1–6 evolving 6 topologies!)
  // --------------------------------------------------------------------------
  if (kind === 'lc-basic') {
    const Vs = randChoice([12, 18, 24]);
    const Is = randChoice([3, 4, 6]);
    const R1 = randChoice([3, 4, 6]);
    const R2 = randChoice([6, 8, 12]);
    const R3 = randChoice([4, 6, 8]);
    const L = randChoice([2, 4, 6]);
    const C = randChoice([0.05, 0.1]);

    if (tier === 1) {
      // Tier 1: Minimal 4-branch single-loop LC (Vs+sw left, R1 top, L||R2 middle, C right)
      const buildStage = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage === 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod5-t1-${stage}`,
          title: `Tier 1 — Minimal LC Switching Loop (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', x: 100, y: 65 },
            { id: '1b', label: '', x: 100, y: 185 },
            { id: '2', label: 'v₂', varName: 'v2', x: 280, y: 65, showBadge: true },
            { id: '0', label: 'GND', x: 280, y: 305, isGround: true },
          ],
          branches: [
            { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '1b', value: Vs },
            { id: 'sw', label: 't=0 (opens)', type: 'SWITCH', fromNode: '1b', toNode: '0', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
            { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '0', value: L, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L', showVoltageMarkers: true, voltageLabel: 'v_L' },
            {
              id: 'r2',
              label: reverseSolve ? 'R_x' : 'R₂',
              type: 'R',
              fromNode: '2',
              toNode: '0',
              value: R2,
              isUnknown: reverseSolve,
              unknownSymbol: 'R_x',
              waypoints: [
                { x: 420, y: 65 },
                { x: 420, y: 305 },
              ],
            },
            {
              id: 'c1',
              label: 'C₁',
              type: 'C',
              fromNode: '2',
              toNode: '0',
              value: C,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C1',
              showCurrentArrow: true,
              currentLabel: 'i_C1',
              waypoints: [
                { x: 560, y: 65 },
                { x: 560, y: 305 },
              ],
            },
          ],
          viewBox: { width: 650, height: 370 },
        };
      };
      // Wait: if L (2->0) is shorted at t=0-, v_C1(0-) = 0! Put R_ser in series with L so v_C1(0-) > 0!
      // Swap R2 in series with L via mid node '2b'! Let's rebuild Tier 1 with mid node '2b':
      const buildT1 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage === 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod5-lc1-${stage}`,
          title: `Tier 1 — Minimal LC Continuity Loop (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', x: 100, y: 65 },
            { id: '1b', label: '', x: 100, y: 185 },
            { id: '2', label: 'v₂', varName: 'v2', x: 290, y: 65, showBadge: true },
            { id: '2b', label: '', x: 290, y: 185 },
            { id: '0', label: 'GND', x: 290, y: 305, isGround: true },
          ],
          branches: [
            { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '1b', value: Vs },
            { id: 'sw', label: 't=0 (opens)', type: 'SWITCH', fromNode: '1b', toNode: '0', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
            { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '2b', value: L, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L', showVoltageMarkers: true, voltageLabel: 'v_L' },
            { id: 'r2', label: reverseSolve ? 'R_x' : 'R₂', type: 'R', fromNode: '2b', toNode: '0', value: R2, isUnknown: reverseSolve, unknownSymbol: 'R_x' },
            {
              id: 'c1',
              label: 'C₁',
              type: 'C',
              fromNode: '2',
              toNode: '0',
              value: C,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C1',
              showCurrentArrow: true,
              currentLabel: 'i_C1',
              waypoints: [
                { x: 460, y: 65 },
                { x: 460, y: 305 },
              ],
            },
          ],
          viewBox: { width: 550, height: 370 },
        };
      };
      void buildStage;
      const s0m = solveCircuit(buildT1('t0-minus'));
      const iL0Minus = s0m.branches['l1'].current.re;
      const vC10Minus = s0m.branches['c1'].voltage.re;
      const s0p = solveCircuit({
        ...buildT1('t0-plus'),
        branches: buildT1('t0-plus').branches.map((b) =>
          b.id === 'c1' ? { ...b, type: 'V', value: vC10Minus, polarityFlipped: false } : b.id === 'l1' ? { ...b, type: 'I', value: iL0Minus, currentArrowReversed: false } : b,
        ),
      });
      return {
        tier,
        kind,
        switchAction: 'opens',
        Es: Vs,
        mu: 0,
        iL0Minus,
        vC10Minus,
        vC20Minus: 0,
        iR40Plus: s0p.branches['r2'].current.re,
        vL0Plus: s0p.branches['l1'].voltage.re,
        iC10Plus: s0p.branches['c1'].current.re,
        iaEqInf: 0,
        reverseSolve,
        reversePrompt: `Pre-switch v_C1(0⁻) = ${vC10Minus.toFixed(3)} V (with i_L(0⁻) = ${iL0Minus.toFixed(3)} A). Solve backward for R_x.`,
        reverseExpected: R2,
        reverseSymbol: 'R_x',
        reverseUnit: 'Ω',
        buildNetlistForStage: buildT1,
      };
    }

    if (tier === 2) {
      // Tier 2 (MidTerm 2024 Q3): Shunt C1 middle + horizontal series L top + right R2
      const flip = randBool(0.4);
      const buildT2 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage === 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod5-lc2-${stage}`,
          title: `Tier 2 — MidTerm 2024 Q3 Topology (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', x: 100, y: 65 },
            { id: '1b', label: '', x: 100, y: 185 },
            { id: '2', label: 'v₂', varName: 'v2', x: 280, y: 65, showBadge: true },
            { id: '3', label: 'v₃', varName: 'v3', x: 480, y: 65, showBadge: true },
            { id: '0', label: 'GND', x: 280, y: 305, isGround: true },
          ],
          branches: [
            { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '1b', value: Vs, polarityFlipped: flip },
            { id: 'sw', label: 't=0 (opens)', type: 'SWITCH', fromNode: '1b', toNode: '0', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
            { id: 'c1', label: 'C₁', type: 'C', fromNode: '2', toNode: '0', value: C, transientMode: morphDC ? 'open-cap' : 'normal', showVoltageMarkers: true, voltageLabel: 'v_C1' },
            { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '3', value: L, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L' },
            {
              id: 'r2',
              label: reverseSolve ? 'R_x' : 'R₂',
              type: 'R',
              fromNode: '3',
              toNode: '0',
              value: R2,
              isUnknown: reverseSolve,
              unknownSymbol: 'R_x',
              waypoints: [
                { x: 480, y: 65 },
                { x: 480, y: 305 },
              ],
            },
          ],
          viewBox: { width: 580, height: 370 },
        };
      };
      const s0m = solveCircuit(buildT2('t0-minus'));
      const iL0Minus = s0m.branches['l1'].current.re;
      const vC10Minus = s0m.branches['c1'].voltage.re;
      const s0p = solveCircuit({
        ...buildT2('t0-plus'),
        branches: buildT2('t0-plus').branches.map((b) =>
          b.id === 'c1' ? { ...b, type: 'V', value: vC10Minus, polarityFlipped: false } : b.id === 'l1' ? { ...b, type: 'I', value: iL0Minus, currentArrowReversed: false } : b,
        ),
      });
      return {
        tier,
        kind,
        switchAction: 'opens',
        Es: Vs,
        mu: 0,
        iL0Minus,
        vC10Minus,
        vC20Minus: 0,
        iR40Plus: s0p.branches['r2'].current.re,
        vL0Plus: s0p.branches['l1'].voltage.re,
        iC10Plus: s0p.branches['c1'].current.re,
        iaEqInf: 0,
        reverseSolve,
        reversePrompt: `Measured initial current i_L(0⁻) = ${iL0Minus.toFixed(3)} A (v_C1(0⁻) = ${vC10Minus.toFixed(3)} V). Solve backward for R_x.`,
        reverseExpected: R2,
        reverseSymbol: 'R_x',
        reverseUnit: 'Ω',
        buildNetlistForStage: buildT2,
      };
    }

    if (tier === 3) {
      // Tier 3: Current-Source Is + CLOSING bypass switch (sw closes node 1 -> 0 at t=0)
      const buildT3 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage !== 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod5-lc3-${stage}`,
          title: `Tier 3 — Current-Source & Closing Bypass Switch (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', varName: 'v1', x: 205, y: 70, showBadge: true },
            { id: '2', label: 'v₂', varName: 'v2', x: 380, y: 70, showBadge: true },
            { id: '3', label: 'v₃', varName: 'v3', x: 555, y: 70, showBadge: true },
            { id: '0', label: 'GND', x: 380, y: 275, isGround: true },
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
                { x: 90, y: 70 },
              ],
            },
            { id: 'sw', label: 't=0 (closes)', type: 'SWITCH', fromNode: '1', toNode: '0', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
            { id: 'c1', label: 'C₁', type: 'C', fromNode: '2', toNode: '0', value: C, transientMode: morphDC ? 'open-cap' : 'normal', showVoltageMarkers: true, voltageLabel: 'v_C1' },
            { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '3', value: L, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L' },
            {
              id: 'r2',
              label: reverseSolve ? 'R_x' : 'R₂',
              type: 'R',
              fromNode: '3',
              toNode: '0',
              value: R2,
              isUnknown: reverseSolve,
              unknownSymbol: 'R_x',
              waypoints: [
                { x: 555, y: 70 },
                { x: 555, y: 275 },
              ],
            },
            {
              id: 'r0',
              label: 'R₀',
              type: 'R',
              fromNode: '1',
              toNode: '0',
              value: R3,
              waypoints: [
                { x: 280, y: 170 },
                { x: 280, y: 275 },
              ],
              symbolSegmentIndex: 1,
            },
          ],
          viewBox: { width: 660, height: 345 },
        };
      };
      const s0m = solveCircuit(buildT3('t0-minus'));
      const iL0Minus = s0m.branches['l1'].current.re;
      const vC10Minus = s0m.branches['c1'].voltage.re;
      const s0p = solveCircuit({
        ...buildT3('t0-plus'),
        branches: buildT3('t0-plus').branches.map((b) =>
          b.id === 'c1' ? { ...b, type: 'V', value: vC10Minus, polarityFlipped: false } : b.id === 'l1' ? { ...b, type: 'I', value: iL0Minus, currentArrowReversed: false } : b,
        ),
      });
      return {
        tier,
        kind,
        switchAction: 'closes',
        Es: Is * R1,
        mu: 0,
        iL0Minus,
        vC10Minus,
        vC20Minus: 0,
        iR40Plus: s0p.branches['r2'].current.re,
        vL0Plus: s0p.branches['l1'].voltage.re,
        iC10Plus: s0p.branches['c1'].current.re,
        iaEqInf: 0,
        reverseSolve,
        reversePrompt: `Pre-switch current i_L(0⁻) = ${iL0Minus.toFixed(3)} A (switch closes at t=0). Solve backward for R_x.`,
        reverseExpected: R2,
        reverseSymbol: 'R_x',
        reverseUnit: 'Ω',
        buildNetlistForStage: buildT3,
      };
    }

    if (tier === 4) {
      // Tier 4 (Final Exam 2024 Q2 Topology): Closing switch couples two initially independent powered halves!
      const buildT4 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage !== 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod5-lc4-${stage}`,
          title: `Tier 4 — Final Exam 2024 Q2 Closing-Switch Coupled LC (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', varName: 'v1', x: 185, y: 70, showBadge: true },
            { id: '1b', label: '', x: 85, y: 195 },
            { id: '2', label: 'v₂', varName: 'v2', x: 360, y: 70, showBadge: true },
            { id: '2b', label: '', x: 495, y: 70 },
            { id: '3', label: 'v₃', varName: 'v3', x: 685, y: 70, showBadge: true },
            { id: '0', label: 'GND', x: 360, y: 310, isGround: true },
          ],
          branches: [
            {
              id: 'r1',
              label: 'R₁',
              type: 'R',
              fromNode: '1',
              toNode: '1b',
              value: R1,
              waypoints: [{ x: 85, y: 70 }],
              symbolSegmentIndex: 1,
            },
            { id: 'vs1', label: 'Vs₁', type: 'V', fromNode: '1b', toNode: '0', value: Vs, waypoints: [{ x: 85, y: 310 }], symbolSegmentIndex: 0 },
            { id: 'c1', label: 'C₁', type: 'C', fromNode: '1', toNode: '0', value: C, transientMode: morphDC ? 'open-cap' : 'normal', showVoltageMarkers: true, voltageLabel: 'v_C1', waypoints: [{ x: 185, y: 310 }], symbolSegmentIndex: 0 },
            { id: 'sw', label: 't=0 (closes)', type: 'SWITCH', fromNode: '1', toNode: '2', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'is2', label: 'Is₂', type: 'I', fromNode: '0', toNode: '2', value: Is },
            { id: 'w2_2b', label: 'Bus', type: 'WIRE', fromNode: '2', toNode: '2b', value: 0 },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '2b', toNode: '0', value: R2, waypoints: [{ x: 495, y: 310 }], symbolSegmentIndex: 0 },
            { id: 'l1', label: 'L', type: 'L', fromNode: '2b', toNode: '3', value: L, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L' },
            {
              id: 'r3',
              label: reverseSolve ? 'R_x' : 'R₃',
              type: 'R',
              fromNode: '3',
              toNode: '0',
              value: R3,
              isUnknown: reverseSolve,
              unknownSymbol: 'R_x',
              waypoints: [
                { x: 685, y: 70 },
                { x: 685, y: 310 },
              ],
            },
          ],
          viewBox: { width: 780, height: 380 },
        };
      };
      const s0m = solveCircuit(buildT4('t0-minus'));
      const iL0Minus = s0m.branches['l1'].current.re;
      const vC10Minus = s0m.branches['c1'].voltage.re;
      const s0p = solveCircuit({
        ...buildT4('t0-plus'),
        branches: buildT4('t0-plus').branches.map((b) =>
          b.id === 'c1' ? { ...b, type: 'V', value: vC10Minus, polarityFlipped: false } : b.id === 'l1' ? { ...b, type: 'I', value: iL0Minus, currentArrowReversed: false } : b,
        ),
      });
      return {
        tier,
        kind,
        switchAction: 'closes',
        Es: Vs,
        mu: 0,
        iL0Minus,
        vC10Minus,
        vC20Minus: 0,
        iR40Plus: s0p.branches['r3'].current.re,
        vL0Plus: s0p.branches['l1'].voltage.re,
        iC10Plus: s0p.branches['c1'].current.re,
        iaEqInf: 0,
        reverseSolve,
        reversePrompt: `Pre-switch decoupled i_L(0⁻) = ${iL0Minus.toFixed(3)} A (switch closes at t=0). Solve backward for R_x (R₃).`,
        reverseExpected: R3,
        reverseSymbol: 'R_x',
        reverseUnit: 'Ω',
        buildNetlistForStage: buildT4,
      };
    }

    if (tier === 5) {
      // Tier 5 (Assignment Benchmark LC): Dual-source + dependent VCCS switching
      const g = randChoice([0.2, 0.25]);
      const Vs2 = randChoice([6, 8, 12]);
      const buildT5 = (stage: Mod5Stage): CircuitNetlist => {
        const swClosed = stage === 't0-minus';
        const morphDC = stage === 't0-minus' || stage === 't-inf';
        return {
          id: `mod5-lc5-${stage}`,
          title: `Tier 5 — Assignment Active VCCS LC Switching (${stage})`,
          mode: 'dc',
          nodes: [
            { id: '1', label: 'v₁', x: 100, y: 65 },
            { id: '1b', label: '', x: 100, y: 185 },
            { id: '2', label: 'v₂', varName: 'v2', x: 270, y: 65, showBadge: true },
            { id: '3', label: 'v₃', varName: 'v3', x: 460, y: 65, showBadge: true },
            { id: '4', label: 'v₄', x: 640, y: 65 },
            { id: '0', label: 'GND', x: 270, y: 305, isGround: true },
          ],
          branches: [
            { id: 'vs1', label: 'Vs₁', type: 'V', fromNode: '1', toNode: '1b', value: Vs },
            { id: 'sw', label: 't=0 (opens)', type: 'SWITCH', fromNode: '1b', toNode: '0', value: 0, switchState: swClosed ? 'closed' : 'open' },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
            { id: 'c1', label: 'C₁', type: 'C', fromNode: '2', toNode: '0', value: C, transientMode: morphDC ? 'open-cap' : 'normal', showVoltageMarkers: true, voltageLabel: 'v_C1' },
            { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '3', value: L, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L' },
            {
              id: 'vccs',
              label: `${g} v_C1`,
              type: 'VCCS',
              fromNode: '3',
              toNode: '0',
              value: g,
              controlNodes: ['2', '0'],
              controlVarLabel: 'v_C1',
              waypoints: [
                { x: 460, y: 65 },
                { x: 460, y: 305 },
              ],
            },
            { id: 'r2', label: reverseSolve ? 'R_x' : 'R₂', type: 'R', fromNode: '3', toNode: '4', value: R2, isUnknown: reverseSolve, unknownSymbol: 'R_x' },
            {
              id: 'vs2',
              label: 'Vs₂',
              type: 'V',
              fromNode: '4',
              toNode: '0',
              value: Vs2,
              waypoints: [
                { x: 640, y: 65 },
                { x: 640, y: 305 },
              ],
            },
          ],
          viewBox: { width: 735, height: 370 },
        };
      };
      const s0m = solveCircuit(buildT5('t0-minus'));
      const iL0Minus = s0m.branches['l1'].current.re;
      const vC10Minus = s0m.branches['c1'].voltage.re;
      const s0p = solveCircuit({
        ...buildT5('t0-plus'),
        branches: buildT5('t0-plus').branches.map((b) =>
          b.id === 'c1' ? { ...b, type: 'V', value: vC10Minus, polarityFlipped: false } : b.id === 'l1' ? { ...b, type: 'I', value: iL0Minus, currentArrowReversed: false } : b,
        ),
      });
      return {
        tier,
        kind,
        switchAction: 'opens',
        Es: Vs,
        mu: g,
        iL0Minus,
        vC10Minus,
        vC20Minus: 0,
        iR40Plus: s0p.branches['r2'].current.re,
        vL0Plus: s0p.branches['l1'].voltage.re,
        iC10Plus: s0p.branches['c1'].current.re,
        iaEqInf: 0,
        reverseSolve,
        reversePrompt: `Pre-switch current is i_L(0⁻) = ${iL0Minus.toFixed(3)} A. Solve backward for R_x (R₂).`,
        reverseExpected: R2,
        reverseSymbol: 'R_x',
        reverseUnit: 'Ω',
        buildNetlistForStage: buildT5,
      };
    }

    // Tier 6 (Honours LC): Bridged floating C1 (2 -> 3) + Dependent CCVS!
    const rDep = randChoice([2, 3]);
    const buildT6 = (stage: Mod5Stage): CircuitNetlist => {
      const swClosed = stage === 't0-minus';
      const morphDC = stage === 't0-minus' || stage === 't-inf';
      return {
        id: `mod5-lc6-${stage}`,
        title: `Tier 6 — Honours Bridged Floating-C + CCVS LC (${stage})`,
        mode: 'dc',
        nodes: [
          { id: '1', label: 'v₁', x: 100, y: 120 },
          { id: '1b', label: '', x: 100, y: 225 },
          { id: '2', label: 'v₂', varName: 'v2', x: 270, y: 120, showBadge: true },
          { id: '3', label: 'v₃', varName: 'v3', x: 470, y: 120, showBadge: true },
          { id: '4', label: 'v₄', x: 640, y: 120 },
          { id: '0', label: 'GND', x: 270, y: 335, isGround: true },
        ],
        branches: [
          { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '1b', value: Vs },
          { id: 'sw', label: 't=0 (opens)', type: 'SWITCH', fromNode: '1b', toNode: '0', value: 0, switchState: swClosed ? 'closed' : 'open' },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '0', value: R3, showCurrentArrow: true, currentLabel: 'i_x' },
          { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '3', value: L, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L' },
          {
            id: 'c1',
            label: 'C₁',
            type: 'C',
            fromNode: '2',
            toNode: '3',
            value: C,
            transientMode: morphDC ? 'open-cap' : 'normal',
            showVoltageMarkers: true,
            voltageLabel: 'v_C1',
            waypoints: [
              { x: 270, y: 40 },
              { x: 470, y: 40 },
            ],
            symbolSegmentIndex: 1,
          },
          { id: 'r2', label: reverseSolve ? 'R_x' : 'R₂', type: 'R', fromNode: '3', toNode: '4', value: R2, isUnknown: reverseSolve, unknownSymbol: 'R_x' },
          {
            id: 'ccvs',
            label: `${rDep} i_x`,
            type: 'CCVS',
            fromNode: '4',
            toNode: '0',
            value: rDep,
            controlBranchId: 'r3',
            controlVarLabel: 'i_x',
            waypoints: [
              { x: 640, y: 120 },
              { x: 640, y: 335 },
            ],
          },
        ],
        viewBox: { width: 740, height: 405 },
      };
    };
    const s0m = solveCircuit(buildT6('t0-minus'));
    const iL0Minus = s0m.branches['l1'].current.re;
    const vC10Minus = s0m.branches['c1'].voltage.re;
    const s0p = solveCircuit({
      ...buildT6('t0-plus'),
      branches: buildT6('t0-plus').branches.map((b) =>
        b.id === 'c1' ? { ...b, type: 'V', value: vC10Minus, polarityFlipped: false } : b.id === 'l1' ? { ...b, type: 'I', value: iL0Minus, currentArrowReversed: false } : b,
      ),
    });
    return {
      tier,
      kind,
      switchAction: 'opens',
      Es: Vs,
      mu: rDep,
      iL0Minus,
      vC10Minus,
      vC20Minus: 0,
      iR40Plus: s0p.branches['r2'].current.re,
      vL0Plus: s0p.branches['l1'].voltage.re,
      iC10Plus: s0p.branches['c1'].current.re,
      iaEqInf: 0,
      reverseSolve,
      reversePrompt: `Pre-switch current i_L(0⁻) = ${iL0Minus.toFixed(3)} A. Solve backward for R_x (R₂).`,
      reverseExpected: R2,
      reverseSymbol: 'R_x',
      reverseUnit: 'Ω',
      buildNetlistForStage: buildT6,
    };
  }

  // --------------------------------------------------------------------------
  // SUBJECT 2: MULTI-STORAGE EQUILIBRIUM (Tiers 1–4 passive/simple; Tier 5 exact Assignment 7; Tier 6 Honours)
  // --------------------------------------------------------------------------
  if (kind === 'assign7-multi-storage' && tier <= 3) {
    const Vs = randChoice([12, 16, 20, 24]);
    const Vs2 = tier === 3 ? randChoice([6, 8, 12]) : 0;
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([4, 6]);
    const R3 = randChoice([4, 8]);
    const R4 = randChoice([6, 8, 12]);
    const isT2Closing = tier === 2;
    const switchAction: 'opens' | 'closes' = isT2Closing ? 'closes' : 'opens';
    const Is = randChoice([3, 4, 6]);

    const buildMultiPassive = (stage: Mod5Stage): CircuitNetlist => {
      const swClosed = stage === 't0-minus' ? switchAction === 'opens' : switchAction === 'closes';
      const morphDC = stage === 't0-minus' || stage === 't-inf';
      const nodes: CircuitNode[] = [
        { id: '1', label: 'v₁', varName: 'v1', x: 185, y: 70, showBadge: true },
        { id: '1b', label: '', x: 95, y: 195 },
        { id: '2', label: 'v₂', varName: 'v2', x: 380, y: 70, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 565, y: 70, showBadge: true },
        { id: '3b', label: '', x: 565, y: 195 },
        { id: '0', label: 'GND', x: 380, y: 315, isGround: true },
      ];
      const branches: CircuitBranch[] = isT2Closing
        ? [
            {
              id: 'is',
              label: 'Is',
              type: 'I',
              fromNode: '0',
              toNode: '1',
              value: Is,
              waypoints: [
                { x: 95, y: 315 },
                { x: 95, y: 70 },
              ],
              symbolSegmentIndex: 1,
            },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1, waypoints: [{ x: 185, y: 315 }], symbolSegmentIndex: 0 },
            {
              id: 'c1',
              label: 'C₁',
              type: 'C',
              fromNode: '1',
              toNode: '0',
              value: 0.05,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C1',
              waypoints: [
                { x: 270, y: 70 },
                { x: 270, y: 315 },
              ],
              symbolSegmentIndex: 1,
            },
            { id: 'sw', label: 't=0 (closes)', type: 'SWITCH', fromNode: '1', toNode: '2', value: 0, switchState: swClosed ? 'closed' : 'open', waypoints: [{ x: 270, y: 70 }], symbolSegmentIndex: 1 },
            { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '0', value: 2, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L', waypoints: [{ x: 380, y: 70 }, { x: 380, y: 195 }], symbolSegmentIndex: 1 },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
            {
              id: 'c2',
              label: 'C₂',
              type: 'C',
              fromNode: '2',
              toNode: '3',
              value: 0.05,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C2',
              waypoints: [
                { x: 380, y: 15 },
                { x: 565, y: 15 },
              ],
              symbolSegmentIndex: 1,
            },
            {
              id: 'r4',
              label: reverseSolve ? 'R_x' : 'R₄',
              type: 'R',
              fromNode: '3',
              toNode: '0',
              value: R4,
              isUnknown: reverseSolve,
              unknownSymbol: 'R_x',
              showCurrentArrow: true,
              currentLabel: 'i_a',
              waypoints: [{ x: 565, y: 315 }],
              symbolSegmentIndex: 0,
            },
            // Add a small shunt R3 at node 2 to keep right side well-conditioned when switch open
            {
              id: 'r3',
              label: 'R₃',
              type: 'R',
              fromNode: '2',
              toNode: '0',
              value: R3,
              waypoints: [
                { x: 465, y: 185 },
                { x: 465, y: 315 },
              ],
              symbolSegmentIndex: 1,
            },
          ]
        : [
            { id: 'vs1', label: 'Vs₁', type: 'V', fromNode: '1', toNode: '1b', value: Vs, waypoints: [{ x: 95, y: 70 }], symbolSegmentIndex: 1 },
            { id: 'sw', label: 't=0 (opens)', type: 'SWITCH', fromNode: '1b', toNode: '0', value: 0, switchState: swClosed ? 'closed' : 'open', waypoints: [{ x: 95, y: 315 }], symbolSegmentIndex: 0 },
            { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
            { id: 'r3', label: 'R₃', type: 'R', fromNode: '1', toNode: '2', value: R3, showCurrentArrow: true, currentLabel: 'i_a' },
            {
              id: 'c1',
              label: 'C₁',
              type: 'C',
              fromNode: '2',
              toNode: '0',
              value: 0.05,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C1',
            },
            { id: 'l1', label: 'L', type: 'L', fromNode: '2', toNode: '3', value: 2, transientMode: morphDC ? 'short-ind' : 'normal', showCurrentArrow: true, currentLabel: 'i_L' },
            { id: 'r2', label: 'R₂', type: 'R', fromNode: '3', toNode: '3b', value: R2 },
            ...(tier === 3
              ? [{ id: 'vs2', label: 'Vs₂', type: 'V' as const, fromNode: '3b', toNode: '0', value: Vs2 }]
              : [{ id: 'w3b', label: 'Wire', type: 'WIRE' as const, fromNode: '3b', toNode: '0', value: 0 }]),
            {
              id: 'c2',
              label: 'C₂',
              type: 'C',
              fromNode: '3',
              toNode: '0',
              value: 0.05,
              transientMode: morphDC ? 'open-cap' : 'normal',
              showVoltageMarkers: true,
              voltageLabel: 'v_C2',
              waypoints: [
                { x: 695, y: 70 },
                { x: 695, y: 315 },
              ],
            },
          ];

      return {
        id: `mod5-ms-t${tier}-${stage}`,
        title: `Tier ${tier} — ${isT2Closing ? 'Closing-Switch Floating-C₂' : tier === 3 ? 'Dual-Source Passive Multi-Storage' : 'Passive 3-Storage (L + C₁ + C₂)'} (${stage})`,
        mode: 'dc',
        nodes,
        branches,
        viewBox: { width: isT2Closing ? 660 : 790, height: 390 },
      };
    };

    const s0m = solveCircuit(buildMultiPassive('t0-minus'));
    const iL0Minus = s0m.branches['l1'].current.re;
    const vC10Minus = s0m.branches['c1'].voltage.re;
    const vC20Minus = s0m.branches['c2'].voltage.re;

    const n0p: CircuitNetlist = {
      ...buildMultiPassive('t0-plus'),
      branches: buildMultiPassive('t0-plus').branches.map((b) => {
        if (b.id === 'l1') return { ...b, type: 'I', value: iL0Minus, currentArrowReversed: false };
        if (b.id === 'c1') return { ...b, type: 'V', value: vC10Minus, polarityFlipped: false };
        if (b.id === 'c2') return { ...b, type: 'V', value: vC20Minus, polarityFlipped: false };
        return b;
      }),
    };
    const s0p = solveCircuit(n0p);
    const iBranchId = isT2Closing ? 'r4' : 'r3';
    const sInf = solveCircuit(buildMultiPassive('t-inf'));

    return {
      tier,
      kind,
      switchAction,
      Es: isT2Closing ? Is : Vs,
      mu: 0,
      iL0Minus,
      vC10Minus,
      vC20Minus,
      iR40Plus: s0p.branches[iBranchId].current.re,
      vL0Plus: s0p.branches['l1'].voltage.re,
      iC10Plus: s0p.branches['c1'].current.re,
      iaEqInf: sInf.branches[iBranchId].current.re,
      reverseSolve,
      reversePrompt: `Pre-switch inductor current is i_L(0⁻) = ${iL0Minus.toFixed(3)} A. Solve backward for R_x.`,
      reverseExpected: isT2Closing ? R4 : R2,
      reverseSymbol: 'R_x',
      reverseUnit: 'Ω',
      buildNetlistForStage: buildMultiPassive,
    };
  }

  // Tier 4 (simpler VCCS multi-storage), Tier 5 (EXACT Assignment 7 benchmark), Tier 6 (Honours extended + Es2!)
  const isT5 = tier === 5;
  const isT4 = tier === 4;
  const isT6 = tier >= 6;
  const Es = isT5 ? 10 : randChoice([10, 12, 16, 20]);
  const Es2 = isT6 ? randChoice([6, 8, 12]) : 0;
  const R1 = 2;
  const R2 = isT5 ? 10 : randChoice([8, 10, 12]);
  const R3 = isT5 ? 8 : randChoice([6, 8, 10]);
  const R4 = isT5 ? 12 : randChoice([8, 12, 16]);
  const mu = isT4 ? 1.5 : isT5 ? 2 : randChoice([2, 2.5]);
  const flipEs = isT6 ? randBool() : false;

  const buildAssign7Stage = (stage: Mod5Stage): CircuitNetlist => {
    const swClosed = stage === 't0-minus';
    const morphDC = stage === 't0-minus' || stage === 't-inf';
    const gndY = isT6 ? 415 : 325;

    const nodes: CircuitNode[] = [
      { id: 'sw_n', label: '', x: 90, y: 70 },
      { id: '1', label: 'v₁', varName: 'v1', x: 230, y: 70, showBadge: true },
      { id: '3', label: 'v₃', varName: 'v3', x: 230, y: 205, showBadge: true, badgeOffset: { dx: -26, dy: 0 } },
      { id: 'mid', label: '', x: 495, y: 70 },
      { id: '2', label: 'v₂', varName: 'v2', x: 650, y: 70, showBadge: true },
      { id: '4', label: 'v₄', varName: 'v4', x: 650, y: 205, showBadge: true, badgeOffset: { dx: -26, dy: 0 } },
      { id: '0', label: 'GND', x: 230, y: gndY, isGround: true },
    ];
    if (isT6) {
      nodes.push({ id: '4b', label: '', x: 650, y: 310 });
    }

    const branches: CircuitBranch[] = [
      {
        id: 'sw',
        label: 't=0 (opens)',
        type: 'SWITCH',
        fromNode: 'sw_n',
        toNode: '0',
        value: 0,
        switchState: swClosed ? 'closed' : 'open',
        waypoints: [
          { x: 90, y: 70 },
          { x: 90, y: gndY },
        ],
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: 'sw_n', value: R1 },
      { id: 'r3', label: 'R₃', type: 'R', fromNode: '1', toNode: '3', value: R3, showCurrentArrow: true, currentLabel: 'i_a' },
      {
        id: 'c1',
        label: 'C₁',
        type: 'C',
        fromNode: '1',
        toNode: '3',
        value: 0.05,
        customValueText: 'C₁',
        transientMode: morphDC ? 'open-cap' : 'normal',
        showVoltageMarkers: true,
        voltageLabel: 'v_C1',
        waypoints: [
          { x: 340, y: 70 },
          { x: 340, y: 205 },
        ],
      },
      { id: 'es', label: 'Es', type: 'V', fromNode: '3', toNode: '0', value: Es, polarityFlipped: flipEs },
      {
        id: 'r_ser',
        label: 'R₂',
        type: 'R',
        fromNode: '1',
        toNode: 'mid',
        value: R2,
        waypoints: [{ x: 340, y: 70 }],
        symbolSegmentIndex: 1,
      },
      {
        id: 'l1',
        label: 'L',
        type: 'L',
        fromNode: '2',
        toNode: 'mid',
        value: 2,
        customValueText: 'L',
        transientMode: morphDC ? 'short-ind' : 'normal',
        showCurrentArrow: true,
        currentLabel: 'i_L',
        showVoltageMarkers: true,
        voltageLabel: 'v_L',
        polarityFlipped: true,
      },
      {
        id: 'c2',
        label: 'C₂',
        type: 'C',
        fromNode: '2',
        toNode: '4',
        value: 0.05,
        customValueText: 'C₂',
        transientMode: morphDC ? 'open-cap' : 'normal',
        showVoltageMarkers: true,
        voltageLabel: 'v_C2',
      },
      isT4
        ? {
            id: 'vccs_t4',
            label: '0.2 v₁',
            type: 'VCCS',
            fromNode: '4',
            toNode: '2',
            value: 0.2,
            controlNodes: ['1', '0'],
            waypoints: [
              { x: 785, y: 205 },
              { x: 785, y: 70 },
            ],
          }
        : {
            id: 'cccs',
            label: reverseSolve ? 'μ i_a' : `${mu} i_a`,
            type: 'CCCS',
            fromNode: '4',
            toNode: '2',
            value: mu,
            isUnknown: reverseSolve,
            unknownSymbol: 'μ i_a',
            controlBranchId: 'r3',
            controlVarLabel: 'i_a',
            waypoints: [
              { x: 785, y: 205 },
              { x: 785, y: 70 },
            ],
          },
      isT6
        ? { id: 'r4', label: 'R₄', type: 'R', fromNode: '4', toNode: '4b', value: R4, showCurrentArrow: true, currentLabel: 'i_R4' }
        : {
            id: 'r4',
            label: 'R₄',
            type: 'R',
            fromNode: '4',
            toNode: '0',
            value: R4,
            showCurrentArrow: true,
            currentLabel: 'i_R4',
            waypoints: [
              { x: 650, y: 205 },
              { x: 650, y: 325 },
            ],
          },
    ];
    if (isT6) {
      branches.push({
        id: 'es2',
        label: 'Es₂',
        type: 'V',
        fromNode: '4b',
        toNode: '0',
        value: Es2,
        waypoints: [{ x: 650, y: gndY }],
        symbolSegmentIndex: 0,
      });
    }

    return {
      id: `mod5-a7-${stage}`,
      title: isT5
        ? `Assignment 7 Benchmark · L + C₁ + C₂ + Dependent CCCS (${stage})`
        : isT6
          ? `Tier 6 — Honours Dual-Source Multi-Storage (${stage})`
          : `Tier 4 — Multi-Storage with Grounded VCCS (${stage})`,
      mode: 'dc',
      nodes,
      branches,
      viewBox: { width: 880, height: isT6 ? 485 : 395 },
    };
  };

  // Solve stage netlists using exact netlist (preserving mid node between R2 and L)
  const buildSolveNet = (stage: Mod5Stage): CircuitNetlist => buildAssign7Stage(stage);

  const s0m = solveCircuit(buildSolveNet('t0-minus'));
  const iL0Minus = s0m.branches['l1'].current.re;
  const vC10Minus = s0m.branches['c1'].voltage.re;
  const vC20Minus = s0m.branches['c2'].voltage.re;

  const n0pBase = buildSolveNet('t0-plus');
  const n0p: CircuitNetlist = {
    ...n0pBase,
    branches: n0pBase.branches.map((b) => {
      if (b.id === 'l1') return { ...b, type: 'I', value: iL0Minus, currentArrowReversed: false };
      if (b.id === 'c1') return { ...b, type: 'V', value: vC10Minus, polarityFlipped: false };
      if (b.id === 'c2') return { ...b, type: 'V', value: vC20Minus, polarityFlipped: false };
      return b;
    }),
  };
  const s0p = solveCircuit(n0p);
  const iR40Plus = s0p.branches['r4'].current.re;
  const vL0Plus = -s0p.branches['l1'].voltage.re;
  const iC10Plus = s0p.branches['c1'].current.re;

  const sInf = solveCircuit(buildSolveNet('t-inf'));
  const iaEqInf = sInf.branches['r3'].current.re;

  return {
    tier,
    kind,
    switchAction: 'opens',
    Es,
    mu,
    iL0Minus,
    vC10Minus,
    vC20Minus,
    iR40Plus,
    vL0Plus,
    iC10Plus,
    iaEqInf,
    reverseSolve,
    reversePrompt: `Measured steady-state inductor current before opening is i_L(0⁻) = ${iL0Minus.toFixed(3)} A. Solve backward for dependent gain μ.`,
    reverseExpected: mu,
    reverseSymbol: 'μ',
    reverseUnit: 'A/A',
    buildNetlistForStage: buildAssign7Stage,
  };
}
