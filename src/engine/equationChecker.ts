import { evaluate } from 'mathjs';
import type { EquationCheckResult } from './types';

const SUBSCRIPT_DIGIT_MAP: Record<string, string> = {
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
};

/**
 * Normalizes student-entered linear equations into mathjs-evaluable expressions:
 * - Converts Unicode subscripts (v₁ -> v1), minus/times/div signs (− × ÷)
 * - Collapses spaces or underscores inside variable names (v_1, V 1 -> v1)
 * - Normalizes variable casing against expected variable list (e.g. V1 -> v1)
 * - Inserts implicit multiplication without breaking scientific notation (1e-3)
 */
export function normalizeLinearEquationSyntax(
  input: string,
  variables: string[] = [],
): string {
  let s = input
    .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (ch) => SUBSCRIPT_DIGIT_MAP[ch] ?? ch)
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/\b([vi])\s*_\s*([0-9a-zA-Z]+)/gi, '$1$2')
    .replace(/(?<![a-zA-Z])([vi])\s+(\d+|[a-z])\b/gi, '$1$2');

  if (variables.length > 0) {
    const varMap = new Map<string, string>();
    for (const v of variables) {
      varMap.set(v.toLowerCase(), v);
    }
    s = s.replace(/\b[a-zA-Z][a-zA-Z0-9]*\b/g, (tok) => varMap.get(tok.toLowerCase()) ?? tok);
  }

  return s
    .replace(/(\d)(?![eE][+-]?\d)([a-zA-Z])/g, '$1*$2')
    .replace(/\)\s*([a-zA-Z0-9(])/g, ')*$1')
    .replace(/(\d)\s*\(/g, '$1*(')
    .replace(/\b((?:v|i)(?:\d+|[a-z]))\s*\(/g, '$1*(');
}

/**
 * Extracts exact linear coefficients and constant for "(LHS) - (RHS) = 0"
 * so coeffs · x + constant = 0 (equivalent to coeffs · x = -constant).
 */
export function extractLinearEquationTerms(
  equationStr: string,
  variables: string[],
): { coeffs: number[]; constant: number } | null {
  const cleaned = equationStr.trim();
  if (!cleaned) return null;

  const parts = cleaned.split('=');
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return null;

  const rawExpr = `(${parts[0]}) - (${parts[1]})`;
  const expr = normalizeLinearEquationSyntax(rawExpr, variables);

  try {
    const zeroScope: Record<string, number> = {};
    for (const v of variables) zeroScope[v] = 0;

    const f0 = Number(evaluate(expr, zeroScope));
    if (!Number.isFinite(f0)) return null;

    const coeffs: number[] = [];
    for (const v of variables) {
      const probeScope = { ...zeroScope, [v]: 1 };
      const f1 = Number(evaluate(expr, probeScope));
      if (!Number.isFinite(f1)) return null;
      coeffs.push(f1 - f0);
    }

    // Verify linearity at an arbitrary non-axis point
    const randomScope: Record<string, number> = {};
    let predicted = f0;
    variables.forEach((v, idx) => {
      const val = 1.37 + idx * 0.73;
      randomScope[v] = val;
      predicted += coeffs[idx] * val;
    });
    const actual = Number(evaluate(expr, randomScope));
    if (!Number.isFinite(actual) || Math.abs(actual - predicted) > 1e-4) {
      return null;
    }

    return { coeffs, constant: f0 };
  } catch {
    return null;
  }
}

/**
 * Normalizes a student-entered algebraic equation (e.g. "v1 - v2 = 12" or "v1/6+v1/12=6")
 * and verifies whether its hyperplane matches ANY of the provided canonical target equations.
 */
export function checkLinearEquationEquivalence(
  userInput: string,
  targetEquations: string[],
  variables: string[],
): EquationCheckResult {
  const cleaned = userInput.trim();
  if (!cleaned) {
    return {
      isValid: false,
      status: 'parse-error',
      message: 'Please enter an algebraic equation with an "=" sign.',
    };
  }

  const parts = cleaned.split('=');
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
    return {
      isValid: false,
      status: 'parse-error',
      message: 'Equation must have both a left-hand side and right-hand side separated by "=".',
    };
  }

  const userLinear = extractLinearEquationTerms(cleaned, variables);
  if (!userLinear) {
    return {
      isValid: false,
      status: 'parse-error',
      message: `Could not parse linear equation. Use variables: ${variables.join(', ')} (e.g., ${variables[0]}/6 + ${variables[0]}/12 = 6).`,
    };
  }

  const userNorm = Math.hypot(...userLinear.coeffs);
  if (userNorm < 1e-9) {
    return {
      isValid: false,
      status: 'wrong-coeffs',
      message: 'All variable terms canceled out! Make sure your equation relates the circuit variables.',
    };
  }

  let bestFeedback: EquationCheckResult = {
    isValid: false,
    status: 'wrong-coeffs',
    message: 'Equation coefficients do not match the circuit constraint. Double-check signs and conductances/resistances.',
  };

  for (const targetEq of targetEquations) {
    const targetLinear = extractLinearEquationTerms(targetEq, variables);
    if (!targetLinear) continue;

    const targetNorm = Math.hypot(...targetLinear.coeffs);
    if (targetNorm < 1e-9) continue;

    let refIdx = 0;
    let maxTargetVal = 0;
    targetLinear.coeffs.forEach((c, idx) => {
      if (Math.abs(c) > maxTargetVal) {
        maxTargetVal = Math.abs(c);
        refIdx = idx;
      }
    });

    const scale = userLinear.coeffs[refIdx] / targetLinear.coeffs[refIdx];
    if (!Number.isFinite(scale) || Math.abs(scale) < 1e-9) continue;

    const coeffsMatch = targetLinear.coeffs.every(
      (tc, idx) => Math.abs(userLinear.coeffs[idx] - scale * tc) <= 1e-3 * Math.max(1, Math.abs(scale * tc)),
    );

    if (coeffsMatch) {
      const rhsMatch =
        Math.abs(userLinear.constant - scale * targetLinear.constant) <=
        1e-3 * Math.max(1, Math.abs(scale * targetLinear.constant));

      if (rhsMatch) {
        return {
          isValid: true,
          status: 'correct',
          message: 'Exact algebraic match! Equation verified.',
        };
      }

      const oppositeConstant =
        Math.abs(userLinear.constant + scale * targetLinear.constant) <=
        1e-3 * Math.max(1, Math.abs(scale * targetLinear.constant));

      if (oppositeConstant && Math.abs(targetLinear.constant) > 1e-6) {
        bestFeedback = {
          isValid: false,
          status: 'sign-error',
          message: 'Close! Your variable coefficients are right, but the constant term has the opposite sign (check source polarity/direction).',
        };
      } else {
        bestFeedback = {
          isValid: false,
          status: 'wrong-rhs',
          message: 'Your variable coefficients match, but the constant term does not match the source value.',
        };
      }
    }
  }

  return bestFeedback;
}
