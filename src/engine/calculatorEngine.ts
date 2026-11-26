import { add, complex, divide, evaluate, multiply, subtract, type Complex } from 'mathjs';
import { extractLinearEquationTerms, normalizeLinearEquationSyntax } from './equationChecker';

export type AngleMode = 'deg' | 'rad';
export type ComplexDisplayMode = 'rect' | 'polar';

export interface CalcMemoryState {
  M: number;
  A: number;
  B: number;
  C: number;
  D: number;
}

export const DEFAULT_CALC_MEMORY: CalcMemoryState = {
  M: 0,
  A: 0,
  B: 0,
  C: 0,
  D: 0,
};

export interface CalcEvalResult {
  ok: boolean;
  error?: string;
  isComplex: boolean;
  re: number;
  im: number;
  magnitude: number;
  angleDeg: number;
  rectDisplay: string;
  polarDisplay: string;
}

export interface LinearSolutionEntry {
  varName: string;
  isComplex: boolean;
  re: number;
  im: number;
  magnitude: number;
  angleDeg: number;
  display: string;
}

const SI_SCALE: Record<string, string> = {
  p: '1e-12',
  n: '1e-9',
  u: '1e-6',
  µ: '1e-6',
  μ: '1e-6',
  m: '1e-3',
  k: '1e3',
  M: '1e6',
};

export function formatCalcNumber(val: number): string {
  if (!Number.isFinite(val)) return 'NaN';
  if (Math.abs(val) < 1e-10) return '0';
  const rounded = Number(val.toPrecision(8));
  const nearInt = Math.round(rounded);
  if (Math.abs(rounded - nearInt) < 1e-9 && Math.abs(nearInt) < 1e12) {
    return String(nearInt);
  }
  if (Math.abs(rounded) >= 1e7 || (Math.abs(rounded) > 0 && Math.abs(rounded) < 1e-4)) {
    return rounded.toExponential(4).replace(/\.?0+e/, 'e');
  }
  return String(Number(rounded.toFixed(6)));
}

function findLeftOperandSpan(str: string, opIdx: number): number {
  let i = opIdx - 1;
  while (i >= 0 && str[i] === ' ') i--;
  if (i < 0) return opIdx;

  let depth = 0;
  for (; i >= 0; i--) {
    const ch = str[i];
    if (ch === ')') depth++;
    else if (ch === '(') {
      if (depth === 0) return i + 1;
      depth--;
    } else if (depth === 0 && (ch === '+' || ch === '-' || ch === ',')) {
      return i + 1;
    }
  }
  return 0;
}

function findRightOperandSpan(str: string, afterOpIdx: number): number {
  let i = afterOpIdx;
  while (i < str.length && str[i] === ' ') i++;
  if (i < str.length && (str[i] === '+' || str[i] === '-')) i++;

  let depth = 0;
  for (; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') {
      if (depth === 0) return i;
      depth--;
    } else if (depth === 0 && (ch === '+' || ch === '-' || ch === ',' || ch === '|' || ch === '∠' || ch === '@')) {
      return i;
    }
  }
  return str.length;
}

function rewriteBinaryFunctionOp(
  input: string,
  opToken: string,
  fnName: string,
  stopMultiplyForOp = false,
): string {
  let s = input;
  let guard = 0;
  while (guard++ < 32) {
    const idx = s.indexOf(opToken);
    if (idx < 0) break;

    let leftStart = findLeftOperandSpan(s, idx);
    if (stopMultiplyForOp) {
      // Polar operator (e.g. 12∠30 * 2) binds tighter than * and /
      let j = idx - 1;
      while (j >= 0 && s[j] === ' ') j--;
      let depth = 0;
      for (; j >= 0; j--) {
        const ch = s[j];
        if (ch === ')') depth++;
        else if (ch === '(') {
          if (depth === 0) break;
          depth--;
        } else if (depth === 0 && (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === ',')) {
          break;
        }
      }
      leftStart = j + 1;
    }

    const afterOp = idx + opToken.length;
    let rightEnd = findRightOperandSpan(s, afterOp);
    if (stopMultiplyForOp) {
      let k = afterOp;
      while (k < s.length && s[k] === ' ') k++;
      if (k < s.length && (s[k] === '+' || s[k] === '-')) k++;
      let depth = 0;
      for (; k < s.length; k++) {
        const ch = s[k];
        if (ch === '(') depth++;
        else if (ch === ')') {
          if (depth === 0) break;
          depth--;
        } else if (depth === 0 && ['+', '-', '*', '/', ',', '|', '∠', '@'].includes(ch)) {
          break;
        }
      }
      rightEnd = k;
    }

    const leftExpr = s.slice(leftStart, idx).trim();
    const rightExpr = s.slice(afterOp, rightEnd).trim();
    if (!leftExpr || !rightExpr) break;
    s = `${s.slice(0, leftStart)}${fnName}(${leftExpr},${rightExpr})${s.slice(rightEnd)}`;
  }
  return s;
}

export function preprocessEngineeringExpr(raw: string): string {
  let s = raw
    .trim()
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .replace(/∥/g, '||');

  // SI engineering prefixes (e.g. 10k -> (10*1e3), 4.7u -> (4.7*1e-6))
  s = s.replace(/(\d+(?:\.\d+)?)([pnuµμmkM])(?![a-zA-Z_])/g, (_, num, unit) => {
    const scale = SI_SCALE[unit];
    return scale ? `(${num}*${scale})` : `${num}${unit}`;
  });

  // Imaginary unit notation: 4j -> 4*j, j6 -> (6*j), j(3+4) -> j*(3+4)
  s = s
    .replace(/(?<![a-zA-Z0-9_])j(\d+(?:\.\d+)?)/g, '($1*j)')
    .replace(/(?<![a-zA-Z0-9_])j\(/g, 'j*(')
    .replace(/(\d+(?:\.\d+)?)j(?![a-zA-Z0-9_])/g, '$1*j')
    .replace(/\)j(?![a-zA-Z0-9_])/g, ')*j');

  // Polar phasor notation: 12∠30 or 12@30 -> polar(12, 30)
  s = rewriteBinaryFunctionOp(s, '∠', 'polar', true);
  s = rewriteBinaryFunctionOp(s, '@', 'polar', true);

  // Parallel impedance/resistance operator: 6 || 12 -> par(6, 12)
  s = rewriteBinaryFunctionOp(s, '||', 'par', false);

  // Implicit multiplication (preserving e.g. 1e-3)
  s = s
    .replace(/(\d)(?![eE][+-]?\d)(pi|Ans|sqrt|sin|cos|tan|asin|acos|atan|ln|log|par|polar|[MABCD]\b|j\b)/g, '$1*$2')
    .replace(/(\d|\))\s*\(/g, '$1*(')
    .replace(/\)\s*([a-zA-Z])/g, ')*$1');

  return s;
}

function toMathComplex(val: unknown): Complex {
  if (typeof val === 'number') return complex(val, 0);
  if (val && typeof val === 'object' && 're' in val && 'im' in val) {
    const c = val as { re: number; im: number };
    return complex(c.re, c.im);
  }
  throw new Error('Result is not numeric');
}

function formatComplexOutputs(re: number, im: number): {
  isComplex: boolean;
  magnitude: number;
  angleDeg: number;
  rectDisplay: string;
  polarDisplay: string;
} {
  const cleanRe = Math.abs(re) < 1e-10 ? 0 : re;
  const cleanIm = Math.abs(im) < 1e-10 ? 0 : im;
  const isComplex = Math.abs(cleanIm) > 1e-8;
  const mag = Math.hypot(cleanRe, cleanIm);
  const ang = mag < 1e-12 ? 0 : (Math.atan2(cleanIm, cleanRe) * 180) / Math.PI;

  const rectDisplay = !isComplex
    ? formatCalcNumber(cleanRe)
    : Math.abs(cleanRe) < 1e-9
      ? `${cleanIm < 0 ? '-' : ''}j${formatCalcNumber(Math.abs(cleanIm))}`
      : `${formatCalcNumber(cleanRe)} ${cleanIm >= 0 ? '+' : '−'} j${formatCalcNumber(Math.abs(cleanIm))}`;

  const polarDisplay = `${formatCalcNumber(mag)} ∠ ${formatCalcNumber(ang)}°`;
  return { isComplex, magnitude: mag, angleDeg: ang, rectDisplay, polarDisplay };
}

export function evaluateEngineeringExpr(
  expr: string,
  opts: {
    angleMode: AngleMode;
    ans: number;
    memory: CalcMemoryState;
  },
): CalcEvalResult {
  const trimmed = expr.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: 'Enter an expression',
      isComplex: false,
      re: 0,
      im: 0,
      magnitude: 0,
      angleDeg: 0,
      rectDisplay: '0',
      polarDisplay: '0 ∠ 0°',
    };
  }

  try {
    const processed = preprocessEngineeringExpr(trimmed);
    const toRad = (x: number) => (opts.angleMode === 'deg' ? (x * Math.PI) / 180 : x);
    const fromRad = (x: number) => (opts.angleMode === 'deg' ? (x * 180) / Math.PI : x);

    const scope: Record<string, unknown> = {
      j: complex(0, 1),
      i: complex(0, 1),
      Ans: opts.ans,
      ans: opts.ans,
      M: opts.memory.M,
      A: opts.memory.A,
      B: opts.memory.B,
      C: opts.memory.C,
      D: opts.memory.D,
      sin: (x: number) => Math.sin(toRad(Number(x))),
      cos: (x: number) => Math.cos(toRad(Number(x))),
      tan: (x: number) => Math.tan(toRad(Number(x))),
      asin: (x: number) => fromRad(Math.asin(Number(x))),
      acos: (x: number) => fromRad(Math.acos(Number(x))),
      atan: (x: number) => fromRad(Math.atan(Number(x))),
      atan2: (y: number, x: number) => fromRad(Math.atan2(Number(y), Number(x))),
      ln: (x: number) => Math.log(Number(x)),
      log: (x: number) => Math.log10(Number(x)),
      polar: (mag: number, ang: number) => {
        const rad = opts.angleMode === 'deg' ? (Number(ang) * Math.PI) / 180 : Number(ang);
        return complex(Number(mag) * Math.cos(rad), Number(mag) * Math.sin(rad));
      },
      par: (a: unknown, b: unknown) => {
        const ca = toMathComplex(a);
        const cb = toMathComplex(b);
        const sum = add(ca, cb) as Complex;
        if (Math.hypot(sum.re, sum.im) < 1e-12) {
          throw new Error('Division by zero in parallel operator');
        }
        return divide(multiply(ca, cb), sum);
      },
    };

    const raw = evaluate(processed, scope);
    const c = toMathComplex(raw);
    if (!Number.isFinite(c.re) || !Number.isFinite(c.im)) {
      throw new Error('Non-finite result');
    }
    const fmt = formatComplexOutputs(c.re, c.im);
    return {
      ok: true,
      isComplex: fmt.isComplex,
      re: Math.abs(c.re) < 1e-10 ? 0 : c.re,
      im: Math.abs(c.im) < 1e-10 ? 0 : c.im,
      magnitude: fmt.magnitude,
      angleDeg: fmt.angleDeg,
      rectDisplay: fmt.rectDisplay,
      polarDisplay: fmt.polarDisplay,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Syntax error',
      isComplex: false,
      re: 0,
      im: 0,
      magnitude: 0,
      angleDeg: 0,
      rectDisplay: 'Error',
      polarDisplay: 'Error',
    };
  }
}

export function solveComplexLinearSystem(matrixA: Complex[][], vectorB: Complex[]): Complex[] | null {
  const n = vectorB.length;
  if (n === 0 || matrixA.length !== n) return null;

  const A: Complex[][] = matrixA.map((row) => row.map((cell) => complex(cell.re, cell.im)));
  const b: Complex[] = vectorB.map((cell) => complex(cell.re, cell.im));

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxMag = Math.hypot(A[col][col].re, A[col][col].im);
    for (let r = col + 1; r < n; r++) {
      const mag = Math.hypot(A[r][col].re, A[r][col].im);
      if (mag > maxMag) {
        maxMag = mag;
        pivotRow = r;
      }
    }
    if (maxMag < 1e-11) return null;

    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }

    const pivot = A[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = divide(A[r][col], pivot) as Complex;
      if (Math.hypot(factor.re, factor.im) < 1e-14) continue;
      for (let c = col; c < n; c++) {
        A[r][c] = subtract(A[r][c], multiply(factor, A[col][c]) as Complex) as Complex;
      }
      b[r] = subtract(b[r], multiply(factor, b[col]) as Complex) as Complex;
    }
  }

  const x: Complex[] = Array.from({ length: n }, () => complex(0, 0));
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < n; j++) {
      sum = subtract(sum, multiply(A[i][j], x[j]) as Complex) as Complex;
    }
    x[i] = divide(sum, A[i][i]) as Complex;
    if (!Number.isFinite(x[i].re) || !Number.isFinite(x[i].im)) return null;
  }
  return x;
}

export function solveLinearMatrixSystem(
  matrixExprs: string[][],
  rhsExprs: string[],
  varNames: string[],
  opts: { angleMode: AngleMode; complexMode: ComplexDisplayMode; ans: number; memory: CalcMemoryState },
): { ok: boolean; solutions?: LinearSolutionEntry[]; error?: string } {
  const n = varNames.length;
  if (n < 1 || matrixExprs.length !== n || rhsExprs.length !== n) {
    return { ok: false, error: 'Matrix dimensions do not match.' };
  }

  const A: Complex[][] = [];
  const b: Complex[] = [];

  for (let r = 0; r < n; r++) {
    const row: Complex[] = [];
    for (let c = 0; c < n; c++) {
      const cellStr = (matrixExprs[r]?.[c] ?? '').trim() || '0';
      const evalRes = evaluateEngineeringExpr(cellStr, opts);
      if (!evalRes.ok) {
        return { ok: false, error: `Invalid entry at row ${r + 1}, col ${c + 1}: ${evalRes.error}` };
      }
      row.push(complex(evalRes.re, evalRes.im));
    }
    A.push(row);

    const rhsStr = (rhsExprs[r] ?? '').trim() || '0';
    const rhsRes = evaluateEngineeringExpr(rhsStr, opts);
    if (!rhsRes.ok) {
      return { ok: false, error: `Invalid RHS entry at row ${r + 1}: ${rhsRes.error}` };
    }
    b.push(complex(rhsRes.re, rhsRes.im));
  }

  const rawSol = solveComplexLinearSystem(A, b);
  if (!rawSol) {
    return { ok: false, error: 'Singular or linearly dependent system (no unique solution).' };
  }

  const solutions: LinearSolutionEntry[] = rawSol.map((val, idx) => {
    const fmt = formatComplexOutputs(val.re, val.im);
    return {
      varName: varNames[idx],
      isComplex: fmt.isComplex,
      re: Math.abs(val.re) < 1e-10 ? 0 : val.re,
      im: Math.abs(val.im) < 1e-10 ? 0 : val.im,
      magnitude: fmt.magnitude,
      angleDeg: fmt.angleDeg,
      display:
        fmt.isComplex && opts.complexMode === 'polar' ? fmt.polarDisplay : fmt.rectDisplay,
    };
  });

  return { ok: true, solutions };
}

export function detectVariablesFromEquations(lines: string[]): string[] {
  const found = new Set<string>();
  const reserved = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'sqrt', 'pi', 'e', 'j', 'ans']);
  for (const line of lines) {
    const norm = normalizeLinearEquationSyntax(line);
    const matches = norm.match(/\b[a-zA-Z][a-zA-Z0-9]*\b/g) ?? [];
    for (const m of matches) {
      const low = m.toLowerCase();
      if (!reserved.has(low)) {
        found.add(low);
      }
    }
  }
  return Array.from(found).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

export function solveLinearEquationsText(
  equationLines: string[],
  complexMode: ComplexDisplayMode = 'rect',
): { ok: boolean; solutions?: LinearSolutionEntry[]; error?: string } {
  const nonEmpty = equationLines.map((l) => l.trim()).filter(Boolean);
  if (nonEmpty.length === 0) {
    return { ok: false, error: 'Enter linear equations such as v1/6 + (v1-v2)/4 = 3.' };
  }

  const vars = detectVariablesFromEquations(nonEmpty);
  if (vars.length === 0) {
    return { ok: false, error: 'No variables detected (use e.g. v1, v2 or x, y).' };
  }
  if (vars.length !== nonEmpty.length) {
    return {
      ok: false,
      error: `Found ${vars.length} variable(s) (${vars.join(', ')}) across ${nonEmpty.length} equation(s). Provide matching count.`,
    };
  }

  const A: Complex[][] = [];
  const b: Complex[] = [];
  for (let idx = 0; idx < nonEmpty.length; idx++) {
    const terms = extractLinearEquationTerms(nonEmpty[idx], vars);
    if (!terms) {
      return { ok: false, error: `Could not parse linear equation #${idx + 1}: "${nonEmpty[idx]}"` };
    }
    A.push(terms.coeffs.map((c) => complex(c, 0)));
    b.push(complex(-terms.constant, 0));
  }

  const rawSol = solveComplexLinearSystem(A, b);
  if (!rawSol) {
    return { ok: false, error: 'Equations are inconsistent or linearly dependent.' };
  }

  return {
    ok: true,
    solutions: rawSol.map((val, idx) => {
      const fmt = formatComplexOutputs(val.re, val.im);
      return {
        varName: vars[idx],
        isComplex: fmt.isComplex,
        re: Math.abs(val.re) < 1e-10 ? 0 : val.re,
        im: Math.abs(val.im) < 1e-10 ? 0 : val.im,
        magnitude: fmt.magnitude,
        angleDeg: fmt.angleDeg,
        display: fmt.isComplex && complexMode === 'polar' ? fmt.polarDisplay : fmt.rectDisplay,
      };
    }),
  };
}
