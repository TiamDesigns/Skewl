export type ModuleId = 'mod1' | 'mod2' | 'mod3' | 'mod4' | 'mod5' | 'mod6' | 'mod7' | 'mod8';

export type DifficultyTier = 1 | 2 | 3 | 4 | 5 | 6;

export type ElementType =
  | 'R'
  | 'L'
  | 'C'
  | 'V'
  | 'I'
  | 'VCVS'
  | 'CCVS'
  | 'VCCS'
  | 'CCCS'
  | 'SWITCH'
  | 'OPEN'
  | 'SHORT'
  | 'VOLTMETER'
  | 'AMMETER'
  | 'TEST_V'
  | 'TEST_I'
  | 'WIRE';

export interface ComplexRect {
  re: number;
  im: number;
}

export interface CircuitNode {
  id: string;
  label: string;
  varName?: string;
  x: number;
  y: number;
  isGround?: boolean;
  showBadge?: boolean;
  badgeOffset?: { dx: number; dy: number };
}

export interface CircuitBranch {
  id: string;
  label: string;
  type: ElementType;
  fromNode: string;
  toNode: string;
  value: number;
  unit?: string;
  phasorAngleDeg?: number;
  timeDomainFunc?: 'cos' | 'sin';
  omega?: number;
  impedance?: ComplexRect;
  polarityFlipped?: boolean;
  currentArrowReversed?: boolean;
  showVoltageMarkers?: boolean;
  showCurrentArrow?: boolean;
  currentLabel?: string;
  voltageLabel?: string;
  controlBranchId?: string;
  controlNodes?: [string, string];
  controlVarLabel?: string;
  deactivatedState?: 'active' | 'short' | 'open';
  locked?: boolean;
  waypoints?: Array<{ x: number; y: number }>;
  symbolSegmentIndex?: number;
  labelOffset?: { dx: number; dy: number };
  isUnknown?: boolean;
  unknownSymbol?: string;
  switchState?: 'open' | 'closed';
  switchLabel?: string;
  transientMode?: 'normal' | 'open-cap' | 'short-ind';
  customValueText?: string;
}

export interface CircuitMesh {
  id: string;
  label: string;
  varName: string;
  cx: number;
  cy: number;
  width?: number;
  height?: number;
  clockwise?: boolean;
  branchIds?: string[];
}

export interface CircuitNetlist {
  id: string;
  title: string;
  subtitle?: string;
  mode: 'dc' | 'ac';
  omega?: number;
  nodes: CircuitNode[];
  branches: CircuitBranch[];
  meshes?: CircuitMesh[];
  viewBox?: { width: number; height: number };
  portNodes?: [string, string];
  supernodeIds?: string[];
  supermeshIds?: string[];
}

export interface SolvedBranchResult {
  branchId: string;
  label: string;
  type: ElementType;
  voltage: ComplexRect;
  current: ComplexRect;
  powerP: number;
  powerQ: number;
  arrowEntersPositive: boolean;
  isAbsorbing: boolean;
}

export interface SolvedCircuitState {
  valid: boolean;
  error?: string;
  mode: 'dc' | 'ac';
  nodeVoltages: Record<string, ComplexRect>;
  branches: Record<string, SolvedBranchResult>;
  meshCurrents: Record<string, ComplexRect>;
  totalAbsorbedP: number;
  totalDeliveredP: number;
  netPowerErrorP: number;
  totalAbsorbedQ: number;
  totalDeliveredQ: number;
}

export interface EquationCheckResult {
  isValid: boolean;
  status: 'correct' | 'sign-error' | 'parse-error' | 'wrong-coeffs' | 'wrong-rhs';
  message: string;
}

export interface ModuleSubjectMeta {
  id: string;
  label: string;
}

export interface ModuleMeta {
  id: ModuleId;
  phase: 1 | 2;
  number: number;
  shortTitle: string;
  title: string;
  weekRef: string;
  dorfRef: string;
  description: string;
  targetDrills: number;
  badgeName: string;
  badgeSubtitle: string;
  subjects: ModuleSubjectMeta[];
}

export interface ModuleProgress {
  solvedCount: number;
  attemptsCount: number;
  streak: number;
  bestStreak: number;
  badgeEarned?: boolean;
  subStreaks?: Record<string, number>;
  subBestStreaks?: Record<string, number>;
  subLives?: Record<string, number>;
}

export type AppProgress = Record<ModuleId, ModuleProgress>;
