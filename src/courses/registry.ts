import type { CourseModuleMeta } from './coursePackTypes';

export interface CustomCourseTopic {
  id: string;
  title: string;
  completed: boolean;
}

export interface CourseDefinition {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  accentHex: string;
  engine: 'course-pack' | 'circuit-theory-1' | 'comp-arch-2' | 'custom-syllabus';
  modules?: CourseModuleMeta[];
  useEngText?: boolean;
  packVersion?: string;
  openButtonLabel?: string;
  installedAt?: number;
  topics?: CustomCourseTopic[];
  notes?: string;
}

export const BUILTIN_COURSES: CourseDefinition[] = [
  {
    id: 'elg-2138',
    code: 'ELG 2138',
    title: 'Circuit Theory I',
    subtitle: 'Dorf & Svoboda · 6 Interactive Trainers',
    description:
      'Parametric DC/AC MNA solver, Passive Sign Convention rapid trainer, Supernode/Supermesh Lasso, Thévenin Sandbox, Switch Time-Machine, and AC Phasor Lab.',
    accentHex: '#e05a47',
    engine: 'circuit-theory-1',
  },
  {
    id: 'ceg-3136',
    code: 'CEG 3136',
    title: 'Computer Architecture II',
    subtitle: 'Yifeng Zhu 4th Ed. · ARM Cortex-M & Embedded C Studio',
    description:
      'Fixed-point Q-format & IEEE 754, C99 bitfield register drivers, ARM Cortex-M T32 ISA & NZCV flags, AAPCS stack frames, disassembly-to-C, NVIC/EXTI ISRs, DMA, SysTick/Timers, ADC & serial buses.',
    accentHex: '#2563eb',
    engine: 'comp-arch-2',
  },
];

export const COURSE_TEMPLATES: Array<Omit<CourseDefinition, 'id' | 'engine'>> = [
  {
    code: 'MAT 2384',
    title: 'Ordinary Differential Equations & Numerical Methods',
    subtitle: 'Laplace Transforms · Systems · Euler/RK4',
    description: 'Interactive ODE solvers, Laplace transform drills, phase portraits, and numerical integration exercises.',
    accentHex: '#0ea5e9',
    topics: [
      { id: 't1', title: 'First-Order Separable & Integrating Factors', completed: false },
      { id: 't2', title: 'Second-Order Linear & Undetermined Coefficients', completed: false },
      { id: 't3', title: 'Laplace Transforms & Step/Impulse Functions', completed: false },
      { id: 't4', title: 'Runge-Kutta & Finite Difference Approximations', completed: false },
    ],
    notes: '',
  },
  {
    code: 'CEG 2136',
    title: 'Computer Architecture I',
    subtitle: 'Digital Logic · K-Maps · Datapaths',
    description: 'Boolean algebra simplification, Karnaugh map trainers, sequential FSMs, and assembly trace exercises.',
    accentHex: '#2f7d57',
    topics: [
      { id: 't1', title: 'Binary, Two’s Complement & Floating Point', completed: false },
      { id: 't2', title: 'Combinational Logic & Karnaugh Maps', completed: false },
      { id: 't3', title: 'Flip-Flops, Registers & State Machines', completed: false },
      { id: 't4', title: 'RTL Micro-operations & CPU Datapath', completed: false },
    ],
    notes: '',
  },
  {
    code: 'MAT 1341',
    title: 'Introduction to Linear Algebra',
    subtitle: 'Row Reduction · Eigenvalues · Orthogonality',
    description: 'Gaussian elimination step checkers, vector spaces, eigenvalues/eigenvectors, and Gram-Schmidt drills.',
    accentHex: '#8b5cf6',
    topics: [
      { id: 't1', title: 'Gaussian Elimination & RREF', completed: false },
      { id: 't2', title: 'Determinants, Rank & Null Space', completed: false },
      { id: 't3', title: 'Eigenvalues & Diagonalization', completed: false },
      { id: 't4', title: 'Orthogonal Projections & Least Squares', completed: false },
    ],
    notes: '',
  },
];
