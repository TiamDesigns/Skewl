import React from 'react';

export interface EngToken {
  type: 'text' | 'sub' | 'sup';
  value: string;
}

const COMBINED_ENG_RE =
  /([A-Za-zωΩαβγθΔΦϕ])_(\{[^{}]+\}|[A-Za-z0-9,⁺⁻]+)(\*)?|e\^\(([^)]+)\)|e\^(-?[A-Za-z0-9/τ]+)|\(0([+-])\)|([vViIrRlLcCpPsS])([1-9])(?![A-Za-z0-9_])/g;

function pushMerged(tokens: EngToken[], type: EngToken['type'], value: string): void {
  if (!value) return;
  const prev = tokens[tokens.length - 1];
  if (prev && prev.type === 'text' && type === 'text') {
    prev.value += value;
  } else {
    tokens.push({ type, value });
  }
}

/**
 * Splits plain-text circuit notation into rich text/subscript/superscript tokens:
 * - `Z_Th*` -> `Z` + sub(`Th`) + sup(`*`)
 * - `R_Th`, `V_oc`, `v_C1`, `Z_L,opt`, `p_abs`, `C_corr` -> base + sub(...)
 * - `e^(-t/τ)` -> `e` + sup(`-t/τ`)
 * - `(0+)` / `(0-)` -> `(0` + sup(`+`/`−`) + `)`
 * - `v1/2`, `(v1-v2)/R3`, `i1 - i2` -> `v` + sub(`1`) + `/2`, etc.
 */
export function parseEngineeringTokens(input: string): EngToken[] {
  if (!input) return [];
  const tokens: EngToken[] = [];
  let cursor = 0;

  COMBINED_ENG_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = COMBINED_ENG_RE.exec(input)) !== null) {
    const start = match.index;
    if (start > cursor) {
      pushMerged(tokens, 'text', input.slice(cursor, start));
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      // Explicit underscore subscript + optional trailing conjugate '*'
      const rawSub = match[2];
      const cleanSub =
        rawSub.startsWith('{') && rawSub.endsWith('}') ? rawSub.slice(1, -1) : rawSub;
      pushMerged(tokens, 'text', match[1]);
      pushMerged(tokens, 'sub', cleanSub);
      if (match[3] === '*') {
        pushMerged(tokens, 'sup', '*');
      }
    } else if (match[4] !== undefined || match[5] !== undefined) {
      // e^(...) exponential power
      const exp = match[4] ?? match[5] ?? '';
      pushMerged(tokens, 'text', 'e');
      pushMerged(tokens, 'sup', exp);
    } else if (match[6] !== undefined) {
      // (0+) or (0-)
      pushMerged(tokens, 'text', '(0');
      pushMerged(tokens, 'sup', match[6] === '-' ? '−' : '+');
      pushMerged(tokens, 'text', ')');
    } else if (match[7] !== undefined && match[8] !== undefined) {
      // Bare variable + single digit, e.g. v1/2, (v1-v2)/R3, i1, s2
      const prevChar = start > 0 ? input[start - 1] : '';
      if (prevChar && /[A-Za-z0-9_.]/.test(prevChar)) {
        pushMerged(tokens, 'text', match[0]);
      } else {
        pushMerged(tokens, 'text', match[7]);
        pushMerged(tokens, 'sub', match[8]);
      }
    } else {
      pushMerged(tokens, 'text', match[0]);
    }

    cursor = COMBINED_ENG_RE.lastIndex;
  }

  if (cursor < input.length) {
    pushMerged(tokens, 'text', input.slice(cursor));
  }

  return tokens;
}

interface EngTextProps {
  text: string;
  className?: string;
}

export const EngText: React.FC<EngTextProps> = ({ text, className }) => {
  const tokens = parseEngineeringTokens(text);
  return (
    <span className={className}>
      {tokens.map((tok, idx) => {
        if (tok.type === 'sub') {
          return (
            <sub key={idx} className="text-[0.74em] leading-none font-semibold align-sub">
              {tok.value}
            </sub>
          );
        }
        if (tok.type === 'sup') {
          return (
            <sup key={idx} className="text-[0.72em] leading-none font-semibold align-super">
              {tok.value}
            </sup>
          );
        }
        return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
      })}
    </span>
  );
};

export const EngSvgText: React.FC<{ text: string }> = ({ text }) => {
  const tokens = parseEngineeringTokens(text);
  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === 'sub') {
          return (
            <tspan key={idx} baselineShift="sub" fontSize="72%">
              {tok.value}
            </tspan>
          );
        }
        if (tok.type === 'sup') {
          return (
            <tspan key={idx} baselineShift="super" fontSize="72%">
              {tok.value}
            </tspan>
          );
        }
        return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
      })}
    </>
  );
};
