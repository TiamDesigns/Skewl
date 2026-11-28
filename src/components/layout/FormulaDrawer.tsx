import React, { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';
import { MathTex } from '../common/MathTex';

interface FormulaDrawerProps {
  open: boolean;
  onClose: () => void;
  courseEngine?: 'circuit-theory-1' | 'comp-arch-2' | 'custom-syllabus';
}

export const FormulaDrawer: React.FC<FormulaDrawerProps> = ({
  open,
  onClose,
  courseEngine = 'circuit-theory-1',
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex justify-end bg-black/60"
    >
      <div
        className="w-full max-w-md h-full skewl-surface border-l-[1.5px] flex flex-col"
        style={{ boxShadow: '-4px 0 0 var(--tactile-shadow)' }}
      >
        <div
          className="p-4 border-b-[1.5px] flex items-center justify-between"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-2 font-display-ghibli font-bold text-base">
            <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-gold)' }} />
            <span>
              {courseEngine === 'comp-arch-2'
                ? 'CEG 3136 Architecture Compendium (Mod 1–8)'
                : 'ELG 2138 Field Compendium (Mod 1–8)'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 skewl-tactile-btn skewl-surface-soft"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
          {courseEngine === 'comp-arch-2' ? (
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
          ) : (
            <>
          <section className="p-3.5 skewl-parchment space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-[11px]" style={{ color: '#4B744F' }}>
              Mod 1 · Elements, PSC &amp; Tellegen
            </div>
            <MathTex
              tex="i = \frac{dq}{dt},\; v = \frac{dw}{dq},\; p_{\text{abs}} = \begin{cases} +vi & \text{arrow enters } + \\ -vi & \text{arrow enters } - \end{cases}"
              block
            />
            <MathTex tex="\sum_{k=1}^N p_k = 0" block />
          </section>

          <section className="p-3.5 skewl-parchment space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-[11px]" style={{ color: '#4B744F' }}>
              Mod 2 · Dividers &amp; Practical Metering
            </div>
            <MathTex
              tex="\text{VDR: } v_k = V_s \frac{R_k}{R_{\text{eq}}},\quad \text{CDR: } i_k = I_s \frac{R_{\text{eq}}}{R_k}"
              block
            />
            <MathTex
              tex="\text{Voltmeter } (R_v \parallel R_{\text{load}}),\quad \text{Ammeter } (R_a + R_{\text{branch}})"
              block
            />
          </section>

          <section className="p-3.5 skewl-parchment space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-[11px]" style={{ color: '#4B744F' }}>
              Mod 3 · Supernodes &amp; Supermeshes
            </div>
            <MathTex
              tex="\text{Supernode: } v_+ - v_- = V_{\text{source}},\quad \text{Supermesh: } i_{\text{with}} - i_{\text{opp}} = I_{\text{source}}"
              block
            />
          </section>

          <section className="p-3.5 skewl-parchment space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-[11px]" style={{ color: '#4B744F' }}>
              Mod 4 · Thévenin, Norton &amp; Max Power
            </div>
            <MathTex
              tex="R_{\text{Th}} = \frac{V_{\text{oc}}}{I_{\text{sc}}} = \frac{v_{\text{test}}}{i_{\text{test}}},\quad P_{\max} = \frac{V_{\text{oc}}^2}{4 R_{\text{Th}}}\; (R_{\text{Th}} > 0)"
              block
            />
          </section>

          <section className="p-3.5 skewl-parchment space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-[11px]" style={{ color: '#4B744F' }}>
              Mod 5 · Energy Storage &amp; Initial Conditions
            </div>
            <MathTex
              tex="\text{DC steady: } C \to \text{Open},\; L \to \text{Short};\quad v_C(0^+)=v_C(0^-),\; i_L(0^+)=i_L(0^-)"
              block
            />
          </section>

          <section className="p-3.5 skewl-parchment space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-[11px]" style={{ color: '#4B744F' }}>
              Mod 6 · First-Order Complete Response
            </div>
            <MathTex
              tex="x(t) = x(\infty) + [x(0^+) - x(\infty)]e^{-t/\tau},\; \tau_{RC} = R_{\text{Th}}C,\; \tau_{RL} = \frac{L}{R_{\text{Th}}}"
              block
            />
            <MathTex tex="w_C(t) = \frac{1}{2}C v_C(t)^2,\quad w_L(t) = \frac{1}{2}L i_L(t)^2" block />
          </section>

          <section className="p-3.5 skewl-parchment space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-[11px]" style={{ color: '#4B744F' }}>
              Mod 7 · Sinusoidal RLC Steady State
            </div>
            <MathTex
              tex="Z_L = j\omega L,\quad Z_C = -j\frac{1}{\omega C},\quad \sin(\omega t + \theta) = \cos(\omega t + \theta - 90^\circ)"
              block
            />
            <MathTex
              tex="\alpha_{\text{ser}} = \frac{R}{2L},\quad \alpha_{\text{par}} = \frac{1}{2RC},\quad \omega_0 = \frac{1}{\sqrt{LC}}"
              block
            />
          </section>

          <section className="p-3.5 skewl-parchment space-y-1.5">
            <div className="font-bold uppercase tracking-wide text-[11px]" style={{ color: '#4B744F' }}>
              Mod 8 · AC Power, PF Correction &amp; Matching
            </div>
            <MathTex
              tex="\mathbf{S} = \frac{1}{2}\mathbf{V}\mathbf{I}^* = P + jQ,\quad \text{PF} = \frac{P}{|\mathbf{S}|},\quad C_{\text{corr}} = \frac{2Q_{\text{lag}}}{\omega V_m^2}"
              block
            />
            <MathTex
              tex="\mathbf{Z}_{L,\text{opt}} = \mathbf{Z}_{\text{Th}}^*,\quad P_{\max} = \frac{|\mathbf{V}_{\text{Th}}|^2}{8R_{\text{Th}}}"
              block
            />
          </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
