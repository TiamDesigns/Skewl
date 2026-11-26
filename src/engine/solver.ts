import {
  complex,
  add,
  subtract,
  multiply,
  divide,
  abs,
  conj,
  type Complex,
} from 'mathjs';
import type {
  CircuitBranch,
  CircuitNetlist,
  ComplexRect,
  SolvedBranchResult,
  SolvedCircuitState,
} from './types';

function cRect(c: Complex): ComplexRect {
  return {
    re: Math.abs(c.re) < 1e-11 ? 0 : c.re,
    im: Math.abs(c.im) < 1e-11 ? 0 : c.im,
  };
}

function toC(r: ComplexRect): Complex {
  return complex(r.re, r.im);
}

export function polarToComplex(mag: number, angleDeg: number): Complex {
  const rad = (angleDeg * Math.PI) / 180;
  return complex(mag * Math.cos(rad), mag * Math.sin(rad));
}

export function complexToPolar(c: ComplexRect): { mag: number; angleDeg: number } {
  const mag = Math.hypot(c.re, c.im);
  if (mag < 1e-10) return { mag: 0, angleDeg: 0 };
  let angleDeg = (Math.atan2(c.im, c.re) * 180) / Math.PI;
  if (angleDeg <= -180 + 1e-9) angleDeg += 360;
  return { mag, angleDeg };
}

export function formatComplexRect(c: ComplexRect, precision = 3): string {
  const re = Math.abs(c.re) < 1e-6 ? 0 : c.re;
  const im = Math.abs(c.im) < 1e-6 ? 0 : c.im;
  if (im === 0) return Number(re.toFixed(precision)).toString();
  if (re === 0) {
    const sign = im < 0 ? '-' : '';
    return `${sign}j${Number(Math.abs(im).toFixed(precision))}`;
  }
  const sign = im < 0 ? ' - j' : ' + j';
  return `${Number(re.toFixed(precision))}${sign}${Number(Math.abs(im).toFixed(precision))}`;
}

export function formatComplexPolar(c: ComplexRect, precision = 2): string {
  const { mag, angleDeg } = complexToPolar(c);
  if (mag < 1e-6) return '0 ∠ 0°';
  return `${Number(mag.toFixed(precision))} ∠ ${Number(angleDeg.toFixed(precision))}°`;
}

/**
 * Solves A * x = b over the complex field using Gaussian elimination with partial pivoting.
 */
export function solveComplexLinearSystem(
  A: Complex[][],
  b: Complex[],
): Complex[] | null {
  const n = b.length;
  if (n === 0) return [];

  const M: Complex[][] = A.map((row, i) => [...row.map((v) => complex(v.re, v.im)), complex(b[i].re, b[i].im)]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxMag = Number(abs(M[col][col]));
    for (let row = col + 1; row < n; row++) {
      const m = Number(abs(M[row][col]));
      if (m > maxMag) {
        maxMag = m;
        pivotRow = row;
      }
    }

    if (maxMag < 1e-12) {
      return null; // Singular matrix
    }

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivotVal = M[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = divide(M[row][col], pivotVal) as Complex;
      if (Number(abs(factor)) < 1e-15) continue;
      for (let k = col; k <= n; k++) {
        M[row][k] = subtract(M[row][k], multiply(factor, M[col][k])) as Complex;
      }
    }
  }

  const x: Complex[] = Array.from({ length: n }, () => complex(0, 0));
  for (let row = n - 1; row >= 0; row--) {
    let sum = M[row][n];
    for (let k = row + 1; k < n; k++) {
      sum = subtract(sum, multiply(M[row][k], x[k])) as Complex;
    }
    x[row] = divide(sum, M[row][row]) as Complex;
  }
  return x;
}

function isOpenBranch(b: CircuitBranch, mode: 'dc' | 'ac'): boolean {
  if (b.deactivatedState === 'open') return true;
  if (b.type === 'OPEN') return true;
  if (b.type === 'SWITCH' && b.switchState === 'open') return true;
  if (b.type === 'C' && (b.transientMode === 'open-cap' || mode === 'dc')) return true;
  if (b.type === 'VOLTMETER' && !Number.isFinite(b.value)) return true;
  return false;
}

function isShortBranch(b: CircuitBranch, mode: 'dc' | 'ac'): boolean {
  if (b.deactivatedState === 'short') return true;
  if (b.type === 'SHORT' || b.type === 'WIRE') return true;
  if (b.type === 'SWITCH' && b.switchState === 'closed') return true;
  if (b.type === 'L' && (b.transientMode === 'short-ind' || mode === 'dc')) return true;
  if (b.type === 'AMMETER' && b.value <= 1e-12) return true;
  return false;
}

function getBranchImpedance(b: CircuitBranch, mode: 'dc' | 'ac', omega: number): Complex | null {
  if (isOpenBranch(b, mode)) return null;
  if (b.impedance) return toC(b.impedance);
  if (b.type === 'R' || b.type === 'VOLTMETER' || (b.type === 'AMMETER' && b.value > 1e-12)) {
    return complex(b.value, 0);
  }
  if (mode === 'ac') {
    if (b.type === 'L' && b.transientMode !== 'short-ind') {
      return complex(0, omega * b.value);
    }
    if (b.type === 'C' && b.transientMode !== 'open-cap') {
      return complex(0, -1 / (omega * b.value));
    }
  }
  return null;
}

function isVoltageDefinedBranch(b: CircuitBranch, mode: 'dc' | 'ac'): boolean {
  if (isOpenBranch(b, mode)) return false;
  if (isShortBranch(b, mode)) return true;
  return b.type === 'V' || b.type === 'VCVS' || b.type === 'CCVS' || b.type === 'TEST_V';
}

function getIndependentSourcePhasor(b: CircuitBranch, mode: 'dc' | 'ac'): Complex {
  if (mode === 'dc') return complex(b.value, 0);
  return polarToComplex(b.value, b.phasorAngleDeg ?? 0);
}

/**
 * Solves any DC or AC netlist using Modified Nodal Analysis (MNA).
 */
export function solveCircuit(netlist: CircuitNetlist): SolvedCircuitState {
  const mode = netlist.mode;
  const omega = netlist.omega ?? 1;

  // Map non-ground nodes to matrix indices 0..numNodes-1
  const nodeIndexMap = new Map<string, number>();
  let numNodes = 0;
  for (const node of netlist.nodes) {
    if (node.isGround || node.id === '0' || node.id.toLowerCase() === 'gnd') {
      nodeIndexMap.set(node.id, -1);
    } else {
      nodeIndexMap.set(node.id, numNodes++);
    }
  }

  const voltageBranches: CircuitBranch[] = [];
  const voltageBranchColMap = new Map<string, number>();

  for (const b of netlist.branches) {
    if (isVoltageDefinedBranch(b, mode)) {
      voltageBranchColMap.set(b.id, numNodes + voltageBranches.length);
      voltageBranches.push(b);
    }
  }

  const dim = numNodes + voltageBranches.length;
  if (dim === 0) {
    return {
      valid: true,
      mode,
      nodeVoltages: Object.fromEntries(netlist.nodes.map((n) => [n.id, { re: 0, im: 0 }])),
      branches: {},
      meshCurrents: {},
      totalAbsorbedP: 0,
      totalDeliveredP: 0,
      netPowerErrorP: 0,
      totalAbsorbedQ: 0,
      totalDeliveredQ: 0,
    };
  }

  const A: Complex[][] = Array.from({ length: dim }, () =>
    Array.from({ length: dim }, () => complex(0, 0)),
  );
  const rhs: Complex[] = Array.from({ length: dim }, () => complex(0, 0));

  const addA = (r: number, c: number, val: Complex) => {
    if (r < 0 || c < 0) return;
    A[r][c] = add(A[r][c], val) as Complex;
  };
  const addB = (r: number, val: Complex) => {
    if (r < 0) return;
    rhs[r] = add(rhs[r], val) as Complex;
  };

  const branchById = new Map<string, CircuitBranch>();
  for (const b of netlist.branches) {
    branchById.set(b.id, b);
  }

  /**
   * Helper to stamp a dependent term `gain * i_control` into MNA row `targetRow` (added to LHS),
   * or subtract from RHS if `i_control` is an independent current source.
   */
  const stampControlCurrentTerm = (
    targetRow: number,
    coeff: Complex,
    controlBranchId: string,
    targetIsRHS = false,
  ) => {
    if (targetRow < 0) return;
    const ctrl = branchById.get(controlBranchId);
    if (!ctrl || isOpenBranch(ctrl, mode)) return;

    const arrowSign = ctrl.currentArrowReversed ? -1 : 1;
    const effectiveCoeff = multiply(coeff, arrowSign) as Complex;

    if (isVoltageDefinedBranch(ctrl, mode)) {
      const col = voltageBranchColMap.get(ctrl.id)!;
      // MNA variable i_m flows posNode -> negNode internally.
      // If !polarityFlipped, posNode = fromNode, so from->to current is +i_m.
      // If polarityFlipped, posNode = toNode, so from->to current is -i_m.
      const polSign = ctrl.polarityFlipped ? -1 : 1;
      const finalCoeff = multiply(effectiveCoeff, polSign) as Complex;
      addA(targetRow, col, targetIsRHS ? multiply(finalCoeff, -1) as Complex : finalCoeff);
      return;
    }

    const Zc = getBranchImpedance(ctrl, mode, omega);
    if (Zc) {
      const Yc = divide(complex(1, 0), Zc) as Complex;
      const gTerm = multiply(effectiveCoeff, Yc) as Complex;
      const nFrom = nodeIndexMap.get(ctrl.fromNode) ?? -1;
      const nTo = nodeIndexMap.get(ctrl.toNode) ?? -1;
      // i_{from->to} = Yc * (V_from - V_to)
      const signedGTerm = targetIsRHS ? (multiply(gTerm, -1) as Complex) : gTerm;
      addA(targetRow, nFrom, signedGTerm);
      addA(targetRow, nTo, multiply(signedGTerm, -1) as Complex);
      return;
    }

    if (ctrl.type === 'I' || ctrl.type === 'TEST_I') {
      // Independent current source: arrow points from->to if !currentArrowReversed,
      // and control current i_c follows arrow! So i_c = +Is regardless of currentArrowReversed!
      const Is = getIndependentSourcePhasor(ctrl, mode);
      const val = multiply(coeff, Is) as Complex;
      // If expression on LHS is `... + coeff * i_c = ...`, move to RHS as `-coeff * i_c`.
      addB(targetRow, targetIsRHS ? val : (multiply(val, -1) as Complex));
    }
  };

  // Stamp all branches
  for (const b of netlist.branches) {
    if (isOpenBranch(b, mode)) continue;

    const nFrom = nodeIndexMap.get(b.fromNode) ?? -1;
    const nTo = nodeIndexMap.get(b.toNode) ?? -1;

    // 1. Passive impedance branches (R, L_ac, C_ac, practical Voltmeter/Ammeter)
    const Z = getBranchImpedance(b, mode, omega);
    if (Z) {
      const Y = divide(complex(1, 0), Z) as Complex;
      addA(nFrom, nFrom, Y);
      addA(nTo, nTo, Y);
      addA(nFrom, nTo, multiply(Y, -1) as Complex);
      addA(nTo, nFrom, multiply(Y, -1) as Complex);
      continue;
    }

    // 2. Independent Current Source
    if (b.type === 'I' || b.type === 'TEST_I') {
      const Is = getIndependentSourcePhasor(b, mode);
      // Outgoing from `outNode`, entering `inNode`
      const outNode = b.currentArrowReversed ? nTo : nFrom;
      const inNode = b.currentArrowReversed ? nFrom : nTo;
      addB(outNode, multiply(Is, -1) as Complex);
      addB(inNode, Is);
      continue;
    }

    // 3. VCCS: I_dep = g * (V_cp - V_cn)
    if (b.type === 'VCCS') {
      const g = complex(b.value, 0);
      const outNode = b.currentArrowReversed ? nTo : nFrom;
      const inNode = b.currentArrowReversed ? nFrom : nTo;
      const cp = b.controlNodes ? (nodeIndexMap.get(b.controlNodes[0]) ?? -1) : -1;
      const cn = b.controlNodes ? (nodeIndexMap.get(b.controlNodes[1]) ?? -1) : -1;
      // KCL leaving outNode gets +g*(V_cp - V_cn), inNode gets -g*(V_cp - V_cn)
      addA(outNode, cp, g);
      addA(outNode, cn, multiply(g, -1) as Complex);
      addA(inNode, cp, multiply(g, -1) as Complex);
      addA(inNode, cn, g);
      continue;
    }

    // 4. CCCS: I_dep = beta * i_control
    if (b.type === 'CCCS' && b.controlBranchId) {
      const beta = complex(b.value, 0);
      const outNode = b.currentArrowReversed ? nTo : nFrom;
      const inNode = b.currentArrowReversed ? nFrom : nTo;
      stampControlCurrentTerm(outNode, beta, b.controlBranchId, false);
      stampControlCurrentTerm(inNode, multiply(beta, -1) as Complex, b.controlBranchId, false);
      continue;
    }

    // 5. Voltage-defined branches (V, TEST_V, SHORT, WIRE, CLOSED SWITCH, SHORT L, VCVS, CCVS)
    if (isVoltageDefinedBranch(b, mode)) {
      const kIdx = voltageBranchColMap.get(b.id)!;
      const posNode = b.polarityFlipped ? nTo : nFrom;
      const negNode = b.polarityFlipped ? nFrom : nTo;

      // KCL stamps for MNA current i_k (leaving posNode, entering negNode)
      addA(posNode, kIdx, complex(1, 0));
      addA(negNode, kIdx, complex(-1, 0));

      // Constraint row: V(posNode) - V(negNode) - ... = ...
      addA(kIdx, posNode, complex(1, 0));
      addA(kIdx, negNode, complex(-1, 0));

      if (isShortBranch(b, mode)) {
        // V(pos) - V(neg) = 0
      } else if (b.type === 'V' || b.type === 'TEST_V') {
        const Vs = getIndependentSourcePhasor(b, mode);
        addB(kIdx, Vs);
      } else if (b.type === 'VCVS') {
        const mu = complex(b.value, 0);
        const cp = b.controlNodes ? (nodeIndexMap.get(b.controlNodes[0]) ?? -1) : -1;
        const cn = b.controlNodes ? (nodeIndexMap.get(b.controlNodes[1]) ?? -1) : -1;
        // V(pos) - V(neg) - mu*(V_cp - V_cn) = 0
        addA(kIdx, cp, multiply(mu, -1) as Complex);
        addA(kIdx, cn, mu);
      } else if (b.type === 'CCVS' && b.controlBranchId) {
        const rGain = complex(b.value, 0);
        // V(pos) - V(neg) - rGain * i_control = 0
        stampControlCurrentTerm(kIdx, multiply(rGain, -1) as Complex, b.controlBranchId, false);
      }
    }
  }

  // Add tiny Gmin stabilization ONLY if a node is totally floating (e.g. disconnected node after opening switch)
  for (let i = 0; i < numNodes; i++) {
    let rowNonZero = false;
    for (let j = 0; j < dim; j++) {
      if (Number(abs(A[i][j])) > 1e-12) {
        rowNonZero = true;
        break;
      }
    }
    if (!rowNonZero) {
      A[i][i] = complex(1, 0); // Tie completely isolated floating node to 0 V
    }
  }

  const sol = solveComplexLinearSystem(A, rhs);
  if (!sol) {
    return {
      valid: false,
      error: 'Singular circuit matrix (check for voltage source loops or open current-source cutsets).',
      mode,
      nodeVoltages: {},
      branches: {},
      meshCurrents: {},
      totalAbsorbedP: 0,
      totalDeliveredP: 0,
      netPowerErrorP: 0,
      totalAbsorbedQ: 0,
      totalDeliveredQ: 0,
    };
  }

  const nodeVoltagesC = new Map<string, Complex>();
  for (const node of netlist.nodes) {
    const idx = nodeIndexMap.get(node.id) ?? -1;
    nodeVoltagesC.set(node.id, idx >= 0 ? sol[idx] : complex(0, 0));
  }

  const branchResults: Record<string, SolvedBranchResult> = {};
  let totalAbsorbedP = 0;
  let totalDeliveredP = 0;
  let totalAbsorbedQ = 0;
  let totalDeliveredQ = 0;

  // Helper to get raw fromNode -> toNode current for any branch (used for CCCS/VCCS readouts too)
  const getFromToCurrent = (b: CircuitBranch): Complex => {
    if (isOpenBranch(b, mode)) return complex(0, 0);
    const Z = getBranchImpedance(b, mode, omega);
    if (Z) {
      const Vf = nodeVoltagesC.get(b.fromNode) ?? complex(0, 0);
      const Vt = nodeVoltagesC.get(b.toNode) ?? complex(0, 0);
      return divide(subtract(Vf, Vt) as Complex, Z) as Complex;
    }
    if (isVoltageDefinedBranch(b, mode)) {
      const col = voltageBranchColMap.get(b.id)!;
      const ik = sol[col];
      return b.polarityFlipped ? (multiply(ik, -1) as Complex) : ik;
    }
    if (b.type === 'I' || b.type === 'TEST_I') {
      const Is = getIndependentSourcePhasor(b, mode);
      return b.currentArrowReversed ? (multiply(Is, -1) as Complex) : Is;
    }
    if (b.type === 'VCCS') {
      const cp = b.controlNodes ? (nodeVoltagesC.get(b.controlNodes[0]) ?? complex(0, 0)) : complex(0, 0);
      const cn = b.controlNodes ? (nodeVoltagesC.get(b.controlNodes[1]) ?? complex(0, 0)) : complex(0, 0);
      const Idep = multiply(b.value, subtract(cp, cn) as Complex) as Complex;
      return b.currentArrowReversed ? (multiply(Idep, -1) as Complex) : Idep;
    }
    if (b.type === 'CCCS' && b.controlBranchId) {
      const ctrl = branchById.get(b.controlBranchId);
      if (!ctrl) return complex(0, 0);
      const ctrlFromTo = getFromToCurrent(ctrl);
      const ctrlRefI = ctrl.currentArrowReversed ? (multiply(ctrlFromTo, -1) as Complex) : ctrlFromTo;
      const Idep = multiply(b.value, ctrlRefI) as Complex;
      return b.currentArrowReversed ? (multiply(Idep, -1) as Complex) : Idep;
    }
    return complex(0, 0);
  };

  for (const b of netlist.branches) {
    const Vf = nodeVoltagesC.get(b.fromNode) ?? complex(0, 0);
    const Vt = nodeVoltagesC.get(b.toNode) ?? complex(0, 0);

    // Reference voltage: + is at fromNode unless polarityFlipped
    const Vref = b.polarityFlipped
      ? (subtract(Vt, Vf) as Complex)
      : (subtract(Vf, Vt) as Complex);

    // Reference current: along arrow direction
    const IFromTo = getFromToCurrent(b);
    const Iref = b.currentArrowReversed ? (multiply(IFromTo, -1) as Complex) : IFromTo;

    // Physical passive power absorbed by the element = Re(V_from_to * I_from_to^*) [or * 0.5 in AC]
    // Under reference variables: if arrow enters + terminal, arrowEntersPositive = true!
    // Arrow points fromNode->toNode iff !currentArrowReversed; + is at fromNode iff !polarityFlipped.
    const arrowEntersPositive = Boolean(!b.currentArrowReversed) === Boolean(!b.polarityFlipped);
    const pscSign = arrowEntersPositive ? 1 : -1;

    const V_Iconj = multiply(Vref, conj(Iref)) as Complex;
    const scale = mode === 'ac' ? 0.5 : 1;
    const S_absorbed = multiply(V_Iconj, pscSign * scale) as Complex;

    const powerP = Math.abs(S_absorbed.re) < 1e-9 ? 0 : S_absorbed.re;
    const powerQ = Math.abs(S_absorbed.im) < 1e-9 ? 0 : S_absorbed.im;

    if (powerP >= 0) totalAbsorbedP += powerP;
    else totalDeliveredP += -powerP;

    if (powerQ >= 0) totalAbsorbedQ += powerQ;
    else totalDeliveredQ += -powerQ;

    branchResults[b.id] = {
      branchId: b.id,
      label: b.label,
      type: b.type,
      voltage: cRect(Vref),
      current: cRect(Iref),
      powerP,
      powerQ,
      arrowEntersPositive,
      isAbsorbing: powerP >= -1e-9,
    };
  }

  // Compute mesh currents if meshes are declared with outer/unique branch references, or via branch mapping
  // If a mesh lists `branchIds`, each mesh current can be estimated or explicitly mapped in generators.
  // For meshes where the first branch is an outer exclusive branch, we can read it directly if marked,
  // or generators can specify explicit mesh current readouts. Here we also compute from `branchResults` if `branchIds` provided.
  const meshCurrents: Record<string, ComplexRect> = {};
  if (netlist.meshes) {
    // Count how many meshes each branch belongs to
    const branchMeshCount = new Map<string, number>();
    for (const m of netlist.meshes) {
      for (const bid of m.branchIds ?? []) {
        branchMeshCount.set(bid, (branchMeshCount.get(bid) ?? 0) + 1);
      }
    }
    for (const m of netlist.meshes) {
      // Find a unique branch in this mesh if available (prefix '-' in branchIds means opposite direction to clockwise mesh)
      let found: ComplexRect | null = null;
      for (const entry of m.branchIds ?? []) {
        const neg = entry.startsWith('-');
        const bid = neg ? entry.slice(1) : entry;
        const count = branchMeshCount.get(bid) ?? 0;
        if (count === 1 && branchResults[bid]) {
          const b = branchById.get(bid)!;
          const IFromTo = getFromToCurrent(b);
          const signedI = neg ? (multiply(IFromTo, -1) as Complex) : IFromTo;
          found = cRect(signedI);
          break;
        }
      }
      if (found) {
        meshCurrents[m.id] = found;
      }
    }
  }

  const nodeVoltages: Record<string, ComplexRect> = {};
  for (const [id, c] of nodeVoltagesC.entries()) {
    nodeVoltages[id] = cRect(c);
  }

  return {
    valid: true,
    mode,
    nodeVoltages,
    branches: branchResults,
    meshCurrents,
    totalAbsorbedP,
    totalDeliveredP,
    netPowerErrorP: Math.abs(totalAbsorbedP - totalDeliveredP),
    totalAbsorbedQ,
    totalDeliveredQ,
  };
}
