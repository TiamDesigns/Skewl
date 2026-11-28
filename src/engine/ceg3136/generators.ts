import type { DifficultyTier } from '../types';
import { simulateArmCode } from './armSimulator';
import { formatHex32, formatHex8 } from './curriculum';
import { CEG_MCQ_BANK } from './mcqBank';
import type {
  ArmFlags,
  CegCodingQuestion,
  CegMcqQuestion,
  CegModuleId,
  CegPracticeQuestion,
  CegQuestionModeFilter,
  CegTraceQuestion,
  RegisterMapSpec,
} from './types';

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickOne<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

// ============================================================================
// Shared Hardware Register Maps (Midterm & Tutorials)
// ============================================================================

export const MAGCON_REG_MAP: RegisterMapSpec = {
  name: 'MAGCON (Magnetic Containment Register)',
  width: 32,
  note: 'rw = Read/Write, r = Read-Only. Z, Y (Core) and X0..X4 are managed by other code — preserve them!',
  fields: [
    { name: 'Z', highBit: 31, lowBit: 31, access: 'rw', group: 'Core', color: 'terracotta' },
    { name: 'Y', highBit: 30, lowBit: 30, access: 'rw', group: 'Core', color: 'terracotta' },
    { name: 'X4', highBit: 29, lowBit: 29, access: 'rw', group: 'Ch 4', color: 'terracotta' },
    { name: 'FLUX4', highBit: 28, lowBit: 27, access: 'r', group: 'Ch 4', color: 'gold' },
    { name: 'BIAS4', highBit: 26, lowBit: 24, access: 'rw', group: 'Ch 4', color: 'accent' },
    { name: 'X3', highBit: 23, lowBit: 23, access: 'rw', group: 'Ch 3', color: 'terracotta' },
    { name: 'FLUX3', highBit: 22, lowBit: 21, access: 'r', group: 'Ch 3', color: 'gold' },
    { name: 'BIAS3', highBit: 20, lowBit: 18, access: 'rw', group: 'Ch 3', color: 'accent' },
    { name: 'X2', highBit: 17, lowBit: 17, access: 'rw', group: 'Ch 2', color: 'terracotta' },
    { name: 'FLUX2', highBit: 16, lowBit: 15, access: 'r', group: 'Ch 2', color: 'gold' },
    { name: 'BIAS2', highBit: 14, lowBit: 12, access: 'rw', group: 'Ch 2', color: 'accent' },
    { name: 'X1', highBit: 11, lowBit: 11, access: 'rw', group: 'Ch 1', color: 'terracotta' },
    { name: 'FLUX1', highBit: 10, lowBit: 9, access: 'r', group: 'Ch 1', color: 'gold' },
    { name: 'BIAS1', highBit: 8, lowBit: 6, access: 'rw', group: 'Ch 1', color: 'accent' },
    { name: 'X0', highBit: 5, lowBit: 5, access: 'rw', group: 'Ch 0', color: 'terracotta' },
    { name: 'FLUX0', highBit: 4, lowBit: 3, access: 'r', group: 'Ch 0', color: 'gold' },
    { name: 'BIAS0', highBit: 2, lowBit: 0, access: 'rw', group: 'Ch 0', color: 'accent' },
  ],
};

export const GPIO_MODER_MAP: RegisterMapSpec = {
  name: 'GPIOx->MODER (Port Mode Register — 2 bits per pin)',
  width: 32,
  note: '00 = Input, 01 = Output, 10 = Alternate Function, 11 = Analog (Reset default)',
  fields: Array.from({ length: 16 }, (_, idx) => {
    const pin = 15 - idx;
    return {
      name: `M${pin}`,
      highBit: pin * 2 + 1,
      lowBit: pin * 2,
      access: 'rw' as const,
      color: (pin % 2 === 0 ? 'accent' : 'gold') as 'accent' | 'gold',
    };
  }),
};

export const RGBREG_MAP: RegisterMapSpec = {
  name: 'RGBREG (4-LED Packed Brightness Register)',
  width: 32,
  note: 'Bits [31:24] Reserved (preserve!). Each LED n (0..3) uses 6 bits starting at 6*n: R=[5:4], G=[3:2], B=[1:0].',
  fields: [
    { name: 'RESERVED', highBit: 31, lowBit: 24, access: 'res', group: 'Sys', color: 'terracotta' },
    { name: 'R3', highBit: 23, lowBit: 22, access: 'rw', group: 'LED 3', color: 'terracotta' },
    { name: 'G3', highBit: 21, lowBit: 20, access: 'rw', group: 'LED 3', color: 'accent' },
    { name: 'B3', highBit: 19, lowBit: 18, access: 'rw', group: 'LED 3', color: 'gold' },
    { name: 'R2', highBit: 17, lowBit: 16, access: 'rw', group: 'LED 2', color: 'terracotta' },
    { name: 'G2', highBit: 15, lowBit: 14, access: 'rw', group: 'LED 2', color: 'accent' },
    { name: 'B2', highBit: 13, lowBit: 12, access: 'rw', group: 'LED 2', color: 'gold' },
    { name: 'R1', highBit: 11, lowBit: 10, access: 'rw', group: 'LED 1', color: 'terracotta' },
    { name: 'G1', highBit: 9, lowBit: 8, access: 'rw', group: 'LED 1', color: 'accent' },
    { name: 'B1', highBit: 7, lowBit: 6, access: 'rw', group: 'LED 1', color: 'gold' },
    { name: 'R0', highBit: 5, lowBit: 4, access: 'rw', group: 'LED 0', color: 'terracotta' },
    { name: 'G0', highBit: 3, lowBit: 2, access: 'rw', group: 'LED 0', color: 'accent' },
    { name: 'B0', highBit: 1, lowBit: 0, access: 'rw', group: 'LED 0', color: 'gold' },
  ],
};

export const CALREG_MAP: RegisterMapSpec = {
  name: 'CALREG (4-Channel Signed 4-Bit Calibration Offset)',
  width: 32,
  note: 'Bits [31:16] Control/Status (preserve!). Each channel ch (0..3) stores a 4-bit signed offset (-8..+7) at bits [4*ch+3 : 4*ch].',
  fields: [
    { name: 'CTRL_STATUS', highBit: 31, lowBit: 16, access: 'rw', group: 'Core', color: 'terracotta' },
    { name: 'CAL3', highBit: 15, lowBit: 12, access: 'rw', group: 'Ch 3', color: 'accent' },
    { name: 'CAL2', highBit: 11, lowBit: 8, access: 'rw', group: 'Ch 2', color: 'gold' },
    { name: 'CAL1', highBit: 7, lowBit: 4, access: 'rw', group: 'Ch 1', color: 'accent' },
    { name: 'CAL0', highBit: 3, lowBit: 0, access: 'rw', group: 'Ch 0', color: 'gold' },
  ],
};

// ============================================================================
// Parametric MCQ Generators
// ============================================================================

function buildFourUniqueOptions(
  correctLabel: string,
  distractors: string[],
): { options: Array<{ id: string; label: string }>; correctId: string } {
  const uniqueDist: string[] = [];
  for (const d of distractors) {
    if (d !== correctLabel && !uniqueDist.includes(d)) {
      uniqueDist.push(d);
    }
    if (uniqueDist.length === 3) break;
  }
  while (uniqueDist.length < 3) {
    uniqueDist.push(`${correctLabel} (alt ${uniqueDist.length + 1})`);
  }
  const combined = shuffle([
    { label: correctLabel, isCorrect: true },
    ...uniqueDist.map((label) => ({ label, isCorrect: false })),
  ]);
  const ids = ['a', 'b', 'c', 'd'];
  let correctId = 'a';
  const options = combined.map((item, idx) => {
    if (item.isCorrect) correctId = ids[idx];
    return { id: ids[idx], label: item.label };
  });
  return { options, correctId };
}

export function genQFormatMcq(tier: DifficultyTier): CegMcqQuestion {
  const signed = tier >= 2 && Math.random() < 0.6;
  const variant = tier >= 3 && Math.random() < 0.55 ? 'convert' : 'bits';

  if (variant === 'bits') {
    const m = randInt(2, 16);
    const n = randInt(3, 14);
    const fmt = `${signed ? 'Q' : 'UQ'}${m}.${n}`;
    const total = (signed ? 1 : 0) + m + n;
    const alt = signed ? m + n : m + n + 1;
    const { options, correctId } = buildFourUniqueOptions(`${total} bits`, [
      `${alt} bits`,
      `${m} bits`,
      `${n} bits`,
      `${total + 2} bits`,
    ]);
    return {
      kind: 'mcq',
      id: uid('gen-qbits'),
      moduleId: 'arch1',
      subjectId: 'q-fixed',
      tier,
      topicTag: 'Q-Notation Width',
      prompt: `How many bits are required to represent a ${signed ? 'signed' : 'unsigned'} fixed-point number in ${fmt} format?`,
      options,
      correctId,
      explanation: `${fmt} is ${signed ? 'signed (1 sign bit + ' : 'unsigned ('}${m} integer bits + ${n} fraction bits) = ${total} bits.`,
      hint: signed ? 'Signed Qm.n uses 1 + m + n bits.' : 'Unsigned UQm.n uses m + n bits (no sign bit).',
    };
  }

  // Float to 16-bit Q5.10 or Q4.11 hex conversion
  const fracBits = 10;
  const neg = Math.random() < 0.65;
  const mag = pickOne([1.25, 2.5, 3.125, 3.75, 4.625, 5.25, 6.375, 7.5]);
  const val = neg ? -mag : mag;
  const rawMag = Math.round(mag * (1 << fracBits));
  const rawSigned16 = (neg ? -rawMag : rawMag) & 0xffff;
  const onesComp = (~rawMag) & 0xffff;
  const signMag = (0x8000 | rawMag) & 0xffff;
  const correctHex = `0x${rawSigned16.toString(16).toUpperCase().padStart(4, '0')}`;
  const wrongPos = `0x${rawMag.toString(16).toUpperCase().padStart(4, '0')}`;
  const wrongOnes = `0x${onesComp.toString(16).toUpperCase().padStart(4, '0')}`;
  const wrongSm = `0x${signMag.toString(16).toUpperCase().padStart(4, '0')}`;
  const { options, correctId } = buildFourUniqueOptions(correctHex, [
    wrongPos,
    wrongOnes,
    wrongSm,
    `0x${((rawSigned16 + 2) & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`,
  ]);

  return {
    kind: 'mcq',
    id: uid('gen-qhex'),
    moduleId: 'arch1',
    subjectId: 'q-fixed',
    tier,
    topicTag: 'Q5.10 Conversion',
    prompt: `Convert the decimal number ${val} into 16-bit signed fixed-point Q5.10 hexadecimal format:`,
    options,
    correctId,
    explanation: `Magnitude ${mag} × 2^10 = ${rawMag} = ${wrongPos}. ${
      neg ? `Since negative, take 16-bit Two's Complement (~${wrongPos} + 1) = ${correctHex}.` : `Positive value keeps ${correctHex}.`
    }`,
    hint: 'Multiply |x| by 2^10 = 1024, convert to 16-bit hex, and take Two’s complement if negative.',
  };
}

export function genIeee754Mcq(tier: DifficultyTier): CegMcqQuestion {
  const cases = [
    { val: -14.5, hex: '0xC1680000' },
    { val: 14.5, hex: '0x41680000' },
    { val: -6.75, hex: '0xC0D80000' },
    { val: 6.75, hex: '0x40D80000' },
    { val: 0.625, hex: '0x3F200000' },
    { val: -23.25, hex: '0xC1BA0000' },
    { val: 11.125, hex: '0x41320000' },
    { val: -3.5, hex: '0xC0600000' },
  ];
  const item = pickOne(cases);
  const askDecode = tier >= 3 && Math.random() < 0.5;

  if (askDecode) {
    const { options, correctId } = buildFourUniqueOptions(String(item.val), [
      String(-item.val),
      String(item.val * 2),
      String(item.val / 2),
    ]);
    return {
      kind: 'mcq',
      id: uid('gen-fdec'),
      moduleId: 'arch1',
      subjectId: 'ieee754',
      tier,
      topicTag: 'IEEE 754 Decode',
      prompt: `Decode the IEEE 754 single-precision 32-bit word ${item.hex} into decimal:`,
      options,
      correctId,
      explanation: `Split ${item.hex} into Sign bit (1 bit), 8-bit Biased Exponent (Bias = 127), and 23-bit Fraction: (-1)^S × (1 + Frac) × 2^(Exp - 127) = ${item.val}.`,
      hint: 'Check bit 31 for sign and bits [30:23] minus 127 for the power of 2.',
    };
  }

  const flippedSign = (parseInt(item.hex.slice(2), 16) ^ 0x80000000) >>> 0;
  const wrongBias = (parseInt(item.hex.slice(2), 16) + 0x00800000) >>> 0;
  const wrongFrac = (parseInt(item.hex.slice(2), 16) ^ 0x00100000) >>> 0;
  const { options, correctId } = buildFourUniqueOptions(item.hex, [
    formatHex32(flippedSign),
    formatHex32(wrongBias),
    formatHex32(wrongFrac),
  ]);
  return {
    kind: 'mcq',
    id: uid('gen-fenc'),
    moduleId: 'arch1',
    subjectId: 'ieee754',
    tier,
    topicTag: 'IEEE 754 Encode',
    prompt: `Encode ${item.val} into IEEE 754 single-precision (binary32) hexadecimal:`,
    options,
    correctId,
    explanation: `Normalize |${item.val}| to 1.xxxxx₂ × 2^E, compute biased exponent E + 127, and pack S | Exp | Frac -> ${item.hex}.`,
    hint: 'Remember to drop the leading 1 when packing the 23-bit Fraction field!',
  };
}

export function genStringLengthMcq(tier: DifficultyTier): CegMcqQuestion {
  const pool = [
    { lit: '"ARM Cortex-M\\n"', chars: 13 },
    { lit: '"CEG3136\\n"', chars: 8 },
    { lit: '"Hello\\tWorld!\\n"', chars: 13 },
    { lit: '"Pass\\\\Fail"', chars: 9 },
    { lit: '"Interrupt!\\0"', chars: 11 },
    { lit: '"A\\nB\\nC"', chars: 5 },
  ];
  const item = pickOne(pool);
  const totalBytes = item.chars + 1; // + NUL terminator
  const { options, correctId } = buildFourUniqueOptions(`${totalBytes} bytes`, [
    `${item.chars} bytes`,
    `${totalBytes + 1} bytes`,
    `${item.chars - 1} bytes`,
  ]);
  return {
    kind: 'mcq',
    id: uid('gen-cstr'),
    moduleId: 'arch1',
    subjectId: 'int-flags',
    tier,
    topicTag: 'C String Storage',
    prompt: `How many bytes of memory are required in C to store the string literal ${item.lit}?`,
    options,
    correctId,
    explanation: `Every escape sequence (\\n, \\t, \\\\, \\0) counts as 1 byte, giving ${item.chars} explicit character bytes plus 1 trailing NUL terminator (0x00) = ${totalBytes} bytes.`,
    hint: 'Count each escape sequence as 1 byte, and always add +1 for the implicit NUL terminator!',
  };
}

export function genLedCircuitMcq(tier: DifficultyTier): CegMcqQuestion {
  const activeLow = Math.random() < 0.6;
  const vdd = pickOne([3.3, 5.0]);
  const vf = pickOne([1.8, 2.0, 2.2, 2.8]);
  const vPin = activeLow ? 0.2 : Number((vdd - 0.3).toFixed(1));
  const iMa = pickOne([5, 10, 15, 20]);
  const vR = activeLow
    ? Number((vdd - vf - vPin).toFixed(2))
    : Number((vPin - vf).toFixed(2));
  const rExact = Math.round(vR / (iMa / 1000));
  const askResistance = tier >= 2;

  if (askResistance) {
    const { options, correctId } = buildFourUniqueOptions(`${rExact} Ω`, [
      `${Math.round(vdd / (iMa / 1000))} Ω`,
      `${Math.round((vdd - vf) / (iMa / 1000))} Ω`,
      `${rExact + 100} Ω`,
    ]);
    return {
      kind: 'mcq',
      id: uid('gen-ledr'),
      moduleId: 'arch2',
      subjectId: 'mcu-mmio',
      tier,
      topicTag: 'LED Resistor Sizing',
      prompt: `An MCU GPIO pin drives an ${activeLow ? 'active-low (anode via R to VDD)' : 'active-high (cathode to GND)'} LED circuit with VDD=${vdd}V, VF=${vf}V, ${activeLow ? `VOL=${vPin}V` : `VOH=${vPin}V`}, and target IF=${iMa}mA. What current-limiting resistor R is required?`,
      options,
      correctId,
      explanation: `Resistor voltage drop VR = ${activeLow ? `${vdd} - ${vf} - ${vPin}` : `${vPin} - ${vf}`} = ${vR}V. By Ohm's law, R = ${vR}V / ${iMa}mA = ${rExact} Ω.`,
      hint: 'Subtract both the LED forward drop VF and the GPIO output voltage drop from the supply!',
    };
  }

  const { options, correctId } = buildFourUniqueOptions(
    activeLow ? 'Active-low (GPIO drives LOW to sink current)' : 'Active-high (GPIO drives HIGH to source current)',
    [
      activeLow ? 'Active-high (GPIO drives HIGH to source current)' : 'Active-low (GPIO drives LOW to sink current)',
      'Always-on regardless of GPIO state',
      'Always-off regardless of GPIO state',
    ],
  );
  return {
    kind: 'mcq',
    id: uid('gen-ledpol'),
    moduleId: 'arch2',
    subjectId: 'mcu-mmio',
    tier,
    topicTag: 'LED Control Polarity',
    prompt: `An LED's ${activeLow ? 'anode connects through a resistor to VDD and its cathode connects to a GPIO pin' : 'anode connects through a resistor to a GPIO pin and its cathode connects to GND'}. What is the control polarity?`,
    options,
    correctId,
    explanation: activeLow
      ? 'With anode tied to VDD, current flows only when the GPIO pin drives LOW (0) to sink current.'
      : 'With cathode tied to GND, current flows only when the GPIO pin drives HIGH (1) to source current.',
    hint: 'Current flows from Anode (+) to Cathode (-) when V_anode - V_cathode >= VF.',
  };
}

export function genNzcvFlagMcq(tier: DifficultyTier): CegMcqQuestion {
  const templates = [
    () => {
      const r0 = pickOne([0xc0000000, 0x80000001, 0x70000000, 0x7fffffff, 0xffffffff]);
      const r1 = pickOne([0x80000000, 0x70000000, 0x00000001, 0x40000000]);
      return `ADDS R0, R0, R1`;
      // Note: initialRegs passed alongside
      void r0;
      void r1;
    },
  ];
  void templates;

  const mode = tier <= 2 ? pickOne(['adds', 'subs'] as const) : pickOne(['adds', 'subs', 'adds-eors'] as const);
  const r0Init =
    mode === 'adds'
      ? pickOne([0xc0000000, 0x7fffffff, 0x80000000, 0x60000000, 0xffffffff])
      : mode === 'subs'
        ? pickOne([0x77777777, 0x00000005, 0x80000000, 0x40000000])
        : pickOne([0x66666666, 0xc0000000, 0x70000000]);
  const r1Init =
    mode === 'adds'
      ? pickOne([0x80000000, 0x00000001, 0x50000000, 0x70000000])
      : mode === 'subs'
        ? pickOne([0x66666666, 0x0000000a, 0x00000001, 0x80000000])
        : pickOne([0x55555555, 0x80000000, 0x70000000]);

  const code =
    mode === 'adds'
      ? `ADDS R0, R0, R1`
      : mode === 'subs'
        ? `SUBS R0, R0, R1`
        : `ADDS R0, R0, R1\nEORS R0, R0, R0`;

  const sim = simulateArmCode(code, { initialRegs: { R0: r0Init, R1: r1Init } });
  const fmtF = (f: ArmFlags) => `N=${f.N}, Z=${f.Z}, C=${f.C}, V=${f.V}`;
  const correctStr = fmtF(sim.flags);

  const candidates: string[] = [];
  for (let mask = 0; mask < 16; mask++) {
    const f: ArmFlags = {
      N: ((mask >> 3) & 1) as 0 | 1,
      Z: ((mask >> 2) & 1) as 0 | 1,
      C: ((mask >> 1) & 1) as 0 | 1,
      V: (mask & 1) as 0 | 1,
    };
    const s = fmtF(f);
    if (s !== correctStr) candidates.push(s);
  }
  const { options, correctId } = buildFourUniqueOptions(correctStr, shuffle(candidates).slice(0, 3));

  return {
    kind: 'mcq',
    id: uid('gen-nzcv'),
    moduleId: 'arch3',
    subjectId: 'isa-alu',
    tier,
    topicTag: 'NZCV Flag Simulation',
    prompt: `Registers R0 = ${formatHex32(r0Init)} and R1 = ${formatHex32(r1Init)}. What is the state of the NZCV flags after executing the code below?`,
    codeBlock: { language: 'arm', code },
    options,
    correctId,
    explanation: `Result R0 = ${formatHex32(sim.regs.R0)} -> ${correctStr}. Recall: for SUBS, C=1 means NO borrow (R0 >= R1 unsigned); bitwise ops like EORS preserve V unchanged!`,
    hint: mode === 'adds-eors' ? 'Watch out: EORS updates N and Z, but preserves V from ADDS!' : 'Check unsigned carry/no-borrow for C, and sign consistency for V.',
  };
}

export function genAddressingMcq(tier: DifficultyTier): CegMcqQuestion {
  const endian = tier >= 4 && Math.random() < 0.35 ? 'big' : 'little';
  const base = 0x20008000;
  const bytes = Array.from({ length: 8 }, (_, i) => ((i + 1) * 0x11) & 0xff);
  const initMem: Record<number, number> = {};
  bytes.forEach((b, i) => {
    initMem[base + i] = b;
  });

  const mode = pickOne(['pre', 'post', 'off'] as const);
  const instr =
    mode === 'pre'
      ? `MOV R0, #0x20008000\nLDR R1, [R0, #4]!`
      : mode === 'post'
        ? `MOV R0, #0x20008000\nLDR R1, [R0], #4`
        : `MOV R0, #0x20008000\nLDR R1, [R0, #4]`;

  const sim = simulateArmCode(instr, { initialMemory: initMem, endianness: endian });
  const simOtherEndian = simulateArmCode(instr, {
    initialMemory: initMem,
    endianness: endian === 'little' ? 'big' : 'little',
  });
  const ans = `R0: ${formatHex32(sim.regs.R0)}, R1: ${formatHex32(sim.regs.R1)}`;
  const d1 = `R0: ${formatHex32(sim.regs.R0)}, R1: ${formatHex32(simOtherEndian.regs.R1)}`;
  const d2 = `R0: ${formatHex32(base + (mode === 'off' ? 4 : 8))}, R1: ${formatHex32(sim.regs.R1)}`;
  const d3 = `R0: ${formatHex32(base)}, R1: ${formatHex32(endian === 'little' ? 0x44332211 : 0x11223344)}`;
  const { options, correctId } = buildFourUniqueOptions(ans, [d1, d2, d3]);

  return {
    kind: 'mcq',
    id: uid('gen-addr'),
    moduleId: 'arch3',
    subjectId: 'mem-addr',
    tier,
    topicTag: 'Addressing & Endianness',
    prompt: `Consider the ${endian}-endian memory contents below and the executed T32 instructions. What are the final values of R0 and R1?`,
    codeBlock: { language: 'arm', code: instr },
    memoryTable: {
      endianness: endian,
      entries: bytes.map((v, i) => ({ address: base + i, value: v })),
    },
    options,
    correctId,
    explanation: `${
      mode === 'pre'
        ? 'Pre-index [R0, #4]! updates R0 to 0x20008004 first and loads from 0x20008004..0x20008007.'
        : mode === 'post'
          ? 'Post-index [R0], #4 loads from 0x20008000..0x20008003 first, then updates R0 to 0x20008004.'
          : 'Immediate offset [R0, #4] reads 0x20008004..0x20008007 without modifying R0.'
    } In ${endian}-endian mode, the ${endian === 'little' ? 'lowest address holds the LSB' : 'lowest address holds the MSB'} -> ${ans}.`,
    hint: `Check whether R0 updates before, after, or not at all, and apply ${endian}-endian byte ordering.`,
  };
}

export function genNvicIserMcq(tier: DifficultyTier): CegMcqQuestion {
  const irqs = [
    { name: 'TIM7_IRQn', num: 44 },
    { name: 'USART2_IRQn', num: 38 },
    { name: 'EXTI15_10_IRQn', num: 40 },
    { name: 'DMA1_Channel4_IRQn', num: 14 },
    { name: 'TIM2_IRQn', num: 28 },
    { name: 'SPI3_IRQn', num: 51 },
    { name: 'I2C2_EV_IRQn', num: 33 },
  ];
  const irq = pickOne(irqs);
  const idx = Math.floor(irq.num / 32);
  const bit = irq.num % 32;
  const correct = `NVIC->ISER[${idx}] = 1UL << ${bit};`;
  const { options, correctId } = buildFourUniqueOptions(correct, [
    `NVIC->ISER[${idx === 0 ? 1 : 0}] = 1UL << ${bit};`,
    `NVIC->ISER[${idx}] = 1UL << ${irq.num};`,
    `NVIC->ISER[${idx}] = ${bit};`,
  ]);

  return {
    kind: 'mcq',
    id: uid('gen-nvic'),
    moduleId: 'arch5',
    subjectId: 'nvic-exti',
    tier,
    topicTag: 'NVIC ISER Indexing',
    prompt: `Without using CMSIS helper functions, which C statement enables peripheral interrupt ${irq.name} (IRQn = ${irq.num}) in the NVIC Interrupt Set-Enable Registers?`,
    options,
    correctId,
    explanation: `Each ISER register holds 32 enable bits: index = IRQn / 32 = ${idx}, bit position = IRQn % 32 = ${bit}. Because ISER is write-1-to-enable (0 has no effect), use \`=\` instead of \`|=\` to avoid clearing/side-effects.`,
    hint: 'Compute register index = floor(IRQn / 32) and bit position = IRQn mod 32.',
  };
}

export function genSysTickMcq(tier: DifficultyTier): CegMcqQuestion {
  const configs = [
    { fMhz: 16, periodMs: 1 },
    { fMhz: 48, periodMs: 1 },
    { fMhz: 80, periodMs: 1 },
    { fMhz: 80, periodMs: 10 },
    { fMhz: 16, periodMs: 5 },
    { fMhz: 4, periodMs: 1 },
  ];
  const cfg = pickOne(configs);
  const ticks = cfg.fMhz * 1000 * cfg.periodMs;
  const load = ticks - 1;
  const { options, correctId } = buildFourUniqueOptions(String(load), [
    String(ticks),
    String(ticks + 1),
    String(Math.round(ticks / 8) - 1),
  ]);

  return {
    kind: 'mcq',
    id: uid('gen-sys'),
    moduleId: 'arch6',
    subjectId: 'systick-calc',
    tier,
    topicTag: 'SysTick Reload Math',
    prompt: `A Cortex-M core runs at f_CPU = ${cfg.fMhz} MHz and SysTick uses the processor clock (CLKSOURCE = 1). What value should be programmed into \`SysTick->LOAD\` to trigger a SysTick interrupt every ${cfg.periodMs} ms?`,
    options,
    correctId,
    explanation: `Ticks needed = (${cfg.fMhz} × 10^6 Hz) × (${cfg.periodMs} × 10^-3 s) = ${ticks} cycles. Since SysTick counts down from LOAD to 0 inclusive (LOAD + 1 cycles), SysTick->LOAD = ${ticks} - 1 = ${load}.`,
    hint: 'Remember: ticks = f_CPU * period, and LOAD = ticks - 1.',
  };
}

export function genPwmMathMcq(tier: DifficultyTier): CegMcqQuestion {
  const center = tier >= 3 && Math.random() < 0.45;
  const arr = pickOne([6, 8, 9, 10, 12, 19, 99]);
  const ccr = Math.max(1, Math.min(arr - 1, Math.floor(arr / pickOne([2, 3, 4]))));
  const mode2 = Math.random() < 0.5;
  const periodCycles = center ? 2 * arr : arr + 1;
  const dutyPct = center
    ? mode2
      ? Math.round((1 - ccr / arr) * 1000) / 10
      : Math.round((ccr / arr) * 1000) / 10
    : mode2
      ? Math.round((1 - ccr / (arr + 1)) * 1000) / 10
      : Math.round((ccr / (arr + 1)) * 1000) / 10;

  const ans = `Period = ${periodCycles} T_clk, Duty = ${dutyPct}%`;
  const wrongP = center ? arr + 1 : 2 * arr;
  const wrongD = Math.round((100 - dutyPct) * 10) / 10;
  const { options, correctId } = buildFourUniqueOptions(ans, [
    `Period = ${wrongP} T_clk, Duty = ${dutyPct}%`,
    `Period = ${periodCycles} T_clk, Duty = ${wrongD}%`,
    `Period = ${arr} T_clk, Duty = ${dutyPct}%`,
  ]);

  return {
    kind: 'mcq',
    id: uid('gen-pwm'),
    moduleId: 'arch7',
    subjectId: 'pwm-timing',
    tier,
    topicTag: 'PWM Period & Duty',
    prompt: `A timer runs in ${center ? 'Center-Aligned' : 'Edge-Aligned Up-Counting'} mode with PWM Mode ${mode2 ? '2' : '1'}, \`ARR = ${arr}\`, \`CCR = ${ccr}\`, \`RCR = 0\`. What are the output PWM period and duty cycle?`,
    options,
    correctId,
    explanation: center
      ? `Center-aligned Period = 2 * ARR * T_clk = ${periodCycles} T_clk. In Mode ${mode2 ? 2 : 1}, Duty = ${mode2 ? '1 - CCR/ARR' : 'CCR/ARR'} = ${dutyPct}%.`
      : `Up-counting Period = (ARR + 1) * T_clk = ${periodCycles} T_clk. In Mode ${mode2 ? 2 : 1}, Duty = ${mode2 ? '1 - CCR/(ARR+1)' : 'CCR/(ARR+1)'} = ${dutyPct}%.`,
    hint: center ? 'Center-aligned uses 2*ARR without +1.' : 'Edge-aligned uses (ARR + 1).',
  };
}

export function genAdcCalcMcq(tier: DifficultyTier): CegMcqQuestion {
  const nBits = pickOne([3, 8, 10, 12]);
  const vRef = pickOne([3.3, 5.0]);
  const askConvTime = tier >= 3 && Math.random() < 0.45;

  if (askConvTime) {
    const fAdc = pickOne([8, 16, 20]);
    const tSamp = pickOne([4, 12, 24]);
    const totalCycles = tSamp + nBits;
    const tUs = Number((totalCycles / fAdc).toFixed(3));
    const { options, correctId } = buildFourUniqueOptions(`${tUs} µs (${totalCycles} cycles)`, [
      `${Number((nBits / fAdc).toFixed(3))} µs (${nBits} cycles)`,
      `${Number((tSamp / fAdc).toFixed(3))} µs (${tSamp} cycles)`,
      `${Number(((tSamp + nBits * 2) / fAdc).toFixed(3))} µs (${tSamp + nBits * 2} cycles)`,
    ]);
    return {
      kind: 'mcq',
      id: uid('gen-adct'),
      moduleId: 'arch8',
      subjectId: 'adc-dac',
      tier,
      topicTag: 'SAR ADC Timing',
      prompt: `A ${nBits}-bit SAR ADC operates at f_ADC = ${fAdc} MHz with a programmed sampling time of ${tSamp} cycles. What is the total conversion time T_ADC?`,
      options,
      correctId,
      explanation: `T_ADC = T_sampling + N = ${tSamp} + ${nBits} = ${totalCycles} cycles. At ${fAdc} MHz, T_ADC = ${totalCycles} / ${fAdc} MHz = ${tUs} µs.`,
      hint: 'SAR conversion needs 1 clock cycle per bit plus sampling cycles.',
    };
  }

  const levels = (1 << nBits) - 1;
  const lsbMv = Number(((vRef / levels) * 1000).toFixed(2));
  const errMv = Number((lsbMv / 2).toFixed(2));
  const ans = `LSB = ${lsbMv} mV, Max Error = ±${errMv} mV`;
  const { options, correctId } = buildFourUniqueOptions(ans, [
    `LSB = ${Number(((vRef / (1 << nBits)) * 1000).toFixed(2))} mV, Max Error = ±${lsbMv} mV`,
    `LSB = ${errMv} mV, Max Error = ±${lsbMv} mV`,
    `LSB = ${lsbMv} mV, Max Error = ±${lsbMv} mV`,
  ]);

  return {
    kind: 'mcq',
    id: uid('gen-adcl'),
    moduleId: 'arch8',
    subjectId: 'adc-dac',
    tier,
    topicTag: 'ADC Resolution & Error',
    prompt: `Calculate the LSB step size and maximum quantization error for a ${nBits}-bit ADC with reference voltage V_REF = ${vRef} V:`,
    options,
    correctId,
    explanation: `LSB = V_REF / (2^${nBits} - 1) = ${vRef} / ${levels} = ${lsbMv} mV. Max quantization error = ±0.5 LSB = ±${errMv} mV.`,
    hint: 'LSB divides V_REF by (2^N - 1), and max quantization error is ±0.5 LSB.',
  };
}

export function genUartBrrMcq(tier: DifficultyTier): CegMcqQuestion {
  const fPclkMhz = pickOne([16, 48, 80]);
  const baud = pickOne([9600, 19200, 115200]);
  const over8 = tier >= 3 && Math.random() < 0.4 ? 1 : 0;
  const usartDiv = (fPclkMhz * 1_000_000) / (8 * (2 - over8) * baud);
  const roundedDiv = Number(usartDiv.toFixed(2));
  const wrongOver = Number(((fPclkMhz * 1_000_000) / (8 * (2 - (1 - over8)) * baud)).toFixed(2));
  const { options, correctId } = buildFourUniqueOptions(String(roundedDiv), [
    String(wrongOver),
    String(Number((usartDiv / 2).toFixed(2))),
    String(Math.round((fPclkMhz * 1_000_000) / baud)),
  ]);

  return {
    kind: 'mcq',
    id: uid('gen-uart'),
    moduleId: 'arch8',
    subjectId: 'uart-usb',
    tier,
    topicTag: 'UART USARTDIV',
    prompt: `A UART peripheral uses clock f_PCLK = ${fPclkMhz} MHz with OVER8 = ${over8} (${over8 === 0 ? '16x' : '8x'} oversampling) at ${baud} baud. Compute the ideal USARTDIV value:`,
    options,
    correctId,
    explanation: `USARTDIV = f_PCLK / (8 × (2 - OVER8) × Baud) = ${fPclkMhz}×10^6 / (${8 * (2 - over8)} × ${baud}) = ${roundedDiv}.`,
    hint: 'USARTDIV = f_PCLK / (16 * Baud) when OVER8=0, or f_PCLK / (8 * Baud) when OVER8=1.',
  };
}

// ============================================================================
// Parametric Trace Generators (verified by simulateArmCode!)
// ============================================================================

export function genDisasmArrayTrace(tier: DifficultyTier): CegTraceQuestion {
  const n = 4;
  const r = pickOne([2, 3, 4, 5]);
  const baseAddr = 0x20001000;
  const initArr = [
    randInt(2, 12),
    randInt(10, 25),
    randInt(15, 35),
    randInt(20, 50),
  ];

  const useAddVariant = tier >= 3 && Math.random() < 0.45;
  const asmCode = useAddVariant
    ? `arr:\n  PUSH {R4, LR}\n  MOV R3, #0\n  B check\nloop:\n  LDR R4, [R0, R3, LSL #2]\n  LSL R4, R4, #1\n  ADD R4, R4, R2\n  STR R4, [R0, R3, LSL #2]\n  ADD R3, R3, #1\ncheck:\n  CMP R3, R1\n  BLT loop\n  POP {R4, PC}`
    : `arr:\n  PUSH {R4, LR}\n  MOV R3, #0\n  B check\nloop:\n  LDR R4, [R0, R3, LSL #2]\n  MUL R4, R2, R4\n  STR R4, [R0, R3, LSL #2]\n  ADD R3, R3, #1\ncheck:\n  CMP R3, R1\n  BLT loop\n  POP {R4, PC}`;

  const initWords: Record<number, number> = {};
  initArr.forEach((v, i) => {
    initWords[baseAddr + i * 4] = v;
  });

  const sim = simulateArmCode(asmCode, {
    initialRegs: { R0: baseAddr, R1: n, R2: r },
    initialWords: initWords,
  });

  const finalArr = initArr.map((_, i) => {
    const a = baseAddr + i * 4;
    const b0 = sim.memory[a] ?? 0;
    const b1 = sim.memory[a + 1] ?? 0;
    const b2 = sim.memory[a + 2] ?? 0;
    const b3 = sim.memory[a + 3] ?? 0;
    return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) | 0;
  });

  return {
    kind: 'trace',
    id: uid('gen-disasm-trace'),
    moduleId: 'arch4',
    subjectId: 'disasm-c',
    tier,
    topicTag: 'Disassembly Array Trace',
    prompt: `Disassembly for \`void arr(int *buf, int n, int r)\` is shown below (R0: buf, R1: n, R2: r). Called with initial array {${initArr.join(', ')}}, n = ${n}, r = ${r}. Enter the final decimal values of \`buf[0..3]\` after the function returns:`,
    codeBlock: { language: 'arm', code: asmCode, title: 'ARM T32 Disassembly' },
    initialRegs: { R0: baseAddr, R1: n, R2: r },
    initialArray: initArr,
    fields: finalArr.map((val, i) => ({
      id: `idx${i}`,
      label: `Final buf[${i}] (initial ${initArr[i]})`,
      kind: 'dec',
      expected: String(val),
      placeholder: 'Decimal',
    })),
    explanation: useAddVariant
      ? `The loop transforms every element buf[i] (i = 0..3) via \`buf[i] = 2 * buf[i] + ${r}\`, yielding {${finalArr.join(', ')}}.`
      : `The loop multiplies every element buf[i] (i = 0..3) by r = ${r} (\`buf[i] *= ${r}\`), yielding {${finalArr.join(', ')}}.`,
    solutionSteps: [
      `R0 holds base pointer buf, R1 = n = ${n}, R2 = r = ${r}, R3 is loop counter i initialized to 0.`,
      `[R0, R3, LSL #2] accesses word address buf + 4*i (each int is 4 bytes).`,
      useAddVariant
        ? `Each iteration loads buf[i], doubles it (LSL #1), adds r=${r}, and stores back to buf[i].`
        : `Each iteration loads buf[i], multiplies by r=${r}, and stores back to buf[i].`,
      `After i = 0, 1, 2, 3, CMP R3, R1 fails BLT when i == 4, and POP {R4, PC} returns {${finalArr.join(', ')}}.`,
    ],
    hint: 'Start at i = 0 (NOT 1!) and trace all 4 iterations through BLT loop.',
  };
}

export function genArmFlagAndRegTrace(tier: DifficultyTier): CegTraceQuestion {
  const r0Init = pickOne([0x77777777, 0xc0000000, 0x66666666, 0x00000064]);
  const r1Init = pickOne([0x66666666, 0x80000000, 0x55555555, 0x000000c8]);
  const seq =
    tier <= 2
      ? `ADDS R0, R0, R1`
      : pickOne([
          `ADDS R0, R0, R1\nSUBS R2, R0, R1`,
          `SUBS R0, R0, R1\nLSLS R2, R0, #1`,
          `ADDS R0, R0, R1\nEORS R0, R0, R0`,
        ]);

  const sim = simulateArmCode(seq, { initialRegs: { R0: r0Init, R1: r1Init, R2: 0 } });
  return {
    kind: 'trace',
    id: uid('gen-regflag'),
    moduleId: 'arch3',
    subjectId: 'asm-trace',
    tier,
    topicTag: 'Register & Flag Trace',
    prompt: `Trace the ARM T32 sequence below starting with R0 = ${formatHex32(r0Init)}, R1 = ${formatHex32(r1Init)}, R2 = 0x00000000. Enter the final hex value(s) and set the resulting N, Z, C, V flags:`,
    codeBlock: { language: 'arm', code: seq },
    initialRegs: { R0: r0Init, R1: r1Init, R2: 0 },
    fields: [
      { id: 'r0', label: 'Final R0 (hex)', kind: 'hex32', expected: formatHex32(sim.regs.R0), placeholder: '0x00000000' },
      ...(seq.includes('R2')
        ? [{ id: 'r2', label: 'Final R2 (hex)', kind: 'hex32' as const, expected: formatHex32(sim.regs.R2), placeholder: '0x00000000' }]
        : []),
    ],
    askFlags: { expected: sim.flags },
    explanation: `Executing step-by-step produces R0 = ${formatHex32(sim.regs.R0)}${
      seq.includes('R2') ? `, R2 = ${formatHex32(sim.regs.R2)}` : ''
    }, and flags N=${sim.flags.N}, Z=${sim.flags.Z}, C=${sim.flags.C}, V=${sim.flags.V}.`,
    solutionSteps: sim.steps.map(
      (st) => `${st.instruction} -> R0=${formatHex32(st.regs.R0)}, R2=${formatHex32(st.regs.R2)}, NZCV=${st.flags.N}${st.flags.Z}${st.flags.C}${st.flags.V}`,
    ),
    hint: 'Remember: SUBS sets C=1 when there is NO borrow, and EORS leaves V unchanged!',
  };
}

export function genMemoryEndianTrace(tier: DifficultyTier): CegTraceQuestion {
  const endian = tier >= 3 && Math.random() < 0.5 ? 'big' : 'little';
  const r0 = 0x20000000;
  const r1 = pickOne([0x12345678, 0xaabbccdd, 0xdeadbeef]);
  const code =
    tier >= 3
      ? `STR R1, [R0], #4\nSTR R1, [R0, #4]!`
      : `STR R1, [R0, #4]!`;

  const sim = simulateArmCode(code, { initialRegs: { R0: r0, R1: r1 }, endianness: endian });
  const checkAddrs =
    tier >= 3
      ? [0x20000000, 0x20000003, 0x20000008, 0x2000000b]
      : [0x20000004, 0x20000005, 0x20000006, 0x20000007];

  return {
    kind: 'trace',
    id: uid('gen-memtrace'),
    moduleId: 'arch3',
    subjectId: 'mem-addr',
    tier,
    topicTag: 'Memory Byte Trace',
    prompt: `All RAM bytes start at 0x00. Initial registers: R0 = ${formatHex32(r0)}, R1 = ${formatHex32(r1)}. Assume **${endian}-endian** byte order. Enter final R0 (32-bit hex) and the byte values (8-bit hex) at the listed addresses:`,
    codeBlock: { language: 'arm', code },
    endianness: endian,
    initialRegs: { R0: r0, R1: r1 },
    fields: [
      { id: 'r0', label: 'Final R0 (32-bit hex)', kind: 'hex32', expected: formatHex32(sim.regs.R0), placeholder: '0x20000008' },
      ...checkAddrs.map((addr) => ({
        id: `m_${addr.toString(16)}`,
        label: `Byte [${formatHex32(addr)}]`,
        kind: 'hex8' as const,
        expected: formatHex8(sim.memory[addr] ?? 0),
        placeholder: '0x00',
      })),
    ],
    explanation: `In ${endian}-endian, ${endian === 'little' ? 'LSB is stored at the lowest address' : 'MSB is stored at the lowest address'}. Final R0 = ${formatHex32(sim.regs.R0)}.`,
    solutionSteps: sim.steps.map(
      (st) => `${st.instruction} -> R0=${formatHex32(st.regs.R0)}${st.memWrite ? ` wrote ${formatHex32(st.memWrite.value)} at ${formatHex32(st.memWrite.address)}` : ''}`,
    ),
    hint: `Little-endian writes LSB first; Big-endian writes MSB first. Watch pre-index (!) vs post-index (], #4).`,
  };
}

// ============================================================================
// Curated Live-Graded Coding Problems Bank (C & ARM T32)
// ============================================================================

export const CEG_CODING_PROBLEMS: CegCodingQuestion[] = [
  // 1. Midterm Q-B Part 1: SetBias
  {
    kind: 'code',
    id: 'code-magcon-setbias',
    moduleId: 'arch2',
    subjectId: 'driver-code',
    tier: 3,
    topicTag: 'Midterm Long Q-B',
    title: 'Quantum Collider Driver: SetBias(int n, Bias_t b)',
    prompt:
      'Complete `SetBias(int n, Bias_t b)` to write the 3-bit signed integer `b` (-4 to +3, sign-extended to 8 bits in `int8_t`) into field `BIASn` for channel `n` (0 to 4) of the 32-bit `MAGCON` hardware register. Leave `Z`, `Y`, `Xn`, `FLUXn`, and all other channels untouched!',
    language: 'c',
    registerMap: MAGCON_REG_MAP,
    starterCode: `// typedef int8_t Bias_t; (-4 to +3, sign-extended!)
// Global register already defined: uint32_t MAGCON;
void SetBias(int n, Bias_t b) {
  uint32_t regVal = MAGCON;
  // TODO: Clear BIASn (3 bits at offset 6*n) and assign masked (b & 0b111)

  MAGCON = regVal;
}`,
    functionName: 'SetBias',
    testMode: 'c-driver',
    cTests: [
      {
        name: 'Channel 0 positive bias (+3), preserve Z/Y/X0/FLUX0',
        args: [0, 3],
        initialGlobals: { MAGCON: 0xe842102f },
        expectedGlobals: { MAGCON: (0xe842102f & ~0x7) | 3 },
        preserveMasks: [{ globalName: 'MAGCON', mask: ~0x7, label: 'Non-BIAS0 bits (Z,Y,Xn,FLUXn)' }],
      },
      {
        name: 'Channel 2 negative bias (-1 = 0b111), must mask sign extension!',
        args: [2, -1],
        initialGlobals: { MAGCON: 0xc0a08000 },
        expectedGlobals: { MAGCON: (0xc0a08000 & ~(0x7 << 12)) | (0x7 << 12) },
        preserveMasks: [{ globalName: 'MAGCON', mask: ~(0x7 << 12), label: 'Z, Y, X2, FLUX2, and other channels' }],
      },
      {
        name: 'Channel 4 negative bias (-4 = 0b100), must not corrupt X4/Y/Z',
        args: [4, -4],
        initialGlobals: { MAGCON: 0xef123456 },
        expectedGlobals: { MAGCON: (0xef123456 & ~(0x7 << 24)) | (0x4 << 24) },
        preserveMasks: [{ globalName: 'MAGCON', mask: ~(0x7 << 24), label: 'Bits 31..27 (Z, Y, X4, FLUX4)' }],
      },
    ],
    modelSolution: `void SetBias(int n, Bias_t b) {
  uint32_t regVal = MAGCON;
  regVal &= ~(0b111 << (6 * n));
  regVal |= (b & 0b111) << (6 * n);
  MAGCON = regVal;
}`,
    explanation:
      'Each channel occupies 6 bits (`6 * n`). First clear `BIASn` with `~(0b111 << (6*n))`, then mask `b & 0b111` to strip negative sign-extension bits before shifting into `6 * n`.',
    solutionSteps: [
      'Read MAGCON into a local uint32_t regVal.',
      'Clear the 3-bit BIASn field at bit offset 6*n: regVal &= ~(0b111 << (6 * n));',
      'Mask upper sign-extension bits of b: (b & 0b111) << (6 * n) and OR into regVal.',
      'Write regVal back to MAGCON.',
    ],
    hint: 'For negative b (e.g. -4 = 0xFFFFFFFC), shifting without `(b & 0b111)` overwrites FLUXn, Xn, Y, and Z!',
  },

  // 2. Midterm Q-B Part 2: GetFlux
  {
    kind: 'code',
    id: 'code-magcon-getflux',
    moduleId: 'arch2',
    subjectId: 'driver-code',
    tier: 2,
    topicTag: 'Midterm Long Q-B',
    title: 'Quantum Collider Driver: GetFlux(int n)',
    prompt:
      'Complete `GetFlux(int n)` to read and return the 2-bit `FLUXn` field (`OFF=0b00, POS=0b01, NEG=0b10, ERR=0b11`) for channel `n` (0 to 4) from `MAGCON`.',
    language: 'c',
    registerMap: MAGCON_REG_MAP,
    starterCode: `// typedef enum { OFF=0b00, POS=0b01, NEG=0b10, ERR=0b11 } Flux_t;
Flux_t GetFlux(int n) {
  uint32_t regVal = MAGCON;
  // TODO: Shift FLUXn to bit 0 and mask 2 bits
  return 0;
}`,
    functionName: 'GetFlux',
    testMode: 'c-driver',
    cTests: [
      {
        name: 'Channel 0 FLUX0 = NEG (0b10)',
        args: [0],
        initialGlobals: { MAGCON: 0x00000017 }, // bits 4:3 = 10
        enums: { OFF: 0, POS: 1, NEG: 2, ERR: 3 },
        expectedReturn: 2,
      },
      {
        name: 'Channel 4 FLUX4 = POS (0b01) with bit 31 (Z) = 1',
        args: [4],
        initialGlobals: { MAGCON: 0x88000000 }, // bit 27 = 1, bit 28 = 0 -> 01
        enums: { OFF: 0, POS: 1, NEG: 2, ERR: 3 },
        expectedReturn: 1,
      },
      {
        name: 'Channel 2 FLUX2 = ERR (0b11)',
        args: [2],
        initialGlobals: { MAGCON: 0xdead8fff }, // bits 16:15 = 11 (0x18000)
        enums: { OFF: 0, POS: 1, NEG: 2, ERR: 3 },
        expectedReturn: 3,
      },
    ],
    modelSolution: `Flux_t GetFlux(int n) {
  uint32_t regVal = MAGCON;
  uint32_t fieldVal = regVal >> (6 * n + 3);
  fieldVal &= 0b11;
  return fieldVal;
}`,
    explanation:
      'Channel n starts at `6 * n`, `BIASn` uses 3 bits (`+0..+2`), so `FLUXn` starts at bit `6 * n + 3`. Shift right by `(6 * n + 3)` and mask with `& 0b11`.',
    solutionSteps: [
      'Read MAGCON into uint32_t regVal.',
      'Right-shift by (6 * n + 3) to align FLUXn with bit 0.',
      'Mask with 0b11 (0x3) to isolate the 2-bit sensor value and return.',
    ],
    hint: 'BIASn is 3 bits wide, so FLUXn begins at bit `6 * n + 3`.',
  },

  // 3. STM32 GPIOA->MODER
  {
    kind: 'code',
    id: 'code-gpio-moder',
    moduleId: 'arch2',
    subjectId: 'driver-code',
    tier: 1,
    topicTag: 'STM32 GPIO Driver',
    title: 'Configure STM32 Pin Mode (GPIOA->MODER)',
    prompt:
      'Complete `SetPinMode(int pin, uint32_t mode)` to set the 2-bit mode field (`0..3`) for `pin` (`0..15`) inside `GPIOA->MODER` without disturbing any other pins.',
    language: 'c',
    registerMap: GPIO_MODER_MAP,
    starterCode: `void SetPinMode(int pin, uint32_t mode) {
  // TODO: Clear 2-bit field for pin and write (mode & 0x3)

}`,
    functionName: 'SetPinMode',
    testMode: 'c-driver',
    cTests: [
      {
        name: 'Set PA5 to Output (0b01) from reset 0xFFFFFFFF',
        args: [5, 1],
        structGlobals: { GPIOA: { MODER: 0xffffffff } },
        expectedStructGlobals: { GPIOA: { MODER: (0xffffffff & ~(0x3 << 10)) | (1 << 10) } },
        preserveMasks: [{ structName: 'GPIOA', fieldName: 'MODER', mask: ~(0x3 << 10), label: 'Other pins' }],
      },
      {
        name: 'Set PA13 to Alternate Function (0b10)',
        args: [13, 2],
        structGlobals: { GPIOA: { MODER: 0xabff00ff } },
        expectedStructGlobals: { GPIOA: { MODER: (0xabff00ff & ~(0x3 << 26)) | (2 << 26) } },
        preserveMasks: [{ structName: 'GPIOA', fieldName: 'MODER', mask: ~(0x3 << 26), label: 'Other pins' }],
      },
    ],
    modelSolution: `void SetPinMode(int pin, uint32_t mode) {
  uint32_t regVal = GPIOA->MODER;
  regVal &= ~(0x3U << (2 * pin));
  regVal |= (mode & 0x3U) << (2 * pin);
  GPIOA->MODER = regVal;
}`,
    explanation: 'Each pin uses 2 bits at offset `2 * pin`. Clear with `~(0x3 << (2 * pin))`, then OR `(mode & 0x3) << (2 * pin)`.',
    solutionSteps: [
      'Bit shift for pin is `2 * pin`.',
      'Clear 2 bits: `GPIOA->MODER &= ~(0b11 << (2 * pin));`',
      'Set 2 bits: `GPIOA->MODER |= (mode & 0b11) << (2 * pin);`',
    ],
    hint: 'Remember MODER resets to 0b11 (Analog) — you MUST clear before ORing!',
  },

  // 4. Tutorial 2 Ex 1/2: GPIOC->PUPDR
  {
    kind: 'code',
    id: 'code-gpio-pupdr',
    moduleId: 'arch2',
    subjectId: 'bit-ops',
    tier: 2,
    topicTag: 'Tutorial 2 Ex 2',
    title: 'Configure Pull-Up / Pull-Down (GPIOC->PUPDR)',
    prompt:
      'Complete `SetPinPull(int pin, uint32_t pull)` to configure `GPIOC->PUPDR` for pin `0..15` (`0=none, 1=pull-up, 2=pull-down`) while leaving other pins untouched.',
    language: 'c',
    starterCode: `void SetPinPull(int pin, uint32_t pull) {
  // TODO: Update 2-bit pull configuration at offset 2*pin in GPIOC->PUPDR

}`,
    functionName: 'SetPinPull',
    testMode: 'c-driver',
    cTests: [
      {
        name: 'PC9 Pull-Up (0b01)',
        args: [9, 1],
        structGlobals: { GPIOC: { PUPDR: 0x000c0000 } },
        expectedStructGlobals: { GPIOC: { PUPDR: (0x000c0000 & ~(0x3 << 18)) | (1 << 18) } },
      },
      {
        name: 'PC15 Pull-Down (0b10)',
        args: [15, 2],
        structGlobals: { GPIOC: { PUPDR: 0x55555555 } },
        expectedStructGlobals: { GPIOC: { PUPDR: (0x55555555 & ~(0x3 << 30)) | (2 << 30) } },
      },
    ],
    modelSolution: `void SetPinPull(int pin, uint32_t pull) {
  uint32_t regVal = GPIOC->PUPDR;
  regVal &= ~(0x3U << (2 * pin));
  regVal |= (pull & 0x3U) << (2 * pin);
  GPIOC->PUPDR = regVal;
}`,
    explanation: 'PUPDR packs 16 2-bit fields just like MODER. Clear the 2-bit field at `2 * pin`, then set `(pull & 0x3) << (2 * pin)`.',
    solutionSteps: [
      'Compute shift = 2 * pin.',
      'Clear 2 bits with `~(0x3 << (2 * pin))`.',
      'OR in `(pull & 0x3) << (2 * pin)`.',
    ],
    hint: 'Pin 9 is at bits [19:18] (`2 * 9 = 18`).',
  },

  // 5. Tutorial 2 Ex 3: RGB LED packed 6-bit driver
  {
    kind: 'code',
    id: 'code-rgb-led',
    moduleId: 'arch2',
    subjectId: 'driver-code',
    tier: 4,
    topicTag: 'Tutorial 2 Ex 3',
    title: 'Packed RGB LED Brightness Driver: SetRgbLed',
    prompt:
      'Complete `SetRgbLed(int led, uint8_t r, uint8_t g, uint8_t b)` for `led` (0 to 3). Each LED uses 6 bits in `RGBREG`: R (2 bits at +4), G (2 bits at +2), B (2 bits at +0). Preserve reserved bits [31:24] and other LEDs!',
    language: 'c',
    registerMap: RGBREG_MAP,
    starterCode: `void SetRgbLed(int led, uint8_t r, uint8_t g, uint8_t b) {
  uint32_t regVal = RGBREG;
  // TODO: Clear 6 bits at 6*led and pack r, g, b (each 2 bits)

  RGBREG = regVal;
}`,
    functionName: 'SetRgbLed',
    testMode: 'c-driver',
    cTests: [
      {
        name: 'LED 0 = (R=3, G=1, B=2)',
        args: [0, 3, 1, 2],
        initialGlobals: { RGBREG: 0xa5000000 },
        expectedGlobals: { RGBREG: 0xa5000000 | ((3 << 4) | (1 << 2) | 2) },
        preserveMasks: [{ globalName: 'RGBREG', mask: ~0x3f, label: 'Reserved bits & LEDs 1..3' }],
      },
      {
        name: 'LED 2 = (R=2, G=0, B=3), preserve reserved + neighbors',
        args: [2, 2, 0, 3],
        initialGlobals: { RGBREG: 0xff03ffff },
        expectedGlobals: { RGBREG: (0xff03ffff & ~(0x3f << 12)) | (((2 << 4) | 3) << 12) },
        preserveMasks: [{ globalName: 'RGBREG', mask: ~(0x3f << 12), label: 'Reserved bits & other LEDs' }],
      },
    ],
    modelSolution: `void SetRgbLed(int led, uint8_t r, uint8_t g, uint8_t b) {
  uint32_t regVal = RGBREG;
  uint32_t packed = ((r & 0x3U) << 4) | ((g & 0x3U) << 2) | (b & 0x3U);
  regVal &= ~(0x3FU << (6 * led));
  regVal |= packed << (6 * led);
  RGBREG = regVal;
}`,
    explanation: 'Pack the 6-bit color as `((r & 3) << 4) | ((g & 3) << 2) | (b & 3)`, clear `0x3F << (6 * led)`, and OR the packed value.',
    solutionSteps: [
      'Pack 2-bit R, G, B into a 6-bit field: ((r & 3) << 4) | ((g & 3) << 2) | (b & 3).',
      'Clear 6-bit LED slot using `~(0x3F << (6 * led))`.',
      'Shift packed value by `6 * led` and OR into regVal.',
    ],
    hint: '0b111111 = 0x3F clears all 6 bits of LED n at once.',
  },

  // 6. Tutorial 2 Ex 4: Signed 4-bit calibration getter/setter
  {
    kind: 'code',
    id: 'code-cal-get',
    moduleId: 'arch2',
    subjectId: 'bit-ops',
    tier: 5,
    topicTag: 'Tutorial 2 Ex 4',
    title: 'Signed 4-Bit Field Extraction: GetCalibrationOffset',
    prompt:
      'Complete `GetCalibrationOffset(int ch)` to extract and sign-extend the 4-bit signed offset (`-8` to `+7`) for channel `ch` (`0..3`) from `CALREG`.',
    language: 'c',
    registerMap: CALREG_MAP,
    starterCode: `int GetCalibrationOffset(int ch) {
  uint32_t raw = (CALREG >> (4 * ch)) & 0xF;
  // TODO: Sign-extend 4-bit Two's Complement value (bit 3 is sign) and return

  return 0;
}`,
    functionName: 'GetCalibrationOffset',
    testMode: 'c-driver',
    cTests: [
      { name: 'Ch 0 = +5 (0x5)', args: [0], initialGlobals: { CALREG: 0x00001235 }, expectedReturn: 5 },
      { name: 'Ch 1 = -1 (0xF)', args: [1], initialGlobals: { CALREG: 0x000000f0 }, expectedReturn: -1 },
      { name: 'Ch 3 = -8 (0x8)', args: [3], initialGlobals: { CALREG: 0xabcd8000 }, expectedReturn: -8 },
    ],
    modelSolution: `int GetCalibrationOffset(int ch) {
  int raw = (CALREG >> (4 * ch)) & 0xF;
  if (raw & 0x8) {
    raw -= 16;
  }
  return raw;
}`,
    explanation: 'After masking `& 0xF` (0..15), bit 3 (`0x8`) is the sign bit. Subtracting `16` (or `raw | ~0xF`) converts 8..15 into -8..-1.',
    solutionSteps: [
      'Shift CALREG right by 4 * ch and mask & 0xF.',
      'If sign bit 3 (0x8) is set, subtract 16 (2^4) to sign-extend to int.',
    ],
    hint: 'In 4-bit Two’s Complement, values >= 8 represent `val - 16`.',
  },

  // 7. Midterm Long Q-A: Disassembly -> C (arr)
  {
    kind: 'code',
    id: 'code-midterm-arr-c',
    moduleId: 'arch4',
    subjectId: 'disasm-c',
    tier: 3,
    topicTag: 'Midterm Long Q-A',
    title: 'Disassembly to C: arr(int *buf, int n, int r)',
    prompt:
      'Examine the ARM T32 disassembly below (`R0: buf, R1: n, R2: r`) and write the exact equivalent C function `arr`.',
    language: 'c',
    disassemblyRef: `arr:
  PUSH {R4, LR}
  MOV  R3, #0
  B    check
loop:
  LDR  R4, [R0, R3, LSL #2]
  MUL  R4, R2, R4
  STR  R4, [R0, R3, LSL #2]
  ADD  R3, R3, #1
check:
  CMP  R3, R1
  BLT  loop
  POP  {R4, PC}`,
    starterCode: `void arr(int *buf, int n, int r) {
  // TODO: Write equivalent C loop

}`,
    functionName: 'arr',
    testMode: 'c-array',
    cTests: [
      {
        name: 'Midterm sample {10, 25, 30, 50}, n=4, r=3',
        args: [[10, 25, 30, 50], 4, 3],
        arrayArgIndex: 0,
        expectedArray: [30, 75, 90, 150],
      },
      {
        name: 'Negative multiplier {4, -5, 0}, n=3, r=-2',
        args: [[4, -5, 0], 3, -2],
        arrayArgIndex: 0,
        expectedArray: [-8, 10, 0],
      },
      {
        name: 'Empty length n=0 leaves array untouched',
        args: [[7, 8], 0, 5],
        arrayArgIndex: 0,
        expectedArray: [7, 8],
      },
    ],
    modelSolution: `void arr(int *buf, int n, int r) {
  for (int i = 0; i < n; i++) {
    buf[i] *= r;
  }
}`,
    explanation:
      '`MOV R3, #0` initializes `i = 0`; `B check` jumps to `CMP R3, R1; BLT loop` (`i < n`); inside the loop `[R0, R3, LSL #2]` accesses `buf[i]` and multiplies by `r` (`R2`).',
    solutionSteps: [
      'Identify R3 as loop counter i initialized to 0.',
      'Loop condition at check: CMP R3, R1 + BLT loop -> i < n (signed).',
      'Loop body loads buf[i], multiplies by R2 (r), stores back to buf[i], and increments i.',
    ],
    hint: 'Note `MOV R3, #0` starts at index 0, and `B check` ensures n <= 0 executes 0 times!',
  },

  // 8. Disassembly -> C: Count Above Threshold
  {
    kind: 'code',
    id: 'code-disasm-count-above',
    moduleId: 'arch4',
    subjectId: 'disasm-c',
    tier: 4,
    topicTag: 'Disassembly to C',
    title: 'Disassembly to C: countAbove(int *buf, int n, int thresh)',
    prompt:
      'Examine the ARM T32 disassembly below (`R0: buf, R1: n, R2: thresh`, returns count in `R0`) and write the equivalent C function `countAbove`.',
    language: 'c',
    disassemblyRef: `countAbove:
  PUSH {R4, R5, LR}
  MOV  R3, #0          // i = 0
  MOV  R4, #0          // count = 0
  B    check
loop:
  LDR  R5, [R0, R3, LSL #2]
  CMP  R5, R2
  BLE  skip
  ADD  R4, R4, #1
skip:
  ADD  R3, R3, #1
check:
  CMP  R3, R1
  BLT  loop
  MOV  R0, R4
  POP  {R4, R5, PC}`,
    starterCode: `int countAbove(int *buf, int n, int thresh) {
  // TODO: Return how many elements in buf[0..n-1] are strictly > thresh
  return 0;
}`,
    functionName: 'countAbove',
    testMode: 'c-pure',
    cTests: [
      { name: 'Mixed values {3, 10, 5, 12, 8}, thresh=5 -> 3', args: [[3, 10, 5, 12, 8], 5, 5], expectedReturn: 3 },
      { name: 'Negative values {-5, -1, -10}, thresh=-4 -> 1', args: [[-5, -1, -10], 3, -4], expectedReturn: 1 },
      { name: 'n = 0 -> 0', args: [[10, 20], 0, 0], expectedReturn: 0 },
    ],
    modelSolution: `int countAbove(int *buf, int n, int thresh) {
  int count = 0;
  for (int i = 0; i < n; i++) {
    if (buf[i] > thresh) {
      count++;
    }
  }
  return count;
}`,
    explanation: '`CMP R5, R2; BLE skip` skips incrementing `R4` when `buf[i] <= thresh`, so `R4` counts elements strictly greater than `thresh`.',
    solutionSteps: [
      'R3 = i = 0, R4 = count = 0.',
      'BLE skip skips increment when buf[i] <= thresh -> equivalent to if (buf[i] > thresh) count++.',
      'MOV R0, R4 sets return value before POP {R4, R5, PC}.',
    ],
    hint: 'Opposite of `BLE` (<=) is strictly greater (`>`).',
  },

  // 9. Lecture 2 / Tut 9 Q7: C toUpper
  {
    kind: 'code',
    id: 'code-c-toupper',
    moduleId: 'arch1',
    subjectId: 'int-flags',
    tier: 3,
    topicTag: 'Lecture 2 / Tutorial 9',
    title: 'C String Processing: toUpper(char *pStr)',
    prompt:
      "Implement `toUpper(char *pStr)` in C to convert all lowercase ASCII characters (`'a'` to `'z'`) inside a NUL-terminated string to uppercase (`'A'` to `'Z'`) in place.",
    language: 'c',
    starterCode: `void toUpper(char *pStr) {
  // Hint: 'a' = 0x61 (97), 'A' = 0x41 (65), difference = 32
  for (int i = 0; pStr[i] != '\\0'; i++) {
    // TODO: Convert lowercase letters to uppercase

  }
}`,
    functionName: 'toUpper',
    testMode: 'c-string',
    cTests: [
      { name: '"Arm Cortex-M4!" -> "ARM CORTEX-M4!"', args: ['Arm Cortex-M4!'], stringArgIndex: 0, expectedString: 'ARM CORTEX-M4!' },
      { name: '"ceg3136" -> "CEG3136"', args: ['ceg3136'], stringArgIndex: 0, expectedString: 'CEG3136' },
      { name: 'Empty string "" -> ""', args: [''], stringArgIndex: 0, expectedString: '' },
    ],
    modelSolution: `void toUpper(char *pStr) {
  for (int i = 0; pStr[i] != '\\0'; i++) {
    if (pStr[i] >= 'a' && pStr[i] <= 'z') {
      pStr[i] -= 32;
    }
  }
}`,
    explanation: 'Check `' + "pStr[i] >= 'a' && pStr[i] <= 'z'" + '`, then subtract `32` (`' + "'a' - 'A'" + '`) or clear bit 5 (`&= ~(1 << 5)`).',
    solutionSteps: [
      'Loop until pStr[i] == 0 (NUL terminator).',
      "Only modify characters in ['a', 'z'] so digits, spaces, and existing uppercase letters stay intact.",
      'Subtract 32 (or clear bit 5) to convert to uppercase.',
    ],
    hint: 'Do NOT modify characters outside `\'a\'..\'z\'` (like spaces, numbers, or punctuation)!',
  },

  // 10. ARM T32: Bitfield Clear & Set
  {
    kind: 'code',
    id: 'code-arm-bic-orr',
    moduleId: 'arch3',
    subjectId: 'asm-trace',
    tier: 2,
    topicTag: 'ARM Bitwise Ops',
    title: 'ARM T32: Clear Bits [7:4] and Set to 0xA',
    prompt:
      'Write ARM T32 assembly instructions that modify `R0` by clearing bits `[7:4]` and setting bits `[7:4]` to `0xA` (so `0x123456FF` becomes `0x123456AF`), leaving all other bits unchanged.',
    language: 'arm',
    starterCode: `; Input/Output: R0
  ; TODO: Use BIC and ORR to replace bits [7:4] with 0xA
  BX LR`,
    functionName: 'setNibble1',
    testMode: 'arm-subroutine',
    aapcsCheck: true,
    armTests: [
      { name: '0x123456FF -> 0x123456AF', initialRegs: { R0: 0x123456ff }, expectedRegs: { R0: 0x123456af } },
      { name: '0x00000005 -> 0x000000A5', initialRegs: { R0: 0x00000005 }, expectedRegs: { R0: 0x000000a5 } },
    ],
    modelSolution: `  BIC R0, R0, #0xF0
  ORR R0, R0, #0xA0
  BX LR`,
    explanation: '`BIC R0, R0, #0xF0` clears bits [7:4] without touching other bits; `ORR R0, R0, #0xA0` writes 0xA into bits [7:4].',
    solutionSteps: [
      'Mask for bits [7:4] is 0b11110000 = 0xF0.',
      'Clear with BIC R0, R0, #0xF0.',
      'Set with ORR R0, R0, #0xA0.',
    ],
    hint: 'Use `BIC` (Bit Clear) followed by `ORR`.',
  },

  // 11. ARM T32: 64-bit Addition
  {
    kind: 'code',
    id: 'code-arm-add64',
    moduleId: 'arch3',
    subjectId: 'isa-alu',
    tier: 4,
    topicTag: 'Lecture 7 / AAPCS',
    title: 'ARM T32 Subroutine: 64-bit Addition',
    prompt:
      'Implement a 64-bit unsigned addition in ARM T32: add `(R1:R0) + (R3:R2)` where `R0`/`R2` are low 32 bits and `R1`/`R3` are high 32 bits. Return the 64-bit result in `(R1:R0)`.',
    language: 'arm',
    starterCode: `; Inputs: (R1:R0) and (R3:R2)
; Output: (R1:R0) = (R1:R0) + (R3:R2)
  ; TODO: Add low words setting carry, then add high words with carry
  BX LR`,
    functionName: 'add64',
    testMode: 'arm-subroutine',
    aapcsCheck: true,
    armTests: [
      {
        name: 'Carry propagation: 0x00000001_FFFFFFFF + 0x00000000_00000001',
        initialRegs: { R0: 0xffffffff, R1: 1, R2: 1, R3: 0 },
        expectedRegs: { R0: 0, R1: 2 },
      },
      {
        name: 'Both high & low words: 0x10000000_80000005 + 0x20000000_90000002',
        initialRegs: { R0: 0x80000005, R1: 0x10000000, R2: 0x90000002, R3: 0x20000000 },
        expectedRegs: { R0: 0x10000007, R1: 0x30000001 },
      },
    ],
    modelSolution: `  ADDS R0, R0, R2
  ADC  R1, R1, R3
  BX   LR`,
    explanation: '`ADDS` updates the C flag if the low 32-bit sum overflows 2^32 - 1; `ADC` adds `R1 + R3 + C` into `R1`.',
    solutionSteps: [
      'ADDS R0, R0, R2 computes low 32 bits and sets C.',
      'ADC R1, R1, R3 adds high 32 bits plus carry-in C.',
      'BX LR returns.',
    ],
    hint: 'Remember the S suffix on the first ADD!',
  },

  // 12. Tutorial 9 Q10: Fix Buggy strcpy
  {
    kind: 'code',
    id: 'code-arm-fix-strcpy',
    moduleId: 'arch3',
    subjectId: 'asm-trace',
    tier: 3,
    topicTag: 'Tutorial 9 Q10',
    title: 'Debug ARM T32 Subroutine: Fix Buggy strcpy',
    prompt:
      'Fix all errors in this buggy `strcpy(char *dst, char *src)` implementation (`R0: dst`, `R1: src`). Hint: check memory transfer width and subroutine return!',
    language: 'arm',
    starterCode: `; void strcpy(char *dst, char *src) -> R0: dst, R1: src
strcpy:
loop:
  LDR  R2, [R1]
  STR  R2, [R0]
  ADD  R1, #1
  ADD  R0, #1
  CMP  R2, #0
  BNE  loop`,
    functionName: 'strcpy',
    testMode: 'arm-subroutine',
    aapcsCheck: true,
    armTests: [
      {
        name: 'Copy "Hello!" including NUL byte',
        initialRegs: { R0: 0x20002000 },
        initialString: { ptrReg: 'R1', baseAddr: 0x20001000, text: 'Hello!' },
        expectedString: { baseAddr: 0x20002000, text: 'Hello!' },
      },
      {
        name: 'Copy empty string ""',
        initialRegs: { R0: 0x20002000 },
        initialString: { ptrReg: 'R1', baseAddr: 0x20001000, text: '' },
        expectedString: { baseAddr: 0x20002000, text: '' },
      },
    ],
    modelSolution: `strcpy:
loop:
  LDRB R2, [R1], #1
  STRB R2, [R0], #1
  CMP  R2, #0
  BNE  loop
  BX   LR`,
    explanation: 'Replaced 32-bit `LDR`/`STR` with byte-wide `LDRB`/`STRB` and added `BX LR` at the end so the subroutine returns cleanly.',
    solutionSteps: [
      'Change LDR -> LDRB and STR -> STRB so only 1 char byte is loaded/stored.',
      'Use post-index or keep ADD R1, #1 / ADD R0, #1.',
      'Add BX LR after BNE loop so execution returns to caller.',
    ],
    hint: 'Characters are 1 byte (`LDRB`/`STRB`), and every subroutine must end with `BX LR`!',
  },

  // 13. Tutorial 4 Ex 1: ARM abs_val
  {
    kind: 'code',
    id: 'code-arm-abs',
    moduleId: 'arch4',
    subjectId: 'disasm-c',
    tier: 2,
    topicTag: 'Tutorial 4 Ex 1',
    title: 'ARM T32 Subroutine: int abs_val(int x)',
    prompt:
      'Write an AAPCS-compliant ARM T32 subroutine `abs_val` that takes a signed 32-bit integer in `R0` and returns `|x|` in `R0`.',
    language: 'arm',
    starterCode: `; int abs_val(int x) -> Input/Output: R0
abs_val:
  ; TODO: If R0 < 0, negate it (0 - R0)
  BX LR`,
    functionName: 'abs_val',
    testMode: 'arm-subroutine',
    aapcsCheck: true,
    armTests: [
      { name: 'abs_val(-42) == 42', initialRegs: { R0: -42 }, expectedRegs: { R0: 42 } },
      { name: 'abs_val(17) == 17', initialRegs: { R0: 17 }, expectedRegs: { R0: 17 } },
      { name: 'abs_val(0) == 0', initialRegs: { R0: 0 }, expectedRegs: { R0: 0 } },
    ],
    modelSolution: `abs_val:
  CMP R0, #0
  IT  LT
  RSBLT R0, R0, #0
  BX  LR`,
    explanation: '`CMP R0, #0` checks sign; `IT LT` + `RSBLT R0, R0, #0` (or `BGE done / RSB R0, R0, #0`) negates negative inputs.',
    solutionSteps: [
      'CMP R0, #0 sets N flag if R0 < 0.',
      'Use IT LT + RSBLT R0, R0, #0 (or BGE done; RSB R0, R0, #0).',
      'Return with BX LR.',
    ],
    hint: 'Remember: in T32, `RSBLT` must be preceded by `IT LT` (or use `BGE done` around `RSB`).',
  },

  // 14. ARM T32 sum_array (AAPCS callee-saved test!)
  {
    kind: 'code',
    id: 'code-arm-sum-array',
    moduleId: 'arch4',
    subjectId: 'disasm-c',
    tier: 4,
    topicTag: 'AAPCS Subroutine Coding',
    title: 'ARM T32 Subroutine: int sum_array(int *buf, int n)',
    prompt:
      'Write an AAPCS-compliant ARM T32 subroutine `sum_array(int *buf, int n)` (`R0: buf`, `R1: n`) returning the sum of all `n` integers in `R0`. If you use `R4..R11`, you MUST preserve them on the stack!',
    language: 'arm',
    starterCode: `; int sum_array(int *buf, int n) -> R0: buf, R1: n, returns sum in R0
sum_array:
  PUSH {R4, LR}
  ; TODO: Sum buf[0..n-1] and return result in R0
  POP  {R4, PC}`,
    functionName: 'sum_array',
    testMode: 'arm-subroutine',
    aapcsCheck: true,
    armTests: [
      {
        name: 'Sum {10, 20, -5, 15} -> 40',
        initialRegs: { R1: 4 },
        initialArray: { ptrReg: 'R0', baseAddr: 0x20001000, values: [10, 20, -5, 15] },
        expectedRegs: { R0: 40 },
      },
      {
        name: 'Empty n = 0 -> 0',
        initialRegs: { R1: 0 },
        initialArray: { ptrReg: 'R0', baseAddr: 0x20001000, values: [99] },
        expectedRegs: { R0: 0 },
      },
    ],
    modelSolution: `sum_array:
  PUSH {R4, LR}
  MOV  R2, #0
  MOV  R3, #0
  B    chk
lp:
  LDR  R4, [R0, R3, LSL #2]
  ADD  R2, R2, R4
  ADD  R3, R3, #1
chk:
  CMP  R3, R1
  BLT  lp
  MOV  R0, R2
  POP  {R4, PC}`,
    explanation: 'Save R4 & LR in prologue, accumulate sum in R2 while iterating `i` in R3 (`0..n-1`), move sum to R0, and restore R4 & PC.',
    solutionSteps: [
      'PUSH {R4, LR} preserves callee-saved R4.',
      'Loop R3 = 0 .. n-1 loading [R0, R3, LSL #2] into R4 and adding to R2.',
      'Move R2 to R0 and POP {R4, PC}.',
    ],
    hint: 'Keep pointer in R0 intact during the loop or use a scratch accumulator R2, then `MOV R0, R2` at the end.',
  },

  // 15. ARM T32 my_strlen
  {
    kind: 'code',
    id: 'code-arm-strlen',
    moduleId: 'arch4',
    subjectId: 'disasm-c',
    tier: 5,
    topicTag: 'Lecture 2 / Tutorial 4',
    title: 'ARM T32 Subroutine: int my_strlen(char *s)',
    prompt:
      'Write an AAPCS-compliant ARM T32 subroutine `my_strlen(char *s)` (`R0: s`) that returns the number of characters before the NUL terminator (`0x00`) in `R0`.',
    language: 'arm',
    starterCode: `; int my_strlen(char *s) -> R0: s, returns length in R0
my_strlen:
  ; TODO: Count non-NUL bytes using LDRB and return count in R0
  BX LR`,
    functionName: 'my_strlen',
    testMode: 'arm-subroutine',
    aapcsCheck: true,
    armTests: [
      {
        name: 'my_strlen("ARM") == 3',
        initialString: { ptrReg: 'R0', baseAddr: 0x20001000, text: 'ARM' },
        expectedRegs: { R0: 3 },
      },
      {
        name: 'my_strlen("") == 0',
        initialString: { ptrReg: 'R0', baseAddr: 0x20001000, text: '' },
        expectedRegs: { R0: 0 },
      },
    ],
    modelSolution: `my_strlen:
  MOV  R1, #0
  B    chk
lp:
  ADD  R1, R1, #1
chk:
  LDRB R2, [R0, R1]
  CMP  R2, #0
  BNE  lp
  MOV  R0, R1
  BX   LR`,
    explanation: 'Use scratch registers R1 (counter) and R2 (byte loaded via `LDRB R2, [R0, R1]`). When `R2 == 0`, return `R1` in `R0`.',
    solutionSteps: [
      'Initialize length R1 = 0.',
      'Load byte at [R0, R1] with LDRB.',
      'Loop while byte != 0, incrementing R1, then MOV R0, R1 and BX LR.',
    ],
    hint: 'Use `LDRB R2, [R0, R1]` so R0 stays pointing to the start and only scratch registers R1/R2 are used.',
  },

  // 16. ISR Coding: EXTI3_IRQHandler
  {
    kind: 'code',
    id: 'code-isr-exti3',
    moduleId: 'arch5',
    subjectId: 'isr-coding',
    tier: 3,
    topicTag: 'Lecture 15 EXTI ISR',
    title: 'External Interrupt ISR: EXTI3_IRQHandler',
    prompt:
      'Complete `EXTI3_IRQHandler(void)`: check if bit 3 (`1U << 3`) of `EXTI->PR1` is set. If set, set `buttonPressed = 1` and clear bit 3 using `EXTI->PR1 &= ~(1U << 3);` (modeled active-high flag bit here) without modifying any other bits.',
    language: 'c',
    starterCode: `// Globals: EXTI->PR1 (pending flags), buttonPressed (volatile int)
// Model clearing bit 3 in this simulator with: EXTI->PR1 &= ~(1U << 3);
void EXTI3_IRQHandler(void) {
  // TODO: Check bit 3 of EXTI->PR1; if set, set buttonPressed = 1 and clear bit 3

}`,
    functionName: 'EXTI3_IRQHandler',
    testMode: 'c-driver',
    cTests: [
      {
        name: 'PR1 bit 3 pending -> buttonPressed=1 and bit 3 cleared (preserve other bits)',
        args: [],
        initialGlobals: { buttonPressed: 0 },
        structGlobals: { EXTI: { PR1: 0x00000018 } }, // bits 4 and 3 set
        expectedGlobals: { buttonPressed: 1 },
        expectedStructGlobals: { EXTI: { PR1: 0x00000010 } },
        preserveMasks: [{ structName: 'EXTI', fieldName: 'PR1', mask: ~(1 << 3), label: 'Other EXTI pending bits' }],
      },
      {
        name: 'PR1 bit 3 NOT pending -> leave buttonPressed=0 and PR1 unchanged',
        args: [],
        initialGlobals: { buttonPressed: 0 },
        structGlobals: { EXTI: { PR1: 0x00000004 } },
        expectedGlobals: { buttonPressed: 0 },
        expectedStructGlobals: { EXTI: { PR1: 0x00000004 } },
      },
    ],
    modelSolution: `void EXTI3_IRQHandler(void) {
  if (EXTI->PR1 & (1U << 3)) {
    buttonPressed = 1;
    EXTI->PR1 &= ~(1U << 3);
  }
}`,
    explanation:
      'Check `(EXTI->PR1 & (1 << 3))`, set the volatile flag `buttonPressed = 1`, and clear bit 3 without disturbing adjacent pending lines (note: on real STM32 silicon PR1 is rc_w1 where writing `EXTI->PR1 = (1 << 3)` clears bit 3 without read-modify-write).',
    solutionSteps: [
      'Test `(EXTI->PR1 & (1U << 3))` so spurious calls do not trigger false presses.',
      'Set `buttonPressed = 1;` inside the guard.',
      'Clear bit 3 (`EXTI->PR1 &= ~(1U << 3);` in this simulator model).',
    ],
    hint: 'Only set `buttonPressed = 1` and clear bit 3 IF `(EXTI->PR1 & (1 << 3))` is true.',
  },

  // 17. ISR Coding: TIM4_IRQHandler (Lec 17 p43)
  {
    kind: 'code',
    id: 'code-isr-tim4',
    moduleId: 'arch5',
    subjectId: 'isr-coding',
    tier: 4,
    topicTag: 'Lecture 17 Timer ISR',
    title: 'Multi-Source Timer ISR: TIM4_IRQHandler',
    prompt:
      'Complete `TIM4_IRQHandler(void)`: if `TIM4->SR & TIM_SR_UIF` is set, clear ONLY `TIM_SR_UIF` and increment `overflows`; else if `TIM4->SR & TIM_SR_CC1IF` is set, clear ONLY `TIM_SR_CC1IF` and increment `captures`.',
    language: 'c',
    starterCode: `// Constants defined: TIM_SR_UIF = 0x1, TIM_SR_CC1IF = 0x2
// Globals: TIM4->SR, overflows, captures
void TIM4_IRQHandler(void) {
  // TODO: Check UIF and CC1IF, clear only the handled flag (rc_w0: &= ~flag)

}`,
    functionName: 'TIM4_IRQHandler',
    testMode: 'c-driver',
    cTests: [
      {
        name: 'UIF flag active (SR=0x05) -> overflows++ and UIF cleared',
        args: [],
        enums: { TIM_SR_UIF: 1, TIM_SR_CC1IF: 2 },
        initialGlobals: { overflows: 2, captures: 0 },
        structGlobals: { TIM4: { SR: 0x05 } },
        expectedGlobals: { overflows: 3, captures: 0 },
        expectedStructGlobals: { TIM4: { SR: 0x04 } },
      },
      {
        name: 'CC1IF flag active (SR=0x06) -> captures++ and CC1IF cleared',
        args: [],
        enums: { TIM_SR_UIF: 1, TIM_SR_CC1IF: 2 },
        initialGlobals: { overflows: 2, captures: 4 },
        structGlobals: { TIM4: { SR: 0x06 } },
        expectedGlobals: { overflows: 2, captures: 5 },
        expectedStructGlobals: { TIM4: { SR: 0x04 } },
      },
    ],
    modelSolution: `void TIM4_IRQHandler(void) {
  if (TIM4->SR & TIM_SR_UIF) {
    TIM4->SR &= ~TIM_SR_UIF;
    overflows++;
  } else if (TIM4->SR & TIM_SR_CC1IF) {
    TIM4->SR &= ~TIM_SR_CC1IF;
    captures++;
  }
}`,
    explanation: 'Because multiple timer events share `TIM4_IRQHandler`, test each flag bit in `TIM4->SR` and clear with `&= ~flag`.',
    solutionSteps: [
      'Test `if (TIM4->SR & TIM_SR_UIF)` -> clear UIF and increment `overflows`.',
      'Test `else if (TIM4->SR & TIM_SR_CC1IF)` -> clear CC1IF and increment `captures`.',
    ],
    hint: 'Never assign `TIM4->SR = 0;` — that would erase unrelated event flags!',
  },

  // 18. SysTick Reload Function
  {
    kind: 'code',
    id: 'code-systick-fn',
    moduleId: 'arch6',
    subjectId: 'systick-calc',
    tier: 3,
    topicTag: 'Lecture 16 SysTick',
    title: 'SysTick Reload Calculator: SysTick_CalcReload',
    prompt:
      'Complete `SysTick_CalcReload(uint32_t cpuHz, uint32_t tickHz)` to return the exact 24-bit `SysTick->LOAD` value for a periodic interrupt at `tickHz` Hz. Return `0` if `tickHz == 0` or if the reload value exceeds 24 bits (`> 0x00FFFFFF`).',
    language: 'c',
    starterCode: `uint32_t SysTick_CalcReload(uint32_t cpuHz, uint32_t tickHz) {
  // TODO: Compute (cpuHz / tickHz) - 1 with 24-bit bounds check
  return 0;
}`,
    functionName: 'SysTick_CalcReload',
    testMode: 'c-pure',
    cTests: [
      { name: '80 MHz, 1000 Hz (1 ms) -> 79999', args: [80000000, 1000], expectedReturn: 79999 },
      { name: '16 MHz, 100 Hz (10 ms) -> 159999', args: [16000000, 100], expectedReturn: 159999 },
      { name: '80 MHz, 1 Hz overflows 24 bits -> 0', args: [80000000, 1], expectedReturn: 0 },
    ],
    modelSolution: `uint32_t SysTick_CalcReload(uint32_t cpuHz, uint32_t tickHz) {
  if (tickHz == 0) return 0;
  uint32_t ticks = cpuHz / tickHz;
  if (ticks == 0 || ticks - 1 > 0x00FFFFFF) return 0;
  return ticks - 1;
}`,
    explanation: 'Since SysTick counts down `ticks` cycles from `LOAD` to `0`, `LOAD = (cpuHz / tickHz) - 1`, bounded by `0x00FFFFFF` (16,777,215).',
    solutionSteps: [
      'Guard against tickHz == 0.',
      'Compute ticks = cpuHz / tickHz, then reload = ticks - 1.',
      'Return 0 if reload > 0x00FFFFFF.',
    ],
    hint: '24-bit maximum is `0x00FFFFFF`.',
  },

  // 19. PWM CCR Calculation
  {
    kind: 'code',
    id: 'code-pwm-ccr',
    moduleId: 'arch7',
    subjectId: 'pwm-timing',
    tier: 3,
    topicTag: 'Lecture 17 PWM',
    title: 'PWM Compare Value: PWM_CalcCCR',
    prompt:
      'For an up-counting PWM Mode 1 timer with period `(arr + 1)` ticks, complete `PWM_CalcCCR(uint32_t arr, uint32_t dutyPct)` to compute the integer `CCR` compare value for `dutyPct` (`0..100`) using integer arithmetic `((arr + 1) * dutyPct) / 100`.',
    language: 'c',
    starterCode: `uint32_t PWM_CalcCCR(uint32_t arr, uint32_t dutyPct) {
  // TODO: Clamp dutyPct to 100 and return integer CCR for up-counting Mode 1
  return 0;
}`,
    functionName: 'PWM_CalcCCR',
    testMode: 'c-pure',
    cTests: [
      { name: 'ARR=99, 25% duty -> CCR=25', args: [99, 25], expectedReturn: 25 },
      { name: 'ARR=999, 75% duty -> CCR=750', args: [999, 75], expectedReturn: 750 },
      { name: 'ARR=19, 120% clamped to 100% -> CCR=20', args: [19, 120], expectedReturn: 20 },
    ],
    modelSolution: `uint32_t PWM_CalcCCR(uint32_t arr, uint32_t dutyPct) {
  if (dutyPct > 100) dutyPct = 100;
  return ((arr + 1) * dutyPct) / 100;
}`,
    explanation: 'Up-counting PWM Mode 1 has Period = `arr + 1`, so `CCR = ((arr + 1) * dutyPct) / 100`.',
    solutionSteps: [
      'Clamp dutyPct <= 100.',
      'Multiply (arr + 1) * dutyPct before dividing by 100 to preserve integer precision.',
    ],
    hint: 'Always multiply before integer division in embedded C!',
  },

  // 20. SPI Gyro Header Builder (Lec 11 p27)
  {
    kind: 'code',
    id: 'code-spi-gyro',
    moduleId: 'arch8',
    subjectId: 'i2c-spi',
    tier: 3,
    topicTag: 'Lecture 11 SPI Gyro',
    title: 'SPI Sensor Command Byte: SPI_BuildGyroHeader',
    prompt:
      'Complete `SPI_BuildGyroHeader(int isRead, int multiByte, uint8_t addr)` for the STM32L4 Gyro sensor: bit 7 is `R/W` (`1=Read, 0=Write`), bit 6 is `M/S` (`1=multi, 0=single`), and bits `[5:0]` are the 6-bit register address `addr`.',
    language: 'c',
    starterCode: `uint8_t SPI_BuildGyroHeader(int isRead, int multiByte, uint8_t addr) {
  // TODO: Pack R/W (bit 7), M/S (bit 6), and 6-bit addr ([5:0])
  return 0;
}`,
    functionName: 'SPI_BuildGyroHeader',
    testMode: 'c-pure',
    cTests: [
      { name: 'Read, Multi-byte, addr=0x28 -> 0xE8', args: [1, 1, 0x28], expectedReturn: 0xe8 },
      { name: 'Write, Single-byte, addr=0x20 -> 0x20', args: [0, 0, 0x20], expectedReturn: 0x20 },
      { name: 'Read, Single-byte, addr=0xFF (masked 6-bit) -> 0xBF', args: [1, 0, 0xff], expectedReturn: 0xbf },
    ],
    modelSolution: `uint8_t SPI_BuildGyroHeader(int isRead, int multiByte, uint8_t addr) {
  uint8_t cmd = addr & 0x3F;
  if (isRead) cmd |= (1 << 7);
  if (multiByte) cmd |= (1 << 6);
  return cmd;
}`,
    explanation: 'Mask `addr & 0x3F` (6 bits), set bit 7 if `isRead` is truthy, and set bit 6 if `multiByte` is truthy.',
    solutionSteps: [
      'Mask addr to 6 bits with & 0x3F.',
      'Set bit 7 (0x80) when isRead != 0, and bit 6 (0x40) when multiByte != 0.',
    ],
    hint: '0b00111111 = 0x3F masks the 6-bit register address.',
  },
];

// ============================================================================
// Master Practice Question Dispatcher
// ============================================================================

const PARAMETRIC_MCQ_BY_SUBJECT: Record<string, Array<(tier: DifficultyTier) => CegMcqQuestion>> = {
  'int-flags': [genStringLengthMcq],
  'q-fixed': [genQFormatMcq],
  'ieee754': [genIeee754Mcq],
  'mcu-mmio': [genLedCircuitMcq],
  'isa-alu': [genNzcvFlagMcq],
  'mem-addr': [genAddressingMcq],
  'nvic-exti': [genNvicIserMcq],
  'systick-calc': [genSysTickMcq],
  'pwm-timing': [genPwmMathMcq],
  'adc-dac': [genAdcCalcMcq],
  'uart-usb': [genUartBrrMcq],
};

const TRACE_BY_SUBJECT: Record<string, Array<(tier: DifficultyTier) => CegTraceQuestion>> = {
  'mem-addr': [genMemoryEndianTrace],
  'asm-trace': [genArmFlagAndRegTrace, genMemoryEndianTrace],
  'isa-alu': [genArmFlagAndRegTrace],
  'disasm-c': [genDisasmArrayTrace],
  'ctrl-it': [genArmFlagAndRegTrace],
  'aapcs-stack': [genDisasmArrayTrace],
};

export function generateCegPracticeQuestion(
  moduleId: CegModuleId,
  subjectId: string,
  tier: DifficultyTier,
  modeFilter: CegQuestionModeFilter = 'all',
  seenIds: Set<string> = new Set(),
): CegPracticeQuestion {
  const staticMcqs = CEG_MCQ_BANK.filter(
    (q) => q.moduleId === moduleId && q.subjectId === subjectId,
  );
  const paramMcqFns = PARAMETRIC_MCQ_BY_SUBJECT[subjectId] ?? [];
  const traceFns = TRACE_BY_SUBJECT[subjectId] ?? [];
  const subjCodeQs = CEG_CODING_PROBLEMS.filter(
    (q) => q.moduleId === moduleId && q.subjectId === subjectId,
  );
  const modCodeQs = CEG_CODING_PROBLEMS.filter((q) => q.moduleId === moduleId);

  const pickMcq = (): CegMcqQuestion => {
    if (paramMcqFns.length > 0 && (staticMcqs.length === 0 || Math.random() < 0.5)) {
      return pickOne(paramMcqFns)(tier);
    }
    const unseen = staticMcqs.filter((q) => !seenIds.has(q.id));
    const tierPool = (unseen.length > 0 ? unseen : staticMcqs).filter((q) => q.tier <= tier + 1);
    const finalPool = tierPool.length > 0 ? tierPool : unseen.length > 0 ? unseen : staticMcqs;
    if (finalPool.length > 0) return pickOne(finalPool);
    // Module fallback if subject ever had no curated MCQs
    const modMcqs = CEG_MCQ_BANK.filter((q) => q.moduleId === moduleId);
    return pickOne(modMcqs.length > 0 ? modMcqs : CEG_MCQ_BANK);
  };

  const pickTrace = (): CegTraceQuestion => {
    if (traceFns.length > 0) return pickOne(traceFns)(tier);
    // Fallback to module-wide trace or general ARM trace
    if (moduleId === 'arch4') return genDisasmArrayTrace(tier);
    return Math.random() < 0.5 ? genArmFlagAndRegTrace(tier) : genMemoryEndianTrace(tier);
  };

  const pickCode = (): CegCodingQuestion | null => {
    const pool = subjCodeQs.length > 0 ? subjCodeQs : modCodeQs;
    if (pool.length === 0) return null;
    const unseen = pool.filter((q) => !seenIds.has(q.id));
    return pickOne(unseen.length > 0 ? unseen : pool);
  };

  if (modeFilter === 'mcq') return pickMcq();
  if (modeFilter === 'trace') return pickTrace();
  if (modeFilter === 'code') {
    const c = pickCode();
    if (c) return c;
    return pickTrace();
  }

  // 'all' (Mixed): tailor distribution to subject nature
  const codingHeavy = ['driver-code', 'disasm-c', 'isr-coding'].includes(subjectId);
  const traceHeavy = ['mem-addr', 'asm-trace'].includes(subjectId);
  const roll = Math.random();

  if (codingHeavy) {
    const hasCode = subjCodeQs.length > 0 || modCodeQs.length > 0;
    if (hasCode && roll < (tier >= 2 ? 0.5 : 0.4)) {
      const c = pickCode();
      if (c) return c;
    }
    if (traceFns.length > 0 && roll < 0.72) return pickTrace();
    return pickMcq();
  }

  if (traceHeavy) {
    if (roll < 0.4 && traceFns.length > 0) return pickTrace();
    if (roll < 0.58 && subjCodeQs.length > 0) {
      const c = pickCode();
      if (c) return c;
    }
    return pickMcq();
  }

  if (subjCodeQs.length > 0 && roll < 0.25) {
    const c = pickCode();
    if (c) return c;
  }
  if (traceFns.length > 0 && roll < 0.35) {
    return pickTrace();
  }
  return pickMcq();
}
