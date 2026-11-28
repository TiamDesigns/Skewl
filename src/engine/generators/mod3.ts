import type { CircuitNetlist, DifficultyTier } from '../types';
import { solveCircuit } from '../solver';
import { randBool, randChoice, roundClean, uid } from './helpers';

// ============================================================================
// MODULE 3: Systematic Nodal & Mesh Analysis + Lasso (Tiers 1–6)
// ============================================================================

export type Mod3ScenarioType =
  | 'nodal-1node'
  | 'nodal-standard'
  | 'nodal-grounded-v'
  | 'nodal-3node-dep'
  | 'nodal-midterm24-q2'
  | 'nodal-honours-dual-dep'
  | 'nodal-supernode-2node'
  | 'nodal-supernode'
  | 'nodal-supernode-right'
  | 'nodal-supernode-bridge'
  | 'nodal-dep-supernode'
  | 'assign2-coupled-supernode'
  | 'beyond-extended-supernode'
  | 'mesh-2mesh-basic'
  | 'mesh-2mesh-supermesh'
  | 'mesh-supermesh'
  | 'mesh-2d-stacked'
  | 'mesh-dep-supermesh'
  | 'mesh-final24-q1'
  | 'mesh-honours-2x2';

export interface Mod3EquationPrompt {
  id: string;
  title: string;
  hintTex: string;
  canonicalTex?: string;
  placeholder: string;
  acceptedEquations: string[];
  variables: string[];
}

export interface Mod3Problem {
  tier: DifficultyTier;
  scenario: Mod3ScenarioType;
  analysisMode: 'nodal' | 'mesh';
  netlist: CircuitNetlist;
  requiresLasso: boolean;
  lassoKind: 'supernode' | 'supermesh' | 'none';
  requiredLassoIds: string[];
  equationSteps: Mod3EquationPrompt[];
  matrixLatex: string;
  targetVars: Array<{ varName: string; label: string; unit: string; value: number }>;
  reverseSolve: boolean;
  reverseUnknown?: {
    branchId: string;
    symbol: string;
    unit: string;
    expectedValue: number;
    givenDisplay: string;
  };
}

const HINT_NODAL_KCL =
  '\\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}},\\quad I_{\\text{branch}} = \\frac{v_{\\text{node}} - v_{\\text{neighbor}}}{R}';
const HINT_GROUNDED_VSRC =
  'v_{\\text{node}} = \\pm V_{\\text{source}} \\quad (\\text{sign set by } + / - \\text{ polarity to GND})';
const HINT_GROUNDED_DEP_VSRC =
  'v_{\\text{node}} = \\pm (\\text{gain})\\cdot(\\text{control variable in node voltages})';
const HINT_SUPERNODE_CONSTRAINT = 'v_+ - v_- = V_{\\text{source}}';
const HINT_SUPERNODE_DEP_CONSTRAINT =
  'v_+ - v_- = (\\text{gain})\\cdot(\\text{control variable in node voltages})';
const HINT_SUPERNODE_KCL =
  '\\sum_{\\text{boundary}} \\frac{v_{\\text{node}} - v_{\\text{outside}}}{R} = \\sum I_{\\text{entering}}';
const HINT_CONTROL_NODAL = '\\text{Express the control variable in terms of node voltages}';
const HINT_MESH_KVL =
  '\\sum_{\\text{CW loop}} R_k\\,i_{\\text{net},k} + \\sum_{\\text{CW loop}} \\Delta V_{\\text{sources}} = 0';
const HINT_SUPERMESH_CONSTRAINT = 'i_{\\text{aligned}} - i_{\\text{opposing}} = I_{\\text{source}}';
const HINT_SUPERMESH_DEP_CONSTRAINT =
  'i_{\\text{aligned}} - i_{\\text{opposing}} = (\\text{gain})\\cdot(\\text{control variable in mesh currents})';
const HINT_SUPERMESH_KVL =
  '\\sum_{\\text{perimeter (CW)}} R_k\\,i_{\\text{net},k} + \\sum_{\\text{perimeter (CW)}} \\Delta V_{\\text{sources}} = 0';
const HINT_EXT_MESH_CONSTRAINT =
  'i_{\\text{mesh}} = \\pm I_{\\text{exterior}} \\quad (\\text{substitute dependent controls in mesh currents})';
const HINT_CONTROL_MESH = '\\text{Express the control variable in terms of mesh currents}';

const PLACEHOLDER_NODAL_KCL = 'Syntax example: x/10 + (x - y)/5 = 2';
const PLACEHOLDER_NODAL_CONSTRAINT = 'Syntax example: x - y = 10  or  x = 5';
const PLACEHOLDER_CONTROL_VAR = 'Syntax example: var = x - y  or  var = 2*x';
const PLACEHOLDER_MESH_KVL = 'Syntax example: 4*x + 6*(x - y) = 12';
const PLACEHOLDER_MESH_CONSTRAINT = 'Syntax example: x - y = 3  or  x = 2*y';

export function generateMod3Problem(
  scenarioOverride?: Mod3ScenarioType,
  reverseSolve = false,
  tier: DifficultyTier = 3,
): Mod3Problem {
  const autoScenario: Mod3ScenarioType =
    tier === 1
      ? 'nodal-1node'
      : tier === 2
        ? 'nodal-supernode-2node'
        : tier === 3
          ? 'mesh-2d-stacked'
          : tier === 4
            ? randChoice(['nodal-dep-supernode', 'mesh-dep-supermesh'])
            : tier === 5
              ? 'assign2-coupled-supernode'
              : 'beyond-extended-supernode';

  const scenario = scenarioOverride ?? autoScenario;

  // --------------------------------------------------------------------------
  // NODAL STANDARD PROGRESSION (Tiers 1–6)
  // --------------------------------------------------------------------------

  if (scenario === 'nodal-1node') {
    const Is1 = randChoice([4, 6, 8, 10]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([3, 6, 12]);
    const rev1 = randBool(0.3);
    const s1 = rev1 ? -Is1 : Is1;

    const netlist: CircuitNetlist = {
      id: uid('mod3-n1'),
      title: 'Tier 1 — Single-Node KCL Foundation',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 260, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 260, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'is1',
          label: 'Is',
          type: 'I',
          fromNode: '0',
          toNode: '1',
          value: Is1,
          currentArrowReversed: rev1,
          waypoints: [
            { x: 100, y: 275 },
            { x: 100, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: R2,
          waypoints: [
            { x: 420, y: 80 },
            { x: 420, y: 275 },
          ],
        },
      ],
      viewBox: { width: 520, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const eq1 = `v1/${R1} + v1/${R2} = ${s1}`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: false,
      lassoKind: 'none',
      requiredLassoIds: [],
      equationSteps: [
        {
          id: 'kcl1',
          title: 'Single KCL Equation at Node v₁',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_1}{R_2} = I_{\\text{entering}}',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq1],
          variables: ['v1'],
        },
      ],
      matrixLatex: `\\left(\\frac{1}{${R1}} + \\frac{1}{${R2}}\\right) v_1 = ${s1}`,
      targetVars: [{ varName: 'v1', label: 'v₁', unit: 'V', value: v1 }],
      reverseSolve,
    };
    if (reverseSolve) {
      netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r2',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R2,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-grounded-v') {
    // Tier 3: 3-node network where v3 = Vs (grounded source) + bridging R4 between v1 and v3!
    const Is1 = randChoice([2, 3, 4, 6]);
    const Vs = randChoice([8, 10, 12, 16]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const R3 = randChoice([4, 6, 8]);
    const R4 = randChoice([6, 8, 12]);
    const rev1 = randBool();
    const flipVs = randBool();
    const s1 = rev1 ? -Is1 : Is1;
    const v3Target = flipVs ? -Vs : Vs;

    const netlist: CircuitNetlist = {
      id: uid('mod3-nground'),
      title: 'Tier 3 — Grounded Voltage Source + Top Bridge Nodal Analysis',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 185, y: 120, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 355, y: 120, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 525, y: 120, showBadge: true },
        { id: '0', label: 'GND', x: 355, y: 300, isGround: true },
      ],
      branches: [
        {
          id: 'is1',
          label: 'Is',
          type: 'I',
          fromNode: '0',
          toNode: '1',
          value: Is1,
          currentArrowReversed: rev1,
          waypoints: [
            { x: 80, y: 300 },
            { x: 80, y: 120 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R3 },
        {
          id: 'r4',
          label: 'R₄',
          type: 'R',
          fromNode: '1',
          toNode: '3',
          value: R4,
          waypoints: [
            { x: 185, y: 40 },
            { x: 525, y: 40 },
          ],
          symbolSegmentIndex: 1,
        },
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '3',
          toNode: '0',
          value: Vs,
          polarityFlipped: flipVs,
          waypoints: [
            { x: 525, y: 120 },
            { x: 525, y: 300 },
          ],
        },
      ],
      viewBox: { width: 635, height: 370 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;

    const eq1Sub = `(v1 - v2)/${R1} + (v1 - ${v3Target})/${R4} = ${s1}`;
    const eq1Raw = `(v1 - v2)/${R1} + (v1 - v3)/${R4} = ${s1}`;
    const eq2Sub = `(v2 - v1)/${R1} + v2/${R2} + (v2 - ${v3Target})/${R3} = 0`;
    const eq2Raw = `(v2 - v1)/${R1} + v2/${R2} + (v2 - v3)/${R3} = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: false,
      lassoKind: 'none',
      requiredLassoIds: [],
      equationSteps: [
        {
          id: 'src3',
          title: 'Grounded Voltage Source Node Value v₃',
          hintTex: HINT_GROUNDED_VSRC,
          canonicalTex: 'v_3 = \\pm V_s',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [`v3 = ${v3Target}`],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'kcl1',
          title: 'KCL Equation at Node v₁',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_1 - v_2}{R_1} + \\frac{v_1 - v_3}{R_4} = I_{\\text{entering}}',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq1Sub, eq1Raw],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'kcl2',
          title: 'KCL Equation at Node v₂',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_2 - v_1}{R_1} + \\frac{v_2}{R_2} + \\frac{v_2 - v_3}{R_3} = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq2Sub, eq2Raw],
          variables: ['v1', 'v2', 'v3'],
        },
      ],
      matrixLatex: `v_3 = ${v3Target}\\text{ V},\\quad \\begin{bmatrix} \\frac{1}{${R1}}+\\frac{1}{${R4}} & -\\frac{1}{${R1}} \\\\ -\\frac{1}{${R1}} & \\frac{1}{${R1}}+\\frac{1}{${R2}}+\\frac{1}{${R3}} \\end{bmatrix} \\begin{bmatrix} v_1 \\\\ v_2 \\end{bmatrix} = \\begin{bmatrix} ${s1} + \\frac{${v3Target}}{${R4}} \\\\ \\frac{${v3Target}}{${R3}} \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r4',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R4,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-3node-dep') {
    // Tier 4 Nodal Standard: 3-node T-network with VCCS (no supernode!)
    const Is = randChoice([3, 4, 6]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([4, 6]);
    const R3 = randChoice([4, 8]);
    const R4 = randChoice([4, 6]);
    const g = randChoice([0.1, 0.2, 0.25]);

    const netlist: CircuitNetlist = {
      id: uid('mod3-n3dep'),
      title: 'Tier 4 — 3-Node Dependent VCCS Nodal Analysis',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 185, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 355, y: 80, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 525, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 355, y: 275, isGround: true },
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
            { x: 80, y: 275 },
            { x: 80, y: 80 },
          ],
          symbolSegmentIndex: 1,
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1, showVoltageMarkers: true, voltageLabel: 'v_x', waypoints: [{ x: 185, y: 275 }], symbolSegmentIndex: 0 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '2', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R3 },
        {
          id: 'r4',
          label: 'R₄',
          type: 'R',
          fromNode: '3',
          toNode: '0',
          value: R4,
          waypoints: [{ x: 525, y: 275 }],
          symbolSegmentIndex: 0,
        },
        {
          id: 'vccs',
          label: `${g} v_x`,
          type: 'VCCS',
          fromNode: '0',
          toNode: '2',
          value: g,
          controlNodes: ['1', '0'],
          controlVarLabel: 'v_x',
        },
      ],
      viewBox: { width: 635, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;
    const v3 = solved.nodeVoltages['3'].re;

    const eq1 = `v1/${R1} + (v1 - v2)/${R2} = ${Is}`;
    const eq2 = `(v2 - v1)/${R2} + (v2 - v3)/${R3} - ${g}*v1 = 0`;
    const eq3 = `(v3 - v2)/${R3} + v3/${R4} = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: false,
      lassoKind: 'none',
      requiredLassoIds: [],
      equationSteps: [
        {
          id: 'kcl1',
          title: 'KCL at Node v₁',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_1 - v_2}{R_2} = I_s',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq1],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'kcl2',
          title: 'KCL at Node v₂',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_2 - v_1}{R_2} + \\frac{v_2 - v_3}{R_3} = g v_1',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq2],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'kcl3',
          title: 'KCL at Node v₃',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_3 - v_2}{R_3} + \\frac{v_3}{R_4} = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq3],
          variables: ['v1', 'v2', 'v3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} \\frac{1}{${R1}}+\\frac{1}{${R2}} & -\\frac{1}{${R2}} & 0 \\\\ -\\frac{1}{${R2}}-${g} & \\frac{1}{${R2}}+\\frac{1}{${R3}} & -\\frac{1}{${R3}} \\\\ 0 & -\\frac{1}{${R3}} & \\frac{1}{${R3}}+\\frac{1}{${R4}} \\end{bmatrix}\\begin{bmatrix} v_1 \\\\ v_2 \\\\ v_3 \\end{bmatrix} = \\begin{bmatrix} ${Is} \\\\ 0 \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
        { varName: 'v3', label: 'v₃', unit: 'V', value: v3 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[5] = { ...netlist.branches[5], isUnknown: true, unknownSymbol: 'g v_x', label: 'g v_x' };
      problem.reverseUnknown = {
        branchId: 'vccs',
        symbol: 'g',
        unit: 'S (A/V)',
        expectedValue: g,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V, v₃ = ${v3.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-midterm24-q2') {
    // Tier 5 Nodal Standard: Exact MidTerm 2024 Q2 4-Node Network with Grounded CCVS + Grounded Vs!
    const IsVal = randChoice([6, 8, 10]);
    const VsVal = randChoice([5, 6, 8]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([2, 4, 5]);
    const R3 = randChoice([4, 5, 8]);
    const R4 = randChoice([2, 4]);
    const R5 = randChoice([4, 5, 8]);
    const rGain = randChoice([2, 3]); // CCVS r * i1 where i1 = (v3 - v2)/R3

    const netlist: CircuitNetlist = {
      id: uid('mod3-mt24-q2'),
      title: 'MidTerm 2024 Benchmark · 4-Node CCVS Nodal Network',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 165, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 325, y: 80, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 495, y: 80, showBadge: true },
        { id: '4', label: 'v₄', varName: 'v4', x: 495, y: 205, showBadge: true, badgeOffset: { dx: -26, dy: 0 } },
        { id: '0', label: 'GND', x: 325, y: 315, isGround: true },
      ],
      branches: [
        {
          id: 'is',
          label: 'Is',
          type: 'I',
          fromNode: '1',
          toNode: '0',
          value: IsVal,
          waypoints: [
            { x: 65, y: 80 },
            { x: 65, y: 315 },
          ],
          symbolSegmentIndex: 1,
        },
        {
          id: 'r1',
          label: 'R₁',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: R1,
          waypoints: [{ x: 165, y: 315 }],
          symbolSegmentIndex: 0,
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '2', value: R2 },
        {
          id: 'ccvs',
          label: `${rGain} i₁`,
          type: 'CCVS',
          fromNode: '2',
          toNode: '0',
          value: rGain,
          controlBranchId: 'r3',
          controlVarLabel: 'i₁',
        },
        {
          id: 'r3',
          label: 'R₃',
          type: 'R',
          fromNode: '3',
          toNode: '2',
          value: R3,
          showCurrentArrow: true,
          currentLabel: 'i₁',
        },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: '3', toNode: '4', value: R4 },
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '4', toNode: '0', value: VsVal, waypoints: [{ x: 495, y: 315 }], symbolSegmentIndex: 0 },
        {
          id: 'r5',
          label: 'R₅',
          type: 'R',
          fromNode: '3',
          toNode: '0',
          value: R5,
          waypoints: [
            { x: 625, y: 80 },
            { x: 625, y: 315 },
          ],
          symbolSegmentIndex: 1,
        },
      ],
      viewBox: { width: 720, height: 385 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;
    const v3 = solved.nodeVoltages['3'].re;
    const v4 = solved.nodeVoltages['4'].re;

    const eq1 = `v1/${R1} + (v1 - v2)/${R2} + ${IsVal} = 0`;
    const eq2 = `v2 - ${rGain}*(v3 - v2)/${R3} = 0`;
    const eq2I1 = `v2 - ${rGain}*i1 = 0`;
    const eq3 = `(v3 - v2)/${R3} + (v3 - v4)/${R4} + v3/${R5} = 0`;
    const eq3Sub = `(v3 - v2)/${R3} + (v3 - ${VsVal})/${R4} + v3/${R5} = 0`;
    const eq4 = `v4 = ${VsVal}`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: false,
      lassoKind: 'none',
      requiredLassoIds: [],
      equationSteps: [
        {
          id: 'src4',
          title: 'Grounded Voltage Source Node v₄',
          hintTex: HINT_GROUNDED_VSRC,
          canonicalTex: 'v_4 = \\pm V_s',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [eq4],
          variables: ['v1', 'v2', 'v3', 'v4'],
        },
        {
          id: 'kcl1',
          title: 'KCL Equation at Node v₁',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: 'I_s + \\frac{v_1}{R_1} + \\frac{v_1 - v_2}{R_2} = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq1],
          variables: ['v1', 'v2', 'v3', 'v4'],
        },
        {
          id: 'ccvs2',
          title: 'Grounded Dependent Source Constraint at Node v₂',
          hintTex: HINT_GROUNDED_DEP_VSRC,
          canonicalTex: 'v_2 = r\\, i_1 = r\\frac{v_3 - v_2}{R_3}',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [eq2, eq2I1],
          variables: ['v1', 'v2', 'v3', 'v4', 'i1'],
        },
        {
          id: 'kcl3',
          title: 'KCL Equation at Node v₃',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_3 - v_2}{R_3} + \\frac{v_3 - v_4}{R_4} + \\frac{v_3}{R_5} = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq3, eq3Sub],
          variables: ['v1', 'v2', 'v3', 'v4'],
        },
      ],
      matrixLatex: `v_4 = ${VsVal}\\text{ V},\\quad \\begin{bmatrix} \\frac{1}{${R1}}+\\frac{1}{${R2}} & -\\frac{1}{${R2}} & 0 \\\\ 0 & 1+\\frac{${rGain}}{${R3}} & -\\frac{${rGain}}{${R3}} \\\\ 0 & -\\frac{1}{${R3}} & \\frac{1}{${R3}}+\\frac{1}{${R4}}+\\frac{1}{${R5}} \\end{bmatrix}\\begin{bmatrix} v_1 \\\\ v_2 \\\\ v_3 \\end{bmatrix} = \\begin{bmatrix} -${IsVal} \\\\ 0 \\\\ \\frac{${VsVal}}{${R4}} \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
        { varName: 'v3', label: 'v₃', unit: 'V', value: v3 },
        { varName: 'v4', label: 'v₄', unit: 'V', value: v4 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'r i₁', label: 'r i₁' };
      problem.reverseUnknown = {
        branchId: 'ccvs',
        symbol: 'r',
        unit: 'Ω (V/A)',
        expectedValue: rGain,
        givenDisplay: `v₂ = ${v2.toFixed(2)} V, v₃ = ${v3.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-honours-dual-dep') {
    // Tier 6 Nodal Standard: 3-node bridged network with VCCS (across v1-v3) + Grounded CCVS!
    const Is = randChoice([4, 6, 8]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([4, 6]);
    const R3 = randChoice([4, 6]);
    const R4 = randChoice([4, 8]);
    const Rb = randChoice([4, 8]);
    const g = randChoice([0.2, 0.25]);
    const rGain = randChoice([2, 3]);

    const netlist: CircuitNetlist = {
      id: uid('mod3-n-hon'),
      title: 'Tier 6 — Honours Dual-Dependent Bridged Nodal Analysis',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 185, y: 120, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 355, y: 120, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 525, y: 120, showBadge: true },
        { id: '0', label: 'GND', x: 355, y: 300, isGround: true },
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
            { x: 75, y: 300 },
            { x: 75, y: 120 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '1',
          toNode: '2',
          value: R2,
          showCurrentArrow: true,
          currentLabel: 'i_x',
        },
        {
          id: 'ccvs',
          label: `${rGain} i_x`,
          type: 'CCVS',
          fromNode: '2',
          toNode: '0',
          value: rGain,
          controlBranchId: 'r2',
          controlVarLabel: 'i_x',
        },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R3 },
        {
          id: 'rb',
          label: 'R_b',
          type: 'R',
          fromNode: '1',
          toNode: '3',
          value: Rb,
          showVoltageMarkers: true,
          voltageLabel: 'v_x',
          waypoints: [
            { x: 185, y: 40 },
            { x: 525, y: 40 },
          ],
          symbolSegmentIndex: 1,
        },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: '3', toNode: '0', value: R4 },
        {
          id: 'vccs',
          label: `${g} v_x`,
          type: 'VCCS',
          fromNode: '0',
          toNode: '3',
          value: g,
          controlNodes: ['1', '3'],
          controlVarLabel: 'v_x',
          waypoints: [
            { x: 650, y: 300 },
            { x: 650, y: 120 },
          ],
        },
      ],
      viewBox: { width: 740, height: 370 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;
    const v3 = solved.nodeVoltages['3'].re;

    const eq1 = `v1/${R1} + (v1 - v2)/${R2} + (v1 - v3)/${Rb} = ${Is}`;
    const eq2 = `v2 - ${rGain}*(v1 - v2)/${R2} = 0`;
    const eq3 = `(v3 - v2)/${R3} + (v3 - v1)/${Rb} + v3/${R4} - ${g}*(v1 - v3) = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: false,
      lassoKind: 'none',
      requiredLassoIds: [],
      equationSteps: [
        {
          id: 'kcl1',
          title: 'KCL at Node v₁',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_1 - v_2}{R_2} + \\frac{v_1 - v_3}{R_b} = I_s',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq1],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'ccvs2',
          title: 'Grounded Dependent Source Constraint at Node v₂',
          hintTex: HINT_GROUNDED_DEP_VSRC,
          canonicalTex: 'v_2 = r\\, i_x = r\\frac{v_1 - v_2}{R_2}',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [eq2, `v2 - ${rGain}*ix = 0`],
          variables: ['v1', 'v2', 'v3', 'ix'],
        },
        {
          id: 'kcl3',
          title: 'KCL at Node v₃',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_3 - v_2}{R_3} + \\frac{v_3 - v_1}{R_b} + \\frac{v_3}{R_4} = g(v_1 - v_3)',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq3],
          variables: ['v1', 'v2', 'v3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} \\frac{1}{${R1}}+\\frac{1}{${R2}}+\\frac{1}{${Rb}} & -\\frac{1}{${R2}} & -\\frac{1}{${Rb}} \\\\ -\\frac{${rGain}}{${R2}} & 1+\\frac{${rGain}}{${R2}} & 0 \\\\ -\\frac{1}{${Rb}}-${g} & -\\frac{1}{${R3}} & \\frac{1}{${R3}}+\\frac{1}{${Rb}}+\\frac{1}{${R4}}+${g} \\end{bmatrix}\\begin{bmatrix} v_1 \\\\ v_2 \\\\ v_3 \\end{bmatrix} = \\begin{bmatrix} ${Is} \\\\ 0 \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
        { varName: 'v3', label: 'v₃', unit: 'V', value: v3 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[7] = { ...netlist.branches[7], isUnknown: true, unknownSymbol: 'g v_x', label: 'g v_x' };
      problem.reverseUnknown = {
        branchId: 'vccs',
        symbol: 'g',
        unit: 'S (A/V)',
        expectedValue: g,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V, v₃ = ${v3.toFixed(2)} V`,
      };
    }
    return problem;
  }

  // --------------------------------------------------------------------------
  // SUPERNODE PROGRESSION (Tiers 1–6)
  // --------------------------------------------------------------------------

  if (scenario === 'nodal-supernode-2node') {
    // Tier 1 Supernode: Minimal 2-node supernode (v1, v2)
    const Is = randChoice([3, 4, 6]);
    const Vs = randChoice([6, 10, 12]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const revIs = randBool(0.25);
    const sIs = revIs ? -Is : Is;

    const netlist: CircuitNetlist = {
      id: uid('mod3-sn2'),
      title: 'Tier 1 — Minimal 2-Node Supernode Foundation',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 205, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 395, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 300, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'is',
          label: 'Is',
          type: 'I',
          fromNode: '0',
          toNode: '1',
          value: Is,
          currentArrowReversed: revIs,
          waypoints: [
            { x: 90, y: 275 },
            { x: 90, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '2', value: Vs },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
      ],
      supernodeIds: ['1', '2'],
      viewBox: { width: 510, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: true,
      lassoKind: 'supernode',
      requiredLassoIds: ['1', '2'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Supernode Constraint (Vs between v₁ and v₂)',
          hintTex: HINT_SUPERNODE_CONSTRAINT,
          canonicalTex: 'v_1 - v_2 = \\pm V_s',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [`v1 - v2 = ${Vs}`],
          variables: ['v1', 'v2'],
        },
        {
          id: 'superkcl',
          title: 'Supernode (v₁, v₂) Boundary KCL',
          hintTex: HINT_SUPERNODE_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_2}{R_2} = I_{\\text{entering}}',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [`v1/${R1} + v2/${R2} = ${sIs}`],
          variables: ['v1', 'v2'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 1 & -1 \\\\ \\frac{1}{${R1}} & \\frac{1}{${R2}} \\end{bmatrix}\\begin{bmatrix} v_1 \\\\ v_2 \\end{bmatrix} = \\begin{bmatrix} ${Vs} \\\\ ${sIs} \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r2',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R2,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-supernode-right') {
    // Tier 2 Supernode: Floating Vs moved to RIGHT pair (v2, v3)
    const Is = randChoice([2, 4, 6]);
    const Vs = randChoice([6, 8, 12]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const R3 = randChoice([2, 4, 8]);
    const flipVs = randBool();
    const revIs = randBool();
    const sIs = revIs ? -Is : Is;
    const v2MinusV3 = flipVs ? -Vs : Vs;

    const netlist: CircuitNetlist = {
      id: uid('mod3-sn-right'),
      title: 'Tier 2 — Right-Shifted Supernode (v₂, v₃)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 195, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 375, y: 80, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 555, y: 80, showBadge: true },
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
          currentArrowReversed: revIs,
          waypoints: [
            { x: 85, y: 275 },
            { x: 85, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '2', value: R2 },
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '2',
          toNode: '3',
          value: Vs,
          polarityFlipped: flipVs,
        },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
        {
          id: 'r2g',
          label: 'R₄',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: randChoice([4, 6]),
        },
      ],
      supernodeIds: ['2', '3'],
      viewBox: { width: 655, height: 345 },
    };

    const R4 = netlist.branches[5].value;
    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;
    const v3 = solved.nodeVoltages['3'].re;

    const eq1 = `v1/${R1} + (v1 - v2)/${R2} = ${sIs}`;
    const eqAux = `v2 - v3 = ${v2MinusV3}`;
    const eqSuper = `(v2 - v1)/${R2} + v2/${R4} + v3/${R3} = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: true,
      lassoKind: 'supernode',
      requiredLassoIds: ['2', '3'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Right Supernode (v₂, v₃) Voltage Constraint',
          hintTex: HINT_SUPERNODE_CONSTRAINT,
          canonicalTex: 'v_2 - v_3 = \\pm V_s',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [eqAux],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'superkcl',
          title: 'Supernode (v₂, v₃) Boundary KCL',
          hintTex: HINT_SUPERNODE_KCL,
          canonicalTex: '\\frac{v_2 - v_1}{R_2} + \\frac{v_2}{R_4} + \\frac{v_3}{R_3} = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eqSuper],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'kcl1',
          title: 'KCL at Node v₁',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_1 - v_2}{R_2} = I_{\\text{entering}}',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq1],
          variables: ['v1', 'v2', 'v3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 0 & 1 & -1 \\\\ -\\frac{1}{${R2}} & \\frac{1}{${R2}}+\\frac{1}{${R4}} & \\frac{1}{${R3}} \\\\ \\frac{1}{${R1}}+\\frac{1}{${R2}} & -\\frac{1}{${R2}} & 0 \\end{bmatrix}\\begin{bmatrix} v_1 \\\\ v_2 \\\\ v_3 \\end{bmatrix} = \\begin{bmatrix} ${v2MinusV3} \\\\ 0 \\\\ ${sIs} \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
        { varName: 'v3', label: 'v₃', unit: 'V', value: v3 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r3',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R3,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V, v₃ = ${v3.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-supernode-bridge') {
    // Tier 3 Supernode: Bridged supernode (v1, v2) + arching top R_b between v1 and v3!
    const Is = randChoice([3, 4, 6]);
    const Vs = randChoice([8, 10, 12]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([4, 6]);
    const R3 = randChoice([4, 8]);
    const Rb = randChoice([4, 6, 8]);
    const flipVs = randBool();
    const v1MinusV2 = flipVs ? -Vs : Vs;

    const netlist: CircuitNetlist = {
      id: uid('mod3-sn-bridge'),
      title: 'Tier 3 — Top-Bridged Supernode (v₁, v₂ + R_b Bridge)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 195, y: 120, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 375, y: 120, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 555, y: 120, showBadge: true },
        { id: '0', label: 'GND', x: 375, y: 300, isGround: true },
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
            { x: 85, y: 300 },
            { x: 85, y: 120 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '2',
          value: Vs,
          polarityFlipped: flipVs,
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
        {
          id: 'rb',
          label: 'R_b',
          type: 'R',
          fromNode: '1',
          toNode: '3',
          value: Rb,
          waypoints: [
            { x: 195, y: 40 },
            { x: 555, y: 40 },
          ],
          symbolSegmentIndex: 1,
        },
      ],
      supernodeIds: ['1', '2'],
      viewBox: { width: 655, height: 370 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;
    const v3 = solved.nodeVoltages['3'].re;

    const eqAux = `v1 - v2 = ${v1MinusV2}`;
    const eqSuper = `v1/${R1} + (v1 - v3)/${Rb} + (v2 - v3)/${R2} = ${Is}`;
    const eq3 = `(v3 - v2)/${R2} + (v3 - v1)/${Rb} + v3/${R3} = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: true,
      lassoKind: 'supernode',
      requiredLassoIds: ['1', '2'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Supernode (v₁, v₂) Voltage Constraint',
          hintTex: HINT_SUPERNODE_CONSTRAINT,
          canonicalTex: 'v_1 - v_2 = \\pm V_s',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [eqAux],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'superkcl',
          title: 'Bridged Supernode (v₁, v₂) Boundary KCL',
          hintTex: HINT_SUPERNODE_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_1 - v_3}{R_b} + \\frac{v_2 - v_3}{R_2} = I_s',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eqSuper],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'kcl3',
          title: 'KCL at Node v₃',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_3 - v_2}{R_2} + \\frac{v_3 - v_1}{R_b} + \\frac{v_3}{R_3} = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq3],
          variables: ['v1', 'v2', 'v3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 1 & -1 & 0 \\\\ \\frac{1}{${R1}}+\\frac{1}{${Rb}} & \\frac{1}{${R2}} & -\\frac{1}{${Rb}}-\\frac{1}{${R2}} \\\\ -\\frac{1}{${Rb}} & -\\frac{1}{${R2}} & \\frac{1}{${R2}}+\\frac{1}{${R3}}+\\frac{1}{${Rb}} \\end{bmatrix}\\begin{bmatrix} v_1 \\\\ v_2 \\\\ v_3 \\end{bmatrix} = \\begin{bmatrix} ${v1MinusV2} \\\\ ${Is} \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
        { varName: 'v3', label: 'v₃', unit: 'V', value: v3 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[5] = { ...netlist.branches[5], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'rb',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: Rb,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V, v₃ = ${v3.toFixed(2)} V`,
      };
    }
    return problem;
  }

  // --------------------------------------------------------------------------
  // MESH & SUPERMESH PROGRESSION (Tiers 1–6)
  // --------------------------------------------------------------------------

  if (scenario === 'mesh-2mesh-basic') {
    // Tier 1 Mesh: Clean 2-mesh standard KVL (NO supermesh lasso!)
    const Vs1 = randChoice([12, 16, 20, 24]);
    const Vs2 = randChoice([6, 8, 10]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const R3 = randChoice([2, 4, 6]);
    const flip1 = false;
    const flip2 = tier >= 2 ? randBool() : false;

    const netlist: CircuitNetlist = {
      id: uid('mod3-m2basic'),
      title: 'Tier 1 — Fundamental 2-Mesh KVL Analysis',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 100, y: 80 },
        { id: '2', label: 'b', x: 300, y: 80 },
        { id: '3', label: 'c', x: 500, y: 80 },
        { id: '0', label: 'GND', x: 300, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs1',
          label: 'Vs₁',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs1,
          polarityFlipped: flip1,
          waypoints: [
            { x: 100, y: 80 },
            { x: 100, y: 275 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R3 },
        {
          id: 'vs2',
          label: 'Vs₂',
          type: 'V',
          fromNode: '3',
          toNode: '0',
          value: Vs2,
          polarityFlipped: flip2,
          waypoints: [
            { x: 500, y: 80 },
            { x: 500, y: 275 },
          ],
        },
      ],
      meshes: [
        { id: 'm1', label: 'i₁', varName: 'i1', cx: 200, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r1', 'r2', 'vs1'] },
        { id: 'm2', label: 'i₂', varName: 'i2', cx: 400, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r3', 'vs2', 'r2'] },
      ],
      viewBox: { width: 600, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const i1 = solved.branches['r1'].current.re;
    const i2 = solved.branches['r3'].current.re;
    const v2Rhs = flip2 ? -Vs2 : Vs2;

    const eq1 = `${R1}*i1 + ${R2}*(i1 - i2) = ${Vs1}`;
    const eq2 = `${R2}*(i2 - i1) + ${R3}*i2 = ${-v2Rhs}`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'mesh',
      netlist,
      requiresLasso: false,
      lassoKind: 'none',
      requiredLassoIds: [],
      equationSteps: [
        {
          id: 'kvl1',
          title: 'Mesh 1 KVL (clockwise around i₁)',
          hintTex: HINT_MESH_KVL,
          canonicalTex: 'R_1 i_1 + R_2(i_1 - i_2) = \\pm V_{s1}',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eq1],
          variables: ['i1', 'i2'],
        },
        {
          id: 'kvl2',
          title: 'Mesh 2 KVL (clockwise around i₂)',
          hintTex: HINT_MESH_KVL,
          canonicalTex: 'R_2(i_2 - i_1) + R_3 i_2 \\pm V_{s2} = 0',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eq2],
          variables: ['i1', 'i2'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} ${R1 + R2} & -${R2} \\\\ -${R2} & ${R2 + R3} \\end{bmatrix}\\begin{bmatrix} i_1 \\\\ i_2 \\end{bmatrix} = \\begin{bmatrix} ${Vs1} \\\\ ${-v2Rhs} \\end{bmatrix}`,
      targetVars: [
        { varName: 'i1', label: 'i₁', unit: 'A', value: i1 },
        { varName: 'i2', label: 'i₂', unit: 'A', value: i2 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r2',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R2,
        givenDisplay: `i₁ = ${i1.toFixed(2)} A, i₂ = ${i2.toFixed(2)} A`,
      };
    }
    return problem;
  }

  if (scenario === 'mesh-2mesh-supermesh') {
    // Tier 2 Mesh: Minimal 2-mesh supermesh
    const Vs = randChoice([12, 18, 24, 30]);
    const Is = randChoice([2, 3, 4]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const R3 = randChoice([2, 4, 8]);
    const flipVs = randBool();
    const revIs = randBool();
    const i2MinusI1 = revIs ? Is : -Is;
    const vsTerm = flipVs ? -Vs : Vs;

    const netlist: CircuitNetlist = {
      id: uid('mod3-m2sm'),
      title: 'Tier 2 — Minimal 2-Mesh Supermesh (Interior Current Source)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 100, y: 80 },
        { id: '2', label: 'b', x: 300, y: 80 },
        { id: '3', label: 'c', x: 500, y: 80 },
        { id: '0', label: 'GND', x: 300, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          polarityFlipped: flipVs,
          waypoints: [
            { x: 100, y: 80 },
            { x: 100, y: 275 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'is', label: 'Is', type: 'I', fromNode: '2', toNode: '0', value: Is, currentArrowReversed: revIs },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
        {
          id: 'r3',
          label: 'R₃',
          type: 'R',
          fromNode: '3',
          toNode: '0',
          value: R3,
          waypoints: [
            { x: 500, y: 80 },
            { x: 500, y: 275 },
          ],
        },
      ],
      meshes: [
        { id: 'm1', label: 'i₁', varName: 'i1', cx: 200, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r1', 'vs'] },
        { id: 'm2', label: 'i₂', varName: 'i2', cx: 400, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r2', 'r3'] },
      ],
      supermeshIds: ['m1', 'm2'],
      viewBox: { width: 600, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const i1 = solved.branches['r1'].current.re;
    const i2 = solved.branches['r2'].current.re;
    const eqAux = `i2 - i1 = ${i2MinusI1}`;
    const eqSuper = `${R1}*i1 + (${R2 + R3})*i2 = ${vsTerm}`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'mesh',
      netlist,
      requiresLasso: true,
      lassoKind: 'supermesh',
      requiredLassoIds: ['m1', 'm2'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Supermesh Constraint (Current Source between i₁ & i₂)',
          hintTex: HINT_SUPERMESH_CONSTRAINT,
          canonicalTex: 'i_2 - i_1 = \\pm I_s',
          placeholder: PLACEHOLDER_MESH_CONSTRAINT,
          acceptedEquations: [eqAux],
          variables: ['i1', 'i2'],
        },
        {
          id: 'superkvl',
          title: 'Supermesh Perimeter KVL Equation',
          hintTex: HINT_SUPERMESH_KVL,
          canonicalTex: 'R_1 i_1 + R_2 i_2 + R_3 i_2 = \\pm V_s',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eqSuper],
          variables: ['i1', 'i2'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} -1 & 1 \\\\ ${R1} & ${R2 + R3} \\end{bmatrix}\\begin{bmatrix} i_1 \\\\ i_2 \\end{bmatrix} = \\begin{bmatrix} ${i2MinusI1} \\\\ ${vsTerm} \\end{bmatrix}`,
      targetVars: [
        { varName: 'i1', label: 'i₁', unit: 'A', value: i1 },
        { varName: 'i2', label: 'i₂', unit: 'A', value: i2 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r3',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R3,
        givenDisplay: `i₁ = ${i1.toFixed(2)} A, i₂ = ${i2.toFixed(2)} A`,
      };
    }
    return problem;
  }

  if (scenario === 'mesh-2d-stacked') {
    // Tier 3 Mesh: 3-Mesh L-shaped 2D Stacked Network (Top mesh m1 above bottom m2 + m3 supermesh!)
    const Vs = randChoice([12, 18, 24, 30]);
    const Is = randChoice([2, 3, 4]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([2, 4]);
    const R3 = randChoice([2, 4]);
    const R4 = randChoice([4, 6]);
    const R5 = randChoice([4, 6]);
    const R6 = randChoice([2, 4]);
    const flipVs = randBool();
    const revIs = randBool();
    const vsTerm = flipVs ? -Vs : Vs;
    const i2MinusI3 = revIs ? -Is : Is;

    const netlist: CircuitNetlist = {
      id: uid('mod3-m2d'),
      title: 'Tier 3 — 2D Stacked 3-Mesh Supermesh (i₁ Top, i₂+i₃ Bottom)',
      mode: 'dc',
      nodes: [
        { id: 'tL', label: 'a', x: 140, y: 65 },
        { id: 'tR', label: 'b', x: 460, y: 65 },
        { id: 'mL', label: 'c', x: 140, y: 205 },
        { id: 'mM', label: 'd', x: 300, y: 205 },
        { id: 'mR', label: 'e', x: 460, y: 205 },
        { id: '0', label: 'GND', x: 300, y: 345, isGround: true },
      ],
      branches: [
        { id: 'r1', label: 'R₁', type: 'R', fromNode: 'tL', toNode: 'mL', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: 'tL', toNode: 'tR', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: 'tR', toNode: 'mR', value: R3 },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: 'mL', toNode: 'mM', value: R4 },
        { id: 'r5', label: 'R₅', type: 'R', fromNode: 'mM', toNode: 'mR', value: R5 },
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: 'mL',
          toNode: '0',
          value: Vs,
          polarityFlipped: flipVs,
          waypoints: [
            { x: 140, y: 205 },
            { x: 140, y: 345 },
          ],
        },
        { id: 'is', label: 'Is', type: 'I', fromNode: 'mM', toNode: '0', value: Is, currentArrowReversed: revIs },
        {
          id: 'r6',
          label: 'R₆',
          type: 'R',
          fromNode: 'mR',
          toNode: '0',
          value: R6,
          waypoints: [
            { x: 460, y: 205 },
            { x: 460, y: 345 },
          ],
        },
      ],
      meshes: [
        { id: 'm1', label: 'i₁', varName: 'i1', cx: 300, cy: 135, width: 250, height: 95, clockwise: true, branchIds: ['r2', 'r3', 'r5', 'r4', 'r1'] },
        { id: 'm2', label: 'i₂', varName: 'i2', cx: 220, cy: 275, width: 120, height: 95, clockwise: true, branchIds: ['-vs', 'r4'] },
        { id: 'm3', label: 'i₃', varName: 'i3', cx: 380, cy: 275, width: 120, height: 95, clockwise: true, branchIds: ['r5', 'r6'] },
      ],
      supermeshIds: ['m2', 'm3'],
      viewBox: { width: 590, height: 410 },
    };

    const solved = solveCircuit(netlist);
    const i1 = solved.branches['r2'].current.re;
    const i2 = solved.branches['vs'].current.re * (flipVs ? 1 : -1); // Wait: CW m2 goes UP vs (0 -> mL), while vs is mL -> 0! Use exact CW current:
    const i2Exact = -solved.branches['vs'].current.re * (flipVs ? -1 : 1);
    const i2Mesh = solved.branches['r4'].current.re + i1;
    const i3Mesh = solved.branches['r6'].current.re;
    void i2;
    void i2Exact;

    const eq1 = `(${R1 + R2 + R3})*i1 + ${R4}*(i1 - i2) + ${R5}*(i1 - i3) = 0`;
    const eqAux = `i2 - i3 = ${i2MinusI3}`;
    const eqSuper = `${R4}*(i2 - i1) + ${R5}*(i3 - i1) + ${R6}*i3 = ${vsTerm}`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'mesh',
      netlist,
      requiresLasso: true,
      lassoKind: 'supermesh',
      requiredLassoIds: ['m2', 'm3'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Bottom Supermesh (i₂ + i₃) Current Constraint',
          hintTex: HINT_SUPERMESH_CONSTRAINT,
          canonicalTex: 'i_2 - i_3 = \\pm I_s',
          placeholder: PLACEHOLDER_MESH_CONSTRAINT,
          acceptedEquations: [eqAux],
          variables: ['i1', 'i2', 'i3'],
        },
        {
          id: 'superkvl',
          title: 'Bottom Supermesh (i₂ + i₃) Perimeter KVL',
          hintTex: HINT_SUPERMESH_KVL,
          canonicalTex: 'R_4(i_2 - i_1) + R_5(i_3 - i_1) + R_6 i_3 = \\pm V_s',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eqSuper],
          variables: ['i1', 'i2', 'i3'],
        },
        {
          id: 'kvl1',
          title: 'Top Mesh i₁ KVL Equation',
          hintTex: HINT_MESH_KVL,
          canonicalTex: '(R_1 + R_2 + R_3)i_1 + R_4(i_1 - i_2) + R_5(i_1 - i_3) = 0',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eq1],
          variables: ['i1', 'i2', 'i3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 0 & 1 & -1 \\\\ -${R4 + R5} & ${R4} & ${R5 + R6} \\\\ ${R1 + R2 + R3 + R4 + R5} & -${R4} & -${R5} \\end{bmatrix}\\begin{bmatrix} i_1 \\\\ i_2 \\\\ i_3 \\end{bmatrix} = \\begin{bmatrix} ${i2MinusI3} \\\\ ${vsTerm} \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'i1', label: 'i₁', unit: 'A', value: i1 },
        { varName: 'i2', label: 'i₂', unit: 'A', value: i2Mesh },
        { varName: 'i3', label: 'i₃', unit: 'A', value: i3Mesh },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[7] = { ...netlist.branches[7], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r6',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R6,
        givenDisplay: `i₁ = ${i1.toFixed(2)} A, i₂ = ${i2Mesh.toFixed(2)} A, i₃ = ${i3Mesh.toFixed(2)} A`,
      };
    }
    return problem;
  }

  if (scenario === 'mesh-final24-q1') {
    // Tier 5 Mesh: Exact Final Exam 2024 Q1 4-Mesh 2D Staircase Supermesh + CCVS + VCCS!
    const Vs1 = randChoice([6, 8, 12]);
    const Vs2 = randChoice([4, 6, 8]);
    const Is = randChoice([2, 3]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([2, 4]);
    const R3 = randChoice([2, 4]);
    const R4 = randChoice([2, 4]);
    const R5 = randChoice([2, 4]);
    const R6 = randChoice([2, 4]);
    const R7 = randChoice([2, 4]);
    const sigma = randChoice([2, 4]); // CCVS sigma * i_a
    const mu = randChoice([0.1, 0.15]); // VCCS mu * v_a (mu * R6 <= 0.6 strictly non-singular)

    const netlist: CircuitNetlist = {
      id: uid('mod3-final24-q1'),
      title: 'Final Exam 2024 Benchmark · 4-Mesh Supermesh + CCVS + VCCS',
      mode: 'dc',
      nodes: [
        { id: 'tM', label: 'a', x: 340, y: 65 },
        { id: 'tR', label: 'b', x: 560, y: 65 },
        { id: 'mL', label: 'c', x: 120, y: 200 },
        { id: 'mM', label: 'd', x: 340, y: 200 },
        { id: 'mR', label: 'e', x: 560, y: 200 },
        { id: 'bL', label: 'f', x: 120, y: 335 },
        { id: 'bM', label: 'g', x: 340, y: 335 },
        { id: 'bR', label: 'h', x: 560, y: 335 },
        { id: 'fL', label: 'j', x: 120, y: 465 },
        { id: '0', label: 'GND', x: 340, y: 465, isGround: true },
      ],
      branches: [
        { id: 'r7', label: 'R₇', type: 'R', fromNode: 'tM', toNode: 'mM', value: R7 },
        { id: 'vs1', label: 'Vs₁', type: 'V', fromNode: 'tM', toNode: 'tR', value: Vs1 },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: 'tR', toNode: 'mR', value: R1, showCurrentArrow: true, currentLabel: 'i_a' },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: 'mM', toNode: 'mR', value: R2 },
        { id: 'vs2', label: 'Vs₂', type: 'V', fromNode: 'mL', toNode: 'bL', value: Vs2 },
        { id: 'r6', label: 'R₆', type: 'R', fromNode: 'mL', toNode: 'mM', value: R6, showVoltageMarkers: true, voltageLabel: 'v_a' },
        { id: 'is', label: 'Is', type: 'I', fromNode: 'mM', toNode: 'bM', value: Is, currentArrowReversed: true },
        {
          id: 'ccvs',
          label: `${sigma} i_a`,
          type: 'CCVS',
          fromNode: 'mR',
          toNode: 'bR',
          value: sigma,
          controlBranchId: 'r1',
          controlVarLabel: 'i_a',
        },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: 'bR', toNode: 'bM', value: R3 },
        { id: 'r5', label: 'R₅', type: 'R', fromNode: 'bL', toNode: 'bM', value: R5 },
        { id: 'w_m4', label: 'Wire', type: 'WIRE', fromNode: 'bL', toNode: 'fL', value: 0 },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: 'bM', toNode: '0', value: R4 },
        {
          id: 'vccs',
          label: `${mu} v_a`,
          type: 'VCCS',
          fromNode: '0',
          toNode: 'fL',
          value: mu,
          controlNodes: ['mL', 'mM'],
          controlVarLabel: 'v_a',
        },
      ],
      meshes: [
        { id: 'm1', label: 'i₁', varName: 'i1', cx: 450, cy: 132, width: 165, height: 95, clockwise: true, branchIds: ['r1', 'vs1', 'r2', 'r7'] },
        { id: 'm3', label: 'i₃', varName: 'i3', cx: 230, cy: 267, width: 165, height: 95, clockwise: true, branchIds: ['r6', 'vs2', 'r5', 'is'] },
        { id: 'm2', label: 'i₂', varName: 'i2', cx: 450, cy: 267, width: 165, height: 95, clockwise: true, branchIds: ['r3', 'ccvs', 'r2', 'is'] },
        { id: 'm4', label: 'i₄', varName: 'i4', cx: 230, cy: 400, width: 165, height: 90, clockwise: true, branchIds: ['r4', 'vccs', 'w_m4', 'r5'] },
      ],
      supermeshIds: ['m2', 'm3'],
      viewBox: { width: 680, height: 530 },
    };

    const solved = solveCircuit(netlist);
    const i1 = solved.branches['r1'].current.re;
    const i2 = solved.branches['r3'].current.re;
    const i3 = solved.branches['r6'].current.re;
    const i4 = solved.branches['r4'].current.re;
    const muR6 = roundClean(mu * R6, 4);

    const eqM1 = `(${R7 + R1 + R2})*i1 - ${R2}*i2 = -${Vs1}`;
    const eqAuxSm = `i2 - i3 = ${Is}`;
    const eqSuper = `${R6}*i3 + ${R2}*(i2 - i1) + ${sigma}*i1 + ${R3}*i2 + ${R5}*(i3 - i4) = ${Vs2}`;
    const eqExt = `i4 - ${muR6}*i3 = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'mesh',
      netlist,
      requiresLasso: true,
      lassoKind: 'supermesh',
      requiredLassoIds: ['m2', 'm3'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Supermesh (i₂, i₃) Current Source Constraint',
          hintTex: HINT_SUPERMESH_CONSTRAINT,
          canonicalTex: 'i_2 - i_3 = I_s',
          placeholder: PLACEHOLDER_MESH_CONSTRAINT,
          acceptedEquations: [eqAuxSm],
          variables: ['i1', 'i2', 'i3', 'i4'],
        },
        {
          id: 'superkvl',
          title: 'Supermesh (i₂ + i₃) Perimeter KVL',
          hintTex: HINT_SUPERMESH_KVL,
          canonicalTex: 'R_6 i_3 + R_2(i_2 - i_1) + \\sigma i_1 + R_3 i_2 + R_5(i_3 - i_4) = V_{s2}',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eqSuper],
          variables: ['i1', 'i2', 'i3', 'i4'],
        },
        {
          id: 'kvl1',
          title: 'Top Mesh i₁ KVL',
          hintTex: HINT_MESH_KVL,
          canonicalTex: '(R_7 + R_1)i_1 + R_2(i_1 - i_2) + V_{s1} = 0',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eqM1],
          variables: ['i1', 'i2', 'i3', 'i4'],
        },
        {
          id: 'ext4',
          title: 'Exterior Bottom Mesh i₄ Dependent Source Constraint',
          hintTex: HINT_EXT_MESH_CONSTRAINT,
          canonicalTex: 'i_4 = \\mu v_a = \\mu R_6\\, i_3',
          placeholder: PLACEHOLDER_MESH_CONSTRAINT,
          acceptedEquations: [eqExt, `i4 - ${mu}*va = 0`],
          variables: ['i1', 'i2', 'i3', 'i4', 'va'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 0 & 1 & -1 & 0 \\\\ ${sigma - R2} & ${R2 + R3} & ${R6 + R5} & -${R5} \\\\ ${R7 + R1 + R2} & -${R2} & 0 & 0 \\\\ 0 & 0 & -${muR6} & 1 \\end{bmatrix}\\begin{bmatrix} i_1 \\\\ i_2 \\\\ i_3 \\\\ i_4 \\end{bmatrix} = \\begin{bmatrix} ${Is} \\\\ ${Vs2} \\\\ -${Vs1} \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'i1', label: 'i₁', unit: 'A', value: i1 },
        { varName: 'i2', label: 'i₂', unit: 'A', value: i2 },
        { varName: 'i3', label: 'i₃', unit: 'A', value: i3 },
        { varName: 'i4', label: 'i₄', unit: 'A', value: i4 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[7] = { ...netlist.branches[7], isUnknown: true, unknownSymbol: 'σ i_a', label: 'σ i_a' };
      problem.reverseUnknown = {
        branchId: 'ccvs',
        symbol: 'σ',
        unit: 'Ω (V/A)',
        expectedValue: sigma,
        givenDisplay: `i₁=${i1.toFixed(2)}A, i₂=${i2.toFixed(2)}A, i₃=${i3.toFixed(2)}A, i₄=${i4.toFixed(2)}A`,
      };
    }
    return problem;
  }

  if (scenario === 'mesh-honours-2x2') {
    // Tier 6 Mesh: 2x2 4-Mesh Window Grid with Interior CCCS (m1+m2) + Coupled CCVS (m4)!
    const Vs1 = randChoice([12, 16, 20]);
    const Vs2 = randChoice([6, 8, 12]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([2, 4]);
    const R3 = randChoice([2, 4]);
    const R4 = randChoice([4, 6]);
    const R5 = randChoice([2, 4]);
    const R6 = randChoice([4, 6]);
    const R7 = randChoice([2, 4]);
    const R8 = randChoice([4, 6]);
    const kDep = randChoice([1, 1.5]);
    const rDep = randChoice([2, 3]);

    const netlist: CircuitNetlist = {
      id: uid('mod3-m2x2'),
      title: 'Tier 6 — Honours 2×2 4-Mesh Grid (Dep. Supermesh + CCVS)',
      mode: 'dc',
      nodes: [
        { id: 'n00', label: 'a', x: 120, y: 70 },
        { id: 'n01', label: 'b', x: 320, y: 70 },
        { id: 'n02', label: 'c', x: 520, y: 70 },
        { id: 'n10', label: 'd', x: 120, y: 205 },
        { id: 'n11', label: 'e', x: 320, y: 205 },
        { id: 'n12', label: 'f', x: 520, y: 205 },
        { id: 'n20', label: 'g', x: 120, y: 340 },
        { id: '0', label: 'GND', x: 320, y: 340, isGround: true },
        { id: 'n22', label: 'h', x: 520, y: 340 },
      ],
      branches: [
        { id: 'r1', label: 'R₁', type: 'R', fromNode: 'n00', toNode: 'n01', value: R1 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: 'n01', toNode: 'n02', value: R3 },
        { id: 'vs1', label: 'Vs₁', type: 'V', fromNode: 'n00', toNode: 'n10', value: Vs1 },
        {
          id: 'cccs',
          label: `${kDep} i_b`,
          type: 'CCCS',
          fromNode: 'n01',
          toNode: 'n11',
          value: kDep,
          controlBranchId: 'r8',
          controlVarLabel: 'i_b',
        },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: 'n02', toNode: 'n12', value: R4 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: 'n10', toNode: 'n11', value: R2 },
        { id: 'r5', label: 'R₅', type: 'R', fromNode: 'n11', toNode: 'n12', value: R5 },
        { id: 'vs2', label: 'Vs₂', type: 'V', fromNode: 'n10', toNode: 'n20', value: Vs2 },
        { id: 'r7', label: 'R₇', type: 'R', fromNode: 'n11', toNode: '0', value: R7 },
        {
          id: 'ccvs',
          label: `${rDep} i_a`,
          type: 'CCVS',
          fromNode: 'n12',
          toNode: 'n22',
          value: rDep,
          controlBranchId: 'r6',
          controlVarLabel: 'i_a',
        },
        { id: 'r6', label: 'R₆', type: 'R', fromNode: '0', toNode: 'n20', value: R6, showCurrentArrow: true, currentLabel: 'i_a' },
        { id: 'r8', label: 'R₈', type: 'R', fromNode: 'n22', toNode: '0', value: R8, showCurrentArrow: true, currentLabel: 'i_b' },
      ],
      meshes: [
        { id: 'm1', label: 'i₁', varName: 'i1', cx: 220, cy: 138, width: 145, height: 95, clockwise: true, branchIds: ['r1', 'cccs', 'r2', 'vs1'] },
        { id: 'm2', label: 'i₂', varName: 'i2', cx: 420, cy: 138, width: 145, height: 95, clockwise: true, branchIds: ['r3', 'r4', 'r5', 'cccs'] },
        { id: 'm3', label: 'i₃', varName: 'i3', cx: 220, cy: 272, width: 145, height: 95, clockwise: true, branchIds: ['r6', 'r7', 'r2', 'vs2'] },
        { id: 'm4', label: 'i₄', varName: 'i4', cx: 420, cy: 272, width: 145, height: 95, clockwise: true, branchIds: ['r8', 'ccvs', 'r5', 'r7'] },
      ],
      supermeshIds: ['m1', 'm2'],
      viewBox: { width: 640, height: 410 },
    };

    const solved = solveCircuit(netlist);
    const i1 = solved.branches['r1'].current.re;
    const i2 = solved.branches['r3'].current.re;
    const i3 = solved.branches['r6'].current.re;
    const i4 = solved.branches['r8'].current.re;

    const eqAux = `i1 - i2 = ${kDep}*i4`;
    const eqSuper = `${R1}*i1 + ${R3}*i2 + ${R4}*i2 + ${R5}*(i2 - i4) + ${R2}*(i1 - i3) = ${Vs1}`;
    const eqM3 = `${R2}*(i3 - i1) + ${R7}*(i3 - i4) + ${R6}*i3 = ${Vs2}`;
    const eqM4 = `${R5}*(i4 - i2) + ${rDep}*i3 + ${R8}*i4 + ${R7}*(i4 - i3) = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'mesh',
      netlist,
      requiresLasso: true,
      lassoKind: 'supermesh',
      requiredLassoIds: ['m1', 'm2'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Top Supermesh (i₁ + i₂) Dependent Current Constraint',
          hintTex: HINT_SUPERMESH_DEP_CONSTRAINT,
          canonicalTex: 'i_1 - i_2 = k\\, i_b = k\\, i_4',
          placeholder: PLACEHOLDER_MESH_CONSTRAINT,
          acceptedEquations: [eqAux, `i1 - i2 = ${kDep}*ib`],
          variables: ['i1', 'i2', 'i3', 'i4', 'ib'],
        },
        {
          id: 'superkvl',
          title: 'Top Supermesh (i₁ + i₂) Perimeter KVL',
          hintTex: HINT_SUPERMESH_KVL,
          canonicalTex: 'R_1 i_1 + (R_3 + R_4)i_2 + R_5(i_2 - i_4) + R_2(i_1 - i_3) = V_{s1}',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eqSuper],
          variables: ['i1', 'i2', 'i3', 'i4'],
        },
        {
          id: 'kvl3',
          title: 'Bottom-Left Mesh i₃ KVL',
          hintTex: HINT_MESH_KVL,
          canonicalTex: 'R_2(i_3 - i_1) + R_7(i_3 - i_4) + R_6 i_3 = V_{s2}',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eqM3],
          variables: ['i1', 'i2', 'i3', 'i4'],
        },
        {
          id: 'kvl4',
          title: 'Bottom-Right Mesh i₄ KVL',
          hintTex: HINT_MESH_KVL,
          canonicalTex: 'R_5(i_4 - i_2) + r\\, i_3 + R_8 i_4 + R_7(i_4 - i_3) = 0',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [eqM4, `${R5}*(i4 - i2) + ${rDep}*ia + ${R8}*i4 + ${R7}*(i4 - i3) = 0`],
          variables: ['i1', 'i2', 'i3', 'i4', 'ia'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 1 & -1 & 0 & -${kDep} \\\\ ${R1 + R2} & ${R3 + R4 + R5} & -${R2} & -${R5} \\\\ -${R2} & 0 & ${R2 + R7 + R6} & -${R7} \\\\ 0 & -${R5} & ${rDep - R7} & ${R5 + R8 + R7} \\end{bmatrix}\\begin{bmatrix} i_1 \\\\ i_2 \\\\ i_3 \\\\ i_4 \\end{bmatrix} = \\begin{bmatrix} 0 \\\\ ${Vs1} \\\\ ${Vs2} \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'i1', label: 'i₁', unit: 'A', value: i1 },
        { varName: 'i2', label: 'i₂', unit: 'A', value: i2 },
        { varName: 'i3', label: 'i₃', unit: 'A', value: i3 },
        { varName: 'i4', label: 'i₄', unit: 'A', value: i4 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'k i_b', label: 'k i_b' };
      problem.reverseUnknown = {
        branchId: 'cccs',
        symbol: 'k',
        unit: 'A/A',
        expectedValue: kDep,
        givenDisplay: `i₁=${i1.toFixed(2)}A, i₂=${i2.toFixed(2)}A, i₄=${i4.toFixed(2)}A`,
      };
    }
    return problem;
  }

  // --------------------------------------------------------------------------
  // EXISTING CANONICAL SCENARIOS (assign2, beyond-ext, nodal-std, nodal-sn, nodal-dep-sn, mesh-sm, mesh-dep-sm)
  // --------------------------------------------------------------------------

  if (scenario === 'assign2-coupled-supernode') {
    const Vs = randChoice([12, 16, 20, 24]);
    const R = randChoice([6, 8, 10]);
    const rGain = randChoice([2, 3]);
    const gGain = randChoice([0.1, 0.2]);

    const netlist: CircuitNetlist = {
      id: uid('mod3-assign2'),
      title: 'Assignment 2 Benchmark · Coupled Supernode (CCVS + VCCS)',
      mode: 'dc',
      nodes: [
        { id: '3', label: 'v₃', varName: 'v3', x: 100, y: 80, showBadge: true },
        { id: '1', label: 'v₁', varName: 'v1', x: 270, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 450, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 270, y: 280, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '3',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 100, y: 80 },
            { x: 100, y: 280 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '3', toNode: '1', value: R, showVoltageMarkers: true, voltageLabel: 'v_b' },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '0', value: R, showCurrentArrow: true, currentLabel: 'i_b' },
        { id: 'ccvs', label: `${rGain} i_b`, type: 'CCVS', fromNode: '1', toNode: '2', value: rGain, controlBranchId: 'r2', controlVarLabel: 'i_b' },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '0', value: R },
        {
          id: 'vccs',
          label: `${gGain} v_b`,
          type: 'VCCS',
          fromNode: '2',
          toNode: '0',
          value: gGain,
          controlNodes: ['3', '1'],
          controlVarLabel: 'v_b',
          waypoints: [
            { x: 600, y: 80 },
            { x: 600, y: 280 },
          ],
        },
      ],
      supernodeIds: ['1', '2'],
      viewBox: { width: 700, height: 350 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;

    const eqConstraint = `v1 - v2 = ${rGain}*v1/${R}`;
    const eqSuperKcl = `(v1 - ${Vs})/${R} + v1/${R} + v2/${R} + ${gGain}*(${Vs} - v1) = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: true,
      lassoKind: 'supernode',
      requiredLassoIds: ['1', '2'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Supernode (v₁, v₂) Dependent Voltage Constraint',
          hintTex: HINT_SUPERNODE_DEP_CONSTRAINT,
          canonicalTex: 'v_1 - v_2 = r\\,i_b = \\frac{r}{R_2}v_1',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [eqConstraint, `v1 - v2 = ${rGain}*ib`],
          variables: ['v1', 'v2', 'ib'],
        },
        {
          id: 'superkcl',
          title: 'Supernode (v₁, v₂) Boundary KCL',
          hintTex: HINT_SUPERNODE_KCL,
          canonicalTex: '\\frac{v_1 - V_s}{R_1} + \\frac{v_1}{R_2} + \\frac{v_2}{R_3} + g(V_s - v_1) = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eqSuperKcl],
          variables: ['v1', 'v2'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 1 - \\frac{${rGain}}{${R}} & -1 \\\\ \\frac{2}{${R}} - ${gGain} & \\frac{1}{${R}} \\end{bmatrix} \\begin{bmatrix} v_1 \\\\ v_2 \\end{bmatrix} = \\begin{bmatrix} 0 \\\\ ${Vs}\\left(\\frac{1}{${R}} - ${gGain}\\right) \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'r i_b', label: 'r i_b' };
      problem.reverseUnknown = {
        branchId: 'ccvs',
        symbol: 'r',
        unit: 'Ω (V/A)',
        expectedValue: rGain,
        givenDisplay: `v₁ = ${v1.toFixed(3)} V, v₂ = ${v2.toFixed(3)} V`,
      };
    }

    return problem;
  }

  if (scenario === 'beyond-extended-supernode') {
    const Is = randChoice([3, 4, 6]);
    const Vs = randChoice([6, 10, 12]);
    const k = randChoice([2, 3]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([4, 6]);
    const R3 = randChoice([6, 8]);
    const g = randChoice([0.5, 1]);

    const netlist: CircuitNetlist = {
      id: uid('mod3-beyond-ext'),
      title: 'Honours 3-Node Extended Supernode (Floating Vs + VCVS + VCCS)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 180, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 360, y: 80, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 540, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 360, y: 280, isGround: true },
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
            { x: 90, y: 280 },
            { x: 90, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '2', value: Vs },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        { id: 'vcvs', label: `${k} v_x`, type: 'VCVS', fromNode: '2', toNode: '3', value: k, controlNodes: ['1', '0'], controlVarLabel: 'v_x' },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
        {
          id: 'vccs',
          label: `${g} v_x`,
          type: 'VCCS',
          fromNode: '3',
          toNode: '0',
          value: g,
          controlNodes: ['1', '0'],
          waypoints: [
            { x: 690, y: 80 },
            { x: 690, y: 280 },
          ],
        },
      ],
      supernodeIds: ['1', '2', '3'],
      viewBox: { width: 780, height: 350 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;
    const v3 = solved.nodeVoltages['3'].re;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: true,
      lassoKind: 'supernode',
      requiredLassoIds: ['1', '2', '3'],
      equationSteps: [
        {
          id: 'aux1',
          title: 'Extended Supernode Constraint 1 (Vs between v₁ & v₂)',
          hintTex: HINT_SUPERNODE_CONSTRAINT,
          canonicalTex: 'v_1 - v_2 = V_s',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [`v1 - v2 = ${Vs}`],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'aux2',
          title: 'Extended Supernode Constraint 2 (VCVS between v₂ & v₃)',
          hintTex: HINT_SUPERNODE_DEP_CONSTRAINT,
          canonicalTex: 'v_2 - v_3 = k\\, v_1',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [`v2 - v3 = ${k}*v1`],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'superkcl',
          title: 'Extended 3-Node Supernode Boundary KCL',
          hintTex: HINT_SUPERNODE_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_2}{R_2} + \\frac{v_3}{R_3} + g\\,v_1 = I_s',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [`v1/${R1} + v2/${R2} + v3/${R3} + ${g}*v1 = ${Is}`],
          variables: ['v1', 'v2', 'v3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 1 & -1 & 0 \\\\ -${k} & 1 & -1 \\\\ \\frac{1}{${R1}}+${g} & \\frac{1}{${R2}} & \\frac{1}{${R3}} \\end{bmatrix} \\begin{bmatrix} v_1 \\\\ v_2 \\\\ v_3 \\end{bmatrix} = \\begin{bmatrix} ${Vs} \\\\ 0 \\\\ ${Is} \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
        { varName: 'v3', label: 'v₃', unit: 'V', value: v3 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'k v_x', label: 'k v_x' };
      problem.reverseUnknown = {
        branchId: 'vcvs',
        symbol: 'k',
        unit: 'V/V',
        expectedValue: k,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V, v₃ = ${v3.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-standard') {
    const Is1 = randChoice([2, 3, 4, 6]);
    const Is2 = randChoice([1, 2, 3, 5]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const R3 = randChoice([2, 4, 8]);
    const rev1 = randBool();
    const rev2 = randBool();
    const s1 = rev1 ? -Is1 : Is1;
    const s2 = rev2 ? Is2 : -Is2;

    const netlist: CircuitNetlist = {
      id: uid('mod3-nodal-std'),
      title: 'Standard 2-Node KCL Analysis',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 220, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 420, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 220, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'is1',
          label: 'Is₁',
          type: 'I',
          fromNode: '0',
          toNode: '1',
          value: Is1,
          currentArrowReversed: rev1,
          waypoints: [
            { x: 80, y: 270 },
            { x: 80, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '2', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '0', value: R3 },
        {
          id: 'is2',
          label: 'Is₂',
          type: 'I',
          fromNode: '2',
          toNode: '0',
          value: Is2,
          currentArrowReversed: rev2,
          waypoints: [
            { x: 560, y: 80 },
            { x: 560, y: 270 },
          ],
        },
      ],
      viewBox: { width: 650, height: 340 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;

    const eq1 = `v1/${R1} + (v1 - v2)/${R2} = ${s1}`;
    const eq2 = `(v2 - v1)/${R2} + v2/${R3} = ${s2}`;
    const g11 = (1 / R1 + 1 / R2).toFixed(3);
    const g12 = (-1 / R2).toFixed(3);
    const g22 = (1 / R2 + 1 / R3).toFixed(3);

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: false,
      lassoKind: 'none',
      requiredLassoIds: [],
      equationSteps: [
        {
          id: 'kcl1',
          title: 'KCL Equation at Node v₁',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_1 - v_2}{R_2} = I_{\\text{entering } v_1}',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq1],
          variables: ['v1', 'v2'],
        },
        {
          id: 'kcl2',
          title: 'KCL Equation at Node v₂',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_2 - v_1}{R_2} + \\frac{v_2}{R_3} = I_{\\text{entering } v_2}',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [eq2],
          variables: ['v1', 'v2'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} ${g11} & ${g12} \\\\ ${g12} & ${g22} \\end{bmatrix} \\begin{bmatrix} v_1 \\\\ v_2 \\end{bmatrix} = \\begin{bmatrix} ${s1} \\\\ ${s2} \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r2',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R2,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-supernode') {
    const Vs = randChoice([6, 10, 12, 16]);
    const Is = randChoice([2, 3, 4]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const R3 = randChoice([2, 4, 8]);
    const flipVs = randBool();
    const revIs = randBool();

    const sIs = revIs ? -Is : Is;
    const v1MinusV2 = flipVs ? -Vs : Vs;

    const netlist: CircuitNetlist = {
      id: uid('mod3-supernode'),
      title: 'Supernode Analysis (Floating Voltage Source)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 200, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 380, y: 80, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 550, y: 80, showBadge: true },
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
          currentArrowReversed: revIs,
          waypoints: [
            { x: 90, y: 275 },
            { x: 90, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '2', value: Vs, polarityFlipped: flipVs },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
      ],
      supernodeIds: ['1', '2'],
      viewBox: { width: 650, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;
    const v3 = solved.nodeVoltages['3'].re;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: true,
      lassoKind: 'supernode',
      requiredLassoIds: ['1', '2'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Supernode Auxiliary Constraint Equation',
          hintTex: HINT_SUPERNODE_CONSTRAINT,
          canonicalTex: 'v_+ - v_- = V_s',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [`v1 - v2 = ${v1MinusV2}`],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'superkcl',
          title: 'Supernode (v₁, v₂) Boundary KCL',
          hintTex: HINT_SUPERNODE_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_2 - v_3}{R_2} = I_{\\text{entering}}',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [`v1/${R1} + (v2 - v3)/${R2} = ${sIs}`],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'kcl3',
          title: 'KCL at Node v₃',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_3 - v_2}{R_2} + \\frac{v_3}{R_3} = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [`(v3 - v2)/${R2} + v3/${R3} = 0`],
          variables: ['v1', 'v2', 'v3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 1 & -1 & 0 \\\\ \\frac{1}{${R1}} & \\frac{1}{${R2}} & -\\frac{1}{${R2}} \\\\ 0 & -\\frac{1}{${R2}} & \\frac{1}{${R2}}+\\frac{1}{${R3}} \\end{bmatrix} \\begin{bmatrix} v_1 \\\\ v_2 \\\\ v_3 \\end{bmatrix} = \\begin{bmatrix} ${v1MinusV2} \\\\ ${sIs} \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
        { varName: 'v3', label: 'v₃', unit: 'V', value: v3 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r3',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R3,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V, v₃ = ${v3.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'nodal-dep-supernode') {
    const Is = randChoice([3, 4, 6]);
    const k = randChoice([2, 3]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6]);
    const R3 = 2;
    const flipDep = randBool();
    const revIs = randBool();
    const sIs = revIs ? -Is : Is;
    const depSign = flipDep ? -1 : 1;

    const netlist: CircuitNetlist = {
      id: uid('mod3-dep-supernode'),
      title: 'Dependent VCVS Supernode Analysis',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 200, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 380, y: 80, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 550, y: 80, showBadge: true },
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
          currentArrowReversed: revIs,
          waypoints: [
            { x: 90, y: 275 },
            { x: 90, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        {
          id: 'vcvs',
          label: `${k} v_x`,
          type: 'VCVS',
          fromNode: '1',
          toNode: '2',
          value: k,
          controlNodes: ['3', '0'],
          controlVarLabel: 'v_x',
          polarityFlipped: flipDep,
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3, showVoltageMarkers: true, voltageLabel: 'v_x' },
      ],
      supernodeIds: ['1', '2'],
      viewBox: { width: 650, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const v1 = solved.nodeVoltages['1'].re;
    const v2 = solved.nodeVoltages['2'].re;
    const v3 = solved.nodeVoltages['3'].re;

    const auxWithVx = `v1 - v2 = ${depSign * k}*vx`;
    const auxSub = `v1 - v2 = ${depSign * k}*v3`;
    const superKcl = `v1/${R1} + (v2 - v3)/${R2} = ${sIs}`;
    const kcl3 = `(v3 - v2)/${R2} + v3/${R3} = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'nodal',
      netlist,
      requiresLasso: true,
      lassoKind: 'supernode',
      requiredLassoIds: ['1', '2'],
      equationSteps: [
        {
          id: 'ctrl',
          title: 'Control Variable Expression (v_x in terms of node voltages)',
          hintTex: HINT_CONTROL_NODAL,
          canonicalTex: 'v_x = v_+ - v_-',
          placeholder: PLACEHOLDER_CONTROL_VAR,
          acceptedEquations: ['vx = v3'],
          variables: ['v1', 'v2', 'v3', 'vx'],
        },
        {
          id: 'aux',
          title: 'Supernode Dependent Constraint Equation',
          hintTex: HINT_SUPERNODE_DEP_CONSTRAINT,
          canonicalTex: 'v_1 - v_2 = \\pm k v_x = \\pm k v_3',
          placeholder: PLACEHOLDER_NODAL_CONSTRAINT,
          acceptedEquations: [auxWithVx, auxSub],
          variables: ['v1', 'v2', 'v3', 'vx'],
        },
        {
          id: 'superkcl',
          title: 'Supernode (v₁, v₂) Boundary KCL',
          hintTex: HINT_SUPERNODE_KCL,
          canonicalTex: '\\frac{v_1}{R_1} + \\frac{v_2 - v_3}{R_2} = I_{\\text{entering}}',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [superKcl],
          variables: ['v1', 'v2', 'v3'],
        },
        {
          id: 'kcl3',
          title: 'KCL at Node v₃',
          hintTex: HINT_NODAL_KCL,
          canonicalTex: '\\frac{v_3 - v_2}{R_2} + \\frac{v_3}{R_3} = 0',
          placeholder: PLACEHOLDER_NODAL_KCL,
          acceptedEquations: [kcl3],
          variables: ['v1', 'v2', 'v3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} 1 & -1 & ${-depSign * k} \\\\ \\frac{1}{${R1}} & \\frac{1}{${R2}} & -\\frac{1}{${R2}} \\\\ 0 & -\\frac{1}{${R2}} & \\frac{1}{${R2}}+\\frac{1}{${R3}} \\end{bmatrix} \\begin{bmatrix} v_1 \\\\ v_2 \\\\ v_3 \\end{bmatrix} = \\begin{bmatrix} 0 \\\\ ${sIs} \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'v1', label: 'v₁', unit: 'V', value: v1 },
        { varName: 'v2', label: 'v₂', unit: 'V', value: v2 },
        { varName: 'v3', label: 'v₃', unit: 'V', value: v3 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'k v_x', label: 'k v_x' };
      problem.reverseUnknown = {
        branchId: 'vcvs',
        symbol: 'k',
        unit: 'V/V',
        expectedValue: k,
        givenDisplay: `v₁ = ${v1.toFixed(2)} V, v₂ = ${v2.toFixed(2)} V, v₃ = ${v3.toFixed(2)} V`,
      };
    }
    return problem;
  }

  if (scenario === 'mesh-supermesh') {
    const Vs = randChoice([12, 18, 24, 30]);
    const Is = randChoice([2, 3, 4]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([2, 4, 6]);
    const R3 = randChoice([4, 6, 8]);
    const R4 = randChoice([2, 4, 8]);
    const flipVs = randBool();
    const revIs = randBool();
    const i2MinusI1 = revIs ? Is : -Is;
    const vsTerm = flipVs ? -Vs : Vs;

    const netlist: CircuitNetlist = {
      id: uid('mod3-supermesh'),
      title: '3-Mesh Supermesh Analysis (Interior Current Source)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 90, y: 80 },
        { id: '2', label: 'b', x: 280, y: 80 },
        { id: '3', label: 'c', x: 470, y: 80 },
        { id: '4', label: 'd', x: 660, y: 80 },
        { id: '0', label: 'GND', x: 280, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          polarityFlipped: flipVs,
          waypoints: [
            { x: 90, y: 80 },
            { x: 90, y: 275 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'is', label: 'Is', type: 'I', fromNode: '2', toNode: '0', value: Is, currentArrowReversed: revIs },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: '3', toNode: '4', value: R4 },
        {
          id: 'wire_r',
          label: 'Return',
          type: 'WIRE',
          fromNode: '4',
          toNode: '0',
          value: 0,
          waypoints: [
            { x: 660, y: 80 },
            { x: 660, y: 275 },
          ],
        },
      ],
      meshes: [
        { id: 'm1', label: 'i₁', varName: 'i1', cx: 185, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r1', 'vs'] },
        { id: 'm2', label: 'i₂', varName: 'i2', cx: 375, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r2', 'r3'] },
        { id: 'm3', label: 'i₃', varName: 'i3', cx: 565, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r4', 'wire_r'] },
      ],
      supermeshIds: ['m1', 'm2'],
      viewBox: { width: 760, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const i1 = solved.branches['r1'].current.re;
    const i2 = solved.branches['r2'].current.re;
    const i3 = solved.branches['r4'].current.re;

    const auxEq = `i2 - i1 = ${i2MinusI1}`;
    const superKvl = `${R1}*i1 + ${R2}*i2 + ${R3}*(i2 - i3) = ${vsTerm}`;
    const kvl3 = `${R3}*(i3 - i2) + ${R4}*i3 = 0`;

    const problem: Mod3Problem = {
      tier,
      scenario,
      analysisMode: 'mesh',
      netlist,
      requiresLasso: true,
      lassoKind: 'supermesh',
      requiredLassoIds: ['m1', 'm2'],
      equationSteps: [
        {
          id: 'aux',
          title: 'Supermesh Auxiliary Constraint (Current Source between i₁ & i₂)',
          hintTex: HINT_SUPERMESH_CONSTRAINT,
          canonicalTex: 'i_2 - i_1 = \\pm I_s',
          placeholder: PLACEHOLDER_MESH_CONSTRAINT,
          acceptedEquations: [auxEq],
          variables: ['i1', 'i2', 'i3'],
        },
        {
          id: 'superkvl',
          title: 'Supermesh (i₁ + i₂) Perimeter KVL Equation',
          hintTex: HINT_SUPERMESH_KVL,
          canonicalTex: 'R_1 i_1 + R_2 i_2 + R_3(i_2 - i_3) = \\pm V_s',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [superKvl],
          variables: ['i1', 'i2', 'i3'],
        },
        {
          id: 'kvl3',
          title: 'KVL Equation for Mesh i₃',
          hintTex: HINT_MESH_KVL,
          canonicalTex: 'R_3(i_3 - i_2) + R_4 i_3 = 0',
          placeholder: PLACEHOLDER_MESH_KVL,
          acceptedEquations: [kvl3],
          variables: ['i1', 'i2', 'i3'],
        },
      ],
      matrixLatex: `\\begin{bmatrix} -1 & 1 & 0 \\\\ ${R1} & ${R2 + R3} & -${R3} \\\\ 0 & -${R3} & ${R3 + R4} \\end{bmatrix} \\begin{bmatrix} i_1 \\\\ i_2 \\\\ i_3 \\end{bmatrix} = \\begin{bmatrix} ${i2MinusI1} \\\\ ${vsTerm} \\\\ 0 \\end{bmatrix}`,
      targetVars: [
        { varName: 'i1', label: 'i₁', unit: 'A', value: i1 },
        { varName: 'i2', label: 'i₂', unit: 'A', value: i2 },
        { varName: 'i3', label: 'i₃', unit: 'A', value: i3 },
      ],
      reverseSolve,
    };

    if (reverseSolve) {
      netlist.branches[5] = { ...netlist.branches[5], isUnknown: true, unknownSymbol: 'R_x' };
      problem.reverseUnknown = {
        branchId: 'r4',
        symbol: 'R_x',
        unit: 'Ω',
        expectedValue: R4,
        givenDisplay: `i₁ = ${i1.toFixed(2)} A, i₂ = ${i2.toFixed(2)} A, i₃ = ${i3.toFixed(2)} A`,
      };
    }
    return problem;
  }

  // 'mesh-dep-supermesh'
  const Vs = randChoice([12, 18, 24]);
  const k = randChoice([1.5, 2]);
  const R1 = randChoice([2, 4]);
  const R2 = randChoice([4, 6]);
  const R3 = randChoice([4, 6, 8]);
  const R4 = randChoice([2, 4, 6]);
  const flipVs = randBool();
  const revDep = randBool();
  const depSign = revDep ? 1 : -1;
  const vsTerm = flipVs ? -Vs : Vs;

  const netlist: CircuitNetlist = {
    id: uid('mod3-dep-supermesh'),
    title: 'Dependent CCCS Supermesh Analysis',
    mode: 'dc',
    nodes: [
      { id: '1', label: 'a', x: 90, y: 80 },
      { id: '2', label: 'b', x: 280, y: 80 },
      { id: '3', label: 'c', x: 470, y: 80 },
      { id: '4', label: 'd', x: 660, y: 80 },
      { id: '0', label: 'GND', x: 280, y: 275, isGround: true },
    ],
    branches: [
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: flipVs,
        waypoints: [
          { x: 90, y: 80 },
          { x: 90, y: 275 },
        ],
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
      {
        id: 'cccs',
        label: `${k} i_x`,
        type: 'CCCS',
        fromNode: '2',
        toNode: '0',
        value: k,
        controlBranchId: 'r4',
        controlVarLabel: 'i_x',
        currentArrowReversed: revDep,
      },
      { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '3', value: R2 },
      { id: 'r3', label: 'R₃', type: 'R', fromNode: '3', toNode: '0', value: R3 },
      { id: 'r4', label: 'R₄', type: 'R', fromNode: '3', toNode: '4', value: R4, showCurrentArrow: true, currentLabel: 'i_x' },
      {
        id: 'wire_r',
        label: 'Return',
        type: 'WIRE',
        fromNode: '4',
        toNode: '0',
        value: 0,
        waypoints: [
          { x: 660, y: 80 },
          { x: 660, y: 275 },
        ],
      },
    ],
    meshes: [
      { id: 'm1', label: 'i₁', varName: 'i1', cx: 185, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r1', 'vs'] },
      { id: 'm2', label: 'i₂', varName: 'i2', cx: 375, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r2', 'r3'] },
      { id: 'm3', label: 'i₃', varName: 'i3', cx: 565, cy: 178, width: 135, height: 120, clockwise: true, branchIds: ['r4', 'wire_r'] },
    ],
    supermeshIds: ['m1', 'm2'],
    viewBox: { width: 760, height: 345 },
  };

  const solved = solveCircuit(netlist);
  const i1 = solved.branches['r1'].current.re;
  const i2 = solved.branches['r2'].current.re;
  const i3 = solved.branches['r4'].current.re;

  const auxIx = `i2 - i1 = ${depSign * k}*ix`;
  const auxSub = `i2 - i1 = ${depSign * k}*i3`;
  const superKvl = `${R1}*i1 + ${R2}*i2 + ${R3}*(i2 - i3) = ${vsTerm}`;
  const kvl3 = `${R3}*(i3 - i2) + ${R4}*i3 = 0`;

  const problem: Mod3Problem = {
    tier,
    scenario,
    analysisMode: 'mesh',
    netlist,
    requiresLasso: true,
    lassoKind: 'supermesh',
    requiredLassoIds: ['m1', 'm2'],
    equationSteps: [
      {
        id: 'ctrl',
        title: 'Control Variable Expression (i_x in terms of mesh currents)',
        hintTex: HINT_CONTROL_MESH,
        canonicalTex: 'i_x = i_3',
        placeholder: PLACEHOLDER_CONTROL_VAR,
        acceptedEquations: ['ix = i3'],
        variables: ['i1', 'i2', 'i3', 'ix'],
      },
      {
        id: 'aux',
        title: 'Supermesh Dependent Constraint Equation',
        hintTex: HINT_SUPERMESH_DEP_CONSTRAINT,
        canonicalTex: 'i_2 - i_1 = \\pm k i_x = \\pm k i_3',
        placeholder: PLACEHOLDER_MESH_CONSTRAINT,
        acceptedEquations: [auxIx, auxSub],
        variables: ['i1', 'i2', 'i3', 'ix'],
      },
      {
        id: 'superkvl',
        title: 'Supermesh (i₁ + i₂) Perimeter KVL Equation',
        hintTex: HINT_SUPERMESH_KVL,
        canonicalTex: 'R_1 i_1 + R_2 i_2 + R_3(i_2 - i_3) = \\pm V_s',
        placeholder: PLACEHOLDER_MESH_KVL,
        acceptedEquations: [superKvl],
        variables: ['i1', 'i2', 'i3'],
      },
      {
        id: 'kvl3',
        title: 'KVL Equation for Mesh i₃',
        hintTex: HINT_MESH_KVL,
        canonicalTex: 'R_3(i_3 - i_2) + R_4 i_3 = 0',
        placeholder: PLACEHOLDER_MESH_KVL,
        acceptedEquations: [kvl3],
        variables: ['i1', 'i2', 'i3'],
      },
    ],
    matrixLatex: `\\begin{bmatrix} -1 & 1 & ${-depSign * k} \\\\ ${R1} & ${R2 + R3} & -${R3} \\\\ 0 & -${R3} & ${R3 + R4} \\end{bmatrix} \\begin{bmatrix} i_1 \\\\ i_2 \\\\ i_3 \\end{bmatrix} = \\begin{bmatrix} 0 \\\\ ${vsTerm} \\\\ 0 \\end{bmatrix}`,
    targetVars: [
      { varName: 'i1', label: 'i₁', unit: 'A', value: i1 },
      { varName: 'i2', label: 'i₂', unit: 'A', value: i2 },
      { varName: 'i3', label: 'i₃', unit: 'A', value: i3 },
    ],
    reverseSolve,
  };

  if (reverseSolve) {
    netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'k i_x', label: 'k i_x' };
    problem.reverseUnknown = {
      branchId: 'cccs',
      symbol: 'k',
      unit: 'A/A',
      expectedValue: k,
      givenDisplay: `i₁ = ${i1.toFixed(2)} A, i₂ = ${i2.toFixed(2)} A, i₃ = ${i3.toFixed(2)} A`,
    };
  }
  return problem;
}
