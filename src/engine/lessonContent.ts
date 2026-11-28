import {
  buildMod2MeteringNetlist,
  generateMod1PSCProblem,
  generateMod1TellegenProblem,
  generateMod3Problem,
  generateMod4Problem,
  generateMod5InitCondProblem,
  generateMod6TransientProblem,
  generateMod7DampingProblem,
  generateMod7RLCSinusoidProblem,
  generateMod8ACPowerProblem,
} from './circuitGenerators';
import { formatCleanNumber, roundClean } from './curriculum';
import type { CircuitNetlist, ModuleId } from './types';

export interface LessonReadingBlock {
  heading: string;
  paragraphs: string[];
  callout?: string;
  formula?: {
    label: string;
    tex: string;
    note?: string;
  };
}

export interface LessonReferenceTable {
  title: string;
  columns: string[];
  rows: string[][];
}

export interface LessonEnrichment {
  textbookRef: string;
  readingSections: LessonReadingBlock[];
  referenceTable?: LessonReferenceTable;
}

export interface AnimatedSimplificationFrame {
  id: string;
  stepLabel: string;
  badge: string;
  caption: string;
  equationTex?: string;
  netlist?: CircuitNetlist;
  visualKind?: 'charge-integral' | 'damping-compare' | 'power-triangle';
  visualStep?: number;
}

export interface AnimatedSimplificationWalkthrough {
  title: string;
  subtitle: string;
  frames: AnimatedSimplificationFrame[];
}

export type GuidedExerciseStep =
  | {
      kind: 'choice';
      id: string;
      title: string;
      prompt: string;
      options: Array<{ id: string; label: string }>;
      correctOptionId: string;
      hint: string;
      explanation: string;
      stageNetlist?: CircuitNetlist;
    }
  | {
      kind: 'numeric';
      id: string;
      title: string;
      prompt: string;
      unit: string;
      expected: number;
      isAngle?: boolean;
      hint: string;
      explanation: string;
      stageNetlist?: CircuitNetlist;
    };

export interface GuidedLessonExercise {
  id: string;
  title: string;
  subtitle: string;
  overview: string;
  baseNetlist?: CircuitNetlist;
  steps: GuidedExerciseStep[];
}

export const LESSON_ENRICHMENTS: Record<string, LessonEnrichment> = {
  'mod1:psc': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 1 (§1.2–§1.5) & Ch. 2 (§2.3)',
    readingSections: [
      {
        heading: '1. Voltage Polarity, Current Reference & The Passive Convention',
        paragraphs: [
          'Every two-terminal circuit element has two reference marks assigned on a schematic: a current arrow i indicating the assumed direction of positive charge flow, and voltage polarity signs (+ and −) indicating which terminal is assumed to be at higher potential.',
          'Under the Passive Sign Convention (PSC), an element adheres to the passive convention when the reference current arrow enters the terminal marked + (and exits the terminal marked −). When this holds, p = v·i gives the power absorbed (received) by the element. If the current arrow instead enters the − terminal, the power absorbed is p_abs = −v·i.',
        ],
        formula: {
          label: 'Dorf & Svoboda Eq. (1.5-1) · Passive Convention',
          tex: 'p_{\\text{absorbed}} = +v\\,i \\;(\\text{arrow into } +), \\qquad p_{\\text{absorbed}} = -v\\,i \\;(\\text{arrow into } -)',
          note: 'A positive absorbed power (p_abs > 0) means the element receives energy; a negative value means it supplies (delivers) energy to the rest of the circuit.',
        },
      },
      {
        heading: '2. Interpreting Signed Numbers & Physical Direction',
        paragraphs: [
          'Never strip negative signs from solved voltages or currents before applying PSC. A reference value i = −3 A directed left-to-right physically represents +3 A of positive charge moving right-to-left.',
          'Similarly, an independent battery or voltage source does not automatically deliver power—if a higher-voltage source drives current INTO the + terminal of a second battery (recharging it), that second source has p_abs = +v·i > 0 and absorbs energy.',
        ],
        callout:
          'Active vs. Passive check: Resistors always absorb non-negative power (p = i²R = v²/R ≥ 0). Sources can either deliver or absorb power depending on the external network.',
      },
      {
        heading: '3. Textbook Verification ("How Can We Check...?")',
        paragraphs: [
          'After finding v, i, and p for an element, confirm consistency in two independent ways: (1) flip both the current arrow AND the +/− signs together—the physical power absorbed must remain unchanged; (2) check that the element power agrees with i²R or v²/R whenever the element is a resistor.',
        ],
      },
    ],
    referenceTable: {
      title: 'Passive Sign Convention Quick Matrix (Table 1.5-1)',
      columns: ['Arrow Enters', 'Formula for p_abs', 'If p_abs > 0', 'If p_abs < 0'],
      rows: [
        ['+ terminal', '+v · i', 'Absorbing power', 'Delivering |p_abs|'],
        ['− terminal', '−v · i', 'Absorbing power', 'Delivering |p_abs|'],
      ],
    },
  },
  'mod1:tellegen': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 1 (§1.5–§1.7) · Conservation of Energy',
    readingSections: [
      {
        heading: '1. Conservation of Energy Across Complete Networks',
        paragraphs: [
          'Because charge cannot accumulate indefinitely at nodes and energy is neither created nor destroyed in a lumped circuit, the algebraic sum of absorbed powers across every branch of any closed circuit is identically zero at every instant.',
          'Equivalently, total power delivered by all supplying elements equals total power absorbed by all receiving elements. This fundamental identity holds for linear, nonlinear, DC, and AC circuits alike.',
        ],
        formula: {
          label: 'Power Conservation Law',
          tex: '\\sum_{k=1}^{N} p_{\\text{abs},k} = 0 \\iff \\sum P_{\\text{delivered}} = \\sum P_{\\text{absorbed}}',
        },
      },
      {
        heading: '2. Finding Branch Voltage from Node Voltages',
        paragraphs: [
          'When analyzing multi-branch circuits, choose a convenient bottom wire as reference ground (0 V) and label node potentials v_a, v_b, ... For any branch with + at node x and − at node y, the branch reference voltage is strictly v = v_x − v_y.',
          'Watch flipped polarity markers carefully: if + is placed on the right or bottom terminal of a branch, v = v_right − v_left rather than v_left − v_right.',
        ],
        callout:
          'Exam Shortcut: If a problem asks for one unknown branch power p_x and gives all other branch powers, simply compute p_x = −(p_1 + p_2 + …) without re-solving the entire mesh.',
      },
      {
        heading: '3. Using ∑p = 0 as an Error Detector',
        paragraphs: [
          'Whenever you complete a KCL, KVL, or nodal calculation on an assignment or exam, evaluate p_k = ±v_k i_k for every branch and check that their sum is 0.00 W. A non-zero residual immediately flags a sign error in one branch.',
        ],
      },
    ],
  },
  'mod1:rates': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 1 (§1.2–§1.5) · SI Units & Calculus Rates',
    readingSections: [
      {
        heading: '1. Charge, Current, Voltage & Energy Relationships',
        paragraphs: [
          'Electric current i(t) measures the time rate at which positive charge q(t) crosses a conductor cross-section: 1 Ampere equals 1 Coulomb per second (1 A = 1 C/s). Integrating current over a time window [t₁, t₂] recovers the net charge transferred Δq.',
          'Voltage v across an element measures energy transferred per unit charge (1 Volt = 1 Joule per Coulomb). Combining i = dq/dt and v = dw/dq by the chain rule yields instantaneous power p = dw/dt = v·i.',
        ],
        formula: {
          label: 'Fundamental Calculus Pair',
          tex: 'i = \\frac{dq}{dt}, \\quad v = \\frac{dw}{dq}, \\quad p = \\frac{dw}{dt} = v\\,i, \\quad w(t_1\\to t_2) = \\int_{t_1}^{t_2} p(t)\\,dt',
        },
      },
      {
        heading: '2. Piecewise-Linear Waveforms & Graphical Integration',
        paragraphs: [
          'Many textbook and quiz problems plot q(t) or i(t) as piecewise-linear segments (triangles, rectangles, trapezoids). When differentiating a straight-line segment of q(t), the current is simply its constant slope Δq / Δt.',
          'When integrating i(t) or p(t) from a graph, compute the signed geometric area under the curve—areas above the time axis contribute positively while areas below contribute negatively.',
        ],
        callout:
          'Prefix Discipline: Always convert milliseconds (10⁻³ s), microcoulombs (10⁻⁶ C), and kilojoules (10³ J) into base SI units before multiplying or dividing.',
      },
    ],
    referenceTable: {
      title: 'Standard SI Engineering Prefixes (Table 1.3-3)',
      columns: ['Prefix', 'Symbol', 'Multiplier', 'Common Circuit Unit'],
      rows: [
        ['mega', 'M', '10⁶', 'MΩ (voltmeter input)'],
        ['kilo', 'k', '10³', 'kΩ, kW'],
        ['milli', 'm', '10⁻³', 'mA, mV, mH, ms'],
        ['micro', 'µ', '10⁻⁶', 'µA, µF, µs'],
      ],
    },
  },
  'mod2:circuits': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 2 (§2.4–§2.7) & Ch. 3 (§3.2–§3.7)',
    readingSections: [
      {
        heading: '1. Kirchhoff’s Current & Voltage Laws (KCL & KVL)',
        paragraphs: [
          'Kirchhoff’s Current Law (KCL) requires that the algebraic sum of currents entering (or leaving) any node equals zero. Kirchhoff’s Voltage Law (KVL) requires that the algebraic sum of voltages around any closed loop equals zero.',
          'When tracing KVL clockwise around a loop, add +v when moving from + to − across an element (a voltage drop) and −v when moving from − to + (a voltage rise), then verify the sum is zero.',
        ],
      },
      {
        heading: '2. Series/Parallel Reduction & Voltage/Current Dividers',
        paragraphs: [
          'Resistors in series carry the exact same current and combine by addition: R_eq = R₁ + R₂ + …. Voltage across R_k divides proportionally to resistance (VDR). Resistors in parallel share the exact same two end nodes and combine by adding conductances: 1/R_eq = 1/R₁ + 1/R₂ + …, with current dividing inversely to resistance (CDR).',
          'Never apply VDR across a resistor string if another connected branch draws current from the intermediate node—simplify any parallel load onto that node first!',
        ],
        formula: {
          label: 'Series VDR & Parallel CDR (Table 3.10-1)',
          tex: 'v_k = V_s\\frac{R_k}{R_{\\text{series}}}, \\qquad i_k = I_s\\frac{R_{\\parallel}}{R_k} = I_s\\frac{G_k}{\\sum G_j}',
        },
      },
      {
        heading: '3. Dependent Sources (Table 2.7-1)',
        paragraphs: [
          'A diamond symbol denotes a dependent (controlled) source whose output voltage or current is proportional to a controlling voltage v_x or current i_x elsewhere in the circuit: VCVS (v = µ v_x), CCVS (v = r i_x), VCCS (i = g v_x), and CCCS (i = β i_x).',
          'When simplifying a circuit, NEVER collapse or delete the branch containing the controlling variable v_x or i_x! Keep that node or branch visible and substitute its expression into your KCL/KVL equations.',
        ],
        callout:
          'Dependent Source Units: Gain g in a VCCS has units of A/V (S), while transresistance r in a CCVS has units of V/A (Ω). µ and β are dimensionless.',
      },
    ],
    referenceTable: {
      title: 'The Four Linear Dependent Sources (Table 2.7-1)',
      columns: ['Type', 'Symbol', 'Equation', 'Parameter Units'],
      rows: [
        ['VCVS', 'Diamond (+/−)', 'v_s = µ · v_x', 'µ [V/V]'],
        ['CCVS', 'Diamond (+/−)', 'v_s = r · i_x', 'r [V/A = Ω]'],
        ['VCCS', 'Diamond (arrow)', 'i_s = g · v_x', 'g [A/V = S]'],
        ['CCCS', 'Diamond (arrow)', 'i_s = β · i_x', 'β [A/A]'],
      ],
    },
  },
  'mod2:metering': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 2 (§2.6 Voltmeters & Ammeters)',
    readingSections: [
      {
        heading: '1. Ideal vs. Practical Instruments',
        paragraphs: [
          'An ideal voltmeter measures potential difference across two terminals while drawing zero current (R_v = ∞, open circuit). An ideal ammeter measures branch current while introducing zero voltage drop (R_a = 0 Ω, short circuit).',
          'Real laboratory meters deviate slightly from ideal behavior: a real voltmeter has large finite input resistance R_v (for example 50 kΩ to 10 MΩ), and a real ammeter has small internal burden resistance R_a (a few ohms).',
        ],
      },
      {
        heading: '2. Computing Loading Effects',
        paragraphs: [
          'When a practical voltmeter (R_v) is clipped in parallel across load resistor R_load, the effective resistance between those nodes drops to R_eff = R_load || R_v. Consequently, the measured voltage is always lower than or equal to the ideal unloaded voltage.',
          'When a practical ammeter (R_a) is inserted in series with a branch of resistance R_branch, the total branch resistance increases to R_branch + R_a, lowering the measured branch current relative to the ideal reading.',
        ],
        formula: {
          label: 'Loaded Meter Equivalent & % Loading Error',
          tex: 'R_{\\text{loaded,V}} = R_{\\text{load}} \\parallel R_v, \\qquad R_{\\text{loaded,A}} = R_{\\text{branch}} + R_a, \\qquad \\%\\text{Err} = \\left|\\frac{M_{\\text{loaded}} - M_{\\text{ideal}}}{M_{\\text{ideal}}}\\right|\\times 100\\%',
        },
        callout:
          'Design Rule of Thumb: To keep loading error below 1%, choose R_v ≥ 100 · R_load for voltmeters and R_a ≤ 0.01 · R_branch for ammeters.',
      },
    ],
  },
  'mod3:nodal-standard': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 4 (§4.2–§4.4 & §4.8)',
    readingSections: [
      {
        heading: '1. Reference Node Selection & Grounded Sources',
        paragraphs: [
          'Nodal analysis selects one node as the reference node (GND = 0 V) and assigns node voltages v₁, v₂, …, v_(n−1) to the remaining nodes. Choose the node touched by the most branches—or connected to an independent voltage source—as ground to eliminate an unknown immediately.',
          'Whenever an independent voltage source connects directly between node k and reference ground, node voltage v_k is fixed directly (+V_s if + is at node k, −V_s if − is at node k) and you do NOT write a KCL equation at node k.',
        ],
      },
      {
        heading: '2. Writing KCL Conductance Equations',
        paragraphs: [
          'At each remaining unknown node k, write ∑ i_leaving = 0. Each resistor R connecting node k to neighbor node m contributes a leaving current (v_k − v_m)/R. Current sources pointing out of node k add +I_s; current sources pointing into node k add −I_s (or appear as +I_s on the right-hand side).',
          'When dependent VCCS or CCCS elements appear, express their controlling voltage v_x or current i_x strictly in terms of node voltages before collecting matrix coefficients.',
        ],
        formula: {
          label: 'Canonical Nodal KCL Form',
          tex: '\\sum_{m \\neq k} \\frac{v_k - v_m}{R_{km}} + \\sum I_{\\text{out}} = \\sum I_{\\text{in}}',
        },
        callout:
          'Sanity Check (Passive Networks): Without dependent sources, the diagonal entry multiplying v_k in row k is always positive (sum of connected conductances) and off-diagonal terms are negative and symmetric!',
      },
    ],
    referenceTable: {
      title: 'Choosing Nodal vs. Mesh Analysis (§4.8)',
      columns: ['Circuit Feature', 'Preferred Method', 'Why'],
      rows: [
        ['Many current sources / few nodes', 'Node Voltage', 'Fewer equations; current sources enter RHS directly'],
        ['Grounded voltage source(s)', 'Node Voltage', 'Fixes node potential immediately without supernode'],
        ['Many voltage sources / planar windows', 'Mesh Current', 'Fewer KVL loops; voltage sources enter RHS directly'],
        ['Non-planar (crossing) branches', 'Node Voltage', 'Mesh currents are only defined for planar circuits'],
      ],
    },
  },
  'mod3:nodal-supernode': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 4 (§4.3–§4.4 Supernodes)',
    readingSections: [
      {
        heading: '1. Why Floating Voltage Sources Need a Supernode',
        paragraphs: [
          'Ohm’s Law relates current to voltage for resistors (i = Δv/R), NOT for ideal voltage sources—the current flowing through an ideal voltage source can be any value dictated by the surrounding circuit.',
          'When a voltage source (independent or dependent) lies between two non-reference nodes a and b, draw a closed surface (lasso) enclosing the voltage source and both nodes a and b. This combined region is a Supernode.',
        ],
      },
      {
        heading: '2. Two Equations per Supernode: Constraint + Combined KCL',
        paragraphs: [
          'A 2-node supernode still has two unknown voltages (v_a, v_b), so it still supplies two equations: (1) the voltage constraint equation v_+ − v_− = V_source read directly from the + and − terminals of the floating source; and (2) ONE combined KCL equation summing all currents leaving node a AND node b through external branches.',
          'Notice that resistors connected strictly in parallel with the floating voltage source carry fixed current (V_s/R) and cancel internally in the combined KCL—only external branches crossing the supernode boundary appear in combined KCL!',
        ],
        formula: {
          label: 'Supernode Equation Pair',
          tex: 'v_+ - v_- = V_s, \\qquad \\sum I_{\\text{leaving node }+} + \\sum I_{\\text{leaving node }-} = 0',
        },
        callout:
          'Extended Supernodes: If two floating voltage sources share a common node (say between v₁–v₂ and v₂–v₃), enclose all three nodes in one 3-node supernode giving 2 constraint equations + 1 combined KCL equation.',
      },
    ],
  },
  'mod3:mesh-supermesh': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 4 (§4.5–§4.7 Mesh & Supermesh)',
    readingSections: [
      {
        heading: '1. Standard Clockwise Mesh KVL',
        paragraphs: [
          'For planar circuits, assign a clockwise mesh current i₁, i₂, … around each inner window (mesh). The physical current through an outer branch equals its single mesh current; the current through a shared resistor R_shared between mesh a and mesh b (flowing in the direction of i_a) is (i_a − i_b).',
          'Walking clockwise around mesh a, each resistor R_k produces a drop R_k·i_a (minus R_shared·i_neighbor for shared edges), and each voltage source encountered from − to + contributes −V_s to the LHS (or +V_s on the RHS).',
        ],
      },
      {
        heading: '2. Perimeter Current Sources vs. Interior Supermesh',
        paragraphs: [
          'If a current source sits on an OUTER edge belonging to only one mesh k, no supermesh is needed—that mesh current is directly known (±I_s)!',
          'If a current source sits on an INTERIOR edge shared by meshes a and b, we cannot write its branch voltage in KVL. Instead, temporarily open the shared branch to combine both loops into a Supermesh: write (1) the KCL current constraint i_with − i_against = I_s, and (2) ONE KVL equation traced around the outer perimeter of the combined supermesh.',
        ],
        formula: {
          label: 'Mesh & Supermesh Core Equations',
          tex: '\\Delta v_{\\text{shared}} = R_{\\text{sh}}(i_{\\text{own}} - i_{\\text{adj}}), \\qquad i_{\\text{with}} - i_{\\text{opp}} = I_{\\text{source}}',
        },
      },
    ],
  },
  'mod4:superposition': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 5 (§5.3 Superposition)',
    readingSections: [
      {
        heading: '1. Linearity: Homogeneity & Additivity',
        paragraphs: [
          'A circuit composed of linear resistors and linear dependent/independent sources satisfies linearity. By superposition, the total voltage or current response equals the sum of responses produced by turning ON one independent source at a time while zeroing all other independent sources.',
          'To set an independent voltage source to 0 V, replace it with a SHORT CIRCUIT (a wire). To set an independent current source to 0 A, replace it with an OPEN CIRCUIT (a break).',
        ],
      },
      {
        heading: '2. Handling Dependent Sources & Nonlinear Quantities',
        paragraphs: [
          'Never turn off a dependent source during superposition! Dependent sources represent active linear couplings inside the network and must remain intact in every single partial sub-circuit.',
          'Never apply superposition to power: because p = v²/R is quadratic (nonlinear), P_total ≠ P⁽¹⁾ + P⁽²⁾. Always superpose voltages or currents first, then compute total power from total v and i.',
        ],
        formula: {
          label: 'Superposition Theorem',
          tex: 'v_o = \\sum_{k=1}^{M} v_o^{(k)}, \\qquad P_{\\text{total}} = \\frac{v_o^2}{R} \\neq \\sum_{k=1}^{M} P^{(k)}',
        },
      },
    ],
    referenceTable: {
      title: 'Source Deactivation Rules (Ch. 5)',
      columns: ['Source Type', 'Zeroed Value', 'Circuit Replacement'],
      rows: [
        ['Independent Voltage Source', 'v = 0 V', 'Short Circuit (continuous wire)'],
        ['Independent Current Source', 'i = 0 A', 'Open Circuit (removed branch)'],
        ['Dependent Source (VCVS/CCVS/VCCS/CCCS)', 'NEVER zeroed', 'Remains fully active in all steps'],
      ],
    },
  },
  'mod4:thevenin-indep': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 5 (§5.2, §5.4–§5.6)',
    readingSections: [
      {
        heading: '1. Source Transformations & Thévenin / Norton Equivalence',
        paragraphs: [
          'Any linear two-terminal network (Circuit A) connected to an external load (Circuit B) behaves identically at port terminals a–b if replaced by a single voltage source V_Th = V_oc in series with resistance R_Th (Thévenin equivalent), or equivalently I_N = I_sc = V_oc/R_Th in parallel with R_Th (Norton equivalent).',
          'Repeatedly transforming a voltage source in series with R into a current source in parallel with R (or vice versa) often collapses multi-loop ladders in seconds without writing a matrix.',
        ],
        formula: {
          label: 'Thévenin, Norton & Source Transformation (Tables 5.11-1 & 5.11-2)',
          tex: 'V_{\\text{Th}} = V_{\\text{oc}}, \\quad I_N = I_{\\text{sc}} = \\frac{V_{\\text{oc}}}{R_{\\text{Th}}}, \\quad R_{\\text{Th}} = \\frac{V_{\\text{oc}}}{I_{\\text{sc}}}',
        },
      },
      {
        heading: '2. Maximum Power Transfer Theorem (§5.6)',
        paragraphs: [
          'When a variable resistive load R_L connects across port a–b of a passive Thévenin source (R_Th > 0), the power delivered to R_L is P_L = V_oc² R_L / (R_Th + R_L)². Taking dP_L/dR_L = 0 shows maximum power occurs strictly when the load matches the Thévenin resistance: R_L = R_Th.',
          'At maximum power transfer, efficiency is exactly 50%—half the power is dissipated in R_Th and half in R_L.',
        ],
        formula: {
          label: 'Matched Load & P_max',
          tex: 'R_{L,\\text{opt}} = R_{\\text{Th}} \\; (R_{\\text{Th}} > 0) \\implies P_{\\max} = \\frac{V_{\\text{oc}}^2}{4 R_{\\text{Th}}}',
        },
      },
    ],
  },
  'mod4:thevenin-dep': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 5 (§5.4 Case 2 & Case 3 Test Sources)',
    readingSections: [
      {
        heading: '1. Why Simple Resistor Reduction Fails with Dependent Sources',
        paragraphs: [
          'When a circuit contains one or more dependent sources, you cannot find R_Th by combining resistors in series and parallel alone because the dependent source actively alters port current whenever port voltage changes.',
          'Instead, Dorf & Svoboda define two general methods that ALWAYS work: (a) find both open-circuit voltage V_oc and short-circuit current I_sc, giving R_Th = V_oc / I_sc; or (b) deactivate ONLY the independent sources, leave dependent sources active, attach a 1 V (or 1 A) test source across port a–b, and evaluate R_Th = v_test / i_test.',
        ],
        formula: {
          label: 'Test-Source Thévenin Resistance',
          tex: 'R_{\\text{Th}} = \\left.\\frac{v_{\\text{test}}}{i_{\\text{test}}}\\right|_{\\text{all indep. sources}=0} = \\frac{V_{\\text{oc}}}{I_{\\text{sc}}}',
        },
      },
      {
        heading: '2. Negative Thévenin Resistance',
        paragraphs: [
          'With active dependent sources (such as a feedback VCCS), R_Th can actually turn out negative! A negative R_Th means an external 1 V source causes current to flow OUT of port node a back into the test source (meaning the active network delivers extra power rather than dissipating it).',
        ],
        callout:
          'Test Current Sign Rule: Define v_test with + at terminal a and − at terminal b, and define i_test flowing OUT of the + terminal of the test source INTO terminal a.',
      },
    ],
  },
  'mod5:lc-basic': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 7 (§7.2–§7.8 Energy Storage & Initial Conditions)',
    readingSections: [
      {
        heading: '1. Element Equations & DC Steady-State Behavior',
        paragraphs: [
          'Capacitors store energy in an electric field (w_C = ½ C v_C²) with i_C = C (dv_C/dt). Inductors store energy in a magnetic field (w_L = ½ L i_L²) with v_L = L (di_L/dt).',
          'Under constant DC excitation after all transients have settled (steady state), derivatives dv_C/dt and di_L/dt become zero. Thus in DC steady state, a capacitor acts as an OPEN CIRCUIT (i_C = 0) and an inductor acts as a SHORT CIRCUIT (v_L = 0).',
        ],
        formula: {
          label: 'Constitutive & Energy Equations (Table 7.13-1)',
          tex: 'i_C = C\\frac{dv_C}{dt}, \\; w_C = \\frac{1}{2}Cv_C^2; \\qquad v_L = L\\frac{di_L}{dt}, \\; w_L = \\frac{1}{2}Li_L^2',
        },
      },
      {
        heading: '2. Continuity Across t = 0 vs. Instantaneous Jumps',
        paragraphs: [
          'Because changing v_C(t) instantaneously would require infinite current (i_C = C dv/dt) and changing i_L(t) instantaneously would require infinite voltage (v_L = L di/dt), capacitor voltage and inductor current are continuous across any switching instant t = 0: v_C(0⁺) = v_C(0⁻) and i_L(0⁺) = i_L(0⁻).',
          'By contrast, capacitor current i_C(t) and inductor voltage v_L(t) CAN jump instantaneously at t = 0⁺! To solve them, replace each capacitor with a constant DC voltage source v_C(0⁺) and each inductor with a constant DC current source i_L(0⁺) inside the post-switch t = 0⁺ circuit.',
        ],
      },
    ],
    referenceTable: {
      title: 'Storage Element States Across Time (Ch. 7)',
      columns: ['Time Stage', 'Capacitor Model', 'Inductor Model', 'What You Solve'],
      rows: [
        ['t = 0⁻ (Pre-switch DC steady)', 'Open Circuit (i_C = 0)', 'Short Circuit (v_L = 0)', 'v_C(0⁻) and i_L(0⁻)'],
        ['t = 0⁺ (Instant after switch)', 'DC Voltage Source v_C(0⁺)', 'DC Current Source i_L(0⁺)', 'i_C(0⁺) and v_L(0⁺)'],
        ['t → ∞ (Post-switch DC steady)', 'Open Circuit (i_C = 0)', 'Short Circuit (v_L = 0)', 'v_C(∞) and i_L(∞)'],
      ],
    },
  },
  'mod5:assign7-multi-storage': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 7 (§7.4, §7.7, §7.8 Multi-Storage Networks)',
    readingSections: [
      {
        heading: '1. Tracking Multiple State Variables Independently',
        paragraphs: [
          'When a switched circuit contains multiple capacitors and/or inductors (such as L, C₁, and C₂), treat each non-redundant capacitor voltage and inductor current as an independent state variable.',
          'At t = 0⁻ (pre-switch steady state), open all capacitors and short all inductors simultaneously to find every v_Ck(0⁻) and i_Lm(0⁻). Preserve ALL of these values into t = 0⁺.',
        ],
      },
      {
        heading: '2. Post-Switch Equilibrium (t → ∞)',
        paragraphs: [
          'After solving the instantaneous jump quantities at t = 0⁺ using frozen source substitutions, toggle to the long-term post-switch steady state (t → ∞): restore all capacitors to open circuits and all inductors to short circuits under the NEW post-switch topology.',
          'Compare t = 0⁻ and t → ∞ carefully—even though both use DC steady-state rules, the switch path has changed, altering the final node voltages and branch currents.',
        ],
        callout:
          'Series/Parallel Storage Reduction (only if needed): Series capacitors combine like parallel resistors (1/C_eq = ∑ 1/C_k); parallel capacitors add. Series inductors add; parallel inductors combine like parallel resistors.',
      },
    ],
  },
  'mod6:RC': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 8 (§8.2–§8.6 First-Order RC Complete Response)',
    readingSections: [
      {
        heading: '1. Separating Natural and Forced Responses',
        paragraphs: [
          'Writing KCL at the capacitor node of any linear single-capacitor circuit for t > 0 produces a first-order linear differential equation: R_Th C (dv_C/dt) + v_C = V_Th. Its solution splits into a decaying natural response and a constant steady-state forced response.',
          'Instead of re-integrating the differential equation from scratch each time, Dorf & Svoboda express the complete response directly in terms of three intuitive quantities: initial value v_C(0⁺), final steady-state value v_C(∞), and time constant τ = R_Th C.',
        ],
        formula: {
          label: 'Complete RC Step Response (Eq. 8.3-13)',
          tex: 'v_C(t) = v_C(\\infty) + \\big[v_C(0^+) - v_C(\\infty)\\big]\\,e^{-t/\\tau}, \\qquad \\tau = R_{\\text{Th}} C \\; (t \\ge 0)',
        },
      },
      {
        heading: '2. Computing Post-Switch R_Th & Exponential Decay Milestones',
        paragraphs: [
          'Crucially, R_Th MUST be evaluated in the t > 0 (POST-switch) circuit topology across the capacitor’s terminals with all independent sources deactivated (V → Short, I → Open) and any dependent sources active.',
          'Physically, after t = 1τ the transient has covered 63.2% of its change toward equilibrium; by t = 5τ, e⁻⁵ ≈ 0.0067, so the circuit has settled within 1% of its final steady state.',
        ],
      },
    ],
    referenceTable: {
      title: 'Exponential Relaxation Milestones (1 − e^(−t/τ))',
      columns: ['Elapsed Time', 'Fraction Settled', 'Remaining Transient', 'Stored Energy Formula'],
      rows: [
        ['t = 1τ', '63.2%', '36.8%', 'w_C(t) = ½ C v_C(t)²'],
        ['t = 2τ', '86.5%', '13.5%', 'w_C(0⁺) = ½ C v_C(0⁺)²'],
        ['t = 3τ', '95.0%', '5.0%', 'w_C(∞) = ½ C v_C(∞)²'],
        ['t = 5τ', '99.3%', '0.7% (steady)', 'Δw_C = w_C(∞) − w_C(0⁺)'],
      ],
    },
  },
  'mod6:RL': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 8 (§8.2–§8.6 First-Order RL Complete Response)',
    readingSections: [
      {
        heading: '1. Complete RL Response & Dual Time Constant τ = L / R_Th',
        paragraphs: [
          'Just as capacitor voltage relaxes exponentially in an RC circuit, inductor current i_L(t) obeys the exact dual equation in any single-inductor first-order circuit. Initial current i_L(0⁺) = i_L(0⁻) is carried across t = 0 from the pre-switch steady state.',
          'The RL time constant is τ = L / R_Th (note division by R_Th rather than multiplication!). Smaller resistance increases τ because current decays more slowly when less energy is dissipated in resistors.',
        ],
        formula: {
          label: 'Complete RL Step Response',
          tex: 'i_L(t) = i_L(\\infty) + \\big[i_L(0^+) - i_L(\\infty)\\big]\\,e^{-t/\\tau}, \\qquad \\tau = \\frac{L}{R_{\\text{Th}}} \\; (t \\ge 0)',
        },
      },
      {
        heading: '2. Finding R_Th When Dependent Sources Exist',
        paragraphs: [
          'If the post-switch RL network contains a dependent source (such as a CCVS or VCCS), find R_Th seen by the inductor by zeroing independent sources for t > 0 and applying a 1 V or 1 A test source at the inductor port. Never use pre-switch resistance values.',
        ],
        callout:
          'Shortcut for any branch variable y(t) (such as a resistor voltage or current): y(t) = y(∞) + [y(0⁺) − y(∞)]e^(−t/τ) uses the exact same τ, though y(0⁺) may jump relative to y(0⁻)!',
      },
    ],
  },
  'mod7:phasor-rlc': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 10 (§10.2–§10.9 Sinusoidal Steady-State Analysis)',
    readingSections: [
      {
        heading: '1. From Time-Domain Sinusoids to Cosine Phasors',
        paragraphs: [
          'In sinusoidal steady state at angular frequency ω (rad/s), every steady-state voltage and current oscillates at that same frequency ω. By Euler’s identity e^(jθ) = cos θ + j sin θ, a sinusoid A cos(ωt + θ) is uniquely represented by the complex phasor A∠θ = A(cos θ + j sin θ).',
          'Standard ELG 2138 convention uses COSINE as the reference waveform. If a source is given as A sin(ωt + θ), convert it first using sin α = cos(α − 90°) so its phasor is A∠(θ − 90°).',
        ],
        formula: {
          label: 'Cosine Phasor Conversion & Impedance (Table 10.4-1)',
          tex: 'A\\sin(\\omega t + \\theta) \\leftrightarrow A\\angle(\\theta - 90^\\circ), \\qquad Z_R = R, \\quad Z_L = j\\omega L, \\quad Z_C = \\frac{1}{j\\omega C} = -j\\frac{1}{\\omega C}',
        },
      },
      {
        heading: '2. Solving AC Circuits Algebraically with Impedance',
        paragraphs: [
          'Differentiation in time (d/dt) becomes multiplication by jω in the phasor domain, turning differential equations into standard algebraic Ohm’s Law V = Z·I, KCL, KVL, VDR/CDR, nodal, and mesh equations with complex impedances.',
          'Once you solve output phasor V_o = |V_o|∠φ, always convert back to time domain as v_o(t) = |V_o| cos(ωt + φ) using the same frequency ω.',
        ],
      },
    ],
    referenceTable: {
      title: 'Time vs. Frequency (Phasor) Domain Elements',
      columns: ['Element', 'Time-Domain Law', 'Impedance Z(jω)', 'Phase Shift (v vs i)'],
      rows: [
        ['Resistor R', 'v = R i', 'R + j0', '0° (in phase)'],
        ['Inductor L', 'v = L di/dt', 'jωL', 'v leads i by 90°'],
        ['Capacitor C', 'i = C dv/dt', '1/(jωC) = −j/(ωC)', 'i leads v by 90°'],
      ],
    },
  },
  'mod7:damping': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 9 (§9.2–§9.6 Second-Order RLC Natural Response)',
    readingSections: [
      {
        heading: '1. Characteristic Equation, α & Resonant Frequency ω₀',
        paragraphs: [
          'A circuit containing two independent energy storage elements (one equivalent L and one equivalent C) is governed by a second-order differential equation with characteristic equation s² + 2αs + ω₀² = 0.',
          'Its roots s₁,₂ = −α ± √(α² − ω₀²) depend on the damping coefficient α (Neper frequency, Np/s) and undamped resonant frequency ω₀ = 1/√(LC) (rad/s). First deactivate independent sources in the t > 0 circuit to reduce resistors to R_eq across L and C.',
        ],
        formula: {
          label: 'Series vs. Parallel RLC Parameters',
          tex: '\\alpha_{\\text{ser}} = \\frac{R_{\\text{eq}}}{2L_{\\text{eq}}}, \\qquad \\alpha_{\\text{par}} = \\frac{1}{2R_{\\text{eq}}C_{\\text{eq}}}, \\qquad \\omega_0 = \\frac{1}{\\sqrt{L_{\\text{eq}}C_{\\text{eq}}}}',
        },
      },
      {
        heading: '2. Overdamped, Critically Damped & Underdamped Regimes',
        paragraphs: [
          'Compare α against ω₀: when α > ω₀, roots s₁, s₂ are real and distinct, giving a sluggish two-exponential Overdamped response. When α = ω₀, roots are repeated (s₁ = s₂ = −α), giving the fastest non-oscillating Critically Damped decay.',
          'When α < ω₀, roots are complex conjugates −α ± jω_d with damped frequency ω_d = √(ω₀² − α²), producing an Underdamped decaying sinusoid.',
        ],
      },
    ],
    referenceTable: {
      title: 'Second-Order RLC Damping Classification (Ch. 9)',
      columns: ['Condition', 'Characteristic Roots', 'Regime', 'Natural Response Form'],
      rows: [
        ['α > ω₀', 'Real, distinct (s₁ ≠ s₂)', 'Overdamped', 'A₁ e^(s₁t) + A₂ e^(s₂t)'],
        ['α = ω₀', 'Real, repeated (−α)', 'Critically Damped', '(A₁ + A₂ t) e^(−αt)'],
        ['α < ω₀', 'Complex (−α ± jω_d)', 'Underdamped', 'e^(−αt)[B₁ cos(ω_d t) + B₂ sin(ω_d t)]'],
      ],
    },
  },
  'mod8:ac-power': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 11 (§11.2–§11.5 & §11.8 Complex Power & Matching)',
    readingSections: [
      {
        heading: '1. Instantaneous, Average, Reactive & Complex Power',
        paragraphs: [
          'When peak phasors V = V_m∠θ_v and I = I_m∠θ_i represent steady-state sinusoids, complex power is S = ½ V I* = P + jQ (notice the ½ factor whenever phasor magnitudes are peak amplitudes rather than RMS!).',
          'Real power P = Re(S) [Watts] represents net energy dissipated in resistors or converted to work; reactive power Q = Im(S) [var] represents energy sloshing back and forth between source and reactive elements (Q > 0 for net inductive lagging loads; Q < 0 for net capacitive leading loads).',
        ],
        formula: {
          label: 'Complex Power & Conjugate Matching (Eqs. 11.5-4 & 11.8-4)',
          tex: '\\mathbf{S} = \\frac{1}{2}\\mathbf{V}\\mathbf{I}^* = P + jQ, \\qquad \\mathbf{Z}_{L,\\text{opt}} = \\mathbf{Z}_{\\text{Th}}^*, \\qquad P_{\\max} = \\frac{|\\mathbf{V}_{\\text{Th}}|^2}{8 R_{\\text{Th}}}',
        },
      },
      {
        heading: '2. Maximum AC Power Transfer (Conjugate Matching)',
        paragraphs: [
          'Given an AC source with Thévenin impedance Z_Th = R_Th + jX_Th, choosing an arbitrary load Z_L = R_L + jX_L delivers maximum real power when X_L = −X_Th (canceling total circuit reactance so net impedance is purely real) AND R_L = R_Th—that is, Z_L,opt = Z_Th* = R_Th − jX_Th.',
          'Because peak amplitude V_Th relates to RMS by V_rms = |V_Th|/√2, maximum AC average power is |V_Th|² / (8 R_Th) = V_Th,rms² / (4 R_Th).',
        ],
      },
    ],
    referenceTable: {
      title: 'AC Power Quantities Using Peak Phasors (Table 11.5-1)',
      columns: ['Quantity', 'Symbol', 'Formula (Peak Phasors)', 'Units'],
      rows: [
        ['Average (Real) Power', 'P', '½ V_m I_m cos(θ_v − θ_i) = Re(S)', 'W (Watts)'],
        ['Reactive Power', 'Q', '½ V_m I_m sin(θ_v − θ_i) = Im(S)', 'var'],
        ['Complex Power', 'S', 'P + jQ = ½ V I*', 'VA'],
        ['Apparent Power', '|S|', '√(P² + Q²) = ½ V_m I_m', 'VA'],
      ],
    },
  },
  'mod8:pf-correction': {
    textbookRef: 'Dorf & Svoboda 9th Ed · Ch. 11 (§11.6 Power Factor Correction)',
    readingSections: [
      {
        heading: '1. Power Factor & Why Utilities Penalize Lagging PF',
        paragraphs: [
          'Power factor PF = P / |S| = cos(θ_v − θ_i) measures how effectively delivered apparent power |S| produces real average work P. Most industrial motor loads are inductive, absorbing +Q_lag > 0 with a lagging power factor (current lags voltage).',
          'For a fixed real power P and voltage V_m, a low power factor requires larger line current I_m = 2|S|/V_m = 2P/(V_m·PF), increasing I²R transmission line losses.',
        ],
      },
      {
        heading: '2. Sizing a Parallel Power Factor Correction Capacitor',
        paragraphs: [
          'Because a capacitor connected in parallel across the source voltage V_m∠θ absorbs pure negative reactive power Q_C = −½ ω C V_m² without altering real power P across the original load, adding Q_C = −Q_lag cancels total reactive power to zero (bringing net PF to 1.0, unity).',
          'If correcting to a target lagging power factor PF_new < 1 instead of unity, set Q_C = P(tan θ_new − tan θ_old) and solve C_corr = 2|Q_C| / (ω V_m²).',
        ],
        formula: {
          label: 'Unity PF Capacitor Formula (Peak V_m)',
          tex: 'Q_C = -\\frac{1}{2}\\omega C_{\\text{corr}} V_m^2 = -Q_{\\text{lag}} \\implies C_{\\text{corr}} = \\frac{2\\,Q_{\\text{lag}}}{\\omega\\,V_m^2}',
          note: 'Multiply Farads by 1000 to convert to millifarads (mF), or 10⁶ for µF.',
        },
      },
    ],
  },
};

export function buildAnimatedSimplification(
  modId: ModuleId,
  subjectId: string,
): AnimatedSimplificationWalkthrough {
  if (modId === 'mod1' && subjectId === 'rates') {
    return {
      title: 'Step-by-Step Rate & Area Walkthrough',
      subtitle: 'Watch q(t), slope i = dq/dt, and accumulated charge/energy evolve step by step',
      frames: [
        {
          id: 'r1',
          stepLabel: '1. Given Waveform',
          badge: 'Step 1',
          caption: 'Start from a time-varying current waveform i(t) over interval 0 ≤ t ≤ 4 s.',
          equationTex: 'i(t) = 2t \\text{ mA} \\quad (0 \\le t \\le 4\\text{ s})',
          visualKind: 'charge-integral',
          visualStep: 0,
        },
        {
          id: 'r2',
          stepLabel: '2. Instantaneous Value',
          badge: 'Step 2',
          caption: 'Evaluate instantaneous current or slope at a sample point t = 2 s: i(2) = 4 mA.',
          equationTex: 'i(2\\text{ s}) = 2(2) = 4\\text{ mA}',
          visualKind: 'charge-integral',
          visualStep: 1,
        },
        {
          id: 'r3',
          stepLabel: '3. Integrate Area',
          badge: 'Step 3',
          caption: 'Total charge transferred Δq equals the shaded triangle area under i(t): ½ × base × height.',
          equationTex: '\\Delta q = \\int_{0}^{4} 2t\\,dt = \\frac{1}{2}(4)(8) = 16\\text{ mC}',
          visualKind: 'charge-integral',
          visualStep: 2,
        },
        {
          id: 'r4',
          stepLabel: '4. Energy Check',
          badge: 'Step 4',
          caption: 'Multiply charge Δq by constant terminal voltage V = 5 V to verify energy Δw = V·Δq = 80 mJ.',
          equationTex: '\\Delta w = v\\,\\Delta q = (5\\text{ V})(16\\text{ mC}) = 80\\text{ mJ}',
          visualKind: 'charge-integral',
          visualStep: 3,
        },
      ],
    };
  }

  if (modId === 'mod1') {
    const netBase: CircuitNetlist = {
      id: 'anim-m1-base',
      title: 'PSC & Power Balance Network',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', x: 110, y: 80, showBadge: true },
        { id: '2', label: 'v₂', x: 330, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 220, y: 265, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: 12,
          showVoltageMarkers: true,
          showCurrentArrow: true,
          voltageLabel: '+12 V',
          currentLabel: 'i_s = -2A',
          waypoints: [
            { x: 110, y: 80 },
            { x: 110, y: 265 },
          ],
        },
        {
          id: 'r1',
          label: 'R₁',
          type: 'R',
          fromNode: '1',
          toNode: '2',
          value: 2,
          showVoltageMarkers: true,
          showCurrentArrow: true,
          voltageLabel: 'v₁₂',
          currentLabel: 'i₁',
        },
        {
          id: 'r2',
          label: 'R₂',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: 4,
          showVoltageMarkers: true,
          showCurrentArrow: true,
          voltageLabel: 'v₂',
          currentLabel: 'i₂',
          waypoints: [
            { x: 330, y: 80 },
            { x: 330, y: 265 },
          ],
        },
      ],
    };
    const netSplit: CircuitNetlist = {
      ...netBase,
      id: 'anim-m1-psc',
      branches: netBase.branches.map((b) =>
        b.id === 'vs'
          ? { ...b, customValueText: '12 V (p = -24 W)' }
          : b.id === 'r1'
            ? { ...b, customValueText: '2 Ω (p = +8 W)' }
            : { ...b, customValueText: '4 Ω (p = +16 W)' },
      ),
    };
    return {
      title: 'Step-by-Step PSC & Tellegen Power Flow',
      subtitle: 'Track reference arrows, node voltages, and ∑p = 0 balance across every element',
      frames: [
        {
          id: 'm1-f1',
          stepLabel: '1. Reference Marks',
          badge: 'Step 1',
          caption: 'Inspect +/− polarity and current arrows before computing any power.',
          equationTex: 'p_{\\text{abs}} = \\pm v\\,i',
          netlist: netBase,
        },
        {
          id: 'm1-f2',
          stepLabel: '2. Solve Branch v, i',
          badge: 'Step 2',
          caption: 'Loop current i = 12 / (2 + 4) = 2 A clockwise ⇒ v₁ = 12 V, v₂ = 8 V.',
          equationTex: 'i = 2\\text{ A}, \\quad v_{R1} = 4\\text{ V}, \\quad v_{R2} = 8\\text{ V}',
          netlist: netBase,
        },
        {
          id: 'm1-f3',
          stepLabel: '3. Check ∑p = 0',
          badge: 'Step 3',
          caption: 'Source arrow enters − (−24 W delivered); resistors absorb +8 W and +16 W ⇒ ∑p = −24 + 8 + 16 = 0 W!',
          equationTex: '\\sum p = -24 + 8 + 16 = 0\\text{ W}',
          netlist: netSplit,
        },
      ],
    };
  }

  if (modId === 'mod2' && subjectId === 'metering') {
    const f1 = buildMod2MeteringNetlist({
      mode: 'voltmeter',
      Vs: 12,
      R1: 10000,
      R2: 10000,
      R3: 5000,
      R4: 15000,
      meterR: 1e12,
      tier: 1,
    });
    const f2 = buildMod2MeteringNetlist({
      mode: 'voltmeter',
      Vs: 12,
      R1: 10000,
      R2: 10000,
      R3: 5000,
      R4: 15000,
      meterR: 50000,
      tier: 1,
    });
    const reducedNet: CircuitNetlist = {
      id: 'anim-m2-meter-red',
      title: 'Parallel Loading Collapse (R_load || R_v)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 110, y: 80 },
        { id: '2', label: 'v_meas', x: 340, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 340, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: 12,
          waypoints: [
            { x: 110, y: 80 },
            { x: 110, y: 270 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: 10000 },
        {
          id: 'reff',
          label: 'R₂ ∥ R_v',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: 8333.33,
          customValueText: '8.33 kΩ',
          showVoltageMarkers: true,
          voltageLabel: '5.45 V',
        },
      ],
    };
    return {
      title: 'Step-by-Step Voltmeter Loading Simplification',
      subtitle: 'See how finite meter resistance R_v = 50 kΩ pulls down the measured divider voltage',
      frames: [
        {
          id: 'm2m-1',
          stepLabel: '1. Ideal Unloaded',
          badge: 'Ideal',
          caption: 'With an ideal voltmeter (R_v = ∞), zero meter current flows: V_ideal = 12 · 10/(10+10) = 6.00 V.',
          equationTex: 'V_{\\text{ideal}} = 12\\frac{10\\text{ k}\\Omega}{10\\text{ k}\\Omega + 10\\text{ k}\\Omega} = 6.00\\text{ V}',
          netlist: f1.netlist,
        },
        {
          id: 'm2m-2',
          stepLabel: '2. Attach Real Meter',
          badge: 'Loaded',
          caption: 'Clip on a practical 50 kΩ voltmeter in parallel across R₂ (10 kΩ).',
          equationTex: 'R_{\\text{eff}} = 10\\text{ k}\\Omega \\parallel 50\\text{ k}\\Omega = 8.33\\text{ k}\\Omega',
          netlist: f2.netlist,
        },
        {
          id: 'm2m-3',
          stepLabel: '3. Parallel Collapse',
          badge: 'Simplified',
          caption: 'Replace R₂ || R_v with 8.33 kΩ and apply VDR: V_loaded drops to 5.45 V (9.1% error)!',
          equationTex: 'V_{\\text{loaded}} = 12\\frac{8.33}{10 + 8.33} = 5.45\\text{ V}',
          netlist: reducedNet,
        },
      ],
    };
  }

  if (modId === 'mod2') {
    const f1: CircuitNetlist = {
      id: 'anim-m2-1',
      title: 'Step 1 · Original Series-Parallel Network',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', x: 100, y: 80 },
        { id: '2', label: 'v_o', x: 310, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 310, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: 24,
          waypoints: [
            { x: 100, y: 80 },
            { x: 100, y: 270 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: 4 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: 6 },
        {
          id: 'r3',
          label: 'R₃',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: 12,
          waypoints: [
            { x: 450, y: 80 },
            { x: 450, y: 270 },
          ],
        },
      ],
    };
    const f2: CircuitNetlist = {
      id: 'anim-m2-2',
      title: 'Step 2 · Combine Parallel R₂ ∥ R₃ = 4 Ω',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', x: 100, y: 80 },
        { id: '2', label: 'v_o', x: 330, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 330, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: 24,
          waypoints: [
            { x: 100, y: 80 },
            { x: 100, y: 270 },
          ],
        },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: 4 },
        {
          id: 'rp',
          label: 'R₂₃ = R₂∥R₃',
          type: 'R',
          fromNode: '2',
          toNode: '0',
          value: 4,
          showVoltageMarkers: true,
          voltageLabel: 'v_o = 12 V',
        },
      ],
    };
    const f3: CircuitNetlist = {
      id: 'anim-m2-3',
      title: 'Step 3 · Total Equivalent Resistance R_eq = 8 Ω',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v₁', x: 120, y: 80 },
        { id: '0', label: 'GND', x: 340, y: 270, isGround: true },
      ],
      branches: [
        {
          id: 'vs',
          label: 'Vs',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: 24,
          waypoints: [
            { x: 120, y: 80 },
            { x: 120, y: 270 },
          ],
        },
        {
          id: 'req',
          label: 'R_eq = R₁+R₂₃',
          type: 'R',
          fromNode: '1',
          toNode: '0',
          value: 8,
          showCurrentArrow: true,
          currentLabel: 'I_s = 3 A',
          waypoints: [
            { x: 340, y: 80 },
            { x: 340, y: 270 },
          ],
        },
      ],
    };
    return {
      title: 'Step-by-Step Series-Parallel Simplification',
      subtitle: 'Watch a 3-resistor divider collapse step by step into a single equivalent loop',
      frames: [
        {
          id: 'm2-f1',
          stepLabel: '1. Original Circuit',
          badge: 'Start',
          caption: 'R₂ (6 Ω) and R₃ (12 Ω) share nodes v_o and GND, so they are in parallel.',
          equationTex: 'R_2 \\parallel R_3 = \\frac{6 \\times 12}{6 + 12} = 4\\,\\Omega',
          netlist: f1,
        },
        {
          id: 'm2-f2',
          stepLabel: '2. Parallel Collapsed',
          badge: 'VDR Ready',
          caption: 'Now R₁ (4 Ω) and R₂₃ (4 Ω) are purely in series! Apply VDR to get v_o = 12 V.',
          equationTex: 'v_o = 24 \\frac{4}{4 + 4} = 12\\text{ V}',
          netlist: f2,
        },
        {
          id: 'm2-f3',
          stepLabel: '3. Series Collapsed',
          badge: 'Final R_eq',
          caption: 'Combine series R₁ + R₂₃ = 8 Ω to find source current I_s = 24 / 8 = 3 A.',
          equationTex: 'R_{\\text{eq}} = 8\\,\\Omega \\implies I_s = \\frac{24}{8} = 3\\text{ A}',
          netlist: f3,
        },
      ],
    };
  }

  if (modId === 'mod3') {
    const scen =
      subjectId === 'nodal-supernode'
        ? 'nodal-supernode-2node'
        : subjectId === 'mesh-supermesh'
          ? 'mesh-2mesh-supermesh'
          : 'nodal-standard';
    const p = generateMod3Problem(scen, false, 2);
    return {
      title:
        subjectId === 'nodal-supernode'
          ? 'Animated Supernode Construction'
          : subjectId === 'mesh-supermesh'
            ? 'Animated Supermesh Construction'
            : 'Animated Nodal Equation Formulation',
      subtitle: 'Follow the textbook sequence from schematic inspection to solved variables',
      frames: [
        {
          id: 'm3-f1',
          stepLabel: '1. Identify Nodes / Loops',
          badge: 'Step 1',
          caption:
            subjectId === 'nodal-supernode'
              ? `Locate the floating voltage source between ${p.requiredLassoIds.join(' and ')} to form a supernode.`
              : subjectId === 'mesh-supermesh'
                ? 'Locate the interior current source shared by Mesh 1 and Mesh 2 to form a supermesh.'
                : 'Select the bottom reference rail as GND (0 V) and label all non-reference node voltages.',
          netlist: p.netlist,
        },
        ...p.equationSteps.map((step, idx) => ({
          id: `m3-eq-${idx}`,
          stepLabel: `${idx + 2}. ${step.title}`,
          badge: `Eq ${idx + 1}`,
          caption: `Canonical equation: ${step.acceptedEquations[0]}`,
          equationTex: step.canonicalTex ?? step.hintTex,
          netlist: p.netlist,
        })),
        {
          id: 'm3-done',
          stepLabel: `${p.equationSteps.length + 2}. Solve System`,
          badge: 'Solved',
          caption: `Solving the linear system yields ${p.targetVars.map((t) => `${t.label} = ${formatCleanNumber(t.value, 2)} ${t.unit}`).join(', ')}.`,
          equationTex: p.targetVars.map((t) => `${t.label} = ${formatCleanNumber(t.value, 2)}\\text{ ${t.unit}}`).join(',\\; '),
          netlist: p.netlist,
        },
      ],
    };
  }

  if (modId === 'mod4' && subjectId === 'superposition') {
    const p = generateMod4Problem('superposition', false, 1);
    const sub1: CircuitNetlist = {
      ...p.netlist,
      id: `${p.netlist.id}-sub1`,
      branches: p.netlist.branches.map((b) =>
        b.id === 'is1' ? { ...b, deactivatedState: 'open' } : b,
      ),
    };
    const sub2: CircuitNetlist = {
      ...p.netlist,
      id: `${p.netlist.id}-sub2`,
      branches: p.netlist.branches.map((b) =>
        b.id === 'vs1' ? { ...b, deactivatedState: 'short' } : b,
      ),
    };
    const vo1 = p.partialResponses?.['vs1'] ?? 0;
    const vo2 = p.partialResponses?.['is1'] ?? 0;
    return {
      title: 'Step-by-Step Superposition Decomposition',
      subtitle: 'Deactivate one independent source at a time while keeping dependent sources active',
      frames: [
        {
          id: 'm4s-1',
          stepLabel: '1. Full Circuit',
          badge: 'Start',
          caption: 'Both Vs₁ and Is₁ act simultaneously on the resistive divider.',
          equationTex: 'v_o = v_o^{(1)} + v_o^{(2)}',
          netlist: p.netlist,
        },
        {
          id: 'm4s-2',
          stepLabel: '2. Vs₁ Alone',
          badge: 'Is₁ → Open',
          caption: `Open current source Is₁ (0 A) and solve partial voltage v_o⁽¹⁾ = ${formatCleanNumber(vo1, 2)} V.`,
          equationTex: `v_o^{(1)} = ${formatCleanNumber(vo1, 2)}\\text{ V}`,
          netlist: sub1,
        },
        {
          id: 'm4s-3',
          stepLabel: '3. Is₁ Alone',
          badge: 'Vs₁ → Short',
          caption: `Short voltage source Vs₁ (0 V) and solve partial voltage v_o⁽²⁾ = ${formatCleanNumber(vo2, 2)} V.`,
          equationTex: `v_o^{(2)} = ${formatCleanNumber(vo2, 2)}\\text{ V}`,
          netlist: sub2,
        },
        {
          id: 'm4s-4',
          stepLabel: '4. Total Sum',
          badge: 'Sum',
          caption: `Add signed partial contributions: v_o = ${formatCleanNumber(vo1, 2)} + ${formatCleanNumber(vo2, 2)} = ${formatCleanNumber(p.totalResponse, 2)} V.`,
          equationTex: `v_o = ${formatCleanNumber(p.totalResponse, 2)}\\text{ V}`,
          netlist: p.netlist,
        },
      ],
    };
  }

  if (modId === 'mod4') {
    const mode = subjectId === 'thevenin-dep' ? 'thevenin-dep' : 'thevenin-indep';
    const p = generateMod4Problem(mode, false, mode === 'thevenin-dep' ? 1 : 2);
    const deactivated: CircuitNetlist = {
      ...p.netlist,
      id: `${p.netlist.id}-deact`,
      branches: p.netlist.branches.map((b) =>
        b.type === 'V'
          ? { ...b, deactivatedState: 'short' }
          : b.type === 'I'
            ? { ...b, deactivatedState: 'open' }
            : b,
      ),
    };
    const equivNet: CircuitNetlist = {
      id: `${p.netlist.id}-eq`,
      title: 'Final 2-Element Thévenin Equivalent',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'v_th', x: 110, y: 80 },
        { id: 'a', label: 'a', x: 330, y: 80, showBadge: true },
        { id: '0', label: 'b (GND)', x: 330, y: 265, isGround: true },
      ],
      branches: [
        {
          id: 'vth',
          label: 'V_Th',
          type: 'V',
          fromNode: '1',
          toNode: '0',
          value: p.voc,
          customValueText: `${formatCleanNumber(p.voc, 2)} V`,
          waypoints: [
            { x: 110, y: 80 },
            { x: 110, y: 265 },
          ],
        },
        {
          id: 'rth',
          label: 'R_Th',
          type: 'R',
          fromNode: '1',
          toNode: 'a',
          value: Math.max(0.01, p.rth),
          customValueText: `${formatCleanNumber(p.rth, 2)} Ω`,
        },
      ],
      portNodes: ['a', '0'],
    };
    return {
      title: 'Step-by-Step Thévenin Simplification',
      subtitle: 'Collapse an entire linear port network into a single V_Th in series with R_Th',
      frames: [
        {
          id: 'm4t-1',
          stepLabel: '1. Open Port V_oc',
          badge: 'Step 1',
          caption: `Leave terminals a–b open and solve port voltage V_oc = ${formatCleanNumber(p.voc, 2)} V.`,
          equationTex: `V_{\\text{Th}} = V_{\\text{oc}} = ${formatCleanNumber(p.voc, 2)}\\text{ V}`,
          netlist: p.netlist,
        },
        {
          id: 'm4t-2',
          stepLabel: '2. Find R_Th',
          badge: 'Step 2',
          caption:
            mode === 'thevenin-dep'
              ? `Zero independent sources ONLY (keep dependent source active!) and measure R_Th = ${formatCleanNumber(p.rth, 2)} Ω.`
              : `Deactivate independent sources (V→Short, I→Open) to find R_Th = ${formatCleanNumber(p.rth, 2)} Ω.`,
          equationTex: `R_{\\text{Th}} = ${formatCleanNumber(p.rth, 2)}\\,\\Omega`,
          netlist: deactivated,
        },
        {
          id: 'm4t-3',
          stepLabel: '3. Thévenin Model',
          badge: 'Collapsed!',
          caption: `Entire Circuit A collapses to V_Th = ${formatCleanNumber(p.voc, 2)} V in series with R_Th = ${formatCleanNumber(p.rth, 2)} Ω.`,
          equationTex: `I_{\\text{sc}} = \\frac{V_{\\text{Th}}}{R_{\\text{Th}}} = ${formatCleanNumber(p.isc, 2)}\\text{ A}`,
          netlist: equivNet,
        },
      ],
    };
  }

  if (modId === 'mod5') {
    const kind = subjectId === 'assign7-multi-storage' ? 'assign7-multi-storage' : 'lc-basic';
    const p = generateMod5InitCondProblem(false, 2, kind);
    return {
      title: 'Step-by-Step Switching Transition (0⁻ → 0⁺ → ∞)',
      subtitle: 'Watch capacitors and inductors morph between steady-state models and continuity sources',
      frames: [
        {
          id: 'm5-1',
          stepLabel: '1. t = 0⁻ (Steady)',
          badge: 'C=Open, L=Short',
          caption: `Before switching, C is open and L is shorted: i_L(0⁻) = ${formatCleanNumber(p.iL0Minus, 2)} A, v_C1(0⁻) = ${formatCleanNumber(p.vC10Minus, 2)} V.`,
          equationTex: `i_L(0^-) = ${formatCleanNumber(p.iL0Minus, 2)}\\text{ A},\\; v_C(0^-) = ${formatCleanNumber(p.vC10Minus, 2)}\\text{ V}`,
          netlist: p.buildNetlistForStage('t0-minus'),
        },
        {
          id: 'm5-2',
          stepLabel: '2. t = 0⁺ (Switch)',
          badge: 'Continuity Held',
          caption: `Switch flips; C holds v_C(0⁺) and L holds i_L(0⁺) so v_L(0⁺) = ${formatCleanNumber(p.vL0Plus, 2)} V and i_C1(0⁺) = ${formatCleanNumber(p.iC10Plus, 2)} A.`,
          equationTex: `v_L(0^+) = ${formatCleanNumber(p.vL0Plus, 2)}\\text{ V},\\; i_C(0^+) = ${formatCleanNumber(p.iC10Plus, 2)}\\text{ A}`,
          netlist: p.buildNetlistForStage('t0-plus'),
        },
        {
          id: 'm5-3',
          stepLabel: '3. t → ∞ (Final)',
          badge: 'New Steady State',
          caption: 'Long after switching, transients decay and L returns to Short while C returns to Open.',
          equationTex: '\\frac{dv_C}{dt} \\to 0, \\quad \\frac{di_L}{dt} \\to 0',
          netlist: p.buildNetlistForStage('t-inf'),
        },
      ],
    };
  }

  if (modId === 'mod6') {
    const kind = subjectId === 'RL' ? 'RL' : 'RC';
    const p = generateMod6TransientProblem(kind, false, 2);
    const isCap = kind === 'RC';
    return {
      title: `Animated First-Order ${kind} Complete Response`,
      subtitle: 'Watch initial continuity, post-switch equilibrium, and time constant τ come together',
      frames: [
        {
          id: 'm6-1',
          stepLabel: '1. t = 0⁻ State',
          badge: 'Initial',
          caption: `Pre-switch steady state yields x(0⁻) = x(0⁺) = ${formatCleanNumber(p.x0Plus, 2)} ${p.unit}.`,
          equationTex: `${isCap ? 'v_C' : 'i_L'}(0^+) = ${formatCleanNumber(p.x0Plus, 2)}\\text{ ${p.unit}}`,
          netlist: p.buildNetlistForStage('t0-minus'),
        },
        {
          id: 'm6-2',
          stepLabel: '2. t = 0⁺ Switch',
          badge: 'Post-Switch R_Th',
          caption: `Looking into the storage terminals for t > 0 gives R_Th = ${formatCleanNumber(p.rTh, 2)} Ω and τ = ${formatCleanNumber(p.tau, 3)} s.`,
          equationTex: isCap
            ? `\\tau = R_{\\text{Th}} C = ${formatCleanNumber(p.tau, 3)}\\text{ s}`
            : `\\tau = \\frac{L}{R_{\\text{Th}}} = ${formatCleanNumber(p.tau, 3)}\\text{ s}`,
          netlist: p.buildNetlistForStage('t0-plus'),
        },
        {
          id: 'm6-3',
          stepLabel: '3. t → ∞ Target',
          badge: 'Complete Curve',
          caption: `Final steady state is x(∞) = ${formatCleanNumber(p.xInf, 2)} ${p.unit}, completing the exponential response.`,
          equationTex: `x(t) = ${formatCleanNumber(p.xInf, 2)} + (${formatCleanNumber(p.x0Plus - p.xInf, 2)})e^{-t/${formatCleanNumber(p.tau, 2)}}`,
          netlist: p.buildNetlistForStage('t-inf'),
        },
      ],
    };
  }

  if (modId === 'mod7' && subjectId === 'damping') {
    return {
      title: 'Step-by-Step Second-Order Damping Regimes',
      subtitle: 'See how changing equivalent damping α relative to ω₀ reshapes the natural response',
      frames: [
        {
          id: 'm7d-1',
          stepLabel: '1. Find R_eq, L, C',
          badge: 'Source-Free',
          caption: 'Zero independent sources and reduce the resistor network to R_eq seen by L and C.',
          equationTex: '\\omega_0 = \\frac{1}{\\sqrt{L_{\\text{eq}}C_{\\text{eq}}}}',
          visualKind: 'damping-compare',
          visualStep: 0,
        },
        {
          id: 'm7d-2',
          stepLabel: '2. Overdamped (α > ω₀)',
          badge: 'Real Roots',
          caption: 'Heavy damping yields two distinct negative real roots s₁, s₂ and a slow non-oscillating decay.',
          equationTex: '\\alpha > \\omega_0 \\implies x(t) = A_1 e^{s_1 t} + A_2 e^{s_2 t}',
          visualKind: 'damping-compare',
          visualStep: 1,
        },
        {
          id: 'm7d-3',
          stepLabel: '3. Critical (α = ω₀)',
          badge: 'Fastest Non-Osc.',
          caption: 'Boundary case α = ω₀ settles back to zero as fast as possible without overshooting.',
          equationTex: '\\alpha = \\omega_0 \\implies x(t) = (A_1 + A_2 t)e^{-\\alpha t}',
          visualKind: 'damping-compare',
          visualStep: 2,
        },
        {
          id: 'm7d-4',
          stepLabel: '4. Underdamped (α < ω₀)',
          badge: 'Ringing',
          caption: 'Light damping yields complex roots −α ± jω_d, producing exponentially damped oscillation.',
          equationTex: '\\alpha < \\omega_0 \\implies \\omega_d = \\sqrt{\\omega_0^2 - \\alpha^2}',
          visualKind: 'damping-compare',
          visualStep: 3,
        },
      ],
    };
  }

  if (modId === 'mod7') {
    const p = generateMod7RLCSinusoidProblem(false, 2);
    return {
      title: 'Step-by-Step Phasor-Domain Conversion',
      subtitle: 'Transform time-domain sinusoids and reactive L/C elements into algebraic complex impedances',
      frames: [
        {
          id: 'm7p-1',
          stepLabel: '1. Cosine Phasor',
          badge: `ω = ${p.omega} rad/s`,
          caption: `Convert source waveform to cosine phasor V_s = ${p.sourceMag}∠${p.sourcePhasorAngleDeg}° V.`,
          equationTex: `\\mathbf{V}_s = ${p.sourceMag}\\angle ${p.sourcePhasorAngleDeg}^\\circ\\text{ V}`,
          netlist: p.netlist,
        },
        {
          id: 'm7p-2',
          stepLabel: '2. Impedances Z(jω)',
          badge: 'jωL & 1/jωC',
          caption: `Replace L with Z_L = j${formatCleanNumber(p.zL, 2)} Ω and C with Z_C = −j${formatCleanNumber(Math.abs(p.zC), 2)} Ω.`,
          equationTex: `Z_L = j${formatCleanNumber(p.zL, 2)}\\,\\Omega, \\quad Z_C = -j${formatCleanNumber(Math.abs(p.zC), 2)}\\,\\Omega`,
          netlist: p.netlist,
        },
        {
          id: 'm7p-3',
          stepLabel: '3. Solve V_o Phasor',
          badge: 'Output Phasor',
          caption: `Complex divider / nodal equations yield V_o = ${p.targetVoMag.toFixed(2)}∠${p.targetVoDeg.toFixed(1)}° V.`,
          equationTex: `\\mathbf{V}_o = ${p.targetVoMag.toFixed(2)}\\angle ${p.targetVoDeg.toFixed(1)}^\\circ\\text{ V}`,
          netlist: p.netlist,
        },
      ],
    };
  }

  // mod8
  return {
    title: 'Step-by-Step Power Triangle & PF Correction',
    subtitle: 'Visualize how parallel capacitance cancels lagging reactive power Q_lag to achieve unity PF',
    frames: [
      {
        id: 'm8-1',
        stepLabel: '1. Lagging Load S',
        badge: 'Lagging PF',
        caption: 'Inductive load absorbs real power P = 400 W and positive reactive power +Q_lag = +300 var ⇒ |S| = 500 VA, PF = 0.80.',
        equationTex: '\\mathbf{S} = 400 + j300\\text{ VA}, \\quad \\text{PF} = \\frac{400}{500} = 0.80',
        visualKind: 'power-triangle',
        visualStep: 0,
      },
      {
        id: 'm8-2',
        stepLabel: '2. Inject Capacitor Q_C',
        badge: 'Parallel C_corr',
        caption: 'Connect capacitor C_corr across source to inject Q_C = −½ ω C_corr V_m² = −300 var downward.',
        equationTex: 'Q_C = -Q_{\\text{lag}} = -300\\text{ var}',
        visualKind: 'power-triangle',
        visualStep: 1,
      },
      {
        id: 'm8-3',
        stepLabel: '3. Unity Power Factor',
        badge: 'PF = 1.00',
        caption: 'Total reactive power drops to Q_net = 0 var, reducing apparent power from 500 VA to 400 VA and lowering line current!',
        equationTex: '\\mathbf{S}_{\\text{new}} = 400 + j0\\text{ VA} \\implies \\text{PF} = 1.00',
        visualKind: 'power-triangle',
        visualStep: 2,
      },
    ],
  };
}

export function generateGuidedLessonExercise(
  modId: ModuleId,
  subjectId: string,
  variantSeed = 0,
): GuidedLessonExercise {
  const seed = Math.abs(Math.round(variantSeed));

  if (modId === 'mod1' && subjectId === 'psc') {
    const p = generateMod1PSCProblem((seed % 2 === 0 ? 2 : 1) as 1 | 2);
    return {
      id: `guide-m1-psc-${seed}`,
      title: 'Guided Exercise · Passive Sign Convention Check',
      subtitle: 'Step through terminal inspection, signed values, and power classification (zero penalty)',
      overview:
        'Follow these three short prompts using the schematic below. Incorrect tries never cost a heart.',
      baseNetlist: p.netlist,
      steps: [
        {
          kind: 'choice',
          id: 's1',
          title: 'Step 1 · Terminal Orientation Check',
          prompt: `Look at ${p.targetBranchLabel ?? 'the target element'}: which voltage terminal does the current arrow enter?`,
          options: [
            { id: 'plus', label: 'Current arrow enters the + terminal (use +vi)' },
            { id: 'minus', label: 'Current arrow enters the − terminal (use −vi)' },
          ],
          correctOptionId: p.arrowEntersPositive ? 'plus' : 'minus',
          hint: 'Trace the arrow head on the wire relative to the red (+) and blue (−) signs.',
          explanation: p.arrowEntersPositive
            ? 'The current arrow enters the + terminal, adhering to Passive Sign Convention: p_abs = +v·i.'
            : 'The current arrow enters the − terminal (leaves +), so p_abs = −v·i.',
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Compute Absorbed Power p_abs',
          prompt: `Given v = ${p.vVal} V and i = ${p.iVal} A, calculate p_abs using your sign formula from Step 1.`,
          unit: 'W',
          expected: p.absorbedPower,
          hint: 'Apply Passive Sign Convention: p_abs = +v·i if the current arrow enters +, or −v·i if it enters −.',
          explanation: `p_abs = ${p.arrowEntersPositive ? '+' : '−'}(${p.vVal})(${p.iVal}) = ${p.absorbedPower} W.`,
        },
        {
          kind: 'choice',
          id: 's3',
          title: 'Step 3 · Classify Energy Flow',
          prompt: `Since p_abs = ${p.absorbedPower} W, is this element absorbing or delivering power?`,
          options: [
            { id: 'abs', label: 'Absorbing power (p_abs > 0)' },
            { id: 'del', label: 'Delivering power (p_abs < 0)' },
          ],
          correctOptionId: p.isAbsorbing ? 'abs' : 'del',
          hint: 'Positive absorbed power means energy enters the element; negative absorbed power means energy exits.',
          explanation: `Because p_abs = ${p.absorbedPower} W ${p.isAbsorbing ? '> 0' : '< 0'}, the element is ${p.isAbsorbing ? 'absorbing' : 'delivering'} power.`,
        },
      ],
    };
  }

  if (modId === 'mod1' && subjectId === 'tellegen') {
    const p = generateMod1TellegenProblem(false, 1);
    const b0 = p.branchSummaries[0];
    const restSum = p.branchSummaries.slice(1).reduce((s, b) => s + b.absorbedP, 0);
    return {
      id: `guide-m1-tel-${seed}`,
      title: 'Guided Exercise · Tellegen Balance Check',
      subtitle: 'Verify node voltage, absorbed power, and ∑p = 0 across the loop',
      overview: 'Work out one branch and use conservation of energy to confirm the rest.',
      baseNetlist: p.netlist,
      steps: [
        ...(p.intermediatePrompts[0]
          ? [
              {
                kind: 'numeric' as const,
                id: 's1',
                title: `Step 1 · Solve ${p.intermediatePrompts[0].label}`,
                prompt: `Determine node voltage ${p.intermediatePrompts[0].label} with GND = 0 V.`,
                unit: p.intermediatePrompts[0].unit,
                expected: p.intermediatePrompts[0].expected,
                hint: 'Trace from reference ground across the source or voltage divider.',
                explanation: `${p.intermediatePrompts[0].label} = ${formatCleanNumber(p.intermediatePrompts[0].expected, 2)} ${p.intermediatePrompts[0].unit}.`,
              },
            ]
          : []),
        {
          kind: 'numeric',
          id: 's2',
          title: `Step 2 · Absorbed Power in ${b0.label}`,
          prompt: `Compute p_abs for ${b0.label} (remember PSC!).`,
          unit: 'W',
          expected: b0.absorbedP,
          hint: 'Read the voltage across and current through the branch, then apply p_abs = ±v·i using PSC.',
          explanation: `p_abs(${b0.label}) = ${b0.absorbedP} W.`,
        },
        {
          kind: 'numeric',
          id: 's3',
          title: 'Step 3 · Remaining Network Sum by Tellegen’s Theorem',
          prompt: `Without computing individual resistors, what must the sum of absorbed powers of ALL remaining branches equal?`,
          unit: 'W',
          expected: -b0.absorbedP,
          hint: 'By Tellegen’s theorem, p_first + ∑p_rest = 0.',
          explanation: `∑p_rest = −(${b0.absorbedP}) = ${roundClean(restSum, 2)} W, guaranteeing ∑p_total = 0 W.`,
        },
      ],
    };
  }

  if (modId === 'mod1' && subjectId === 'rates') {
    const slope = [3, 4, 5][seed % 3];
    const dt = 4;
    const dq = slope * dt;
    const v = [6, 8, 10][seed % 3];
    return {
      id: `guide-m1-rate-${seed}`,
      title: 'Guided Exercise · Charge, Current & Energy',
      subtitle: 'Connect q(t), constant current i = dq/dt, and transferred energy Δw = v·Δq',
      overview: `Suppose charge increases linearly as q(t) = ${slope}t + 2 mC across an element held at v = ${v} V.`,
      steps: [
        {
          kind: 'numeric',
          id: 's1',
          title: 'Step 1 · Instantaneous Current i = dq/dt',
          prompt: `Differentiate q(t) = ${slope}t + 2 mC to find current i.`,
          unit: 'mA',
          expected: slope,
          hint: 'd/dt(a·t + b) = a; mC/s equals mA.',
          explanation: `i = dq/dt = ${slope} mA.`,
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Net Charge Over Δt = 4 s',
          prompt: `How much charge Δq passes from t = 0 to t = ${dt} s?`,
          unit: 'mC',
          expected: dq,
          hint: 'Integrate constant current over the time interval: Δq = q(t₂) − q(t₁) = i · Δt.',
          explanation: `Δq = ${slope} mA × ${dt} s = ${dq} mC.`,
        },
        {
          kind: 'numeric',
          id: 's3',
          title: 'Step 3 · Energy Transferred at v = ' + v + ' V',
          prompt: `Compute energy Δw = v · Δq delivered across the ${v} V terminal.`,
          unit: 'mJ',
          expected: dq * v,
          hint: 'Multiply V × mC to get mJ directly.',
          explanation: `Δw = (${v} V)(${dq} mC) = ${dq * v} mJ.`,
        },
      ],
    };
  }

  if (modId === 'mod2' && subjectId === 'metering') {
    const p = buildMod2MeteringNetlist({
      mode: 'voltmeter',
      Vs: 12,
      R1: 10000,
      R2: 10000,
      R3: 5000,
      R4: 15000,
      meterR: 40000,
      tier: 1,
    });
    return {
      id: `guide-m2-meter-${seed}`,
      title: 'Guided Exercise · Practical Voltmeter Loading',
      subtitle: 'Compare ideal vs. loaded readings step by step',
      overview: 'A 40 kΩ voltmeter measures across R₂ = 10 kΩ in a 12 V divider (R₁ = 10 kΩ).',
      baseNetlist: p.netlist,
      steps: [
        {
          kind: 'numeric',
          id: 's1',
          title: 'Step 1 · Ideal Unloaded Reading',
          prompt: 'If the voltmeter drew zero current (R_v = ∞), what voltage would appear across R₂?',
          unit: 'V',
          expected: p.idealReading,
          hint: 'Apply the Voltage Divider Rule: v_out = V_s · R_target / (R_series + R_target).',
          explanation: `V_ideal = ${p.idealReading.toFixed(2)} V.`,
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Parallel Combination R₂ || R_v',
          prompt: 'Combine R₂ = 10 kΩ in parallel with R_v = 40 kΩ (in kΩ).',
          unit: 'kΩ',
          expected: 8,
          hint: 'Combine two parallel resistors using R_eq = (R_a · R_b) / (R_a + R_b).',
          explanation: 'R_eff = (10 × 40) / 50 = 8 kΩ.',
        },
        {
          kind: 'numeric',
          id: 's3',
          title: 'Step 3 · Actual Loaded Reading',
          prompt: 'Now apply VDR with R₁ = 10 kΩ and R_eff = 8 kΩ to find the loaded voltmeter reading.',
          unit: 'V',
          expected: p.actualReading,
          hint: 'Re-apply the Voltage Divider Rule using the loaded parallel resistance.',
          explanation: `V_loaded = 12 × 8 / 18 = ${p.actualReading.toFixed(3)} V (${p.percentError.toFixed(1)}% low due to loading).`,
        },
      ],
    };
  }

  if (modId === 'mod2') {
    const Vs = [18, 24, 30][seed % 3];
    const R1 = 4;
    const R2 = 6;
    const R3 = 12;
    const netOrig: CircuitNetlist = {
      id: `guide-m2-orig-${seed}`,
      title: 'Original 3-Resistor Network',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 100, y: 80 },
        { id: '2', label: 'v_o', x: 310, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 310, y: 270, isGround: true },
      ],
      branches: [
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '0', value: Vs, waypoints: [{ x: 100, y: 80 }, { x: 100, y: 270 }] },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'r2', label: 'R₂', type: 'R', fromNode: '2', toNode: '0', value: R2 },
        { id: 'r3', label: 'R₃', type: 'R', fromNode: '2', toNode: '0', value: R3, waypoints: [{ x: 440, y: 80 }, { x: 440, y: 270 }] },
      ],
    };
    const netReduced: CircuitNetlist = {
      id: `guide-m2-red-${seed}`,
      title: 'Simplified Divider (R₂₃ = R₂ ∥ R₃ = 4 Ω)',
      mode: 'dc',
      nodes: [
        { id: '1', label: 'a', x: 110, y: 80 },
        { id: '2', label: 'v_o', x: 330, y: 80, showBadge: true },
        { id: '0', label: 'GND', x: 330, y: 270, isGround: true },
      ],
      branches: [
        { id: 'vs', label: 'Vs', type: 'V', fromNode: '1', toNode: '0', value: Vs, waypoints: [{ x: 110, y: 80 }, { x: 110, y: 270 }] },
        { id: 'r1', label: 'R₁', type: 'R', fromNode: '1', toNode: '2', value: R1 },
        { id: 'r23', label: 'R₂₃', type: 'R', fromNode: '2', toNode: '0', value: 4, showVoltageMarkers: true, voltageLabel: 'v_o' },
      ],
    };
    return {
      id: `guide-m2-circ-${seed}`,
      title: 'Guided Exercise · Simplify & Divide',
      subtitle: 'Reduce parallel branches first, then apply VDR to solve v_o',
      overview: `Simplify the ${Vs} V resistive network step by step to find node voltage v_o.`,
      baseNetlist: netOrig,
      steps: [
        {
          kind: 'choice',
          id: 's1',
          title: 'Step 1 · Spot the First Simplification',
          prompt: 'Which two resistors share both endpoints and can be combined immediately?',
          options: [
            { id: 'r1r2', label: 'R₁ and R₂ are in series' },
            { id: 'r2r3', label: 'R₂ (6 Ω) and R₃ (12 Ω) are in parallel' },
          ],
          correctOptionId: 'r2r3',
          hint: 'Check which resistors share both node v_o and GND.',
          explanation: 'R₁ cannot be in series with R₂ alone because current splits into R₃. R₂ and R₃ share both v_o and GND, so they are in parallel.',
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Compute Parallel R₂₃ = R₂ ∥ R₃',
          prompt: 'Combine R₂ = 6 Ω and R₃ = 12 Ω in parallel.',
          unit: 'Ω',
          expected: 4,
          stageNetlist: netReduced,
          hint: 'Combine two parallel resistors using R_parallel = (R_a · R_b) / (R_a + R_b).',
          explanation: '6 || 12 = 72 / 18 = 4 Ω, simplifying the circuit to a clean 2-resistor divider!',
        },
        {
          kind: 'numeric',
          id: 's3',
          title: 'Step 3 · Solve Output Voltage v_o via VDR',
          prompt: `Using the simplified divider (Vs = ${Vs} V, R₁ = 4 Ω, R₂₃ = 4 Ω), solve v_o.`,
          unit: 'V',
          expected: Vs / 2,
          hint: 'Apply the Voltage Divider Rule: v_out = V_s · R_parallel / (R_series + R_parallel).',
          explanation: `v_o = ${Vs} × (4 / 8) = ${Vs / 2} V.`,
        },
      ],
    };
  }

  if (modId === 'mod3') {
    const scen =
      subjectId === 'nodal-supernode'
        ? 'nodal-supernode-2node'
        : subjectId === 'mesh-supermesh'
          ? 'mesh-2mesh-supermesh'
          : 'nodal-standard';
    const p = generateMod3Problem(scen, false, 1);
    const firstTarget = p.targetVars[0];
    return {
      id: `guide-m3-${subjectId}-${seed}`,
      title: `Guided Exercise · ${subjectId === 'mesh-supermesh' ? 'Supermesh KVL' : subjectId === 'nodal-supernode' ? 'Supernode KCL' : 'Nodal KCL'}`,
      subtitle: 'Identify structure, verify constraint signs, and check the primary variable',
      overview: 'Walk through the systematic setup before jumping into the linear equations.',
      baseNetlist: p.netlist,
      steps: [
        {
          kind: 'choice',
          id: 's1',
          title: 'Step 1 · Method & Topology Check',
          prompt:
            subjectId === 'nodal-supernode'
              ? 'Why do we enclose the floating voltage source inside a supernode?'
              : subjectId === 'mesh-supermesh'
                ? 'Why must we route around the interior current source as a supermesh?'
                : 'In standard nodal analysis, what signs belong on currents LEAVING a node?',
          options:
            subjectId === 'nodal-supernode'
              ? [
                  { id: 'ok', label: 'Current through an ideal voltage source cannot be written via Ohm’s Law' },
                  { id: 'bad', label: 'Because floating voltage sources have zero voltage across them' },
                ]
              : subjectId === 'mesh-supermesh'
                ? [
                    { id: 'ok', label: 'Voltage across an ideal current source is unknown, so avoid it in KVL' },
                    { id: 'bad', label: 'Because current sources always carry zero current' },
                  ]
                : [
                    { id: 'ok', label: 'Write ∑i_leaving = 0 so (v_node − v_neighbor)/R enters positively' },
                    { id: 'bad', label: 'Ignore ground and assign arbitrary unknown resistance currents' },
                  ],
          correctOptionId: 'ok',
          hint: 'Recall the constitutive limitation of ideal sources when writing KCL/KVL.',
          explanation: 'Ideal voltage sources constrain voltage (arbitrary current); ideal current sources constrain current (arbitrary voltage).',
        },
        {
          kind: 'numeric',
          id: 's2',
          title: `Step 2 · Solve ${firstTarget.label}`,
          prompt: `Formulate the KCL/KVL equations from the schematic and solve for ${firstTarget.label}.`,
          unit: firstTarget.unit,
          expected: firstTarget.value,
          hint: 'Write the KCL/KVL constraint equations from the schematic, then solve the linear system for the target variable.',
          explanation: `${firstTarget.label} = ${formatCleanNumber(firstTarget.value, 3)} ${firstTarget.unit}.`,
        },
      ],
    };
  }

  if (modId === 'mod4' && subjectId === 'superposition') {
    const p = generateMod4Problem('superposition', false, 1);
    const vo1 = p.partialResponses?.['vs1'] ?? 0;
    const vo2 = p.partialResponses?.['is1'] ?? 0;
    const sub1: CircuitNetlist = {
      ...p.netlist,
      id: `${p.netlist.id}-g1`,
      branches: p.netlist.branches.map((b) =>
        b.id === 'is1' ? { ...b, deactivatedState: 'open' } : b,
      ),
    };
    const sub2: CircuitNetlist = {
      ...p.netlist,
      id: `${p.netlist.id}-g2`,
      branches: p.netlist.branches.map((b) =>
        b.id === 'vs1' ? { ...b, deactivatedState: 'short' } : b,
      ),
    };
    return {
      id: `guide-m4-sp-${seed}`,
      title: 'Guided Exercise · Step-by-Step Superposition',
      subtitle: 'Zero one source at a time and observe each simplified sub-circuit',
      overview: 'Solve each partial contribution separately and add them algebraically.',
      baseNetlist: p.netlist,
      steps: [
        {
          kind: 'choice',
          id: 's1',
          title: 'Step 1 · Deactivate Independent Sources Properly',
          prompt: 'When keeping Vs₁ active and zeroing Is₁, how is Is₁ replaced?',
          options: [
            { id: 'open', label: 'Open Circuit (i = 0 A)' },
            { id: 'short', label: 'Short Circuit (v = 0 V)' },
          ],
          correctOptionId: 'open',
          hint: 'Zero current means no charge can pass through that branch.',
          explanation: 'Zeroing an independent current source sets i = 0 A, which is an Open Circuit.',
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Partial Response v_o⁽¹⁾ (Vs₁ Only)',
          prompt: 'With Is₁ opened (see sub-circuit below), compute v_o⁽¹⁾.',
          unit: 'V',
          expected: vo1,
          stageNetlist: sub1,
          hint: 'With the current source opened, apply the Voltage Divider Rule to the active resistive path.',
          explanation: `v_o⁽¹⁾ = ${formatCleanNumber(vo1, 3)} V.`,
        },
        {
          kind: 'numeric',
          id: 's3',
          title: 'Step 3 · Partial Response v_o⁽²⁾ (Is₁ Only)',
          prompt: 'Now short Vs₁ and keep Is₁ active (see sub-circuit below) to find v_o⁽²⁾.',
          unit: 'V',
          expected: vo2,
          stageNetlist: sub2,
          hint: 'With the voltage source shorted, combine parallel resistances and apply Ohm’s Law.',
          explanation: `v_o⁽²⁾ = ${formatCleanNumber(vo2, 3)} V, so total v_o = ${formatCleanNumber(p.totalResponse, 3)} V.`,
        },
      ],
    };
  }

  if (modId === 'mod4') {
    const mode = subjectId === 'thevenin-dep' ? 'thevenin-dep' : 'thevenin-indep';
    const p = generateMod4Problem(mode, false, 1);
    const deactivated: CircuitNetlist = {
      ...p.netlist,
      id: `${p.netlist.id}-gd`,
      branches: p.netlist.branches.map((b) =>
        b.type === 'V'
          ? { ...b, deactivatedState: 'short' }
          : b.type === 'I'
            ? { ...b, deactivatedState: 'open' }
            : b,
      ),
    };
    return {
      id: `guide-m4-th-${seed}`,
      title: `Guided Exercise · ${mode === 'thevenin-dep' ? 'Dependent Test-Source Thévenin' : 'Thévenin Equivalent & Max Power'}`,
      subtitle: 'Determine V_oc, R_Th, and short-circuit/max-power values without losing lives',
      overview: 'Separate the calculation cleanly into V_oc and R_Th.',
      baseNetlist: p.netlist,
      steps: [
        {
          kind: 'numeric',
          id: 's1',
          title: 'Step 1 · Open-Circuit Voltage V_oc',
          prompt: 'With port a–b open, calculate open-circuit voltage V_oc = V_a − V_b.',
          unit: 'V',
          expected: p.voc,
          hint: 'Zero current leaves open terminals a–b.',
          explanation: `V_oc = ${formatCleanNumber(p.voc, 3)} V.`,
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Thévenin Resistance R_Th',
          prompt:
            mode === 'thevenin-dep'
              ? 'With independent sources zeroed and the dependent source kept ACTIVE, find R_Th = v_test / i_test.'
              : 'Look into port a–b of the deactivated circuit (below) and combine resistors to find R_Th.',
          unit: 'Ω',
          expected: p.rth,
          stageNetlist: deactivated,
          hint:
            mode === 'thevenin-dep'
              ? 'Apply a 1 V test source at port a–b and solve for i_test entering terminal a.'
              : 'Combine series/parallel branches across port a–b with V→Short and I→Open.',
          explanation: `R_Th = ${formatCleanNumber(p.rth, 3)} Ω.`,
        },
        {
          kind: 'numeric',
          id: 's3',
          title: p.pMax !== null ? 'Step 3 · Maximum Deliverable Power P_max' : 'Step 3 · Short-Circuit Current I_sc',
          prompt:
            p.pMax !== null
              ? 'Compute maximum power delivered to a matched load R_L = R_Th.'
              : 'Compute short-circuit current I_sc = V_oc / R_Th.',
          unit: p.pMax !== null ? 'W' : 'A',
          expected: p.pMax !== null ? p.pMax : p.isc,
          hint: p.pMax !== null ? 'P_max = V_oc² / (4 · R_Th).' : 'I_sc = V_oc / R_Th.',
          explanation:
            p.pMax !== null
              ? `P_max = (${formatCleanNumber(p.voc, 2)})² / (4 · ${formatCleanNumber(p.rth, 2)}) = ${formatCleanNumber(p.pMax, 3)} W.`
              : `I_sc = ${formatCleanNumber(p.isc, 3)} A.`,
        },
      ],
    };
  }

  if (modId === 'mod5') {
    const kind = subjectId === 'assign7-multi-storage' ? 'assign7-multi-storage' : 'lc-basic';
    const p = generateMod5InitCondProblem(false, 1, kind);
    return {
      id: `guide-m5-${seed}`,
      title: 'Guided Exercise · Continuity Across Switching',
      subtitle: 'Follow t = 0⁻ steady state into t = 0⁺ post-switch continuity',
      overview: 'Inspect how C and L change roles between steady state and the switching instant.',
      baseNetlist: p.buildNetlistForStage('t0-minus'),
      steps: [
        {
          kind: 'choice',
          id: 's1',
          title: 'Step 1 · Pre-Switch Steady-State Model (t = 0⁻)',
          prompt: 'In DC steady state before the switch moves, how do we model L and C?',
          options: [
            { id: 'ok', label: 'L → Short Circuit (0 V), C → Open Circuit (0 A)' },
            { id: 'bad', label: 'L → Open Circuit, C → Short Circuit' },
          ],
          correctOptionId: 'ok',
          hint: 'Under constant DC, d/dt = 0 in v_L = L di/dt and i_C = C dv/dt.',
          explanation: 'In DC steady state, v_L = 0 (Short) and i_C = 0 (Open).',
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Pre-Switch Inductor Current i_L(0⁻)',
          prompt: 'Using the t = 0⁻ DC steady-state schematic, solve i_L(0⁻).',
          unit: 'A',
          expected: p.iL0Minus,
          stageNetlist: p.buildNetlistForStage('t0-minus'),
          hint: 'Replace L by a short and C by an open, then apply Ohm’s Law / KCL.',
          explanation: `i_L(0⁻) = i_L(0⁺) = ${formatCleanNumber(p.iL0Minus, 3)} A.`,
        },
        {
          kind: 'numeric',
          id: 's3',
          title: 'Step 3 · Post-Switch Jump Voltage v_L(0⁺)',
          prompt: 'Now look at the t = 0⁺ circuit (with held continuity sources) and solve v_L(0⁺).',
          unit: 'V',
          expected: p.vL0Plus,
          stageNetlist: p.buildNetlistForStage('t0-plus'),
          hint: 'Apply KVL/KCL using the held v_C(0⁺) voltage source and i_L(0⁺) current source.',
          explanation: `v_L(0⁺) = ${formatCleanNumber(p.vL0Plus, 3)} V.`,
        },
      ],
    };
  }

  if (modId === 'mod6') {
    const kind = subjectId === 'RL' ? 'RL' : 'RC';
    const p = generateMod6TransientProblem(kind, false, 1);
    const isCap = kind === 'RC';
    return {
      id: `guide-m6-${kind}-${seed}`,
      title: `Guided Exercise · ${kind} Complete Response`,
      subtitle: 'Find x(0⁺), x(∞), post-switch R_Th, and τ step by step',
      overview: `Determine the complete exponential trajectory for ${p.varName}.`,
      baseNetlist: p.buildNetlistForStage('t0-minus'),
      steps: [
        {
          kind: 'numeric',
          id: 's1',
          title: `Step 1 · Initial Continuity ${isCap ? 'v_C(0⁺)' : 'i_L(0⁺)'}`,
          prompt: `Solve the pre-switch (t = 0⁻) schematic for ${isCap ? 'v_C(0⁻) = v_C(0⁺)' : 'i_L(0⁻) = i_L(0⁺)'}.`,
          unit: p.unit,
          expected: p.x0Plus,
          stageNetlist: p.buildNetlistForStage('t0-minus'),
          hint: isCap ? 'C is open before switching.' : 'L is shorted before switching.',
          explanation: `${isCap ? 'v_C' : 'i_L'}(0⁺) = ${formatCleanNumber(p.x0Plus, 3)} ${p.unit}.`,
        },
        {
          kind: 'numeric',
          id: 's2',
          title: `Step 2 · Final Equilibrium ${isCap ? 'v_C(∞)' : 'i_L(∞)'}`,
          prompt: `Solve the post-switch t → ∞ schematic for ${isCap ? 'v_C(∞)' : 'i_L(∞)'}.`,
          unit: p.unit,
          expected: p.xInf,
          stageNetlist: p.buildNetlistForStage('t-inf'),
          hint: 'Wait until all transients settle in the post-switch circuit.',
          explanation: `${isCap ? 'v_C' : 'i_L'}(∞) = ${formatCleanNumber(p.xInf, 3)} ${p.unit}.`,
        },
        {
          kind: 'numeric',
          id: 's3',
          title: 'Step 3 · Post-Switch Time Constant τ',
          prompt: `With post-switch R_Th = ${formatCleanNumber(p.rTh, 2)} Ω and ${p.storageDisplay}, calculate τ.`,
          unit: 's',
          expected: p.tau,
          hint: isCap ? 'Use τ = R_Th · C.' : 'Use τ = L / R_Th.',
          explanation: `τ = ${formatCleanNumber(p.tau, 3)} s.`,
        },
      ],
    };
  }

  if (modId === 'mod7' && subjectId === 'damping') {
    const p = generateMod7DampingProblem(1);
    return {
      id: `guide-m7-damp-${seed}`,
      title: 'Guided Exercise · Second-Order Damping Classification',
      subtitle: 'Calculate α and ω₀ to classify the natural response',
      overview: p.promptNote,
      baseNetlist: p.netlist,
      steps: [
        {
          kind: 'numeric',
          id: 's1',
          title: 'Step 1 · Compute Damping Factor α',
          prompt: `Compute α for this ${p.topology} RLC circuit (R_eq = ${formatCleanNumber(p.rEq, 2)} Ω, L = ${p.lEq} H, C = ${p.cEq} F).`,
          unit: 'Np/s',
          expected: p.alpha,
          hint: p.topology === 'series' ? 'α = R / (2L).' : 'α = 1 / (2RC).',
          explanation: `α = ${formatCleanNumber(p.alpha, 3)} Np/s.`,
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Compute Resonant Frequency ω₀',
          prompt: 'Calculate the undamped resonant frequency ω₀ = 1 / √(L C).',
          unit: 'rad/s',
          expected: p.omega0,
          hint: 'Compute 1 / Math.sqrt(L * C).',
          explanation: `ω₀ = ${formatCleanNumber(p.omega0, 3)} rad/s.`,
        },
        {
          kind: 'choice',
          id: 's3',
          title: 'Step 3 · Classify Damping Regime',
          prompt: `Compare α = ${formatCleanNumber(p.alpha, 2)} and ω₀ = ${formatCleanNumber(p.omega0, 2)}: which regime applies?`,
          options: [
            { id: 'overdamped', label: 'Overdamped (α > ω₀)' },
            { id: 'critically', label: 'Critically Damped (α = ω₀)' },
            { id: 'underdamped', label: 'Underdamped (α < ω₀)' },
          ],
          correctOptionId: p.regime,
          hint: 'Check whether α is greater than, equal to, or less than ω₀.',
          explanation: `Since α (${formatCleanNumber(p.alpha, 2)}) vs ω₀ (${formatCleanNumber(p.omega0, 2)}), the circuit is ${p.regime}.`,
        },
      ],
    };
  }

  if (modId === 'mod7') {
    const p = generateMod7RLCSinusoidProblem(false, 2);
    return {
      id: `guide-m7-phasor-${seed}`,
      title: 'Guided Exercise · AC Impedance & Phasor Output',
      subtitle: 'Convert sine/cosine sources, find X_L, and solve output phasor |V_o|',
      overview: `Operating angular frequency is ω = ${p.omega} rad/s.`,
      baseNetlist: p.netlist,
      steps: [
        {
          kind: 'numeric',
          id: 's1',
          title: 'Step 1 · Cosine-Reference Source Angle',
          prompt: `Express source ${p.sourceMag}${p.sourceFunc}(${p.omega}t${p.sourceTimeAngleDeg >= 0 ? `+${p.sourceTimeAngleDeg}` : p.sourceTimeAngleDeg}°) as a cosine phasor angle in degrees.`,
          unit: '°',
          expected: p.sourcePhasorAngleDeg,
          isAngle: true,
          hint: 'Use sin(ωt + θ) = cos(ωt + θ − 90°) for sine sources; cosine sources keep their phase angle.',
          explanation: `Source phasor is ${p.sourceMag}∠${p.sourcePhasorAngleDeg}° V.`,
        },
        {
          kind: 'numeric',
          id: 's2',
          title: 'Step 2 · Inductive Reactance X_L = ωL',
          prompt: 'Compute inductive reactance X_L = ωL in Ohms.',
          unit: 'Ω',
          expected: p.zL,
          hint: 'Multiply ω × L (remember mH = 10⁻³ H).',
          explanation: `X_L = ${formatCleanNumber(p.zL, 2)} Ω (so Z_L = j${formatCleanNumber(p.zL, 2)} Ω).`,
        },
        {
          kind: 'numeric',
          id: 's3',
          title: 'Step 3 · Output Voltage Magnitude |V_o|',
          prompt: 'Solve the phasor circuit for output voltage magnitude |V_o|.',
          unit: 'V',
          expected: p.targetVoMag,
          hint: 'Use complex VDR or nodal analysis with Z_L and Z_C.',
          explanation: `V_o = ${p.targetVoMag.toFixed(2)}∠${p.targetVoDeg.toFixed(1)}° V.`,
        },
      ],
    };
  }

  // mod8
  const isPf = subjectId === 'pf-correction';
  const p = generateMod8ACPowerProblem(false, 1, isPf);
  return {
    id: `guide-m8-${isPf ? 'pf' : 'ac'}-${seed}`,
    title: isPf ? 'Guided Exercise · PF Correction Sizing' : 'Guided Exercise · AC Complex Power & Matching',
    subtitle: 'Compute P, Q, PF, and capacitor / conjugate load sizing',
    overview: `Analyze the steady-state AC network at ω = ${p.omega} rad/s.`,
    baseNetlist: p.netlist,
    steps: [
      {
        kind: 'numeric',
        id: 's1',
        title: 'Step 1 · Real Average Power P',
        prompt: 'Compute total average power P delivered by the source (remember the ½ factor for peak phasors!).',
        unit: 'W',
        expected: p.sourceP,
        hint: 'S = ½ V_s I_s* = P + jQ.',
        explanation: `P = ${p.sourceP.toFixed(2)} W.`,
      },
      {
        kind: 'numeric',
        id: 's2',
        title: 'Step 2 · Reactive Power Q',
        prompt: 'Compute reactive power Q = Im(S).',
        unit: 'var',
        expected: p.sourceQ,
        hint: 'Positive Q means inductive lagging; negative Q means capacitive leading.',
        explanation: `Q = ${p.sourceQ.toFixed(2)} var.`,
      },
      {
        kind: 'numeric',
        id: 's3',
        title: isPf ? 'Step 3 · Unity PF Capacitor C_corr' : 'Step 3 · Optimal Matched Load Resistance Re(Z_L,opt)',
        prompt: isPf
          ? 'Size parallel capacitor C_corr (in mF) to raise PF to 1.0.'
          : 'Find optimal resistive part Re(Z_L,opt) = Re(Z_Th*) for max power transfer.',
        unit: isPf ? 'mF' : 'Ω',
        expected: isPf ? p.pfCorrC_mF : p.zLoadConjRe,
        hint: isPf ? 'C_corr = 2 Q_lag / (ω V_m²), then multiply by 1000 for mF.' : 'Compute Z_Th with source shorted and take Re(Z_Th).',
        explanation: isPf
          ? `C_corr = ${p.pfCorrC_mF.toFixed(3)} mF.`
          : `Z_L,opt = ${p.zLoadConjRe.toFixed(2)} ${p.zLoadConjIm >= 0 ? `+ j${p.zLoadConjIm.toFixed(2)}` : `− j${Math.abs(p.zLoadConjIm).toFixed(2)}`} Ω.`,
      },
    ],
  };
}
