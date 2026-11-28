import type { CegCodingQuestion, CodeGradeResult, CodeTestCaseResult } from './types';
import { formatHex32 } from './curriculum';

const KNOWN_UNSIGNED_REGS = new Set([
  'MAGCON',
  'MODER',
  'OTYPER',
  'OSPEEDR',
  'PUPDR',
  'IDR',
  'ODR',
  'BSRR',
  'PR1',
  'IMR1',
  'RTSR1',
  'SR',
  'DIER',
  'CNT',
  'PSC',
  'ARR',
  'CCR1',
  'CTRL',
  'LOAD',
  'VAL',
  'BRR',
  'CALREG',
  'RGBREG',
  'GPIOA',
  'GPIOB',
  'GPIOC',
]);

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

function extractFunctionBody(
  cleanSource: string,
  functionName: string,
): { body: string; paramNames: string[] } {
  const sigRe = new RegExp(
    `\\b(?:void|int|uint32_t|int32_t|uint16_t|int16_t|uint8_t|int8_t|Bias_t|Flux_t|unsigned\\s+int|unsigned|char\\s*\\*|int\\s*\\*)\\s+${functionName}\\s*\\(([^)]*)\\)\\s*\\{`,
  );
  const match = sigRe.exec(cleanSource);
  if (!match) {
    // Allow student to submit just the function body directly
    return { body: cleanSource, paramNames: [] };
  }

  const rawParams = match[1].trim();
  const paramNames: string[] = [];
  if (rawParams && rawParams !== 'void') {
    for (const p of rawParams.split(',')) {
      const m = /([A-Za-z_][A-Za-z0-9_]*)\s*(?:\[\s*\])?\s*$/.exec(p.trim());
      if (m) paramNames.push(m[1]);
    }
  }

  const openBraceIdx = match.index + match[0].length - 1;
  let depth = 0;
  for (let i = openBraceIdx; i < cleanSource.length; i++) {
    if (cleanSource[i] === '{') depth++;
    else if (cleanSource[i] === '}') {
      depth--;
      if (depth === 0) {
        return {
          body: cleanSource.slice(openBraceIdx + 1, i),
          paramNames,
        };
      }
    }
  }
  return { body: cleanSource.slice(openBraceIdx + 1), paramNames };
}

function inferDefaultParams(functionName: string): string[] {
  switch (functionName) {
    case 'arr':
      return ['buf', 'n', 'r'];
    case 'countAbove':
      return ['buf', 'n', 'thresh'];
    case 'SetBias':
      return ['n', 'b'];
    case 'GetFlux':
      return ['n'];
    case 'SetPinMode':
      return ['pin', 'mode'];
    case 'SetPinPull':
      return ['pin', 'pull'];
    case 'SetRgbLed':
      return ['led', 'r', 'g', 'b'];
    case 'GetCalibrationOffset':
      return ['ch'];
    case 'SetCalibrationOffset':
      return ['ch', 'offset'];
    case 'toUpper':
      return ['pStr'];
    case 'NVIC_EnableBit':
      return ['irqn'];
    case 'SysTick_CalcReload':
      return ['cpuHz', 'tickHz'];
    case 'SPI_BuildGyroHeader':
      return ['isRead', 'multiByte', 'addr'];
    case 'PWM_CalcCCR':
      return ['arr', 'dutyPct'];
    default:
      return [];
  }
}

function transpileCBodyToJs(
  rawBody: string,
  extraUnsignedVars: string[],
  stringParamNames: string[],
): string {
  let code = rawBody;

  // 1. Replace C character literals ('a', '\n', '\0', '\\', '\'') with ASCII numbers
  code = code.replace(/'(\\[nrt0'\\]|[^'\\])'/g, (_m, inner: string) => {
    if (inner === '\\n') return '10';
    if (inner === '\\r') return '13';
    if (inner === '\\t') return '9';
    if (inner === '\\0') return '0';
    if (inner === "\\'") return '39';
    if (inner === '\\\\') return '92';
    return String(inner.charCodeAt(0));
  });

  // 2. Strip C integer literal suffixes like 1UL, 0xFFu, 0b111U
  code = code.replace(/\b(0x[0-9a-fA-F]+|0b[01]+|\d+)[uUlL]+\b/g, '$1');

  // 3. Collect variables declared with unsigned types so `>>` becomes `>>>`
  const unsignedVars = new Set<string>([...KNOWN_UNSIGNED_REGS, ...extraUnsignedVars]);
  const unsignedDeclRe =
    /\b(?:volatile\s+)?(?:uint32_t|uint16_t|uint8_t|unsigned\s+int|unsigned|size_t)\s+([^;]+);/g;
  let dm: RegExpExecArray | null;
  while ((dm = unsignedDeclRe.exec(code)) !== null) {
    for (const part of dm[1].split(',')) {
      const nameMatch = /^\s*\*?\s*([A-Za-z_][A-Za-z0-9_]*)/.exec(part);
      if (nameMatch) unsignedVars.add(nameMatch[1]);
    }
  }

  // 4. Support simple pointer-to-char iteration pattern:
  //    `char *p;` + `for (p = pStr; *p; ++p)` or `while (*p)` -> index cursor `__idx_<p>`
  for (const sParam of stringParamNames) {
    const ptrDeclRe = new RegExp(`\\bchar\\s*\\*\\s*([A-Za-z_][A-Za-z0-9_]*)\\s*(?:=\\s*${sParam})?\\s*;`, 'g');
    const ptrNames = new Set<string>([sParam]);
    let pm: RegExpExecArray | null;
    while ((pm = ptrDeclRe.exec(code)) !== null) {
      ptrNames.add(pm[1]);
    }
    for (const pName of ptrNames) {
      if (pName === sParam) continue;
      code = code.replace(
        new RegExp(`\\bchar\\s*\\*\\s*${pName}\\s*=\\s*${sParam}\\s*;`, 'g'),
        `let ${pName} = 0;`,
      );
      code = code.replace(
        new RegExp(`\\bchar\\s*\\*\\s*${pName}\\s*;`, 'g'),
        `let ${pName} = 0;`,
      );
      code = code.replace(new RegExp(`\\b${pName}\\s*=\\s*${sParam}\\b`, 'g'), `${pName} = 0`);
      code = code.replace(new RegExp(`\\*\\s*${pName}\\b`, 'g'), `${sParam}[${pName}]`);
    }
  }

  // 5. Preserve narrowing signed casts for sign-extension before stripping other casts
  code = code.replace(/\(\s*int8_t\s*\)\s*\(([^()]+)\)/g, '((($1) << 24) >> 24)');
  code = code.replace(/\(\s*int8_t\s*\)\s*([A-Za-z_][A-Za-z0-9_]*)/g, '((($1) << 24) >> 24)');
  code = code.replace(/\(\s*int16_t\s*\)\s*\(([^()]+)\)/g, '((($1) << 16) >> 16)');
  code = code.replace(/\(\s*int16_t\s*\)\s*([A-Za-z_][A-Za-z0-9_]*)/g, '((($1) << 16) >> 16)');
  code = code.replace(
    /\(\s*(?:const\s+|volatile\s+)?(?:uint32_t|int32_t|uint16_t|int16_t|uint8_t|int8_t|Bias_t|Flux_t|unsigned\s+int|unsigned|int|char|void)\s*\*?\s*\)/g,
    '',
  );

  // 6. Rewrite struct pointer access `->` to JS `.`
  code = code.replace(/->/g, '.');

  // 7. Convert C variable declarations into `let ...`
  //    Note: handles `for (int i = 0; ...)` as well as standalone declarations
  code = code.replace(
    /\b(?:static\s+|const\s+|volatile\s+)*(?:uint32_t|int32_t|uint16_t|int16_t|uint8_t|unsigned\s+int|unsigned|size_t|Bias_t|Flux_t|int|char|bool)\s*\*?\s+/g,
    'let ',
  );

  // 8. Unsigned right shift `>>` -> `>>>` when left operand is a known unsigned variable/register or masked expression
  for (const uv of unsignedVars) {
    const rShiftVarRe = new RegExp(`\\b(${uv}(?:\\.[A-Za-z0-9_]+)?(?:\\[[^\\]]+\\])?)\\s*>>(?!>)`, 'g');
    code = code.replace(rShiftVarRe, '$1 >>>');
  }
  code = code.replace(/\)\s*>>(?!>)/g, ') >>>');

  // 9. Inject loop iteration guard into `for (...) {`, `while (...) {`, `do {` and single-statement loops
  code = code.replace(
    /\b(for\s*\([^;]*;[^;]*;[^)]*\)|while\s*\([^)]*\))\s*\{/g,
    '$1 { if (++__cIter > 50000) throw new Error("Loop iteration limit exceeded (infinite loop?)");',
  );
  code = code.replace(
    /\b(for\s*\([^;]*;[^;]*;[^)]*\)|while\s*\([^)]*\))\s*(?!\{)([^\n;]+;)/g,
    '$1 { if (++__cIter > 50000) throw new Error("Loop iteration limit exceeded (infinite loop?)"); $2 }',
  );

  return code;
}

export function gradeCCode(studentCode: string, question: CegCodingQuestion): CodeGradeResult {
  const tests = question.cTests ?? [];
  const clean = stripComments(studentCode);
  if (!clean.trim()) {
    return {
      passed: false,
      passedCount: 0,
      totalCount: tests.length,
      compileError: 'Write your C implementation before running tests.',
      results: [],
    };
  }

  const extracted = extractFunctionBody(clean, question.functionName);
  const paramNames =
    extracted.paramNames.length > 0
      ? extracted.paramNames
      : inferDefaultParams(question.functionName);

  const stringParams =
    question.testMode === 'c-string' && paramNames.length > 0 ? [paramNames[0]] : [];

  const jsBody = transpileCBodyToJs(extracted.body, [], stringParams);
  const results: CodeTestCaseResult[] = [];

  for (const tc of tests) {
    const globals: Record<string, number> = { ...(tc.initialGlobals ?? {}) };
    const structs: Record<string, Record<string, number>> = {};
    if (tc.structGlobals) {
      for (const [sName, fields] of Object.entries(tc.structGlobals)) {
        structs[sName] = { ...fields };
      }
    }
    const enums: Record<string, number> = { ...(tc.enums ?? {}) };

    const argsCopy = (tc.args ?? []).map((a) => (Array.isArray(a) ? [...a] : a));
    let arrCopy: number[] | null = null;
    if (tc.arrayArgIndex !== undefined && Array.isArray(argsCopy[tc.arrayArgIndex])) {
      arrCopy = argsCopy[tc.arrayArgIndex] as number[];
    }
    let strArrCopy: number[] | null = null;
    if (tc.stringArgIndex !== undefined && typeof tc.args?.[tc.stringArgIndex] === 'string') {
      const s = tc.args[tc.stringArgIndex] as string;
      strArrCopy = [...Array.from(s, (ch) => ch.charCodeAt(0)), 0];
      argsCopy[tc.stringArgIndex] = strArrCopy;
    }

    const envKeys = [
      ...Object.keys(globals),
      ...Object.keys(structs),
      ...Object.keys(enums),
    ];

    const wrappedSource = `
      "use strict";
      let __cIter = 0;
      const window = undefined, document = undefined, globalThis = undefined, localStorage = undefined, fetch = undefined;
      ${Object.entries(enums)
        .map(([k, v]) => `const ${k} = ${v};`)
        .join('\n')}
      ${Object.entries(globals)
        .map(([k, v]) => `let ${k} = ${v >>> 0};`)
        .join('\n')}
      ${Object.entries(structs)
        .map(([k, v]) => `let ${k} = ${JSON.stringify(v)};`)
        .join('\n')}
      function __studentFn(${paramNames.join(', ')}) {
        ${jsBody}
      }
      const __ret = __studentFn(...__args);
      return {
        ret: __ret,
        globals: { ${Object.keys(globals)
          .map((k) => `${k}: (${k} >>> 0)`)
          .join(', ')} },
        structs: { ${Object.keys(structs)
          .map((k) => `${k}: Object.fromEntries(Object.entries(${k}).map(([fk, fv]) => [fk, (fv >>> 0)]))`)
          .join(', ')} },
      };
    `;

    let fn: (args: unknown[]) => {
      ret: unknown;
      globals: Record<string, number>;
      structs: Record<string, Record<string, number>>;
    };
    try {
      fn = new Function('__args', wrappedSource) as typeof fn;
    } catch (err) {
      return {
        passed: false,
        passedCount: 0,
        totalCount: tests.length,
        compileError: `Syntax error while parsing C code: ${err instanceof Error ? err.message : String(err)}`,
        results: [],
      };
    }

    let execOut: ReturnType<typeof fn>;
    try {
      execOut = fn(argsCopy);
    } catch (err) {
      return {
        passed: false,
        passedCount: results.filter((r) => r.passed).length,
        totalCount: tests.length,
        compileError: `Runtime error on "${tc.name}": ${err instanceof Error ? err.message : String(err)}`,
        results,
      };
    }

    let ok = true;
    const expectedParts: string[] = [];
    const actualParts: string[] = [];
    const diagnostics: string[] = [];

    if (tc.expectedReturn !== undefined) {
      const actRet = Number(execOut.ret);
      expectedParts.push(`return=${tc.expectedReturn}`);
      actualParts.push(`return=${Number.isFinite(actRet) ? actRet : String(execOut.ret)}`);
      if (!Number.isFinite(actRet) || actRet !== tc.expectedReturn) ok = false;
    }

    if (tc.expectedGlobals) {
      for (const [gName, expVal] of Object.entries(tc.expectedGlobals)) {
        const expU = expVal >>> 0;
        const actU = (execOut.globals[gName] ?? 0) >>> 0;
        expectedParts.push(`${gName}=${formatHex32(expU)}`);
        actualParts.push(`${gName}=${formatHex32(actU)}`);
        if (actU !== expU) ok = false;
      }
    }

    if (tc.expectedStructGlobals) {
      for (const [sName, fields] of Object.entries(tc.expectedStructGlobals)) {
        for (const [fName, expVal] of Object.entries(fields)) {
          const expU = expVal >>> 0;
          const actU = (execOut.structs[sName]?.[fName] ?? 0) >>> 0;
          expectedParts.push(`${sName}->${fName}=${formatHex32(expU)}`);
          actualParts.push(`${sName}->${fName}=${formatHex32(actU)}`);
          if (actU !== expU) ok = false;
        }
      }
    }

    if (tc.preserveMasks) {
      for (const pm of tc.preserveMasks) {
        let initVal = 0;
        let actVal = 0;
        if (pm.globalName) {
          initVal = (globals[pm.globalName] ?? 0) >>> 0;
          actVal = (execOut.globals[pm.globalName] ?? 0) >>> 0;
        } else if (pm.structName && pm.fieldName) {
          initVal = (structs[pm.structName]?.[pm.fieldName] ?? 0) >>> 0;
          actVal = (execOut.structs[pm.structName]?.[pm.fieldName] ?? 0) >>> 0;
        }
        const m = pm.mask >>> 0;
        if ((actVal & m) !== (initVal & m)) {
          ok = false;
          diagnostics.push(
            `${pm.label} bits were modified! Always clear only your target field with &= ~(mask << shift) and mask negative inputs with (val & mask).`,
          );
        }
      }
    }

    if (tc.expectedArray && arrCopy) {
      expectedParts.push(`[${tc.expectedArray.join(', ')}]`);
      actualParts.push(`[${arrCopy.join(', ')}]`);
      if (
        arrCopy.length !== tc.expectedArray.length ||
        arrCopy.some((v, i) => v !== tc.expectedArray![i])
      ) {
        ok = false;
      }
    }

    if (tc.expectedString !== undefined && strArrCopy) {
      const nulIdx = strArrCopy.indexOf(0);
      const slice = nulIdx >= 0 ? strArrCopy.slice(0, nulIdx) : strArrCopy;
      const actStr = String.fromCharCode(...slice);
      expectedParts.push(`"${tc.expectedString}"`);
      actualParts.push(`"${actStr}"${nulIdx < 0 ? ' (missing NUL!)' : ''}`);
      if (actStr !== tc.expectedString || nulIdx !== tc.expectedString.length) {
        ok = false;
      }
    }

    // Avoid unused warning while documenting scoped symbols
    void envKeys;

    results.push({
      name: tc.name,
      passed: ok,
      expected: expectedParts.join(', '),
      actual: actualParts.join(', '),
      diagnostic: diagnostics.length > 0 ? diagnostics.join(' ') : undefined,
    });
  }

  const passedCount = results.filter((r) => r.passed).length;
  return {
    passed: passedCount === results.length,
    passedCount,
    totalCount: results.length,
    results,
  };
}
