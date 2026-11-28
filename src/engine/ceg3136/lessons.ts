import { formatHex32 } from './curriculum';
import { GPIO_MODER_MAP, MAGCON_REG_MAP } from './generators';
import type {
  CegExampleTier,
  CegGuidedExercise,
  CegModuleId,
  CegSectionLesson,
  CegWorkedExample,
} from './types';

function pickSeeded<T>(arr: readonly T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

const SECTION_LESSONS: Record<string, CegSectionLesson> = {
  // =========================================================================
  // ARCH 1
  // =========================================================================
  'arch1:int-flags': {
    moduleId: 'arch1',
    subjectId: 'int-flags',
    title: "Integers, Two's Complement & Character Strings",
    subtitle: 'Binary widths, overflow vs. carry, and NUL-terminated ASCII strings in C',
    textbookRef: 'Lecture #2 · Zhu Ch. 1',
    summary:
      'ARM Cortex-M operates on 8-bit bytes, 16-bit half-words, and 32-bit words. The exact same ALU adder performs both unsigned and signed Two’s Complement arithmetic—software chooses whether to inspect Carry (C) for unsigned overflow or Overflow (V) for signed overflow.',
    readingSections: [
      {
        heading: '1. Word Sizes & Two’s Complement Hardware Unity',
        paragraphs: [
          'On 32-bit ARM Cortex-M, a byte = 8 bits, a half-word = 16 bits, a word = 32 bits, and a double-word = 64 bits. An N-bit unsigned integer spans [0, 2^N - 1], whereas an N-bit Two’s Complement signed integer spans [-2^(N-1), 2^(N-1) - 1].',
          'Because Two’s Complement has a unique 0 (0x00000000) and represents -x as (~x + 1), the hardware adder needs only one circuit for both signed and unsigned ADD/SUB.',
        ],
        formula: {
          label: 'Signed Overflow (V) vs Unsigned Carry (C)',
          tex: 'V = 1 \\iff (X_{31} = Y_{31}) \\land (R_{31} \\ne X_{31}) \\quad (\\text{addition})',
          note: 'Opposite-sign addition NEVER overflows V. For unsigned addition, overflow occurs when C = 1.',
        },
      },
      {
        heading: '2. Character Strings & Escape Sequences in C',
        paragraphs: [
          'C strings are contiguous arrays of 1-byte ASCII characters terminated by the NUL byte 0x00 (written `\\0`).',
          'Escape sequences such as `\\n` (LF, 0x0A), `\\t` (TAB, 0x09), and `\\\\` each occupy exactly 1 byte in memory, plus 1 implicit NUL byte at the end of every string literal.',
        ],
        codeBlock: {
          language: 'c',
          title: 'Lecture 2 · Uppercase Conversion',
          code: `void toUpper(char *pStr) {
  for (int i = 0; pStr[i] != '\\0'; i++) {
    if (pStr[i] >= 'a' && pStr[i] <= 'z')
      pStr[i] -= 'a' - 'A'; // 0x61 - 0x41 = 32
  }
}`,
        },
        callout:
          'Midterm Trap: `"Here we go!\\n"` has 11 characters + 1 byte for `\\n` + 1 byte for `\\0` = 13 bytes total!',
      },
    ],
    referenceTable: {
      title: 'Standard ARM Cortex-M Data Types & Ranges',
      columns: ['ARM Term', 'C Type (stdint.h)', 'Bits / Bytes', 'Signed Range', 'Unsigned Range'],
      rows: [
        ['Byte', 'int8_t / uint8_t', '8 bits (1 B)', '-128 to +127', '0 to 255'],
        ['Half-Word', 'int16_t / uint16_t', '16 bits (2 B)', '-32,768 to +32,767', '0 to 65,535'],
        ['Word', 'int32_t / uint32_t', '32 bits (4 B)', '-2^31 to 2^31 - 1', '0 to 2^32 - 1'],
      ],
    },
    keyFormulas: [
      { label: 'Two’s Complement Negation', tex: '-x = \\overline{x} + 1' },
      { label: 'C String Literal Memory', tex: '\\text{Bytes} = \\text{visible chars} + \\text{escapes} + 1\\text{ (NUL)}' },
    ],
    methodSteps: [
      'Check if the problem asks for signed (N, V) or unsigned (C) limits.',
      'For string byte counts, count each escape sequence (e.g., \\n) as 1 byte, then ALWAYS add 1 for the trailing NUL (0x00).',
      'For addition overflow V, inspect only bit 31 of inputs and output: same-sign inputs producing opposite-sign output sets V = 1.',
    ],
    commonPitfalls: [
      'Forgetting the implicit trailing NUL terminator (0x00) when sizing C string arrays or string literals.',
      'Confusing Two’s Complement (~x + 1) with One’s Complement (~x) or Signed-Magnitude.',
    ],
    walkthroughTitle: 'Two’s Complement & ASCII Bit Trace',
    walkthroughSubtitle: 'Step through binary negation and ASCII case conversion',
    walkthroughFrames: [
      {
        id: 'w1',
        stepLabel: '1. Start +25',
        badge: '8-bit Binary',
        caption: 'Start with +25 in 8-bit binary: 0001_1001 (0x19).',
        regs: { Value: '0x00000019 (+25)', Binary8: '0001_1001' },
      },
      {
        id: 'w2',
        stepLabel: '2. Invert (~x)',
        badge: '1’s Complement',
        caption: 'Flip every bit (~0001_1001) to get 1110_0110 (0xE6).',
        regs: { Value: '0xFFFFFFE6', Binary8: '1110_0110' },
      },
      {
        id: 'w3',
        stepLabel: '3. Add 1',
        badge: '2’s Complement',
        caption: 'Add 1 -> 1110_0111 (0xE7 = -25). Check: -128 + 64 + 32 + 4 + 2 + 1 = -25!',
        regs: { Value: '0xFFFFFFE7 (-25)', Binary8: '1110_0111' },
      },
      {
        id: 'w4',
        stepLabel: '4. ASCII Bit 5',
        badge: 'Case Toggle',
        caption: "'a' = 0x61 (0110_0001) vs 'A' = 0x41 (0100_0001). Clearing bit 5 converts lowercase to uppercase.",
        regs: { "'a'": '0x61', "'A'": '0x41' },
      },
    ],
  },

  'arch1:q-fixed': {
    moduleId: 'arch1',
    subjectId: 'q-fixed',
    title: 'Fixed-Point Arithmetic: Qm.n & UQm.n',
    subtitle: 'Bit widths, scaling by 2^n, negative Q conversion, and fixed vs. float tradeoffs',
    textbookRef: 'Lecture #3 · Tutorial #9 Q6',
    summary:
      'Fixed-point arithmetic encodes fractional quantities inside fast integer registers using an implicit binary point. Unsigned UQm.n uses m + n bits; signed Qm.n adds 1 sign bit for 1 + m + n total bits.',
    readingSections: [
      {
        heading: '1. Qm.n vs. UQm.n Bit Counting',
        paragraphs: [
          'In Qm.n notation, m is the number of integer magnitude bits and n is the number of fractional bits. Signed Qm.n reserves 1 extra MSB as the Two’s Complement sign bit, so total bits = 1 + m + n (e.g., Q15.8 = 1 + 15 + 8 = 24 bits).',
          'Unsigned UQm.n omits the sign bit, so total bits = m + n (e.g., UQ7.8 = 7 + 8 = 15 bits).',
        ],
        formula: {
          label: 'Scaling Factor & Value',
          tex: 'x_{\\text{int}} = \\text{round}(x_{\\text{real}} \\cdot 2^n), \\qquad x_{\\text{real}} = x_{\\text{int}} \\cdot 2^{-n}',
          note: 'Fixed-point offers finer precision over a fixed range and faster/cheaper integer hardware; Floating-point offers wider dynamic range and shorter dev time.',
        },
      },
      {
        heading: '2. Converting Negative Floats to Signed Qm.n',
        paragraphs: [
          'To convert a negative real number (such as -3.14159 in Q5.10) into Two’s Complement hex: take the positive magnitude, multiply by 2^n, round to nearest integer, convert to (1+m+n)-bit binary, and finally take Two’s Complement (invert + 1).',
        ],
        callout:
          'Never just set the MSB sign bit (that makes Signed-Magnitude, not Two’s Complement!). Always invert all bits and add 1.',
      },
    ],
    referenceTable: {
      title: 'Fixed-Point vs. Floating-Point Tradeoffs (Midterm Q4–Q7)',
      columns: ['Criterion', 'Fixed-Point (Qm.n)', 'Floating-Point (IEEE 754)'],
      rows: [
        ['Precision over fixed range', 'Greater (all bits hold value)', 'Lower (8 bits spent on exponent)'],
        ['Dynamic range', 'Narrow / bounded', 'Wider (exponential scaling)'],
        ['Development time', 'Longer (manual scaling/overflow)', 'Shorter (automatic normalization)'],
        ['Hardware cost & speed', 'Lower cost & faster (integer ALU)', 'Higher cost / slower without FPU'],
      ],
    },
    keyFormulas: [
      { label: 'Signed Qm.n Width', tex: '\\text{Bits}(Qm.n) = 1 + m + n' },
      { label: 'Unsigned UQm.n Width', tex: '\\text{Bits}(UQm.n) = m + n' },
    ],
    methodSteps: [
      'Take magnitude |x| and multiply by 2^n.',
      'Round to the nearest integer and format as an N-bit binary integer.',
      'If x < 0, take Two’s Complement (invert every bit and add 1), then group nibbles into hex.',
    ],
    commonPitfalls: [
      'Forgetting the +1 sign bit in Qm.n (Q15.8 is 24 bits, NOT 23 bits).',
      'Using One’s Complement or Signed-Magnitude instead of Two’s Complement for negative Q numbers.',
    ],
    walkthroughTitle: 'Converting -3.14159 to Q5.10 (Tutorial 9)',
    walkthroughSubtitle: 'Step-by-step Tutorial 9 Q6 solution',
    walkthroughFrames: [
      {
        id: 'q1',
        stepLabel: '1. Scale |x|',
        badge: 'Multiply by 2^10',
        caption: 'Total bits = 1 + 5 + 10 = 16 bits. Multiply magnitude 3.14159 × 1024 = 3216.988 ≈ 3217.',
        formulaTex: '3.14159 \\times 2^{10} \\approx 3217',
      },
      {
        id: 'q2',
        stepLabel: '2. 16-bit Binary',
        badge: 'Positive Pattern',
        caption: '3217 in 16-bit binary is 0000_1100_1001_0001 = 0x0C91.',
        regs: { '+3.1416': '0x0C91' },
      },
      {
        id: 'q3',
        stepLabel: '3. Invert Bits',
        badge: '1’s Complement',
        caption: 'Invert all 16 bits: 1111_0011_0110_1110 = 0xF36E.',
        regs: { '~0x0C91': '0xF36E' },
      },
      {
        id: 'q4',
        stepLabel: '4. Add 1',
        badge: 'Q5.10 Result',
        caption: 'Add 1 -> 1111_0011_0110_1111 = 0xF36F.',
        regs: { 'Q5.10': '0xF36F' },
      },
    ],
  },

  'arch1:ieee754': {
    moduleId: 'arch1',
    subjectId: 'ieee754',
    title: 'IEEE 754 Single-Precision Floating-Point',
    subtitle: 'Sign, biased-127 exponent, implicit-1 mantissa, special values, and rounding modes',
    textbookRef: 'Lecture #3 · Zhu Ch. 2',
    summary:
      'IEEE 754 single-precision packs any real value into 32 bits: 1 sign bit S, 8 exponent bits E (bias 127), and 23 fraction bits F representing 1.F in binary.',
    readingSections: [
      {
        heading: '1. Binary32 Encoding & Decoding Formula',
        paragraphs: [
          'For normalized numbers (1 <= Exponent <= 254), the implicit leading 1 restores 24 bits of precision from 23 stored fraction bits.',
          'Reserved exponents: Exponent = 0 with Fraction = 0 represents ±0; Exponent = 0 with Fraction != 0 represents Subnormal numbers (`0.F × 2^-126`); Exponent = 255 (0xFF) represents ±Infinity (Fraction = 0) or NaN (Fraction != 0).',
        ],
        formula: {
          label: 'IEEE 754 Single-Precision Value',
          tex: 'V = (-1)^S \\times (1 + \\text{Fraction}) \\times 2^{\\text{Exponent} - 127}',
          note: 'Four IEEE 754 rounding rules: Nearest-Even (default), Truncate (toward 0), Up (+∞), Down (-∞).',
        },
      },
    ],
    keyFormulas: [
      { label: 'Normal Binary32', tex: '(-1)^S \\times (1.F)_2 \\times 2^{E - 127}' },
      { label: 'Subnormal Binary32', tex: '(-1)^S \\times (0.F)_2 \\times 2^{-126}' },
    ],
    methodSteps: [
      'Convert the integer and fractional parts into binary (e.g., 14.5 = 1110.1₂).',
      'Shift the binary point so only a single 1 remains on the left: 1.1101₂ × 2³.',
      'Add Bias 127 to exponent (3 + 127 = 130 = 10000010₂) and drop the leading 1 for Fraction (110100...).',
    ],
    commonPitfalls: [
      'Forgetting to subtract/add Bias 127 on the 8-bit exponent.',
      'Forgetting to drop the implicit leading 1 before packing bits [22:0].',
    ],
    walkthroughTitle: 'Decoding 0xC1FF0000 (Lecture 3)',
    walkthroughSubtitle: 'Split 32 bits into S (1) | Exponent (8) | Fraction (23)',
    walkthroughFrames: [
      {
        id: 'f1',
        stepLabel: '1. Binary Split',
        badge: '0xC1FF0000',
        caption: '1100_0001_1111_1111_0000... -> S = 1 (negative), E = 10000011₂ (131), F = 1111111000...₂.',
        regs: { S: '1 (-)', E: '131 (0x83)', Frac: '.1111111₂' },
      },
      {
        id: 'f2',
        stepLabel: '2. Unbias Exp',
        badge: 'E - 127',
        caption: 'Unbiased exponent = 131 - 127 = +4, so scale factor is 2^4 = 16.',
        formulaTex: '2^{131 - 127} = 2^4 = 16',
      },
      {
        id: 'f3',
        stepLabel: '3. Restore 1.F',
        badge: 'Significand',
        caption: '1 + 1/2 + 1/4 + 1/8 + 1/16 + 1/32 + 1/64 + 1/128 = 1 + 127/128 = 255/128.',
        formulaTex: '-(255/128) \\times 16 = -31.875',
      },
    ],
  },

  // =========================================================================
  // ARCH 2
  // =========================================================================
  'arch2:mcu-mmio': {
    moduleId: 'arch2',
    subjectId: 'mcu-mmio',
    title: 'MCU Bus Architecture, Memory Map & GPIO Hardware',
    subtitle: 'MPUs vs. MCUs, AHB/APB buses, MMIO registers, Push-Pull/Open-Drain & LED circuits',
    textbookRef: 'Lectures #4–5 · Tutorial #3',
    summary:
      'Microcontrollers integrate CPU, Flash, SRAM, and peripherals connected over Harvard AHB/APB buses. Peripherals are memory-mapped (MMIO) starting at 0x40000000, and GPIO outputs operate as Push-Pull or Open-Drain.',
    readingSections: [
      {
        heading: '1. Cortex-M Memory Map & Pointers',
        paragraphs: [
          'Cortex-M uses a unified 4 GB byte-addressed space: Flash at 0x00000000, SRAM at 0x20000000, Peripherals at 0x40000000 (e.g., GPIOA at 0x48000000), and System/NVIC at 0xE0000000.',
          'Every pointer (even `uint8_t *ptr`) stores a 32-bit address, requiring 8 hexadecimal digits to display.',
        ],
        registerMap: GPIO_MODER_MAP,
      },
      {
        heading: '2. Push-Pull vs. Open-Drain & LED Resistor Sizing',
        paragraphs: [
          'Push-Pull drives both HIGH (PMOS to VDD) and LOW (NMOS to GND). Open-Drain only drives LOW (NMOS) and floats (Hi-Z) when ODR = 1.',
          'For an active-low LED (anode via resistor to VDD, cathode to GPIO pin), current flows when the pin drives LOW (`VOL`), so `R = (VDD - VF - VOL) / IF`.',
        ],
        formula: {
          label: 'Active-Low LED Current-Limiting Resistor',
          tex: 'R = \\frac{V_{DD} - V_F - V_{OL}}{I_F}',
        },
      },
    ],
    keyFormulas: [
      { label: 'Active-Low LED Resistor', tex: 'R = (V_{DD} - V_F - V_{OL}) / I_F' },
      { label: 'Active-High LED Resistor', tex: 'R = (V_{OH} - V_F) / I_F' },
    ],
    methodSteps: [
      'Always enable the peripheral clock in RCC->AHB2ENR before accessing GPIO registers.',
      'Determine whether an LED is active-high (cathode to GND) or active-low (anode to VDD) before computing R.',
      'Always use Schmitt trigger input buffers + PUPDR pull-up/pull-down resistors so open switches never float.',
    ],
    commonPitfalls: [
      'Thinking `uint8_t *ptr` only needs 2 hex digits (pointers always hold 32-bit addresses = 8 hex digits).',
      'Leaving an input push-button pin floating (PUPDR = 00) without an external pull resistor.',
    ],
    walkthroughTitle: 'STM32 LED Initialization Sequence (Lec 5)',
    walkthroughSubtitle: 'From enabling clock to driving PA5 HIGH',
    walkthroughFrames: [
      {
        id: 'g1',
        stepLabel: '1. Enable Clock',
        badge: 'RCC->AHB2ENR',
        caption: 'Peripheral clocks are gated off at reset. Enable Port A clock first: `RCC->AHB2ENR |= 1;`',
        codeBlock: { language: 'c', code: 'RCC->AHB2ENR |= RCC_AHB2ENR_GPIOAEN;' },
      },
      {
        id: 'g2',
        stepLabel: '2. Clear MODER5',
        badge: 'Bits [11:10]',
        caption: 'MODER resets to 0b11 (Analog). Clear bits 11:10 (`2*5 = 10`) before setting Output.',
        codeBlock: { language: 'c', code: 'GPIOA->MODER &= ~(0b11 << 10);' },
      },
      {
        id: 'g3',
        stepLabel: '3. Set Output',
        badge: '0b01 = Output',
        caption: 'Write 0b01 into bits [11:10] to configure PA5 as a digital output.',
        codeBlock: { language: 'c', code: 'GPIOA->MODER |= (0b01 << 10);' },
      },
      {
        id: 'g4',
        stepLabel: '4. Drive ODR',
        badge: 'LED ON',
        caption: 'Set bit 5 of ODR (Push-Pull default) to drive PA5 HIGH.',
        codeBlock: { language: 'c', code: 'GPIOA->ODR |= (1 << 5);' },
      },
    ],
  },

  'arch2:bit-ops': {
    moduleId: 'arch2',
    subjectId: 'bit-ops',
    title: 'Bitwise Masking & Signed Bitfields',
    subtitle: 'Set (|=), Clear (&= ~), Toggle (^=), and stripping negative sign-extension bits',
    textbookRef: 'Tutorial #2 · C Programming Practice',
    summary:
      'Bare-metal firmware manipulates individual register bits without disturbing neighboring hardware controls using bitwise OR, AND-NOT, XOR, and non-inverted value masks.',
    readingSections: [
      {
        heading: '1. The Four Fundamental Bitwise Patterns',
        paragraphs: [
          'Let a mask have `1` at every target bit and `0` everywhere else: `data |= mask` sets masked bits to 1; `data &= ~mask` clears masked bits to 0; `data ^= mask` toggles masked bits.',
          'When packing a signed integer (like a 3-bit signed `bias` in [-4, +3] inside an `int8_t` or `int32_t`), negative values have upper 1s (sign extension!). You MUST mask with `(bias & 0x7)` before shifting so upper bits in the register are not corrupted.',
        ],
        formula: {
          label: 'Safe Multi-Bit Field Write',
          tex: '\\text{reg} = (\\text{reg} \\;\\&\\; \\sim(\\text{mask} \\ll \\text{shift})) \\mid ((\\text{val} \\;\\&\\; \\text{mask}) \\ll \\text{shift})',
        },
      },
    ],
    keyFormulas: [
      { label: 'Set Masked Bits', tex: 'data \\mid= mask' },
      { label: 'Clear Masked Bits', tex: 'data \\;\\&= \\sim mask' },
      { label: 'Mask Signed N-bit Value', tex: 'val \\;\\&\\; ((1 \\ll N) - 1)' },
    ],
    methodSteps: [
      'Build a contiguous mask of `width` ones: e.g., 2 bits -> `0b11` (`0x3`), 3 bits -> `0b111` (`0x7`), 4 bits -> `0xF`.',
      'Shift mask to the field starting bit offset and invert: `regVal &= ~(mask << shift);`',
      'Mask the input value with `& mask` BEFORE shifting left: `regVal |= (val & mask) << shift;`',
    ],
    commonPitfalls: [
      'Writing `data &= ~0x7` when you meant `data & 0x7` to keep the bottom 3 bits of a signed variable.',
      'Forgetting parentheses around `(val & mask) << shift` or `~(mask << shift)`.',
    ],
    walkthroughTitle: 'Packing Signed bias = -2 into 3-bit Field',
    walkthroughSubtitle: 'Why `(b & 0b111)` prevents register corruption',
    walkthroughFrames: [
      {
        id: 'b1',
        stepLabel: '1. Sign Extended',
        badge: 'int8_t b = -2',
        caption: 'In 32-bit C expressions, -2 promotes to 0xFFFFFFFE (all upper 29 bits are 1!).',
        regs: { b: '0xFFFFFFFE (-2)' },
      },
      {
        id: 'b2',
        stepLabel: '2. Mask & 0b111',
        badge: 'Strip Upper Bits',
        caption: 'b & 0b111 = 0xFFFFFFFE & 0x7 = 0b110 (6), keeping ONLY the 3 Two’s Complement bits.',
        regs: { 'b & 0b111': '0x00000006 (0b110)' },
      },
      {
        id: 'b3',
        stepLabel: '3. Clear & OR',
        badge: 'Shift 6*n',
        caption: 'Clear BIAS1 (bits 8:6) with `&= ~(0b111 << 6)`, then OR `(0b110 << 6)` — Z, Y, X1, FLUX1 stay safe!',
        regs: { BIAS1: '0b110 at bits [8:6]' },
      },
    ],
  },

  'arch2:driver-code': {
    moduleId: 'arch2',
    subjectId: 'driver-code',
    title: 'Bare-Metal Hardware Register Drivers',
    subtitle: 'Read-modify-write atomic updates, extracting read-only fields, and Midterm Q-B',
    textbookRef: 'Midterm Long Q-B · Tutorial #2 Ex 1–4',
    summary:
      'Production firmware drivers read a hardware register once into a local `uint32_t` temporary, clear + insert the target field cleanly, and write back once—preserving reserved and concurrently managed bits.',
    readingSections: [
      {
        heading: '1. MAGCON Read-Modify-Write Pattern (Midterm Q-B)',
        paragraphs: [
          'In the 5-channel Magnetic Containment Register (MAGCON), each channel n (0..4) occupies 6 bits starting at `6 * n`: `BIASn` at `[6n+2 : 6n]`, `FLUXn` (read-only) at `[6n+4 : 6n+3]`, and `Xn` at `6n+5`. Bits 31:30 (`Z`, `Y`) belong to Core Interlock.',
          'Using a local `uint32_t regVal = MAGCON;` avoids writing a partially cleared state to hardware between clear and set.',
        ],
        registerMap: MAGCON_REG_MAP,
        codeBlock: {
          language: 'c',
          title: 'Midterm Q-B Model Solution',
          code: `void SetBias(int n, Bias_t b) {
  uint32_t regVal = MAGCON;
  regVal &= ~(0b111 << (6 * n));
  regVal |= (b & 0b111) << (6 * n);
  MAGCON = regVal;
}`,
        },
      },
    ],
    keyFormulas: [
      { label: 'Channel Stride Offset', tex: '\\text{offset}(n) = \\text{stride} \\times n + \\text{field\\_pos}' },
      { label: 'Read-Only Extract', tex: '(\\text{REG} \\gg \\text{pos}) \\;\\&\\; \\text{mask}' },
    ],
    methodSteps: [
      'Identify stride per channel (e.g., 2 for GPIO pins, 6 for MAGCON, 4 for CALREG).',
      'For writers: Read into uint32_t regVal -> Clear target field -> Mask & shift value -> Write back.',
      'For getters: Read into uint32_t regVal -> Right-shift by field start bit -> Mask with width mask.',
    ],
    commonPitfalls: [
      'Right-shifting a signed variable (`int32_t`) instead of `uint32_t` when extracting MSB fields near bit 31.',
      'Doing `& mask` BEFORE right-shifting `>> pos` when reading a non-zero bit offset.',
    ],
    walkthroughTitle: 'Tracing GetFlux(2) on MAGCON',
    walkthroughSubtitle: 'Extracting a read-only multi-bit sensor field',
    walkthroughFrames: [
      {
        id: 'd1',
        stepLabel: '1. Locate Field',
        badge: 'Channel 2',
        caption: 'Channel 2 starts at 6*2 = bit 12. FLUX2 sits 3 bits higher at bits [16:15] (pos = 15).',
        registerMap: MAGCON_REG_MAP,
      },
      {
        id: 'd2',
        stepLabel: '2. Shift Right',
        badge: '>> (6*2 + 3)',
        caption: 'Right-shift uint32_t regVal by 15 bits so FLUX2 moves down into bits [1:0].',
        regs: { 'MAGCON': '0xDEAD8FFF', 'regVal >> 15': '0x0001BD51' },
      },
      {
        id: 'd3',
        stepLabel: '3. Mask 2 Bits',
        badge: '& 0b11',
        caption: 'Mask `& 0b11` isolates bits [1:0] -> 0b01 (POS) or 0b11 (ERR depending on bits 16:15).',
        regs: { 'fieldVal & 0b11': '0b11 (ERR) on 0xDEAD8FFF' },
      },
    ],
  },

  // =========================================================================
  // ARCH 3
  // =========================================================================
  'arch3:isa-alu': {
    moduleId: 'arch3',
    subjectId: 'isa-alu',
    title: 'RISC vs. CISC, Cortex-M Registers & NZCV Flags',
    subtitle: 'Load-Modify-Store philosophy, S suffix, and exact ADDS/SUBS/bitwise flag semantics',
    textbookRef: 'Lectures #6–7 · Midterm Q9–Q12, Q20–Q31',
    summary:
      'ARM Cortex-M implements the 32-bit T32 (Thumb-2) RISC ISA: only Load/Store instructions access memory, while ALU instructions operate strictly on 32-bit registers and optionally update N, Z, C, V flags when given the S suffix.',
    readingSections: [
      {
        heading: '1. Exact xPSR Condition Flag Rules',
        paragraphs: [
          'The trailing `S` suffix means "Set condition flags" (NOT signed!).',
          'For `ADDS`: C = 1 on unsigned carry-out (> 0xFFFFFFFF); V = 1 on signed overflow. For `SUBS`/`CMP`: C = 1 means NO borrow (`Rn >= Op2` unsigned); C = 0 means borrow occurred (`Rn < Op2`).',
          'Bitwise instructions (`ANDS`, `ORRS`, `EORS`, `BICS`) update N and Z (and C only if shifted), and NEVER touch V!',
        ],
        formula: {
          label: 'SUBS Carry Flag Rule',
          tex: '\\text{SUBS } A - B:\\quad C = 1 \\iff A_{\\text{unsigned}} \\ge B_{\\text{unsigned}}\\quad (\\text{No Borrow!})',
        },
      },
    ],
    referenceTable: {
      title: 'NZCV Flag Relevance & Updates',
      columns: ['Flag', 'Meaning', 'Signed / Unsigned', 'Updated by Bitwise (EORS)?'],
      rows: [
        ['N', 'Bit 31 (Negative sign)', 'Signed only', 'Yes'],
        ['Z', 'Result == 0x00000000', 'Both signed & unsigned', 'Yes'],
        ['C', 'Carry-out (ADD) / No-Borrow (SUB)', 'Unsigned only', 'Shifter only'],
        ['V', 'Signed 32-bit Overflow', 'Signed only', 'NO — Preserved unchanged!'],
      ],
    },
    keyFormulas: [
      { label: 'Bit Clear Instruction', tex: '\\text{BIC } R_d, R_n, \\text{op}_2 \\iff R_d = R_n \\;\\&\\; \\sim\\text{op}_2' },
    ],
    methodSteps: [
      'Always compute the 32-bit hex result first: N = bit 31 of result, Z = (result == 0).',
      'For ADDS, C = 1 if unsigned sum >= 2^32. For SUBS, C = 1 if unsigned A >= B (no borrow!).',
      'Check V only for arithmetic (ADDS/SUBS); if a later EORS/ANDS runs, carry forward the previous V!',
    ],
    commonPitfalls: [
      'Thinking `SUBS` sets C = 1 on borrow — in ARM, C is the inverted borrow (`C = 1` = NO borrow!).',
      'Resetting V = 0 after `EORS` (Midterm Q31 trap: V remains 1 from the prior `ADDS`!).',
    ],
    walkthroughTitle: 'Midterm Q31 Trace: ADDS followed by EORS',
    walkthroughSubtitle: 'Watch how V survives bitwise EORS',
    walkthroughFrames: [
      {
        id: 'alu1',
        stepLabel: '1. Init Regs',
        badge: 'Start',
        caption: 'R0 = 0x66666666 (+ve), R1 = 0x55555555 (+ve).',
        regs: { R0: '0x66666666', R1: '0x55555555' },
        flags: { N: 0, Z: 0, C: 0, V: 0 },
      },
      {
        id: 'alu2',
        stepLabel: '2. ADDS R0,R0,R1',
        badge: 'Arithmetic',
        caption: '0x66666666 + 0x55555555 = 0xBBBBBBBB. Both inputs +ve, result -ve -> N=1, Z=0, C=0, V=1.',
        regs: { R0: '0xBBBBBBBB', R1: '0x55555555' },
        flags: { N: 1, Z: 0, C: 0, V: 1 },
      },
      {
        id: 'alu3',
        stepLabel: '3. EORS R0,R0,R0',
        badge: 'Bitwise',
        caption: 'R0 ^ R0 = 0x00000000 -> N=0, Z=1, C=0, and V=1 REMAINS UNCHANGED!',
        regs: { R0: '0x00000000', R1: '0x55555555' },
        flags: { N: 0, Z: 1, C: 0, V: 1 },
      },
    ],
  },

  'arch3:mem-addr': {
    moduleId: 'arch3',
    subjectId: 'mem-addr',
    title: 'Endianness, Addressing Modes & LDM/STM',
    subtitle: 'Little vs. Big-Endian bytes, Pre/Post-Index writeback, and multi-register ordering',
    textbookRef: 'Lecture #8 · Midterm Q38–Q39 · Tutorial #9 Q9',
    summary:
      'ARM Cortex-M defaults to Little-Endian (LSB at lowest address), supports Offset, Pre-Index (!), and Post-Index addressing, and enforces lowest-register-at-lowest-address on every LDM/STM block transfer.',
    readingSections: [
      {
        heading: '1. Pre-Index vs. Post-Index vs. Offset',
        paragraphs: [
          'Offset `[R0, #4]` reads/writes `R0 + 4` and leaves `R0` unchanged.',
          'Pre-index `[R0, #4]!` adds `#4` to `R0` FIRST (updating `R0`), then accesses memory at the new address. Post-index `[R0], #4` accesses memory at `R0` FIRST, then adds `#4` to `R0`.',
        ],
      },
      {
        heading: '2. The Golden Rule of STM / LDM',
        paragraphs: [
          'Whether executing `STMIA`, `STMIB`, `STMDA`, or `STMDB`, the ARM CPU ALWAYS stores the **lowest-numbered register at the lowest memory address**, and the highest-numbered register at the highest address.',
        ],
        callout:
          'Midterm Q39: `STMDA R7!, {R1, R3, R6}` with R7 = 0x2000002C accesses 0x2C, 0x28, 0x24 -> R1 goes to 0x24, R3 to 0x28, R6 to 0x2C, and final R7 = 0x20000020!',
      },
    ],
    keyFormulas: [
      { label: 'Pre-Index', tex: '\\text{EA} = R_n + \\text{off},\\quad R_n \\leftarrow \\text{EA}' },
      { label: 'Post-Index', tex: '\\text{EA} = R_n,\\quad R_n \\leftarrow R_n + \\text{off}' },
    ],
    methodSteps: [
      'Check if `]` closes before `, #imm` (Post-index) or encloses it with `!` (Pre-index).',
      'Assemble bytes according to Endianness (Little: lowest address = bits [7:0]; Big: lowest address = bits [31:24]).',
      'For LDM/STM: list the 4-byte slot addresses touched, sort them ascending, and match sorted registers lowest-to-lowest.',
    ],
    commonPitfalls: [
      'Reversing byte order when reading a vertical memory dump (bottom address is lowest, MSB is at highest address in little-endian).',
      'Putting the first-listed register at the first-accessed address in `STMDA` instead of lowest register -> lowest address.',
    ],
    walkthroughTitle: 'Midterm Q39: Tracing STMDA R7!, {R1, R3, R6}',
    walkthroughSubtitle: 'Decrement After with Lowest-Register-at-Lowest-Address',
    walkthroughFrames: [
      {
        id: 'm1',
        stepLabel: '1. Initial State',
        badge: 'R7 = 0x2000002C',
        caption: 'R1=0x11111000, R3=0x33330000, R6=0x66666000, R7=0x2000002C.',
        regs: { R1: '0x11111000', R3: '0x33330000', R6: '0x66666000', R7: '0x2000002C' },
      },
      {
        id: 'm2',
        stepLabel: '2. Addresses Touched',
        badge: 'Decrement After',
        caption: 'DA starts at R7 (0x2C) and steps down by 4 three times: 0x2C, 0x28, 0x24 -> lowest is 0x24.',
        regs: { Range: '0x20000024 .. 0x2000002C', 'Next R7': '0x20000020' },
      },
      {
        id: 'm3',
        stepLabel: '3. Assign Regs',
        badge: 'Low Reg -> Low Addr',
        caption: 'Sorted registers {R1, R3, R6} map to ascending addresses: [0x24]=R1, [0x28]=R3, [0x2C]=R6.',
        regs: { '[0x24]': '0x11111000', '[0x28]': '0x33330000', '[0x2C]': '0x66666000' },
      },
    ],
  },

  'arch3:asm-trace': {
    moduleId: 'arch3',
    subjectId: 'asm-trace',
    title: 'Assembly Tracing & Defect Investigation',
    subtitle: 'Debugging byte vs. word transfers, condition branches, and step-by-step tracing',
    textbookRef: 'Lectures #7–8 · Tutorial #9 Q8–Q10',
    summary:
      'Tracing assembly requires tracking register hex values, NZCV flags, pointer increments, and memory byte widths across branches and loops.',
    readingSections: [
      {
        heading: '1. Common Assembly Bug Patterns',
        paragraphs: [
          'Using word-size `LDR`/`STR` on `char *` strings reads/corrupts 4 bytes at once instead of 1 byte (`LDRB`/`STRB`).',
          'Forgetting `BX LR` or `POP {..., PC}` at the end of a subroutine causes execution to fall straight into the next label or invalid memory.',
        ],
      },
    ],
    keyFormulas: [
      { label: 'Indexed Array Word Addr', tex: '\\text{Addr}(\\text{buf}[i]) = R_0 + (R_i \\ll 2)' },
    ],
    methodSteps: [
      'Track each register and NZCV flag in a trace table line-by-line.',
      'Check instruction width (`B` = 1 byte, `H` = 2 bytes, none = 4 bytes) whenever pointers increment by 1, 2, or 4.',
      'Verify every subroutine ends with `BX LR` or `POP {..., PC}`.',
    ],
    commonPitfalls: [
      'Assuming `ADD R0, #100 + 200` sets V=1 (32-bit registers easily hold 300 with V=0).',
    ],
    walkthroughTitle: 'Fixing Buggy strcpy (Tutorial 9 Q10)',
    walkthroughSubtitle: 'Diagnose and repair a 1-byte string copy routine',
    walkthroughFrames: [
      {
        id: 't1',
        stepLabel: '1. Spot Bug #1',
        badge: 'Wrong Transfer Width',
        caption: '`LDR R2, [R1]` / `STR R2, [R0]` transfers 4 bytes while pointers only advance by +1!',
        codeBlock: { language: 'arm', code: 'LDRB R2, [R1], #1\nSTRB R2, [R0], #1' },
      },
      {
        id: 't2',
        stepLabel: '2. Spot Bug #2',
        badge: 'Missing Return',
        caption: 'When `CMP R2, #0` ends the loop, the subroutine MUST execute `BX LR` to return to caller.',
        codeBlock: { language: 'arm', code: 'CMP R2, #0\nBNE loop\nBX  LR' },
      },
    ],
  },

  // =========================================================================
  // ARCH 4
  // =========================================================================
  'arch4:ctrl-it': {
    moduleId: 'arch4',
    subjectId: 'ctrl-it',
    title: 'Conditional Branching & Thumb-2 IT Blocks',
    subtitle: 'Signed vs. unsigned condition codes, IT[T|E] syntax, and 16/32-bit T32 encoding',
    textbookRef: 'Lecture #9 · Midterm Q37',
    summary:
      'ARM branches evaluate NZCV flags differently for signed (GT/GE/LT/LE) vs. unsigned (HI/HS/LO/LS) operands. In Thumb-2, conditional instructions use up to 4-instruction `IT` (If-Then) blocks.',
    readingSections: [
      {
        heading: '1. IT Block Strict Syntax Rules',
        paragraphs: [
          'The first condition slot in `IT` is ALWAYS `T` (Then — so `IET` is illegal!). Subsequent letters (`T` or `E`, up to 4 total) must match either the base condition (`T`) or its **exact logical opposite** (`E`).',
          'Watch the unsigned pairs: opposite of `HI` (`>`) is `LS` (`<=`), NOT `LO` (`<`)! When `R1 == R2`, neither `HI` nor `LO` holds.',
        ],
        codeBlock: {
          language: 'arm',
          title: 'Valid ITE vs Separate IT Blocks',
          code: `CMP R1, R2
ITE HI            ; Then = HI (>), Else = LS (<=)
ADDHI R0, R0, R4
SUBLS R0, R0, R4`,
        },
      },
    ],
    referenceTable: {
      title: 'ARM Condition Codes & Exact Opposites',
      columns: ['Condition', 'Flags', 'Meaning', 'Exact Opposite'],
      rows: [
        ['EQ / NE', 'Z==1 / Z==0', 'Equal / Not Equal', 'NE / EQ'],
        ['HI / LS', 'C==1 & Z==0 / C==0 | Z==1', 'Unsigned > / Unsigned <=', 'LS / HI'],
        ['HS(CS) / LO(CC)', 'C==1 / C==0', 'Unsigned >= / Unsigned <', 'LO / HS'],
        ['GT / LE', 'Z==0 & N==V / Z==1 | N!=V', 'Signed > / Signed <=', 'LE / GT'],
        ['GE / LT', 'N==V / N!=V', 'Signed >= / Signed <', 'LT / GE'],
      ],
    },
    keyFormulas: [
      { label: '32-bit T32 Prefix', tex: '\\text{bits}[15:11] \\in \\{11101, 11110, 11111\\}' },
    ],
    methodSteps: [
      'Verify operands are signed (GT/GE/LT/LE) or unsigned (HI/HS/LO/LS).',
      'In an IT block, ensure the mnemonic always starts with IT (never IET) and every E slot uses the exact opposite condition.',
    ],
    commonPitfalls: [
      'Pairing `HI` with `LO` in an `ITE HI` block (missing the equality case R1 == R2).',
      'Using `GT`/`LT` for unsigned pointers or `uint32_t` lengths.',
    ],
    walkthroughTitle: 'Validating IT Blocks (Midterm Q37)',
    walkthroughSubtitle: 'Why 3 out of 4 exam options fail T32 IT rules',
    walkthroughFrames: [
      {
        id: 'it1',
        stepLabel: '1. Check Opposites',
        badge: 'ITE HI trap',
        caption: '`ITE HI` requires `ADDHI` (Then) and `SUBLS` (Else). Using `SUBLO` fails when R1 == R2!',
      },
      {
        id: 'it2',
        stepLabel: '2. Valid Fix',
        badge: 'Two IT Blocks',
        caption: 'Using `IT HI` before `ADDHI` and `IT LO` before `SUBLO` leaves R0 unchanged when R1 == R2.',
        codeBlock: { language: 'arm', code: 'CMP R1, R2\nIT  HI\nADDHI R0, R0, R4\nIT  LO\nSUBLO R0, R0, R4' },
      },
    ],
  },

  'arch4:aapcs-stack': {
    moduleId: 'arch4',
    subjectId: 'aapcs-stack',
    title: 'AAPCS Calling Convention, Stack & Embedded C',
    subtitle: 'Caller vs. callee-saved registers, Full Descending Stack, volatile, and struct padding',
    textbookRef: 'Lectures #10, #13 · Tutorials #1, #4 · Midterm Q13–Q26, Q32',
    summary:
      'AAPCS defines how C and Assembly functions share registers cleanly: R0–R3 pass arguments/returns and are caller-saved scratch registers; R4–R11 are callee-preserved; R13 is the Full Descending Stack Pointer.',
    readingSections: [
      {
        heading: '1. AAPCS Register Ownership',
        paragraphs: [
          'Arguments 1–4 go in R0–R3 (one 32-bit register per argument, never packed). Argument 5+ is pushed onto the stack by the caller. Return value goes in R0.',
          'A callee can freely overwrite R0–R3 (and R12). A callee MUST push/pop any R4–R11 it modifies, plus LR if it executes a nested `BL` call.',
        ],
      },
      {
        heading: '2. Build Toolchain & Embedded C Qualifiers',
        paragraphs: [
          'Bare-metal build order: Preprocess -> Compile -> Assemble -> Link -> Load -> Program -> Debug.',
          'Use `volatile` on globals modified by ISRs and on all MMIO peripheral pointers so the compiler never caches stale values in a CPU register.',
        ],
      },
    ],
    referenceTable: {
      title: 'AAPCS Register Role Summary',
      columns: ['Registers', 'Role', 'Preserved By'],
      rows: [
        ['R0–R3', 'Args 1–4, Return (R0), Scratch', 'Caller (if needed across BL)'],
        ['R4–R11', 'Local preserved variables', 'Callee (PUSH/POP if used)'],
        ['R12 (IP)', 'Intra-procedure scratch', 'Caller'],
        ['R13 (SP)', 'Full Descending Stack Pointer', 'Always balanced'],
        ['R14 (LR)', 'Return Address / EXC_RETURN', 'Callee if making nested BL'],
        ['R15 (PC)', 'Program Counter', 'Hardware'],
      ],
    },
    keyFormulas: [
      { label: 'Toolchain Order', tex: '\\text{Preprocess} \\to \\text{Compile} \\to \\text{Assemble} \\to \\text{Link} \\to \\text{Load} \\to \\text{Program} \\to \\text{Debug}' },
    ],
    methodSteps: [
      'When asked whether to PUSH a register: PUSH if it is R4–R11 and your function modifies it, OR if it is LR before calling a nested subroutine.',
      'Do NOT push R0–R3 just to do scratch math, and do NOT push R4–R11 simply because you are about to call a nested function (the callee preserves them!).',
    ],
    commonPitfalls: [
      'Thinking each 32-bit register R0–R3 packs four 8-bit arguments (false — each arg gets its own register!).',
      'Confusing R14 (LR = return address) with R15 (PC = program counter) and R0 (return value).',
    ],
    walkthroughTitle: 'AAPCS Decision Matrix (Midterm Q24–Q26)',
    walkthroughSubtitle: 'When does a subroutine PUSH onto the stack?',
    walkthroughFrames: [
      {
        id: 'ap1',
        stepLabel: '1. Using R10',
        badge: 'Callee-Saved',
        caption: 'Prologue intends to use R10 as a local variable -> YES, PUSH {R10}! R10 is preserved.',
      },
      {
        id: 'ap2',
        stepLabel: '2. Using R2',
        badge: 'Scratch Register',
        caption: 'Subroutine with 2 args wants R2 for intermediate calculation -> NO PUSH needed! R2 is scratch.',
      },
      {
        id: 'ap3',
        stepLabel: '3. Nested BL w/ R5',
        badge: 'Callee Handles R5',
        caption: 'Already holding R5 locally and about to call a nested BL -> NO need to push R5 (the nested callee must preserve R5); push LR instead!',
      },
    ],
  },

  'arch4:disasm-c': {
    moduleId: 'arch4',
    subjectId: 'disasm-c',
    title: 'Disassembly to C & Writing ARM Subroutines',
    subtitle: 'Reverse-engineering loops, pointer offsets, and writing AAPCS subroutines',
    textbookRef: 'Midterm Long Q-A · Tutorial #4',
    summary:
      'Reading disassembly means mapping R0–R3 back to C parameters, identifying the loop initialization/condition/increment pattern, and decoding scaled index offsets like `[R0, R3, LSL #2]` into `buf[i]`.',
    readingSections: [
      {
        heading: '1. Decoding Midterm Q-A Pattern',
        paragraphs: [
          'In Midterm Q-A, `MOV R3, #0` initializes `i = 0`, `B check` jumps to the loop condition `CMP R3, R1; BLT loop` (`i < n`), and `LDR R4, [R0, R3, LSL #2]` / `MUL` / `STR` performs `buf[i] *= r`.',
        ],
        codeBlock: {
          language: 'arm',
          title: 'Midterm Long Q-A Disassembly',
          code: `arr:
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
        },
      },
    ],
    keyFormulas: [
      { label: 'Scaled Word Indexing', tex: '[R_0, R_3, \\text{LSL } \\#2] \\iff \\text{buf}[i]\\text{ for }\\texttt{int *buf}' },
    ],
    methodSteps: [
      'Label R0..R3 from the C prototype signature first.',
      'Find the `B check` -> `CMP` -> `B<cond> loop` skeleton to determine loop start value and comparison operator.',
      'When writing ARM subroutines, check if you use R4–R11; if yes, balance `PUSH {R4.., LR}` with `POP {R4.., PC}`.',
    ],
    commonPitfalls: [
      'Starting `for (int i = 1; ...)` when the disassembly clearly initializes `MOV R3, #0` (resulting in missing `buf[0]`).',
      'Clobbering R4 inside a loop without pushing/popping it.',
    ],
    walkthroughTitle: 'Tracing Midterm Q-A Step-by-Step',
    walkthroughSubtitle: 'arr({10, 25, 30, 50}, 4, 3) -> {30, 75, 90, 150}',
    walkthroughFrames: [
      {
        id: 'da1',
        stepLabel: '1. Prologue',
        badge: 'i = 0',
        caption: 'PUSH {R4, LR} saves R4 and return address; MOV R3, #0 sets i = 0; B check jumps to condition.',
        regs: { R1: '4 (n)', R2: '3 (r)', R3: '0 (i)' },
      },
      {
        id: 'da2',
        stepLabel: '2. i = 0',
        badge: 'buf[0] *= 3',
        caption: '0 < 4 is true! Load buf[0]=10, MUL 3*10=30, store 30 back to buf[0], i becomes 1.',
        regs: { R3: '1', R4: '30', 'buf[0]': '30' },
      },
      {
        id: 'da3',
        stepLabel: '3. i = 1..3',
        badge: 'Loop Continues',
        caption: 'Iterations i=1, 2, 3 scale 25->75, 30->90, 50->150; then i becomes 4.',
        regs: { R3: '4', 'buf[0..3]': '{30, 75, 90, 150}' },
      },
      {
        id: 'da4',
        stepLabel: '4. Exit',
        badge: 'POP {R4, PC}',
        caption: 'CMP 4, 4 -> BLT not taken -> POP {R4, PC} restores R4 and returns.',
        regs: { R3: '4', Halted: 'POP {R4, PC}' },
      },
    ],
  },

  // =========================================================================
  // ARCH 5
  // =========================================================================
  'arch5:isr-stacking': {
    moduleId: 'arch5',
    subjectId: 'isr-stacking',
    title: 'Exception Vector Table, Auto-Stacking & MSP/PSP',
    subtitle: 'Thread vs. Handler mode, 8-register hardware stack frame, and EXC_RETURN',
    textbookRef: 'Lecture #14 · Zhu Ch. 11',
    summary:
      'When an interrupt fires, Cortex-M automatically pushes 8 registers onto the active stack (MSP or PSP), switches into Handler Mode using MSP, puts an EXC_RETURN magic code in LR, and fetches the ISR address from the Vector Table.',
    readingSections: [
      {
        heading: '1. Auto-Stacked 8-Register Frame & EXC_RETURN',
        paragraphs: [
          'Hardware stacks xPSR, PC, LR, R12, R3, R2, R1, R0 (R0 at lowest address/top of stack). Because R4–R11 are NOT stacked by hardware, any ISR touching R4–R11 still saves them in software.',
          'Return from ISR (`BX LR` with EXC_RETURN in LR) tells hardware whether to return to Thread Mode with MSP (`0xFFFFFFF9`), Thread Mode with PSP (`0xFFFFFFFD`), or Handler Mode with MSP (`0xFFFFFFF1`).',
        ],
      },
    ],
    referenceTable: {
      title: 'Cortex-M Stack Selection & EXC_RETURN',
      columns: ['Return Target Mode', 'Stack Used on Unstack', 'LR (EXC_RETURN)'],
      rows: [
        ['Handler Mode (nested IRQ)', 'MSP', '0xFFFFFFF1'],
        ['Thread Mode (SPSEL = 0)', 'MSP', '0xFFFFFFF9'],
        ['Thread Mode (SPSEL = 1)', 'PSP', '0xFFFFFFFD'],
      ],
    },
    keyFormulas: [
      { label: 'Stack Frame Size', tex: '8\\text{ registers} \\times 4\\text{ bytes} = 32\\text{ bytes per IRQ}' },
    ],
    methodSteps: [
      'Check Thread Mode `CONTROL.SPSEL` to know whether auto-stacking targets MSP or PSP.',
      'Subtract 32 bytes (8 words) from that SP: R0 is at [SP+0], xPSR is at [SP+28].',
      'Inside the ISR itself, SP is always MSP and LR holds EXC_RETURN.',
    ],
    commonPitfalls: [
      'Thinking hardware auto-stacks R4–R11 (it only stacks caller-saved R0–R3, R12, LR, PC, xPSR).',
      'Confusing 0xFFFFFFF9 (Thread+MSP) with 0xFFFFFFFD (Thread+PSP).',
    ],
    walkthroughTitle: 'Interrupt Stacking & Unstacking Timeline (Lec 14)',
    walkthroughSubtitle: 'SP = 0x20000200 (MSP) before IRQ fires',
    walkthroughFrames: [
      {
        id: 'is1',
        stepLabel: '1. IRQ Arrives',
        badge: 'Thread Mode',
        caption: 'User code running at PC=0x0800001C with MSP=0x20000200.',
        regs: { MSP: '0x20000200', PC: '0x0800001C' },
      },
      {
        id: 'is2',
        stepLabel: '2. Auto-Stacking',
        badge: '-32 Bytes',
        caption: 'Hardware pushes xPSR, PC, LR, R12, R3, R2, R1, R0 -> MSP moves to 0x200001E0.',
        regs: { MSP: '0x200001E0', LR: '0xFFFFFFF9' },
      },
      {
        id: 'is3',
        stepLabel: '3. Execute ISR',
        badge: 'Handler Mode',
        caption: 'PC jumps to vector table ISR address. If ISR uses R0–R3 it does not push; R4+ must be pushed.',
        regs: { Mode: 'Handler (MSP)', LR: '0xFFFFFFF9' },
      },
      {
        id: 'is4',
        stepLabel: '4. BX LR Unstack',
        badge: '+32 Bytes',
        caption: 'Executing BX LR with 0xFFFFFFF9 pops the 8 registers back and resumes Thread Mode at 0x0800001C.',
        regs: { MSP: '0x20000200', PC: '0x0800001C' },
      },
    ],
  },

  'arch5:nvic-exti': {
    moduleId: 'arch5',
    subjectId: 'nvic-exti',
    title: 'NVIC Interrupt Enable, Priority & EXTI Controller',
    subtitle: 'System exceptions vs. peripheral IRQs, ISER indexing, preemption, and EXTI MUX',
    textbookRef: 'Lecture #15 · Zhu Ch. 15',
    summary:
      'The Nested Vectored Interrupt Controller (NVIC) arbitrates up to 240 peripheral interrupts (`IRQn >= 0`) alongside 16 Cortex-M system exceptions (`IRQn < 0`). Lower priority numbers mean higher urgency.',
    readingSections: [
      {
        heading: '1. Enabling Peripheral IRQs & Priority Grouping',
        paragraphs: [
          'Bare-metal enable register formula: `NVIC->ISER[IRQn / 32] = 1UL << (IRQn % 32);`.',
          'Preemption priority controls whether a new IRQ can interrupt an active ISR; sub-priority only resolves ties when two pending IRQs share the same preemption level.',
        ],
        formula: {
          label: 'NVIC ISER Bit Addressing',
          tex: '\\text{NVIC}\\to\\text{ISER}[\\lfloor \\text{IRQn}/32 \\rfloor] = 1 \\ll (\\text{IRQn} \\bmod 32)',
        },
      },
    ],
    keyFormulas: [
      { label: 'NVIC Enable', tex: '\\text{ISER}[\\text{IRQn} \\gg 5] = 1 \\ll (\\text{IRQn} \\;\\&\\; 31)' },
    ],
    methodSteps: [
      'Enable IRQ generation at the peripheral (e.g., EXTI->IMR1, EXTI->RTSR1) AND enable acceptance in NVIC.',
      'Compare preemption priority first (smaller = higher urgency), then sub-priority, then lowest IRQn.',
    ],
    commonPitfalls: [
      'Forgetting that `IRQn = 0..31` live in `ISER[0]`, `32..63` in `ISER[1]`, etc.',
      'Trying to use EXTI3 for both PA3 and PB3 simultaneously (SYSCFG_EXTICR selects one port per EXTI line).',
    ],
    walkthroughTitle: 'Configuring PA3 Rising-Edge EXTI3 (Lec 15)',
    walkthroughSubtitle: '4 steps from GPIO input to NVIC enable',
    walkthroughFrames: [
      {
        id: 'nv1',
        stepLabel: '1. GPIO Input',
        badge: 'PA3 Pull-Down',
        caption: 'Enable GPIOA clock, set PA3 MODER=00 (Input), PUPDR=10 (Pull-down).',
        codeBlock: { language: 'c', code: 'GPIOA->MODER &= ~(3U << 6);\nGPIOA->PUPDR |= (2U << 6);' },
      },
      {
        id: 'nv2',
        stepLabel: '2. SYSCFG MUX',
        badge: 'Select Port A',
        caption: 'Enable SYSCFG clock and map EXTI3 source to PA3 (000) in SYSCFG->EXTICR[0].',
        codeBlock: { language: 'c', code: 'SYSCFG->EXTICR[0] &= ~SYSCFG_EXTICR1_EXTI3;' },
      },
      {
        id: 'nv3',
        stepLabel: '3. Edge & Mask',
        badge: 'EXTI3 Rising',
        caption: 'Enable rising-edge trigger RTSR1 and unmask EXTI3 in IMR1.',
        codeBlock: { language: 'c', code: 'EXTI->RTSR1 |= (1U << 3);\nEXTI->IMR1  |= (1U << 3);' },
      },
      {
        id: 'nv4',
        stepLabel: '4. NVIC Enable',
        badge: 'EXTI3_IRQn = 9',
        caption: 'Set priority and enable EXTI3_IRQn in NVIC->ISER[0].',
        codeBlock: { language: 'c', code: 'NVIC_SetPriority(EXTI3_IRQn, 1);\nNVIC_EnableIRQ(EXTI3_IRQn);' },
      },
    ],
  },

  'arch5:isr-coding': {
    moduleId: 'arch5',
    subjectId: 'isr-coding',
    title: 'Writing Safe ISRs & Volatile Synchronization',
    subtitle: 'Checking status flags, clearing pending bits cleanly, and volatile handoff to main',
    textbookRef: 'Lectures #13, #15, #17',
    summary:
      'A well-engineered ISR checks which peripheral flag triggered it, performs minimal non-blocking work (like updating a `volatile` counter/flag), and clears ONLY the serviced interrupt flag.',
    readingSections: [
      {
        heading: '1. Flag-Clearing Polarity & Volatile Handoff',
        paragraphs: [
          'Always declare shared ISR-to-main variables `volatile` so `main()` re-reads SRAM instead of looping forever on a cached register.',
          'In shared handlers like `TIM4_IRQHandler`, test each flag (`TIM4->SR & TIM_SR_UIF`, `TIM_SR_CC1IF`) and clear ONLY the handled bit.',
        ],
      },
    ],
    keyFormulas: [
      { label: 'Volatile Flag Pattern', tex: '\\texttt{volatile int flag = 0;}\\quad \\text{ISR sets 1, main clears 0}' },
    ],
    methodSteps: [
      'Guard ISR actions with `if (PERIPH->SR & FLAG)` so spurious or multi-source IRQs are handled cleanly.',
      'Clear ONLY the serviced interrupt flag bit.',
      'Update shared `volatile` state quickly and return.',
    ],
    commonPitfalls: [
      'Forgetting to clear the interrupt pending bit (causes instant infinite re-entry into the ISR).',
      'Writing `SR = 0` instead of clearing only the handled flag bit.',
    ],
    walkthroughTitle: 'Anatomy of TIM4_IRQHandler (Lec 17 p43)',
    walkthroughSubtitle: 'Safe multi-source flag dispatch',
    walkthroughFrames: [
      {
        id: 'ic1',
        stepLabel: '1. Test Flag 1',
        badge: 'Update Event',
        caption: 'Test `if (TIM4->SR & TIM_SR_UIF)` before clearing UIF and updating counter.',
        codeBlock: { language: 'c', code: 'if (TIM4->SR & TIM_SR_UIF) {\n  TIM4->SR &= ~TIM_SR_UIF;\n  overflows++;\n}' },
      },
      {
        id: 'ic2',
        stepLabel: '2. Test Flag 2',
        badge: 'Capture Event',
        caption: 'Else test `TIM4->SR & TIM_SR_CC1IF` and clear only CC1IF.',
        codeBlock: { language: 'c', code: 'else if (TIM4->SR & TIM_SR_CC1IF) {\n  TIM4->SR &= ~TIM_SR_CC1IF;\n  captures++;\n}' },
      },
    ],
  },

  // =========================================================================
  // ARCH 6
  // =========================================================================
  'arch6:dma-engine': {
    moduleId: 'arch6',
    subjectId: 'dma-engine',
    title: 'Programmed I/O vs. DMA Bus Transfers',
    subtitle: 'AHB bus matrix, flow-through vs. fly-by transfers, and circular ring buffers',
    textbookRef: 'Lecture #16 · Zhu Ch. 13',
    summary:
      'DMA offloads repetitive memory-peripheral data movement from the CPU core across the AHB bus matrix, increasing throughput and freeing the processor to sleep or compute.',
    readingSections: [
      {
        heading: '1. Fly-by vs. Flow-through & Circular Buffers',
        paragraphs: [
          'Fly-by DMA coordinates read + write in 1 bus cycle (peripheral <-> memory only). Flow-through DMA buffers data inside the DMA controller over 2 cycles, enabling memory-to-memory copies.',
          'Non-circular mode stops when transfer count CNDTR hits 0; Circular mode reloads CNDTR automatically for continuous streaming.',
        ],
      },
    ],
    keyFormulas: [
      { label: 'DMA Bus Cycles', tex: '\\text{Fly-by} = 1\\text{ cycle},\\quad \\text{Flow-through} = 2\\text{ cycles}' },
    ],
    methodSteps: [
      'Specify peripheral address (CPAR), memory buffer address (CMAR), transfer direction, width, and count (CNDTR).',
      'Choose Circular mode for endless streams (ADC/DAC audio) and Non-Circular for finite packets.',
    ],
    commonPitfalls: [
      'Enabling memory increment while accidentally also incrementing the fixed peripheral data register address.',
    ],
    walkthroughTitle: 'PIO vs. DMA Transfer Flow (Lec 16)',
    walkthroughSubtitle: 'How DMA bypasses CPU load/store overhead',
    walkthroughFrames: [
      {
        id: 'dm1',
        stepLabel: '1. PIO Bottleneck',
        badge: 'CPU Busy',
        caption: 'With PIO, CPU executes LDR + STR for every single byte/sample, stalling main computation.',
      },
      {
        id: 'dm2',
        stepLabel: '2. DMA Request',
        badge: 'Hardware Trigger',
        caption: 'When ADC/UART is ready, it asserts DMA Request directly to the DMA controller.',
      },
      {
        id: 'dm3',
        stepLabel: '3. Bus Transfer',
        badge: 'Zero CPU Cycles',
        caption: 'DMA drives the AHB bus matrix directly between Peripheral DR and SRAM, firing an IRQ only at Half/Full buffer.',
      },
    ],
  },

  'arch6:systick-calc': {
    moduleId: 'arch6',
    subjectId: 'systick-calc',
    title: 'ARM SysTick 24-Bit System Timer',
    subtitle: 'CTRL, LOAD = ticks - 1, VAL write-clear, and deterministic millisecond delays',
    textbookRef: 'Lecture #16 · Zhu Ch. 21',
    summary:
      'Every ARM Cortex-M core contains SysTick: a 24-bit down-counter with 4 registers (CTRL, LOAD, VAL, CALIB). Writing ticks - 1 into LOAD schedules periodic interrupts or polling delays.',
    readingSections: [
      {
        heading: '1. SysTick Reload Equation & Registers',
        paragraphs: [
          'Because SysTick counts down from `LOAD` to `0` inclusive and fires when transitioning `1 -> 0`, one period equals `(LOAD + 1)` clock cycles.',
          'Writing any value to `SysTick->VAL` clears both the current counter and `COUNTFLAG` to 0 so the next clock loads `LOAD`.',
        ],
        formula: {
          label: 'SysTick Reload Value (24-bit max 0x00FFFFFF)',
          tex: '\\text{SysTick}\\to\\text{LOAD} = (f_{\\text{clk}} \\times T_{\\text{period}}) - 1',
        },
      },
    ],
    keyFormulas: [
      { label: 'SysTick LOAD', tex: '\\text{LOAD} = \\text{ticks} - 1 \\le 2^{24}-1 = 16,777,215' },
    ],
    methodSteps: [
      'Check CLKSOURCE in SysTick->CTRL (1 = full processor clock f_CPU, 0 = f_CPU / 8).',
      'Compute ticks = f_clk / tickHz (or f_clk * period_s), subtract 1, and verify <= 0x00FFFFFF.',
    ],
    commonPitfalls: [
      'Forgetting the `- 1` in `SysTick->LOAD = ticks - 1`.',
      'Exceeding 24 bits (16,777,215) at high CPU clocks (e.g., 80 MHz cannot do a 1-second single SysTick period!).',
    ],
    walkthroughTitle: 'Configuring SysTick for 1 ms at 80 MHz',
    walkthroughSubtitle: 'Lecture 16 p33 Initialization Pattern',
    walkthroughFrames: [
      {
        id: 'sy1',
        stepLabel: '1. Disable',
        badge: 'CTRL = 0',
        caption: 'Disable SysTick during setup: `SysTick->CTRL = 0;`',
      },
      {
        id: 'sy2',
        stepLabel: '2. Set LOAD',
        badge: '79,999',
        caption: '80 MHz * 1 ms = 80,000 ticks -> `SysTick->LOAD = 80000 - 1 = 79999;`',
      },
      {
        id: 'sy3',
        stepLabel: '3. Clear VAL & Start',
        badge: 'CTRL = 0x7',
        caption: 'Write `SysTick->VAL = 0;` then set CLKSOURCE (bit 2), TICKINT (bit 1), ENABLE (bit 0) -> `CTRL = 0x7`.',
      },
    ],
  },

  // =========================================================================
  // ARCH 7
  // =========================================================================
  'arch7:pwm-timing': {
    moduleId: 'arch7',
    subjectId: 'pwm-timing',
    title: 'General-Purpose Timers & PWM Waveforms',
    subtitle: 'Edge-aligned vs. center-aligned period, PWM Mode 1 vs. 2, and ARPE preload',
    textbookRef: 'Lecture #17 · Zhu Ch. 16',
    summary:
      'STM32 timers generate hardware PWM waveforms using a prescaler (PSC), auto-reload register (ARR) for period, and capture/compare registers (CCR) for duty cycle.',
    readingSections: [
      {
        heading: '1. Edge-Aligned vs. Center-Aligned Formulas',
        paragraphs: [
          'In Edge-Aligned Up-Counting (`0 -> ARR`), the counter spends `ARR + 1` cycles per period: `Period = (ARR + 1) * T_clk`. PWM Mode 1 is active when `CNT < CCR` (`Duty = CCR / (ARR + 1)`); Mode 2 is active when `CNT >= CCR`.',
          'In Center-Aligned (`0 -> ARR -> 0`), turnaround points do not double-count, so `Period = 2 * ARR * T_clk` and `Duty_Mode1 = CCR / ARR`, `Duty_Mode2 = 1 - CCR / ARR`.',
        ],
        formula: {
          label: 'Timer Clock & PWM Period',
          tex: 'T_{\\text{clk}} = \\frac{\\text{PSC} + 1}{f_{\\text{TIM}}},\\qquad T_{\\text{edge}} = (\\text{ARR} + 1)T_{\\text{clk}},\\qquad T_{\\text{center}} = 2\\cdot\\text{ARR}\\cdot T_{\\text{clk}}',
        },
      },
    ],
    keyFormulas: [
      { label: 'Edge-Aligned Period', tex: 'T = (\\text{ARR} + 1) \\cdot T_{\\text{clk}}' },
      { label: 'Center-Aligned Period', tex: 'T = 2 \\cdot \\text{ARR} \\cdot T_{\\text{clk}}' },
    ],
    methodSteps: [
      'Identify counting mode first: Edge-Aligned uses `(ARR + 1)`, Center-Aligned uses `2 * ARR`.',
      'Check PWM Mode 1 (High when CNT < CCR) vs. PWM Mode 2 (High when CNT >= CCR).',
      'Enable ARPE = 1 so ARR updates apply synchronously at Update Events (UEV).',
    ],
    commonPitfalls: [
      'Adding +1 to ARR in Center-Aligned mode (`2 * (ARR + 1)` is wrong — correct formula is `2 * ARR`).',
      'Mixing up Mode 1 (`Duty = CCR/(ARR+1)`) and Mode 2 (`Duty = 1 - CCR/(ARR+1)`).',
    ],
    walkthroughTitle: 'Comparing Edge vs. Center-Aligned PWM (Lec 17)',
    walkthroughSubtitle: 'ARR = 6, CCR = 3 in PWM Mode 2',
    walkthroughFrames: [
      {
        id: 'pw1',
        stepLabel: '1. Up-Counting',
        badge: '7 Clock Cycles',
        caption: 'Counts 0, 1, 2, 3, 4, 5, 6 (7 cycles). Mode 2 is High for CNT >= 3 (3, 4, 5, 6 = 4 cycles -> Duty = 4/7).',
      },
      {
        id: 'pw2',
        stepLabel: '2. Center-Aligned',
        badge: '12 Clock Cycles',
        caption: 'Counts 0..6..1 (2 * 6 = 12 cycles). Mode 2 is High for CNT >= 3 -> Duty = 1 - 3/6 = 50%.',
      },
    ],
  },

  'arch7:input-capture': {
    moduleId: 'arch7',
    subjectId: 'input-capture',
    title: 'Input Capture & Timer Interrupt Flags',
    subtitle: 'Edge timestamp latching into CCR, input prescaler, and TIMx->SR handling',
    textbookRef: 'Lecture #17 p24–43',
    summary:
      'Input Capture latches the free-running timer counter `CNT` into `CCR` the instant an external rising or falling edge arrives, enabling precision period and pulse-width measurement.',
    readingSections: [
      {
        heading: '1. Capturing Timestamps & Prescaling Edges',
        paragraphs: [
          'Subtracting two consecutive captured timestamps `delta = CCR_new - CCR_old` (handling wrap-around across `ARR + 1`) yields the exact input signal period in timer ticks.',
          'An input prescaler lets hardware capture every 2nd, 4th, or 8th rising edge to reduce interrupt overhead on high-frequency pulses.',
        ],
      },
    ],
    keyFormulas: [
      { label: 'Measured Frequency', tex: 'f_{\\text{in}} = \\frac{f_{\\text{CNT}}}{\\text{CCR}_2 - \\text{CCR}_1}' },
    ],
    methodSteps: [
      'Configure channel CCyS bits as Input and choose rising/falling edge polarity.',
      'Enable CCyIE in TIMx->DIER and enable TIMx_IRQn in NVIC.',
      'In ISR, check TIMx->SR & TIM_SR_CCyIF, read CCRy, and clear flag with `&= ~TIM_SR_CCyIF`.',
    ],
    commonPitfalls: [
      'Assuming `TIMx->SR` clears when writing 1 (STM32 timer SR flags are cleared by writing 0: `&= ~flag`, or reading CCR!).',
    ],
    walkthroughTitle: 'Pulse Period Measurement with Input Capture',
    walkthroughSubtitle: 'How hardware timestamps eliminate polling latency',
    walkthroughFrames: [
      {
        id: 'icp1',
        stepLabel: '1. Edge 1 Latch',
        badge: 'CCR1 = 120',
        caption: 'First rising edge latches CNT=120 into CCR1 and fires CC1IF.',
      },
      {
        id: 'icp2',
        stepLabel: '2. Edge 2 Latch',
        badge: 'CCR1 = 620',
        caption: 'Second rising edge latches CNT=620 -> Δ = 500 timer ticks = exact signal period!',
      },
    ],
  },

  // =========================================================================
  // ARCH 8
  // =========================================================================
  'arch8:adc-dac': {
    moduleId: 'arch8',
    subjectId: 'adc-dac',
    title: 'Analog Interfacing: SAR ADC & R-2R DAC',
    subtitle: 'ADC resolution, ±0.5 LSB error, RC sampling time, SAR conversion cycles, and DAC buffers',
    textbookRef: 'Lecture #18 · Zhu Ch. 20',
    summary:
      'Successive-Approximation (SAR) ADCs sample an analog voltage onto an internal RC capacitor and resolve 1 bit per clock cycle (`T_ADC = T_sampling + N`). R-2R ladder DACs synthesize analog voltages using only R and 2R resistors plus an output buffer.',
    readingSections: [
      {
        heading: '1. ADC Quantization, Sampling Time & Conversion Time',
        paragraphs: [
          'An N-bit ADC maps [0, V_REF] onto integer codes 0 .. 2^N - 1 with step `LSB = V_REF / (2^N - 1)` and max rounding error `±0.5 LSB`.',
          'For SAR ADCs, `T_ADC = T_sampling + N` clock cycles. Sampling time must exceed the RC settling time required for `V_C(t) = V_in(1 - e^(-t/RC))` to come within `0.5 LSB` of `V_in`.',
        ],
        formula: {
          label: 'ADC LSB & Total Conversion Time',
          tex: '\\text{LSB} = \\frac{V_{\\text{REF}}}{2^N - 1},\\qquad T_{\\text{ADC}} = \\frac{T_{\\text{sampling}} + N}{f_{\\text{ADC}}}',
        },
      },
    ],
    keyFormulas: [
      { label: 'Quantization Step', tex: '\\text{LSB} = V_{\\text{REF}} / (2^N - 1)' },
      { label: 'Digital Code', tex: 'D = \\text{round}\\left((2^N - 1) \\cdot V_{\\text{in}} / V_{\\text{REF}}\\right)' },
    ],
    methodSteps: [
      'Check N-bit resolution to compute LSB = V_REF / (2^N - 1) and Error = ±0.5 LSB.',
      'Add programmed sampling cycles + N conversion cycles before dividing by f_ADC.',
      'Use Scan Mode + DMA when sampling multiple regular channels sharing ADC_DR.',
    ],
    commonPitfalls: [
      'Dividing V_REF by 2^N instead of (2^N - 1) when computing LSB step size.',
      'Forgetting to add N conversion cycles to T_sampling.',
    ],
    walkthroughTitle: '12-Bit SAR ADC at 16 MHz (Lec 18 p15)',
    walkthroughSubtitle: 'Computing T_ADC for 4-cycle sampling',
    walkthroughFrames: [
      {
        id: 'ad1',
        stepLabel: '1. Sample Phase',
        badge: '4 Cycles',
        caption: 'Input switch closes for T_sampling = 4 cycles to charge internal capacitor within 0.5 LSB.',
      },
      {
        id: 'ad2',
        stepLabel: '2. SAR Bit-Test',
        badge: '12 Cycles',
        caption: '12-bit SAR binary search resolves MSB down to LSB in 12 cycles -> 16 cycles total = 1.0 µs at 16 MHz.',
      },
    ],
  },

  'arch8:i2c-spi': {
    moduleId: 'arch8',
    subjectId: 'i2c-spi',
    title: 'Synchronous Serial Buses: I2C & SPI',
    subtitle: 'Open-drain I2C addressing/arbitration vs. full-duplex SPI CPOL/CPHA modes',
    textbookRef: 'Lecture #11 · Zhu Ch. 17–18',
    summary:
      'I2C uses 2 open-drain wires (SDA, SCL) with 7/10-bit device addresses, ACK/NACK, and multi-controller wired-AND arbitration. SPI uses 4 push-pull wires (SCLK, MOSI, MISO, SS) for fast full-duplex exchange configured by CPOL and CPHA.',
    readingSections: [
      {
        heading: '1. I2C Wired-AND vs. SPI Clock Polarity/Phase',
        paragraphs: [
          'On I2C, pulling a line LOW (0) overrides releasing it HIGH (1), preventing electrical shorts and letting losing controllers detect arbitration loss cleanly.',
          'On SPI, `CPOL` sets idle SCLK level (0=Low, 1=High) and `CPHA` sets the sampling edge (0=1st edge, 1=2nd edge).',
        ],
      },
    ],
    referenceTable: {
      title: 'I2C vs. SPI Architectural Comparison (Lec 11)',
      columns: ['Feature', 'I2C', 'SPI'],
      rows: [
        ['Signal Wires', '2 (SDA, SCL)', '4 (SCLK, MOSI, MISO, SS per target)'],
        ['Driver Type', 'Open-Drain + pull-ups', 'Push-Pull (fast edges)'],
        ['Duplex', 'Half-duplex', 'Full-duplex'],
        ['Target Selection', '7-bit or 10-bit address + R/W', 'Dedicated Chip Select (SS) pin'],
        ['Hardware ACK', 'Yes (9th clock ACK/NACK)', 'No hardware ACK'],
      ],
    },
    keyFormulas: [
      { label: 'SPI Modes', tex: '\\text{CPOL}=\\text{idle level},\\; \\text{CPHA}=0\\text{ (1st edge)} / 1\\text{ (2nd edge)}' },
    ],
    methodSteps: [
      'Remember I2C 0 always beats 1 on open-drain wired-AND lines.',
      'For SPI CPOL/CPHA: draw SCLK starting at idle = CPOL, then pick the 1st transition (CPHA=0) or 2nd transition (CPHA=1).',
    ],
    commonPitfalls: [
      'Assuming CPHA=0 always means rising edge (when CPOL=1, the 1st edge is falling!).',
    ],
    walkthroughTitle: 'Decoding SPI Gyro Command Byte (Lec 11 p27)',
    walkthroughSubtitle: 'Packing R/W, M/S, and 6-bit register address',
    walkthroughFrames: [
      {
        id: 'sp1',
        stepLabel: '1. Bit Fields',
        badge: '[7]=R/W, [6]=M/S',
        caption: 'Bit 7 = 1 for Read; Bit 6 = 1 for Multi-byte; Bits [5:0] = register address & 0x3F.',
      },
      {
        id: 'sp2',
        stepLabel: '2. Read Addr 0x28',
        badge: '0xE8',
        caption: '(1 << 7) | (1 << 6) | 0x28 = 0x80 | 0x40 | 0x28 = 0xE8.',
      },
    ],
  },

  'arch8:uart-usb': {
    moduleId: 'arch8',
    subjectId: 'uart-usb',
    title: 'Asynchronous UART & USB Basics',
    subtitle: 'UART start/stop/parity framing, STM32 USARTDIV/BRR, USB speeds & NRZI',
    textbookRef: 'Lecture #12 · Zhu Ch. 19 & 22',
    summary:
      'UART transmits bytes asynchronously over TX/RX using a logic-LOW start bit for mid-bit clock recovery and a logic-HIGH stop bit. USB uses differential D+/D- with 1.5 kΩ pull-up speed detection and NRZI encoding.',
    readingSections: [
      {
        heading: '1. UART Framing & STM32 Baud Rate Register (BRR)',
        paragraphs: [
          'An asynchronous UART frame consists of 1 LOW Start bit, 7–9 data bits (LSB first), optional Parity bit, and 1–2 HIGH Stop bits. Missing Stop bit triggers a Framing Error.',
          'STM32 computes `USARTDIV = f_PCLK / (8 * (2 - OVER8) * Baud)`. When OVER8 = 0 (16x oversampling), BRR[15:4] is the integer mantissa and BRR[3:0] is the 4-bit fraction in 1/16ths.',
        ],
        formula: {
          label: 'STM32 UART Baud Divisor',
          tex: '\\text{USARTDIV} = \\frac{f_{\\text{PCLK}}}{8 \\times (2 - \\text{OVER8}) \\times \\text{Baud}}',
        },
      },
    ],
    keyFormulas: [
      { label: '16x Oversampling (OVER8=0)', tex: '\\text{USARTDIV} = f_{\\text{PCLK}} / (16 \\times \\text{Baud})' },
    ],
    methodSteps: [
      'Check OVER8 (0 -> divide by 16 * Baud and 4-bit fraction; 1 -> divide by 8 * Baud and 3-bit fraction).',
      'For USB speed identification: 1.5 kΩ pull-up on D+ = Full-Speed (12 Mbps); on D- = Low-Speed (1.5 Mbps).',
    ],
    commonPitfalls: [
      'Forgetting that Start bit is LOW (0) and Stop bit is HIGH (1).',
      'Using 16x oversampling fraction layout when OVER8 = 1.',
    ],
    walkthroughTitle: 'STM32 UART 9600 Baud @ 16 MHz (Lec 12 p10)',
    walkthroughSubtitle: 'Computing USARTDIV and packing BRR',
    walkthroughFrames: [
      {
        id: 'ua1',
        stepLabel: '1. Compute DIV',
        badge: 'OVER8 = 0',
        caption: '16,000,000 / (16 * 9600) = 104.1667.',
      },
      {
        id: 'ua2',
        stepLabel: '2. Quantize 1/16',
        badge: '0.1667 * 16 ≈ 3',
        caption: 'Mantissa = 104 = 0x68, Fraction = round(0.1667 * 16) = 3 (0x3) -> BRR = 0x0683.',
      },
    ],
  },
};

export function getCegSectionLesson(moduleId: CegModuleId, subjectId: string): CegSectionLesson {
  const key = `${moduleId}:${subjectId}`;
  return (
    SECTION_LESSONS[key] ??
    SECTION_LESSONS['arch1:int-flags']
  );
}

// ============================================================================
// Worked Examples (Tiers 1..3) with "New Numbers" seed support
// ============================================================================

export function generateCegSectionExample(
  moduleId: CegModuleId,
  subjectId: string,
  tier: CegExampleTier,
  seed: number,
): CegWorkedExample {
  const s = seed + tier * 7;

  if (moduleId === 'arch1' && subjectId === 'q-fixed') {
    const m = pickSeeded([4, 5, 6, 7], s);
    const n = pickSeeded([8, 10, 11], s + 1);
    if (tier === 1) {
      return {
        tier,
        title: `Bit Width of Signed Q${m}.${n} vs UQ${m}.${n}`,
        prompt: `How many total bits are required for signed Q${m}.${n} vs unsigned UQ${m}.${n}?`,
        solutionSteps: [
          `Signed Q${m}.${n} requires 1 sign bit + ${m} integer bits + ${n} fractional bits.`,
          `Total signed bits = 1 + ${m} + ${n} = ${1 + m + n} bits.`,
          `Unsigned UQ${m}.${n} omits the sign bit -> ${m} + ${n} = ${m + n} bits.`,
        ],
        finalAnswer: `Q${m}.${n}: ${1 + m + n} bits; UQ${m}.${n}: ${m + n} bits`,
      };
    }
    const mag = pickSeeded([1.25, 2.5, 3.75, 5.125], s);
    const scaled = Math.round(mag * 1024);
    const hexPos = `0x${scaled.toString(16).toUpperCase().padStart(4, '0')}`;
    const hexNeg = `0x${((-scaled) & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;
    return {
      tier,
      title: `Converting ${tier === 3 ? -mag : mag} to 16-bit Q5.10 Hex`,
      prompt: `Express ${tier === 3 ? -mag : mag} in signed 16-bit Q5.10 hexadecimal format.`,
      solutionSteps: [
        `Take magnitude ${mag} and multiply by 2^10 (1024) = ${scaled}.`,
        `Convert ${scaled} to 16-bit binary/hex = ${hexPos}.`,
        tier === 3
          ? `Since negative, take Two's Complement (~${hexPos} + 1) = ${hexNeg}.`
          : `Positive number stays ${hexPos}.`,
      ],
      finalAnswer: tier === 3 ? hexNeg : hexPos,
    };
  }

  if (moduleId === 'arch2' && (subjectId === 'bit-ops' || subjectId === 'driver-code')) {
    const ch = pickSeeded([0, 1, 2, 3, 4], s);
    const bias = pickSeeded([-3, -1, 2, 3], s + 2);
    const initReg = 0xef123456;
    const shift = 6 * ch;
    const maskedBias = bias & 0x7;
    const afterClr = (initReg & ~(0x7 << shift)) >>> 0;
    const afterSet = (afterClr | (maskedBias << shift)) >>> 0;
    return {
      tier,
      title: `MAGCON SetBias(ch=${ch}, b=${bias})`,
      prompt: `Given MAGCON = ${formatHex32(initReg)}, trace SetBias(${ch}, ${bias}) preserving all Z/Y/Xn/FLUXn bits.`,
      registerMap: MAGCON_REG_MAP,
      solutionSteps: [
        `Channel ${ch} BIAS field starts at bit 6 * ${ch} = ${shift} (3 bits wide -> mask 0b111).`,
        `Clear existing BIAS${ch}: regVal &= ~(0b111 << ${shift}) -> ${formatHex32(afterClr)}.`,
        `Mask input bias to 3 bits: (${bias} & 0b111) = 0b${maskedBias.toString(2).padStart(3, '0')}.`,
        `Shift by ${shift} and OR: regVal |= (${maskedBias} << ${shift}) -> ${formatHex32(afterSet)}.`,
      ],
      finalAnswer: `MAGCON = ${formatHex32(afterSet)}`,
    };
  }

  if (moduleId === 'arch3' || moduleId === 'arch4') {
    const a = pickSeeded([0xc0000000, 0x77777777, 0x66666666], s);
    const b = pickSeeded([0x80000000, 0x66666666, 0x55555555], s + 1);
    const isSub = tier === 2;
    const sum64 = a + b;
    const res = isSub ? (a - b) >>> 0 : sum64 >>> 0;
    const n = (res >>> 31) & 1;
    const z = res === 0 ? 1 : 0;
    const c = isSub ? (a >= b ? 1 : 0) : sum64 > 0xffffffff ? 1 : 0;
    const v = isSub
      ? ((a ^ b) & (a ^ res) & 0x80000000) !== 0
        ? 1
        : 0
      : (~(a ^ b) & (a ^ res) & 0x80000000) !== 0
        ? 1
        : 0;
    return {
      tier,
      title: `${isSub ? 'SUBS' : 'ADDS'} R0, R0, R1 Flag Computation`,
      prompt: `Compute R0 and NZCV flags for \`${isSub ? 'SUBS' : 'ADDS'} R0, R0, R1\` with R0=${formatHex32(a)}, R1=${formatHex32(b)}.`,
      codeBlock: { language: 'arm', code: `${isSub ? 'SUBS' : 'ADDS'} R0, R0, R1` },
      solutionSteps: [
        `32-bit hex result R0 = ${formatHex32(res)}.`,
        `Sign bit 31 = ${n} (N=${n}); non-zero -> Z=${z}.`,
        isSub
          ? `Unsigned ${formatHex32(a)} >= ${formatHex32(b)} is ${a >= b} (no borrow) -> C=${c}.`
          : `Unsigned carry-out beyond 32 bits -> C=${c}.`,
        `Signed overflow check -> V=${v}.`,
      ],
      finalAnswer: `R0=${formatHex32(res)} · N=${n}, Z=${z}, C=${c}, V=${v}`,
    };
  }

  // Modules 5-8 tailored worked examples
  if (moduleId === 'arch5') {
    const irqn = pickSeeded([9, 28, 38, 44, 51], s);
    const idx = Math.floor(irqn / 32);
    const bit = irqn % 32;
    return {
      tier,
      title: `Bare-Metal NVIC Enable for IRQn = ${irqn}`,
      prompt: `Compute the exact NVIC->ISER register index and bit mask for peripheral interrupt IRQn = ${irqn}.`,
      solutionSteps: [
        `Each ISER register controls 32 interrupts: index = floor(${irqn} / 32) = ${idx}.`,
        `Bit offset within ISER[${idx}] = ${irqn} % 32 = ${bit}.`,
        `Write-1-to-enable statement: NVIC->ISER[${idx}] = 1UL << ${bit};`,
      ],
      finalAnswer: `NVIC->ISER[${idx}] = 1UL << ${bit};`,
    };
  }

  if (moduleId === 'arch6') {
    const fMhz = pickSeeded([16, 48, 80], s);
    const ms = pickSeeded([1, 2, 5], s + 1);
    const ticks = fMhz * 1000 * ms;
    return {
      tier,
      title: `SysTick Reload for ${ms} ms @ ${fMhz} MHz`,
      prompt: `Calculate SysTick->LOAD for a ${ms} ms interrupt interval with CPU clock = ${fMhz} MHz (CLKSOURCE=1).`,
      solutionSteps: [
        `Total cycles = (${fMhz} × 10^6 Hz) × (${ms} × 10^-3 s) = ${ticks} cycles.`,
        `Subtract 1 because counter counts LOAD..0 inclusive: ${ticks} - 1 = ${ticks - 1}.`,
        `Confirm 24-bit range: ${ticks - 1} <= 16,777,215 (Valid!).`,
      ],
      finalAnswer: `SysTick->LOAD = ${ticks - 1}`,
    };
  }

  if (moduleId === 'arch7') {
    const arr = pickSeeded([6, 9, 19, 99], s);
    const ccr = Math.max(1, Math.floor(arr / 3));
    const isCenter = tier >= 2;
    const per = isCenter ? 2 * arr : arr + 1;
    const duty = isCenter ? Math.round((ccr / arr) * 1000) / 10 : Math.round((ccr / (arr + 1)) * 1000) / 10;
    return {
      tier,
      title: `${isCenter ? 'Center-Aligned' : 'Edge-Aligned'} PWM Mode 1 (ARR=${arr}, CCR=${ccr})`,
      prompt: `Find the PWM period (in timer clock cycles) and duty cycle for ARR=${arr}, CCR=${ccr}, PWM Mode 1.`,
      solutionSteps: [
        isCenter
          ? `Center-aligned period = 2 * ARR * T_clk = 2 * ${arr} = ${per} T_clk.`
          : `Edge-aligned period = (ARR + 1) * T_clk = ${arr + 1} T_clk.`,
        `PWM Mode 1 duty = CCR / ${isCenter ? 'ARR' : '(ARR + 1)'} = ${ccr} / ${isCenter ? arr : arr + 1} = ${duty}%.`,
      ],
      finalAnswer: `Period = ${per} T_clk, Duty = ${duty}%`,
    };
  }

  const bits = pickSeeded([8, 10, 12], s);
  const vref = pickSeeded([3.3, 5.0], s + 1);
  const lsbMv = Number(((vref / ((1 << bits) - 1)) * 1000).toFixed(3));
  return {
    tier,
    title: `${bits}-Bit ADC Resolution @ V_REF = ${vref} V`,
    prompt: `Compute the LSB step voltage and max quantization error for a ${bits}-bit ADC with V_REF = ${vref} V.`,
    solutionSteps: [
      `Number of quantization intervals = 2^${bits} - 1 = ${(1 << bits) - 1}.`,
      `LSB = ${vref} V / ${(1 << bits) - 1} = ${lsbMv} mV.`,
      `Max quantization error = ±0.5 LSB = ±${Number((lsbMv / 2).toFixed(3))} mV.`,
    ],
    finalAnswer: `LSB = ${lsbMv} mV, Max Error = ±${Number((lsbMv / 2).toFixed(3))} mV`,
  };
}

// ============================================================================
// Zero-Penalty Guided Lesson Exercises (per module)
// ============================================================================

export function generateCegGuidedExercise(
  moduleId: CegModuleId,
  subjectId: string,
  seed: number,
): CegGuidedExercise {
  void subjectId;
  const s = Math.abs(seed);

  if (moduleId === 'arch1') {
    const lit = pickSeeded(['"ARM\\n"', '"CEG3136\\n"'], s);
    const bytes = lit === '"ARM\\n"' ? 5 : 9;
    return {
      title: 'Quick Check: Data Formats & Strings',
      prompt: `Answer these 3 zero-penalty checks before jumping into drills:`,
      steps: [
        {
          id: 'g1',
          kind: 'text',
          prompt: `How many bytes are needed in C to store ${lit} (including NUL terminator)?`,
          hint: '\\n counts as 1 byte, plus 1 byte for \\0.',
          explanation: `${lit} has ${bytes - 1} explicit characters/escapes + 1 NUL byte = ${bytes} bytes.`,
          expectedValue: String(bytes),
          acceptFormat: 'dec',
          placeholder: 'bytes',
        },
        {
          id: 'g2',
          kind: 'choice',
          prompt: 'Which Q-format uses 1 + 5 + 10 = 16 bits?',
          hint: 'Signed Qm.n adds 1 sign bit.',
          explanation: 'Signed Q5.10 has 1 sign + 5 int + 10 frac = 16 bits.',
          options: [
            { id: 'a', label: 'UQ5.10' },
            { id: 'b', label: 'Q5.10' },
            { id: 'c', label: 'Q6.10' },
          ],
          correctOptionId: 'b',
        },
      ],
    };
  }

  if (moduleId === 'arch2') {
    const ch = pickSeeded([1, 2, 3], s);
    return {
      title: 'Quick Check: Register Bitfields',
      prompt: `Verify bit positions on MAGCON Channel ${ch} before coding:`,
      registerMap: MAGCON_REG_MAP,
      steps: [
        {
          id: 'g1',
          kind: 'text',
          prompt: `What is the starting bit index (LSB) of BIAS${ch} (each channel is 6 bits)?`,
          hint: 'BIASn starts at 6 * n.',
          explanation: `BIAS${ch} starts at bit 6 * ${ch} = ${6 * ch}.`,
          expectedValue: String(6 * ch),
          acceptFormat: 'dec',
          placeholder: 'bit index',
        },
        {
          id: 'g2',
          kind: 'choice',
          prompt: 'Which expression removes sign extension from a 3-bit signed Bias_t b before shifting?',
          hint: '3 bits = 0b111 = 0x7.',
          explanation: '`b & 0b111` keeps only the lowest 3 bits.',
          options: [
            { id: 'a', label: 'b & ~0x7' },
            { id: 'b', label: 'b & 0b111' },
            { id: 'c', label: 'b | 0b111' },
          ],
          correctOptionId: 'b',
        },
      ],
    };
  }

  if (moduleId === 'arch3' || moduleId === 'arch4') {
    return {
      title: 'Quick Check: ARM T32 Tracing & AAPCS',
      prompt: 'Check these core ARM rules with no life penalty:',
      steps: [
        {
          id: 'g1',
          kind: 'choice',
          prompt: 'After `ADDS` sets V=1, you execute `EORS R0, R0, R0`. What is V now?',
          hint: 'Bitwise instructions never compute arithmetic overflow.',
          explanation: 'Bitwise instructions preserve V unchanged, so V remains 1.',
          options: [
            { id: 'a', label: 'V = 0' },
            { id: 'b', label: 'V = 1 (unchanged)' },
          ],
          correctOptionId: 'b',
        },
        {
          id: 'g2',
          kind: 'choice',
          prompt: 'Which registers MUST a subroutine save on the stack if it modifies them?',
          hint: 'Caller saves R0–R3; callee saves R4–R11.',
          explanation: 'AAPCS designates R4–R11 as callee-saved preserved registers.',
          options: [
            { id: 'a', label: 'R0–R3' },
            { id: 'b', label: 'R4–R11' },
          ],
          correctOptionId: 'b',
        },
      ],
    };
  }

  return {
    title: 'Quick Check: Peripherals & Real-Time Timing',
    prompt: 'Verify these core embedded peripheral rules:',
    steps: [
      {
        id: 'g1',
        kind: 'choice',
        prompt: 'In ARM Cortex-M, which numeric priority number represents the HIGHEST urgency?',
        hint: '0 is top urgency in NVIC.',
        explanation: 'Lower priority numbers indicate higher urgency (0 is highest programmable priority).',
        options: [
          { id: 'a', label: '0 (lowest number)' },
          { id: 'b', label: '15 (highest number)' },
        ],
        correctOptionId: 'a',
      },
      {
        id: 'g2',
        kind: 'choice',
        prompt: 'What happens if an ISR returns without clearing its peripheral pending interrupt flag?',
        hint: 'Does BX LR clear peripheral flags automatically?',
        explanation: 'Hardware immediately re-enters the ISR in an infinite loop.',
        options: [
          { id: 'a', label: 'The NVIC auto-clears it cleanly' },
          { id: 'b', label: 'The CPU immediately re-enters the ISR endlessly' },
        ],
        correctOptionId: 'b',
      },
    ],
  };
}
