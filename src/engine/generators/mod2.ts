import type { CircuitBranch, CircuitNetlist, CircuitNode, DifficultyTier } from '../types';
import { solveCircuit } from '../solver';
import { randBool, randChoice, roundClean, uid } from './helpers';

// ============================================================================
// MODULE 2: Ohm, KCL/KVL, Dividers, Dependent Sources & Metering (Tiers 1–6)
// ============================================================================

export type Mod2Topology =
  | 'vdr-basic'
  | 'cdr-basic'
  | 'vdr-ladder'
  | 'midterm16-vccs'
  | 'midterm24-hbridge'
  | 'vccs-node'
  | 'cccs-bridge'
  | 'vcvs-loop'
  | 'assign1-dual-source'
  | 'beyond-coupled';

export interface Mod2ResistiveDrill {
  tier: DifficultyTier;
  topology: Mod2Topology;
  netlist: CircuitNetlist;
  reverseSolve: boolean;
  questionPrompt: string;
  targetLabel: string;
  targetUnit: string;
  expectedAnswer: number;
  hintFormula: string;
  givenInfo?: string;
  intermediateFields?: Array<{
    id: string;
    label: string;
    unit: string;
    expected: number;
  }>;
}

export function generateMod2ResistiveProblem(
  reverseSolve = false,
  topologyOverride?: Mod2Topology,
  tier: DifficultyTier = 2,
): Mod2ResistiveDrill {
  const autoTopology: Mod2Topology =
    tier === 1
      ? randChoice(['vdr-basic', 'cdr-basic'])
      : tier === 2
        ? 'vdr-ladder'
        : tier === 3
          ? randChoice(['midterm16-vccs', 'vcvs-loop'])
          : tier === 4
            ? randChoice(['midterm24-hbridge', 'cccs-bridge', 'vccs-node'])
            : tier === 5
              ? 'assign1-dual-source'
              : 'beyond-coupled';

  const topology = topologyOverride ?? autoTopology;

  if (topology === 'vdr-basic') {
    const Vs = randChoice([10, 12, 15, 20, 24]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const netlist: CircuitNetlist = {
      id: uid('mod2-vdr-basic'),
      title: 'Tier 1 — Fundamental 2-Resistor Voltage Divider',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 110, y: 80 },
        { id: '2', label: 'b', x: 330, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 330, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 110, y: 80 },
            { x: 110, y: 270 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: R2,
          showVoltageMarkers: true,
          voltageLabel: 'v_o',
        },
      ],
      viewBox: { width: 470, height: 340 },
    };
    const vo = solveCircuit(netlist).branches['r2'].voltage.re;
    if (reverseSolve) {
      netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Measured voltage divider output is v_o = ${vo.toFixed(2)} V. Solve backward for unknown resistor R_x (R₂).`,
        targetLabel: 'R_x',
        targetUnit: 'Ω',
        expectedAnswer: R2,
        givenInfo: `v_o = ${vo.toFixed(2)} V`,
        hintFormula: 'v_{\\text{out}} = V_s \\frac{R_{\\text{target}}}{R_{\\text{total}}}',
      };
    }
    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt: 'Use the Voltage Divider Rule (VDR) to compute v_o across R₂.',
      targetLabel: 'v_o',
      targetUnit: 'V',
      expectedAnswer: vo,
      hintFormula: 'v_{\\text{out}} = V_s \\frac{R_{\\text{target}}}{R_{\\text{total}}}',
    };
  }

  if (topology === 'cdr-basic') {
    const Is = randChoice([4, 6, 8, 10]);
    const R1 = randChoice([3, 4, 6]);
    const R2 = randChoice([6, 8, 12]);
    const netlist: CircuitNetlist = {
      id: uid('mod2-cdr-basic'),
      title: 'Tier 1 — Fundamental 2-Resistor Current Divider',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 240, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 240, y: 270, isGround: true },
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
            { x: 100, y: 270 },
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
          showCurrentArrow: true,
          currentLabel: 'i_o',
          waypoints: [
            { x: 400, y: 80 },
            { x: 400, y: 270 },
          ],
        },
      ],
      viewBox: { width: 510, height: 340 },
    };
    const io = solveCircuit(netlist).branches['r2'].current.re;
    if (reverseSolve) {
      netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Current through branch R_x is i_o = ${io.toFixed(2)} A. Solve backward for R_x (R₂).`,
        targetLabel: 'R_x',
        targetUnit: 'Ω',
        expectedAnswer: R2,
        givenInfo: `i_o = ${io.toFixed(2)} A`,
        hintFormula: 'i_{\\text{branch}} = I_s \\frac{R_{\\text{other}}}{R_a + R_b}',
      };
    }
    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt: 'Use the Current Divider Rule (CDR) to find current i_o downward through R₂.',
      targetLabel: 'i_o',
      targetUnit: 'A',
      expectedAnswer: io,
      hintFormula: 'i_{\\text{branch}} = I_s \\frac{R_{\\text{other}}}{R_a + R_b}',
    };
  }

  if (topology === 'vdr-ladder') {
    const Vs = randChoice([12, 18, 24, 30, 36]);
    const R1 = randChoice([2, 4, 6, 8]);
    const R2 = randChoice([4, 6, 8, 12]);
    const R3 = randChoice([4, 6, 8, 12]);
    const flip = tier >= 2 ? randBool(0.45) : false;
    const sourceOnRight = tier >= 2 ? randBool(0.5) : false;

    const nodes: CircuitNode[] = sourceOnRight
      ? [
          { id: '2', label: 'b', x: 250, y: 80, showBadge: true },
          { id: '1', label: 'a', x: 480, y: 80 },
          { id: '0', label: 'GND', x: 250, y: 270, isGround: true },
        ]
      : [
          { id: '1', label: 'a', x: 90, y: 80 },
          { id: '2', label: 'b', x: 320, y: 80, showBadge: true },
          { id: '0', label: 'GND', x: 320, y: 270, isGround: true },
        ];

    const branches: CircuitBranch[] = sourceOnRight
      ? [
          {
            id: 'vs',
            label: 'Vs',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: flip,
            waypoints: [
              { x: 480, y: 80 },
              { x: 480, y: 270 },
            ],
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          {
            id: 'r2',
            label: 'R₂',
            type: 'R',
            fromNode: '2',
            toNode: '0',
            value: R2,
            showVoltageMarkers: true,
            voltageLabel: 'v_o',
          },
          {
            id: 'r3',
            label: 'R₃',
            type: 'R',
            fromNode: '2',
            toNode: '0',
            value: R3,
            showCurrentArrow: true,
            currentLabel: 'i_o',
            waypoints: [
              { x: 90, y: 80 },
              { x: 90, y: 270 },
            ],
          },
        ]
      : [
          {
            id: 'vs',
            label: 'Vs',
            type: 'V',
            fromNode: '1',
            toNode: '0',
            value: Vs,
            polarityFlipped: flip,
            waypoints: [
              { x: 90, y: 80 },
              { x: 90, y: 270 },
            ],
          },
          { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
          {
            id: 'r2',
            label: 'R₂',
            type: 'R',
            fromNode: '2',
            toNode: '0',
            value: R2,
            showVoltageMarkers: true,
            voltageLabel: 'v_o',
          },
          {
            id: 'r3',
            label: 'R₃',
            type: 'R',
            fromNode: '2',
            toNode: '0',
            value: R3,
            showCurrentArrow: true,
            currentLabel: 'i_o',
            waypoints: [
              { x: 490, y: 80 },
              { x: 490, y: 270 },
            ],
          },
        ];

    const netlist: CircuitNetlist = {
      id: uid('mod2-vdr'),
      title: sourceOnRight
        ? 'Series-Parallel Divider (Right-Fed Load)'
        : 'Series-Parallel Divider Network',
      mode: 'dc',
      nodes,
      branches,
      viewBox: { width: 590, height: 335 },
    };

    const solved = solveCircuit(netlist);
    const vo = solved.branches['r2'].voltage.re;

    if (reverseSolve) {
      netlist.branches[1] = { ...netlist.branches[1], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Measured voltage across R₂ is v_o = ${vo.toFixed(2)} V. Solve backward for unknown resistance R_x.`,
        targetLabel: 'R_x',
        targetUnit: 'Ω',
        expectedAnswer: R1,
        givenInfo: `v_o = ${vo.toFixed(2)} V`,
        hintFormula:
          'R_{\\parallel} = \\frac{R_a R_b}{R_a + R_b},\\quad v_{\\text{out}} = \\pm V_s \\frac{R_{\\text{load}}}{R_{\\text{series}} + R_{\\text{load}}}',
      };
    }

    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt:
        'Find output voltage v_o across parallel branch R₂ || R₃ using series-parallel reduction and VDR.',
      targetLabel: 'v_o',
      targetUnit: 'V',
      expectedAnswer: vo,
      hintFormula:
        'R_{\\parallel} = \\frac{R_a R_b}{R_a + R_b},\\quad v_{\\text{out}} = \\pm V_s \\frac{R_{\\text{load}}}{R_{\\text{series}} + R_{\\text{load}}}',
      intermediateFields: [
        {
          id: 'req',
          label: 'Parallel R₂ || R₃',
          unit: 'Ω',
          expected: roundClean((R2 * R3) / (R2 + R3), 3),
        },
      ],
    };
  }

  if (topology === 'midterm16-vccs') {
    // MidTerm 2016 Q1: Upward VCCS g*v2 on left, shunt R1, top R2 (+v2-), right grounded Vs!
    const Vs = randChoice([10, 12, 16, 20]);
    const R1 = randChoice([10, 20, 100]);
    const R2 = R1 === 100 ? 50 : randChoice([5, 10]);
    const g = R1 === 100 ? 0.04 : roundClean(0.25 / (R2 / 10), 3); // guarantees 1/R1 + 1/R2 - g > 0

    const netlist: CircuitNetlist = {
      id: uid('mod2-mt16-vccs'),
      title: 'MidTerm 2016 Benchmark · Single-Node Dependent VCCS',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 270, y: 80, showBadge: true },
        { id: '2', label: 'v₂', x: 470, y: 80 },
        { id: '0', label: 'GND', x: 270, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vccs',
          label: `${g} v_x`,
          type: 'VCCS',
          fromNode: '0',
          toNode: '1',
          value: g,
          controlNodes: ['1', '2'],
          controlVarLabel: 'v_x',
          waypoints: [
            { x: 100, y: 275 },
            { x: 100, y: 80 },
          ],
        },
        {
          id: 'r1',
          label: 'R₁',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: R1,
          showVoltageMarkers: true,
          voltageLabel: 'v_o',
        },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '1',
          toNode: '2',
          value: R2,
          showVoltageMarkers: true,
          voltageLabel: 'v_x',
        },
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '2',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 470, y: 80 },
            { x: 470, y: 275 },
          ],
        },
      ],
      viewBox: { width: 575, height: 345 },
    };

    const solved = solveCircuit(netlist);
    const vo = solved.nodeVoltages['1'].re;

    if (reverseSolve) {
      netlist.branches[0] = { ...netlist.branches[0], isUnknown: true, unknownSymbol: 'g v_x', label: 'g v_x' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Node voltage is measured at v_o = ${vo.toFixed(3)} V. Solve backward for transconductance g (A/V).`,
        targetLabel: 'g',
        targetUnit: 'S (A/V)',
        expectedAnswer: g,
        givenInfo: `v_o = ${vo.toFixed(3)} V`,
        hintFormula:
          '\\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}} \\quad (\\text{express control variables in terms of node voltages})',
      };
    }

    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt:
        'MidTerm 2016 Benchmark: Write KCL at node v₁ (with v_x = v_o − V_s) to find node voltage v_o across R₁, then compute control voltage v_x across R₂.',
      targetLabel: 'v_x',
      targetUnit: 'V',
      expectedAnswer: solved.branches['r2'].voltage.re,
      hintFormula:
        '\\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}} \\quad (\\text{express control variables in terms of node voltages})',
      intermediateFields: [
        {
          id: 'vo',
          label: 'Node voltage v_o (across R₁)',
          unit: 'V',
          expected: roundClean(vo, 3),
        },
      ],
    };
  }

  if (topology === 'midterm24-hbridge') {
    // MidTerm 2024 Q1 Two-Window H-Bridge KCL/KVL Drill
    const Vs = randChoice([15, 20, 30]);
    const R1 = randChoice([30, 60]);
    const R2 = randChoice([10, 20]);
    const Rbot = randChoice([10, 15]);
    const Itop = randChoice([0.5, 0.75, 1.0]);
    const Iright = randChoice([0.25, 0.5]);

    const netlist: CircuitNetlist = {
      id: uid('mod2-mt24-hb'),
      title: 'MidTerm 2024 Benchmark · Two-Window H-Bridge KCL/KVL',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 110, y: 80, showBadge: true },
        { id: '2', label: 'b', x: 270, y: 80, showBadge: true },
        { id: '3', label: 'c', x: 480, y: 80, showBadge: true },
        { id: '4', label: 'd', x: 480, y: 280, showBadge: true },
        { id: '0', label: 'GND', x: 270, y: 280, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'V₁',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 110, y: 80 },
            { x: 110, y: 280 },
          ],
        },
        { id: 'w_tl', label: 'Rail', type: 'WIRE', fromNode: '1', toNode: '2', value: 0 },
        { id: 'r1', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R1 },
        {
          id: 'itop',
          label: 'I₆',
          type: 'I',
          fromNode: '2',
          toNode: '3',
          value: Itop,
          showVoltageMarkers: true,
          voltageLabel: 'v₆',
        },
        {
          id: 'rbot',
          label: 'R₃',
          type: 'R',
          fromNode: '0',
          toNode: '4',
          value: Rbot,
          showVoltageMarkers: true,
          voltageLabel: 'v₃',
        },
        {
          id: 'r2',
          label: 'R₄',
          type: 'R',
          fromNode: '3',
          toNode: '4',
          value: R2,
          polarityFlipped: true,
          currentArrowReversed: true,
          showVoltageMarkers: true,
          voltageLabel: 'v₄',
          showCurrentArrow: true,
          currentLabel: 'i₄',
        },
        {
          id: 'iright',
          label: 'I₅',
          type: 'I',
          fromNode: '4',
          toNode: '3',
          value: Iright,
          waypoints: [
            { x: 620, y: 280 },
            { x: 620, y: 80 },
          ],
        },
      ],
      viewBox: { width: 720, height: 360 },
    };

    const solved = solveCircuit(netlist);
    const v6 = solved.branches['itop'].voltage.re;

    if (reverseSolve) {
      netlist.branches[4] = { ...netlist.branches[4], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Voltage across current source I₆ is measured as v₆ = ${v6.toFixed(2)} V. Solve backward for bottom resistor R_x (R₃).`,
        targetLabel: 'R_x',
        targetUnit: 'Ω',
        expectedAnswer: Rbot,
        givenInfo: `v₆ = ${v6.toFixed(2)} V`,
        hintFormula: '\\text{KCL: } \\sum i = 0,\\quad \\text{Ohm: } v = \\pm i R,\\quad \\text{KVL: } \\sum v = 0',
      };
    }

    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt:
        'MidTerm 2024 Benchmark: Use KCL at nodes c and d, Ohm’s Law on R₄ & R₃ (note flipped v₄!), and KVL around the outer loop to find signed v₆ across I₆.',
      targetLabel: 'v₆',
      targetUnit: 'V',
      expectedAnswer: v6,
      hintFormula: '\\text{KCL: } \\sum i = 0,\\quad \\text{Ohm: } v = \\pm i R,\\quad \\text{KVL: } \\sum v = 0',
      intermediateFields: [
        {
          id: 'i4',
          label: 'Current i₄ (in R₄)',
          unit: 'A',
          expected: roundClean(solved.branches['r2'].current.re, 3),
        },
        {
          id: 'v4',
          label: 'Voltage v₄ (across R₄)',
          unit: 'V',
          expected: roundClean(solved.branches['r2'].voltage.re, 3),
        },
        {
          id: 'v3',
          label: 'Voltage v₃ (across R₃)',
          unit: 'V',
          expected: roundClean(solved.branches['rbot'].voltage.re, 3),
        },
      ],
    };
  }

  if (topology === 'assign1-dual-source') {
    const J = randChoice([6, 8, 10, 12]);
    const E = randChoice([2, 4, 6, 8]);
    const R1 = randChoice([3, 4, 5]);
    const R2 = randChoice([6, 8, 10]);
    const R3 = randChoice([4, 8, 12]);
    const flipE = randBool();
    const revJ = randBool(0.35);

    const netlist: CircuitNetlist = {
      id: uid('mod2-a1'),
      title: 'Assignment 1 Dual-Source KCL/KVL Network',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 100, y: 80, showBadge: true },
        { id: '2', label: 'A', x: 320, y: 80, showBadge: true },
        { id: '3', label: 'c', x: 540, y: 80 },
        { id: '0', label: 'GND', x: 320, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'j_src',
          label: 'J',
          type: 'I',
          fromNode: '0',
          toNode: '1',
          value: J,
          currentArrowReversed: revJ,
          showVoltageMarkers: true,
          voltageLabel: 'v_J',
          waypoints: [
            { x: 100, y: 270 },
            { x: 100, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: R2,
          showCurrentArrow: true,
          currentLabel: 'i₂',
        },
        {
          id: 'r3',
          label: 'R₃',
          type: 'R',
          fromNode: '2',
          toNode: '3',
          value: R3,
          showVoltageMarkers: true,
          voltageLabel: 'v₃',
        },
        {
          id: 'e_src',
          label: 'E',
          type: 'V',
          fromNode: '3',
          toNode: '0',
          value: E,
          polarityFlipped: flipE,
          waypoints: [
            { x: 540, y: 80 },
            { x: 540, y: 270 },
          ],
        },
      ],
      viewBox: { width: 640, height: 340 },
    };

    const solved = solveCircuit(netlist);
    const vJ = solved.branches['j_src'].voltage.re;

    if (reverseSolve) {
      netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'R_x' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Multimeter across source J measures v_J = ${vJ.toFixed(3)} V. Solve backward for unknown resistor R_x (R₂).`,
        targetLabel: 'R_x',
        targetUnit: 'Ω',
        expectedAnswer: R2,
        givenInfo: `v_J = ${vJ.toFixed(3)} V`,
        hintFormula:
          '\\text{KCL: } \\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}},\\quad \\text{then KVL along the source branch}',
      };
    }

    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt:
        'Using KCL at node A and KVL around the left loop (Assignment 1), compute the voltage v_J across current source J.',
      targetLabel: 'v_J',
      targetUnit: 'V',
      expectedAnswer: vJ,
      hintFormula:
        '\\text{KCL: } \\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}},\\quad \\text{then KVL along the source branch}',
      intermediateFields: [
        {
          id: 'va',
          label: 'Node voltage v_A',
          unit: 'V',
          expected: roundClean(solved.nodeVoltages['2'].re, 3),
        },
        {
          id: 'i2',
          label: 'Branch current i₂',
          unit: 'A',
          expected: roundClean(solved.branches['r2'].current.re, 3),
        },
      ],
    };
  }

  if (topology === 'beyond-coupled') {
    const Vs = randChoice([12, 16, 20]);
    const Is = randChoice([2, 3, 4]);
    const R1 = randChoice([2, 4]);
    const R2 = randChoice([4, 6]);
    const R3 = 10;
    const g = randChoice([0.1, 0.2]);
    const mu = randChoice([2, 3]);

    const netlist: CircuitNetlist = {
      id: uid('mod2-beyond'),
      title: 'Honours Dual-Dependent Resistive Network',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 90, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 410, y: 80, showBadge: true },
        { id: '3', label: 'v₃', varName: 'v3', x: 590, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 410, y: 275, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          polarityFlipped: randBool(),
          waypoints: [
            { x: 90, y: 80 },
            { x: 90, y: 275 },
          ],
        },
        {
          id: 'r1',
          label: 'R₁',
          type: 'R',
          fromNode: '1',
          toNode: '2',
          value: R1,
          showVoltageMarkers: true,
          voltageLabel: 'v_x',
          waypoints: [{ x: 270, y: 80 }],
          symbolSegmentIndex: 0,
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        {
          id: 'vcvs',
          label: `${mu} v_x`,
          type: 'VCVS',
          fromNode: '3',
          toNode: '2',
          value: mu,
          controlNodes: ['1', '2'],
          controlVarLabel: 'v_x',
        },
        {
          id: 'vccs',
          label: `${g} v₂`,
          type: 'VCCS',
          fromNode: '0',
          toNode: '3',
          value: g,
          controlNodes: ['2', '0'],
          waypoints: [
            { x: 590, y: 275 },
            { x: 590, y: 80 },
          ],
        },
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
            { x: 750, y: 80 },
            { x: 750, y: 275 },
          ],
        },
        {
          id: 'is',
          label: 'Is',
          type: 'I',
          fromNode: '0',
          toNode: '2',
          value: Is,
          currentArrowReversed: randBool(),
          waypoints: [
            { x: 270, y: 275 },
            { x: 270, y: 80 },
          ],
        },
      ],
      viewBox: { width: 840, height: 350 },
    };

    const solved = solveCircuit(netlist);
    const vo = solved.nodeVoltages['3'].re;

    if (reverseSolve) {
      netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'μ v_x', label: 'μ v_x' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Given output node voltage v_o = ${vo.toFixed(3)} V, solve backward for VCVS gain μ.`,
        targetLabel: 'μ',
        targetUnit: 'V/V',
        expectedAnswer: mu,
        givenInfo: `v_o = ${vo.toFixed(3)} V`,
        hintFormula:
          'v_+ - v_- = (\\text{gain})\\cdot v_{\\text{ctrl}},\\quad \\sum_{\\text{supernode}} I_{\\text{leaving}} = \\sum_{\\text{supernode}} I_{\\text{entering}}',
      };
    }

    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt:
        'Beyond-Assignment Honours: Solve the coupled supernode (v₂, v₃) containing both a VCVS and VCCS to determine output voltage v_o.',
      targetLabel: 'v_o',
      targetUnit: 'V',
      expectedAnswer: vo,
      hintFormula:
        'v_+ - v_- = (\\text{gain})\\cdot v_{\\text{ctrl}},\\quad \\sum_{\\text{supernode}} I_{\\text{leaving}} = \\sum_{\\text{supernode}} I_{\\text{entering}}',
      intermediateFields: [
        {
          id: 'v2',
          label: 'Node voltage v₂',
          unit: 'V',
          expected: roundClean(solved.nodeVoltages['2'].re, 3),
        },
        {
          id: 'vx',
          label: 'Control voltage v_x',
          unit: 'V',
          expected: roundClean(solved.branches['r1'].voltage.re, 3),
        },
      ],
    };
  }

  if (topology === 'vccs-node') {
    const Is = randChoice([2, 3, 4, 6]);
    const R1 = randChoice([4, 6, 8, 10]);
    const R2 = randChoice([4, 6, 8, 12]);
    const g = randChoice([0.5, 1, 1.5, 2]);
    const revIs = randBool();

    const branches: CircuitBranch[] = [
      {
        id: 'is',
        label: 'Is',
        type: 'I',
        fromNode: '0',
        toNode: '1',
        value: Is,
        currentArrowReversed: revIs,
        waypoints: [
          { x: 90, y: 270 },
          { x: 90, y: 80 },
        ],
      },
      {
        id: 'r1',
        label: 'R₁',
        type: 'R',
        fromNode: '1',
        toNode: '0',
        value: R1,
        showVoltageMarkers: true,
        voltageLabel: 'v_x',
      },
      { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '2', value: R2 },
      {
        id: 'vccs',
        label: `${g} v_x`,
        type: 'VCCS',
        fromNode: '2',
        toNode: '0',
        value: g,
        controlNodes: ['1', '0'],
        controlVarLabel: 'v_x',
        currentArrowReversed: false,
      },
      {
        id: 'r3',
        label: 'R₃',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: 8,
        showVoltageMarkers: true,
        voltageLabel: 'v_o',
        waypoints: [
          { x: 550, y: 80 },
          { x: 550, y: 270 },
        ],
      },
    ];

    const netlist: CircuitNetlist = {
      id: uid('mod2-vccs'),
      title: 'Dependent VCCS Current Source Circuit',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 240, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 390, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 240, y: 270, isGround: true },
      ],
      branches,
      viewBox: { width: 650, height: 340 },
    };

    const solved = solveCircuit(netlist);
    const vo = solved.nodeVoltages['2'].re;

    if (reverseSolve) {
      netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'g v_x', label: 'g v_x' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Given output voltage v_o = ${vo.toFixed(2)} V, solve backward for transconductance gain g (A/V).`,
        targetLabel: 'g',
        targetUnit: 'S (A/V)',
        expectedAnswer: g,
        givenInfo: `v_o = ${vo.toFixed(2)} V`,
        hintFormula: '\\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}} \\text{ at each node (substitute control variable first)}',
      };
    }

    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt: 'Apply KCL and Ohm’s Law to find output node voltage v_o across R₃.',
      targetLabel: 'v_o',
      targetUnit: 'V',
      expectedAnswer: vo,
      hintFormula: '\\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}} \\text{ at each node (substitute control variable first)}',
      intermediateFields: [
        {
          id: 'vx',
          label: 'Control voltage v_x (v₁)',
          unit: 'V',
          expected: roundClean(solved.branches['r1'].voltage.re, 3),
        },
      ],
    };
  }

  if (topology === 'cccs-bridge') {
    const Is = randChoice([3, 4, 6]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    const beta = randChoice([2, 3, 4]);
    const revI = randBool();

    const branches: CircuitBranch[] = [
      {
        id: 'is',
        label: 'Is',
        type: 'I',
        fromNode: '0',
        toNode: '1',
        value: Is,
        currentArrowReversed: revI,
        waypoints: [
          { x: 90, y: 270 },
          { x: 90, y: 80 },
        ],
      },
      {
        id: 'r1',
        label: 'R₁',
        type: 'R',
        fromNode: '1',
        toNode: '0',
        value: R1,
        showCurrentArrow: true,
        currentLabel: 'i_a',
      },
      {
        id: 'cccs',
        label: `${beta} i_a`,
        type: 'CCCS',
        fromNode: '1',
        toNode: '2',
        value: beta,
        controlBranchId: 'r1',
        controlVarLabel: 'i_a',
        currentArrowReversed: false,
      },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        showVoltageMarkers: true,
        voltageLabel: 'v_o',
        waypoints: [
          { x: 440, y: 80 },
          { x: 440, y: 270 },
        ],
      },
    ];

    const netlist: CircuitNetlist = {
      id: uid('mod2-cccs'),
      title: 'Dependent CCCS Network',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', varName: 'v1', x: 230, y: 80, showBadge: true },
        { id: '2', label: 'v₂', varName: 'v2', x: 440, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 230, y: 270, isGround: true },
      ],
      branches,
      viewBox: { width: 590, height: 340 },
    };

    const solved = solveCircuit(netlist);
    const vo = solved.nodeVoltages['2'].re;

    if (reverseSolve) {
      netlist.branches[2] = { ...netlist.branches[2], isUnknown: true, unknownSymbol: 'β i_a', label: 'β i_a' };
      return {
        tier,
        topology,
        netlist,
        reverseSolve: true,
        questionPrompt: `Measured voltage across R₂ is v_o = ${vo.toFixed(2)} V. Solve backward for current gain β.`,
        targetLabel: 'β',
        targetUnit: 'A/A',
        expectedAnswer: beta,
        givenInfo: `v_o = ${vo.toFixed(2)} V`,
        hintFormula: '\\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}},\\quad v = i R',
      };
    }

    return {
      tier,
      topology,
      netlist,
      reverseSolve: false,
      questionPrompt: 'Use KCL at node v₁ to solve for i_a, then compute output voltage v_o across R₂.',
      targetLabel: 'v_o',
      targetUnit: 'V',
      expectedAnswer: vo,
      hintFormula: '\\sum I_{\\text{leaving}} = \\sum I_{\\text{entering}},\\quad v = i R',
      intermediateFields: [
        {
          id: 'ia',
          label: 'Control current i_a',
          unit: 'A',
          expected: roundClean(solved.branches['r1'].current.re, 3),
        },
      ],
    };
  }

  // 'vcvs-loop'
  const Vs = randChoice([10, 12, 16, 20]);
  const R1 = randChoice([2, 4, 6]);
  const R2 = randChoice([4, 6, 8]);
  const mu = randChoice([2, 3, 4]);
  const flipVs = randBool();

  const branches: CircuitBranch[] = [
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
        { x: 90, y: 270 },
      ],
    },
    {
      id: 'r1',
      label: 'R₁',
      type: 'R',
      fromNode: '1',
      toNode: '2',
      value: R1,
      showVoltageMarkers: true,
      voltageLabel: 'v_x',
    },
    {
      id: 'r2',
      label: 'R₂',
      type: 'R',
      fromNode: '2',
      toNode: '3',
      value: R2,
      showCurrentArrow: true,
      currentLabel: 'i_o',
    },
    {
      id: 'vcvs',
      label: `${mu} v_x`,
      type: 'VCVS',
      fromNode: '3',
      toNode: '0',
      value: mu,
      controlNodes: ['1', '2'],
      controlVarLabel: 'v_x',
      polarityFlipped: false,
      waypoints: [
        { x: 450, y: 80 },
        { x: 450, y: 270 },
      ],
    },
  ];

  const netlist: CircuitNetlist = {
    id: uid('mod2-vcvs'),
    title: 'Single-Loop Dependent VCVS Circuit',
    mode: 'dc',
    nodes: [
      { id: '1', label: 'a', x: 90, y: 80 },
      { id: '2', label: 'b', x: 250, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 450, y: 80 },
      { id: '0', label: 'GND', x: 250, y: 270, isGround: true },
    ],
    branches,
    viewBox: { width: 570, height: 340 },
  };

  const solved = solveCircuit(netlist);
  const io = solved.branches['r2'].current.re;

  if (reverseSolve) {
    netlist.branches[3] = { ...netlist.branches[3], isUnknown: true, unknownSymbol: 'μ v_x', label: 'μ v_x' };
    return {
      tier,
      topology,
      netlist,
      reverseSolve: true,
      questionPrompt: `Measured loop current is i_o = ${io.toFixed(2)} A. Solve backward for dependent voltage gain μ.`,
      targetLabel: 'μ',
      targetUnit: 'V/V',
      expectedAnswer: mu,
      givenInfo: `i_o = ${io.toFixed(2)} A`,
      hintFormula: '\\text{KVL: } \\sum \\Delta V_{\\text{loop}} = 0,\\quad \\text{substitute } v_{\\text{ctrl}} = i_{\\text{loop}} R_{\\text{ctrl}}',
    };
  }

  return {
    tier,
    topology,
    netlist,
    reverseSolve: false,
    questionPrompt:
      'Apply KVL around the single loop (expressing v_x = i_o R₁) to find loop current i_o, then compute control voltage v_x across R₁.',
    targetLabel: 'v_x',
    targetUnit: 'V',
    expectedAnswer: solved.branches['r1'].voltage.re,
    hintFormula: '\\text{KVL: } \\sum \\Delta V_{\\text{loop}} = 0,\\quad \\text{substitute } v_{\\text{ctrl}} = i_{\\text{loop}} R_{\\text{ctrl}}',
    intermediateFields: [
      {
        id: 'io',
        label: 'Loop current i_o',
        unit: 'A',
        expected: roundClean(io, 3),
      },
    ],
  };
}

export interface Mod2MeteringConfig {
  mode: 'voltmeter' | 'ammeter';
  Vs: number;
  R1: number;
  R2: number;
  meterR: number;
  tier?: DifficultyTier;
  R3?: number;
  R4?: number;
}

export function buildMod2MeteringNetlist(cfg: Mod2MeteringConfig): {
  netlist: CircuitNetlist;
  idealReading: number;
  actualReading: number;
  percentError: number;
  topologyTitle: string;
  walkthroughSteps: string[];
} {
  const { mode, Vs, R1, R2, meterR, tier = 1 } = cfg;
  const R3 = cfg.R3 ?? Math.max(1, Math.round(R2 * 0.5));
  const R4 = cfg.R4 ?? Math.max(1, Math.round(R1 * 1.5));

  if (mode === 'voltmeter') {
    if (tier === 2) {
      // Tier 2: Floating upper resistor R1 voltmeter loading
      const nodes: CircuitNode[] = [
        { id: '1', label: 'a', x: 100, y: 120, showBadge: true },
        { id: '2', label: 'b', x: 340, y: 120, showBadge: true },
        { id: '0', label: 'GND', x: 340, y: 290, isGround: true },
      ];
      const baseBranches: CircuitBranch[] = [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 100, y: 120 },
            { x: 100, y: 290 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
      ];
      const netlist: CircuitNetlist = {
        id: 'mod2-vm-t2',
        title: 'Tier 2 — Floating Branch Voltmeter Loading (across R₁)',
        mode: 'dc',
        nodes,
        branches: [
          ...baseBranches,
          {
            id: 'vm',
            label: 'VM',
            type: 'VOLTMETER',
            fromNode: '1',
            toNode: '2',
            value: meterR,
            waypoints: [
              { x: 100, y: 35 },
              { x: 340, y: 35 },
            ],
            symbolSegmentIndex: 1,
          },
        ],
        viewBox: { width: 470, height: 355 },
      };
      const ideal = Math.abs(solveCircuit({ ...netlist, branches: baseBranches }).branches['r1'].voltage.re);
      const actual = Math.abs(solveCircuit(netlist).branches['vm'].voltage.re);
      return {
        netlist,
        idealReading: ideal,
        actualReading: actual,
        percentError: ideal > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
        topologyTitle: 'Floating Upper-Resistor Voltmeter (V_ab)',
        walkthroughSteps: [
          `1. Voltmeter is placed in parallel with upper resistor R₁ (${R1} Ω), not ground.`,
          `2. Effective upper branch resistance drops to R_eff = R₁ || Rv.`,
          `3. Loaded reading V = Vs · R_eff / (R_eff + R₂) = ${actual.toFixed(3)} V.`,
        ],
      };
    }

    if (tier === 3) {
      // Tier 3: 3-resistor ladder voltmeter across R3
      const nodes: CircuitNode[] = [
        { id: '1', label: 'a', x: 95, y: 80 },
        { id: '2', label: 'b', x: 255, y: 80 },
        { id: '3', label: 'c', x: 415, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 255, y: 275, isGround: true },
      ];
      const baseBranches: CircuitBranch[] = [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 95, y: 80 },
            { x: 95, y: 275 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '3', value: R3 },
        { id: 'r4', label: 'R₄', type: 'R', fromNode: '3', toNode: '0', value: R4 },
      ];
      const netlist: CircuitNetlist = {
        id: 'mod2-vm-t3',
        title: 'Tier 3 — Two-Stage Ladder Voltmeter Loading',
        mode: 'dc',
        nodes,
        branches: [
          ...baseBranches,
          {
            id: 'vm',
            label: 'VM',
            type: 'VOLTMETER',
            fromNode: '3',
            toNode: '0',
            value: meterR,
            waypoints: [
              { x: 565, y: 80 },
              { x: 565, y: 275 },
            ],
          },
        ],
        viewBox: { width: 660, height: 345 },
      };
      const ideal = solveCircuit({ ...netlist, branches: baseBranches }).nodeVoltages['3'].re;
      const actual = solveCircuit(netlist).nodeVoltages['3'].re;
      return {
        netlist,
        idealReading: ideal,
        actualReading: actual,
        percentError: ideal > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
        topologyTitle: 'Two-Stage Ladder Voltmeter (Thévenin Method)',
        walkthroughSteps: [
          '1. Find Thévenin equivalent at port c–GND (with VM removed): V_oc = ideal V_c, R_Th = (R₁ || R₂ + R₃) || R₄.',
          '2. Apply VDR between R_Th and voltmeter Rv: V_loaded = V_oc · Rv / (R_Th + Rv).',
          `3. Loaded reading = ${actual.toFixed(3)} V.`,
        ],
      };
    }

    if (tier === 4) {
      // Tier 4: Norton current-source divider voltmeter
      const IsVal = roundClean(Vs / Math.max(100, R1), 4);
      const nodes: CircuitNode[] = [
        { id: '1', label: 'a', x: 225, y: 80, showBadge: true },
        { id: '2', label: 'b', x: 395, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 225, y: 275, isGround: true },
      ];
      const baseBranches: CircuitBranch[] = [
        {
          id: 'is',
          label: 'Is',
          type: 'I',
          fromNode: '0',
          toNode: '1',
          value: IsVal,
          waypoints: [
            { x: 90, y: 275 },
            { x: 90, y: 80 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '2', value: R3 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '0', value: R2 },
      ];
      const netlist: CircuitNetlist = {
        id: 'mod2-vm-t4',
        title: 'Tier 4 — Norton-Fed Voltmeter Loading',
        mode: 'dc',
        nodes,
        branches: [
          ...baseBranches,
          {
            id: 'vm',
            label: 'VM',
            type: 'VOLTMETER',
            fromNode: '2',
            toNode: '0',
            value: meterR,
            waypoints: [
              { x: 545, y: 80 },
              { x: 545, y: 275 },
            ],
          },
        ],
        viewBox: { width: 640, height: 345 },
      };
      const ideal = solveCircuit({ ...netlist, branches: baseBranches }).nodeVoltages['2'].re;
      const actual = solveCircuit(netlist).nodeVoltages['2'].re;
      return {
        netlist,
        idealReading: ideal,
        actualReading: actual,
        percentError: Math.abs(ideal) > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
        topologyTitle: 'Norton-Source Divider + Voltmeter Loading',
        walkthroughSteps: [
          '1. Convert Is || R₁ into equivalent Thévenin/series resistance (R₁ + R₂) in parallel with R₃ || Rv.',
          `2. Compute node voltage v_b under parallel load (R₃ || Rv) → ${actual.toFixed(3)} V.`,
        ],
      };
    }

    if (tier === 5) {
      // Tier 5: 4-Resistor Wheatstone Bridge Voltmeter across v_a - v_b!
      const RbrA = R1;
      const RbrB = Math.max(1000, Math.round(R2 * 1.5));
      const RbrC = Math.max(1000, Math.round(R1 * 0.5));
      const RbrD = R2;
      const nodes: CircuitNode[] = [
        { id: 'top', label: 'Vs+', x: 290, y: 70 },
        { id: 'a', label: 'a', x: 140, y: 190, showBadge: true },
        { id: 'b', label: 'b', x: 440, y: 190, showBadge: true },
        { id: '0', label: 'GND', x: 290, y: 315, isGround: true },
      ];
      const baseBranches: CircuitBranch[] = [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: 'top',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 50, y: 70 },
            { x: 50, y: 315 },
          ],
          symbolSegmentIndex: 1,
        },
        {
          id: 'r1',
          label: 'R₁',
          type: 'R',
          fromNode: 'top',
          toNode: 'a',
          value: RbrA,
          waypoints: [{ x: 140, y: 70 }],
          symbolSegmentIndex: 1,
        },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: 'a',
          toNode: '0',
          value: RbrB,
          waypoints: [{ x: 140, y: 315 }],
          symbolSegmentIndex: 0,
        },
        {
          id: 'r3',
          label: 'R₃',
          type: 'R',
          fromNode: 'top',
          toNode: 'b',
          value: RbrC,
          waypoints: [{ x: 440, y: 70 }],
          symbolSegmentIndex: 1,
        },
        {
          id: 'r4',
          label: 'R₄',
          type: 'R',
          fromNode: 'b',
          toNode: '0',
          value: RbrD,
          waypoints: [{ x: 440, y: 315 }],
          symbolSegmentIndex: 0,
        },
      ];
      const netlist: CircuitNetlist = {
        id: 'mod2-vm-t5',
        title: 'Tier 5 — Bridge Midpoint Voltmeter Loading (v_a − v_b)',
        mode: 'dc',
        nodes,
        branches: [
          ...baseBranches,
          { id: 'vm', label: 'VM', type: 'VOLTMETER', fromNode: 'a', toNode: 'b', value: meterR },
        ],
        viewBox: { width: 550, height: 380 },
      };
      const idealSolved = solveCircuit({ ...netlist, branches: baseBranches });
      const ideal = Math.abs(idealSolved.nodeVoltages['a'].re - idealSolved.nodeVoltages['b'].re);
      const actual = Math.abs(solveCircuit(netlist).branches['vm'].voltage.re);
      return {
        netlist,
        idealReading: ideal,
        actualReading: actual,
        percentError: Math.abs(ideal) > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
        topologyTitle: 'Wheatstone Bridge Midpoint Voltmeter Loading',
        walkthroughSteps: [
          '1. Across bridge terminals a–b, R_Th = (R₁ || R₂) + (R₃ || R₄).',
          `2. Ideal bridge difference |v_a − v_b| = ${ideal.toFixed(3)} V.`,
          `3. Loaded voltmeter reading |V_ab| = |V_oc| · Rv / (R_Th + Rv) = ${actual.toFixed(3)} V.`,
        ],
      };
    }

    if (tier >= 6) {
      // Tier 6: Honours Active Dependent VCCS Voltmeter Loading
      const gm = roundClean(0.25 / Math.max(100, R1), 6);
      const nodes: CircuitNode[] = [
        { id: '1', label: 'a', x: 100, y: 80 },
        { id: '2', label: 'b', x: 300, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 300, y: 275, isGround: true },
      ];
      const baseBranches: CircuitBranch[] = [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 100, y: 80 },
            { x: 100, y: 275 },
          ],
        },
        {
          id: 'r1',
          label: 'R₁',
          type: 'R',
          fromNode: '1',
          toNode: '2',
          value: R1,
          showVoltageMarkers: true,
          voltageLabel: 'v_x',
        },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        {
          id: 'vccs',
          label: 'g v_x',
          type: 'VCCS',
          fromNode: '0',
          toNode: '2',
          value: gm,
          controlNodes: ['1', '2'],
          waypoints: [
            { x: 455, y: 275 },
            { x: 455, y: 80 },
          ],
        },
      ];
      const netlist: CircuitNetlist = {
        id: 'mod2-vm-t6',
        title: 'Tier 6 — Honours Dependent-VCCS Voltmeter Loading',
        mode: 'dc',
        nodes,
        branches: [
          ...baseBranches,
          {
            id: 'vm',
            label: 'VM',
            type: 'VOLTMETER',
            fromNode: '2',
            toNode: '0',
            value: meterR,
            waypoints: [
              { x: 605, y: 80 },
              { x: 605, y: 275 },
            ],
          },
        ],
        viewBox: { width: 700, height: 345 },
      };
      const ideal = solveCircuit({ ...netlist, branches: baseBranches }).nodeVoltages['2'].re;
      const actual = solveCircuit(netlist).nodeVoltages['2'].re;
      return {
        netlist,
        idealReading: ideal,
        actualReading: actual,
        percentError: Math.abs(ideal) > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
        topologyTitle: 'Honours Dependent VCCS Voltmeter Loading',
        walkthroughSteps: [
          '1. Solve KCL with dependent current g(Vs − v_b) AND voltmeter conductance 1/Rv leaving node b.',
          `2. Active Thévenin resistance is reduced by dependent feedback → loaded reading = ${actual.toFixed(3)} V.`,
        ],
      };
    }

    // Tier 1 default voltmeter
    const idealNetlist: CircuitNetlist = {
      id: 'mod2-meter-ideal',
      title: 'Ideal Reference',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 100, y: 80 },
        { id: '2', label: 'b', x: 320, y: 80 },
        { id: '0', label: 'GND', x: 320, y: 270, isGround: true },
      ],
      branches: [
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '0', value: Vs },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
      ],
    };
    const idealReading = solveCircuit(idealNetlist).nodeVoltages['2'].re;
    const netlist: CircuitNetlist = {
      id: 'mod2-voltmeter',
      title: 'Tier 1 — Practical Voltmeter Loading Effect',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 90, y: 80 },
        { id: '2', label: 'b', x: 310, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 310, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: Vs,
          waypoints: [
            { x: 90, y: 80 },
            { x: 90, y: 270 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        {
          id: 'vm',
          label: 'VM',
          type: 'VOLTMETER',
          fromNode: '2',
          toNode: '0',
          value: meterR,
          waypoints: [
            { x: 480, y: 80 },
            { x: 480, y: 270 },
          ],
        },
      ],
      viewBox: { width: 580, height: 340 },
    };
    const actualReading = solveCircuit(netlist).nodeVoltages['2'].re;
    const percentError = Math.abs((actualReading - idealReading) / idealReading) * 100;
    return {
      netlist,
      idealReading,
      actualReading,
      percentError,
      topologyTitle: 'Basic 2-Resistor Divider + Voltmeter',
      walkthroughSteps: [
        `1. Voltmeter resistance Rv = ${Number.isFinite(meterR) ? `${meterR} Ω` : '∞'} sits in parallel with R₂ = ${R2} Ω.`,
        `2. R_eff = R₂ || Rv, lowering divider reading by ${percentError.toFixed(2)}% to ${actualReading.toFixed(3)} V.`,
      ],
    };
  }

  // AMMETER MODE across Tiers 1–6
  if (tier === 2) {
    // Tier 2: Ammeter inserted in ONE parallel branch (diverts current to sibling branch!)
    const nodes: CircuitNode[] = [
      { id: '1', label: 'a', x: 95, y: 80 },
      { id: '2', label: 'b', x: 255, y: 80 },
      { id: '3', label: 'c', x: 415, y: 80, showBadge: true },
      { id: '4', label: 'd', x: 415, y: 185 },
      { id: '0', label: 'GND', x: 255, y: 295, isGround: true },
    ];
    const makeBranches = (ra: number): CircuitBranch[] => [
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        waypoints: [
          { x: 95, y: 80 },
          { x: 95, y: 295 },
        ],
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
      { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
      { id: 'w23', label: 'Rail', type: 'WIRE', fromNode: '2', toNode: '3', value: 0 },
      { id: 'am', label: 'AM', type: ra === 0 ? 'AMMETER' : 'AMMETER', fromNode: '3', toNode: '4', value: ra },
      { id: 'r3', label: 'R₃', type: 'R', fromNode: '4', toNode: '0', value: R3 },
    ];
    const ideal = solveCircuit({ id: 'am2-id', title: '', mode: 'dc', nodes, branches: makeBranches(0) }).branches['am'].current.re;
    const netlist: CircuitNetlist = {
      id: 'mod2-am-t2',
      title: 'Tier 2 — Parallel-Branch Ammeter Current-Divider Shift',
      mode: 'dc',
      nodes,
      branches: makeBranches(meterR),
      viewBox: { width: 540, height: 365 },
    };
    const actual = solveCircuit(netlist).branches['am'].current.re;
    return {
      netlist,
      idealReading: ideal,
      actualReading: actual,
      percentError: Math.abs(ideal) > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
      topologyTitle: 'Parallel Branch Ammeter Burden Shift',
      walkthroughSteps: [
        `1. Inserting AM (Ra = ${meterR} Ω) in series with R₃ increases that branch resistance to R₃ + Ra.`,
        `2. More current diverts into sibling shunt R₂, lowering measured branch current to ${actual.toFixed(3)} A.`,
      ],
    };
  }

  if (tier >= 3 && tier <= 4) {
    // Tier 3–4: Norton current source ladder ammeter
    const IsVal = roundClean(Vs / Math.max(1, R1), 2);
    const nodes: CircuitNode[] = [
      { id: '1', label: 'a', x: 225, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 390, y: 80 },
      { id: '3', label: 'c', x: 540, y: 80 },
      { id: '0', label: 'GND', x: 225, y: 275, isGround: true },
    ];
    const makeBranches = (ra: number): CircuitBranch[] => [
      {
        id: 'is',
        label: 'Is',
        type: 'I',
        fromNode: '0',
        toNode: '1',
        value: IsVal,
        waypoints: [
          { x: 90, y: 275 },
          { x: 90, y: 80 },
        ],
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '0', value: R1 },
      { id: 'r2', label: 'R₂', type: 'R', fromNode: '1', toNode: '2', value: R2 },
      { id: 'am', label: 'AM', type: 'AMMETER', fromNode: '2', toNode: '3', value: ra },
      {
        id: 'r3',
        label: 'R₃',
        type: 'R',
        fromNode: '3',
        toNode: '0',
        value: R3,
        waypoints: [
          { x: 540, y: 80 },
          { x: 540, y: 275 },
        ],
      },
    ];
    const ideal = solveCircuit({ id: 'am3-id', title: '', mode: 'dc', nodes, branches: makeBranches(0) }).branches['am'].current.re;
    const netlist: CircuitNetlist = {
      id: `mod2-am-t${tier}`,
      title: `Tier ${tier} — Norton Divider Ammeter Burden`,
      mode: 'dc',
      nodes,
      branches: makeBranches(meterR),
      viewBox: { width: 640, height: 345 },
    };
    const actual = solveCircuit(netlist).branches['am'].current.re;
    return {
      netlist,
      idealReading: ideal,
      actualReading: actual,
      percentError: Math.abs(ideal) > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
      topologyTitle: 'Current-Source Divider + Ammeter Burden',
      walkthroughSteps: [
        `1. By CDR, I_load = Is · R₁ / (R₁ + R₂ + R₃ + Ra).`,
        `2. Burden Ra = ${meterR} Ω lowers measured current to ${actual.toFixed(3)} A.`,
      ],
    };
  }

  if (tier === 5) {
    // Tier 5: Bridge center ammeter between a and b
    const nodes: CircuitNode[] = [
      { id: 'top', label: 'Vs+', x: 290, y: 70 },
      { id: 'a', label: 'a', x: 140, y: 190, showBadge: true },
      { id: 'b', label: 'b', x: 440, y: 190, showBadge: true },
      { id: '0', label: 'GND', x: 290, y: 315, isGround: true },
    ];
    const makeBranches = (ra: number): CircuitBranch[] => [
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: 'top',
        toNode: '0',
        value: Vs,
        waypoints: [
          { x: 50, y: 70 },
          { x: 50, y: 315 },
        ],
        symbolSegmentIndex: 1,
      },
      {
        id: 'r1',
        label: 'R₁',
        type: 'R',
        fromNode: 'top',
        toNode: 'a',
        value: R1,
        waypoints: [{ x: 140, y: 70 }],
        symbolSegmentIndex: 1,
      },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: 'a',
        toNode: '0',
        value: R2 + 2,
        waypoints: [{ x: 140, y: 315 }],
        symbolSegmentIndex: 0,
      },
      {
        id: 'r3',
        label: 'R₃',
        type: 'R',
        fromNode: 'top',
        toNode: 'b',
        value: Math.max(1, R1 * 2),
        waypoints: [{ x: 440, y: 70 }],
        symbolSegmentIndex: 1,
      },
      {
        id: 'r4',
        label: 'R₄',
        type: 'R',
        fromNode: 'b',
        toNode: '0',
        value: R2,
        waypoints: [{ x: 440, y: 315 }],
        symbolSegmentIndex: 0,
      },
      { id: 'am', label: 'AM', type: 'AMMETER', fromNode: 'a', toNode: 'b', value: ra },
    ];
    const ideal = solveCircuit({ id: 'am5-id', title: '', mode: 'dc', nodes, branches: makeBranches(0) }).branches['am'].current.re;
    const netlist: CircuitNetlist = {
      id: 'mod2-am-t5',
      title: 'Tier 5 — Bridge-Crossbar Ammeter Loading',
      mode: 'dc',
      nodes,
      branches: makeBranches(meterR),
      viewBox: { width: 550, height: 380 },
    };
    const actual = solveCircuit(netlist).branches['am'].current.re;
    return {
      netlist,
      idealReading: ideal,
      actualReading: actual,
      percentError: Math.abs(ideal) > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
      topologyTitle: 'Wheatstone Bridge Crossbar Ammeter',
      walkthroughSteps: [
        '1. Across bridge nodes a–b, compute open-circuit V_oc = v_a − v_b and R_Th = (R₁ || R₂) + (R₃ || R₄).',
        `2. Ammeter current I_m = V_oc / (R_Th + Ra) = ${actual.toFixed(3)} A.`,
      ],
    };
  }

  if (tier >= 6) {
    // Tier 6: Honours Active Dependent VCCS Ammeter Burden
    const gm = 0.05;
    const nodes: CircuitNode[] = [
      { id: '1', label: 'a', x: 95, y: 80 },
      { id: '2', label: 'b', x: 265, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 445, y: 80 },
      { id: '0', label: 'GND', x: 265, y: 275, isGround: true },
    ];
    const makeBranches = (ra: number): CircuitBranch[] => [
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        waypoints: [
          { x: 95, y: 80 },
          { x: 95, y: 275 },
        ],
      },
      {
        id: 'r1',
        label: 'R₁',
        type: 'R',
        fromNode: '1',
        toNode: '2',
        value: R1,
        showVoltageMarkers: true,
        voltageLabel: 'v_x',
      },
      { id: 'am', label: 'AM', type: 'AMMETER', fromNode: '2', toNode: '3', value: ra },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '3',
        toNode: '0',
        value: R2,
        waypoints: [
          { x: 445, y: 80 },
          { x: 445, y: 275 },
        ],
      },
      {
        id: 'vccs',
        label: '0.05 v_x',
        type: 'VCCS',
        fromNode: '0',
        toNode: '2',
        value: gm,
        controlNodes: ['1', '2'],
      },
    ];
    const ideal = solveCircuit({ id: 'am6-id', title: '', mode: 'dc', nodes, branches: makeBranches(0) }).branches['am'].current.re;
    const netlist: CircuitNetlist = {
      id: 'mod2-am-t6',
      title: 'Tier 6 — Honours Dependent-VCCS Ammeter Burden',
      mode: 'dc',
      nodes,
      branches: makeBranches(meterR),
      viewBox: { width: 550, height: 345 },
    };
    const actual = solveCircuit(netlist).branches['am'].current.re;
    return {
      netlist,
      idealReading: ideal,
      actualReading: actual,
      percentError: Math.abs(ideal) > 1e-9 ? Math.abs((actual - ideal) / ideal) * 100 : 0,
      topologyTitle: 'Honours Active VCCS Ammeter Burden',
      walkthroughSteps: [
        '1. Write KCL at node b including dependent injection g(Vs − v_b) and ammeter branch current (v_b − 0)/(R₂ + Ra).',
        `2. Loaded ammeter current I = ${actual.toFixed(3)} A.`,
      ],
    };
  }

  // Tier 1 default ammeter
  const idealNetlist: CircuitNetlist = {
    id: 'mod2-meter-ideal-am',
    title: 'Ideal Reference',
    mode: 'dc',
    nodes: [
      { id: '1', label: 'a', x: 100, y: 80 },
      { id: '2', label: 'b', x: 320, y: 80 },
      { id: '0', label: 'GND', x: 320, y: 270, isGround: true },
    ],
    branches: [
      { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '0', value: Vs },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
      { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
    ],
  };
  const idealReading = solveCircuit(idealNetlist).branches['r2'].current.re;
  const netlist: CircuitNetlist = {
    id: 'mod2-ammeter',
    title: 'Tier 1 — Practical Ammeter Burden Effect',
    mode: 'dc',
    nodes: [
      { id: '1', label: 'a', x: 90, y: 80 },
      { id: '2', label: 'b', x: 310, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 480, y: 80 },
      { id: '0', label: 'GND', x: 310, y: 270, isGround: true },
    ],
    branches: [
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        waypoints: [
          { x: 90, y: 80 },
          { x: 90, y: 270 },
        ],
      },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
      { id: 'am', label: 'AM', type: 'AMMETER', fromNode: '2', toNode: '3', value: meterR },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '3',
        toNode: '0',
        value: R2,
        waypoints: [
          { x: 480, y: 80 },
          { x: 480, y: 270 },
        ],
      },
    ],
    viewBox: { width: 580, height: 340 },
  };
  const actualReading = solveCircuit(netlist).branches['r2'].current.re;
  const percentError = Math.abs((actualReading - idealReading) / idealReading) * 100;
  return {
    netlist,
    idealReading,
    actualReading,
    percentError,
    topologyTitle: 'Basic Series Loop + Ammeter',
    walkthroughSteps: [
      `1. Ammeter burden Ra = ${meterR} Ω sits in series with R₁ + R₂.`,
      `2. Loaded loop current I = Vs / (R₁ + R₂ + Ra) = ${actualReading.toFixed(3)} A (${percentError.toFixed(2)}% error).`,
    ],
  };
}
