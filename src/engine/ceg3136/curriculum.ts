import type { ModuleSubjectMeta } from '../types';
import type { CegAppProgress, CegModuleId, CegModuleMeta } from './types';

export const CEG_CURRICULUM_MODULES: CegModuleMeta[] = [
  {
    id: 'arch1',
    phase: 1,
    number: 1,
    shortTitle: 'Data & Number Formats',
    title: 'Data Representation, Fixed-Point Q-Format & IEEE 754',
    lectureRef: 'Lectures 2–3 · Tutorial 9',
    textbookRef: 'Zhu Ch. 1–2',
    description:
      'Unsigned vs. Two’s Complement arithmetic, carry vs. overflow, ASCII & NUL-terminated C strings, Qm.n / UQm.n fixed-point scaling, and IEEE 754 single-precision floats & rounding modes.',
    targetDrills: 5,
    badgeName: 'Binary Precision Seal',
    badgeSubtitle: 'Mastered integer ranges, Q-format arithmetic, and IEEE 754 encoding',
    subjects: [
      { id: 'int-flags', label: "1. Integers, 2's Complement & Strings" },
      { id: 'q-fixed', label: '2. Fixed-Point Qm.n & UQm.n' },
      { id: 'ieee754', label: '3. IEEE 754 Floating-Point' },
    ],
  },
  {
    id: 'arch2',
    phase: 1,
    number: 2,
    shortTitle: 'MCU, GPIO & Bitfield Drivers',
    title: 'MCU Bus Architecture, MMIO, GPIO & Bare-Metal Bitfields',
    lectureRef: 'Lectures 4–5 · Tutorials 2–3',
    textbookRef: 'Zhu Ch. 12 & 14',
    description:
      'MPUs vs. MCUs, Harvard AHB/APB buses, Cortex-M memory map, GPIO MODER/OTYPER/PUPDR/IDR/ODR, push-pull vs. open-drain LED sizing, and bare-metal C register bitfield drivers.',
    targetDrills: 5,
    badgeName: 'Bare-Metal Driver Seal',
    badgeSubtitle: 'Mastered MMIO bitfield masking, GPIO hardware, and register drivers',
    subjects: [
      { id: 'mcu-mmio', label: '1. MCU Bus, Memory Map & GPIO/LEDs' },
      { id: 'bit-ops', label: '2. Bitwise Masking & Signed Fields' },
      { id: 'driver-code', label: '3. Bare-Metal Register Driver Coding' },
    ],
  },
  {
    id: 'arch3',
    phase: 1,
    number: 3,
    shortTitle: 'ARM T32 ISA & Memory',
    title: 'ARM Cortex-M T32 ISA, NZCV Flags & Memory Addressing',
    lectureRef: 'Lectures 6–8 · Tutorial 9',
    textbookRef: 'Zhu Ch. 3–6',
    description:
      'RISC vs. CISC philosophy, AArch32 & T32 instruction sets, ALU & barrel shifter, S-suffix NZCV flags, endianness, immediate/pre/post-index LDR/STR, and LDM/STM block transfers.',
    targetDrills: 5,
    badgeName: 'Cortex-M Datapath Crest',
    badgeSubtitle: 'Mastered T32 ALU flags, endianness, and multi-register addressing',
    subjects: [
      { id: 'isa-alu', label: '1. RISC/CISC, Registers & NZCV Flags' },
      { id: 'mem-addr', label: '2. Endianness, Addressing & LDM/STM' },
      { id: 'asm-trace', label: '3. Assembly Tracing & Debugging' },
    ],
  },
  {
    id: 'arch4',
    phase: 1,
    number: 4,
    shortTitle: 'Control Flow, AAPCS & C',
    title: 'Branching, IT Blocks, AAPCS Stack & Disassembly',
    lectureRef: 'Lectures 9–10, 13 · Tutorials 1, 4',
    textbookRef: 'Zhu Ch. 7–9',
    description:
      'Signed vs. unsigned branches, If-Then (IT) blocks, bare-metal toolchain stages, Full Descending Stack, AAPCS calling convention (R0–R3 vs. R4–R11), volatile & struct padding, and C↔ARM disassembly.',
    targetDrills: 5,
    badgeName: 'AAPCS Stack Crest',
    badgeSubtitle: 'Mastered AAPCS stack frames, IT blocks, and C↔T32 disassembly',
    subjects: [
      { id: 'ctrl-it', label: '1. Branching, Condition Codes & IT' },
      { id: 'aapcs-stack', label: '2. AAPCS, Stack & Embedded C' },
      { id: 'disasm-c', label: '3. Disassembly to C & Subroutines' },
    ],
  },
  {
    id: 'arch5',
    phase: 2,
    number: 5,
    shortTitle: 'Interrupts & NVIC',
    title: 'Exceptions, Auto-Stacking, NVIC Priorities & ISRs',
    lectureRef: 'Lectures 14–15',
    textbookRef: 'Zhu Ch. 11 & 15',
    description:
      'Exception vector table, Thread vs. Handler mode, MSP vs. PSP, automatic 8-register stacking & EXC_RETURN, NVIC ISER/priority grouping, PRIMASK/BASEPRI, EXTI configuration, and safe ISRs.',
    targetDrills: 5,
    badgeName: 'Interrupt Vector Crest',
    badgeSubtitle: 'Mastered Cortex-M auto-stacking, NVIC control, and volatile ISRs',
    subjects: [
      { id: 'isr-stacking', label: '1. Vector Table, Auto-Stacking & MSP/PSP' },
      { id: 'nvic-exti', label: '2. NVIC Priority, Masking & EXTI' },
      { id: 'isr-coding', label: '3. Writing Safe ISRs & Volatile Sync' },
    ],
  },
  {
    id: 'arch6',
    phase: 2,
    number: 6,
    shortTitle: 'DMA & SysTick Timer',
    title: 'Direct Memory Access (DMA) & ARM SysTick System Timer',
    lectureRef: 'Lecture 16',
    textbookRef: 'Zhu Ch. 13 & 21',
    description:
      'Programmed I/O vs. DMA bus matrix concurrency, flow-through vs. fly-by transfers, circular vs. linear DMA buffers, and 24-bit SysTick CTRL/LOAD/VAL reload arithmetic.',
    targetDrills: 5,
    badgeName: 'Bus & SysTick Crest',
    badgeSubtitle: 'Mastered DMA bus offloading and deterministic SysTick timing',
    subjects: [
      { id: 'dma-engine', label: '1. PIO vs DMA & Transfer Modes' },
      { id: 'systick-calc', label: '2. SysTick 24-bit Counter & Reload' },
    ],
  },
  {
    id: 'arch7',
    phase: 2,
    number: 7,
    shortTitle: 'Timers, PWM & Capture',
    title: 'General-Purpose Timers, PWM Waveforms & Input Capture',
    lectureRef: 'Lecture 17',
    textbookRef: 'Zhu Ch. 16',
    description:
      'Up/down/center-aligned timer counting, PSC, ARR/ARPE sync preload, CCR compare match, PWM Mode 1 vs. 2 period & duty cycle formulas, input capture prescalers, and TIMx->SR ISR flags.',
    targetDrills: 5,
    badgeName: 'PWM Waveform Crest',
    badgeSubtitle: 'Mastered edge/center PWM timing and input capture timers',
    subjects: [
      { id: 'pwm-timing', label: '1. Timer Counting Modes & PWM Math' },
      { id: 'input-capture', label: '2. Input Capture & Timer IRQs' },
    ],
  },
  {
    id: 'arch8',
    phase: 2,
    number: 8,
    shortTitle: 'ADC/DAC & Serial Comms',
    title: 'Analog Interfacing (ADC/DAC) & Serial Buses (I2C, SPI, UART, USB)',
    lectureRef: 'Lectures 11–12, 18',
    textbookRef: 'Zhu Ch. 17–20 & 22',
    description:
      'SAR ADC resolution, LSB & ±0.5 LSB quantization error, RC sampling time & T_ADC, R-2R DACs, open-drain I2C arbitration, full-duplex SPI CPOL/CPHA, UART framing & BRR, and USB enumeration.',
    targetDrills: 5,
    badgeName: 'Embedded Systems Crown',
    badgeSubtitle: 'Mastered mixed-signal conversion and embedded serial protocols',
    subjects: [
      { id: 'adc-dac', label: '1. ADC Resolution, SAR Timing & DAC' },
      { id: 'i2c-spi', label: '2. I2C & SPI Serial Protocols' },
      { id: 'uart-usb', label: '3. UART Framing, Baud Rate & USB' },
    ],
  },
];

export const ALL_CEG_MOD_IDS: CegModuleId[] = [
  'arch1',
  'arch2',
  'arch3',
  'arch4',
  'arch5',
  'arch6',
  'arch7',
  'arch8',
];

export const DEFAULT_CEG_ACTIVE_SUBJECTS: Record<CegModuleId, string> = {
  arch1: 'int-flags',
  arch2: 'mcu-mmio',
  arch3: 'isa-alu',
  arch4: 'ctrl-it',
  arch5: 'isr-stacking',
  arch6: 'dma-engine',
  arch7: 'pwm-timing',
  arch8: 'adc-dac',
};

export const INITIAL_CEG_PROGRESS: CegAppProgress = {
  arch1: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  arch2: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  arch3: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  arch4: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  arch5: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  arch6: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  arch7: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
  arch8: { solvedCount: 0, attemptsCount: 0, streak: 0, bestStreak: 0, badgeEarned: false, subStreaks: {}, subBestStreaks: {}, subLives: {} },
};

export interface CegSectionRef {
  moduleId: CegModuleId;
  moduleMeta: CegModuleMeta;
  subject: ModuleSubjectMeta;
}

export function getAllCegSectionsOrdered(): CegSectionRef[] {
  const list: CegSectionRef[] = [];
  for (const mod of CEG_CURRICULUM_MODULES) {
    for (const subject of mod.subjects) {
      list.push({ moduleId: mod.id, moduleMeta: mod, subject });
    }
  }
  return list;
}

export function getNextCegSection(modId: CegModuleId, subjectId: string): CegSectionRef | null {
  const ordered = getAllCegSectionsOrdered();
  const idx = ordered.findIndex(
    (s) => s.moduleId === modId && s.subject.id === subjectId,
  );
  if (idx < 0 || idx + 1 >= ordered.length) return null;
  return ordered[idx + 1];
}

export function getCegModuleSubjectCompletion(
  meta: CegModuleMeta,
  progress: CegAppProgress[CegModuleId] | undefined,
): {
  completedSubjects: number;
  totalSubjects: number;
  earnedNotches: number;
  requiredNotches: number;
  allCompleted: boolean;
} {
  const totalSubjects = meta.subjects.length;
  const requiredNotches = totalSubjects * meta.targetDrills;
  let completedSubjects = 0;
  let earnedNotches = 0;
  for (const subj of meta.subjects) {
    const sStreak = progress?.subStreaks?.[subj.id] ?? 0;
    if (sStreak >= meta.targetDrills) completedSubjects++;
    earnedNotches += Math.min(sStreak, meta.targetDrills);
  }
  return {
    completedSubjects,
    totalSubjects,
    earnedNotches,
    requiredNotches,
    allCompleted: totalSubjects > 0 && completedSubjects === totalSubjects,
  };
}

export function isCegModuleCompleted(
  meta: CegModuleMeta,
  progress: CegAppProgress[CegModuleId] | undefined,
): boolean {
  return getCegModuleSubjectCompletion(meta, progress).allCompleted;
}

export function formatHex32(val: number): string {
  return `0x${(val >>> 0).toString(16).toUpperCase().padStart(8, '0')}`;
}

export function formatHex8(val: number): string {
  return `0x${(val & 0xff).toString(16).toUpperCase().padStart(2, '0')}`;
}

export function parseNumericToken(raw: string): number | null {
  const cleaned = raw.trim().replace(/_/g, '');
  if (!cleaned) return null;
  if (/^-?0x[0-9a-f]+$/i.test(cleaned)) {
    const neg = cleaned.startsWith('-');
    const mag = parseInt(neg ? cleaned.slice(1) : cleaned, 16);
    if (!Number.isFinite(mag)) return null;
    return neg ? -mag : mag;
  }
  if (/^-?0b[01]+$/i.test(cleaned)) {
    const neg = cleaned.startsWith('-');
    const mag = parseInt(neg ? cleaned.slice(3) : cleaned.slice(2), 2);
    if (!Number.isFinite(mag)) return null;
    return neg ? -mag : mag;
  }
  if (/^[0-9a-f]{8}$/i.test(cleaned) && /[a-f]/i.test(cleaned)) {
    return parseInt(cleaned, 16) >>> 0;
  }
  if (/^-?\d+$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
