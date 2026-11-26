import type { CircuitBranch, CircuitNetlist, CircuitNode, DifficultyTier, ElementType } from '../types';
import { solveCircuit } from '../solver';
import { randBool, randChoice, roundClean, uid } from './helpers';

// ============================================================================
// MODULE 1: Circuit Elements, Variables, PSC & Tellegen & Rates (Tiers 1–6)
// ============================================================================

export interface Mod1PSCDrill {
  kind: 'psc-single';
  tier: DifficultyTier;
  netlist: CircuitNetlist;
  elementType: ElementType;
  vVal: number;
  iVal: number;
  arrowEntersPositive: boolean;
  absorbedPower: number;
  isAbsorbing: boolean;
  orientation: 'horizontal' | 'vertical';
  polarityFlipped: boolean;
  currentArrowReversed: boolean;
  targetBranchId?: string;
  targetBranchLabel?: string;
  contextHint?: string;
}

export function generateMod1PSCProblem(tier: DifficultyTier = 1): Mod1PSCDrill {
  // Tier 1: Pure isolated single element (cleanest concept teaching, zero clutter)
  if (tier === 1) {
    const elementType: ElementType = randChoice(['R', 'V', 'I']);
    const orientation = randChoice<'horizontal' | 'vertical'>(['horizontal', 'vertical']);
    const polarityFlipped = randBool(0.25);
    const currentArrowReversed = randBool(0.25);
    const vVal = randChoice([4, 6, 8, 10, 12, 16, 20]);
    const iVal = randChoice([1, 2, 3, 4, 5]);

    const arrowEntersPositive = Boolean(!polarityFlipped) === Boolean(!currentArrowReversed);
    const pscSign = arrowEntersPositive ? 1 : -1;
    const absorbedPower = Number((pscSign * vVal * iVal).toFixed(3));
    const isAbsorbing = absorbedPower >= 0;

    const nodes: CircuitNode[] =
      orientation === 'vertical'
        ? [
            { id: 'n1', label: 'a', x: 260, y: 55, showBadge: true, badgeOffset: { dx: 0, dy: -22 } },
            { id: 'n2', label: 'b', x: 260, y: 265, showBadge: true, badgeOffset: { dx: 0, dy: 24 } },
          ]
        : [
            { id: 'n1', label: 'a', x: 115, y: 160, showBadge: true, badgeOffset: { dx: -26, dy: 0 } },
            { id: 'n2', label: 'b', x: 405, y: 160, showBadge: true, badgeOffset: { dx: 26, dy: 0 } },
          ];

    const branch: CircuitBranch = {
      id: 'elem1',
      label: 'Element X',
      type: elementType,
      fromNode: 'n1',
      toNode: 'n2',
      value: Math.abs(vVal),
      customValueText: '',
      polarityFlipped,
      currentArrowReversed,
      showVoltageMarkers: true,
      showCurrentArrow: true,
      voltageLabel: `v = ${vVal} V`,
      currentLabel: `i = ${iVal} A`,
    };

    return {
      kind: 'psc-single',
      tier,
      netlist: {
        id: uid('mod1-psc-t1'),
        title: 'Tier 1 — Single-Element PSC Foundation',
        mode: 'dc',
        nodes,
        branches: [branch],
        viewBox: { width: 520, height: 320 },
      },
      elementType,
      vVal,
      iVal,
      arrowEntersPositive,
      absorbedPower,
      isAbsorbing,
      orientation,
      polarityFlipped,
      currentArrowReversed,
      targetBranchId: 'elem1',
      targetBranchLabel: 'Element X',
      contextHint: 'Inspect how the current arrow enters the + / − terminals of the single element.',
    };
  }

  // Tiers 2–6: Highlighted target element embedded in progressively richer real MNA-solved circuits
  let fallbackDrill!: Mod1PSCDrill;
  for (let attempt = 0; attempt < 20; attempt++) {
  let netlist: CircuitNetlist;
  let targetId = 'r1';
  let contextHint = '';

  if (tier === 2) {
    // Tier 2: 2-element closed loop (source left or right)
    const Vs = randChoice([12, 16, 20, 24]);
    const R1 = randChoice([3, 4, 6, 8]);
    const swapSides = randBool();
    const flipTarget = randBool(0.5);
    const revTarget = randBool(0.5);
    const targetIsSource = randBool(0.45);
    targetId = targetIsSource ? 'vs' : 'r1';

    const leftX = 120;
    const rightX = 400;
    const nodes: CircuitNode[] = [
      { id: '1', label: 'a', x: leftX, y: 80, showBadge: true },
      { id: '2', label: 'b', x: rightX, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: swapSides ? leftX : rightX, y: 270, isGround: true },
    ];

    const branches: CircuitBranch[] = [
      {
        id: 'top_wire',
        label: 'Top Rail',
        type: 'WIRE',
        fromNode: '1',
        toNode: '2',
        value: 0,
      },
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: swapSides ? '2' : '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: targetIsSource ? flipTarget : randBool(0.35),
        currentArrowReversed: targetIsSource ? revTarget : false,
        showVoltageMarkers: targetIsSource,
        showCurrentArrow: targetIsSource,
        voltageLabel: targetIsSource ? 'v' : undefined,
        currentLabel: targetIsSource ? 'i' : undefined,
        waypoints: swapSides
          ? undefined
          : [
              { x: leftX, y: 80 },
              { x: leftX, y: 270 },
            ],
      },
      {
        id: 'r1',
        label: 'R₁',
        type: 'R',
        fromNode: swapSides ? '1' : '2',
        toNode: '0',
        value: R1,
        polarityFlipped: !targetIsSource ? flipTarget : false,
        currentArrowReversed: !targetIsSource ? revTarget : false,
        showVoltageMarkers: !targetIsSource,
        showCurrentArrow: !targetIsSource,
        voltageLabel: !targetIsSource ? 'v' : undefined,
        currentLabel: !targetIsSource ? 'i' : undefined,
        waypoints: swapSides
          ? [
              { x: leftX, y: 80 },
              { x: leftX, y: 270 },
            ]
          : undefined,
      },
    ];

    netlist = {
      id: uid('mod1-psc-t2'),
      title: 'Tier 2 — Two-Element Single Loop PSC',
      mode: 'dc',
      nodes,
      branches,
      viewBox: { width: 540, height: 340 },
    };
    contextHint = `Target element ${targetIsSource ? 'Vs' : 'R₁'} is inside a 2-element closed loop.`;
  } else if (tier === 3) {
    // Tier 3: 3-element divider loop with moved target & polarity/arrow reversals
    const Vs = randChoice([12, 18, 24, 30]);
    const R1 = randChoice([2, 4, 6]);
    const R2 = randChoice([4, 6, 8]);
    targetId = randChoice(['vs', 'r1', 'r2']);
    const flip = randBool(0.6);
    const rev = randBool(0.6);

    const nodes: CircuitNode[] = [
      { id: '1', label: 'a', x: 100, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 340, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 340, y: 275, isGround: true },
    ];
    const branches: CircuitBranch[] = [
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: targetId === 'vs' ? flip : false,
        currentArrowReversed: targetId === 'vs' ? rev : false,
        showVoltageMarkers: targetId === 'vs',
        showCurrentArrow: targetId === 'vs',
        voltageLabel: targetId === 'vs' ? 'v' : undefined,
        currentLabel: targetId === 'vs' ? 'i' : undefined,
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
        polarityFlipped: targetId === 'r1' ? flip : false,
        currentArrowReversed: targetId === 'r1' ? rev : false,
        showVoltageMarkers: targetId === 'r1',
        showCurrentArrow: targetId === 'r1',
        voltageLabel: targetId === 'r1' ? 'v' : undefined,
        currentLabel: targetId === 'r1' ? 'i' : undefined,
      },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        polarityFlipped: targetId === 'r2' ? flip : false,
        currentArrowReversed: targetId === 'r2' ? rev : false,
        showVoltageMarkers: targetId === 'r2',
        showCurrentArrow: targetId === 'r2',
        voltageLabel: targetId === 'r2' ? 'v' : undefined,
        currentLabel: targetId === 'r2' ? 'i' : undefined,
      },
    ];
    netlist = {
      id: uid('mod1-psc-t3'),
      title: 'Tier 3 — 3-Element Series-Shunt PSC',
      mode: 'dc',
      nodes,
      branches,
      viewBox: { width: 490, height: 345 },
    };
    contextHint = `Watch reversed signs on target branch (${targetId.toUpperCase()}) inside this 3-element loop.`;
  } else if (tier === 4) {
    // Tier 4: 4-element 2-loop circuit with 2 sources (Vs, R1, R2, Is)
    const Vs = randChoice([12, 16, 20, 24]);
    const Is = randChoice([2, 3, 4]);
    const R1 = randChoice([4, 6, 8]);
    const R2 = randChoice([4, 6, 8]);
    targetId = randChoice(['r1', 'r2', 'is', 'vs']);
    const flip = randBool(0.6);
    const rev = randBool(0.6);

    const nodes: CircuitNode[] = [
      { id: '1', label: 'a', x: 100, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 300, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 300, y: 275, isGround: true },
    ];
    const branches: CircuitBranch[] = [
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: targetId === 'vs' ? flip : randBool(0.35),
        currentArrowReversed: targetId === 'vs' ? rev : false,
        showVoltageMarkers: targetId === 'vs',
        showCurrentArrow: targetId === 'vs',
        voltageLabel: targetId === 'vs' ? 'v' : undefined,
        currentLabel: targetId === 'vs' ? 'i' : undefined,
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
        polarityFlipped: targetId === 'r1' ? flip : false,
        currentArrowReversed: targetId === 'r1' ? rev : false,
        showVoltageMarkers: targetId === 'r1',
        showCurrentArrow: targetId === 'r1',
        voltageLabel: targetId === 'r1' ? 'v' : undefined,
        currentLabel: targetId === 'r1' ? 'i' : undefined,
      },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        polarityFlipped: targetId === 'r2' ? flip : false,
        currentArrowReversed: targetId === 'r2' ? rev : false,
        showVoltageMarkers: targetId === 'r2',
        showCurrentArrow: targetId === 'r2',
        voltageLabel: targetId === 'r2' ? 'v' : undefined,
        currentLabel: targetId === 'r2' ? 'i' : undefined,
      },
      {
        id: 'is',
        label: 'Is',
        type: 'I',
        fromNode: '0',
        toNode: '2',
        value: Is,
        polarityFlipped: targetId === 'is' ? flip : false,
        currentArrowReversed: targetId === 'is' ? rev : randBool(0.4),
        showVoltageMarkers: targetId === 'is',
        showCurrentArrow: targetId === 'is',
        voltageLabel: targetId === 'is' ? 'v' : undefined,
        currentLabel: targetId === 'is' ? 'i' : undefined,
        waypoints: [
          { x: 490, y: 275 },
          { x: 490, y: 80 },
        ],
      },
    ];
    netlist = {
      id: uid('mod1-psc-t4'),
      title: 'Tier 4 — Two-Loop Multi-Source PSC',
      mode: 'dc',
      nodes,
      branches,
      viewBox: { width: 590, height: 345 },
    };
    contextHint = `Evaluate PSC on highlighted element (${targetId.toUpperCase()}) inside a 2-loop network.`;
  } else if (tier === 5) {
    // Tier 5: MidTerm 2024 Q1 Two-Window H-Bridge Topology!
    const Vs = randChoice([15, 20, 25]);
    const R1 = randChoice([30, 60]);
    const R2 = randChoice([10, 20]);
    const Rbot = randChoice([10, 15]);
    const Itop = randChoice([0.5, 0.75, 1.0]);
    const Iright = randChoice([0.25, 0.5]);
    targetId = randChoice(['r2', 'itop', 'rbot', 'iright', 'vs']);

    const nodes: CircuitNode[] = [
      { id: '1', label: 'a', x: 110, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 270, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 480, y: 80, showBadge: true },
      { id: '4', label: 'd', x: 480, y: 280, showBadge: true },
      { id: '0', label: 'GND', x: 270, y: 280, isGround: true },
    ];
    const branches: CircuitBranch[] = [
      {
        id: 'vs',
        label: 'V₁',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: targetId === 'vs' ? randBool(0.6) : false,
        currentArrowReversed: targetId === 'vs' ? randBool(0.6) : false,
        showVoltageMarkers: targetId === 'vs',
        showCurrentArrow: targetId === 'vs',
        voltageLabel: targetId === 'vs' ? 'v' : undefined,
        currentLabel: targetId === 'vs' ? 'i' : undefined,
        waypoints: [
          { x: 110, y: 80 },
          { x: 110, y: 280 },
        ],
      },
      { id: 'w_top', label: 'Rail', type: 'WIRE', fromNode: '1', toNode: '2', value: 0 },
      {
        id: 'r1',
        label: 'R₂',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R1,
        showVoltageMarkers: false,
        showCurrentArrow: false,
      },
      {
        id: 'itop',
        label: 'I₆',
        type: 'I',
        fromNode: '2',
        toNode: '3',
        value: Itop,
        polarityFlipped: targetId === 'itop' ? randBool(0.5) : false,
        currentArrowReversed: targetId === 'itop' ? randBool(0.5) : false,
        showVoltageMarkers: targetId === 'itop',
        showCurrentArrow: targetId === 'itop',
        voltageLabel: targetId === 'itop' ? 'v' : undefined,
        currentLabel: targetId === 'itop' ? 'i' : undefined,
      },
      {
        id: 'rbot',
        label: 'R₃',
        type: 'R',
        fromNode: '0',
        toNode: '4',
        value: Rbot,
        polarityFlipped: targetId === 'rbot' ? randBool(0.5) : false,
        currentArrowReversed: targetId === 'rbot' ? randBool(0.5) : false,
        showVoltageMarkers: targetId === 'rbot',
        showCurrentArrow: targetId === 'rbot',
        voltageLabel: targetId === 'rbot' ? 'v' : undefined,
        currentLabel: targetId === 'rbot' ? 'i' : undefined,
      },
      {
        id: 'r2',
        label: 'R₄',
        type: 'R',
        fromNode: '3',
        toNode: '4',
        value: R2,
        // MidTerm 2024 Q1 signature flipped V4 (- on top, + on bottom) and upward I4!
        polarityFlipped: true,
        currentArrowReversed: true,
        showVoltageMarkers: targetId === 'r2',
        showCurrentArrow: targetId === 'r2',
        voltageLabel: targetId === 'r2' ? 'v' : undefined,
        currentLabel: targetId === 'r2' ? 'i' : undefined,
      },
      {
        id: 'iright',
        label: 'I₅',
        type: 'I',
        fromNode: '4',
        toNode: '3',
        value: Iright,
        polarityFlipped: targetId === 'iright' ? randBool(0.5) : false,
        currentArrowReversed: targetId === 'iright' ? randBool(0.5) : false,
        showVoltageMarkers: targetId === 'iright',
        showCurrentArrow: targetId === 'iright',
        voltageLabel: targetId === 'iright' ? 'v' : undefined,
        currentLabel: targetId === 'iright' ? 'i' : undefined,
        waypoints: [
          { x: 620, y: 280 },
          { x: 620, y: 80 },
        ],
      },
    ];
    netlist = {
      id: uid('mod1-psc-t5'),
      title: 'Tier 5 — MidTerm 2024 H-Bridge PSC',
      mode: 'dc',
      nodes,
      branches,
      viewBox: { width: 720, height: 360 },
    };
    contextHint = `MidTerm 2024 Q1 H-Bridge: inspect target branch (${targetId.toUpperCase()}) with active reference markers.`;
  } else {
    // Tier 6: Honours dependent-source two-window bridge with decimal values
    const Vs = randChoice([14.5, 18.5, 22.5]);
    const g = randChoice([0.2, 0.25, 0.3]);
    const R1 = randChoice([8, 12]);
    const Rbot = randChoice([4, 6]);
    const R2 = randChoice([10, 12]);
    const Iright = randChoice([1.5, 2.5]);
    targetId = randChoice(['vccs', 'r2', 'rbot', 'vs']);

    const nodes: CircuitNode[] = [
      { id: '1', label: 'a', x: 110, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 270, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 480, y: 80, showBadge: true },
      { id: '4', label: 'd', x: 480, y: 280, showBadge: true },
      { id: '0', label: 'GND', x: 270, y: 280, isGround: true },
    ];
    const branches: CircuitBranch[] = [
      {
        id: 'vs',
        label: 'Vs',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: targetId === 'vs' ? randBool(0.6) : false,
        currentArrowReversed: targetId === 'vs' ? randBool(0.6) : false,
        showVoltageMarkers: targetId === 'vs',
        showCurrentArrow: targetId === 'vs',
        voltageLabel: targetId === 'vs' ? 'v' : undefined,
        currentLabel: targetId === 'vs' ? 'i' : undefined,
        waypoints: [
          { x: 110, y: 80 },
          { x: 110, y: 280 },
        ],
      },
      { id: 'w_top', label: 'Rail', type: 'WIRE', fromNode: '1', toNode: '2', value: 0 },
      { id: 'r1', label: 'R₁', type: 'R', fromNode: '2', toNode: '0', value: R1 },
      {
        id: 'vccs',
        label: `${g} v_a`,
        type: 'VCCS',
        fromNode: '2',
        toNode: '3',
        value: g,
        controlNodes: ['1', '0'],
        controlVarLabel: 'v_a',
        polarityFlipped: targetId === 'vccs' ? randBool(0.6) : true,
        currentArrowReversed: targetId === 'vccs' ? randBool(0.6) : false,
        showVoltageMarkers: targetId === 'vccs',
        showCurrentArrow: targetId === 'vccs',
        voltageLabel: targetId === 'vccs' ? 'v' : undefined,
        currentLabel: targetId === 'vccs' ? 'i' : undefined,
      },
      {
        id: 'rbot',
        label: 'R₃',
        type: 'R',
        fromNode: '0',
        toNode: '4',
        value: Rbot,
        polarityFlipped: targetId === 'rbot' ? randBool(0.6) : true,
        currentArrowReversed: targetId === 'rbot' ? randBool(0.6) : false,
        showVoltageMarkers: targetId === 'rbot',
        showCurrentArrow: targetId === 'rbot',
        voltageLabel: targetId === 'rbot' ? 'v' : undefined,
        currentLabel: targetId === 'rbot' ? 'i' : undefined,
      },
      {
        id: 'r2',
        label: 'R₂',
        type: 'R',
        fromNode: '3',
        toNode: '4',
        value: R2,
        polarityFlipped: targetId === 'r2' ? randBool(0.6) : true,
        currentArrowReversed: targetId === 'r2' ? randBool(0.6) : true,
        showVoltageMarkers: targetId === 'r2',
        showCurrentArrow: targetId === 'r2',
        voltageLabel: targetId === 'r2' ? 'v' : undefined,
        currentLabel: targetId === 'r2' ? 'i' : undefined,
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
    ];
    netlist = {
      id: uid('mod1-psc-t6'),
      title: 'Tier 6 — Honours Dependent H-Bridge PSC',
      mode: 'dc',
      nodes,
      branches,
      viewBox: { width: 720, height: 360 },
    };
    contextHint = `Honours Dependent Bridge: check non-standard reference polarities on ${targetId.toUpperCase()}.`;
  }

  const solved = solveCircuit(netlist);
  const res = solved.branches[targetId];
  const targetBranch = netlist.branches.find((b) => b.id === targetId)!;
  const vVal = roundClean(res.voltage.re, 2);
  const iVal = roundClean(res.current.re, 3);
  const arrowEntersPositive = res.arrowEntersPositive;
  const absorbedPower = roundClean(res.powerP, 3);
  const isAbsorbing = absorbedPower >= 0;

  const result: Mod1PSCDrill = {
    kind: 'psc-single',
    tier,
    netlist,
    elementType: targetBranch.type,
    vVal,
    iVal,
    arrowEntersPositive,
    absorbedPower,
    isAbsorbing,
    orientation: targetBranch.id === 'r1' && tier === 3 ? 'horizontal' : targetBranch.id === 'itop' || targetBranch.id === 'rbot' || targetBranch.id === 'vccs' ? 'horizontal' : 'vertical',
    polarityFlipped: Boolean(targetBranch.polarityFlipped),
    currentArrowReversed: Boolean(targetBranch.currentArrowReversed),
    targetBranchId: targetId,
    targetBranchLabel: targetBranch.label,
    contextHint,
  };
  if (Math.abs(absorbedPower) >= 0.05) return result;
  fallbackDrill = result;
  }
  return fallbackDrill;
}

export interface Mod1TellegenDrill {
  kind: 'tellegen-network';
  tier: DifficultyTier;
  reverseSolve: boolean;
  netlist: CircuitNetlist;
  unknownBranchId: string;
  unknownKind: 'power' | 'voltage' | 'current';
  unknownLabel: string;
  expectedValue: number;
  unit: string;
  branchSummaries: Array<{
    id: string;
    label: string;
    v: number;
    i: number;
    arrowEntersPositive: boolean;
    absorbedP: number;
  }>;
  intermediatePrompts: Array<{
    id: string;
    label: string;
    unit: string;
    expected: number;
  }>;
  reverseGivenText?: string;
}

export function generateMod1TellegenProblem(
  reverseSolve = false,
  tier: DifficultyTier = 3,
): Mod1TellegenDrill {
  const Vs = randChoice([10, 12, 18, 24]);
  const Is = randChoice([2, 3, 4, 6]);
  const R1 = randChoice([2, 3, 4, 6]);
  const R2 = randChoice([3, 4, 6, 8]);
  const R3 = randChoice([2, 4, 6, 8]);
  const flipVs = tier >= 2 ? randBool(0.45) : false;
  const revIs = tier >= 2 ? randBool(0.45) : false;

  let nodes: CircuitNode[];
  let branches: CircuitBranch[];
  let title = '';
  let viewBox = { width: 620, height: 360 };

  if (tier === 1) {
    // Tier 1: Minimal 3-element single loop (Vs, R1, R2)
    title = 'Tier 1 — Single-Loop Tellegen Balance (∑p = 0)';
    nodes = [
      { id: '1', label: 'a', x: 120, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 350, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 350, y: 275, isGround: true },
    ];
    branches = [
      {
        id: 'b_vs',
        label: 'Elem 1 (V)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 120, y: 80 },
          { x: 120, y: 275 },
        ],
      },
      {
        id: 'b_r1',
        label: 'Elem 2 (R₁)',
        type: 'R',
        fromNode: '1',
        toNode: '2',
        value: R1,
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r2',
        label: 'Elem 3 (R₂)',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
    ];
    viewBox = { width: 520, height: 350 };
  } else if (tier === 2) {
    // Tier 2: 4-element T-network (randomized source positions)
    title = 'Tier 2 — 4-Element Dual-Source Tellegen Network';
    const swapSides = randBool();
    nodes = [
      { id: '1', label: 'a', x: 110, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 310, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 510, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 310, y: 280, isGround: true },
    ];
    branches = [
      {
        id: 'b_left',
        label: swapSides ? 'Elem 1 (I)' : 'Elem 1 (V)',
        type: swapSides ? 'I' : 'V',
        fromNode: swapSides ? '0' : '1',
        toNode: swapSides ? '1' : '0',
        value: swapSides ? Is : Vs,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: swapSides
          ? [
              { x: 110, y: 280 },
              { x: 110, y: 80 },
            ]
          : [
              { x: 110, y: 80 },
              { x: 110, y: 280 },
            ],
      },
      {
        id: 'b_r1',
        label: 'Elem 2 (R₁)',
        type: 'R',
        fromNode: '1',
        toNode: '2',
        value: R1,
        polarityFlipped: randBool(0.4),
        currentArrowReversed: randBool(0.4),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r2',
        label: 'Elem 3 (R₂)',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        polarityFlipped: randBool(0.4),
        currentArrowReversed: randBool(0.4),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_right',
        label: swapSides ? 'Elem 4 (V)' : 'Elem 4 (R₃)',
        type: swapSides ? 'V' : 'R',
        fromNode: '3',
        toNode: '0',
        value: swapSides ? Vs : R3,
        polarityFlipped: randBool(0.4),
        currentArrowReversed: randBool(0.4),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 510, y: 80 },
          { x: 510, y: 280 },
        ],
      },
      {
        id: 'b_top_r',
        label: 'Elem 5 (R₄)',
        type: 'R',
        fromNode: '2',
        toNode: '3',
        value: randChoice([4, 6]),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
    ];
    // Keep exactly 4 active elements when not swapping by omitting extra resistor via cleaner layout:
    branches = branches.slice(0, 4).map((br, i) =>
      i === 3
        ? {
            ...br,
            waypoints: [
              { x: 510, y: 80 },
              { x: 510, y: 280 },
            ],
          }
        : br,
    );
    // Connect node 2 -> 3 with wire so 3->0 is directly connected without disconnecting!
    branches.push({
      id: 'w_23',
      label: 'Wire',
      type: 'WIRE',
      fromNode: '2',
      toNode: '3',
      value: 0,
    });
    viewBox = { width: 620, height: 355 };
  } else if (tier === 3) {
    // Tier 3: 5-element 2-window circuit with TOP bridging current source
    title = 'Tier 3 — 5-Element Top-Bridge Tellegen Network';
    nodes = [
      { id: '1', label: 'a', x: 100, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 300, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 500, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 300, y: 280, isGround: true },
    ];
    branches = [
      {
        id: 'b_vs',
        label: 'Elem 1 (V)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: flipVs,
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 100, y: 80 },
          { x: 100, y: 280 },
        ],
      },
      {
        id: 'b_r1',
        label: 'Elem 2 (R₁)',
        type: 'R',
        fromNode: '1',
        toNode: '2',
        value: R1,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r2',
        label: 'Elem 3 (R₂)',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_itop',
        label: 'Elem 4 (I_b)',
        type: 'I',
        fromNode: '2',
        toNode: '3',
        value: Is,
        polarityFlipped: randBool(),
        currentArrowReversed: revIs,
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r3',
        label: 'Elem 5 (R₃)',
        type: 'R',
        fromNode: '3',
        toNode: '0',
        value: R3,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 500, y: 80 },
          { x: 500, y: 280 },
        ],
      },
    ];
    viewBox = { width: 620, height: 355 };
  } else if (tier === 4) {
    // Tier 4: Exact MidTerm 2024 Q1 6-element Two-Window H-Bridge
    title = 'Tier 4 — MidTerm 2024 H-Bridge Tellegen Network';
    const Vh = randChoice([12, 15, 20]);
    const Rh1 = randChoice([30, 60]);
    const Rh2 = randChoice([10, 20]);
    const Rbot = randChoice([10, 15]);
    const Itop = randChoice([0.5, 0.75, 1]);
    const Iright = randChoice([0.25, 0.5]);

    nodes = [
      { id: '1', label: 'a', x: 110, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 270, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 480, y: 80, showBadge: true },
      { id: '4', label: 'd', x: 480, y: 280, showBadge: true, badgeOffset: { dx: 0, dy: 24 } },
      { id: '0', label: 'GND', x: 270, y: 280, isGround: true },
    ];
    branches = [
      {
        id: 'b_vs',
        label: 'Elem 1 (V)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vh,
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 110, y: 80 },
          { x: 110, y: 280 },
        ],
      },
      { id: 'w_tl', label: 'Rail', type: 'WIRE', fromNode: '1', toNode: '2', value: 0 },
      {
        id: 'b_r1',
        label: 'Elem 2 (R₁)',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: Rh1,
        polarityFlipped: randBool(0.4),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_itop',
        label: 'Elem 3 (I_top)',
        type: 'I',
        fromNode: '2',
        toNode: '3',
        value: Itop,
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_rbot',
        label: 'Elem 4 (R_bot)',
        type: 'R',
        fromNode: '0',
        toNode: '4',
        value: Rbot,
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r2',
        label: 'Elem 5 (R₂)',
        type: 'R',
        fromNode: '3',
        toNode: '4',
        value: Rh2,
        polarityFlipped: true,
        currentArrowReversed: true,
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_iright',
        label: 'Elem 6 (I_right)',
        type: 'I',
        fromNode: '4',
        toNode: '3',
        value: Iright,
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 620, y: 280 },
          { x: 620, y: 80 },
        ],
      },
    ];
    viewBox = { width: 720, height: 360 };
  } else if (tier === 5) {
    // Tier 5: Assignment-level 6-element network with dependent VCCS
    const g = randChoice([0.1, 0.2]);
    title = 'Tier 5 — Assignment Active VCCS Tellegen Network';
    nodes = [
      { id: '1', label: 'a', x: 100, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 300, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 500, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 300, y: 280, isGround: true },
    ];
    branches = [
      {
        id: 'b_vs',
        label: 'Elem 1 (V)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: flipVs,
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 100, y: 80 },
          { x: 100, y: 280 },
        ],
      },
      {
        id: 'b_r1',
        label: 'Elem 2 (R₁)',
        type: 'R',
        fromNode: '1',
        toNode: '2',
        value: R1,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r2',
        label: 'Elem 3 (R₂)',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r3',
        label: 'Elem 4 (R₃)',
        type: 'R',
        fromNode: '2',
        toNode: '3',
        value: R3,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_is',
        label: 'Elem 5 (I)',
        type: 'I',
        fromNode: '3',
        toNode: '0',
        value: Is,
        polarityFlipped: randBool(),
        currentArrowReversed: revIs,
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 500, y: 80 },
          { x: 500, y: 280 },
        ],
      },
      {
        id: 'b_dep',
        label: 'Elem 6',
        type: 'VCCS',
        fromNode: '3',
        toNode: '0',
        value: g,
        controlNodes: ['2', '0'],
        customValueText: `${g} v_b`,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 650, y: 80 },
          { x: 650, y: 280 },
        ],
        symbolSegmentIndex: 1,
      },
    ];
    viewBox = { width: 740, height: 360 };
  } else {
    // Tier 6: Honours 8-element Dual-Dependent (VCCS + VCVS) network
    const g = randChoice([0.1, 0.2]);
    title = 'Tier 6 — Honours Dual-Dependent Tellegen Network';
    nodes = [
      { id: '1', label: 'a', x: 100, y: 80, showBadge: true },
      { id: '2', label: 'b', x: 300, y: 80, showBadge: true },
      { id: '3', label: 'c', x: 500, y: 80, showBadge: true },
      { id: '4', label: 'd', x: 830, y: 80, showBadge: true },
      { id: '0', label: 'GND', x: 300, y: 280, isGround: true },
    ];
    branches = [
      {
        id: 'b_vs',
        label: 'Elem 1 (V)',
        type: 'V',
        fromNode: '1',
        toNode: '0',
        value: Vs,
        polarityFlipped: flipVs,
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 100, y: 80 },
          { x: 100, y: 280 },
        ],
      },
      {
        id: 'b_r1',
        label: 'Elem 2 (R₁)',
        type: 'R',
        fromNode: '1',
        toNode: '2',
        value: R1,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r2',
        label: 'Elem 3 (R₂)',
        type: 'R',
        fromNode: '2',
        toNode: '0',
        value: R2,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_r3',
        label: 'Elem 4 (R₃)',
        type: 'R',
        fromNode: '2',
        toNode: '3',
        value: R3,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
      },
      {
        id: 'b_is',
        label: 'Elem 5 (I)',
        type: 'I',
        fromNode: '3',
        toNode: '0',
        value: Is,
        polarityFlipped: randBool(),
        currentArrowReversed: revIs,
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 500, y: 80 },
          { x: 500, y: 280 },
        ],
      },
      {
        id: 'b_dep',
        label: 'Elem 6',
        type: 'VCCS',
        fromNode: '3',
        toNode: '0',
        value: g,
        controlNodes: ['2', '0'],
        customValueText: `${g} v_b`,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [
          { x: 650, y: 80 },
          { x: 650, y: 280 },
        ],
        symbolSegmentIndex: 1,
      },
      {
        id: 'b_dep2',
        label: 'Elem 7',
        type: 'VCVS',
        fromNode: '3',
        toNode: '4',
        value: 0.5,
        controlNodes: ['2', '0'],
        customValueText: '0.5 v_b',
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [{ x: 650, y: 80 }],
        symbolSegmentIndex: 1,
      },
      {
        id: 'b_r4',
        label: 'Elem 8 (R₄)',
        type: 'R',
        fromNode: '4',
        toNode: '0',
        value: 4,
        polarityFlipped: randBool(),
        currentArrowReversed: randBool(),
        showVoltageMarkers: true,
        showCurrentArrow: true,
        waypoints: [{ x: 830, y: 280 }],
        symbolSegmentIndex: 0,
      },
    ];
    viewBox = { width: 910, height: 360 };
  }

  const netlist: CircuitNetlist = {
    id: uid('mod1-tellegen'),
    title,
    mode: 'dc',
    nodes,
    branches,
    viewBox,
  };

  const solved = solveCircuit(netlist);
  const nonWireBranches = branches.filter((b) => b.type !== 'WIRE');
  const branchSummaries = nonWireBranches.map((b) => {
    const res = solved.branches[b.id];
    return {
      id: b.id,
      label: b.label,
      v: Number(res.voltage.re.toFixed(2)),
      i: Number(res.current.re.toFixed(2)),
      arrowEntersPositive: res.arrowEntersPositive,
      absorbedP: Number(res.powerP.toFixed(2)),
    };
  });

  // Build node voltage intermediate prompts (skip GND and nodes clamped directly to GND via V/WIRE)
  const parentMap = new Map<string, string>(nodes.map((n) => [n.id, n.id]));
  const findRoot = (id: string): string => {
    let cur = id;
    while ((parentMap.get(cur) ?? cur) !== cur) cur = parentMap.get(cur) ?? cur;
    return cur;
  };
  for (const b of branches) {
    if (b.type === 'WIRE' || b.type === 'SHORT') {
      const ra = findRoot(b.fromNode);
      const rb = findRoot(b.toNode);
      if (ra !== rb) parentMap.set(rb, ra);
    }
  }
  const gndRoot = findRoot('0');
  const clampedRoots = new Set<string>([gndRoot]);
  for (const b of branches) {
    if (b.type === 'V') {
      const ra = findRoot(b.fromNode);
      const rb = findRoot(b.toNode);
      if (ra === gndRoot) clampedRoots.add(rb);
      if (rb === gndRoot) clampedRoots.add(ra);
    }
  }
  const seenPromptRoots = new Set<string>();
  const intermediatePrompts: Mod1TellegenDrill['intermediatePrompts'] = [];
  for (const n of nodes) {
    if (n.isGround) continue;
    const r = findRoot(n.id);
    if (clampedRoots.has(r) || seenPromptRoots.has(r)) continue;
    seenPromptRoots.add(r);
    intermediatePrompts.push({
      id: `node_${n.id}`,
      label: `Node v_${n.label}`,
      unit: 'V',
      expected: roundClean(solved.nodeVoltages[n.id]?.re ?? 0, 2),
    });
  }
  if (intermediatePrompts.length === 0 && branchSummaries.length > 0) {
    intermediatePrompts.push({
      id: 'br_1_i',
      label: `Current i₁ (${branchSummaries[0].label})`,
      unit: 'A',
      expected: branchSummaries[0].i,
    });
  }

  const toSub = (n: number) =>
    String(n)
      .split('')
      .map((ch) => '₀₁₂₃₄₅₆₇₈₉'[Number(ch)] ?? ch)
      .join('');

  // Choose target unknown for reverse-solve ensuring remaining circuit is uniquely solvable from the single given terminal value
  let unknownIdx = branchSummaries.length - 1;
  let unknownKind: 'power' | 'voltage' | 'current' = 'power';

  if (reverseSolve) {
    const candidateOrder = Array.from({ length: branchSummaries.length }, (_, i) => branchSummaries.length - 1 - i);
    let chosen = false;
    for (const idx of candidateOrder) {
      const cand = branchSummaries[idx];
      if (Math.abs(cand.v) <= 0.25 || Math.abs(cand.i) <= 0.2) continue;
      const orig = nonWireBranches[idx];
      if (!orig) continue;

      // Try giving terminal voltage (solving for i)
      const tryAsV = solveCircuit({
        ...netlist,
        branches: branches.map((b) =>
          b.id === cand.id
            ? {
                ...b,
                type: 'V' as const,
                value: orig.polarityFlipped ? -cand.v : cand.v,
                polarityFlipped: false,
                controlBranchId: undefined,
                controlNodes: undefined,
              }
            : b,
        ),
      });
      // Try giving terminal current (solving for v)
      const tryAsI = solveCircuit({
        ...netlist,
        branches: branches.map((b) =>
          b.id === cand.id
            ? {
                ...b,
                type: 'I' as const,
                value: orig.currentArrowReversed ? -cand.i : cand.i,
                currentArrowReversed: false,
                controlBranchId: undefined,
                controlNodes: undefined,
              }
            : b,
        ),
      });

      const vOk = tryAsV.valid && tryAsV.netPowerErrorP < 1e-4;
      const iOk = tryAsI.valid && tryAsI.netPowerErrorP < 1e-4;
      if (vOk && iOk) {
        unknownIdx = idx;
        unknownKind = randBool() ? 'current' : 'voltage';
        chosen = true;
        break;
      } else if (vOk) {
        unknownIdx = idx;
        unknownKind = 'current';
        chosen = true;
        break;
      } else if (iOk) {
        unknownIdx = idx;
        unknownKind = 'voltage';
        chosen = true;
        break;
      }
    }
    if (!chosen) {
      const nonTriv = branchSummaries.findIndex((s) => Math.abs(s.v) > 0.25 && Math.abs(s.i) > 0.2);
      unknownIdx = nonTriv >= 0 ? nonTriv : branchSummaries.length - 1;
      unknownKind = 'power';
    }
  }

  const unk = branchSummaries[unknownIdx];
  let expectedValue = unk.absorbedP;
  let unit = 'W';
  let unknownLabel = `p_${unknownIdx + 1}`;
  let reverseGivenText: string | undefined;

  if (reverseSolve) {
    const subIdx = toSub(unknownIdx + 1);
    if (unknownKind === 'current') {
      expectedValue = unk.i;
      unit = 'A';
      unknownLabel = `i_${unknownIdx + 1}`;
      reverseGivenText = `Element X (replacing Branch ${unknownIdx + 1}: ${unk.label}) has measured terminal voltage v${subIdx} = ${unk.v} V. Solve the rest of the circuit, apply ∑p = 0 to find p${subIdx}, then solve for i${subIdx}.`;
    } else if (unknownKind === 'voltage') {
      expectedValue = unk.v;
      unit = 'V';
      unknownLabel = `v_${unknownIdx + 1}`;
      reverseGivenText = `Element X (replacing Branch ${unknownIdx + 1}: ${unk.label}) carries measured current i${subIdx} = ${unk.i} A. Solve the rest of the circuit, apply ∑p = 0 to find p${subIdx}, then solve for v${subIdx}.`;
    } else {
      reverseGivenText = `Element X (replacing Branch ${unknownIdx + 1}: ${unk.label}): solve the circuit's known branches and apply ∑p = 0 to find p${subIdx}.`;
    }
  }

  let nonWireCursor = 0;
  netlist.branches = netlist.branches.map((b) => {
    if (b.type === 'WIRE') return b;
    nonWireCursor += 1;
    const idxSub = toSub(nonWireCursor);
    if (reverseSolve && b.id === unk.id) {
      return {
        ...b,
        isUnknown: true,
        unknownSymbol: 'Element X',
        customValueText: 'Element X',
        voltageLabel: unknownKind === 'voltage' ? `v${idxSub} = ?` : `v${idxSub} = ${unk.v} V`,
        currentLabel: unknownKind === 'current' ? `i${idxSub} = ?` : `i${idxSub} = ${unk.i} A`,
      };
    }
    // Always display symbolic branch variable labels (never spoil solved numeric v/i on the schematic)
    return {
      ...b,
      voltageLabel: `v${idxSub}`,
      currentLabel: `i${idxSub}`,
    };
  });

  return {
    kind: 'tellegen-network',
    tier,
    reverseSolve,
    netlist,
    unknownBranchId: unk.id,
    unknownKind,
    unknownLabel,
    expectedValue,
    unit,
    branchSummaries,
    intermediatePrompts,
    reverseGivenText,
  };
}

// ============================================================================
// Subject 3: Charge, Energy & Rate Calculations (dq/dt, ∫ i dt, dw/dq)
// ============================================================================

export interface Mod1RatePlot {
  title: string;
  xLabel: string;
  yLabel: string;
  points: Array<{ x: number; y: number }>;
  xMax: number;
  yMin: number;
  yMax: number;
  highlightX?: number;
  highlightY?: number;
  shadeArea?: boolean;
}

export interface Mod1RateDrill {
  tier: DifficultyTier;
  kind: 'charge-to-current' | 'current-to-charge' | 'energy-to-voltage' | 'power-to-energy';
  expected: number;
  promptTex: string;
  unit: string;
  formulaTex: string;
  explanationSteps: string[];
  plotData?: Mod1RatePlot;
}

export function generateMod1RateProblem(tier: DifficultyTier = 1): Mod1RateDrill {
  if (tier === 1) {
    // Pure linear charge flow q(t) = k*t + q0 -> i = dq/dt, or simple w = q*v
    if (randBool()) {
      const slope = randChoice([3, 4, 5, 6]);
      const q0 = randChoice([2, 4, 5]);
      const tEnd = 4;
      return {
        tier,
        kind: 'charge-to-current',
        expected: slope,
        promptTex: `q(t) = ${slope}t + ${q0} \\text{ mC},\\quad \\text{find constant current } i`,
        unit: 'mA',
        formulaTex: `i = \\frac{dq}{dt} = ${slope}\\text{ mA}`,
        explanationSteps: [
          '1. Current is the constant slope dq/dt of the linear charge curve.',
          `2. i = d/dt(${slope}t + ${q0}) = ${slope} mA.`,
        ],
        plotData: {
          title: 'Charge q(t) vs Time',
          xLabel: 't (s)',
          yLabel: 'q (mC)',
          points: [
            { x: 0, y: q0 },
            { x: tEnd, y: q0 + slope * tEnd },
          ],
          xMax: tEnd,
          yMin: 0,
          yMax: q0 + slope * tEnd + 4,
          highlightX: 2,
          highlightY: q0 + 2 * slope,
        },
      };
    }
    const dq = randChoice([2, 3, 4, 5]);
    const v = randChoice([4, 6, 9, 12]);
    const dw = dq * v;
    return {
      tier,
      kind: 'energy-to-voltage',
      expected: v,
      promptTex: `\\Delta w = ${dw}\\text{ J} \\text{ transferred for } \\Delta q = ${dq}\\text{ C},\\quad \\text{find } v`,
      unit: 'V',
      formulaTex: `v = \\frac{\\Delta w}{\\Delta q} = \\frac{${dw}}{${dq}} = ${v}\\text{ V}`,
      explanationSteps: [
        '1. Voltage is energy transferred per unit positive charge: v = Δw / Δq.',
        `2. v = ${dw} J / ${dq} C = ${v} V.`,
      ],
    };
  }

  if (tier === 2) {
    // Quadratic q(t) = a t^2 + b t -> i(t0)
    const a = randChoice([2, 3, 4, 5]);
    const b = randChoice([2, 4, 6]);
    const tVal = randChoice([1, 2, 3]);
    const expected = 2 * a * tVal + b;
    const pts = Array.from({ length: 21 }, (_, k) => {
      const t = (k / 20) * 4;
      return { x: t, y: a * t * t + b * t };
    });
    return {
      tier,
      kind: 'charge-to-current',
      expected,
      promptTex: `q(t) = ${a}t^2 + ${b}t \\text{ mC},\\quad \\text{find } i(${tVal}\\text{ s})`,
      unit: 'mA',
      formulaTex: `i(t) = \\frac{dq}{dt} = ${2 * a}t + ${b} \\implies i(${tVal}) = ${expected}\\text{ mA}`,
      explanationSteps: [
        '1. Differentiate charge with respect to time: i(t) = dq/dt.',
        `2. i(t) = ${2 * a}t + ${b}.`,
        `3. Substitute t = ${tVal} s: i(${tVal}) = ${expected} mA.`,
      ],
      plotData: {
        title: `Charge Curve q(t) & Slope at t = ${tVal} s`,
        xLabel: 't (s)',
        yLabel: 'q (mC)',
        points: pts,
        xMax: 4,
        yMin: 0,
        yMax: a * 16 + b * 4 + 5,
        highlightX: tVal,
        highlightY: a * tVal * tVal + b * tVal,
      },
    };
  }

  if (tier === 3) {
    // Piecewise-linear trapezoidal / triangular current waveform -> Q = integral i(t) dt
    const peak = randChoice([4, 6, 8, 10]);
    const t1 = randChoice([1, 2]);
    const t2 = t1 + randChoice([1, 2]);
    const t3 = t2 + randChoice([1, 2]);
    const qArea = 0.5 * t1 * peak + (t2 - t1) * peak + 0.5 * (t3 - t2) * peak;
    return {
      tier,
      kind: 'current-to-charge',
      expected: qArea,
      promptTex: `\\text{From the piecewise-linear } i(t)\\text{ pulse }(0\\to ${t1}\\to ${t2}\\to ${t3}\\text{ s, peak }${peak}\\text{ mA}),\\text{ find total charge } Q`,
      unit: 'mC',
      formulaTex: `Q = \\int_0^{${t3}} i(t)\\,dt = \\tfrac{1}{2}(${t1})(${peak}) + (${t2 - t1})(${peak}) + \\tfrac{1}{2}(${t3 - t2})(${peak}) = ${qArea}\\text{ mC}`,
      explanationSteps: [
        '1. Charge transferred equals the signed area under i(t): Q = ∫ i(t) dt.',
        `2. Left triangle [0,${t1}]: 0.5 × ${t1} × ${peak} = ${(0.5 * t1 * peak).toFixed(1)} mC.`,
        `3. Flat plateau [${t1},${t2}]: ${t2 - t1} × ${peak} = ${((t2 - t1) * peak).toFixed(1)} mC.`,
        `4. Right triangle [${t2},${t3}]: 0.5 × ${t3 - t2} × ${peak} = ${(0.5 * (t3 - t2) * peak).toFixed(1)} mC → Total = ${qArea} mC.`,
      ],
      plotData: {
        title: 'Piecewise-Linear Current Pulse i(t)',
        xLabel: 't (s)',
        yLabel: 'i (mA)',
        points: [
          { x: 0, y: 0 },
          { x: t1, y: peak },
          { x: t2, y: peak },
          { x: t3, y: 0 },
        ],
        xMax: t3,
        yMin: 0,
        yMax: peak + 2,
        shadeArea: true,
      },
    };
  }

  if (tier === 4) {
    // Cubic q(t) with sign reversal OR negative Δw/Δq
    if (randBool(0.65)) {
      const a = randChoice([2, 3, 4]);
      const b = randChoice([4, 6, 8]);
      const tVal = randChoice([1, 2, 3]);
      const expected = 3 * a * tVal * tVal - 2 * b * tVal;
      const pts = Array.from({ length: 25 }, (_, k) => {
        const t = (k / 24) * 3.5;
        return { x: t, y: a * t * t * t - b * t * t + 5 };
      });
      const yVals = pts.map((p) => p.y);
      return {
        tier,
        kind: 'charge-to-current',
        expected,
        promptTex: `q(t) = ${a}t^3 - ${b}t^2 + 5 \\text{ mC},\\quad \\text{find } i(${tVal}\\text{ s})`,
        unit: 'mA',
        formulaTex: `i(t) = \\frac{dq}{dt} = ${3 * a}t^2 - ${2 * b}t \\implies i(${tVal}) = ${expected}\\text{ mA}`,
        explanationSteps: [
          '1. Current is i(t) = dq/dt.',
          `2. Differentiate term-by-term: ${3 * a}t² − ${2 * b}t.`,
          `3. Substitute t = ${tVal} s: ${expected} mA.`,
        ],
        plotData: {
          title: 'Non-Monotonic Charge Waveform q(t)',
          xLabel: 't (s)',
          yLabel: 'q (mC)',
          points: pts,
          xMax: 3.5,
          yMin: Math.min(0, Math.min(...yVals) - 2),
          yMax: Math.max(...yVals) + 3,
          highlightX: tVal,
          highlightY: a * tVal * tVal * tVal - b * tVal * tVal + 5,
        },
      };
    }
    const dq = randChoice([-3, -4, 4, 5]);
    const v = randChoice([-15, -12, -8, 12]);
    const dw = dq * v;
    return {
      tier,
      kind: 'energy-to-voltage',
      expected: v,
      promptTex: `\\Delta w = ${dw}\\text{ J} \\text{ for } \\Delta q = ${dq}\\text{ C},\\quad \\text{find signed voltage } v`,
      unit: 'V',
      formulaTex: `v = \\frac{\\Delta w}{\\Delta q} = \\frac{${dw}}{${dq}} = ${v}\\text{ V}`,
      explanationSteps: [
        '1. Use signed energy and signed charge in v = Δw / Δq.',
        `2. v = ${dw} / (${dq}) = ${v} V.`,
      ],
    };
  }

  if (tier === 5) {
    // Exponential pulse i(t) = I0 * e^(-alpha t) -> total charge ∫_0^∞ i(t) dt = I0/alpha
    const i0 = randChoice([12, 16, 20, 24]);
    const alpha = randChoice([2, 4, 5]);
    const expected = roundClean(i0 / alpha, 3);
    const xMax = 2.5;
    const pts = Array.from({ length: 26 }, (_, k) => {
      const t = (k / 25) * xMax;
      return { x: t, y: i0 * Math.exp(-alpha * t) };
    });
    return {
      tier,
      kind: 'current-to-charge',
      expected,
      promptTex: `i(t) = ${i0}e^{-${alpha}t}\\text{ mA } (t \\ge 0),\\quad \\text{find total charge } Q_{\\infty} = \\int_0^{\\infty} i(t)\\,dt`,
      unit: 'mC',
      formulaTex: `Q_{\\infty} = \\int_0^{\\infty} ${i0}e^{-${alpha}t}\\,dt = \\frac{${i0}}{${alpha}} = ${expected}\\text{ mC}`,
      explanationSteps: [
        '1. Integrate the decaying exponential current over t ∈ [0, ∞): ∫₀^∞ I₀ e^{−αt} dt = I₀ / α.',
        `2. Q_∞ = ${i0} / ${alpha} = ${expected} mC.`,
      ],
      plotData: {
        title: `Exponential Current i(t) = ${i0}e^{-${alpha}t}`,
        xLabel: 't (s)',
        yLabel: 'i (mA)',
        points: pts,
        xMax,
        yMin: 0,
        yMax: i0 + 2,
        shadeArea: true,
      },
    };
  }

  // Tier 6 (Honours): Total energy W = ∫_0^∞ v(t) i(t) dt = (V0 * I0) / (alpha + beta)
  const v0 = randChoice([12, 18, 24]);
  const i0 = randChoice([4, 6, 8]);
  const alpha = randChoice([1, 2]);
  const beta = randChoice([2, 3, 4]);
  const expected = roundClean((v0 * i0) / (alpha + beta), 3);
  const xMax = 2.0;
  const pts = Array.from({ length: 26 }, (_, k) => {
    const t = (k / 25) * xMax;
    return { x: t, y: v0 * i0 * Math.exp(-(alpha + beta) * t) };
  });
  return {
    tier,
    kind: 'power-to-energy',
    expected,
    promptTex: `v(t) = ${v0}e^{-${alpha}t}\\text{ V},\\; i(t) = ${i0}e^{-${beta}t}\\text{ A } (t \\ge 0),\\quad \\text{find total energy } W = \\int_0^{\\infty} p(t)\\,dt`,
    unit: 'J',
    formulaTex: `p(t) = ${v0 * i0}e^{-${alpha + beta}t} \\implies W = \\frac{${v0 * i0}}{${alpha + beta}} = ${expected}\\text{ J}`,
    explanationSteps: [
      `1. Instantaneous power under PSC: p(t) = v(t)i(t) = ${v0 * i0} e^{−(${alpha}+${beta})t} W.`,
      `2. Integrate over [0, ∞): W = ${v0 * i0} / (${alpha + beta}) = ${expected} J.`,
    ],
    plotData: {
      title: 'Instantaneous Power p(t) = v(t)i(t)',
      xLabel: 't (s)',
      yLabel: 'p (W)',
      points: pts,
      xMax,
      yMin: 0,
      yMax: v0 * i0 + 10,
      shadeArea: true,
    },
  };
}
