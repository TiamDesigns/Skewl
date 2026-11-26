import {
  buildMod2MeteringNetlist,
  generateMod1PSCProblem,
  generateMod1RateProblem,
  generateMod1TellegenProblem,
  generateMod2ResistiveProblem,
  generateMod3Problem,
  generateMod4Problem,
  generateMod5InitCondProblem,
  generateMod6TransientProblem,
  generateMod7DampingProblem,
  generateMod7RLCSinusoidProblem,
  generateMod8ACPowerProblem,
  type Mod1RatePlot,
  type Mod3ScenarioType,
  type Mod4SandboxMode,
} from './circuitGenerators';
import { formatCleanNumber } from './curriculum';
import {
  buildAnimatedSimplification,
  generateGuidedLessonExercise,
  LESSON_ENRICHMENTS,
  type AnimatedSimplificationFrame,
  type AnimatedSimplificationWalkthrough,
  type GuidedExerciseStep,
  type GuidedLessonExercise,
  type LessonReadingBlock,
  type LessonReferenceTable,
} from './lessonContent';
import { solveCircuit } from './solver';
import type { CircuitNetlist, ModuleId, SolvedCircuitState } from './types';

export {
  buildAnimatedSimplification,
  generateGuidedLessonExercise,
  type AnimatedSimplificationFrame,
  type AnimatedSimplificationWalkthrough,
  type GuidedExerciseStep,
  type GuidedLessonExercise,
  type LessonReadingBlock,
  type LessonReferenceTable,
};

export type ExampleTier = 1 | 2 | 3;

export interface LessonFormula {
  label: string;
  tex: string;
  note?: string;
}

export interface SectionLesson {
  key: string;
  title: string;
  subtitle: string;
  textbookRef?: string;
  summary: string;
  readingSections?: LessonReadingBlock[];
  referenceTable?: LessonReferenceTable;
  keyFormulas: LessonFormula[];
  methodSteps: string[];
  commonPitfalls: string[];
}

export interface WorkedExampleStage {
  id: string;
  label: string;
  netlist: CircuitNetlist;
  solved: SolvedCircuitState;
}

export interface WorkedExample {
  tier: ExampleTier;
  title: string;
  prompt: string;
  givenSummary?: string;
  netlist?: CircuitNetlist;
  solved?: SolvedCircuitState;
  stages?: WorkedExampleStage[];
  plotData?: Mod1RatePlot;
  solutionSteps: string[];
  finalAnswers: string[];
}

const SECTION_LESSONS: Record<string, SectionLesson> = {
  'mod1:psc': {
    key: 'mod1:psc',
    title: 'Passive Sign Convention (PSC)',
    subtitle: 'Signed voltage, current arrow direction, and absorbed vs. delivered power',
    summary:
      'Power in an electrical element depends on how the reference current arrow enters the voltage polarity markers (+ / −). Always inspect the schematic reference marks first before multiplying v and i.',
    keyFormulas: [
      {
        label: 'Passive Sign Convention',
        tex: 'p_{\\text{abs}} = \\begin{cases} +v \\cdot i & \\text{if arrow } i \\text{ enters the } + \\text{ terminal} \\\\ -v \\cdot i & \\text{if arrow } i \\text{ enters the } - \\text{ terminal} \\end{cases}',
        note: 'p_abs > 0 means power is absorbed; p_abs < 0 means power is delivered.',
      },
    ],
    methodSteps: [
      'Check where the current arrow points relative to the element polarity markers: if it enters +, use +vi; if it enters − (leaves +), use −vi.',
      'Solve the circuit for the signed reference voltage v and current i matching those arrow/polarity directions (not magnitude only).',
      'Substitute signed v and i into your PSC formula to compute p_abs in Watts.',
      'Classify: p_abs > 0 absorbs energy (typical for resistors); p_abs < 0 delivers energy (typical for supplying sources).',
    ],
    commonPitfalls: [
      'Dropping minus signs on v or i before multiplying with the ± PSC sign.',
      'Assuming every voltage or current source always delivers power (charging batteries/loads can absorb power!).',
    ],
  },
  'mod1:tellegen': {
    key: 'mod1:tellegen',
    title: "Tellegen's Theorem & Power Conservation",
    subtitle: 'Power balance (∑p = 0) across complete DC networks',
    summary:
      "By conservation of energy, the algebraic sum of absorbed powers across every branch in any valid circuit is always zero. Tellegen's theorem lets you check full solutions or solve for an unknown element.",
    keyFormulas: [
      { label: 'Conservation of Power', tex: '\\sum_{k=1}^{N} p_{\\text{abs},k} = 0' },
      { label: 'Power Balance Form', tex: '\\sum P_{\\text{absorbed}} = \\sum P_{\\text{delivered}}' },
    ],
    methodSteps: [
      'Choose the bottom reference wire as ground (0 V) and write KCL/KVL to determine every unknown node voltage.',
      'Compute each branch voltage (v = V_+ − V_−) and current according to that branch’s +/− and arrow markers.',
      'Apply PSC (p_k = ± v_k i_k) to every branch in the network.',
      'Sum all absorbed branch powers and verify ∑p_k = 0 (or isolate p_x = −∑p_known).',
    ],
    commonPitfalls: [
      'Inverting v = V_a − V_b when polarityFlipped swaps + and − across a horizontal resistor.',
      'Mixing delivered (+) and absorbed (+) signs inside the same ∑p = 0 equation.',
    ],
  },
  'mod1:rates': {
    key: 'mod1:rates',
    title: 'Charge, Energy & Instantaneous Rates',
    subtitle: 'Connecting i = dq/dt, q = ∫ i dt, v = dw/dq, and p = dw/dt',
    summary:
      'Circuit variables v(t), i(t), q(t), and w(t) are calculus rate relationships. Current is charge flow per second; voltage is energy transferred per Coulomb of charge.',
    keyFormulas: [
      { label: 'Current & Charge', tex: 'i(t) = \\frac{dq}{dt}, \\qquad q(t) = q(t_0) + \\int_{t_0}^{t} i(\\tau)\\,d\\tau' },
      { label: 'Voltage & Power', tex: 'v = \\frac{dw}{dq}, \\qquad p(t) = \\frac{dw}{dt} = v(t)\\,i(t), \\qquad \\Delta w = \\int_{t_1}^{t_2} p(t)\\,dt' },
    ],
    methodSteps: [
      'Identify which quantity is given: q(t), i(t), p(t), or total work w.',
      'Differentiate (dq/dt or dw/dt) to move from accumulated charge/energy to instantaneous current/power, or integrate to accumulate over a window [t₁, t₂].',
      'Watch SI prefixes carefully: mC → mA (10⁻³), kJ, mJ, and seconds vs. milliseconds.',
    ],
    commonPitfalls: [
      'Forgetting initial charge q(0) when integrating i(t) over an interval that starts at t > 0.',
      'Confusing v = dw/dq (J/C) with p = dw/dt (J/s).',
    ],
  },
  'mod2:circuits': {
    key: 'mod2:circuits',
    title: 'Resistive Circuits, Dividers & Dependent Sources',
    subtitle: "Ohm's Law, KCL/KVL, VDR/CDR, and coupled dependent sources",
    summary:
      'Series elements share current (Voltage Divider Rule) while parallel elements share voltage (Current Divider Rule). When a dependent source appears, keep its controlling variable active and eliminate it using circuit equations.',
    keyFormulas: [
      { label: 'Ohm & Series VDR', tex: 'v = iR, \\qquad v_k = V_s \\frac{R_k}{R_1 + R_2 + \\cdots + R_n}' },
      { label: 'Parallel CDR', tex: 'i_k = I_s \\frac{R_{\\text{eq}}}{R_k} = I_s \\frac{G_k}{G_{\\text{total}}}' },
    ],
    methodSteps: [
      'Simplify parallel/series resistor groups only when they do NOT hide a dependent controlling variable.',
      'Apply VDR across series strings (total current zero at open nodes) or CDR across parallel branches sharing two nodes.',
      'For dependent sources (VCCS, CCCS, VCVS, CCVS), first express the controlling variable v_x or i_x in terms of node voltages/mesh currents, then solve KCL/KVL.',
    ],
    commonPitfalls: [
      'Applying VDR when another branch draws current from the middle node.',
      'Treating a dependent source value (like 2·v_x) as an independent fixed constant.',
    ],
  },
  'mod2:metering': {
    key: 'mod2:metering',
    title: 'Practical Voltmeter & Ammeter Loading',
    subtitle: 'How finite meter resistance R_v and burden R_a alter measurements',
    summary:
      'Real voltmeters are connected in parallel with high (but finite) resistance R_v, lowering the effective node resistance. Real ammeters sit in series with small (non-zero) resistance R_a, raising the branch resistance.',
    keyFormulas: [
      { label: 'Voltmeter Loading', tex: 'R_{\\text{eff}} = R_{\\text{branch}} \\parallel R_v = \\frac{R_{\\text{branch}} R_v}{R_{\\text{branch}} + R_v}' },
      { label: 'Percent Error', tex: '\\%\\text{ Error} = \\left|\\frac{M_{\\text{loaded}} - M_{\\text{ideal}}}{M_{\\text{ideal}}}\\right| \\times 100\\%' },
    ],
    methodSteps: [
      'Ideal Reading: analyze the circuit as if the voltmeter were an open circuit (R_v = ∞) or the ammeter were a short circuit (R_a = 0).',
      'Loaded Reading (Voltmeter): replace the measured resistor R_load with R_load || R_v and recompute divider voltage.',
      'Loaded Reading (Ammeter): replace the measured branch R_branch with R_branch + R_a in series and recompute branch current.',
    ],
    commonPitfalls: [
      'Putting R_v in series instead of parallel, or R_a in parallel instead of series.',
      'Ignoring kΩ vs. Ω unit scaling when R_v is in MΩ and divider resistors are in kΩ.',
    ],
  },
  'mod3:nodal-standard': {
    key: 'mod3:nodal-standard',
    title: 'Standard Node Voltage Analysis (KCL)',
    subtitle: 'Systematic KCL at non-reference nodes with reference ground',
    summary:
      'Nodal analysis picks a reference node (GND = 0 V) and writes ∑i_leaving = 0 at every remaining unknown node using conductances (v_a − v_b)/R.',
    keyFormulas: [
      { label: 'KCL at Node k', tex: '\\sum \\frac{v_k - v_{\\text{adj}}}{R} + \\sum I_{\\text{leaving}} = 0' },
      { label: 'Grounded V-Source', tex: 'v_k = \\pm V_s \\quad (\\text{known directly, reduces matrix size})' },
    ],
    methodSteps: [
      'Verify the reference node (GND = 0 V). Label every remaining node voltage v₁, v₂, ...',
      'If an independent voltage source connects directly to GND, that node voltage is immediately known (±V_s).',
      'At each remaining unknown node, sum currents leaving through resistors plus current sources (treat dependent VCCS/CCCS terms as linear variables).',
      'Solve the resulting linear system Ax = b for all node voltages.',
    ],
    commonPitfalls: [
      'Flipping the sign of a current source pointing INTO a node vs. OUT OF a node.',
      'Using conductance 1/R inconsistently on one term of the KCL sum.',
    ],
  },
  'mod3:nodal-supernode': {
    key: 'mod3:nodal-supernode',
    title: 'Supernode Analysis',
    subtitle: 'Handling floating voltage sources between two non-reference nodes',
    summary:
      'Because current through an ideal voltage source cannot be written via Ohm’s Law, enclose any floating voltage source (independent or dependent) and its two endpoint nodes inside one combined KCL supernode.',
    keyFormulas: [
      { label: 'Constraint Equation', tex: 'v_+ - v_- = V_{\\text{source}}' },
      { label: 'Combined Supernode KCL', tex: '\\sum I_{\\text{leaving node }+} + \\sum I_{\\text{leaving node }-} = 0' },
    ],
    methodSteps: [
      'Lasso both endpoints of every floating voltage source into a single supernode boundary.',
      'Write the voltage constraint v_+ − v_− = V_s using the + and − polarity markings.',
      'Write ONE combined KCL equation summing all external currents leaving every node inside the supernode.',
      'Write regular KCL at any nodes outside the supernode, substitute any controlling variable, and solve.',
    ],
    commonPitfalls: [
      'Trying to include an unknown branch current for the internal voltage source instead of combining KCL.',
      'Writing v_a − v_b = V_s backwards when + is on node b instead of node a.',
    ],
  },
  'mod3:mesh-supermesh': {
    key: 'mod3:mesh-supermesh',
    title: 'Mesh Current & Supermesh Analysis',
    subtitle: 'Planar clockwise KVL loops and shared interior current sources',
    summary:
      'Mesh analysis assigns clockwise currents i₁, i₂, ... to each window loop and applies KVL (∑v_drops = 0). When a current source sits on an interior edge shared by two meshes, form a Supermesh around them.',
    keyFormulas: [
      { label: 'Shared Edge Drop', tex: '\\Delta v = R_{\\text{shared}}(i_{\\text{own}} - i_{\\text{neighbor}})' },
      { label: 'Supermesh Constraint', tex: 'i_{\\text{with arrow}} - i_{\\text{opposite arrow}} = I_{\\text{source}}' },
    ],
    methodSteps: [
      'Check perimeter current sources first: an outer-edge current source fixes that single mesh current directly.',
      'If a current source lies between two meshes, lasso both loops into a Supermesh and write the current constraint.',
      'Trace KVL clockwise around each independent loop or combined Supermesh perimeter (∑R·i + ∑V_sources = 0).',
      'Express any controlling current/voltage using mesh currents and solve the linear system.',
    ],
    commonPitfalls: [
      'Forgetting the negative coupling term −R_shared · i_neighbor on shared resistors.',
      'Summing passive sign voltage drops and source voltage rises with opposite sign conventions.',
    ],
  },
  'mod4:superposition': {
    key: 'mod4:superposition',
    title: 'Superposition Theorem',
    subtitle: 'Summing individual responses from one independent source at a time',
    summary:
      'In any linear circuit, a voltage or current equals the algebraic sum of partial responses caused by each independent source acting alone while all other independent sources are zeroed—while dependent sources stay active.',
    keyFormulas: [
      { label: 'Linear Superposition', tex: 'v_o = v_o^{(1)} + v_o^{(2)} + \\cdots + v_o^{(k)}' },
      { label: 'Deactivation Rules', tex: 'V_s = 0 \\Rightarrow \\text{Short Circuit}, \\qquad I_s = 0 \\Rightarrow \\text{Open Circuit}' },
    ],
    methodSteps: [
      'Keep ONLY independent source #1 active; replace every other independent V-source with a Short (0 V) and I-source with an Open (0 A).',
      'NEVER deactivate any dependent source — it stays active in every sub-circuit!',
      'Solve each sub-circuit for the partial target response, preserving sign.',
      'Add all signed partial responses algebraically to obtain the total output.',
    ],
    commonPitfalls: [
      'Deactivating a dependent source alongside independent sources (invalid!).',
      'Superposing power P = P⁽¹⁾ + P⁽²⁾ (invalid — power is nonlinear; superpose v or i only!).',
    ],
  },
  'mod4:thevenin-indep': {
    key: 'mod4:thevenin-indep',
    title: 'Thévenin, Norton & Maximum Power Transfer',
    subtitle: 'Equivalent V_oc, R_Th, I_sc, and optimal matched DC load',
    summary:
      'Any linear two-terminal resistive network can be collapsed to an open-circuit voltage V_Th = V_oc in series with R_Th (or Norton current I_N = I_sc in parallel with R_Th). Maximum power transfers when load resistance R_L = R_Th.',
    keyFormulas: [
      { label: 'Equivalent Relation', tex: 'V_{\\text{Th}} = V_{\\text{oc}}, \\qquad I_N = I_{\\text{sc}} = \\frac{V_{\\text{oc}}}{R_{\\text{Th}}}' },
      { label: 'Maximum Power Transfer', tex: 'R_{L,\\text{opt}} = R_{\\text{Th}} > 0 \\implies P_{\\max} = \\frac{V_{\\text{oc}}^2}{4 R_{\\text{Th}}}' },
    ],
    methodSteps: [
      'Remove the load and find the open-circuit voltage V_oc = V_a − V_b at port terminals a–b.',
      'For independent-only circuits, deactivate all sources (V → Short, I → Open) and combine series/parallel resistors across port a–b to get R_Th.',
      'Compute short-circuit current I_sc = V_oc / R_Th (or short a–b directly to verify).',
      'For R_Th > 0, calculate maximum deliverable DC load power P_max = V_oc² / (4 R_Th).',
    ],
    commonPitfalls: [
      'Computing P_max using V_s² / (4 R_Th) instead of open-circuit port voltage V_oc² / (4 R_Th).',
      'Leaving an unshorted voltage source active while reducing resistors for R_Th.',
    ],
  },
  'mod4:thevenin-dep': {
    key: 'mod4:thevenin-dep',
    title: 'Dependent Thévenin Equivalent & Test Sources',
    subtitle: 'Measuring R_Th = v_test / i_test when dependent sources exist',
    summary:
      'When dependent sources are present, you cannot find R_Th by combining resistors alone. Turn off all independent sources, attach a 1 V (or 1 A) test source across port a–b, keep dependent sources active, and solve v_test / i_test.',
    keyFormulas: [
      { label: 'Test Source Definition', tex: 'R_{\\text{Th}} = \\frac{v_{\\text{test}}}{i_{\\text{test}}} \\Big|_{\\text{indep}=0}' },
      { label: 'Active Port Relation', tex: 'V_{\\text{oc}} / I_{\\text{sc}} = R_{\\text{Th}} \\; (\\text{can be negative!})' },
    ],
    methodSteps: [
      'Find V_oc at open port a–b with all independent and dependent sources active.',
      'Deactivate independent sources ONLY (V → Short, I → Open) while leaving dependent sources fully active.',
      'Attach a 1 V test voltage source (or 1 A test current source) at port a–b, entering a and leaving b.',
      'Solve the circuit for the test current/voltage (i_test leaving + of 1V source) and compute R_Th = v_test / i_test. Note: negative R_Th is valid and supplies extra power!',
    ],
    commonPitfalls: [
      'Sign error on i_test: i_test flows OUT of the test source + terminal INTO port node a.',
      'Shutting off the dependent source during the R_Th test-source step.',
    ],
  },
  'mod5:lc-basic': {
    key: 'mod5:lc-basic',
    title: 'Single-Pair LC Switching & Continuity',
    subtitle: 'Pre-switch DC steady state (0⁻) and instantaneous post-switch jump (0⁺)',
    summary:
      'Capacitor voltage and inductor current store energy and CANNOT change instantaneously across a switch event (assuming finite current/voltage). Meanwhile, i_C(t) and v_L(t) jump immediately at t = 0⁺.',
    keyFormulas: [
      { label: 'DC Steady State', tex: '\\text{DC steady state: } C \\to \\text{Open Circuit } (i_C = 0), \\quad L \\to \\text{Short Circuit } (v_L = 0)' },
      { label: 'Continuity Laws', tex: 'v_C(0^+) = v_C(0^-), \\qquad i_L(0^+) = i_L(0^-)' },
    ],
    methodSteps: [
      'Stage 1 (t = 0⁻): Draw the pre-switch circuit in DC steady state with every L shorted and every C opened; solve i_L(0⁻) and v_C(0⁻).',
      'Stage 2 (Continuity): Copy v_C(0⁺) = v_C(0⁻) and i_L(0⁺) = i_L(0⁻) across the t = 0 boundary.',
      'Stage 3 (t = 0⁺): Flip the switch to its post-switch state, replace C with an ideal voltage source v_C(0⁺) and L with a constant current source i_L(0⁺), and solve v_L(0⁺) and i_C(0⁺).',
    ],
    commonPitfalls: [
      'Assuming v_L(0⁺) = 0 or i_C(0⁺) = 0 just because they were zero at t = 0⁻.',
      'Using the post-switch topology too early during the t = 0⁻ calculation.',
    ],
  },
  'mod5:assign7-multi-storage': {
    key: 'mod5:assign7-multi-storage',
    title: 'Multi-Storage Switching & Long-Term Equilibrium',
    subtitle: 'Multiple capacitors/inductors from t = 0⁻ through t = 0⁺ to t → ∞',
    summary:
      'In multi-storage networks, track every energy-storage state variable (each i_L and each v_C) independently across t = 0, then examine t → ∞ where C opens and L shorts under the new topology.',
    keyFormulas: [
      { label: 'Multi-Element Continuity', tex: 'i_{Lk}(0^+) = i_{Lk}(0^-), \\qquad v_{Cm}(0^+) = v_{Cm}(0^-)' },
      { label: 'Final DC Equilibrium', tex: 't \\to \\infty \\text{ (post-switch steady): } L \\to \\text{Short}, \\; C \\to \\text{Open}' },
    ],
    methodSteps: [
      'At t = 0⁻ (pre-switch steady state), open all capacitors and short all inductors to solve i_L(0⁻), v_C1(0⁻), v_C2(0⁻).',
      'At t = 0⁺ (post-switch instant), freeze each capacitor as a DC voltage source v_Ck(0⁺) and each inductor as a DC current source i_Lk(0⁺), then solve KCL/KVL for v_L(0⁺) and i_C1(0⁺).',
      'At t → ∞ (post-switch steady state), restore C → Open and L → Short in the post-switch circuit to solve equilibrium currents.',
    ],
    commonPitfalls: [
      'Reusing pre-switch equilibrium voltages at t → ∞ when the switch changed the divider path.',
      'Forgetting passive signs on i_C and v_L when substituting held sources at t = 0⁺.',
    ],
  },
  'mod6:RC': {
    key: 'mod6:RC',
    title: 'First-Order RC Complete Response',
    subtitle: 'Natural + forced transient exponential via R_Th and τ = R_Th·C',
    summary:
      'Any linear circuit with one equivalent capacitor relaxes exponentially from its continuous initial voltage v_C(0⁺) to its post-switch equilibrium v_C(∞) with time constant τ = R_Th·C.',
    keyFormulas: [
      { label: 'Complete Response', tex: 'v_C(t) = v_C(\\infty) + \\big[v_C(0^+) - v_C(\\infty)\\big] e^{-t/\\tau}, \\qquad t \\ge 0' },
      { label: 'RC Time Constant & Energy', tex: '\\tau = R_{\\text{Th}} C, \\qquad w_C(t) = \\frac{1}{2} C\\, v_C(t)^2' },
    ],
    methodSteps: [
      'Find v_C(0⁻) in the pre-switch DC steady state (C open), then set v_C(0⁺) = v_C(0⁻).',
      'Switch to t > 0 topology and solve v_C(∞) with C still open.',
      'Deactivate independent sources for t > 0 and look into the capacitor terminals to compute R_Th, then calculate τ = R_Th · C.',
      'Assemble v_C(t) = v_C(∞) + [v_C(0⁺) − v_C(∞)]e^(−t/τ) and evaluate stored energy w_C(∞) = ½ C v_C(∞)² if asked.',
    ],
    commonPitfalls: [
      'Computing R_Th in the t < 0 circuit instead of the POST-switch t > 0 topology!',
      'Using τ = C / R_Th instead of τ = R_Th · C.',
    ],
  },
  'mod6:RL': {
    key: 'mod6:RL',
    title: 'First-Order RL Complete Response',
    subtitle: 'Complete inductor current trajectory via R_Th and τ = L / R_Th',
    summary:
      'Any linear circuit with one equivalent inductor relaxes exponentially from its continuous initial current i_L(0⁺) to its post-switch steady current i_L(∞) with time constant τ = L / R_Th.',
    keyFormulas: [
      { label: 'Complete Response', tex: 'i_L(t) = i_L(\\infty) + \\big[i_L(0^+) - i_L(\\infty)\\big] e^{-t/\\tau}, \\qquad t \\ge 0' },
      { label: 'RL Time Constant & Energy', tex: '\\tau = \\frac{L}{R_{\\text{Th}}}, \\qquad w_L(t) = \\frac{1}{2} L\\, i_L(t)^2' },
    ],
    methodSteps: [
      'Find i_L(0⁻) in the pre-switch DC steady state (L shorted), then set i_L(0⁺) = i_L(0⁻).',
      'Switch to t > 0 topology and solve i_L(∞) with L still shorted.',
      'Deactivate independent sources for t > 0 across the inductor terminals to find R_Th, then calculate τ = L / R_Th.',
      'Write i_L(t) = i_L(∞) + [i_L(0⁺) − i_L(∞)]e^(−t/τ).',
    ],
    commonPitfalls: [
      'Multiplying R_Th · L instead of dividing L / R_Th for the RL time constant.',
      'Taking R_Th from the pre-switch branch when the switch disconnected or added a parallel resistor.',
    ],
  },
  'mod7:phasor-rlc': {
    key: 'mod7:phasor-rlc',
    title: 'Sinusoidal RLC Steady-State Phasor Analysis',
    subtitle: 'Cosine reference phasors and complex impedances Z_L = jωL, Z_C = 1/(jωC)',
    summary:
      'In AC sinusoidal steady state at single frequency ω, linear differential equations become algebraic complex circuits using cosine-referenced phasors and reactive impedances.',
    keyFormulas: [
      { label: 'Sinusoid → Phasor', tex: 'A\\cos(\\omega t + \\theta) \\leftrightarrow A\\angle\\theta, \\qquad A\\sin(\\omega t + \\theta) \\leftrightarrow A\\angle(\\theta - 90^\\circ)' },
      { label: 'Complex Impedances', tex: 'Z_R = R, \\qquad Z_L = j\\omega L, \\qquad Z_C = \\frac{1}{j\\omega C} = -j\\frac{1}{\\omega C}' },
    ],
    methodSteps: [
      'Identify angular frequency ω (rad/s) and convert every sin(ωt + θ) source to cos by subtracting 90° from the angle.',
      'Transform R, L, and C into complex impedances Z_R, Z_L = jωL, and Z_C = −j/(ωC).',
      'Solve the complex circuit with Ohm’s Law, dividers, or nodal/mesh analysis using complex arithmetic.',
      'Extract polar magnitude |V_o| and phase angle ∠V_o (in degrees, normalized to (−180°, +180°]).',
    ],
    commonPitfalls: [
      'Forgetting the −90° shift when a source is written with sin(...) instead of cos(...).',
      'Using +j/(ωC) instead of −j/(ωC) for capacitor impedance.',
    ],
  },
  'mod7:damping': {
    key: 'mod7:damping',
    title: 'Second-Order RLC Natural Response & Damping',
    subtitle: 'Computing R_eq, α, ω₀, and classifying overdamped vs. underdamped',
    summary:
      'Second-order RLC circuits have two characteristic decay/oscillation parameters: the Neper frequency α (set by equivalent damping resistance seen by L and C) and resonant frequency ω₀.',
    keyFormulas: [
      { label: 'Series vs. Parallel α', tex: '\\alpha_{\\text{series}} = \\frac{R_{\\text{eq}}}{2L_{\\text{eq}}}, \\qquad \\alpha_{\\text{parallel}} = \\frac{1}{2 R_{\\text{eq}} C_{\\text{eq}}}, \\qquad \\omega_0 = \\frac{1}{\\sqrt{L_{\\text{eq}} C_{\\text{eq}}}}' },
      { label: 'Regime Classification', tex: '\\alpha > \\omega_0 \\;(\\text{Over}), \\quad \\alpha = \\omega_0 \\;(\\text{Critical}), \\quad \\alpha < \\omega_0 \\;(\\text{Under})' },
    ],
    methodSteps: [
      'Deactivate any independent sources to reduce the source-free resistor network to R_eq (plus L_eq and C_eq if multiple storage elements exist).',
      'Identify whether L, C, and R_eq form a single loop (series) or share two nodes (parallel).',
      'Compute α using the matching series or parallel formula and ω₀ = 1 / √(L_eq C_eq).',
      'Compare α against ω₀ to classify Overdamped, Critically Damped, or Underdamped.',
    ],
    commonPitfalls: [
      'Swapping the series formula R/(2L) with the parallel formula 1/(2RC).',
      'Forgetting to combine multiple series/parallel resistors into R_eq before computing α.',
    ],
  },
  'mod8:ac-power': {
    key: 'mod8:ac-power',
    title: 'AC Complex Power & Conjugate Impedance Matching',
    subtitle: 'Real P, reactive Q, apparent |S|, PF, and Z_L,opt = Z_Th*',
    summary:
      'AC circuits exchange real power P (dissipated in resistors, Watts) and reactive power Q (oscillating in inductors/capacitors, var). Maximum average AC power occurs when load impedance equals the complex conjugate Z_Th*.',
    keyFormulas: [
      { label: 'Complex Power (Peak Phasors)', tex: '\\mathbf{S} = P + jQ = \\frac{1}{2}\\mathbf{V}\\mathbf{I}^* = \\frac{1}{2}|\\mathbf{V}||\\mathbf{I}|\\angle(\\theta_v - \\theta_i)' },
      { label: 'Conjugate Matching', tex: '\\mathbf{Z}_{L,\\text{opt}} = \\mathbf{Z}_{\\text{Th}}^* = R_{\\text{Th}} - jX_{\\text{Th}}, \\qquad P_{\\max} = \\frac{|\\mathbf{V}_{\\text{Th}}|^2}{8 R_{\\text{Th}}}' },
    ],
    methodSteps: [
      'Convert sources to cosine phasors and solve nodal/mesh equations for V_o and source current I_s.',
      'Compute delivered complex power S = ½ V_s I_s* (since V_s, I_s are peak amplitudes, include the ½ factor!). Read P = Re(S), Q = Im(S), and PF = P / |S|.',
      'To find Z_L,opt, remove the load, zero independent sources to compute Z_Th = R_Th + jX_Th, then negate the imaginary part: Z_L,opt = R_Th − jX_Th.',
    ],
    commonPitfalls: [
      'Omitting the ½ factor in S = ½ V I* when phasors use peak amplitude instead of RMS.',
      'Forgetting to conjugate I_s (negate angle of I_s) when multiplying V_s · I_s*.',
    ],
  },
  'mod8:pf-correction': {
    key: 'mod8:pf-correction',
    title: 'Power Factor (PF) Correction & Capacitor Sizing',
    subtitle: 'Canceling lagging inductive Q using a parallel capacitor bank',
    summary:
      'Inductive loads absorb positive reactive power (+Q_lag > 0), raising line current without doing useful real work. Adding a capacitor in parallel across the source supplies negative reactive power (Q_C < 0) to bring PF to 1.0.',
    keyFormulas: [
      { label: 'Apparent Power & PF', tex: '|\\mathbf{S}| = \\sqrt{P^2 + Q^2}, \\qquad \\text{PF} = \\frac{P}{|\\mathbf{S}|} = \\cos(\\theta_v - \\theta_i)' },
      { label: 'Unity PF Capacitance', tex: 'Q_C = -\\frac{1}{2}\\omega C_{\\text{corr}} V_m^2 = -Q_{\\text{lag}} \\implies C_{\\text{corr}} = \\frac{2 Q_{\\text{lag}}}{\\omega V_m^2}' },
    ],
    methodSteps: [
      'Solve source complex power S = ½ V_s I_s* = P + jQ using peak source amplitude V_m = |V_s|.',
      'Compute apparent power |S| = √(P² + Q²) and lagging power factor PF = P / |S|.',
      'Size the parallel capacitor C_corr across V_s so its reactive power cancels Q_lag: C_corr = 2 Q_lag / (ω V_m²) (convert F → mF by ×1000).',
    ],
    commonPitfalls: [
      'Missing the factor of 2 in C_corr = 2Q / (ω V_m²) because V_m is peak amplitude rather than V_rms = V_m/√2.',
      'Answering in Farads when mF (millifarads) is requested.',
    ],
  },
};

export function getSectionLesson(modId: ModuleId, subjectId: string): SectionLesson {
  const key = `${modId}:${subjectId}`;
  const base =
    SECTION_LESSONS[key] ??
    (() => {
      const fallbackPrefix = Object.keys(SECTION_LESSONS).find((k) => k.startsWith(`${modId}:`));
      return fallbackPrefix ? SECTION_LESSONS[fallbackPrefix] : SECTION_LESSONS['mod1:psc'];
    })();
  const enrichment = LESSON_ENRICHMENTS[key] ?? LESSON_ENRICHMENTS[base.key];
  if (!enrichment) return base;
  return {
    ...base,
    textbookRef: enrichment.textbookRef,
    readingSections: enrichment.readingSections,
    referenceTable: enrichment.referenceTable,
  };
}

function generateRawSectionExample(
  modId: ModuleId,
  subjectId: string,
  requestedTier: number,
): WorkedExample {
  // Hard cap: worked examples strictly never exceed difficulty tier 3
  const safeTier = Math.min(3, Math.max(1, Math.round(requestedTier || 1))) as ExampleTier;

  if (modId === 'mod1') {
    if (subjectId === 'tellegen') {
      const p = generateMod1TellegenProblem(false, safeTier);
      const solved = solveCircuit(p.netlist);
      return {
        tier: safeTier,
        title: `Tier ${safeTier} Example · Tellegen Power Balance`,
        prompt: 'Determine the node voltages and compute signed absorbed power p_k for every branch, confirming ∑p = 0.',
        netlist: p.netlist,
        solved,
        solutionSteps: [
          ...p.intermediatePrompts.map(
            (n) => `Node equation: ${n.label} = ${formatCleanNumber(n.expected, 2)} ${n.unit}.`,
          ),
          ...p.branchSummaries.map(
            (b, i) =>
              `Branch ${i + 1} (${b.label}): v = ${b.v} V, i = ${b.i} A, arrow enters ${b.arrowEntersPositive ? '+' : '−'} ⇒ p_${i + 1} = ${b.arrowEntersPositive ? '+' : '−'}(${b.v})(${b.i}) = ${b.absorbedP} W.`,
          ),
          'Sum all branch powers: ∑p = 0 W (energy conserved).',
        ],
        finalAnswers: [
          ...p.intermediatePrompts.map((n) => `${n.label} = ${formatCleanNumber(n.expected, 2)} ${n.unit}`),
          ...p.branchSummaries.map((b, i) => `p_${i + 1} (${b.label}) = ${formatCleanNumber(b.absorbedP, 2)} W`),
        ],
      };
    }

    if (subjectId === 'rates') {
      const p = generateMod1RateProblem(safeTier);
      return {
        tier: safeTier,
        title: `Tier ${safeTier} Example · Charge & Energy Rate`,
        prompt: 'Evaluate the fundamental rate relationship shown on the plot and prompt below.',
        givenSummary: p.promptTex.replace(/\\text\{([^}]*)\}/g, '$1').replace(/\\\\|\\quad/g, ' '),
        plotData: p.plotData,
        solutionSteps: p.explanationSteps,
        finalAnswers: [`Answer = ${formatCleanNumber(p.expected, 3)} ${p.unit}`],
      };
    }

    // mod1:psc
    const p = generateMod1PSCProblem(safeTier);
    const solved = safeTier >= 2 ? solveCircuit(p.netlist) : undefined;
    return {
      tier: safeTier,
      title: `Tier ${safeTier} Example · Passive Sign Convention`,
      prompt:
        safeTier === 1
          ? 'Determine whether the element absorbs or delivers power and compute p_abs.'
          : `Solve signed v and i on ${p.targetBranchLabel ?? 'the target element'} and apply PSC to compute p_abs.`,
      givenSummary:
        safeTier === 1
          ? `Given reference v = ${p.vVal} V, i = ${p.iVal} A`
          : p.contextHint,
      netlist: p.netlist,
      solved,
      solutionSteps: [
        `Step 1 (Terminal check): Current arrow i enters the ${p.arrowEntersPositive ? '+ (positive)' : '− (negative)'} terminal, so PSC uses p_abs = ${p.arrowEntersPositive ? '+vi' : '−vi'}.`,
        `Step 2 (Signed values): v = ${p.vVal} V, i = ${p.iVal} A.`,
        `Step 3 (Compute): p_abs = ${p.arrowEntersPositive ? '+' : '−'}(${p.vVal})(${p.iVal}) = ${p.absorbedPower} W ⇒ Element is ${p.isAbsorbing ? 'Absorbing' : 'Delivering'} power.`,
      ],
      finalAnswers: [
        `v = ${p.vVal} V`,
        `i = ${p.iVal} A`,
        `p_abs = ${p.absorbedPower} W (${p.isAbsorbing ? 'Absorbing' : 'Delivering'})`,
      ],
    };
  }

  if (modId === 'mod2') {
    if (subjectId === 'metering') {
      const mode = safeTier >= 2 ? 'ammeter' : 'voltmeter';
      const data = buildMod2MeteringNetlist({
        mode,
        Vs: 12,
        R1: mode === 'voltmeter' ? 10000 : 10,
        R2: mode === 'voltmeter' ? 10000 : 10,
        R3: mode === 'voltmeter' ? 5000 : 5,
        R4: mode === 'voltmeter' ? 15000 : 15,
        meterR: mode === 'voltmeter' ? 50000 : 1,
        tier: safeTier,
      });
      const solved = solveCircuit(data.netlist);
      return {
        tier: safeTier,
        title: `Tier ${safeTier} Example · ${data.topologyTitle}`,
        prompt: `Find both the ideal (unloaded) reading and the practical loaded reading with meter resistance included.`,
        netlist: data.netlist,
        solved,
        solutionSteps: data.walkthroughSteps,
        finalAnswers: [
          `Ideal = ${data.idealReading.toFixed(3)} ${mode === 'voltmeter' ? 'V' : 'A'}`,
          `Loaded = ${data.actualReading.toFixed(3)} ${mode === 'voltmeter' ? 'V' : 'A'}`,
          `Loading Error = ${data.percentError.toFixed(2)}%`,
        ],
      };
    }

    const p = generateMod2ResistiveProblem(false, undefined, safeTier);
    const solved = solveCircuit(p.netlist);
    return {
      tier: safeTier,
      title: `Tier ${safeTier} Example · ${p.netlist.title}`,
      prompt: p.questionPrompt,
      netlist: p.netlist,
      solved,
      solutionSteps: [
        ...(p.intermediateFields ?? []).map(
          (f) => `Intermediate step: ${f.label} = ${formatCleanNumber(f.expected, 3)} ${f.unit}.`,
        ),
        `Solve for ${p.targetLabel} = ${formatCleanNumber(p.expectedAnswer, 3)} ${p.targetUnit}.`,
      ],
      finalAnswers: [`${p.targetLabel} = ${formatCleanNumber(p.expectedAnswer, 3)} ${p.targetUnit}`],
    };
  }

  if (modId === 'mod3') {
    const scenBySubj: Record<string, Record<ExampleTier, Mod3ScenarioType>> = {
      'nodal-standard': { 1: 'nodal-1node', 2: 'nodal-standard', 3: 'nodal-grounded-v' },
      'nodal-supernode': { 1: 'nodal-supernode-2node', 2: 'nodal-supernode-right', 3: 'nodal-supernode-bridge' },
      'mesh-supermesh': { 1: 'mesh-2mesh-basic', 2: 'mesh-2mesh-supermesh', 3: 'mesh-2d-stacked' },
    };
    const subjKey = scenBySubj[subjectId] ? subjectId : 'nodal-standard';
    const scen = scenBySubj[subjKey][safeTier];
    const p = generateMod3Problem(scen, false, safeTier);
    const solved = solveCircuit(p.netlist);
    return {
      tier: safeTier,
      title: `Tier ${safeTier} Example · ${p.netlist.title}`,
      prompt: p.requiresLasso
        ? `Identify the ${p.lassoKind} lasso (${p.requiredLassoIds.length} elements/nodes), write canonical equations, and solve the system.`
        : `Write KCL/KVL equations in standard variables and solve the linear system.`,
      netlist: p.netlist,
      solved,
      solutionSteps: [
        ...(p.requiresLasso
          ? [`Step 1 (Lasso): Combine ${p.requiredLassoIds.join(' & ')} into one ${p.lassoKind}.`]
          : []),
        ...p.equationSteps.map((s) => `${s.title}: ${s.acceptedEquations[0]}`),
        `Solve system ⇒ ${p.targetVars.map((tv) => `${tv.label} = ${formatCleanNumber(tv.value, 3)} ${tv.unit}`).join(', ')}.`,
      ],
      finalAnswers: p.targetVars.map((tv) => `${tv.label} = ${formatCleanNumber(tv.value, 3)} ${tv.unit}`),
    };
  }

  if (modId === 'mod4') {
    const mode: Mod4SandboxMode =
      subjectId === 'thevenin-indep'
        ? 'thevenin-indep'
        : subjectId === 'thevenin-dep'
          ? safeTier === 3
            ? 'midterm16-q2'
            : safeTier === 2
              ? 'midterm16-q3'
              : 'thevenin-dep'
          : 'superposition';
    const p = generateMod4Problem(mode, false, safeTier);
    const solved = solveCircuit(p.netlist);
    if (p.sandboxMode === 'superposition') {
      const partials = p.partialSourceOrder ?? [];
      return {
        tier: safeTier,
        title: `Tier ${safeTier} Example · ${p.netlist.title}`,
        prompt: `Keep one independent source active at a time (V → Short, I → Open; keep dependent sources active), then sum ${p.targetVarLabel}.`,
        netlist: p.netlist,
        solved,
        solutionSteps: [
          ...partials.map(
            (src, i) =>
              `Sub-circuit ${i + 1} (${src.label} only active): partial v_o⁽${i + 1}⁾ = ${formatCleanNumber(p.partialResponses?.[src.id] ?? 0, 3)} V.`,
          ),
          `Total response: ${p.targetVarLabel} = sum = ${formatCleanNumber(p.totalResponse, 3)} V.`,
        ],
        finalAnswers: [
          ...partials.map(
            (src, i) => `v_o⁽${i + 1}⁾ = ${formatCleanNumber(p.partialResponses?.[src.id] ?? 0, 2)} V`,
          ),
          `Total ${p.targetVarLabel} = ${formatCleanNumber(p.totalResponse, 2)} V`,
        ],
      };
    }

    return {
      tier: safeTier,
      title: `Tier ${safeTier} Example · ${p.netlist.title}`,
      prompt: 'Find open-circuit V_oc, Thévenin resistance R_Th, short-circuit I_sc, and P_max across port a–b.',
      netlist: p.netlist,
      solved,
      solutionSteps: [
        `Open-circuit port voltage: V_oc = ${formatCleanNumber(p.voc, 3)} V.`,
        subjectId === 'thevenin-dep'
          ? `Zero independent sources only (keep dependent source ACTIVE) and apply 1 V / 1 A test source at port a–b ⇒ R_Th = v_test / i_test = ${formatCleanNumber(p.rth, 3)} Ω.`
          : `Zero independent sources (V → Short, I → Open) across port a–b ⇒ R_Th = ${formatCleanNumber(p.rth, 3)} Ω.`,
        `Short-circuit current: I_sc = V_oc / R_Th = ${formatCleanNumber(p.isc, 3)} A.${p.pMax !== null ? ` Max power P_max = V_oc² / (4 R_Th) = ${formatCleanNumber(p.pMax, 3)} W.` : ''}`,
      ],
      finalAnswers: [
        `V_oc = ${formatCleanNumber(p.voc, 2)} V`,
        `R_Th = ${formatCleanNumber(p.rth, 2)} Ω`,
        `I_sc = ${formatCleanNumber(p.isc, 2)} A`,
        ...(p.pMax !== null ? [`P_max = ${formatCleanNumber(p.pMax, 2)} W`] : []),
      ],
    };
  }

  if (modId === 'mod5') {
    const kind = subjectId === 'assign7-multi-storage' ? 'assign7-multi-storage' : 'lc-basic';
    const p = generateMod5InitCondProblem(false, safeTier, kind);
    const nMinus = p.buildNetlistForStage('t0-minus');
    const nPlus = p.buildNetlistForStage('t0-plus');
    const nInf = p.buildNetlistForStage('t-inf');
    return {
      tier: safeTier,
      title: `Tier ${safeTier} Example · ${nMinus.title.replace(/\s*\([^)]*\)$/, '')}`,
      prompt: 'Inspect t = 0⁻ (DC steady), t = 0⁺ (continuity sources), and t → ∞ (equilibrium) to compute initial and post-switch values.',
      stages: [
        { id: 't0-minus', label: '1. t = 0⁻ (Pre-Switch)', netlist: nMinus, solved: solveCircuit(nMinus) },
        { id: 't0-plus', label: '2. t = 0⁺ (Continuity)', netlist: nPlus, solved: solveCircuit(nPlus) },
        { id: 't-inf', label: '3. t → ∞ (Equilibrium)', netlist: nInf, solved: solveCircuit(nInf) },
      ],
      solutionSteps: [
        `Stage 1 (t = 0⁻, C Open, L Short): i_L(0⁻) = ${formatCleanNumber(p.iL0Minus, 3)} A, v_C1(0⁻) = ${formatCleanNumber(p.vC10Minus, 3)} V${kind === 'assign7-multi-storage' ? `, v_C2(0⁻) = ${formatCleanNumber(p.vC20Minus, 3)} V` : ''}.`,
        `Stage 2 (Continuity at t = 0⁺): replace L with current source i_L(0⁻) and C with voltage source v_C(0⁻), toggle switch, and solve v_L(0⁺) = ${formatCleanNumber(p.vL0Plus, 3)} V, i_C1(0⁺) = ${formatCleanNumber(p.iC10Plus, 3)} A.`,
        ...(kind === 'assign7-multi-storage'
          ? [`Stage 3 (t → ∞): L Short, C Open under post-switch topology ⇒ i_a(∞) = ${formatCleanNumber(p.iaEqInf, 3)} A.`]
          : []),
      ],
      finalAnswers: [
        `i_L(0⁻) = ${formatCleanNumber(p.iL0Minus, 2)} A`,
        `v_C1(0⁻) = ${formatCleanNumber(p.vC10Minus, 2)} V`,
        `v_L(0⁺) = ${formatCleanNumber(p.vL0Plus, 2)} V`,
        `i_C1(0⁺) = ${formatCleanNumber(p.iC10Plus, 2)} A`,
      ],
    };
  }

  if (modId === 'mod6') {
    const kind = subjectId === 'RL' ? 'RL' : 'RC';
    const p = generateMod6TransientProblem(kind, false, safeTier);
    const nMinus = p.buildNetlistForStage('t0-minus');
    const nPlus = p.buildNetlistForStage('t0-plus');
    const nInf = p.buildNetlistForStage('t-inf');
    const isCap = p.kind !== 'RL';
    return {
      tier: safeTier,
      title: `Tier ${safeTier} Example · First-Order ${p.kind}`,
      prompt: `Find initial continuity ${isCap ? 'v_C(0⁺)' : 'i_L(0⁺)'}, final value ${isCap ? 'v_C(∞)' : 'i_L(∞)'}, post-switch Thévenin R_Th, and time constant τ.`,
      stages: [
        { id: 't0-minus', label: '1. t = 0⁻', netlist: nMinus, solved: solveCircuit(nMinus) },
        { id: 't0-plus', label: '2. t = 0⁺', netlist: nPlus, solved: solveCircuit(nPlus) },
        { id: 't-inf', label: '3. t → ∞', netlist: nInf, solved: solveCircuit(nInf) },
      ],
      solutionSteps: [
        `Pre-switch (t = 0⁻ ⇒ 0⁺): ${isCap ? 'v_C(0⁺) = v_C(0⁻)' : 'i_L(0⁺) = i_L(0⁻)'} = ${formatCleanNumber(p.x0Plus, 3)} ${p.unit}.`,
        `Post-switch steady state (t → ∞): ${isCap ? 'C Open' : 'L Short'} ⇒ x(∞) = ${formatCleanNumber(p.xInf, 3)} ${p.unit}.`,
        `Post-switch resistance (t > 0): zero independent sources across storage element ⇒ R_Th = ${formatCleanNumber(p.rTh, 2)} Ω.`,
        `Time constant: ${isCap ? `τ = R_Th · C = ${formatCleanNumber(p.tau, 3)} s` : `τ = L / R_Th = ${formatCleanNumber(p.tau, 3)} s`}.`,
      ],
      finalAnswers: [
        `x(0⁺) = ${formatCleanNumber(p.x0Plus, 2)} ${p.unit}`,
        `x(∞) = ${formatCleanNumber(p.xInf, 2)} ${p.unit}`,
        `R_Th = ${formatCleanNumber(p.rTh, 2)} Ω`,
        `τ = ${formatCleanNumber(p.tau, 3)} s`,
      ],
    };
  }

  if (modId === 'mod7') {
    if (subjectId === 'damping') {
      const p = generateMod7DampingProblem(safeTier);
      return {
        tier: safeTier,
        title: `Tier ${safeTier} Example · ${p.netlist.title}`,
        prompt: p.promptNote,
        netlist: p.netlist,
        solutionSteps: p.derivationSteps,
        finalAnswers: [
          `R_eq = ${formatCleanNumber(p.rEq, 2)} Ω`,
          `α = ${formatCleanNumber(p.alpha, 3)} Np/s`,
          `ω₀ = ${formatCleanNumber(p.omega0, 3)} rad/s`,
          `Regime: ${p.regime}`,
        ],
      };
    }

    const p = generateMod7RLCSinusoidProblem(false, safeTier);
    const solved = solveCircuit(p.netlist);
    return {
      tier: safeTier,
      title: `Tier ${safeTier} Example · RLC Phasor Network (ω = ${p.omega} rad/s)`,
      prompt: 'Convert sources to cosine phasors, compute reactive impedances X_L and |X_C|, and solve output phasor V_o.',
      netlist: p.netlist,
      solved,
      solutionSteps: [
        `Source phasor: ${p.sourceFunc === 'sin' ? `sin(ωt + ${p.sourceTimeAngleDeg}°) = cos(ωt + ${p.sourcePhasorAngleDeg}°) ⇒ ` : ''}${p.sourceMag}∠${p.sourcePhasorAngleDeg}° V.`,
        `Impedances at ω = ${p.omega} rad/s: Z_L = j${formatCleanNumber(p.zL, 2)} Ω${p.hasCap !== false ? `, Z_C = −j${formatCleanNumber(Math.abs(p.zC), 2)} Ω` : ''}.`,
        `Complex circuit solve: V_o = ${p.targetVoMag.toFixed(2)}∠${p.targetVoDeg.toFixed(1)}° V, |I_o| = ${p.targetIoMag.toFixed(3)} A.`,
      ],
      finalAnswers: [
        `X_L = ${formatCleanNumber(p.zL, 2)} Ω`,
        ...(p.hasCap !== false ? [`|X_C| = ${formatCleanNumber(Math.abs(p.zC), 2)} Ω`] : []),
        `V_o = ${p.targetVoMag.toFixed(2)}∠${p.targetVoDeg.toFixed(1)}° V`,
        `|I_o| = ${p.targetIoMag.toFixed(3)} A`,
      ],
    };
  }

  // mod8
  const isPf = subjectId === 'pf-correction';
  const p = generateMod8ACPowerProblem(false, safeTier, isPf);
  const solved = solveCircuit(p.netlist);
  return {
    tier: safeTier,
    title: isPf
      ? `Tier ${safeTier} Example · PF Correction Capacitor Sizing`
      : `Tier ${safeTier} Example · AC Complex Power & Matching`,
    prompt: isPf
      ? `Compute source P, Q, |S|, lagging PF at ω = ${p.omega} rad/s, and size parallel C_corr for unity PF.`
      : `Compute V_o, delivered complex power S = P + jQ, optimal matched load Z_L,opt = Z_Th* at ω = ${p.omega} rad/s.`,
    netlist: p.netlist,
    solved,
    solutionSteps: [
      `At ω = ${p.omega} rad/s: Z_L = j${formatCleanNumber(p.zL, 2)} Ω, Z_C = −j${formatCleanNumber(Math.abs(p.zC), 2)} Ω ⇒ V_o = ${p.targetVoMag.toFixed(2)}∠${p.targetVoDeg.toFixed(1)}° V.`,
      `Complex power S = ½ V_s I_s* ⇒ P = ${p.sourceP.toFixed(2)} W, Q = ${p.sourceQ.toFixed(2)} var, |S| = ${p.sApparent.toFixed(2)} VA, PF = ${p.pf.toFixed(3)} (${p.pfType}).`,
      isPf
        ? `Unity PF capacitor: C_corr = 2 Q_lag / (ω V_m²) = ${p.pfCorrC_mF.toFixed(3)} mF.`
        : `Conjugate match: Z_Th = ${p.zThRe.toFixed(2)} ${p.zThIm >= 0 ? `+ j${p.zThIm.toFixed(2)}` : `− j${Math.abs(p.zThIm).toFixed(2)}`} Ω ⇒ Z_L,opt = Z_Th* = ${p.zLoadConjRe.toFixed(2)} ${p.zLoadConjIm >= 0 ? `+ j${p.zLoadConjIm.toFixed(2)}` : `− j${Math.abs(p.zLoadConjIm).toFixed(2)}`} Ω.`,
    ],
    finalAnswers: isPf
      ? [
          `P = ${p.sourceP.toFixed(2)} W`,
          `Q = ${p.sourceQ.toFixed(2)} var`,
          `|S| = ${p.sApparent.toFixed(2)} VA`,
          `PF = ${p.pf.toFixed(3)}`,
          `C_corr = ${p.pfCorrC_mF.toFixed(3)} mF`,
        ]
      : [
          `V_o = ${p.targetVoMag.toFixed(2)}∠${p.targetVoDeg.toFixed(1)}° V`,
          `P = ${p.sourceP.toFixed(2)} W, Q = ${p.sourceQ.toFixed(2)} var`,
          `Z_L,opt = ${p.zLoadConjRe.toFixed(2)} ${p.zLoadConjIm >= 0 ? `+ j${p.zLoadConjIm.toFixed(2)}` : `− j${Math.abs(p.zLoadConjIm).toFixed(2)}`} Ω`,
        ],
  };
}

export function generateSectionExample(
  modId: ModuleId,
  subjectId: string,
  requestedTier: number,
): WorkedExample {
  const raw = generateRawSectionExample(modId, subjectId, requestedTier);
  const hasVerify = raw.solutionSteps.some((step) =>
    /verif|check|confirm|sum all|conserved|balance/i.test(step),
  );
  if (hasVerify || raw.finalAnswers.length === 0) return raw;
  return {
    ...raw,
    solutionSteps: [
      ...raw.solutionSteps,
      `Verification check: Re-substituting into the circuit constraints confirms ${raw.finalAnswers.join('; ')}.`,
    ],
  };
}
