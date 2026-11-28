import type {
  ArmFlags,
  ArmGraderTestCase,
  ArmSimOptions,
  ArmSimResult,
  ArmTraceStep,
  CodeGradeResult,
  CodeTestCaseResult,
} from './types';
import { formatHex32 } from './curriculum';

const HALT_LR_SENTINEL = 0xfffffffe;
const DEFAULT_SP = 0x20000400;
const BASE_CODE_ADDR = 0x08000000;

const CALLEE_SAVED_SENTINELS: Record<string, number> = {
  R4: 0xcafe0004,
  R5: 0xcafe0005,
  R6: 0xcafe0006,
  R7: 0xcafe0007,
  R8: 0xcafe0008,
  R9: 0xcafe0009,
  R10: 0xcafe000a,
  R11: 0xcafe000b,
};

type CondCode =
  | 'AL'
  | 'EQ'
  | 'NE'
  | 'CS'
  | 'HS'
  | 'CC'
  | 'LO'
  | 'MI'
  | 'PL'
  | 'VS'
  | 'VC'
  | 'HI'
  | 'LS'
  | 'GE'
  | 'LT'
  | 'GT'
  | 'LE';

const VALID_CONDS = new Set<CondCode>([
  'AL',
  'EQ',
  'NE',
  'CS',
  'HS',
  'CC',
  'LO',
  'MI',
  'PL',
  'VS',
  'VC',
  'HI',
  'LS',
  'GE',
  'LT',
  'GT',
  'LE',
]);

const OPPOSITE_COND: Record<CondCode, CondCode | null> = {
  AL: null,
  EQ: 'NE',
  NE: 'EQ',
  CS: 'CC',
  HS: 'LO',
  CC: 'CS',
  LO: 'HS',
  MI: 'PL',
  PL: 'MI',
  VS: 'VC',
  VC: 'VS',
  HI: 'LS',
  LS: 'HI',
  GE: 'LT',
  LT: 'GE',
  GT: 'LE',
  LE: 'GT',
};

function normalizeRegName(tok: string): string | null {
  const u = tok.trim().toUpperCase();
  if (u === 'SP') return 'R13';
  if (u === 'LR') return 'R14';
  if (u === 'PC') return 'R15';
  const m = /^R(\d{1,2})$/.exec(u);
  if (!m) return null;
  const idx = Number(m[1]);
  if (idx < 0 || idx > 15) return null;
  return `R${idx}`;
}

function regNum(name: string): number {
  const norm = normalizeRegName(name);
  if (!norm) return -1;
  return Number(norm.slice(1));
}

function stripArmComment(line: string): string {
  // Strip C++ // comments, assembly ; or @ comments, and # comments only when at start of line/after whitespace with non-immediate text?
  // Note: in ARM, `#12` is immediate! So only `;`, `@`, `//` start comments.
  let inQuote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === inQuote && line[i - 1] !== '\\') inQuote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inQuote = ch;
      continue;
    }
    if (ch === ';' || ch === '@') {
      return line.slice(0, i);
    }
    if (ch === '/' && line[i + 1] === '/') {
      return line.slice(0, i);
    }
  }
  return line;
}

function splitOperands(rest: string): string[] {
  const ops: string[] = [];
  let cur = '';
  let bracketDepth = 0;
  let braceDepth = 0;
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);

    if (ch === ',' && bracketDepth === 0 && braceDepth === 0) {
      if (cur.trim()) ops.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) ops.push(cur.trim());
  return ops;
}

function parseImmediate(tok: string): number | null {
  let s = tok.trim();
  if (s.startsWith('#')) s = s.slice(1).trim();
  if (!s) return null;
  // Support simple bitshift expression inside #(...), e.g., #(1 << 5)
  const shiftMatch = /^\(?\s*(0x[0-9a-f]+|0b[01]+|\d+)\s*<<\s*(\d+)\s*\)?$/i.exec(s);
  if (shiftMatch) {
    const base = parseImmediate(shiftMatch[1]);
    const sh = Number(shiftMatch[2]);
    if (base !== null && Number.isFinite(sh)) {
      return (base << sh) | 0;
    }
  }
  if (/^'.'$/.test(s)) {
    return s.charCodeAt(1);
  }
  const neg = s.startsWith('-');
  const body = neg ? s.slice(1).trim() : s;
  let val: number;
  if (/^0x[0-9a-f]+$/i.test(body)) {
    val = parseInt(body.slice(2), 16);
  } else if (/^0b[01]+$/i.test(body)) {
    val = parseInt(body.slice(2), 2);
  } else if (/^\d+$/.test(body)) {
    val = parseInt(body, 10);
  } else {
    return null;
  }
  if (!Number.isFinite(val)) return null;
  return (neg ? -val : val) | 0;
}

function parseRegList(tok: string): string[] | null {
  const trimmed = tok.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  const inner = trimmed.slice(1, -1).trim();
  if (!inner) return null;
  const regs = new Set<number>();
  for (const part of inner.split(',')) {
    const p = part.trim();
    if (!p) continue;
    const range = /^([a-zA-Z0-9]+)\s*-\s*([a-zA-Z0-9]+)$/.exec(p);
    if (range) {
      const a = regNum(range[1]);
      const b = regNum(range[2]);
      if (a < 0 || b < 0 || a > b) return null;
      for (let i = a; i <= b; i++) regs.add(i);
    } else {
      const r = regNum(p);
      if (r < 0) return null;
      regs.add(r);
    }
  }
  return Array.from(regs)
    .sort((a, b) => a - b)
    .map((n) => `R${n}`);
}

function evalCond(cond: CondCode, flags: ArmFlags): boolean {
  switch (cond) {
    case 'AL':
      return true;
    case 'EQ':
      return flags.Z === 1;
    case 'NE':
      return flags.Z === 0;
    case 'CS':
    case 'HS':
      return flags.C === 1;
    case 'CC':
    case 'LO':
      return flags.C === 0;
    case 'MI':
      return flags.N === 1;
    case 'PL':
      return flags.N === 0;
    case 'VS':
      return flags.V === 1;
    case 'VC':
      return flags.V === 0;
    case 'HI':
      return flags.C === 1 && flags.Z === 0;
    case 'LS':
      return flags.C === 0 || flags.Z === 1;
    case 'GE':
      return flags.N === flags.V;
    case 'LT':
      return flags.N !== flags.V;
    case 'GT':
      return flags.Z === 0 && flags.N === flags.V;
    case 'LE':
      return flags.Z === 1 || flags.N !== flags.V;
  }
}

function condMatchesOpposite(a: CondCode, b: CondCode): boolean {
  if (a === b) return false;
  const opp = OPPOSITE_COND[a];
  if (opp === b) return true;
  // Normalize CS/HS and CC/LO aliases
  const norm = (c: CondCode) => (c === 'HS' ? 'CS' : c === 'LO' ? 'CC' : c);
  return OPPOSITE_COND[norm(a)] === norm(b);
}

interface ParsedInstr {
  lineNumber: number;
  raw: string;
  op: string;
  cond: CondCode;
  setFlags: boolean;
  operands: string[];
  hasExplicitCond: boolean;
}

const KNOWN_BASE_OPS = [
  'LDRSB',
  'LDRSH',
  'LDRB',
  'LDRH',
  'STRB',
  'STRH',
  'STMIA',
  'STMIB',
  'STMDA',
  'STMDB',
  'STMFD',
  'STMEA',
  'LDMIA',
  'LDMIB',
  'LDMDA',
  'LDMDB',
  'LDMFD',
  'LDMEA',
  'PUSH',
  'POP',
  'MOVW',
  'MOVT',
  'SXTB',
  'SXTH',
  'UXTB',
  'UXTH',
  'REV16',
  'REV',
  'SSAT',
  'USAT',
  'ADDS',
  'SUBS',
  'ADCS',
  'SBCS',
  'RSBS',
  'MULS',
  'ANDS',
  'ORRS',
  'EORS',
  'BICS',
  'MOVS',
  'MVNS',
  'LSLS',
  'LSRS',
  'ASRS',
  'RORS',
  'NEGS',
  'ADD',
  'ADC',
  'SUB',
  'SBC',
  'RSB',
  'MUL',
  'AND',
  'ORR',
  'EOR',
  'BIC',
  'MOV',
  'MVN',
  'LSL',
  'LSR',
  'ASR',
  'ROR',
  'NEG',
  'CMP',
  'CMN',
  'TST',
  'TEQ',
  'LDR',
  'STR',
  'BX',
  'BL',
  'NOP',
  'B',
];

function parseMnemonic(mnemonicRaw: string): {
  op: string;
  cond: CondCode;
  setFlags: boolean;
  hasExplicitCond: boolean;
  itPattern?: string;
} | null {
  const m = mnemonicRaw.trim().toUpperCase().replace(/\.[WN]$/, '');
  if (/^IT[TE]{0,3}$/.test(m)) {
    return { op: 'IT', cond: 'AL', setFlags: false, hasExplicitCond: false, itPattern: m.slice(1) };
  }

  // Exact match first (handles ADDS, SUBS, LDRB, etc. without false-matching conds)
  for (const base of KNOWN_BASE_OPS) {
    if (m === base) {
      const setFlags = base.endsWith('S') && !['LSLS', 'LSRS', 'ASRS', 'RORS'].includes(base)
        ? true
        : ['LSLS', 'LSRS', 'ASRS', 'RORS'].includes(base);
      const cleanBase =
        setFlags && base.length > 3 ? base.slice(0, -1) : base;
      if (['CMP', 'CMN', 'TST', 'TEQ'].includes(base)) {
        return { op: base, cond: 'AL', setFlags: true, hasExplicitCond: false };
      }
      return { op: cleanBase, cond: 'AL', setFlags, hasExplicitCond: false };
    }
  }

  // Check <base><cond> or <base>S<cond>
  for (const cond of VALID_CONDS) {
    if (cond === 'AL') continue;
    if (m.endsWith(cond)) {
      const stem = m.slice(0, -2);
      for (const base of KNOWN_BASE_OPS) {
        if (stem === base) {
          const setFlags =
            ['CMP', 'CMN', 'TST', 'TEQ'].includes(base) ||
            (base.endsWith('S') && base.length > 3);
          const cleanBase =
            base.endsWith('S') && base.length > 3 ? base.slice(0, -1) : base;
          return { op: cleanBase, cond, setFlags, hasExplicitCond: true };
        }
      }
    }
  }

  return null;
}

function readByte(mem: Record<number, number>, addr: number): number {
  return (mem[addr >>> 0] ?? 0) & 0xff;
}

function writeByte(mem: Record<number, number>, addr: number, val: number): void {
  mem[addr >>> 0] = val & 0xff;
}

function readHalf(mem: Record<number, number>, addr: number, endian: 'little' | 'big'): number {
  const b0 = readByte(mem, addr);
  const b1 = readByte(mem, addr + 1);
  return endian === 'little' ? (b0 | (b1 << 8)) & 0xffff : ((b0 << 8) | b1) & 0xffff;
}

function writeHalf(mem: Record<number, number>, addr: number, val: number, endian: 'little' | 'big'): void {
  if (endian === 'little') {
    writeByte(mem, addr, val & 0xff);
    writeByte(mem, addr + 1, (val >> 8) & 0xff);
  } else {
    writeByte(mem, addr, (val >> 8) & 0xff);
    writeByte(mem, addr + 1, val & 0xff);
  }
}

function readWord(mem: Record<number, number>, addr: number, endian: 'little' | 'big'): number {
  const b0 = readByte(mem, addr);
  const b1 = readByte(mem, addr + 1);
  const b2 = readByte(mem, addr + 2);
  const b3 = readByte(mem, addr + 3);
  return endian === 'little'
    ? (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0
    : ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
}

function writeWord(mem: Record<number, number>, addr: number, val: number, endian: 'little' | 'big'): void {
  const u = val >>> 0;
  if (endian === 'little') {
    writeByte(mem, addr, u & 0xff);
    writeByte(mem, addr + 1, (u >>> 8) & 0xff);
    writeByte(mem, addr + 2, (u >>> 16) & 0xff);
    writeByte(mem, addr + 3, (u >>> 24) & 0xff);
  } else {
    writeByte(mem, addr, (u >>> 24) & 0xff);
    writeByte(mem, addr + 1, (u >>> 16) & 0xff);
    writeByte(mem, addr + 2, (u >>> 8) & 0xff);
    writeByte(mem, addr + 3, u & 0xff);
  }
}

function evalShiftedOperand(
  toks: string[],
  regs: Record<string, number>,
  flags: ArmFlags,
): { value: number; shifterCarry: 0 | 1 | null } | null {
  if (toks.length === 0) return null;
  const first = toks[0].trim();
  if (first.startsWith('#') || /^-?(0x|0b|\d)/i.test(first)) {
    const imm = parseImmediate(first);
    if (imm === null) return null;
    return { value: imm >>> 0, shifterCarry: null };
  }

  const rName = normalizeRegName(first);
  if (!rName) return null;
  const baseVal = (regs[rName] ?? 0) >>> 0;
  if (toks.length === 1) {
    return { value: baseVal, shifterCarry: null };
  }

  // Handle shift suffix like `LSL #2` or `ASR R3`
  const shiftTok = toks[1].trim().toUpperCase();
  const parts = shiftTok.split(/\s+/);
  const shiftOp = parts[0];
  let shiftAmt = 0;
  if (parts.length >= 2) {
    const imm = parseImmediate(parts.slice(1).join(' '));
    if (imm !== null) shiftAmt = imm;
    else {
      const sr = normalizeRegName(parts[1]);
      if (!sr) return null;
      shiftAmt = (regs[sr] ?? 0) & 0xff;
    }
  } else {
    return null;
  }

  if (shiftAmt === 0) {
    return { value: baseVal, shifterCarry: flags.C };
  }

  switch (shiftOp) {
    case 'LSL': {
      if (shiftAmt >= 32) {
        const carry = shiftAmt === 32 ? ((baseVal & 1) as 0 | 1) : 0;
        return { value: 0, shifterCarry: carry };
      }
      const carry = ((baseVal >>> (32 - shiftAmt)) & 1) as 0 | 1;
      return { value: (baseVal << shiftAmt) >>> 0, shifterCarry: carry };
    }
    case 'LSR': {
      if (shiftAmt >= 32) {
        const carry = shiftAmt === 32 ? (((baseVal >>> 31) & 1) as 0 | 1) : 0;
        return { value: 0, shifterCarry: carry };
      }
      const carry = ((baseVal >>> (shiftAmt - 1)) & 1) as 0 | 1;
      return { value: (baseVal >>> shiftAmt) >>> 0, shifterCarry: carry };
    }
    case 'ASR': {
      const sVal = baseVal | 0;
      if (shiftAmt >= 32) {
        const sign = sVal < 0 ? 1 : 0;
        return { value: sign ? 0xffffffff : 0, shifterCarry: sign as 0 | 1 };
      }
      const carry = ((sVal >> (shiftAmt - 1)) & 1) as 0 | 1;
      return { value: (sVal >> shiftAmt) >>> 0, shifterCarry: carry };
    }
    case 'ROR': {
      const rot = shiftAmt % 32;
      if (rot === 0) {
        return { value: baseVal, shifterCarry: ((baseVal >>> 31) & 1) as 0 | 1 };
      }
      const out = ((baseVal >>> rot) | (baseVal << (32 - rot))) >>> 0;
      return { value: out, shifterCarry: ((out >>> 31) & 1) as 0 | 1 };
    }
    default:
      return null;
  }
}

export function simulateArmCode(code: string, options: ArmSimOptions = {}): ArmSimResult {
  const endian: 'little' | 'big' = options.endianness ?? 'little';
  const maxSteps = options.maxSteps ?? 1500;

  const regs: Record<string, number> = {};
  for (let i = 0; i <= 15; i++) regs[`R${i}`] = 0;
  regs.R13 = (options.initialSp ?? DEFAULT_SP) >>> 0;
  regs.R14 = HALT_LR_SENTINEL;
  regs.R15 = BASE_CODE_ADDR;

  if (options.initialRegs) {
    for (const [k, v] of Object.entries(options.initialRegs)) {
      const norm = normalizeRegName(k);
      if (norm) regs[norm] = v >>> 0;
    }
  }

  const flags: ArmFlags = {
    N: options.initialFlags?.N ?? 0,
    Z: options.initialFlags?.Z ?? 0,
    C: options.initialFlags?.C ?? 0,
    V: options.initialFlags?.V ?? 0,
  };

  const memory: Record<number, number> = {};
  if (options.initialWords) {
    for (const [addrStr, wordVal] of Object.entries(options.initialWords)) {
      const addr = Number(addrStr) >>> 0;
      writeWord(memory, addr, wordVal >>> 0, endian);
    }
  }
  if (options.initialMemory) {
    for (const [addrStr, byteVal] of Object.entries(options.initialMemory)) {
      memory[Number(addrStr) >>> 0] = byteVal & 0xff;
    }
  }

  const lines = code.split(/\r?\n/);
  const labels = new Map<string, number>();
  const instrs: Array<ParsedInstr & { itPattern?: string }> = [];

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    let text = stripArmComment(lines[lineIdx]).trim();
    if (!text) continue;

    // Strip leading assembler directives we don't execute
    if (
      /^\.(global|globl|text|data|syntax|thumb|thumb_func|align|balign|type|size|equ|section)\b/i.test(
        text,
      )
    ) {
      continue;
    }

    // Handle one or more labels before an instruction on the same line
    while (true) {
      const lblMatch = /^([A-Za-z_.$][A-Za-z0-9_.$]*):\s*(.*)$/.exec(text);
      if (!lblMatch) break;
      labels.set(lblMatch[1].toUpperCase(), instrs.length);
      text = lblMatch[2].trim();
      if (!text) break;
    }
    if (!text) continue;

    const spaceIdx = text.search(/\s/);
    const mnemonicTok = spaceIdx < 0 ? text : text.slice(0, spaceIdx);
    const rest = spaceIdx < 0 ? '' : text.slice(spaceIdx + 1).trim();

    const parsedMnem = parseMnemonic(mnemonicTok);
    if (!parsedMnem) {
      return {
        ok: false,
        error: `Line ${lineIdx + 1}: Unknown ARM T32 instruction "${mnemonicTok}"`,
        regs,
        flags,
        memory,
        steps: [],
        haltedReason: 'error',
        stepCount: 0,
      };
    }

    instrs.push({
      lineNumber: lineIdx + 1,
      raw: lines[lineIdx].trim(),
      op: parsedMnem.op,
      cond: parsedMnem.cond,
      setFlags: parsedMnem.setFlags,
      hasExplicitCond: parsedMnem.hasExplicitCond,
      itPattern: parsedMnem.itPattern,
      operands: rest ? splitOperands(rest) : [],
    });
  }

  let idx = 0;
  if (options.entryLabel) {
    const entry = labels.get(options.entryLabel.toUpperCase());
    if (entry !== undefined) idx = entry;
  }

  const steps: ArmTraceStep[] = [];
  const itQueue: Array<{ cond: CondCode; baseCond: CondCode; isThen: boolean }> = [];
  let haltedReason: ArmSimResult['haltedReason'] = 'end';

  while (idx >= 0 && idx < instrs.length) {
    if (steps.length >= maxSteps) {
      haltedReason = 'max-steps';
      return {
        ok: false,
        error: `Execution exceeded ${maxSteps} steps (possible infinite loop).`,
        regs,
        flags,
        memory,
        steps,
        haltedReason,
        stepCount: steps.length,
      };
    }

    const ins = instrs[idx];
    const prevRegs = { ...regs };
    let nextIdx = idx + 1;
    let memWrite: ArmTraceStep['memWrite'];
    let note: string | undefined;

    regs.R15 = (BASE_CODE_ADDR + idx * 4) >>> 0;

    // Handle IT block declaration
    if (ins.op === 'IT') {
      const baseCondRaw = (ins.operands[0] ?? '').trim().toUpperCase() as CondCode;
      if (!VALID_CONDS.has(baseCondRaw) || baseCondRaw === 'AL') {
        return {
          ok: false,
          error: `Line ${ins.lineNumber}: Invalid IT condition "${ins.operands[0] ?? ''}"`,
          regs,
          flags,
          memory,
          steps,
          haltedReason: 'error',
          stepCount: steps.length,
        };
      }
      const opp = OPPOSITE_COND[baseCondRaw];
      if (!opp && (ins.itPattern ?? '').includes('E')) {
        return {
          ok: false,
          error: `Line ${ins.lineNumber}: Condition ${baseCondRaw} has no opposite for Else (E) in IT block.`,
          regs,
          flags,
          memory,
          steps,
          haltedReason: 'error',
          stepCount: steps.length,
        };
      }
      itQueue.length = 0;
      const pattern = ins.itPattern || 'T';
      for (const ch of pattern) {
        itQueue.push({
          cond: ch === 'T' ? baseCondRaw : (opp ?? baseCondRaw),
          baseCond: baseCondRaw,
          isThen: ch === 'T',
        });
      }
      steps.push({
        stepIndex: steps.length,
        lineNumber: ins.lineNumber,
        pc: regs.R15,
        instruction: ins.raw,
        regs: { ...regs },
        flags: { ...flags },
        changedRegs: [],
        note: `IT block (${pattern}) with base condition ${baseCondRaw}`,
      });
      idx = nextIdx;
      continue;
    }

    // Check active IT slot
    let shouldExecute = true;
    if (itQueue.length > 0) {
      const slot = itQueue.shift()!;
      if (!ins.hasExplicitCond) {
        return {
          ok: false,
          error: `Line ${ins.lineNumber}: Instruction inside IT block must carry condition suffix ${slot.cond}.`,
          regs,
          flags,
          memory,
          steps,
          haltedReason: 'error',
          stepCount: steps.length,
        };
      }
      if (slot.isThen) {
        const normSlot = slot.cond === 'HS' ? 'CS' : slot.cond === 'LO' ? 'CC' : slot.cond;
        const normIns = ins.cond === 'HS' ? 'CS' : ins.cond === 'LO' ? 'CC' : ins.cond;
        if (normIns !== normSlot) {
          return {
            ok: false,
            error: `Line ${ins.lineNumber}: Expected condition ${slot.cond} (Then slot), found ${ins.cond}.`,
            regs,
            flags,
            memory,
            steps,
            haltedReason: 'error',
            stepCount: steps.length,
          };
        }
      } else if (!condMatchesOpposite(slot.baseCond, ins.cond)) {
        return {
          ok: false,
          error: `Line ${ins.lineNumber}: Expected opposite of ${slot.baseCond} (Else slot), found ${ins.cond}.`,
          regs,
          flags,
          memory,
          steps,
          haltedReason: 'error',
          stepCount: steps.length,
        };
      }
      shouldExecute = evalCond(slot.cond, flags);
    } else if (ins.hasExplicitCond) {
      shouldExecute = evalCond(ins.cond, flags);
    }

    if (!shouldExecute) {
      note = `Skipped (${ins.cond} false)`;
      steps.push({
        stepIndex: steps.length,
        lineNumber: ins.lineNumber,
        pc: regs.R15,
        instruction: ins.raw,
        regs: { ...regs },
        flags: { ...flags },
        changedRegs: [],
        note,
      });
      idx = nextIdx;
      continue;
    }

    const op = ins.op;
    const ops = ins.operands;

    const updateNZ = (res: number) => {
      const u = res >>> 0;
      flags.N = ((u >>> 31) & 1) as 0 | 1;
      flags.Z = u === 0 ? 1 : 0;
    };

    const fail = (msg: string): ArmSimResult => ({
      ok: false,
      error: `Line ${ins.lineNumber}: ${msg}`,
      regs,
      flags,
      memory,
      steps,
      haltedReason: 'error',
      stepCount: steps.length,
    });

    if (op === 'NOP') {
      // no-op
    } else if (op === 'B') {
      const targetLbl = (ops[0] ?? '').trim().toUpperCase();
      const targetIdx = labels.get(targetLbl);
      if (targetIdx === undefined) return fail(`Undefined branch label "${ops[0] ?? ''}"`);
      nextIdx = targetIdx;
    } else if (op === 'BL') {
      const targetLbl = (ops[0] ?? '').trim().toUpperCase();
      const targetIdx = labels.get(targetLbl);
      if (targetIdx === undefined) return fail(`Undefined branch label "${ops[0] ?? ''}"`);
      // Store sentinel return index encoded relative to BASE_CODE_ADDR
      regs.R14 = (BASE_CODE_ADDR + (idx + 1) * 4) >>> 0;
      nextIdx = targetIdx;
    } else if (op === 'BX') {
      const r = normalizeRegName(ops[0] ?? '');
      if (!r) return fail(`Invalid BX operand "${ops[0] ?? ''}"`);
      const addr = regs[r] >>> 0;
      if (addr === HALT_LR_SENTINEL) {
        haltedReason = 'bx-lr';
        steps.push({
          stepIndex: steps.length,
          lineNumber: ins.lineNumber,
          pc: regs.R15,
          instruction: ins.raw,
          regs: { ...regs },
          flags: { ...flags },
          changedRegs: [],
          note: 'Returned via BX LR',
        });
        break;
      }
      if (addr >= BASE_CODE_ADDR && (addr - BASE_CODE_ADDR) % 4 === 0) {
        nextIdx = (addr - BASE_CODE_ADDR) / 4;
      } else {
        return fail(`BX target ${formatHex32(addr)} is outside simulated code range`);
      }
    } else if (op === 'MOV' || op === 'MVN' || op === 'MOVW' || op === 'MOVT') {
      const rd = normalizeRegName(ops[0] ?? '');
      if (!rd) return fail(`Invalid destination register "${ops[0] ?? ''}"`);
      const src = evalShiftedOperand(ops.slice(1), regs, flags);
      if (!src) return fail(`Invalid operand "${ops.slice(1).join(', ')}"`);
      let res = src.value >>> 0;
      if (op === 'MVN') res = (~res) >>> 0;
      if (op === 'MOVW') res = res & 0xffff;
      if (op === 'MOVT') res = ((regs[rd] & 0xffff) | ((res & 0xffff) << 16)) >>> 0;
      regs[rd] = res;
      if (ins.setFlags) {
        updateNZ(res);
        if (src.shifterCarry !== null) flags.C = src.shifterCarry;
      }
    } else if (op === 'SXTB' || op === 'SXTH' || op === 'UXTB' || op === 'UXTH') {
      const rd = normalizeRegName(ops[0] ?? '');
      const rm = normalizeRegName(ops[1] ?? ops[0] ?? '');
      if (!rd || !rm) return fail('Invalid register for sign/zero extend');
      const v = regs[rm] >>> 0;
      if (op === 'SXTB') regs[rd] = ((v << 24) >> 24) >>> 0;
      else if (op === 'SXTH') regs[rd] = ((v << 16) >> 16) >>> 0;
      else if (op === 'UXTB') regs[rd] = v & 0xff;
      else regs[rd] = v & 0xffff;
    } else if (op === 'REV' || op === 'REV16') {
      const rd = normalizeRegName(ops[0] ?? '');
      const rm = normalizeRegName(ops[1] ?? '');
      if (!rd || !rm) return fail('Invalid register for REV');
      const v = regs[rm] >>> 0;
      if (op === 'REV') {
        regs[rd] =
          (((v & 0xff) << 24) |
            ((v & 0xff00) << 8) |
            ((v >>> 8) & 0xff00) |
            ((v >>> 24) & 0xff)) >>>
          0;
      } else {
        regs[rd] =
          ((((v >> 8) & 0xff) | ((v & 0xff) << 8)) |
            ((((v >> 24) & 0xff) << 16) | (((v >> 16) & 0xff) << 24))) >>>
          0;
      }
    } else if (['LSL', 'LSR', 'ASR', 'ROR'].includes(op)) {
      const rd = normalizeRegName(ops[0] ?? '');
      if (!rd) return fail('Invalid destination register');
      const has3 = ops.length >= 3;
      const rn = has3 ? normalizeRegName(ops[1] ?? '') : rd;
      if (!rn) return fail('Invalid source register');
      const shOp = evalShiftedOperand(has3 ? ops.slice(2) : ops.slice(1), regs, flags);
      if (!shOp) return fail('Invalid shift amount');
      const shifted = evalShiftedOperand([rn, `${op} #${shOp.value & 0xff}`], regs, flags);
      if (!shifted) return fail('Shift failed');
      regs[rd] = shifted.value >>> 0;
      if (ins.setFlags) {
        updateNZ(regs[rd]);
        if (shifted.shifterCarry !== null) flags.C = shifted.shifterCarry;
      }
    } else if (op === 'ADD' || op === 'ADC' || op === 'SUB' || op === 'SBC' || op === 'RSB' || op === 'NEG') {
      const rd = normalizeRegName(ops[0] ?? '');
      if (!rd) return fail('Invalid destination register');
      let rnVal: number;
      let op2Toks: string[];
      if (op === 'NEG') {
        const rm = normalizeRegName(ops[1] ?? '');
        if (!rm) return fail('Invalid source register for NEG');
        rnVal = 0;
        op2Toks = [rm];
      } else if (ops.length >= 3 && normalizeRegName(ops[1] ?? '')) {
        const rn = normalizeRegName(ops[1] ?? '')!;
        rnVal = regs[rn] >>> 0;
        op2Toks = ops.slice(2);
      } else {
        rnVal = regs[rd] >>> 0;
        op2Toks = ops.slice(1);
      }
      const op2 = evalShiftedOperand(op2Toks, regs, flags);
      if (!op2) return fail(`Invalid operand "${op2Toks.join(', ')}"`);
      const a = rnVal >>> 0;
      const b = op2.value >>> 0;

      if (op === 'ADD' || op === 'ADC') {
        const carryIn = op === 'ADC' ? flags.C : 0;
        const sum64 = a + b + carryIn;
        const res = sum64 >>> 0;
        regs[rd] = res;
        if (ins.setFlags) {
          updateNZ(res);
          flags.C = sum64 > 0xffffffff ? 1 : 0;
          flags.V = ((~(a ^ b) & (a ^ res) & 0x80000000) !== 0 ? 1 : 0) as 0 | 1;
        }
      } else {
        // SUB / SBC / RSB / NEG
        const lhs = op === 'RSB' || op === 'NEG' ? b : a;
        const rhs = op === 'RSB' || op === 'NEG' ? a : b;
        const borrowIn = op === 'SBC' ? (1 - flags.C) : 0;
        const diff = lhs - rhs - borrowIn;
        const res = diff >>> 0;
        regs[rd] = res;
        if (ins.setFlags) {
          updateNZ(res);
          flags.C = lhs >= rhs + borrowIn ? 1 : 0;
          flags.V = (((lhs ^ rhs) & (lhs ^ res) & 0x80000000) !== 0 ? 1 : 0) as 0 | 1;
        }
      }
    } else if (op === 'MUL') {
      const rd = normalizeRegName(ops[0] ?? '');
      if (!rd) return fail('Invalid destination register for MUL');
      const rn = ops.length >= 3 ? normalizeRegName(ops[1] ?? '') : rd;
      const rm = ops.length >= 3 ? normalizeRegName(ops[2] ?? '') : normalizeRegName(ops[1] ?? '');
      if (!rn || !rm) return fail('Invalid source register for MUL');
      const res = Math.imul(regs[rn] | 0, regs[rm] | 0) >>> 0;
      regs[rd] = res;
      if (ins.setFlags) updateNZ(res);
    } else if (op === 'SSAT' || op === 'USAT') {
      const rd = normalizeRegName(ops[0] ?? '');
      const width = parseImmediate(ops[1] ?? '');
      const src = evalShiftedOperand(ops.slice(2), regs, flags);
      if (!rd || width === null || !src) return fail('Invalid operands for SSAT/USAT');
      const val = src.value | 0;
      if (op === 'SSAT') {
        const min = -(1 << (width - 1));
        const max = (1 << (width - 1)) - 1;
        regs[rd] = Math.max(min, Math.min(max, val)) >>> 0;
      } else {
        const max = (1 << width) - 1;
        regs[rd] = Math.max(0, Math.min(max, val)) >>> 0;
      }
    } else if (op === 'AND' || op === 'ORR' || op === 'EOR' || op === 'BIC') {
      const rd = normalizeRegName(ops[0] ?? '');
      if (!rd) return fail('Invalid destination register');
      const hasRn = ops.length >= 3 && normalizeRegName(ops[1] ?? '') !== null;
      const rn = hasRn ? normalizeRegName(ops[1] ?? '')! : rd;
      const op2 = evalShiftedOperand(hasRn ? ops.slice(2) : ops.slice(1), regs, flags);
      if (!op2) return fail('Invalid operand for bitwise instruction');
      const a = regs[rn] >>> 0;
      const b = op2.value >>> 0;
      let res = 0;
      if (op === 'AND') res = (a & b) >>> 0;
      else if (op === 'ORR') res = (a | b) >>> 0;
      else if (op === 'EOR') res = (a ^ b) >>> 0;
      else res = (a & ~b) >>> 0;
      regs[rd] = res;
      if (ins.setFlags) {
        updateNZ(res);
        if (op2.shifterCarry !== null) flags.C = op2.shifterCarry;
        // V flag is preserved unchanged by ARM bitwise instructions!
      }
    } else if (op === 'CMP' || op === 'CMN' || op === 'TST' || op === 'TEQ') {
      const rn = normalizeRegName(ops[0] ?? '');
      if (!rn) return fail(`Invalid register for ${op}`);
      const op2 = evalShiftedOperand(ops.slice(1), regs, flags);
      if (!op2) return fail(`Invalid 2nd operand for ${op}`);
      const a = regs[rn] >>> 0;
      const b = op2.value >>> 0;
      if (op === 'CMP') {
        const res = (a - b) >>> 0;
        updateNZ(res);
        flags.C = a >= b ? 1 : 0;
        flags.V = (((a ^ b) & (a ^ res) & 0x80000000) !== 0 ? 1 : 0) as 0 | 1;
      } else if (op === 'CMN') {
        const sum64 = a + b;
        const res = sum64 >>> 0;
        updateNZ(res);
        flags.C = sum64 > 0xffffffff ? 1 : 0;
        flags.V = ((~(a ^ b) & (a ^ res) & 0x80000000) !== 0 ? 1 : 0) as 0 | 1;
      } else if (op === 'TST') {
        updateNZ((a & b) >>> 0);
        if (op2.shifterCarry !== null) flags.C = op2.shifterCarry;
      } else {
        updateNZ((a ^ b) >>> 0);
        if (op2.shifterCarry !== null) flags.C = op2.shifterCarry;
      }
    } else if (['LDR', 'LDRB', 'LDRH', 'LDRSB', 'LDRSH', 'STR', 'STRB', 'STRH'].includes(op)) {
      const rt = normalizeRegName(ops[0] ?? '');
      if (!rt) return fail(`Invalid target register "${ops[0] ?? ''}"`);
      const addrSpec = ops.slice(1).join(', ').trim();

      // LDR Rn, =0x... pseudo-instruction
      if (op === 'LDR' && addrSpec.startsWith('=')) {
        const lit = parseImmediate(addrSpec.slice(1));
        if (lit === null) return fail(`Invalid literal "${addrSpec}"`);
        regs[rt] = lit >>> 0;
      } else {
        // Parse [Rn], [Rn, #imm], [Rn, #imm]!, [Rn, Rm], [Rn, Rm, LSL #k], or [Rn], #imm
        const postMatch = /^\[([^\]]+)\]\s*,\s*(.+)$/.exec(addrSpec);
        let effAddr = 0;
        let baseReg = '';
        let postDelta = 0;
        let preWriteback = false;

        if (postMatch) {
          baseReg = normalizeRegName(postMatch[1].trim()) ?? '';
          if (!baseReg) return fail(`Invalid base register in "${addrSpec}"`);
          const deltaOp = evalShiftedOperand(splitOperands(postMatch[2]), regs, flags);
          if (!deltaOp) return fail(`Invalid post-index offset in "${addrSpec}"`);
          effAddr = regs[baseReg] >>> 0;
          postDelta = deltaOp.value | 0;
        } else {
          const preWb = addrSpec.endsWith('!');
          const bracketBody = /^\[([^\]]+)\]!?$/.exec(addrSpec);
          if (!bracketBody) return fail(`Invalid addressing mode "${addrSpec}"`);
          preWriteback = preWb;
          const innerParts = splitOperands(bracketBody[1]);
          baseReg = normalizeRegName(innerParts[0] ?? '') ?? '';
          if (!baseReg) return fail(`Invalid base register in "${addrSpec}"`);
          let offset = 0;
          if (innerParts.length >= 2) {
            const offOp = evalShiftedOperand(innerParts.slice(1), regs, flags);
            if (!offOp) return fail(`Invalid offset "${innerParts.slice(1).join(', ')}"`);
            offset = offOp.value | 0;
          }
          effAddr = ((regs[baseReg] >>> 0) + offset) >>> 0;
        }

        if (op === 'LDR') {
          regs[rt] = readWord(memory, effAddr, endian);
        } else if (op === 'LDRB') {
          regs[rt] = readByte(memory, effAddr) >>> 0;
        } else if (op === 'LDRSB') {
          const b = readByte(memory, effAddr);
          regs[rt] = ((b << 24) >> 24) >>> 0;
        } else if (op === 'LDRH') {
          regs[rt] = readHalf(memory, effAddr, endian) >>> 0;
        } else if (op === 'LDRSH') {
          const h = readHalf(memory, effAddr, endian);
          regs[rt] = ((h << 16) >> 16) >>> 0;
        } else if (op === 'STR') {
          writeWord(memory, effAddr, regs[rt], endian);
          memWrite = { address: effAddr, value: regs[rt] >>> 0, size: 4 };
        } else if (op === 'STRB') {
          writeByte(memory, effAddr, regs[rt]);
          memWrite = { address: effAddr, value: regs[rt] & 0xff, size: 1 };
        } else if (op === 'STRH') {
          writeHalf(memory, effAddr, regs[rt], endian);
          memWrite = { address: effAddr, value: regs[rt] & 0xffff, size: 2 };
        }

        if (preWriteback) {
          regs[baseReg] = effAddr >>> 0;
        } else if (postMatch) {
          regs[baseReg] = ((regs[baseReg] >>> 0) + postDelta) >>> 0;
        }
      }
    } else if (op === 'PUSH' || op === 'POP') {
      const regList = parseRegList(ops.join(', '));
      if (!regList) return fail(`Invalid register list "${ops.join(', ')}"`);
      if (op === 'PUSH') {
        let addr = ((regs.R13 >>> 0) - 4 * regList.length) >>> 0;
        regs.R13 = addr;
        for (const r of regList) {
          writeWord(memory, addr, regs[r], endian);
          addr = (addr + 4) >>> 0;
        }
      } else {
        let addr = regs.R13 >>> 0;
        let poppedHalt = false;
        for (const r of regList) {
          const val = readWord(memory, addr, endian);
          if (r === 'R15') {
            if (val === HALT_LR_SENTINEL) {
              poppedHalt = true;
            } else if (val >= BASE_CODE_ADDR && (val - BASE_CODE_ADDR) % 4 === 0) {
              nextIdx = (val - BASE_CODE_ADDR) / 4;
            }
          }
          regs[r] = val;
          addr = (addr + 4) >>> 0;
        }
        regs.R13 = addr;
        if (poppedHalt) {
          haltedReason = 'pop-pc';
          const changedRegs = Object.keys(regs).filter((k) => k !== 'R15' && regs[k] !== prevRegs[k]);
          steps.push({
            stepIndex: steps.length,
            lineNumber: ins.lineNumber,
            pc: regs.R15,
            instruction: ins.raw,
            regs: { ...regs },
            flags: { ...flags },
            changedRegs,
            note: 'Returned via POP {..., PC}',
          });
          break;
        }
      }
    } else if (/^(STM|LDM)(IA|IB|DA|DB|FD|EA)$/.test(op)) {
      const rnTok = (ops[0] ?? '').trim();
      const writeback = rnTok.endsWith('!');
      const rn = normalizeRegName(writeback ? rnTok.slice(0, -1) : rnTok);
      const regList = parseRegList(ops.slice(1).join(', '));
      if (!rn || !regList) return fail(`Invalid ${op} operands`);

      const mode = op.slice(3);
      // Map FD/EA aliases: LDMFD == LDMIA, STMFD == STMDB, LDMEA == LDMDB, STMEA == STMIA
      const normMode =
        op === 'STMFD'
          ? 'DB'
          : op === 'LDMFD'
            ? 'IA'
            : op === 'STMEA'
              ? 'IA'
              : op === 'LDMEA'
                ? 'DB'
                : mode;

      const base = regs[rn] >>> 0;
      const n = regList.length;
      // ARM rule: lowest-numbered register ALWAYS maps to lowest memory address!
      let startAddr = base;
      let newRn = base;
      if (normMode === 'IA') {
        startAddr = base;
        newRn = (base + 4 * n) >>> 0;
      } else if (normMode === 'IB') {
        startAddr = (base + 4) >>> 0;
        newRn = (base + 4 * n) >>> 0;
      } else if (normMode === 'DA') {
        startAddr = (base - 4 * (n - 1)) >>> 0;
        newRn = (base - 4 * n) >>> 0;
      } else if (normMode === 'DB') {
        startAddr = (base - 4 * n) >>> 0;
        newRn = (base - 4 * n) >>> 0;
      }

      if (op.startsWith('STM')) {
        for (let i = 0; i < n; i++) {
          writeWord(memory, (startAddr + 4 * i) >>> 0, regs[regList[i]], endian);
        }
        if (writeback) regs[rn] = newRn;
      } else {
        for (let i = 0; i < n; i++) {
          regs[regList[i]] = readWord(memory, (startAddr + 4 * i) >>> 0, endian);
        }
        if (writeback && !regList.includes(rn)) {
          regs[rn] = newRn;
        }
      }
    } else {
      return fail(`Unsupported instruction "${ins.op}"`);
    }

    const changedRegs = Object.keys(regs).filter((k) => k !== 'R15' && regs[k] !== prevRegs[k]);
    steps.push({
      stepIndex: steps.length,
      lineNumber: ins.lineNumber,
      pc: regs.R15,
      instruction: ins.raw,
      regs: { ...regs },
      flags: { ...flags },
      changedRegs,
      memWrite,
      note,
    });

    idx = nextIdx;
  }

  return {
    ok: true,
    regs,
    flags,
    memory,
    steps,
    haltedReason,
    stepCount: steps.length,
  };
}

export function gradeArmSubroutine(
  studentCode: string,
  tests: ArmGraderTestCase[],
  aapcsCheck = false,
): CodeGradeResult {
  const results: CodeTestCaseResult[] = [];
  let aapcsPassedAll = true;
  let aapcsFailureMsg = '';

  for (const tc of tests) {
    const initRegs: Record<string, number> = {
      ...(aapcsCheck ? CALLEE_SAVED_SENTINELS : {}),
      ...(tc.initialRegs ?? {}),
    };
    const initMemory: Record<number, number> = { ...(tc.initialMemory ?? {}) };
    const initWords: Record<number, number> = { ...(tc.initialWords ?? {}) };
    const endian = tc.endianness ?? 'little';

    if (tc.initialArray) {
      initRegs[tc.initialArray.ptrReg] = tc.initialArray.baseAddr >>> 0;
      tc.initialArray.values.forEach((v, i) => {
        initWords[(tc.initialArray!.baseAddr + i * 4) >>> 0] = v >>> 0;
      });
    }

    if (tc.initialString) {
      initRegs[tc.initialString.ptrReg] = tc.initialString.baseAddr >>> 0;
      for (let i = 0; i < tc.initialString.text.length; i++) {
        initMemory[(tc.initialString.baseAddr + i) >>> 0] = tc.initialString.text.charCodeAt(i) & 0xff;
      }
      initMemory[(tc.initialString.baseAddr + tc.initialString.text.length) >>> 0] = 0;
    }

    const sim = simulateArmCode(studentCode, {
      initialRegs: initRegs,
      initialFlags: tc.initialFlags,
      initialMemory: initMemory,
      initialWords: initWords,
      endianness: endian,
      initialSp: DEFAULT_SP,
    });

    if (!sim.ok) {
      return {
        passed: false,
        passedCount: 0,
        totalCount: tests.length,
        compileError: sim.error ?? 'Assembly error',
        aapcsPassed: false,
        results: [],
      };
    }

    let testOk = true;
    const expectedParts: string[] = [];
    const actualParts: string[] = [];
    const diagnostics: string[] = [];

    if (tc.expectedRegs) {
      for (const [reg, expVal] of Object.entries(tc.expectedRegs)) {
        const norm = normalizeRegName(reg) ?? reg;
        const actVal = (sim.regs[norm] ?? 0) >>> 0;
        const expU = expVal >>> 0;
        expectedParts.push(`${norm}=${formatHex32(expU)} (${expU | 0})`);
        actualParts.push(`${norm}=${formatHex32(actVal)} (${actVal | 0})`);
        if (actVal !== expU) {
          testOk = false;
        }
      }
    }

    if (tc.expectedFlags) {
      for (const fKey of ['N', 'Z', 'C', 'V'] as const) {
        const expF = tc.expectedFlags[fKey];
        if (expF !== undefined) {
          expectedParts.push(`${fKey}=${expF}`);
          actualParts.push(`${fKey}=${sim.flags[fKey]}`);
          if (sim.flags[fKey] !== expF) testOk = false;
        }
      }
    }

    if (tc.expectedArray) {
      const actVals = tc.expectedArray.values.map((_, i) =>
        readWord(sim.memory, (tc.expectedArray!.baseAddr + i * 4) >>> 0, endian) | 0,
      );
      expectedParts.push(`[${tc.expectedArray.values.join(', ')}]`);
      actualParts.push(`[${actVals.join(', ')}]`);
      if (actVals.some((v, i) => v !== tc.expectedArray!.values[i])) {
        testOk = false;
      }
    }

    if (tc.expectedString) {
      const bytes: number[] = [];
      for (let i = 0; i < tc.expectedString.text.length + 16; i++) {
        const b = readByte(sim.memory, (tc.expectedString.baseAddr + i) >>> 0);
        if (b === 0) break;
        bytes.push(b);
      }
      const actStr = String.fromCharCode(...bytes);
      const nulByte = readByte(
        sim.memory,
        (tc.expectedString.baseAddr + tc.expectedString.text.length) >>> 0,
      );
      expectedParts.push(`"${tc.expectedString.text}" (+NUL)`);
      actualParts.push(`"${actStr}"${nulByte === 0 ? ' (+NUL)' : ' (missing NUL!)'}`);
      if (actStr !== tc.expectedString.text || nulByte !== 0) {
        testOk = false;
        if (nulByte !== 0) {
          diagnostics.push('String must preserve/copy the terminating NUL byte (0x00).');
        }
      }
    }

    if (tc.expectedWords) {
      for (const [addrStr, expW] of Object.entries(tc.expectedWords)) {
        const addr = Number(addrStr) >>> 0;
        const actW = readWord(sim.memory, addr, endian);
        expectedParts.push(`[${formatHex32(addr)}]=${formatHex32(expW)}`);
        actualParts.push(`[${formatHex32(addr)}]=${formatHex32(actW)}`);
        if (actW !== (expW >>> 0)) testOk = false;
      }
    }

    if (aapcsCheck) {
      const clobbered = Object.entries(CALLEE_SAVED_SENTINELS).filter(
        ([reg, sentinel]) => (sim.regs[reg] >>> 0) !== (sentinel >>> 0),
      );
      if ((sim.regs.R13 >>> 0) !== DEFAULT_SP) {
        testOk = false;
        aapcsPassedAll = false;
        aapcsFailureMsg = `Stack pointer SP unbalanced (expected ${formatHex32(DEFAULT_SP)}, got ${formatHex32(sim.regs.R13)}).`;
        diagnostics.push(aapcsFailureMsg);
      } else if (clobbered.length > 0) {
        testOk = false;
        aapcsPassedAll = false;
        const names = clobbered.map(([r]) => r).join(', ');
        aapcsFailureMsg = `AAPCS violation: callee-saved register(s) ${names} modified without PUSH/POP.`;
        diagnostics.push(aapcsFailureMsg);
      }
      if (sim.haltedReason !== 'bx-lr' && sim.haltedReason !== 'pop-pc') {
        diagnostics.push('Tip: End subroutines cleanly with BX LR or POP {..., PC}.');
      }
    }

    results.push({
      name: tc.name,
      passed: testOk,
      expected: expectedParts.join(', '),
      actual: actualParts.join(', '),
      diagnostic: diagnostics.length > 0 ? diagnostics.join(' ') : undefined,
    });
  }

  const passedCount = results.filter((r) => r.passed).length;
  return {
    passed: passedCount === results.length && (!aapcsCheck || aapcsPassedAll),
    passedCount,
    totalCount: results.length,
    aapcsPassed: aapcsCheck ? aapcsPassedAll : undefined,
    aapcsNote: aapcsCheck
      ? aapcsPassedAll
        ? 'AAPCS OK: R4–R11 & SP preserved'
        : aapcsFailureMsg
      : undefined,
    results,
  };
}
