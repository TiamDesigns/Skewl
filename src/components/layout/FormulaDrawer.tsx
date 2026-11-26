import React, { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';
import { MathTex } from '../common/MathTex';

interface FormulaDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const FormulaDrawer: React.FC<FormulaDrawerProps> = ({ open, onClose }) => {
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
            <span>ELG 2138 Field Compendium (Mod 1–8)</span>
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
        </div>
      </div>
    </div>
  );
};
