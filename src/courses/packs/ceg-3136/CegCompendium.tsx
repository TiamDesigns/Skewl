import React from 'react';

export const CegCompendium: React.FC = () => (
  <>
    <section className="p-3.5 skewl-parchment space-y-1.5 font-mono text-[11px] leading-relaxed">
      <div className="font-sans font-bold uppercase tracking-wide text-[11px]" style={{ color: '#2563EB' }}>
        Mod 1 · Data Rep, IEEE 754, C Strings &amp; Bitfields
      </div>
      <div><strong>Signed Qm.n:</strong> val = raw · 2^(-n), range [-2^m, 2^m - 2^(-n)]; mul Q(m1+m2).(n1+n2) &gt;&gt; n</div>
      <div><strong>IEEE 754 (32b):</strong> (-1)^S · (1.F) · 2^(E-127); S=[31], E=[30:23] bias 127, F=[22:0]</div>
      <div><strong>Mask RMW:</strong> REG = (REG &amp; ~(MASK &lt;&lt; pos)) | ((val &amp; MASK) &lt;&lt; pos)</div>
      <div><strong>Signed Extract:</strong> ((int32_t)(REG &lt;&lt; (31 - hi))) &gt;&gt; (31 - hi + lo)</div>
    </section>

    <section className="p-3.5 skewl-parchment space-y-1.5 font-mono text-[11px] leading-relaxed">
      <div className="font-sans font-bold uppercase tracking-wide text-[11px]" style={{ color: '#2563EB' }}>
        Mod 2 · STM32 Memory Map &amp; GPIO Registers
      </div>
      <div><strong>Map:</strong> Flash 0x0000_0000 | SRAM 0x2000_0000 | Periph 0x4000_0000 | PPB 0xE000_0000</div>
      <div><strong>Bit-Band:</strong> alias = alias_base + 32 · byte_offset + 4 · bit</div>
      <div><strong>GPIO:</strong> Enable RCC clock first! MODER (2b: 00 In, 01 Out, 10 AF, 11 Analog); BSRR [15:0]=Set, [31:16]=Reset (atomic W1)</div>
    </section>

    <section className="p-3.5 skewl-parchment space-y-1.5 font-mono text-[11px] leading-relaxed">
      <div className="font-sans font-bold uppercase tracking-wide text-[11px]" style={{ color: '#2563EB' }}>
        Mod 3 · ARM Cortex-M4 ISA, Flags &amp; Addressing
      </div>
      <div><strong>xPSR NZCV:</strong> N=res[31]; Z=(res==0); SUB/CMP carry: C=(A &gt;= B unsigned); ADD/SUB overflow V when signed range exceeded</div>
      <div><strong>Little-Endian:</strong> LSB stored at lowest byte address [addr]</div>
      <div><strong>Indexing:</strong> Pre [Rn, #off]! (updates Rn before); Post [Rn], #off (updates after); LDR R0, [R1, R2, LSL #2]</div>
    </section>

    <section className="p-3.5 skewl-parchment space-y-1.5 font-mono text-[11px] leading-relaxed">
      <div className="font-sans font-bold uppercase tracking-wide text-[11px]" style={{ color: '#2563EB' }}>
        Mod 4 · Branches, IT Blocks, Stack &amp; AAPCS
      </div>
      <div><strong>Cond:</strong> Signed GT/GE/LT/LE | Unsigned HI/HS(CS)/LO(CC)/LS</div>
      <div><strong>IT&#123;xyz&#125; cond:</strong> up to 4 conditional insns (T=cond, E=!cond); branch only at last slot</div>
      <div><strong>Full-Descending Stack:</strong> PUSH decr SP by 4k, lowest reg -&gt; lowest addr; POP incr SP, lowest addr -&gt; lowest reg</div>
      <div><strong>AAPCS:</strong> Args R0-R3, Ret R0; Callee preserves R4-R11 &amp; SP (8-byte aligned); save LR before BL</div>
    </section>

    <section className="p-3.5 skewl-parchment space-y-1.5 font-mono text-[11px] leading-relaxed">
      <div className="font-sans font-bold uppercase tracking-wide text-[11px]" style={{ color: '#2563EB' }}>
        Mod 5 · NVIC, EXTI, Stacking &amp; DMA
      </div>
      <div><strong>HW Exception Frame (32B):</strong> [SP+0..+28] = R0, R1, R2, R3, R12, LR, PC, xPSR; LR = 0xFFFFFFF9 (MSP) / 0xFFFFFFFD (PSP)</div>
      <div><strong>NVIC:</strong> ISER[irq &gt;&gt; 5] = 1U &lt;&lt; (irq &amp; 31); EXTI ISR writes EXTI-&gt;PR = (1U &lt;&lt; line) (w1c); shared ISR vars must be volatile</div>
      <div><strong>DMA Periph-&gt;Mem:</strong> PINC=0, MINC=1, CIRC=1 for ring buffers</div>
    </section>

    <section className="p-3.5 skewl-parchment space-y-1.5 font-mono text-[11px] leading-relaxed">
      <div className="font-sans font-bold uppercase tracking-wide text-[11px]" style={{ color: '#2563EB' }}>
        Mod 6 · SysTick &amp; Timers (PWM / Input Capture)
      </div>
      <div><strong>SysTick (24b):</strong> T_tick = (LOAD + 1) / f_clk; LOAD &lt;= 0xFFFFFF</div>
      <div><strong>Timer Update:</strong> f_up = f_tim / ((PSC + 1)(ARR + 1)); Center-aligned multiplies period by 2</div>
      <div><strong>PWM &amp; IC:</strong> Duty = CCRx / (ARR + 1); Unsigned period delta across 16b wrap: (uint16_t)(c2 - c1)</div>
    </section>

    <section className="p-3.5 skewl-parchment space-y-1.5 font-mono text-[11px] leading-relaxed">
      <div className="font-sans font-bold uppercase tracking-wide text-[11px]" style={{ color: '#2563EB' }}>
        Mod 7 &amp; 8 · ADC/DAC &amp; Serial Buses (UART/SPI/I2C/USB)
      </div>
      <div><strong>ADC:</strong> 1 LSB = V_ref / 2^N; Code = round(V_in / LSB), err &lt;= +/-0.5 LSB</div>
      <div><strong>UART:</strong> 1 Start(0) + 8/9 Data (LSB first) + Parity + Stop(1); DataRate = Baud · (DataBits / FrameBits)</div>
      <div><strong>SPI Modes 0..3:</strong> (CPOL, CPHA); I2C open-drain wired-AND; USB NRZI (0=toggle, 1=hold, stuff after six 1s), FS D+ 1.5k pull-up</div>
    </section>
  </>
);
