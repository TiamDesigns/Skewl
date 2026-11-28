import { isNumericClose } from './curriculum';
import {
  convertNetlistToScratchPage,
  getComponentTerminals,
  GRID_SIZE,
  pointToSegmentDistance,
  type CircuitStampKind,
  type PlacedComponent,
  type ScratchPageData,
  type WirePoint,
} from './scratchpadStore';
import type { CircuitNetlist } from './types';

export type CircuitBuildTaskKind =
  | 'thevenin'
  | 'norton'
  | 'resistive-eq'
  | 'switching-t0-minus'
  | 'switching-t0-plus'
  | 'switching-t-inf';

export interface SwitchingBranchExpectation {
  branchId: string;
  label: string;
  originalKind: 'C' | 'L' | 'SWITCH';
  expectedRole: 'open' | 'short' | 'vsource' | 'isource';
  expectedValue?: number;
  termA: WirePoint;
  termB: WirePoint;
  anchorPtsA?: WirePoint[];
  anchorPtsB?: WirePoint[];
}

export interface CircuitBuildTask {
  id: string;
  kind: CircuitBuildTaskKind;
  title: string;
  prompt: string;
  allowedStamps: CircuitStampKind[];
  starterPage: ScratchPageData;
  lockedCompIds: string[];
  portAId?: string;
  portBId?: string;
  expectedVoc?: number;
  expectedIsc?: number;
  expectedRth?: number;
  switchingExpectations?: SwitchingBranchExpectation[];
  requiredFixedCount?: { resistors: number; sources: number };
}

export interface CircuitGradeResult {
  correct: boolean;
  summary: string;
  details: string[];
}

const SUBSCRIPT_DIGITS: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  '⁺': '+',
  '⁻': '-',
  '−': '-',
  '–': '-',
};

function scaleFromSiPrefix(prefix: string | undefined): number {
  switch (prefix) {
    case 'k':
      return 1e3;
    case 'M':
      return 1e6;
    case 'm':
      return 1e-3;
    case 'u':
    case 'µ':
      return 1e-6;
    case 'n':
      return 1e-9;
    default:
      return 1;
  }
}

/**
 * Parses numeric engineering values from component labels such as:
 * "12V", "1.5 kΩ", "-4.5 A", "R_Th = 1.44kΩ", "Vs1 = 24 V", "6Ω".
 */
export function parseEngineeringNumericValue(raw: string): number | null {
  if (!raw || !raw.trim()) return null;
  let normalized = raw
    .split('')
    .map((ch) => SUBSCRIPT_DIGITS[ch] ?? ch)
    .join('')
    .trim();

  // If explicit assignment (= or :), evaluate right-hand side
  const eqIdx = Math.max(normalized.lastIndexOf('='), normalized.lastIndexOf(':'));
  if (eqIdx >= 0) {
    normalized = normalized.slice(eqIdx + 1).trim();
  } else {
    // Strip leading component designator with optional subscript/parenthesized time arg only when followed by whitespace
    normalized = normalized
      .replace(/^(?:R|C|L|Vs?|Is?|Dep|SW)[_A-Za-z0-9]*(?:\([^)]*\))?\s+/i, '')
      .trim();
  }

  const frac = normalized.match(
    /^([-+]?(?:\d+\.?\d*|\.\d+))\s*\/\s*([-+]?(?:\d+\.?\d*|\.\d+))(?:\s*(k|M|m|u|µ|n))?/,
  );
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return (num / den) * scaleFromSiPrefix(frac[3]);
    }
    return null;
  }

  const m = normalized.match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s*(k|M|m|u|µ|n)?/);
  if (!m) return null;
  const num = Number(m[1]);
  if (!Number.isFinite(num)) return null;

  return num * scaleFromSiPrefix(m[2]);
}

class UnionFind {
  private parent: number[];
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i);
  }
  find(x: number): number {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent[rb] = ra;
  }
}

interface ElectricalGraph {
  nodeOfPoint: (pt: WirePoint) => number;
  compNodes: Map<string, number[]>;
  directShortedBetween: (a: WirePoint, b: WirePoint) => boolean;
  segmentPassesThrough: (pt: WirePoint, segTol?: number) => boolean;
}

function extractElectricalGraph(page: ScratchPageData, tol = 8): ElectricalGraph {
  const pts: WirePoint[] = [];
  const registerPt = (pt: WirePoint): number => {
    const existing = pts.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= tol);
    if (existing >= 0) return existing;
    pts.push({ x: pt.x, y: pt.y });
    return pts.length - 1;
  };

  const wireChains: number[][] = [];
  const segments: Array<{ a: WirePoint; b: WirePoint; anchorIdx: number }> = [];
  for (const w of page.wires ?? []) {
    if (w.points.length < 2) continue;
    const chain = w.points.map((p) => registerPt(p));
    wireChains.push(chain);
    for (let i = 1; i < w.points.length; i++) {
      segments.push({ a: w.points[i - 1], b: w.points[i], anchorIdx: chain[0] });
    }
  }

  const wireStampPairs: Array<[number, number]> = [];
  const compTermIndices = new Map<string, number[]>();
  const groundIndices: number[] = [];

  for (const comp of page.components) {
    const termPts = getComponentTerminals(comp);
    const terms = termPts.map((t) => registerPt(t));
    compTermIndices.set(comp.id, terms);
    if (comp.kind === 'wire' && terms.length >= 2) {
      wireStampPairs.push([terms[0], terms[1]]);
      segments.push({ a: termPts[0], b: termPts[1], anchorIdx: terms[0] });
    }
    if (comp.kind === 'ground' && terms.length >= 1) {
      groundIndices.push(terms[0]);
    }
  }

  const uf = new UnionFind(pts.length);

  // Union consecutive vertices of each wire
  for (const chain of wireChains) {
    for (let i = 1; i < chain.length; i++) {
      uf.union(chain[i - 1], chain[i]);
    }
  }

  // Union wire stamp endpoints
  for (const [a, b] of wireStampPairs) {
    uf.union(a, b);
  }

  // All grounds form one common reference node
  for (let i = 1; i < groundIndices.length; i++) {
    uf.union(groundIndices[0], groundIndices[i]);
  }

  // T-junction checks: any point resting along a wire or wire-stamp segment joins that segment's node
  for (const seg of segments) {
    for (let pi = 0; pi < pts.length; pi++) {
      if (pointToSegmentDistance(pts[pi], seg.a, seg.b) <= tol) {
        uf.union(seg.anchorIdx, pi);
      }
    }
  }

  const compNodes = new Map<string, number[]>();
  for (const [id, idxs] of compTermIndices.entries()) {
    compNodes.set(
      id,
      idxs.map((i) => uf.find(i)),
    );
  }

  const nodeOfPoint = (pt: WirePoint): number => {
    const idx = pts.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) <= tol);
    if (idx >= 0) return uf.find(idx);
    for (const seg of segments) {
      if (pointToSegmentDistance(pt, seg.a, seg.b) <= tol) {
        return uf.find(seg.anchorIdx);
      }
    }
    return -1;
  };

  return {
    nodeOfPoint,
    compNodes,
    directShortedBetween: (a: WirePoint, b: WirePoint) => {
      const na = nodeOfPoint(a);
      const nb = nodeOfPoint(b);
      return na >= 0 && nb >= 0 && na === nb;
    },
    segmentPassesThrough: (pt: WirePoint, segTol = tol) =>
      segments.some((seg) => pointToSegmentDistance(pt, seg.a, seg.b) <= segTol),
  };
}

export function buildTwoTerminalTask(params: {
  kind: 'thevenin' | 'norton' | 'resistive-eq';
  title?: string;
  expectedVoc?: number;
  expectedIsc?: number;
  expectedRth: number;
}): CircuitBuildTask {
  const portAId = 'port-a';
  const portBId = 'port-b';
  const starterPage: ScratchPageData = {
    strokes: [],
    components: [
      {
        id: portAId,
        kind: 'node',
        x: GRID_SIZE * 18, // 432
        y: GRID_SIZE * 4, // 96
        rotation: 0,
        label: 'a',
        labelLocked: true,
      },
      {
        id: portBId,
        kind: 'node',
        x: GRID_SIZE * 18, // 432
        y: GRID_SIZE * 9, // 216
        rotation: 0,
        label: 'b',
        labelLocked: true,
      },
    ],
    wires: [
      {
        id: 'port-lead-a',
        points: [
          { x: GRID_SIZE * 15, y: GRID_SIZE * 4 },
          { x: GRID_SIZE * 18, y: GRID_SIZE * 4 },
        ],
      },
      {
        id: 'port-lead-b',
        points: [
          { x: GRID_SIZE * 15, y: GRID_SIZE * 9 },
          { x: GRID_SIZE * 18, y: GRID_SIZE * 9 },
        ],
      },
    ],
  };

  const title =
    params.title ??
    (params.kind === 'thevenin'
      ? 'Construct Thévenin Equivalent Circuit (a–b)'
      : params.kind === 'norton'
        ? 'Construct Norton Equivalent Circuit (a–b)'
        : 'Construct Simplified Equivalent Resistance (a–b)');

  const prompt =
    params.kind === 'thevenin'
      ? 'Drag V_Th and R_Th in series between terminals a and b, wire them cleanly, and set their labels to your solved values (e.g. "12V" with + toward a, "4Ω"). Double-tap parts to rotate.'
      : params.kind === 'norton'
        ? 'Drag I_N and R_N in parallel across terminals a and b, wire them cleanly, and label both values (e.g. "3A" pointing into a, "4Ω"). Double-tap parts to rotate.'
        : 'Drag a single equivalent resistor R_eq across terminals a and b and label its resistance value (e.g. "6Ω").';

  const allowedStamps: CircuitStampKind[] =
    params.kind === 'thevenin'
      ? ['vsource', 'resistor', 'wire']
      : params.kind === 'norton'
        ? ['isource', 'resistor', 'wire']
        : ['resistor', 'wire'];

  return {
    id: `task-${params.kind}-${Date.now()}`,
    kind: params.kind,
    title,
    prompt,
    allowedStamps,
    starterPage,
    lockedCompIds: [portAId, portBId],
    portAId,
    portBId,
    expectedVoc: params.expectedVoc,
    expectedIsc: params.expectedIsc,
    expectedRth: params.expectedRth,
  };
}

/**
 * Generates an interactive equivalent-circuit construction task for transient/switching states:
 * - t = 0⁻ / t → ∞: C replaced by Open Circuit, L replaced by Short Circuit (wire), SW open/short per stage.
 * - t = 0⁺: C replaced by constant voltage source v_C(0⁺), L replaced by constant current source i_L(0⁺).
 */
export function buildSwitchingTask(params: {
  stage: 't0-minus' | 't0-plus' | 't-inf';
  baseNetlist: CircuitNetlist;
  stageNetlist?: CircuitNetlist;
  title?: string;
  capacitorVoltages?: Record<string, number>;
  inductorCurrents?: Record<string, number>;
}): CircuitBuildTask {
  // Strip any pre-applied transient morphing so the starter shows the raw C/L/Switch circuit cleanly
  const unmorphedBranches = params.baseNetlist.branches.map((b) => ({
    ...b,
    transientMode: 'normal' as const,
    deactivatedState: 'active' as const,
  }));
  const cleanStarterNetlist: CircuitNetlist = {
    ...params.baseNetlist,
    branches: unmorphedBranches,
  };
  const starterPage = convertNetlistToScratchPage(cleanStarterNetlist, 560, 312);
  const stageSourceBranches = params.stageNetlist?.branches ?? params.baseNetlist.branches;

  const switchingExpectations: SwitchingBranchExpectation[] = [];
  const lockedCompIds: string[] = [];

  // Reconstruct exact correspondence between unmorphed non-open/non-short branches and components
  const rawNodeMap = new Map(cleanStarterNetlist.nodes.map((n) => [n.id, n]));
  let cIdx = 0;
  for (const rb of unmorphedBranches) {
    if (rb.type === 'WIRE' || rb.type === 'SHORT' || rb.type === 'OPEN') continue;
    const comp = starterPage.components[cIdx];
    if (!comp) break;
    cIdx += 1;

    if (rb.type === 'C' || rb.type === 'L' || rb.type === 'SWITCH') {
      const terms = getComponentTerminals(comp);
      const t0 = terms[0] ?? { x: comp.x, y: comp.y };
      const t1 = terms[1] ?? { x: comp.x, y: comp.y };

      // Align termA -> termB with the branch's logical fromNode -> toNode direction
      let termA = t0;
      let termB = t1;
      const fn = rawNodeMap.get(rb.fromNode);
      const tn = rawNodeMap.get(rb.toNode);
      if (fn && tn && terms.length >= 2) {
        const wps = rb.waypoints ?? [];
        const pts = [{ x: fn.x, y: fn.y }, ...wps, { x: tn.x, y: tn.y }];
        const segIdx =
          rb.symbolSegmentIndex !== undefined
            ? rb.symbolSegmentIndex
            : wps.length === 2
              ? 1
              : Math.floor((pts.length - 1) / 2);
        const sA = pts[Math.max(0, Math.min(pts.length - 2, segIdx))] ?? fn;
        const sB = pts[Math.max(1, Math.min(pts.length - 1, segIdx + 1))] ?? tn;
        const bdx = sB.x - sA.x;
        const bdy = sB.y - sA.y;
        const cdx = t1.x - t0.x;
        const cdy = t1.y - t0.y;
        if (bdx * cdx + bdy * cdy < 0) {
          termA = t1;
          termB = t0;
        }
      }
      if ((rb.type === 'C' && rb.polarityFlipped) || (rb.type === 'L' && rb.currentArrowReversed)) {
        const tmp = termA;
        termA = termB;
        termB = tmp;
      }

      const stageBranch = stageSourceBranches.find((sb) => sb.id === rb.id) ?? rb;

      let expectedRole: SwitchingBranchExpectation['expectedRole'] = 'open';
      let expectedValue: number | undefined;

      if (rb.type === 'SWITCH') {
        const closed = stageBranch.switchState === 'closed';
        expectedRole = closed ? 'short' : 'open';
      } else if (rb.type === 'C') {
        if (params.stage === 't0-plus') {
          expectedRole = 'vsource';
          expectedValue = params.capacitorVoltages?.[rb.id] ?? 0;
        } else {
          expectedRole = 'open';
        }
      } else if (rb.type === 'L') {
        if (params.stage === 't0-plus') {
          expectedRole = 'isource';
          expectedValue = params.inductorCurrents?.[rb.id] ?? 0;
        } else {
          expectedRole = 'short';
        }
      }

      switchingExpectations.push({
        branchId: rb.id,
        label: rb.label,
        originalKind: rb.type,
        expectedRole,
        expectedValue,
        termA,
        termB,
      });
    } else {
      // Backbone resistors, sources & dependent sources stay anchored
      lockedCompIds.push(comp.id);
    }
  }

  for (const comp of starterPage.components) {
    if (comp.kind === 'ground' || comp.kind === 'node') {
      lockedCompIds.push(comp.id);
    }
  }

  const starterGraph = extractElectricalGraph(starterPage, 8);
  const lockedSet = new Set(lockedCompIds);
  const lockedElectricalPts: WirePoint[] = [];
  const lockedBadgePts: WirePoint[] = [];
  for (const c of starterPage.components) {
    if (!lockedSet.has(c.id)) continue;
    const terms = getComponentTerminals(c);
    if (c.kind === 'node') {
      lockedBadgePts.push(...terms);
    } else {
      lockedElectricalPts.push(...terms);
    }
  }
  const dedupePts = (pts: WirePoint[]): WirePoint[] => {
    const out: WirePoint[] = [];
    for (const p of pts) {
      if (!out.some((q) => Math.hypot(q.x - p.x, q.y - p.y) <= 2)) {
        out.push(p);
      }
    }
    return out;
  };
  const collectAnchorsForNode = (nodeId: number): WirePoint[] => {
    if (nodeId < 0) return [];
    const elec = dedupePts(
      lockedElectricalPts.filter((pt) => starterGraph.nodeOfPoint(pt) === nodeId),
    );
    if (elec.length > 0) return elec;
    return dedupePts(
      lockedBadgePts.filter((pt) => starterGraph.nodeOfPoint(pt) === nodeId),
    );
  };
  for (const exp of switchingExpectations) {
    exp.anchorPtsA = collectAnchorsForNode(starterGraph.nodeOfPoint(exp.termA));
    exp.anchorPtsB = collectAnchorsForNode(starterGraph.nodeOfPoint(exp.termB));
  }

  const fixedResistors = starterPage.components.filter((c) => c.kind === 'resistor').length;
  const fixedSources = starterPage.components.filter(
    (c) => c.kind === 'vsource' || c.kind === 'isource' || c.kind === 'dep-source',
  ).length;

  const taskKind: CircuitBuildTaskKind =
    params.stage === 't0-minus'
      ? 'switching-t0-minus'
      : params.stage === 't0-plus'
        ? 'switching-t0-plus'
        : 'switching-t-inf';

  const stageLabel =
    params.stage === 't0-minus'
      ? 't = 0⁻ (Pre-Switch DC Steady State)'
      : params.stage === 't0-plus'
        ? 't = 0⁺ (Continuity Equivalent)'
        : 't → ∞ (Final Equilibrium)';

  const prompt =
    params.stage === 't0-plus'
      ? 'Edit the circuit for t = 0⁺: delete the switch if open (or short with Wire if closed), replace each Capacitor with a constant Voltage Source (v_C(0⁻)), and replace each Inductor with a constant Current Source (i_L(0⁻)).'
      : `Edit the circuit for ${stageLabel}: erase open switches / capacitors (leave Open Circuit), and replace closed switches / inductors with a Short Wire.`;

  const allowedStamps: CircuitStampKind[] =
    params.stage === 't0-plus' ? ['vsource', 'isource', 'wire'] : ['wire'];

  return {
    id: `task-${taskKind}-${Date.now()}`,
    kind: taskKind,
    title: params.title ?? `Draw Equivalent Circuit at ${stageLabel}`,
    prompt,
    allowedStamps,
    starterPage,
    lockedCompIds,
    switchingExpectations,
    requiredFixedCount: { resistors: fixedResistors, sources: fixedSources },
  };
}

function getOtherNode(nodes: number[], one: number): number | null {
  if (nodes.length < 2) return null;
  if (nodes[0] === one) return nodes[1];
  if (nodes[1] === one) return nodes[0];
  return null;
}

export function gradeCircuitBuildTask(
  task: CircuitBuildTask,
  userPage: ScratchPageData,
): CircuitGradeResult {
  const details: string[] = [];
  const graph = extractElectricalGraph(userPage, 8);

  if (task.kind === 'thevenin' || task.kind === 'norton' || task.kind === 'resistive-eq') {
    const portA = userPage.components.find((c) => c.id === task.portAId);
    const portB = userPage.components.find((c) => c.id === task.portBId);
    if (!portA || !portB) {
      return {
        correct: false,
        summary: 'Port terminals a and b are missing.',
        details: ['Reset starter to restore terminals a and b.'],
      };
    }

    const nodeA = graph.compNodes.get(portA.id)?.[0] ?? -1;
    const nodeB = graph.compNodes.get(portB.id)?.[0] ?? -1;
    if (nodeA < 0 || nodeB < 0 || nodeA === nodeB) {
      return {
        correct: false,
        summary: 'Terminals a and b cannot be shorted directly together.',
        details: ['Place your equivalent elements between terminals a and b without shorting them together.'],
      };
    }

    const active = userPage.components.filter(
      (c) => c.kind !== 'node' && c.kind !== 'wire' && c.kind !== 'ground',
    );
    const resistors = active.filter((c) => c.kind === 'resistor');
    const vsources = active.filter((c) => c.kind === 'vsource');
    const isources = active.filter((c) => c.kind === 'isource');
    const extras = active.filter(
      (c) => c.kind !== 'resistor' && c.kind !== 'vsource' && c.kind !== 'isource',
    );

    if (extras.length > 0) {
      details.push('Remove unrelated components (only standard resistors/sources belong here).');
    }

    if (task.kind === 'resistive-eq') {
      if (vsources.length > 0 || isources.length > 0 || resistors.length !== 1) {
        return {
          correct: false,
          summary: 'Place exactly 1 equivalent resistor R_eq connected between terminals a and b.',
          details: [...details, `Found ${resistors.length} resistor(s) and ${vsources.length + isources.length} source(s).`],
        };
      }
      const rNodes = graph.compNodes.get(resistors[0].id) ?? [];
      const spansAB =
        rNodes.length === 2 &&
        ((rNodes[0] === nodeA && rNodes[1] === nodeB) ||
          (rNodes[0] === nodeB && rNodes[1] === nodeA));
      if (!spansAB) {
        return {
          correct: false,
          summary: 'Equivalent resistor terminals are not wired to both a and b.',
          details: ['Connect one side of your resistor to terminal a and the other side to terminal b.'],
        };
      }
      const rVal = parseEngineeringNumericValue(resistors[0].label);
      const expR = task.expectedRth ?? 0;
      if (rVal === null || !isNumericClose(rVal, expR, 0.05, 0.15)) {
        return {
          correct: false,
          summary: `Topology is right, but R_eq label value does not match (${rVal ?? 'missing'}).`,
          details: [`Select the resistor and set its value (e.g. "${expR} Ω").`],
        };
      }
      return {
        correct: true,
        summary: `Verified! Equivalent resistance R_eq = ${rVal} Ω across a–b.`,
        details: ['Series/parallel topology and resistance value match.'],
      };
    }

    if (task.kind === 'thevenin') {
      const expVoc = task.expectedVoc ?? 0;
      const expRth = task.expectedRth ?? 0;

      // Special zero-Voc pure passive network allowance
      if (Math.abs(expVoc) < 1e-4 && vsources.length === 0 && isources.length === 0 && resistors.length === 1) {
        const rNodes = graph.compNodes.get(resistors[0].id) ?? [];
        const spansAB =
          rNodes.length === 2 &&
          ((rNodes[0] === nodeA && rNodes[1] === nodeB) ||
            (rNodes[0] === nodeB && rNodes[1] === nodeA));
        const rVal = parseEngineeringNumericValue(resistors[0].label);
        if (spansAB && rVal !== null && isNumericClose(rVal, expRth, 0.05, 0.15)) {
          return {
            correct: true,
            summary: `Verified passive Thévenin equivalent (V_Th = 0 V, R_Th = ${rVal} Ω).`,
            details: ['Port resistance across a–b matches.'],
          };
        }
      }

      if (resistors.length !== 1 || vsources.length !== 1 || isources.length > 0 || extras.length > 0) {
        return {
          correct: false,
          summary: 'A Thévenin equivalent needs 1 Voltage Source (V_Th) in series with 1 Resistor (R_Th).',
          details: [
            `Currently placed: ${vsources.length} voltage source(s), ${resistors.length} resistor(s), ${isources.length} current source(s).`,
          ],
        };
      }

      const vNodes = graph.compNodes.get(vsources[0].id) ?? [];
      const rNodes = graph.compNodes.get(resistors[0].id) ?? [];

      // Check series chain: V and R share a distinct middle node, and ends connect to A and B
      let studentVab: number | null = null;
      const rawVVal = parseEngineeringNumericValue(vsources[0].label);
      const rawRVal = parseEngineeringNumericValue(resistors[0].label);

      const midFromA_ViaV = getOtherNode(vNodes, nodeA);
      const midFromA_ViaR = getOtherNode(rNodes, nodeA);

      let seriesValid = false;
      if (
        midFromA_ViaV !== null &&
        midFromA_ViaV !== nodeA &&
        midFromA_ViaV !== nodeB &&
        getOtherNode(rNodes, midFromA_ViaV) === nodeB
      ) {
        seriesValid = true;
        // vNodes[0] is '+' terminal of vsource
        if (rawVVal !== null) {
          studentVab = vNodes[0] === nodeA ? rawVVal : -rawVVal;
        }
      } else if (
        midFromA_ViaR !== null &&
        midFromA_ViaR !== nodeA &&
        midFromA_ViaR !== nodeB &&
        getOtherNode(vNodes, midFromA_ViaR) === nodeB
      ) {
        seriesValid = true;
        if (rawVVal !== null) {
          studentVab = vNodes[0] === midFromA_ViaR ? rawVVal : -rawVVal;
        }
      }

      if (!seriesValid) {
        return {
          correct: false,
          summary: 'V_Th and R_Th are not wired cleanly in series between terminals a and b.',
          details: [
            'Connect one chain from terminal b -> source -> resistor -> terminal a (or resistor -> source). Make sure wires snap to every terminal!',
          ],
        };
      }

      const issues: string[] = [];
      if (rawRVal === null) {
        issues.push('Enter the numeric resistance value on R_Th (e.g. "4Ω").');
      } else if (!isNumericClose(rawRVal, expRth, 0.05, 0.15)) {
        issues.push(`R_Th value ${rawRVal} Ω does not match expected Thévenin resistance.`);
      }

      if (rawVVal === null || studentVab === null) {
        issues.push('Enter the numeric voltage value on V_Th (e.g. "12V").');
      } else if (!isNumericClose(studentVab, expVoc, 0.05, 0.15)) {
        if (isNumericClose(-studentVab, expVoc, 0.05, 0.15)) {
          issues.push('V_Th polarity is backwards! Rotate the voltage source 180° (or negate its voltage) so V_a − V_b has the right sign.');
        } else {
          issues.push(`V_Th gives V_ab = ${studentVab.toFixed(2)} V, which differs from expected V_oc.`);
        }
      }

      if (issues.length > 0) {
        return {
          correct: false,
          summary: 'Series topology is correct, check polarity / values:',
          details: issues,
        };
      }

      return {
        correct: true,
        summary: `Verified! Thévenin equivalent V_Th = ${studentVab} V, R_Th = ${rawRVal} Ω in series across a–b.`,
        details: ['Series topology, source polarity, and numeric values match.'],
      };
    }

    // NORTON EQUIVALENT
    const expIsc = task.expectedIsc ?? 0;
    const expRth = task.expectedRth ?? 0;

    // Special zero-Isc pure passive network allowance
    if (Math.abs(expIsc) < 1e-4 && isources.length === 0 && vsources.length === 0 && resistors.length === 1) {
      const rNodes = graph.compNodes.get(resistors[0].id) ?? [];
      const spansAB =
        rNodes.length === 2 &&
        ((rNodes[0] === nodeA && rNodes[1] === nodeB) ||
          (rNodes[0] === nodeB && rNodes[1] === nodeA));
      const rVal = parseEngineeringNumericValue(resistors[0].label);
      if (spansAB && rVal !== null && isNumericClose(rVal, expRth, 0.05, 0.15)) {
        return {
          correct: true,
          summary: `Verified passive Norton equivalent (I_N = 0 A, R_N = ${rVal} Ω).`,
          details: ['Port resistance across a–b matches.'],
        };
      }
    }

    if (resistors.length !== 1 || isources.length !== 1 || vsources.length > 0 || extras.length > 0) {
      return {
        correct: false,
        summary: 'A Norton equivalent needs 1 Current Source (I_N) in parallel with 1 Resistor (R_N).',
        details: [
          `Currently placed: ${isources.length} current source(s), ${resistors.length} resistor(s), ${vsources.length} voltage source(s).`,
        ],
      };
    }

    const iNodes = graph.compNodes.get(isources[0].id) ?? [];
    const rNodes = graph.compNodes.get(resistors[0].id) ?? [];
    const rParallel =
      rNodes.length === 2 &&
      ((rNodes[0] === nodeA && rNodes[1] === nodeB) ||
        (rNodes[0] === nodeB && rNodes[1] === nodeA));
    const iParallel =
      iNodes.length === 2 &&
      ((iNodes[0] === nodeA && iNodes[1] === nodeB) ||
        (iNodes[0] === nodeB && iNodes[1] === nodeA));

    if (!rParallel || !iParallel) {
      return {
        correct: false,
        summary: 'I_N and R_N must both be wired directly in parallel between terminal a and terminal b.',
        details: ['Connect the top of both I_N and R_N to terminal a, and the bottom of both to terminal b.'],
      };
    }

    const rawIVal = parseEngineeringNumericValue(isources[0].label);
    const rawRVal = parseEngineeringNumericValue(resistors[0].label);
    // In ScratchPad SVG, isource arrow points from terms[0] -> terms[1]
    const studentIsc = rawIVal !== null ? (iNodes[1] === nodeA ? rawIVal : -rawIVal) : null;

    const issues: string[] = [];
    if (rawRVal === null) {
      issues.push('Enter the numeric value on R_N (e.g. "4Ω").');
    } else if (!isNumericClose(rawRVal, expRth, 0.05, 0.15)) {
      issues.push(`R_N value ${rawRVal} Ω does not match expected Norton resistance.`);
    }

    if (rawIVal === null || studentIsc === null) {
      issues.push('Enter the numeric current on I_N (e.g. "3A").');
    } else if (!isNumericClose(studentIsc, expIsc, 0.05, 0.15)) {
      if (isNumericClose(-studentIsc, expIsc, 0.05, 0.15)) {
        issues.push('I_N arrow direction is backwards! Double-tap the current source twice (180°) to flip arrow direction.');
      } else {
        issues.push(`I_N delivers ${studentIsc.toFixed(2)} A toward terminal a, differing from expected I_sc.`);
      }
    }

    if (issues.length > 0) {
      return {
        correct: false,
        summary: 'Parallel topology is correct, check direction / values:',
        details: issues,
      };
    }

    return {
      correct: true,
      summary: `Verified! Norton equivalent I_N = ${studentIsc} A || R_N = ${rawRVal} Ω across a–b.`,
      details: ['Parallel topology, arrow direction, and numeric values match.'],
    };
  }

  // SWITCHING EQUIVALENT GRADING (0-, 0+, inf)
  const expectations = task.switchingExpectations ?? [];
  const lockedSet = new Set(task.lockedCompIds);
  const leftoverStorageOrSw = userPage.components.filter(
    (c) => c.kind === 'capacitor' || c.kind === 'inductor' || c.kind === 'switch',
  );
  if (leftoverStorageOrSw.length > 0) {
    const names = leftoverStorageOrSw.map((c) => c.label || c.kind).join(', ');
    return {
      correct: false,
      summary: 'Replace all switches, capacitors, and inductors with their equivalent elements.',
      details: [
        `Still on canvas: ${names}. Erase components that become Open Circuit, use Wire for Short Circuit, or swap C/L for V/I sources at t = 0⁺.`,
      ],
    };
  }

  if (task.requiredFixedCount) {
    const currResistors = userPage.components.filter((c) => c.kind === 'resistor').length;
    const currLockedSources = userPage.components.filter(
      (c) =>
        lockedSet.has(c.id) &&
        (c.kind === 'vsource' || c.kind === 'isource' || c.kind === 'dep-source'),
    ).length;
    if (
      currResistors < task.requiredFixedCount.resistors ||
      currLockedSources < task.requiredFixedCount.sources
    ) {
      return {
        correct: false,
        summary: 'Fixed circuit components were accidentally removed.',
        details: ['Use Reset if needed so all backbone resistors and sources remain in the circuit.'],
      };
    }
  }

  const baseExpectedGraph = buildExpectedSwitchingGraph(
    task.starterPage,
    expectations.filter((e) => e.expectedRole === 'short'),
  );
  const claimedCompIds = new Set<string>();
  const acceptedShortExps: SwitchingBranchExpectation[] = expectations.filter(
    (e) => e.expectedRole === 'short',
  );

  const issues: string[] = [];
  for (const exp of expectations) {
    const mid = { x: (exp.termA.x + exp.termB.x) / 2, y: (exp.termA.y + exp.termB.y) / 2 };
    const nodeA = resolveBranchNode(exp.termA, exp.anchorPtsA, graph);
    const nodeB = resolveBranchNode(exp.termB, exp.anchorPtsB, graph);
    const lNodeA = resolveAnchorNode(exp.anchorPtsA, graph);
    const lNodeB = resolveAnchorNode(exp.anchorPtsB, graph);
    const expNodeA = baseExpectedGraph.nodeOfPoint(exp.termA);
    const expNodeB = baseExpectedGraph.nodeOfPoint(exp.termB);
    const parallelShortExpected = expNodeA >= 0 && expNodeB >= 0 && expNodeA === expNodeB;

    const isLocalGapBridgedByUnlockedComp = userPage.components.some((c) => {
      if (lockedSet.has(c.id) || c.kind === 'node' || c.kind === 'ground' || c.kind === 'wire') {
        return false;
      }
      if (Math.hypot(c.x - mid.x, c.y - mid.y) <= 12) return true;
      const terms = getComponentTerminals(c);
      if (terms.length < 2) return false;
      const matchDirect =
        Math.hypot(terms[0].x - exp.termA.x, terms[0].y - exp.termA.y) <= 10 &&
        Math.hypot(terms[1].x - exp.termB.x, terms[1].y - exp.termB.y) <= 10;
      const matchRev =
        Math.hypot(terms[0].x - exp.termB.x, terms[0].y - exp.termB.y) <= 10 &&
        Math.hypot(terms[1].x - exp.termA.x, terms[1].y - exp.termA.y) <= 10;
      return matchDirect || matchRev;
    });

    if (exp.expectedRole === 'short') {
      const shortedOk =
        nodeA >= 0 &&
        nodeB >= 0 &&
        nodeA === nodeB &&
        (lNodeA < 0 || lNodeB < 0 || lNodeA === lNodeB);
      if (!shortedOk) {
        issues.push(
          `${exp.label || exp.originalKind} must become a SHORT CIRCUIT (draw a Wire bridging its two terminals).`,
        );
      }
    } else if (exp.expectedRole === 'open') {
      const wireBridgesGap = graph.segmentPassesThrough(mid, 8);
      const unexpectedShort =
        !parallelShortExpected && nodeA >= 0 && nodeB >= 0 && nodeA === nodeB;
      if (wireBridgesGap || isLocalGapBridgedByUnlockedComp || unexpectedShort) {
        issues.push(
          `${exp.label || exp.originalKind} must become an OPEN CIRCUIT (erase it and leave the gap open).`,
        );
      }
    } else if (exp.expectedRole === 'vsource') {
      const targetVal = exp.expectedValue ?? 0;
      const vMatch = findSourceBetweenCoords(
        userPage.components,
        graph,
        'vsource',
        exp,
        lockedSet,
        claimedCompIds,
      );
      if (!vMatch) {
        // Also accept short wire if exact continuity voltage is 0V
        if (
          Math.abs(targetVal) < 0.05 &&
          nodeA >= 0 &&
          nodeB >= 0 &&
          nodeA === nodeB &&
          (lNodeA < 0 || lNodeB < 0 || lNodeA === lNodeB)
        ) {
          acceptedShortExps.push(exp);
          continue;
        }
        issues.push(
          `Replace ${exp.label || 'Capacitor'} at t = 0⁺ with a constant DC Voltage Source connected across its terminals.`,
        );
      } else {
        claimedCompIds.add(vMatch.comp.id);
        const parsed = parseEngineeringNumericValue(vMatch.comp.label);
        if (parsed === null) {
          issues.push(`Set the held voltage value on ${vMatch.comp.label || 'your Capacitor source'} (e.g. "${targetVal.toFixed(1)}V").`);
        } else {
          // Signed check (+ terminal = term0 of placed vsource should match polarity of branch fromNode -> toNode = termA -> termB)
          const signedV = vMatch.directSameOrder ? parsed : -parsed;
          if (!isNumericClose(signedV, targetVal, 0.06, 0.15)) {
            if (isNumericClose(-signedV, targetVal, 0.06, 0.15)) {
              issues.push(
                `Voltage source for ${exp.label} has backwards +/− polarity! Double-tap it twice to rotate 180° (or negate its label).`,
              );
            } else {
              issues.push(
                `Voltage source for ${exp.label} is ${signedV.toFixed(2)} V, expected ${targetVal.toFixed(2)} V.`,
              );
            }
          }
        }
      }
    } else if (exp.expectedRole === 'isource') {
      const targetVal = exp.expectedValue ?? 0;
      const iMatch = findSourceBetweenCoords(
        userPage.components,
        graph,
        'isource',
        exp,
        lockedSet,
        claimedCompIds,
      );
      if (!iMatch) {
        if (
          Math.abs(targetVal) < 0.05 &&
          !graph.segmentPassesThrough(mid, 8) &&
          !isLocalGapBridgedByUnlockedComp &&
          (parallelShortExpected || nodeA < 0 || nodeB < 0 || nodeA !== nodeB)
        ) {
          continue;
        }
        issues.push(
          `Replace ${exp.label || 'Inductor'} at t = 0⁺ with a constant DC Current Source connected across its terminals.`,
        );
      } else {
        claimedCompIds.add(iMatch.comp.id);
        const parsed = parseEngineeringNumericValue(iMatch.comp.label);
        if (parsed === null) {
          issues.push(`Set the held current value on ${iMatch.comp.label || 'your Inductor source'} (e.g. "${targetVal.toFixed(2)}A").`);
        } else {
          const signedI = iMatch.directSameOrder ? parsed : -parsed;
          if (!isNumericClose(signedI, targetVal, 0.06, 0.15)) {
            if (isNumericClose(-signedI, targetVal, 0.06, 0.15)) {
              issues.push(
                `Current source arrow for ${exp.label} points the wrong way! Double-tap it twice to reverse 180° (or negate its label).`,
              );
            } else {
              issues.push(
                `Current source for ${exp.label} is ${signedI.toFixed(2)} A, expected ${targetVal.toFixed(2)} A.`,
              );
            }
          }
        }
      }
    }
  }

  if (issues.length === 0) {
    const extraComps = userPage.components.filter(
      (c) =>
        !lockedSet.has(c.id) &&
        c.kind !== 'wire' &&
        c.kind !== 'node' &&
        c.kind !== 'ground' &&
        !claimedCompIds.has(c.id),
    );
    if (extraComps.length > 0) {
      issues.push(
        `Remove unexpected extra component(s): ${extraComps.map((c) => c.label || c.kind).join(', ')}.`,
      );
    }

    const backboneExpectedGraph = buildExpectedSwitchingGraph(task.starterPage, acceptedShortExps);
    const lockedElecTerminals: WirePoint[] = [];
    for (const c of task.starterPage.components) {
      if (!lockedSet.has(c.id) || c.kind === 'node') continue;
      lockedElecTerminals.push(...getComponentTerminals(c));
    }

    let sawDisconnected = false;
    let sawUnintendedShort = false;
    for (let i = 0; i < lockedElecTerminals.length; i++) {
      const p1 = lockedElecTerminals[i];
      const e1 = backboneExpectedGraph.nodeOfPoint(p1);
      const u1 = graph.nodeOfPoint(p1);
      if (e1 < 0) continue;
      for (let j = i + 1; j < lockedElecTerminals.length; j++) {
        const p2 = lockedElecTerminals[j];
        const e2 = backboneExpectedGraph.nodeOfPoint(p2);
        const u2 = graph.nodeOfPoint(p2);
        if (e2 < 0) continue;
        if (e1 === e2 && (u1 < 0 || u2 < 0 || u1 !== u2)) {
          sawDisconnected = true;
        } else if (e1 !== e2 && u1 >= 0 && u2 >= 0 && u1 === u2) {
          sawUnintendedShort = true;
        }
      }
    }
    if (sawDisconnected) {
      issues.push(
        'A wire connecting fixed circuit components was disconnected. Reconnect it or use Reset.',
      );
    }
    if (sawUnintendedShort) {
      issues.push(
        'An unintended short circuit was drawn between fixed circuit nodes. Remove the extra wire.',
      );
    }
  }

  if (issues.length > 0) {
    return {
      correct: false,
      summary: 'Equivalent circuit has issues to fix:',
      details: issues,
    };
  }

  return {
    correct: true,
    summary: `Verified! Equivalent circuit at ${task.title.replace(/^Draw Equivalent Circuit at /, '')} is electrically exact.`,
    details: expectations.map(
      (e) =>
        `${e.label || e.originalKind}: ${
          e.expectedRole === 'short'
            ? 'Short Circuit (Wire)'
            : e.expectedRole === 'open'
              ? 'Open Circuit'
              : e.expectedRole === 'vsource'
                ? `Voltage Source (${(e.expectedValue ?? 0).toFixed(2)} V)`
                : `Current Source (${(e.expectedValue ?? 0).toFixed(2)} A)`
        } ✓`,
    ),
  };
}

function buildExpectedSwitchingGraph(
  starterPage: ScratchPageData,
  shortExps: SwitchingBranchExpectation[],
): ElectricalGraph {
  const virtualPage: ScratchPageData = {
    strokes: [],
    components: starterPage.components.filter(
      (c) => c.kind !== 'capacitor' && c.kind !== 'inductor' && c.kind !== 'switch',
    ),
    wires: [
      ...(starterPage.wires ?? []),
      ...shortExps.map((e, i) => ({
        id: `__exp_short_${i}`,
        points: [e.termA, e.termB],
      })),
    ],
  };
  return extractElectricalGraph(virtualPage, 8);
}

function resolveAnchorNode(anchors: WirePoint[] | undefined, graph: ElectricalGraph): number {
  if (!anchors) return -1;
  for (const pt of anchors) {
    const n = graph.nodeOfPoint(pt);
    if (n >= 0) return n;
  }
  return -1;
}

function resolveBranchNode(
  term: WirePoint,
  anchors: WirePoint[] | undefined,
  graph: ElectricalGraph,
): number {
  const n = graph.nodeOfPoint(term);
  if (n >= 0) return n;
  return resolveAnchorNode(anchors, graph);
}

function findSourceBetweenCoords(
  components: PlacedComponent[],
  graph: ElectricalGraph,
  kind: 'vsource' | 'isource',
  exp: SwitchingBranchExpectation,
  lockedSet: Set<string>,
  claimedCompIds: Set<string>,
): { comp: PlacedComponent; directSameOrder: boolean } | null {
  const nodeA = resolveBranchNode(exp.termA, exp.anchorPtsA, graph);
  const nodeB = resolveBranchNode(exp.termB, exp.anchorPtsB, graph);
  const lNodeA = resolveAnchorNode(exp.anchorPtsA, graph);
  const lNodeB = resolveAnchorNode(exp.anchorPtsB, graph);
  const targetNodeA = lNodeA >= 0 && lNodeB >= 0 && lNodeA !== lNodeB ? lNodeA : nodeA;
  const targetNodeB = lNodeA >= 0 && lNodeB >= 0 && lNodeA !== lNodeB ? lNodeB : nodeB;

  const candidates = components.filter(
    (c) => c.kind === kind && !lockedSet.has(c.id) && !claimedCompIds.has(c.id),
  );

  const matchGraphOrder = (c: PlacedComponent): boolean | null => {
    if (targetNodeA < 0 || targetNodeB < 0 || targetNodeA === targetNodeB) return null;
    const cNodes = graph.compNodes.get(c.id) ?? [];
    if (cNodes.length < 2) return null;
    if (cNodes[0] === targetNodeA && cNodes[1] === targetNodeB) return true;
    if (cNodes[0] === targetNodeB && cNodes[1] === targetNodeA) return false;
    return null;
  };

  if (targetNodeA >= 0 && targetNodeB >= 0 && targetNodeA !== targetNodeB) {
    // 1) Prefer spatial endpoint match that also connects to (targetNodeA, targetNodeB)
    for (const c of candidates) {
      const terms = getComponentTerminals(c);
      if (terms.length < 2) continue;
      const gOrder = matchGraphOrder(c);
      if (gOrder === null) continue;
      const dSame =
        Math.hypot(terms[0].x - exp.termA.x, terms[0].y - exp.termA.y) <= 10 &&
        Math.hypot(terms[1].x - exp.termB.x, terms[1].y - exp.termB.y) <= 10;
      if (dSame && gOrder) return { comp: c, directSameOrder: true };
      const dRev =
        Math.hypot(terms[0].x - exp.termB.x, terms[0].y - exp.termB.y) <= 10 &&
        Math.hypot(terms[1].x - exp.termA.x, terms[1].y - exp.termA.y) <= 10;
      if (dRev && !gOrder) return { comp: c, directSameOrder: false };
    }

    // 2) Fallback: any unclaimed candidate connected across (targetNodeA, targetNodeB)
    for (const c of candidates) {
      const gOrder = matchGraphOrder(c);
      if (gOrder !== null) return { comp: c, directSameOrder: gOrder };
    }
    return null;
  }

  // Fallback when nodes are not distinct: check spatial endpoint correspondence
  for (const c of candidates) {
    const terms = getComponentTerminals(c);
    if (terms.length < 2) continue;
    const dSame =
      Math.hypot(terms[0].x - exp.termA.x, terms[0].y - exp.termA.y) <= 10 &&
      Math.hypot(terms[1].x - exp.termB.x, terms[1].y - exp.termB.y) <= 10;
    if (dSame) return { comp: c, directSameOrder: true };
    const dRev =
      Math.hypot(terms[0].x - exp.termB.x, terms[0].y - exp.termB.y) <= 10 &&
      Math.hypot(terms[1].x - exp.termA.x, terms[1].y - exp.termA.y) <= 10;
    if (dRev) return { comp: c, directSameOrder: false };
  }

  return null;
}
