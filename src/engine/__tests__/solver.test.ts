import { describe, expect, it } from 'vitest';
import { solveCircuit } from '../solver';
import { checkLinearEquationEquivalence } from '../equationChecker';
import {
  isNumericClose,
  CURRICULUM_MODULES,
  INITIAL_PROGRESS,
  getAllSectionsOrdered,
  getModuleSubjectCompletion,
  getNextSection,
  getSubjectLives,
  MAX_SECTION_LIVES,
  pickNaturalVariety,
} from '../curriculum';
import {
  buildAnimatedSimplification,
  generateGuidedLessonExercise,
  generateSectionExample,
  getSectionLesson,
} from '../sectionLessons';
import {
  EXAM_PRESETS,
  generateExam,
  gradeExam,
} from '../examGenerator';
import {
  collectSnapTargets,
  convertNetlistToScratchPage,
  deleteCircuitGroup,
  deleteScratchpadFromLibrary,
  doesStrokeIntersectComponent,
  duplicateCircuitGroup,
  exportScratchpadToJson,
  findConnectedCircuitGroup,
  getCircuitGroupBounds,
  getComponentLabelPlacement,
  getComponentTerminals,
  GRID_SIZE,
  loadScratchpadLibrary,
  loadTrashedScratchpads,
  parseImportedScratchpadJson,
  pruneExpiredTrashedScratchpads,
  extractAutoLabelIndex,
  getAutoLabelPrefix,
  resolveConnectedCircuitLabels,
  resolveLabelsAfterWireAdded,
  resizeCircuitGroup,
  restoreScratchpadFromTrash,
  routeOrthogonalWire,
  saveScratchpadToLibrary,
  SCRATCHPAD_TRASH_KEY,
  SCRATCHPAD_TRASH_RETENTION_MS,
  snapComponentPosition,
  snapToGrid,
  translateCircuitGroup,
  type PlacedComponent,
  type SavedScratchpad,
  type ScratchPageData,
} from '../scratchpadStore';
import { recognizeAndStraightenStroke } from '../shapeRecognizer';
import {
  buildSwitchingTask,
  buildTwoTerminalTask,
  gradeCircuitBuildTask,
  parseEngineeringNumericValue,
} from '../circuitBuilderGrader';
import {
  DEFAULT_CALC_MEMORY,
  evaluateEngineeringExpr,
  solveLinearEquationsText,
  solveLinearMatrixSystem,
} from '../calculatorEngine';
import { parseEngineeringTokens } from '../../components/common/EngText';
import { BUILTIN_COURSES, type CourseDefinition } from '../../courses/registry';
import {
  addDaysIso,
  generateBalancedStudyPlan,
  getCourseTopicOptions,
  getLocalDateIso,
  loadStudyPlannerState,
  saveStudyPlannerState,
  type StudyPlannerState,
} from '../studyPlanner';
import {
  buildMod2MeteringNetlist,
  generateMod1PSCProblem,
  generateMod1RateProblem,
  generateMod1TellegenProblem,
  generateMod2ResistiveProblem,
  generateMod3Problem,
  generateMod4Problem,
  generateMod5InitCondProblem,
  generateMod6TransientProblem,
  generateMod7DampingProblem,
  generateMod7RLCSinusoidProblem,
  generateMod8ACPowerProblem,
  type Mod2Topology,
  type Mod3ScenarioType,
  type Mod4SandboxMode,
} from '../circuitGenerators';
import type { CircuitNetlist, DifficultyTier } from '../types';

function topologySignature(net: CircuitNetlist): string {
  const counts: Record<string, number> = {};
  for (const b of net.branches) {
    if (b.type === 'WIRE') continue;
    counts[b.type] = (counts[b.type] ?? 0) + 1;
  }
  const typeKey = Object.entries(counts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
  return `N${net.nodes.length}|M${net.meshes?.length ?? 0}|${typeKey}`;
}

function getBranchPolylinePts(
  b: CircuitNetlist['branches'][number],
  nodeMap: Map<string, CircuitNetlist['nodes'][number]>,
): { points: Array<{ x: number; y: number }>; symbolSegIdx: number } {
  const from = nodeMap.get(b.fromNode);
  const to = nodeMap.get(b.toNode);
  if (!from || !to) return { points: [], symbolSegIdx: 0 };
  if (b.waypoints && b.waypoints.length > 0) {
    const points = [{ x: from.x, y: from.y }, ...b.waypoints, { x: to.x, y: to.y }];
    const symbolSegIdx =
      b.symbolSegmentIndex !== undefined
        ? b.symbolSegmentIndex
        : b.waypoints.length === 2
          ? 1
          : Math.floor((points.length - 1) / 2);
    return { points, symbolSegIdx };
  }
  if (Math.abs(from.x - to.x) > 1 && Math.abs(from.y - to.y) > 1) {
    if (from.isGround) {
      return {
        points: [
          { x: from.x, y: from.y },
          { x: to.x, y: from.y },
          { x: to.x, y: to.y },
        ],
        symbolSegIdx: b.symbolSegmentIndex ?? 1,
      };
    }
    return {
      points: [
        { x: from.x, y: from.y },
        { x: from.x, y: to.y },
        { x: to.x, y: to.y },
      ],
      symbolSegIdx: b.symbolSegmentIndex ?? 0,
    };
  }
  return { points: [{ x: from.x, y: from.y }, { x: to.x, y: to.y }], symbolSegIdx: 0 };
}

function assertCleanSchematicGeometry(netlist: CircuitNetlist, context: string) {
  const nodeMap = new Map(netlist.nodes.map((n) => [n.id, n]));
  const symbols: Array<{
    id: string;
    ax: number;
    ay: number;
    bx: number;
    by: number;
    mx: number;
    my: number;
    ux: number;
    uy: number;
  }> = [];

  for (const b of netlist.branches) {
    if (b.type === 'WIRE' || b.type === 'SHORT') continue;
    const { points, symbolSegIdx } = getBranchPolylinePts(b, nodeMap);
    expect(points.length, `${context} ${b.id} polyline`).toBeGreaterThanOrEqual(2);
    const pStart = points[symbolSegIdx];
    const pEnd = points[symbolSegIdx + 1];
    const segLen = Math.hypot(pEnd.x - pStart.x, pEnd.y - pStart.y);
    expect(segLen, `${context} branch ${b.id} symbol segment too short (${segLen})`).toBeGreaterThanOrEqual(75);
    const ux = (pEnd.x - pStart.x) / segLen;
    const uy = (pEnd.y - pStart.y) / segLen;
    const mx = (pStart.x + pEnd.x) / 2;
    const my = (pStart.y + pEnd.y) / 2;
    symbols.push({
      id: b.id,
      ax: mx - ux * 27,
      ay: my - uy * 27,
      bx: mx + ux * 27,
      by: my + uy * 27,
      mx,
      my,
      ux,
      uy,
    });
  }

  for (let i = 0; i < symbols.length; i++) {
    for (let j = i + 1; j < symbols.length; j++) {
      const dist = Math.hypot(symbols[i].mx - symbols[j].mx, symbols[i].my - symbols[j].my);
      expect(
        dist,
        `${context} overlapping component symbols: ${symbols[i].id} & ${symbols[j].id}`,
      ).toBeGreaterThanOrEqual(48);
    }
  }

  for (const b of netlist.branches) {
    const { points } = getBranchPolylinePts(b, nodeMap);
    for (const pt of points) {
      for (const sym of symbols) {
        if (sym.id === b.id) continue;
        const proj = (pt.x - sym.mx) * sym.ux + (pt.y - sym.my) * sym.uy;
        const perp = Math.abs((pt.x - sym.mx) * -sym.uy + (pt.y - sym.my) * sym.ux);
        const insideSymbolSpan = perp < 10 && Math.abs(proj) < 25;
        expect(
          insideSymbolSpan,
          `${context} wire vertex (${pt.x},${pt.y}) of branch ${b.id} lands inside component ${sym.id}`,
        ).toBe(false);
      }
    }
  }
}

describe('MNA Solver & Assignment Benchmarks', () => {
  it('reproduces Assignment 4 exact 5-resistor bridge values (V_oc=15V, R_Th=13/9 kΩ)', () => {
    const net: CircuitNetlist = {
      id: 'assign4-exact',
      title: 'Assignment 4',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v1', x: 0, y: 0 },
        { id: '2', label: 'v2', x: 0, y: 0 },
        { id: 'a', label: 'a', x: 0, y: 0 },
        { id: '0', label: 'GND', x: 0, y: 0, isGround: true },
      ],
      branches: [
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '0', value: 10 },
        { id: 'r1', label: 'R1', type: 'R', fromNode: '1', toNode: '2', value: 1500 },
        { id: 'r2', label: 'R2', type: 'R', fromNode: '2', toNode: '0', value: 3300 },
        { id: 'r3', label: 'R3', type: 'R', fromNode: '2', toNode: 'a', value: 1000 },
        { id: 'r4', label: 'R4', type: 'R', fromNode: 'a', toNode: '0', value: 10000 },
        { id: 'r5', label: 'R5', type: 'R', fromNode: '1', toNode: 'a', value: 10000 },
        { id: 'is', label: 'Is', type: 'I', fromNode: '1', toNode: 'a', value: 0.006 },
      ],
    };

    const oc = solveCircuit(net);
    expect(oc.nodeVoltages['a'].re).toBeCloseTo(15, 4);

    const sc = solveCircuit({
      ...net,
      branches: [...net.branches, { id: 'sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    });
    expect(sc.branches['sc'].current.re).toBeCloseTo(0.0135 / 1.3, 4);
    expect(oc.nodeVoltages['a'].re / sc.branches['sc'].current.re).toBeCloseTo((13 / 9) * 1000, 2);
  });

  it('reproduces Assignment 5 exact negative R_Th (-1.2247 Ω) & V_oc (7.2932 V)', () => {
    const net: CircuitNetlist = {
      id: 'assign5-exact',
      title: 'Assignment 5',
      mode: 'dc',
      nodes: [
        { id: 'a', label: 'v1', x: 0, y: 0 },
        { id: '3', label: 'v3', x: 0, y: 0 },
        { id: '2', label: 'v2', x: 0, y: 0 },
        { id: '0', label: 'GND', x: 0, y: 0, isGround: true },
      ],
      branches: [
        { id: 'vccs', label: '2va', type: 'VCCS', fromNode: '0', toNode: 'a', value: 2, controlNodes: ['2', '0'] },
        { id: 'r1', label: 'R1', type: 'R', fromNode: 'a', toNode: '3', value: 16 },
        { id: 'r2', label: 'R2', type: 'R', fromNode: '3', toNode: '0', value: 14 },
        { id: 'e', label: 'E', type: 'V', fromNode: '3', toNode: '2', value: 8 },
        { id: 'r3', label: 'R3', type: 'R', fromNode: 'a', toNode: '2', value: 10 },
        { id: 'r4', label: 'R4', type: 'R', fromNode: '2', toNode: '0', value: 8 },
      ],
    };

    const oc = solveCircuit(net);
    expect(oc.nodeVoltages['a'].re).toBeCloseTo(7.2932, 3);
    const sc = solveCircuit({
      ...net,
      branches: [...net.branches, { id: 'sc', label: 'SC', type: 'SHORT', fromNode: 'a', toNode: '0', value: 0 }],
    });
    expect(sc.branches['sc'].current.re).toBeCloseTo(-5.9552, 3);
    expect(oc.nodeVoltages['a'].re / sc.branches['sc'].current.re).toBeCloseTo(-1.2247, 3);
  });

  it('reproduces Assignment 7 & Assignment 8 exact transient solutions', () => {
    const a7 = generateMod5InitCondProblem(false, 5);
    expect(a7.iL0Minus).toBeCloseTo(-10 / 3, 3);
    expect(a7.vC10Minus).toBeCloseTo(-40 / 3, 3);
    expect(a7.vC20Minus).toBeCloseTo(-230 / 3, 3);
    expect(a7.iR40Plus).toBeCloseTo(10 / 3, 3);
    expect(a7.vL0Plus).toBeCloseTo(0, 3);
    expect(a7.iC10Plus).toBeCloseTo(-5 / 3, 3);
    expect(a7.iaEqInf).toBeCloseTo(0, 3);

    const a8 = generateMod6TransientProblem(undefined, false, 5);
    expect(a8.x0Minus).toBeCloseTo(14.990631, 3);
    expect(a8.xInf).toBeCloseTo(29.977517, 3);
    expect(a8.rTh).toBeCloseTo(4000, 1);
    expect(a8.tau).toBeCloseTo(4, 2);
    expect(a8.wInfJ).toBeCloseTo(0.449326, 3);
  });

  it('generates valid, Tellegen-balanced problems across all 17 subjects and Tiers 1–6', () => {
    const tiers: DifficultyTier[] = [1, 2, 3, 4, 5, 6];
    const mod3ScenariosBySubj: Record<'nodal' | 'sn' | 'mesh', Record<DifficultyTier, Mod3ScenarioType>> = {
      nodal: {
        1: 'nodal-1node',
        2: 'nodal-standard',
        3: 'nodal-grounded-v',
        4: 'nodal-3node-dep',
        5: 'nodal-midterm24-q2',
        6: 'nodal-honours-dual-dep',
      },
      sn: {
        1: 'nodal-supernode-2node',
        2: 'nodal-supernode-right',
        3: 'nodal-supernode-bridge',
        4: 'nodal-dep-supernode',
        5: 'assign2-coupled-supernode',
        6: 'beyond-extended-supernode',
      },
      mesh: {
        1: 'mesh-2mesh-basic',
        2: 'mesh-2mesh-supermesh',
        3: 'mesh-2d-stacked',
        4: 'mesh-dep-supermesh',
        5: 'mesh-final24-q1',
        6: 'mesh-honours-2x2',
      },
    };
    const mod4ModesBySubj: Record<'sp' | 'thInd' | 'thDep', Record<DifficultyTier, Mod4SandboxMode>> = {
      sp: {
        1: 'superposition',
        2: 'superposition',
        3: 'superposition',
        4: 'superposition',
        5: 'superposition',
        6: 'superposition',
      },
      thInd: {
        1: 'thevenin-indep',
        2: 'thevenin-indep',
        3: 'thevenin-indep',
        4: 'midterm24-bridge',
        5: 'assign4-bridge',
        6: 'assign4-bridge',
      },
      thDep: {
        1: 'thevenin-dep',
        2: 'midterm16-q3',
        3: 'midterm16-q2',
        4: 'thevenin-dep',
        5: 'assign5-neg-rth',
        6: 'assign5-neg-rth',
      },
    };

    for (const tier of tiers) {
      for (let iter = 0; iter < 12; iter++) {
        // Mod 1: PSC, Tellegen, Rates
        const p1 = generateMod1PSCProblem(tier);
        expect(Math.abs(p1.absorbedPower)).toBeGreaterThan(0);
        if (tier >= 2) {
          const sp1 = solveCircuit(p1.netlist);
          expect(sp1.valid).toBe(true);
          expect(sp1.netPowerErrorP).toBeLessThan(1e-6);
        }

        const isRevTel = iter % 2 === 1;
        const t1 = generateMod1TellegenProblem(isRevTel, tier);
        const st1 = solveCircuit(t1.netlist);
        expect(st1.valid).toBe(true);
        expect(st1.netPowerErrorP).toBeLessThan(1e-6);
        expect(t1.intermediatePrompts.length).toBeGreaterThanOrEqual(1);
        for (const ip of t1.intermediatePrompts) {
          expect(Number.isFinite(ip.expected)).toBe(true);
        }
        for (const n of t1.netlist.nodes) {
          if (!n.isGround) expect(n.showBadge).toBe(true);
        }
        for (const b of t1.netlist.branches) {
          if (b.type === 'WIRE') continue;
          if (!isRevTel) {
            expect(b.voltageLabel ?? '').not.toMatch(/\d\s*V$/);
            expect(b.currentLabel ?? '').not.toMatch(/\d\s*A$/);
          } else if (b.id !== t1.unknownBranchId) {
            expect(b.voltageLabel ?? '').not.toMatch(/\d\s*V$/);
            expect(b.currentLabel ?? '').not.toMatch(/\d\s*A$/);
          }
        }
        if (isRevTel) {
          expect(t1.reverseGivenText).toBeTruthy();
        }

        const r1 = generateMod1RateProblem(tier);
        expect(Number.isFinite(r1.expected)).toBe(true);

        // Mod 2: Circuits + Metering
        const p2 = generateMod2ResistiveProblem(iter % 3 === 0, undefined, tier);
        const sp2 = solveCircuit(p2.netlist);
        expect(sp2.valid).toBe(true);
        expect(sp2.netPowerErrorP).toBeLessThan(1e-6);
        expect(Number.isFinite(p2.expectedAnswer)).toBe(true);
        for (const f of p2.intermediateFields ?? []) {
          expect(Number.isFinite(f.expected)).toBe(true);
        }

        for (const mMode of ['voltmeter', 'ammeter'] as const) {
          const m = buildMod2MeteringNetlist({
            mode: mMode,
            Vs: 12,
            R1: mMode === 'voltmeter' ? 10000 : 10,
            R2: mMode === 'voltmeter' ? 10000 : 10,
            R3: mMode === 'voltmeter' ? 5000 : 5,
            R4: mMode === 'voltmeter' ? 15000 : 15,
            meterR: mMode === 'voltmeter' ? 50000 : 1,
            tier,
          });
          const sm = solveCircuit(m.netlist);
          expect(sm.valid, `mod2-${mMode}-t${tier}`).toBe(true);
          expect(sm.netPowerErrorP).toBeLessThan(1e-6);
          expect(Number.isFinite(m.actualReading)).toBe(true);
        }

        // Mod 3: All 3 subjects + equation checks
        for (const key of ['nodal', 'sn', 'mesh'] as const) {
          const p3 = generateMod3Problem(mod3ScenariosBySubj[key][tier], false, tier);
          const s3 = solveCircuit(p3.netlist);
          expect(s3.valid, `mod3-${key}-t${tier}`).toBe(true);
          expect(s3.netPowerErrorP, `mod3-${key}-t${tier} power`).toBeLessThan(1e-6);
          for (const tv of p3.targetVars) {
            expect(Number.isFinite(tv.value), `mod3-${key}-t${tier} ${tv.varName}`).toBe(true);
          }
          if (iter < 3) {
            for (const step of p3.equationSteps) {
              for (const eqStr of step.acceptedEquations) {
                const chk = checkLinearEquationEquivalence(eqStr, step.acceptedEquations, step.variables);
                expect(chk.isValid, `mod3-${key}-t${tier} step ${step.id}: ${eqStr}`).toBe(true);
              }
            }
          }
        }

        // Mod 4: Superposition + Indep Thévenin + Dep Thévenin
        for (const key of ['sp', 'thInd', 'thDep'] as const) {
          const p4 = generateMod4Problem(mod4ModesBySubj[key][tier], false, tier);
          const s4 = solveCircuit(p4.netlist);
          expect(s4.valid, `mod4-${key}-t${tier}`).toBe(true);
          expect(s4.netPowerErrorP).toBeLessThan(1e-6);
          if (key === 'sp' && p4.partialResponses) {
            const sum = Object.values(p4.partialResponses).reduce((a, b) => a + b, 0);
            expect(sum, `mod4-sp-t${tier} sum`).toBeCloseTo(p4.totalResponse, 3);
          } else if (Math.abs(p4.isc) > 1e-4 && Math.abs(p4.rth) > 1e-4) {
            expect(p4.voc / p4.isc, `mod4-${key}-t${tier} V_oc/I_sc`).toBeCloseTo(p4.rth, 2);
          }
        }

        // Mod 5: lc-basic + assign7-multi-storage
        for (const m5Kind of ['lc-basic', 'assign7-multi-storage'] as const) {
          const p5 = generateMod5InitCondProblem(false, tier, m5Kind);
          expect(Number.isFinite(p5.iL0Minus)).toBe(true);
          expect(Number.isFinite(p5.vC10Minus)).toBe(true);
          for (const st of ['t0-minus', 't0-plus', 't-inf'] as const) {
            expect(solveCircuit(p5.buildNetlistForStage(st)).valid, `mod5-${m5Kind}-t${tier}-${st}`).toBe(true);
          }
        }

        // Mod 6: RC + RL
        for (const m6Kind of ['RC', 'RL'] as const) {
          const p6 = generateMod6TransientProblem(m6Kind, false, tier);
          expect(p6.rTh, `mod6-${m6Kind}-t${tier} rTh`).toBeGreaterThan(0);
          expect(p6.tau, `mod6-${m6Kind}-t${tier} tau`).toBeGreaterThan(0.3);
          for (const st of ['t0-minus', 't0-plus', 't-inf'] as const) {
            expect(solveCircuit(p6.buildNetlistForStage(st)).valid, `mod6-${m6Kind}-t${tier}-${st}`).toBe(true);
          }
        }

        // Mod 7: Phasor RLC + Damping
        const p7 = generateMod7RLCSinusoidProblem(false, tier);
        const s7 = solveCircuit(p7.netlist);
        expect(s7.valid, `mod7-phasor-t${tier}`).toBe(true);
        expect(s7.netPowerErrorP).toBeLessThan(1e-6);

        const d7 = generateMod7DampingProblem(tier);
        expect(d7.alpha).toBeGreaterThan(0);
        expect(d7.omega0).toBeGreaterThan(0);
        if (tier === 6) {
          const ti = solveCircuit({
            ...d7.netlist,
            branches: [
              ...d7.netlist.branches.filter((b) => b.type !== 'L' && b.type !== 'C'),
              { id: '__ti', label: '1A', type: 'TEST_I', fromNode: '0', toNode: '1', value: 1 },
            ],
          });
          expect(ti.nodeVoltages['1'].re).toBeCloseTo(d7.rEq, 3);
        }

        // Mod 8: AC Power + PF Correction
        const p8 = generateMod8ACPowerProblem(false, tier, false);
        const s8 = solveCircuit(p8.netlist);
        expect(s8.valid).toBe(true);
        expect(s8.netPowerErrorP).toBeLessThan(1e-6);
        expect(Math.abs(s8.totalAbsorbedQ - s8.totalDeliveredQ)).toBeLessThan(1e-6);
        expect(p8.zThRe, `mod8-ac-t${tier} zThRe`).toBeGreaterThan(0);

        const p8Lag = generateMod8ACPowerProblem(false, tier, true);
        const s8Lag = solveCircuit(p8Lag.netlist);
        expect(s8Lag.valid).toBe(true);
        expect(s8Lag.netPowerErrorP).toBeLessThan(1e-6);
        expect(Math.abs(s8Lag.totalAbsorbedQ - s8Lag.totalDeliveredQ)).toBeLessThan(1e-6);
        expect(p8Lag.sourceQ, `mod8-pf-t${tier} sourceQ`).toBeGreaterThan(0);
        expect(p8Lag.pfCorrC_mF, `mod8-pf-t${tier} pfCorr`).toBeGreaterThan(0);
      }
    }
  });
});

describe('Linear Equation Equivalence Checker', () => {
  it('accepts algebraically rearranged equivalent equations and rejects sign errors', () => {
    const res1 = checkLinearEquationEquivalence(
      '5*v1 - 2*v2 - 36 = 0',
      ['v1/4 + (v1 - v2)/6 = 3'],
      ['v1', 'v2'],
    );
    expect(res1.isValid).toBe(true);

    const resSign = checkLinearEquationEquivalence(
      '5*v1 - 2*v2 = -36',
      ['v1/4 + (v1 - v2)/6 = 3'],
      ['v1', 'v2'],
    );
    expect(resSign.isValid).toBe(false);
    expect(resSign.status).toBe('sign-error');

    // Mobile/tablet formatting, capitalization, spacing, and factored forms
    expect(checkLinearEquationEquivalence('v1/6+v1/12=6', ['v1/6 + v1/12 = 6'], ['v1']).isValid).toBe(true);
    expect(checkLinearEquationEquivalence('V1/6 + V1/12 = 6', ['v1/6 + v1/12 = 6'], ['v1']).isValid).toBe(true);
    expect(checkLinearEquationEquivalence('v₁/6 + v₁/12 = 6', ['v1/6 + v1/12 = 6'], ['v1']).isValid).toBe(true);
    expect(checkLinearEquationEquivalence('(1/6)v1 + (1/12)v1 = 6', ['v1/6 + v1/12 = 6'], ['v1']).isValid).toBe(true);
    expect(checkLinearEquationEquivalence('v1(1/6 + 1/12) = 6', ['v1/6 + v1/12 = 6'], ['v1']).isValid).toBe(true);
    expect(checkLinearEquationEquivalence('v 1 ÷ 6 + v_1 ÷ 12 = 6', ['v1/6 + v1/12 = 6'], ['v1']).isValid).toBe(true);
  });
});

describe('Engineering Calculator & Linear Solver', () => {
  it('evaluates DEG/RAD trig, parallel ||, complex polar/rect, SI units, and memory', () => {
    const baseOpts = { angleMode: 'deg' as const, ans: 2, memory: { ...DEFAULT_CALC_MEMORY, M: 5, A: 3 } };

    const parRes = evaluateEngineeringExpr('6 || 12', baseOpts);
    expect(parRes.ok).toBe(true);
    expect(parRes.re).toBeCloseTo(4, 6);

    const trigDeg = evaluateEngineeringExpr('cos(60) + M', baseOpts);
    expect(trigDeg.ok).toBe(true);
    expect(trigDeg.re).toBeCloseTo(5.5, 6);

    const polarRes = evaluateEngineeringExpr('4 + 3j', baseOpts);
    expect(polarRes.ok).toBe(true);
    expect(polarRes.isComplex).toBe(true);
    expect(polarRes.magnitude).toBeCloseTo(5, 6);
    expect(polarRes.angleDeg).toBeCloseTo(36.869897, 4);

    const phasorDiv = evaluateEngineeringExpr('(10∠60) / (2∠15)', baseOpts);
    expect(phasorDiv.ok).toBe(true);
    expect(phasorDiv.magnitude).toBeCloseTo(5, 5);
    expect(phasorDiv.angleDeg).toBeCloseTo(45, 5);

    const siRes = evaluateEngineeringExpr('10k || 10k', baseOpts);
    expect(siRes.ok).toBe(true);
    expect(siRes.re).toBeCloseTo(5000, 4);
  });

  it('solves multi-variable linear systems from free-form equations and complex matrices', () => {
    const eqSol = solveLinearEquationsText([
      'v1/6 + (v1 - v2)/4 = 3',
      'v2/8 + (v2 - v1)/4 = 0',
    ]);
    expect(eqSol.ok).toBe(true);
    expect(eqSol.solutions?.[0].varName).toBe('v1');
    expect(eqSol.solutions?.[0].re).toBeCloseTo(12, 4);
    expect(eqSol.solutions?.[1].varName).toBe('v2');
    expect(eqSol.solutions?.[1].re).toBeCloseTo(8, 4);

    const matSol = solveLinearMatrixSystem(
      [
        ['4+2j', '-2j'],
        ['-2j', '4+2j'],
      ],
      ['10', '0'],
      ['v1', 'v2'],
      { angleMode: 'deg', complexMode: 'polar', ans: 0, memory: DEFAULT_CALC_MEMORY },
    );
    expect(matSol.ok).toBe(true);
    expect(matSol.solutions?.length).toBe(2);
    expect(Number.isFinite(matSol.solutions![0].magnitude)).toBe(true);
  });
});

describe('ADHD-Friendly Rounding & Per-Subject Progression', () => {
  it('accepts rounded and truncated student inputs (e.g. 8.3 for 8.307, 0.45 for 0.449)', () => {
    expect(isNumericClose(8.3, 8.307)).toBe(true);
    expect(isNumericClose(0.45, 0.449)).toBe(true);
    expect(isNumericClose(12.6, 12.68)).toBe(true);
    expect(isNumericClose(12.7, 12.68)).toBe(true);
    expect(isNumericClose(0.014, 0.0135)).toBe(true);
    expect(isNumericClose(5.0, 8.307)).toBe(false);
  });

  it('requires streak >= 5 on EVERY subject before marking a multi-subject module completed', () => {
    const mod1 = CURRICULUM_MODULES.find((m) => m.id === 'mod1')!;
    const partial = {
      solvedCount: 6,
      attemptsCount: 6,
      streak: 6,
      bestStreak: 6,
      subStreaks: { psc: 6, tellegen: 5, rates: 2 },
    };
    const statusPartial = getModuleSubjectCompletion(mod1, partial);
    expect(statusPartial.completedSubjects).toBe(2);
    expect(statusPartial.allCompleted).toBe(false);

    const complete = {
      ...partial,
      subStreaks: { psc: 5, tellegen: 5, rates: 5 },
    };
    const statusDone = getModuleSubjectCompletion(mod1, complete);
    expect(statusDone.completedSubjects).toBe(3);
    expect(statusDone.allCompleted).toBe(true);
  });
});

describe('Schematic Layout & Geometry Integrity + Progressive Structural Evolution', () => {
  it('ensures all generated circuit schematics across Modules 1–8 and Tiers 1–6 have clean geometry', () => {
    const tiers: DifficultyTier[] = [1, 2, 3, 4, 5, 6];
    for (const tier of tiers) {
      assertCleanSchematicGeometry(generateMod1PSCProblem(tier).netlist, `mod1-psc-t${tier}`);
      assertCleanSchematicGeometry(generateMod1TellegenProblem(false, tier).netlist, `mod1-tel-t${tier}`);
      assertCleanSchematicGeometry(
        buildMod2MeteringNetlist({ mode: 'voltmeter', Vs: 12, R1: 10000, R2: 10000, R3: 5000, R4: 15000, meterR: 50000, tier }).netlist,
        `mod2-vm-t${tier}`,
      );
      assertCleanSchematicGeometry(
        buildMod2MeteringNetlist({ mode: 'ammeter', Vs: 12, R1: 10, R2: 10, R3: 5, R4: 15, meterR: 1, tier }).netlist,
        `mod2-am-t${tier}`,
      );
      assertCleanSchematicGeometry(generateMod4Problem('superposition', false, tier).netlist, `mod4-sp-t${tier}`);
      assertCleanSchematicGeometry(generateMod7RLCSinusoidProblem(false, tier).netlist, `mod7-phasor-t${tier}`);
      assertCleanSchematicGeometry(generateMod7DampingProblem(tier).netlist, `mod7-damp-t${tier}`);
      assertCleanSchematicGeometry(generateMod8ACPowerProblem(false, tier, false).netlist, `mod8-t${tier}`);
      assertCleanSchematicGeometry(generateMod8ACPowerProblem(false, tier, true).netlist, `mod8-lag-t${tier}`);

      for (const k5 of ['lc-basic', 'assign7-multi-storage'] as const) {
        const m5 = generateMod5InitCondProblem(false, tier, k5);
        (['t0-minus', 't0-plus', 't-inf'] as const).forEach((st) => {
          assertCleanSchematicGeometry(m5.buildNetlistForStage(st), `mod5-${k5}-t${tier}-${st}`);
        });
      }

      (['RC', 'RL'] as const).forEach((k) => {
        const m6 = generateMod6TransientProblem(k, false, tier);
        (['t0-minus', 't0-plus', 't-inf'] as const).forEach((st) => {
          assertCleanSchematicGeometry(m6.buildNetlistForStage(st), `mod6-${k}-t${tier}-${st}`);
        });
      });
    }

    (
      [
        'vdr-basic',
        'cdr-basic',
        'vdr-ladder',
        'midterm16-vccs',
        'midterm24-hbridge',
        'vccs-node',
        'cccs-bridge',
        'vcvs-loop',
        'assign1-dual-source',
        'beyond-coupled',
      ] as const
    ).forEach((top) => {
      assertCleanSchematicGeometry(generateMod2ResistiveProblem(false, top, 6).netlist, `mod2-${top}`);
    });

    (
      [
        'nodal-1node',
        'nodal-standard',
        'nodal-grounded-v',
        'nodal-3node-dep',
        'nodal-midterm24-q2',
        'nodal-honours-dual-dep',
        'nodal-supernode-2node',
        'nodal-supernode',
        'nodal-supernode-right',
        'nodal-supernode-bridge',
        'nodal-dep-supernode',
        'assign2-coupled-supernode',
        'beyond-extended-supernode',
        'mesh-2mesh-basic',
        'mesh-2mesh-supermesh',
        'mesh-supermesh',
        'mesh-2d-stacked',
        'mesh-dep-supermesh',
        'mesh-final24-q1',
        'mesh-honours-2x2',
      ] as const
    ).forEach((scen) => {
      assertCleanSchematicGeometry(generateMod3Problem(scen, false, 6).netlist, `mod3-${scen}`);
    });

    (
      [
        'superposition',
        'thevenin-indep',
        'thevenin-dep',
        'midterm24-bridge',
        'midterm16-q2',
        'midterm16-q3',
        'assign4-bridge',
        'assign5-neg-rth',
      ] as const
    ).forEach((mode) => {
      assertCleanSchematicGeometry(generateMod4Problem(mode, false, 6).netlist, `mod4-${mode}`);
    });
  });

  it('verifies structural & topological progression from Tier 1 to Tier 6 across every circuit subject', () => {
    const tiers: DifficultyTier[] = [1, 2, 3, 4, 5, 6];

    const pscSigs = new Set(tiers.map((t) => topologySignature(generateMod1PSCProblem(t).netlist)));
    expect(pscSigs.size).toBeGreaterThanOrEqual(4);

    const telSigs = new Set(tiers.map((t) => topologySignature(generateMod1TellegenProblem(false, t).netlist)));
    expect(telSigs.size).toBeGreaterThanOrEqual(5);

    const m2VmSigs = new Set(
      tiers.map((t) =>
        topologySignature(buildMod2MeteringNetlist({ mode: 'voltmeter', Vs: 12, R1: 10000, R2: 10000, meterR: 50000, tier: t }).netlist),
      ),
    );
    expect(m2VmSigs.size).toBeGreaterThanOrEqual(4);

    const m3NodalSigs = new Set(
      (['nodal-1node', 'nodal-standard', 'nodal-grounded-v', 'nodal-3node-dep', 'nodal-midterm24-q2', 'nodal-honours-dual-dep'] as const).map(
        (s) => topologySignature(generateMod3Problem(s, false, 3).netlist),
      ),
    );
    expect(m3NodalSigs.size).toBe(6);

    const m3MeshSigs = new Set(
      (['mesh-2mesh-basic', 'mesh-2mesh-supermesh', 'mesh-2d-stacked', 'mesh-dep-supermesh', 'mesh-final24-q1', 'mesh-honours-2x2'] as const).map(
        (s) => topologySignature(generateMod3Problem(s, false, 3).netlist),
      ),
    );
    expect(m3MeshSigs.size).toBe(6);

    const m4SpSigs = new Set(tiers.map((t) => topologySignature(generateMod4Problem('superposition', false, t).netlist)));
    expect(m4SpSigs.size).toBeGreaterThanOrEqual(5);

    const m5LcSigs = new Set(
      tiers.map((t) => topologySignature(generateMod5InitCondProblem(false, t, 'lc-basic').buildNetlistForStage('t0-minus'))),
    );
    expect(m5LcSigs.size).toBeGreaterThanOrEqual(4);

    const m6RcSigs = new Set(
      tiers.map((t) => topologySignature(generateMod6TransientProblem('RC', false, t).buildNetlistForStage('t0-minus'))),
    );
    expect(m6RcSigs.size).toBeGreaterThanOrEqual(4);

    const m6RlSigs = new Set(
      tiers.map((t) => topologySignature(generateMod6TransientProblem('RL', false, t).buildNetlistForStage('t0-minus'))),
    );
    expect(m6RlSigs.size).toBeGreaterThanOrEqual(5);

    const m7PhSigs = new Set(tiers.map((t) => topologySignature(generateMod7RLCSinusoidProblem(false, t).netlist)));
    expect(m7PhSigs.size).toBeGreaterThanOrEqual(4);

    const m7DampSigs = new Set(tiers.map((t) => topologySignature(generateMod7DampingProblem(t).netlist)));
    expect(m7DampSigs.size).toBe(6);

    const m8Sigs = new Set(tiers.map((t) => topologySignature(generateMod8ACPowerProblem(false, t, false).netlist)));
    expect(m8Sigs.size).toBeGreaterThanOrEqual(5);

    const m8PfSigs = new Set(tiers.map((t) => topologySignature(generateMod8ACPowerProblem(false, t, true).netlist)));
    expect(m8PfSigs.size).toBeGreaterThanOrEqual(5);
  });
});

describe('Lives, Section Sequencing, Lessons/Examples (Tier<=3), and Scratchpad Store', () => {
  it('tracks section lives safely and orders all 19 sections sequentially', () => {
    expect(getSubjectLives(undefined, 'psc')).toBe(MAX_SECTION_LIVES);
    expect(getSubjectLives({ solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, subLives: { psc: -2 } }, 'psc')).toBe(0);
    expect(getSubjectLives({ solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, subLives: { psc: 9 } }, 'psc')).toBe(MAX_SECTION_LIVES);
    expect(pickNaturalVariety(1)).toBe(false);

    const all = getAllSectionsOrdered();
    expect(all.length).toBe(19);
    for (let i = 0; i < all.length - 1; i++) {
      const next = getNextSection(all[i].moduleId, all[i].subject.id);
      expect(next?.moduleId).toBe(all[i + 1].moduleId);
      expect(next?.subject.id).toBe(all[i + 1].subject.id);
    }
    expect(getNextSection('mod8', 'pf-correction')).toBeNull();
  });

  it('provides lessons and worked examples capped strictly at Tier <= 3 for all 19 sections', () => {
    const all = getAllSectionsOrdered();
    for (const sec of all) {
      const lesson = getSectionLesson(sec.moduleId, sec.subject.id);
      expect(lesson.title.length).toBeGreaterThan(3);
      expect(lesson.keyFormulas.length).toBeGreaterThanOrEqual(1);
      expect(lesson.methodSteps.length).toBeGreaterThanOrEqual(2);

      for (const reqTier of [1, 2, 3, 5]) {
        const ex = generateSectionExample(sec.moduleId, sec.subject.id, reqTier);
        expect(ex.tier).toBeLessThanOrEqual(3);
        expect(ex.tier).toBeGreaterThanOrEqual(1);
        expect(ex.solutionSteps.length).toBeGreaterThan(0);
        expect(ex.finalAnswers.length).toBeGreaterThan(0);
        if (ex.solved) {
          expect(ex.solved.valid).toBe(true);
        }
        if (ex.stages) {
          for (const st of ex.stages) {
            expect(st.solved.valid).toBe(true);
          }
        }
      }
    }
  });

  it('snaps coordinates to 24px grid and round-trips scratchpad JSON cleanly', () => {
    expect(GRID_SIZE).toBe(24);
    expect(snapToGrid(23)).toBe(24);
    expect(snapToGrid(35)).toBe(24);
    expect(snapToGrid(37)).toBe(48);

    const pad: SavedScratchpad = {
      id: 'pad-test',
      title: 'KVL Notes',
      updatedAt: 1700000000000,
      pattern: 'lined',
      tone: 'dark',
      pages: [
        {
          strokes: [{ tool: 'pen', inkId: 'ink', color: '#F4EFE2', width: 3.5, points: [{ x: 10, y: 20, p: 0.5 }] }],
          components: [{ id: 'c1', kind: 'resistor', x: 48, y: 72, rotation: 90, label: '10 Ω' }],
          wires: [{ id: 'w1', points: [{ x: 48, y: 96 }, { x: 120, y: 96 }], inkId: 'ink' }],
        },
      ],
    };
    const json = exportScratchpadToJson(pad);
    const parsed = parseImportedScratchpadJson(json);
    expect(parsed).not.toBeNull();
    expect(parsed?.title).toBe('KVL Notes');
    expect(parsed?.pattern).toBe('lined');
    expect(parsed?.tone).toBe('dark');
    expect(parsed?.pages[0].components[0].x).toBe(48);
    expect(parsed?.pages[0].wires?.[0].points).toEqual([
      { x: 48, y: 96 },
      { x: 120, y: 96 },
    ]);
    expect(parseImportedScratchpadJson('{invalid')).toBeNull();
  });

  it('aligns component terminals and smart label placements across rotations 0/90/180/270', () => {
    const rotations = [0, 90, 180, 270] as const;
    for (const rot of rotations) {
      const res: PlacedComponent = { id: 'r', kind: 'resistor', x: 96, y: 96, rotation: rot, label: 'R1' };
      const rTerms = getComponentTerminals(res);
      expect(rTerms).toHaveLength(2);
      for (const t of rTerms) {
        expect(t.x % GRID_SIZE).toBe(0);
        expect(t.y % GRID_SIZE).toBe(0);
      }

      const gnd: PlacedComponent = { id: 'g', kind: 'ground', x: 96, y: 144, rotation: rot, label: '' };
      expect(getComponentTerminals(gnd)).toEqual([{ x: 96, y: 144 }]);

      const node: PlacedComponent = { id: 'n', kind: 'node', x: 48, y: 48, rotation: rot, label: 'v1' };
      expect(getComponentTerminals(node)).toEqual([{ x: 48, y: 48 }]);
    }

    expect(getComponentLabelPlacement('resistor', 0)).toEqual({ dx: 0, dy: -16, textAnchor: 'middle' });
    expect(getComponentLabelPlacement('resistor', 90)).toEqual({ dx: 16, dy: 4, textAnchor: 'start' });
    expect(getComponentLabelPlacement('resistor', 180)).toEqual({ dx: 0, dy: 24, textAnchor: 'middle' });
    expect(getComponentLabelPlacement('resistor', 270)).toEqual({ dx: -16, dy: 4, textAnchor: 'end' });
  });

  it('routes orthogonal wires, snaps components to wires and pen endpoints, and converts schematics cleanly', () => {
    const straight = routeOrthogonalWire(
      [
        { x: 48, y: 48 },
        { x: 120, y: 51 },
      ],
      { x: 48, y: 48 },
      { x: 120, y: 48 },
    );
    expect(straight).toEqual([
      { x: 48, y: 48 },
      { x: 120, y: 48 },
    ]);

    const lBend = routeOrthogonalWire(
      [
        { x: 48, y: 48 },
        { x: 48, y: 118 },
        { x: 142, y: 120 },
      ],
      { x: 48, y: 48 },
      { x: 144, y: 120 },
    );
    expect(lBend).toEqual([
      { x: 48, y: 48 },
      { x: 48, y: 120 },
      { x: 144, y: 120 },
    ]);

    const uBend = routeOrthogonalWire(
      [
        { x: 48, y: 96 },
        { x: 48, y: 46 },
        { x: 144, y: 46 },
        { x: 144, y: 96 },
      ],
      { x: 48, y: 96 },
      { x: 144, y: 96 },
    );
    expect(uBend.length).toBeGreaterThanOrEqual(2);
    for (const pt of uBend) {
      expect(pt.x % GRID_SIZE).toBe(0);
      expect(pt.y % GRID_SIZE).toBe(0);
    }

    const pageWithPenAndWire: ScratchPageData = {
      strokes: [
        {
          tool: 'pen',
          color: '#1E1915',
          width: 3,
          points: [
            { x: 168, y: 72, p: 0.5 },
            { x: 240, y: 72, p: 0.5 },
          ],
        },
      ],
      components: [],
      wires: [{ id: 'w1', points: [{ x: 48, y: 120 }, { x: 96, y: 120 }] }],
    };

    const targets = collectSnapTargets(pageWithPenAndWire, undefined, true);
    // Horizontal resistor has left terminal at x - 24, right terminal at x + 24
    const snappedToWire = snapComponentPosition('resistor', 0, 117, 122, targets, true, 18);
    expect(snappedToWire.x).toBe(120); // left terminal at 120 - 24 = 96
    expect(snappedToWire.y).toBe(120);
    expect(snappedToWire.snappedPoint).toEqual({ x: 96, y: 120 });

    const snappedToPen = snapComponentPosition('resistor', 0, 261, 74, targets, true, 18);
    expect(snappedToPen.x).toBe(264); // left terminal at 264 - 24 = 240
    expect(snappedToPen.y).toBe(72);
    expect(snappedToPen.snappedPoint).toEqual({ x: 240, y: 72 });

    // Import generated netlists from Modules 1..8
    const netlists = [
      generateMod1PSCProblem(3).netlist,
      generateMod2ResistiveProblem(false, 'vdr-basic', 1).netlist,
      generateMod3Problem('nodal-standard', false, 2).netlist,
      generateMod4Problem('thevenin-indep', false, 2).netlist,
      generateMod5InitCondProblem(false, 2, 'lc-basic').buildNetlistForStage('t0-minus'),
      generateMod6TransientProblem('RC', false, 2).buildNetlistForStage('t0-plus'),
      generateMod7RLCSinusoidProblem(false, 2).netlist,
      generateMod8ACPowerProblem(false, 2, false).netlist,
    ];
    for (const net of netlists) {
      const converted = convertNetlistToScratchPage(net, 640, 460);
      expect(converted.components.length).toBeGreaterThan(0);
      expect((converted.wires ?? []).length).toBeGreaterThan(0);
      for (const comp of converted.components) {
        expect(comp.x % GRID_SIZE).toBe(0);
        expect(comp.y % GRID_SIZE).toBe(0);
      }
      for (const w of converted.wires ?? []) {
        for (const pt of w.points) {
          expect(pt.x % GRID_SIZE).toBe(0);
          expect(pt.y % GRID_SIZE).toBe(0);
        }
      }
    }
  });

  it('moves deleted scratchpads into 30-day recoverable trash and restores or prunes them cleanly', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;

    (globalThis as { localStorage?: Storage }).localStorage = mockStorage;
    try {
      const now = 1_700_000_000_000;
      const padA: SavedScratchpad = {
        id: 'pad-a',
        title: 'Mesh Analysis',
        updatedAt: now,
        pattern: 'grid',
        tone: 'light',
        pages: [{ strokes: [], components: [], wires: [] }],
      };
      saveScratchpadToLibrary(padA);
      expect(loadScratchpadLibrary()).toHaveLength(1);

      const afterDelete = deleteScratchpadFromLibrary('pad-a', now);
      expect(afterDelete).toHaveLength(0);
      expect(loadScratchpadLibrary()).toHaveLength(0);

      const trash = loadTrashedScratchpads(now + 1000);
      expect(trash).toHaveLength(1);
      expect(trash[0].pad.id).toBe('pad-a');
      expect(trash[0].expiresAt).toBe(now + SCRATCHPAD_TRASH_RETENTION_MS);

      const restored = restoreScratchpadFromTrash('pad-a', now + 2000);
      expect(restored.library).toHaveLength(1);
      expect(restored.library[0].title).toBe('Mesh Analysis');
      expect(restored.trash).toHaveLength(0);

      // Verify expired trash pruning
      const expired = { pad: padA, deletedAt: now - SCRATCHPAD_TRASH_RETENTION_MS - 100, expiresAt: now - 1 };
      const active = { pad: { ...padA, id: 'pad-b' }, deletedAt: now, expiresAt: now + 5000 };
      const pruned = pruneExpiredTrashedScratchpads([expired, active], now);
      expect(pruned).toHaveLength(1);
      expect(pruned[0].pad.id).toBe('pad-b');

      mockStorage.setItem(SCRATCHPAD_TRASH_KEY, JSON.stringify([expired, active]));
      expect(loadTrashedScratchpads(now)).toHaveLength(1);
    } finally {
      if (prevStorage === undefined) {
        delete (globalThis as { localStorage?: Storage }).localStorage;
      } else {
        (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
      }
    }
  });

  it('delivers deepened textbook readings, animated frames, and guided zero-penalty exercises across all 19 sections', () => {
    const sections = getAllSectionsOrdered();
    expect(sections).toHaveLength(19);

    for (const sec of sections) {
      const lesson = getSectionLesson(sec.moduleId, sec.subject.id);
      expect(lesson.textbookRef).toBeTruthy();
      expect((lesson.readingSections ?? []).length).toBeGreaterThanOrEqual(2);

      const anim = buildAnimatedSimplification(sec.moduleId, sec.subject.id);
      expect(anim.frames.length).toBeGreaterThanOrEqual(3);
      for (const frame of anim.frames) {
        if (frame.netlist) {
          const solved = solveCircuit(frame.netlist);
          expect(solved.valid).toBe(true);
        } else {
          expect(frame.visualKind).toBeTruthy();
        }
      }

      const guided = generateGuidedLessonExercise(sec.moduleId, sec.subject.id, 1);
      expect(guided.steps.length).toBeGreaterThanOrEqual(2);
      for (const st of guided.steps) {
        expect(st.hint.length).toBeGreaterThan(5);
        expect(st.explanation.length).toBeGreaterThan(5);
      }

      const ex = generateSectionExample(sec.moduleId, sec.subject.id, 2);
      expect(ex.solutionSteps.length).toBeGreaterThanOrEqual(2);
      expect(ex.finalAnswers.length).toBeGreaterThan(0);
    }
  });

  it('imports circuits at compact textbook scale anchored near top-left and supports connected group manipulation and component erasing', () => {
    const mod2Prob = generateMod2ResistiveProblem(false, 'vdr-basic', 1);
    const compactPage = convertNetlistToScratchPage(mod2Prob.netlist, 960, 720);
    const allX = [
      ...compactPage.components.map((c) => c.x),
      ...(compactPage.wires ?? []).flatMap((w) => w.points.map((p) => p.x)),
    ];
    const allY = [
      ...compactPage.components.map((c) => c.y),
      ...(compactPage.wires ?? []).flatMap((w) => w.points.map((p) => p.y)),
    ];
    const spanX = Math.max(...allX) - Math.min(...allX);
    const spanY = Math.max(...allY) - Math.min(...allY);
    expect(Math.min(...allX)).toBe(48);
    expect(Math.min(...allY)).toBe(48);
    // Compact import must not stretch across the full 960x720 page
    expect(spanX).toBeLessThan(600);
    expect(spanY).toBeLessThan(500);

    // Connected circuit group detection, translation, grid-snapped resize, copy, and delete
    const firstComp = compactPage.components[0];
    const grp = findConnectedCircuitGroup(firstComp.id, compactPage);
    expect(grp).not.toBeNull();
    expect(grp!.compIds.length).toBeGreaterThanOrEqual(2);

    const moved = translateCircuitGroup(compactPage, grp!.compIds, grp!.wireIds, GRID_SIZE * 2, GRID_SIZE);
    const movedFirst = moved.components.find((c) => c.id === firstComp.id)!;
    expect(movedFirst.x).toBe(firstComp.x + GRID_SIZE * 2);
    expect(movedFirst.y).toBe(firstComp.y + GRID_SIZE);

    const movedBounds = getCircuitGroupBounds(grp!.compIds, grp!.wireIds, moved);
    const resized = resizeCircuitGroup(
      moved,
      grp!.compIds,
      grp!.wireIds,
      movedBounds,
      {
        ...movedBounds,
        maxX: movedBounds.maxX + GRID_SIZE * 4,
        maxY: movedBounds.maxY + GRID_SIZE * 2,
        width: movedBounds.width + GRID_SIZE * 4,
        height: movedBounds.height + GRID_SIZE * 2,
      },
      true,
    );
    for (const c of resized.components) {
      expect(c.x % GRID_SIZE).toBe(0);
      expect(c.y % GRID_SIZE).toBe(0);
    }

    const dup = duplicateCircuitGroup(moved, grp!.compIds, grp!.wireIds, GRID_SIZE * 3, 0);
    expect(dup.newCompIds).toHaveLength(grp!.compIds.length);
    expect(dup.nextPage.components).toHaveLength(moved.components.length + grp!.compIds.length);

    const deleted = deleteCircuitGroup(moved, grp!.compIds, grp!.wireIds);
    expect(deleted.components.length).toBeLessThan(moved.components.length);

    // Eraser intersection hit test on component
    expect(
      doesStrokeIntersectComponent(
        [{ x: firstComp.x, y: firstComp.y, p: 0.5 }],
        firstComp,
        14,
      ),
    ).toBe(true);
    expect(
      doesStrokeIntersectComponent(
        [{ x: firstComp.x + 250, y: firstComp.y + 250, p: 0.5 }],
        firstComp,
        12,
      ),
    ).toBe(false);
  });

  it('generates and grades complete exams cleanly across all four Exam Zone presets', () => {
    expect(EXAM_PRESETS).toHaveLength(4);
    for (const preset of EXAM_PRESETS) {
      const exam = generateExam(preset.id);
      expect(exam.questions).toHaveLength(preset.questionCount);
      expect(exam.totalPoints).toBe(preset.totalPoints);

      const perfectAnswers: Record<string, Record<string, string>> = {};
      for (const q of exam.questions) {
        expect(q.fields.length).toBeGreaterThanOrEqual(2);
        expect(q.solutionSteps.length).toBeGreaterThanOrEqual(1);
        perfectAnswers[q.id] = {};
        for (const f of q.fields) {
          perfectAnswers[q.id][f.id] = String(f.expected);
        }
      }

      const fullReport = gradeExam(exam, perfectAnswers, 420);
      expect(fullReport.earnedPoints).toBe(exam.totalPoints);
      expect(fullReport.percent).toBe(100);
      expect(fullReport.letterGrade).toBe('A+');

      const emptyReport = gradeExam(exam, {}, 30);
      expect(emptyReport.earnedPoints).toBe(0);
      expect(emptyReport.letterGrade).toBe('F');
    }
  });

  it('parses engineering subscripts and superscripts cleanly without altering ordinary text', () => {
    expect(parseEngineeringTokens('v1/2')).toEqual([
      { type: 'text', value: 'v' },
      { type: 'sub', value: '1' },
      { type: 'text', value: '/2' },
    ]);

    expect(parseEngineeringTokens('Z_Th*')).toEqual([
      { type: 'text', value: 'Z' },
      { type: 'sub', value: 'Th' },
      { type: 'sup', value: '*' },
    ]);

    const exprTokens = parseEngineeringTokens('(v1-v2)/R3 + R_Th + V_oc + v_C1');
    const subs = exprTokens.filter((t) => t.type === 'sub').map((t) => t.value);
    expect(subs).toEqual(['1', '2', '3', 'Th', 'oc', 'C1']);

    const expTokens = parseEngineeringTokens('e^(-t/τ) + v(0+) + i(0-)');
    const sups = expTokens.filter((t) => t.type === 'sup').map((t) => t.value);
    expect(sups).toEqual(['-t/τ', '+', '−']);

    for (const unchanged of ['Q1', 'ELG 2138', 'Ch. 2', '10V']) {
      expect(parseEngineeringTokens(unchanged)).toEqual([{ type: 'text', value: unchanged }]);
    }
  });

  it('persists goals/exams and builds a balanced multi-course study plan accounting for exam dates', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;

    try {
      const today = getLocalDateIso(new Date(2026, 10, 1));
      const examDateA = addDaysIso(today, 4);
      const examDateB = addDaysIso(today, 6);

      const customCourse: CourseDefinition = {
        id: 'mat-2384',
        code: 'MAT 2384',
        title: 'Ordinary Differential Equations',
        subtitle: 'Laplace & Systems',
        description: 'ODEs',
        accentHex: '#0ea5e9',
        engine: 'custom-syllabus',
        topics: [
          { id: 't1', title: 'First-Order Equations', completed: false },
          { id: 't2', title: 'Laplace Transforms', completed: true },
        ],
      };

      const progress = {
        ...INITIAL_PROGRESS,
        mod1: {
          ...INITIAL_PROGRESS.mod1,
          badgeEarned: true,
          subCompleted: { psc: true, rates: true, tellegen: true },
        },
      };

      const elgCourse: CourseDefinition = {
        ...BUILTIN_COURSES[0],
        modules: CURRICULUM_MODULES.map((m) => ({ ...m, subtitleRef: m.weekRef })),
      };

      const elgTopics = getCourseTopicOptions(elgCourse, progress);
      expect(elgTopics.some((t) => t.key === 'elg-2138:mod1' && t.completed)).toBe(true);
      expect(elgTopics.some((t) => t.key === 'elg-2138:mod3:nodal-supernode')).toBe(true);

      const result = generateBalancedStudyPlan({
        todayIso: today,
        dailyStudyMinutes: 120,
        courses: [elgCourse, customCourse],
        circuitProgress: progress,
        exams: [
          {
            id: 'ex-1',
            courseId: 'elg-2138',
            courseCode: 'ELG 2138',
            courseTitle: 'Circuit Theory I',
            accentHex: '#e05a47',
            title: 'Midterm 1',
            examDate: examDateA,
            checkedTopicKeys: ['elg-2138:mod1', 'elg-2138:mod3:nodal-supernode'],
            customTopics: ['Op-Amp Summer Practice'],
            reminderEnabled: true,
            createdAt: 1,
          },
          {
            id: 'ex-2',
            courseId: 'mat-2384',
            courseCode: 'MAT 2384',
            courseTitle: 'Ordinary Differential Equations',
            accentHex: '#0ea5e9',
            title: 'Quiz 2',
            examDate: examDateB,
            checkedTopicKeys: ['mat-2384:topic:t1', 'mat-2384:topic:t2'],
            customTopics: [],
            reminderEnabled: true,
            createdAt: 2,
          },
        ],
      });

      expect(result.coveredExamCount).toBe(2);
      expect(result.sessions.some((s) => s.courseId === 'elg-2138')).toBe(true);
      expect(result.sessions.some((s) => s.courseId === 'mat-2384')).toBe(true);

      // Spread across multiple distinct days
      const distinctDays = new Set(result.sessions.map((s) => s.date));
      expect(distinctDays.size).toBeGreaterThanOrEqual(3);

      // Mastered topics get shorter review duration (20m) vs incomplete topics (45m)
      const mod1Review = result.sessions.find((s) => s.topicKey === 'elg-2138:mod1');
      const nodeLearn = result.sessions.find((s) => s.topicKey === 'elg-2138:mod3:nodal-supernode');
      expect(mod1Review?.minutes).toBe(20);
      expect(nodeLearn?.minutes).toBe(45);

      // Exam days throttle study load relative to normal 120-min budget
      const examDayAMinutes = result.sessions
        .filter((s) => s.date === examDateA)
        .reduce((sum, s) => sum + s.minutes, 0);
      expect(examDayAMinutes).toBeLessThan(120);

      // LocalStorage persistence round-trip
      const stateToSave: StudyPlannerState = {
        goals: [
          {
            id: 'g-1',
            courseId: 'elg-2138',
            courseCode: 'ELG 2138',
            moduleId: 'mod3',
            title: 'Complete Module 3',
            dueDate: addDaysIso(today, 3),
            completed: false,
            reminderEnabled: true,
            reminderTime: '09:00',
            createdAt: 1,
          },
        ],
        exams: [],
        planSessions: result.sessions,
        planGeneratedAt: 12345,
        dailyStudyMinutes: 120,
        preferredReminderTime: '09:00',
      };
      saveStudyPlannerState(stateToSave);
      const loaded = loadStudyPlannerState();
      expect(loaded.goals).toHaveLength(1);
      expect(loaded.planSessions).toHaveLength(result.sessions.length);
      expect(loaded.dailyStudyMinutes).toBe(120);
    } finally {
      (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
    }
  });

  it('auto-labels connected components within isolated circuits while preserving labels on copy', () => {
    const rA1: PlacedComponent = {
      id: 'r-a1',
      kind: 'resistor',
      x: 240,
      y: 120,
      rotation: 0,
      label: 'R',
    };
    const rA2: PlacedComponent = {
      id: 'r-a2',
      kind: 'resistor',
      x: 384,
      y: 120,
      rotation: 0,
      label: 'R',
    };
    const rIso: PlacedComponent = {
      id: 'r-iso1',
      kind: 'resistor',
      x: 240,
      y: 360,
      rotation: 0,
      label: 'R',
    };

    expect(getAutoLabelPrefix('resistor')).toBe('R');
    expect(extractAutoLabelIndex('R12', 'R')).toBe(12);

    // Step 1: Single resistor in Circuit A -> R1
    const page1 = resolveConnectedCircuitLabels(
      { strokes: [], components: [rA1], wires: [] },
      ['r-a1'],
    );
    expect(page1.components[0].label).toBe('R1');

    // Step 2: Second connected resistor in Circuit A -> R2
    const tA1 = getComponentTerminals(page1.components[0]);
    const tA2 = getComponentTerminals(rA2);
    const wireA = { id: 'w-a', points: [tA1[1], tA2[0]] };
    const page2 = resolveConnectedCircuitLabels(
      { strokes: [], components: [...page1.components, rA2], wires: [wireA] },
      ['r-a2'],
    );
    expect(page2.components.find((c) => c.id === 'r-a1')?.label).toBe('R1');
    expect(page2.components.find((c) => c.id === 'r-a2')?.label).toBe('R2');

    // Step 3: Unconnected resistor elsewhere on page -> isolated at R1
    const page3 = resolveConnectedCircuitLabels(
      { ...page2, components: [...page2.components, rIso] },
      ['r-iso1'],
    );
    expect(page3.components.find((c) => c.id === 'r-iso1')?.label).toBe('R1');

    // Step 4: Duplicating Circuit A preserves R1/R2 labels rather than bumping to R3/R4
    const dup = duplicateCircuitGroup(
      { strokes: [], components: [page1.components[0]], wires: [] },
      ['r-a1'],
      [],
      0,
      240,
    );
    expect(dup.nextPage.components.every((c) => c.label === 'R1')).toBe(true);

    // Step 5: Merging two circuits via wire resolves unlocked R1 duplicate -> R3
    const tIso = getComponentTerminals(rIso);
    const mergeWire = { id: 'w-merge', points: [tA1[0], tIso[0]] };
    const mergedPage = resolveLabelsAfterWireAdded(
      { ...page3, wires: [...(page3.wires ?? []), mergeWire] },
      mergeWire,
    );
    const labelsAfterMerge = mergedPage.components.map((c) => c.label);
    expect(labelsAfterMerge).toContain('R1');
    expect(labelsAfterMerge).toContain('R2');
    expect(new Set(labelsAfterMerge).size).toBe(3);

    // Locked component label stays unchanged on merge
    const lockedPage = {
      ...page3,
      components: page3.components.map((c) =>
        c.id === 'r-iso1' ? { ...c, labelLocked: true } : c,
      ),
      wires: [...(page3.wires ?? []), mergeWire],
    };
    const mergedLocked = resolveLabelsAfterWireAdded(lockedPage, mergeWire);
    expect(mergedLocked.components.find((c) => c.id === 'r-iso1')?.label).toBe('R1');
  });

  it('recognizes and straightens held freehand strokes into clean geometric primitives', () => {
    const sampleSeg = (pts: Array<{ x: number; y: number }>, stepsPerEdge = 10) => {
      const out: Array<{ x: number; y: number; p: number }> = [];
      for (let i = 0; i < pts.length - 1; i++) {
        for (let k = 0; k < stepsPerEdge; k++) {
          const t = k / stepsPerEdge;
          out.push({
            x: pts[i].x + (pts[i + 1].x - pts[i].x) * t,
            y: pts[i].y + (pts[i + 1].y - pts[i].y) * t,
            p: 0.6,
          });
        }
      }
      const last = pts[pts.length - 1];
      out.push({ x: last.x, y: last.y, p: 0.6 });
      return out;
    };

    // 1. Line (slightly noisy)
    const linePts = Array.from({ length: 24 }, (_, i) => ({
      x: 40 + i * 8,
      y: 60 + Math.sin(i * 0.7) * 2.5,
      p: 0.5,
    }));
    expect(recognizeAndStraightenStroke(linePts)?.kind).toBe('line');

    // 2. Smooth open curve (parabolic arc)
    const curvePts = Array.from({ length: 30 }, (_, i) => {
      const t = i / 29;
      return {
        x: 40 + t * 180,
        y: 180 - 4 * 90 * t * (1 - t),
        p: 0.55,
      };
    });
    expect(recognizeAndStraightenStroke(curvePts)?.kind).toBe('curve');

    // 3. Circle
    const circlePts = Array.from({ length: 48 }, (_, i) => {
      const a = (i / 47) * Math.PI * 2;
      return { x: 200 + 70 * Math.cos(a), y: 200 + 70 * Math.sin(a), p: 0.6 };
    });
    expect(recognizeAndStraightenStroke(circlePts)?.kind).toBe('circle');

    // 4. Ellipse
    const ellipsePts = Array.from({ length: 48 }, (_, i) => {
      const a = (i / 47) * Math.PI * 2;
      return { x: 200 + 115 * Math.cos(a), y: 200 + 45 * Math.sin(a), p: 0.6 };
    });
    expect(recognizeAndStraightenStroke(ellipsePts)?.kind).toBe('ellipse');

    // 5. Triangle
    const triPts = sampleSeg([
      { x: 150, y: 50 },
      { x: 240, y: 200 },
      { x: 60, y: 200 },
      { x: 150, y: 50 },
    ]);
    expect(recognizeAndStraightenStroke(triPts)?.kind).toBe('triangle');

    // 6. Square
    const sqPts = sampleSeg([
      { x: 80, y: 80 },
      { x: 180, y: 80 },
      { x: 180, y: 180 },
      { x: 80, y: 180 },
      { x: 80, y: 80 },
    ]);
    expect(recognizeAndStraightenStroke(sqPts)?.kind).toBe('square');

    // 7. Rectangle
    const rectPts = sampleSeg([
      { x: 60, y: 90 },
      { x: 240, y: 90 },
      { x: 240, y: 170 },
      { x: 60, y: 170 },
      { x: 60, y: 90 },
    ]);
    expect(recognizeAndStraightenStroke(rectPts)?.kind).toBe('rectangle');

    // 8. Diamond
    const diaPts = sampleSeg([
      { x: 160, y: 60 },
      { x: 230, y: 150 },
      { x: 160, y: 240 },
      { x: 90, y: 150 },
      { x: 160, y: 60 },
    ]);
    expect(recognizeAndStraightenStroke(diaPts)?.kind).toBe('diamond');
  });

  it('grades embedded Thévenin, Norton, resistive, switching builds and exam circuits accurately', () => {
    expect(parseEngineeringNumericValue('12V')).toBe(12);
    expect(parseEngineeringNumericValue('1.5 kΩ')).toBe(1500);
    expect(parseEngineeringNumericValue('R_Th = 4 Ω')).toBe(4);
    expect(parseEngineeringNumericValue('-3.5 A')).toBe(-3.5);

    // 1. Thévenin equivalent: portA -> R_Th -> mid -> V_Th(+ on a-side) -> portB
    const thTask = buildTwoTerminalTask({
      kind: 'thevenin',
      expectedVoc: 12,
      expectedRth: 4,
    });
    const rThComp: PlacedComponent = {
      id: 'rth-1',
      kind: 'resistor',
      x: GRID_SIZE * 10,
      y: GRID_SIZE * 4,
      rotation: 0,
      label: '4Ω',
    };
    const vThComp: PlacedComponent = {
      id: 'vth-1',
      kind: 'vsource',
      x: GRID_SIZE * 8,
      y: GRID_SIZE * 7,
      rotation: 0, // term[0] (+ terminal) is top (y - 24), term[1] is bottom (y + 24)
      label: '12V',
    };
    const rTerms = getComponentTerminals(rThComp);
    const vTerms = getComponentTerminals(vThComp);
    const portAPos = { x: GRID_SIZE * 15, y: GRID_SIZE * 4 };
    const portBPos = { x: GRID_SIZE * 15, y: GRID_SIZE * 9 };

    const validThPage: ScratchPageData = {
      strokes: [],
      components: [...thTask.starterPage.components, rThComp, vThComp],
      wires: [
        ...(thTask.starterPage.wires ?? []),
        { id: 'w1', points: [rTerms[1], portAPos] },
        { id: 'w2', points: [rTerms[0], vTerms[0]] },
        { id: 'w3', points: [vTerms[1], portBPos] },
      ],
    };
    expect(gradeCircuitBuildTask(thTask, validThPage).correct).toBe(true);

    // Polarity reversal must fail with diagnostic hint
    const reversedThPage: ScratchPageData = {
      ...validThPage,
      components: validThPage.components.map((c) =>
        c.id === 'vth-1' ? { ...c, label: '-12V' } : c,
      ),
    };
    const revRes = gradeCircuitBuildTask(thTask, reversedThPage);
    expect(revRes.correct).toBe(false);
    expect(revRes.details.join(' ')).toMatch(/polarity/i);

    // 2. Norton equivalent: I_N and R_N in parallel between a and b
    const nortonTask = buildTwoTerminalTask({
      kind: 'norton',
      expectedIsc: 3,
      expectedRth: 4,
    });
    const iNComp: PlacedComponent = {
      id: 'in-1',
      kind: 'isource',
      x: GRID_SIZE * 8,
      y: GRID_SIZE * 6,
      rotation: 270, // terms[0]=(0,+24) tail bottom -> portB, terms[1]=(0,-24) arrow head top -> portA
      label: '3A',
    };
    const rNComp: PlacedComponent = {
      id: 'rn-1',
      kind: 'resistor',
      x: GRID_SIZE * 11,
      y: GRID_SIZE * 6,
      rotation: 90,
      label: '4Ω',
    };
    const iTerms = getComponentTerminals(iNComp);
    const rNTerms = getComponentTerminals(rNComp);
    const validNortonPage: ScratchPageData = {
      strokes: [],
      components: [...nortonTask.starterPage.components, iNComp, rNComp],
      wires: [
        ...(nortonTask.starterPage.wires ?? []),
        { id: 'nw1', points: [iTerms[1], portAPos] },
        { id: 'nw2', points: [rNTerms[0], portAPos] },
        { id: 'nw3', points: [iTerms[0], portBPos] },
        { id: 'nw4', points: [rNTerms[1], portBPos] },
      ],
    };
    expect(gradeCircuitBuildTask(nortonTask, validNortonPage).correct).toBe(true);
    const backwardsNortonPage: ScratchPageData = {
      ...validNortonPage,
      components: validNortonPage.components.map((c) =>
        c.id === 'in-1' ? { ...c, label: '-3A' } : c,
      ),
    };
    const bwNorton = gradeCircuitBuildTask(nortonTask, backwardsNortonPage);
    expect(bwNorton.correct).toBe(false);
    expect(bwNorton.details.join(' ')).toMatch(/backwards|arrow/i);

    // 3. Resistive equivalent R_eq
    const reqTask = buildTwoTerminalTask({
      kind: 'resistive-eq',
      expectedRth: 6,
    });
    const rEqComp: PlacedComponent = {
      id: 'req-1',
      kind: 'resistor',
      x: GRID_SIZE * 11,
      y: GRID_SIZE * 6,
      rotation: 90,
      label: '6Ω',
    };
    const rEqTerms = getComponentTerminals(rEqComp);
    const validReqPage: ScratchPageData = {
      strokes: [],
      components: [...reqTask.starterPage.components, rEqComp],
      wires: [
        ...(reqTask.starterPage.wires ?? []),
        { id: 'rq1', points: [rEqTerms[0], portAPos] },
        { id: 'rq2', points: [rEqTerms[1], portBPos] },
      ],
    };
    expect(gradeCircuitBuildTask(reqTask, validReqPage).correct).toBe(true);
    const wrongReqPage: ScratchPageData = {
      ...validReqPage,
      components: validReqPage.components.map((c) =>
        c.id === 'req-1' ? { ...c, label: '10Ω' } : c,
      ),
    };
    expect(gradeCircuitBuildTask(reqTask, wrongReqPage).correct).toBe(false);

    // 4. Switching tasks (t = 0- and t = 0+) on a simple Vs - R - C network
    const rcNetlist = {
      id: 'test-rc-sw',
      title: 'Test RC',
      mode: 'dc' as const,
      nodes: [
        { id: '1', label: 'v₁', x: 100, y: 80 },
        { id: '2', label: 'v₂', x: 300, y: 80 },
        { id: '0', label: 'GND', x: 300, y: 240, isGround: true },
      ],
      branches: [
        { id: 'vs', label: 'V_s', type: 'V' as const, fromNode: '1', toNode: '0', value: 12 },
        { id: 'r1', label: 'R₁', type: 'R' as const, fromNode: '1', toNode: '2', value: 4 },
        { id: 'c1', label: 'C₁', type: 'C' as const, fromNode: '2', toNode: '0', value: 0.05 },
      ],
    };

    const t0mTask = buildSwitchingTask({
      stage: 't0-minus',
      baseNetlist: rcNetlist,
      stageNetlist: rcNetlist,
    });
    expect(gradeCircuitBuildTask(t0mTask, t0mTask.starterPage).correct).toBe(false);
    const solvedT0mPage: ScratchPageData = {
      ...t0mTask.starterPage,
      components: t0mTask.starterPage.components.filter((c) => c.kind !== 'capacitor'),
    };
    expect(gradeCircuitBuildTask(t0mTask, solvedT0mPage).correct).toBe(true);

    const t0pTask = buildSwitchingTask({
      stage: 't0-plus',
      baseNetlist: rcNetlist,
      stageNetlist: rcNetlist,
      capacitorVoltages: { c1: 12 },
    });
    const expCap = t0pTask.switchingExpectations!.find((e) => e.originalKind === 'C')!;
    const vCapHeld: PlacedComponent = {
      id: 'v-held-c1',
      kind: 'vsource',
      x: Math.round((expCap.termA.x + expCap.termB.x) / 2),
      y: Math.round((expCap.termA.y + expCap.termB.y) / 2),
      rotation: 0,
      label: '12V',
    };
    const vHeldTerms = getComponentTerminals(vCapHeld);
    // Match + (vHeldTerms[0]) with expCap.termA
    const needFlip =
      Math.hypot(vHeldTerms[0].x - expCap.termB.x, vHeldTerms[0].y - expCap.termB.y) <
      Math.hypot(vHeldTerms[0].x - expCap.termA.x, vHeldTerms[0].y - expCap.termA.y);
    const finalVCap: PlacedComponent = needFlip ? { ...vCapHeld, rotation: 180 } : vCapHeld;
    const fTerms = getComponentTerminals(finalVCap);
    const solvedT0pPage: ScratchPageData = {
      strokes: [],
      components: [
        ...t0pTask.starterPage.components.filter((c) => c.kind !== 'capacitor'),
        finalVCap,
      ],
      wires: [
        ...(t0pTask.starterPage.wires ?? []),
        { id: 'wc1', points: [fTerms[0], expCap.termA] },
        { id: 'wc2', points: [fTerms[1], expCap.termB] },
      ],
    };
    expect(gradeCircuitBuildTask(t0pTask, solvedT0pPage).correct).toBe(true);

    // 5. Exam grading integration with vs without circuitAnswers
    const exam = generateExam('midterm');
    const perfectAnswers: Record<string, Record<string, string>> = {};
    for (const q of exam.questions) {
      perfectAnswers[q.id] = {};
      for (const f of q.fields) {
        perfectAnswers[q.id][f.id] = String(f.expected);
      }
    }
    const compatReport = gradeExam(exam, perfectAnswers, 300);
    expect(compatReport.percent).toBe(100);

    const hasCircuitTask = exam.questions.some((q) => Boolean(q.circuitBuildTask));
    expect(hasCircuitTask).toBe(true);
    const withEmptyCircuits = gradeExam(exam, perfectAnswers, 300, {});
    const gradedCircuitQ = withEmptyCircuits.questionGrades.find((g) => g.circuitGrade);
    expect(gradedCircuitQ?.circuitGrade?.correct).toBe(false);
    expect(withEmptyCircuits.earnedPoints).toBeLessThan(exam.totalPoints);
  });

  it('orders multi-step generator questions in logical dependency order', () => {
    const ladder = generateMod2ResistiveProblem(false, 'vdr-ladder', 2);
    expect(ladder.intermediateFields?.map((f) => f.id)).toEqual(['req']);
    expect(ladder.targetLabel).toBe('v_o');

    const mt16 = generateMod2ResistiveProblem(false, 'midterm16-vccs', 3);
    const mt16Solved = solveCircuit(mt16.netlist);
    expect(mt16.intermediateFields?.map((f) => f.id)).toEqual(['vo']);
    expect(mt16.targetLabel).toBe('v_x');
    expect(mt16.expectedAnswer).toBeCloseTo(mt16Solved.branches['r2'].voltage.re, 4);

    const vcvs = generateMod2ResistiveProblem(false, 'vcvs-loop', 3);
    const vcvsSolved = solveCircuit(vcvs.netlist);
    expect(vcvs.intermediateFields?.map((f) => f.id)).toEqual(['io']);
    expect(vcvs.targetLabel).toBe('v_x');
    expect(vcvs.expectedAnswer).toBeCloseTo(vcvsSolved.branches['r1'].voltage.re, 4);

    const mt24Nodal = generateMod3Problem('nodal-midterm24-q2', false, 5);
    expect(mt24Nodal.equationSteps.map((s) => s.id)).toEqual(['src4', 'kcl1', 'ccvs2', 'kcl3']);

    const rightSuper = generateMod3Problem('nodal-supernode-right', false, 3);
    expect(rightSuper.equationSteps.map((s) => s.id)).toEqual(['aux', 'superkcl', 'kcl1']);

    const stackedMesh = generateMod3Problem('mesh-2d-stacked', false, 4);
    expect(stackedMesh.equationSteps.map((s) => s.id)).toEqual(['aux', 'superkvl', 'kvl1']);

    const final24Mesh = generateMod3Problem('mesh-final24-q1', false, 5);
    expect(final24Mesh.equationSteps.map((s) => s.id)).toEqual(['aux', 'superkvl', 'kvl1', 'ext4']);
  });

  it('keeps practice hints and equation format demos generic without leaking answers', () => {
    const mod3Scenarios: Mod3ScenarioType[] = [
      'nodal-1node',
      'nodal-standard',
      'nodal-grounded-v',
      'nodal-3node-dep',
      'nodal-midterm24-q2',
      'nodal-honours-dual-dep',
      'nodal-supernode-2node',
      'nodal-supernode',
      'nodal-supernode-right',
      'nodal-supernode-bridge',
      'nodal-dep-supernode',
      'assign2-coupled-supernode',
      'beyond-extended-supernode',
      'mesh-2mesh-basic',
      'mesh-2mesh-supermesh',
      'mesh-supermesh',
      'mesh-2d-stacked',
      'mesh-dep-supermesh',
      'mesh-final24-q1',
      'mesh-honours-2x2',
    ];

    for (const scen of mod3Scenarios) {
      const p = generateMod3Problem(scen, false, 3);
      for (const step of p.equationSteps) {
        expect(step.placeholder.startsWith('Syntax example:')).toBe(true);
        expect(step.placeholder).not.toContain(step.acceptedEquations[0]);
        expect(step.placeholder).not.toMatch(/\b(R[1-8]|Vs|Is)\b/);
        expect(step.hintTex).not.toMatch(/\b[vi]_[1-4]\b/);
        expect(step.hintTex).not.toMatch(/\bR_[1-8]\b/);
        expect(step.hintTex).not.toMatch(/V_\{s[12]\}/);
      }
    }

    for (const subj of ['nodal-standard', 'nodal-supernode', 'mesh-supermesh']) {
      const anim = buildAnimatedSimplification('mod3', subj);
      expect(anim.frames.length).toBeGreaterThanOrEqual(3);
      for (const frame of anim.frames.slice(1, -1)) {
        expect((frame.equationTex ?? '').trim().length).toBeGreaterThan(0);
      }
    }

    const mod2Topos: Mod2Topology[] = [
      'vdr-basic',
      'cdr-basic',
      'vdr-ladder',
      'midterm16-vccs',
      'midterm24-hbridge',
      'vccs-node',
      'cccs-bridge',
      'vcvs-loop',
      'assign1-dual-source',
      'beyond-coupled',
    ];

    for (const topo of mod2Topos) {
      for (const rev of [false, true]) {
        const d = generateMod2ResistiveProblem(rev, topo, 3);
        expect(d.hintFormula.trim().length).toBeGreaterThan(0);
        expect(d.hintFormula).not.toMatch(/R_4|I_6|V_\{10\}|v_A|v_3 - v_2|i_a \+ \\beta i_a/);
      }
    }

    const m2MeterGuide = generateGuidedLessonExercise('mod2', 'metering', 1);
    for (const st of m2MeterGuide.steps) {
      expect(st.hint).not.toMatch(/12 ×|\(10 × 40\)/);
    }

    const m2CircuitsGuide = generateGuidedLessonExercise('mod2', 'circuits', 1);
    for (const st of m2CircuitsGuide.steps) {
      expect(st.hint).not.toMatch(/\(6 × 12\)|× 4 \/ \(4 \+ 4\)/);
    }

    const m3Sample = generateMod3Problem('nodal-standard', false, 1);
    const m3Guide = generateGuidedLessonExercise('mod3', 'nodal-standard', 1);
    for (const st of m3Guide.steps) {
      expect(st.hint).not.toContain(m3Sample.equationSteps[0].acceptedEquations[0]);
      expect(st.prompt).not.toContain('v1/');
    }
  });

  it('grades all 54 Module 5 & 6 switching tasks accurately including stub-erased wires, Wire stamps, 0V/0A shorthands, and label parsing', () => {
    const solveTaskIdeal = (
      task: ReturnType<typeof buildSwitchingTask>,
      extraComps: PlacedComponent[] = [],
      extraWires: ScratchPageData['wires'] = [],
    ): ScratchPageData => {
      const kept = task.starterPage.components.filter(
        (c) => c.kind !== 'capacitor' && c.kind !== 'inductor' && c.kind !== 'switch',
      );
      const addedWires: NonNullable<ScratchPageData['wires']> = [...(extraWires ?? [])];
      const addedComps: PlacedComponent[] = [...extraComps];

      for (const exp of task.switchingExpectations ?? []) {
        if (exp.expectedRole === 'short') {
          addedWires.push({ id: `sol-${exp.branchId}`, points: [exp.termA, exp.termB] });
        } else if (exp.expectedRole === 'vsource' || exp.expectedRole === 'isource') {
          const mx = Math.round((exp.termA.x + exp.termB.x) / 2);
          const my = Math.round((exp.termA.y + exp.termB.y) / 2);
          const val = exp.expectedValue ?? 0;
          const isHoriz = Math.abs(exp.termB.x - exp.termA.x) >= Math.abs(exp.termB.y - exp.termA.y);
          const baseRot: 0 | 90 | 180 | 270 = isHoriz ? 0 : 90;
          let comp: PlacedComponent = {
            id: `sol-c-${exp.branchId}`,
            kind: exp.expectedRole,
            x: mx,
            y: my,
            rotation: baseRot,
            label: `${val}${exp.expectedRole === 'vsource' ? 'V' : 'A'}`,
          };
          let terms = getComponentTerminals(comp);
          if (
            Math.hypot(terms[0].x - exp.termB.x, terms[0].y - exp.termB.y) <
            Math.hypot(terms[0].x - exp.termA.x, terms[0].y - exp.termA.y)
          ) {
            comp = { ...comp, rotation: (((baseRot + 180) % 360) as 0 | 90 | 180 | 270) };
            terms = getComponentTerminals(comp);
          }
          addedComps.push(comp);
          addedWires.push({ id: `sol-wa-${exp.branchId}`, points: [terms[0], exp.termA] });
          addedWires.push({ id: `sol-wb-${exp.branchId}`, points: [terms[1], exp.termB] });
        }
      }

      return {
        strokes: [],
        components: [...kept, ...addedComps],
        wires: [...(task.starterPage.wires ?? []), ...addedWires],
      };
    };

    // 1. Exhaustively validate all 54 Module 5 & Module 6 switching tasks
    for (const kind of ['lc-basic', 'assign7-multi-storage'] as const) {
      for (const tier of [1, 2, 3, 4, 5, 6] as DifficultyTier[]) {
        const p = generateMod5InitCondProblem(false, tier, kind);
        const n0m = p.buildNetlistForStage('t0-minus');
        const n0p = p.buildNetlistForStage('t0-plus');
        const nInf = p.buildNetlistForStage('t-inf');

        const t0m = buildSwitchingTask({ stage: 't0-minus', baseNetlist: n0m, stageNetlist: n0m });
        expect(gradeCircuitBuildTask(t0m, solveTaskIdeal(t0m))).toMatchObject({ correct: true });

        const capV: Record<string, number> = { c1: p.vC10Minus };
        if (kind === 'assign7-multi-storage') capV.c2 = p.vC20Minus;
        const t0p = buildSwitchingTask({
          stage: 't0-plus',
          baseNetlist: n0m,
          stageNetlist: n0p,
          capacitorVoltages: capV,
          inductorCurrents: { l1: p.iL0Minus },
        });
        expect(gradeCircuitBuildTask(t0p, solveTaskIdeal(t0p))).toMatchObject({ correct: true });

        if (kind === 'assign7-multi-storage') {
          const tInf = buildSwitchingTask({ stage: 't-inf', baseNetlist: n0m, stageNetlist: nInf });
          expect(gradeCircuitBuildTask(tInf, solveTaskIdeal(tInf))).toMatchObject({ correct: true });
        }
      }
    }

    for (const kind of ['RC', 'RL'] as const) {
      for (const tier of [1, 2, 3, 4, 5, 6] as DifficultyTier[]) {
        const p = generateMod6TransientProblem(kind, false, tier);
        const n0m = p.buildNetlistForStage('t0-minus');
        const nInf = p.buildNetlistForStage('t-inf');

        const t0m = buildSwitchingTask({ stage: 't0-minus', baseNetlist: n0m, stageNetlist: n0m });
        expect(gradeCircuitBuildTask(t0m, solveTaskIdeal(t0m))).toMatchObject({ correct: true });

        const tInf = buildSwitchingTask({ stage: 't-inf', baseNetlist: n0m, stageNetlist: nInf });
        expect(gradeCircuitBuildTask(tInf, solveTaskIdeal(tInf))).toMatchObject({ correct: true });
      }
    }

    // 2. Exact screenshot scenario (Mod5 lc-basic Tier 1 t0-minus):
    //    erasing switch/L/C + stub wires and drawing continuous wires must pass
    const t1Prob = generateMod5InitCondProblem(false, 1, 'lc-basic');
    const t1Net0 = t1Prob.buildNetlistForStage('t0-minus');
    const t1Task = buildSwitchingTask({ stage: 't0-minus', baseNetlist: t1Net0, stageNetlist: t1Net0 });
    const t1Kept = t1Task.starterPage.components.filter(
      (c) => c.kind !== 'switch' && c.kind !== 'inductor' && c.kind !== 'capacitor',
    );
    const t1L = t1Task.switchingExpectations!.find((e) => e.branchId === 'l1')!;
    const t1Sw = t1Task.switchingExpectations!.find((e) => e.branchId === 'sw')!;
    const t1C = t1Task.switchingExpectations!.find((e) => e.branchId === 'c1')!;
    const t1Vs = t1Kept.find((c) => c.kind === 'vsource')!;
    const t1Gnd = t1Kept.find((c) => c.kind === 'ground')!;
    const vsBot = getComponentTerminals(t1Vs)[1];
    const gndPt = { x: t1Gnd.x, y: t1Gnd.y };

    // Remove left-bottom stub wires imp-w-3, imp-w-5, imp-w-6 and draw one clean L-wire
    const cleanLeftLWirePage: ScratchPageData = {
      strokes: [],
      components: t1Kept,
      wires: [
        ...(t1Task.starterPage.wires ?? []).filter(
          (w) => !['imp-w-3', 'imp-w-5', 'imp-w-6'].includes(w.id),
        ),
        { id: 'clean-l', points: [vsBot, { x: vsBot.x, y: gndPt.y }, gndPt] },
        { id: 'short-l1', points: [t1L.termA, t1L.termB] },
      ],
    };
    expect(gradeCircuitBuildTask(t1Task, cleanLeftLWirePage).correct).toBe(true);

    // Alternate left routing outside original switch coordinates also passes
    const altRoutePage: ScratchPageData = {
      strokes: [],
      components: t1Kept,
      wires: [
        ...(t1Task.starterPage.wires ?? []).filter(
          (w) => !['imp-w-3', 'imp-w-5', 'imp-w-6'].includes(w.id),
        ),
        {
          id: 'alt-l',
          points: [
            vsBot,
            { x: vsBot.x - GRID_SIZE, y: vsBot.y },
            { x: vsBot.x - GRID_SIZE, y: gndPt.y },
            gndPt,
          ],
        },
        { id: 'short-l1', points: [t1L.termA, t1L.termB] },
      ],
    };
    expect(gradeCircuitBuildTask(t1Task, altRoutePage).correct).toBe(true);

    // Also erasing C1's dangling stub wires (imp-w-17, imp-w-18) still passes
    const c1Mid = { x: (t1C.termA.x + t1C.termB.x) / 2, y: (t1C.termA.y + t1C.termB.y) / 2 };
    const noCStubsPage: ScratchPageData = {
      ...cleanLeftLWirePage,
      wires: (cleanLeftLWirePage.wires ?? []).filter(
        (w) => !['imp-w-17', 'imp-w-18'].includes(w.id),
      ),
    };
    expect(gradeCircuitBuildTask(t1Task, noCStubsPage).correct).toBe(true);

    // Using Wire Segment stamps (including T-junction onto a Wire stamp) passes
    const wireStampPage: ScratchPageData = {
      strokes: [],
      components: [
        ...t1Kept,
        {
          id: 'ws-sw',
          kind: 'wire',
          x: Math.round((t1Sw.termA.x + t1Sw.termB.x) / 2),
          y: Math.round((t1Sw.termA.y + t1Sw.termB.y) / 2),
          rotation: 90,
          label: '',
        },
        {
          id: 'ws-l1',
          kind: 'wire',
          x: Math.round((t1L.termA.x + t1L.termB.x) / 2),
          y: Math.round((t1L.termA.y + t1L.termB.y) / 2),
          rotation: 90,
          label: '',
        },
      ],
      wires: t1Task.starterPage.wires ?? [],
    };
    expect(gradeCircuitBuildTask(t1Task, wireStampPage).correct).toBe(true);

    // Bridging C1 with a wire fails on T1 and on T6 (where C1 || L)
    const shortedC1T1: ScratchPageData = {
      ...cleanLeftLWirePage,
      wires: [...(cleanLeftLWirePage.wires ?? []), { id: 'bad-c1', points: [t1C.termA, t1C.termB] }],
    };
    const shortedC1Res = gradeCircuitBuildTask(t1Task, shortedC1T1);
    expect(shortedC1Res.correct).toBe(false);
    expect(shortedC1Res.details.join(' ')).toMatch(/OPEN CIRCUIT/);

    const t6Prob = generateMod5InitCondProblem(false, 6, 'lc-basic');
    const t6Net0 = t6Prob.buildNetlistForStage('t0-minus');
    const t6Task = buildSwitchingTask({ stage: 't0-minus', baseNetlist: t6Net0, stageNetlist: t6Net0 });
    const t6Ideal = solveTaskIdeal(t6Task);
    const t6C1 = t6Task.switchingExpectations!.find((e) => e.branchId === 'c1')!;
    const t6BadC1: ScratchPageData = {
      ...t6Ideal,
      wires: [...(t6Ideal.wires ?? []), { id: 'bad-t6-c1', points: [t6C1.termA, t6C1.termB] }],
    };
    expect(gradeCircuitBuildTask(t6Task, t6BadC1).correct).toBe(false);

    // Leaving switch open, deleting backbone wire, or shorting R1 fails
    const openSwPage: ScratchPageData = {
      strokes: [],
      components: t1Kept,
      wires: [
        ...(t1Task.starterPage.wires ?? []),
        { id: 'short-l1', points: [t1L.termA, t1L.termB] },
      ],
    };
    expect(gradeCircuitBuildTask(t1Task, openSwPage).correct).toBe(false);

    const missingBackboneWire: ScratchPageData = {
      ...cleanLeftLWirePage,
      wires: (cleanLeftLWirePage.wires ?? []).filter((w) => w.id !== 'imp-w-8'),
    };
    expect(gradeCircuitBuildTask(t1Task, missingBackboneWire).correct).toBe(false);

    const t1R1 = t1Kept.find((c) => c.kind === 'resistor' && c.label.includes('R₁'))!;
    const r1Terms = getComponentTerminals(t1R1);
    const shortedR1: ScratchPageData = {
      ...cleanLeftLWirePage,
      wires: [...(cleanLeftLWirePage.wires ?? []), { id: 'short-r1', points: [r1Terms[0], r1Terms[1]] }],
    };
    expect(gradeCircuitBuildTask(t1Task, shortedR1).correct).toBe(false);
    expect(c1Mid.x).toBeGreaterThan(0);

    // 3. t = 0+ edge cases: locked source cannot spoof replacement, 0V/0A shorthands, stray part rejection
    const t6Net0p = t6Prob.buildNetlistForStage('t0-plus');
    const t6Task0p = buildSwitchingTask({
      stage: 't0-plus',
      baseNetlist: t6Net0,
      stageNetlist: t6Net0p,
      capacitorVoltages: { c1: t6Prob.vC10Minus },
      inductorCurrents: { l1: t6Prob.iL0Minus },
    });
    const t6C10p = t6Task0p.switchingExpectations!.find((e) => e.branchId === 'c1')!;
    const t6L10p = t6Task0p.switchingExpectations!.find((e) => e.branchId === 'l1')!;
    expect(Math.abs(t6C10p.expectedValue ?? 999)).toBeLessThan(0.05);
    // 0V capacitor replaced by short wire at t0+ passes when L has proper current source
    const t6With0VWire = solveTaskIdeal({
      ...t6Task0p,
      switchingExpectations: t6Task0p.switchingExpectations!.map((e) =>
        e.branchId === 'c1' ? { ...e, expectedRole: 'short' } : e,
      ),
    });
    expect(gradeCircuitBuildTask(t6Task0p, t6With0VWire).correct).toBe(true);

    // Mod5 multi-storage T2 has i_L(0-) = 0 -> leaving L open at t0+ passes
    const m5MultiT2 = generateMod5InitCondProblem(false, 2, 'assign7-multi-storage');
    const m5MultiTask0p = buildSwitchingTask({
      stage: 't0-plus',
      baseNetlist: m5MultiT2.buildNetlistForStage('t0-minus'),
      stageNetlist: m5MultiT2.buildNetlistForStage('t0-plus'),
      capacitorVoltages: { c1: m5MultiT2.vC10Minus, c2: m5MultiT2.vC20Minus },
      inductorCurrents: { l1: m5MultiT2.iL0Minus },
    });
    const m5MultiWith0AOpen = solveTaskIdeal({
      ...m5MultiTask0p,
      switchingExpectations: m5MultiTask0p.switchingExpectations!.map((e) =>
        e.branchId === 'l1' ? { ...e, expectedRole: 'open' } : e,
      ),
    });
    expect(gradeCircuitBuildTask(m5MultiTask0p, m5MultiWith0AOpen).correct).toBe(true);

    // Parallel locked vsource across same nodes must NOT satisfy missing replacement vsource
    const parallelVsNet: CircuitNetlist = {
      id: 'par-vs-c',
      title: 'Parallel Vs C',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', x: 100, y: 80 },
        { id: '0', label: 'GND', x: 250, y: 240, isGround: true },
      ],
      branches: [
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '0', value: 12 },
        {
          id: 'c1',
          label: 'C₁',
          type: 'C',
          fromNode: '1',
          toNode: '0',
          value: 0.05,
          waypoints: [
            { x: 250, y: 80 },
            { x: 250, y: 240 },
          ],
        },
      ],
    };
    const parTask0p = buildSwitchingTask({
      stage: 't0-plus',
      baseNetlist: parallelVsNet,
      stageNetlist: parallelVsNet,
      capacitorVoltages: { c1: 12 },
    });
    const missingC1Replacement: ScratchPageData = {
      strokes: [],
      components: parTask0p.starterPage.components.filter((c) => c.kind !== 'capacitor'),
      wires: parTask0p.starterPage.wires ?? [],
    };
    expect(gradeCircuitBuildTask(parTask0p, missingC1Replacement).correct).toBe(false);

    // Extra stray unlocked resistor fails
    const strayCompPage = solveTaskIdeal(t6Task0p, [
      { id: 'stray-r', kind: 'resistor', x: 48, y: 48, rotation: 0, label: '10Ω' },
    ]);
    expect(gradeCircuitBuildTask(t6Task0p, strayCompPage).correct).toBe(false);
    expect(t6L10p.expectedRole).toBe('isource');

    // 4. parseEngineeringNumericValue edge cases
    for (const bare of ['R1', 'Vs1', 'Vs2', 'Is1', 'V_C1(0+)', 'R_Th']) {
      expect(parseEngineeringNumericValue(bare)).toBeNull();
    }
    expect(parseEngineeringNumericValue('Vs2 12V')).toBe(12);
    expect(parseEngineeringNumericValue('V_C1(0+) 12V')).toBe(12);
    expect(parseEngineeringNumericValue('I_L(0+) 2A')).toBe(2);
    expect(parseEngineeringNumericValue('R_Th = -4Ω')).toBe(-4);
    expect(parseEngineeringNumericValue('1.5 kΩ')).toBe(1500);
    expect(parseEngineeringNumericValue('100mA')).toBeCloseTo(0.1, 9);
    expect(parseEngineeringNumericValue('4 ohm')).toBe(4);
    expect(parseEngineeringNumericValue('1/2 V')).toBeCloseTo(0.5, 9);

    // 5. Passive Norton (I_sc = 0): resistor-only equivalent passes
    const passiveNortonTask = buildTwoTerminalTask({
      kind: 'norton',
      expectedIsc: 0,
      expectedRth: 6,
    });
    const rNPassive: PlacedComponent = {
      id: 'rn-passive',
      kind: 'resistor',
      x: GRID_SIZE * 11,
      y: GRID_SIZE * 6,
      rotation: 90,
      label: '6Ω',
    };
    const rNPassiveTerms = getComponentTerminals(rNPassive);
    const passiveNortonPage: ScratchPageData = {
      strokes: [],
      components: [...passiveNortonTask.starterPage.components, rNPassive],
      wires: [
        ...(passiveNortonTask.starterPage.wires ?? []),
        { id: 'pn-w1', points: [rNPassiveTerms[0], { x: GRID_SIZE * 15, y: GRID_SIZE * 4 }] },
        { id: 'pn-w2', points: [rNPassiveTerms[1], { x: GRID_SIZE * 15, y: GRID_SIZE * 9 }] },
      ],
    };
    expect(gradeCircuitBuildTask(passiveNortonTask, passiveNortonPage).correct).toBe(true);
  });
});
