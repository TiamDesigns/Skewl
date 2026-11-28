import type { CircuitBranch, CircuitNetlist, CircuitNode } from './types';

export const GRID_SIZE = 24;
export const PAGE_WIDTH = 960;
export const PAGE_HEIGHT = 720;
export const SCRATCHPAD_LIBRARY_KEY = 'skewl_scratchpads_v1';
export const SCRATCHPAD_PREFS_KEY = 'skewl_scratchpad_prefs_v1';
export const SCRATCHPAD_TRASH_KEY = 'skewl_scratchpads_trash_v1';
export const SCRATCHPAD_TRASH_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export type PaperPattern = 'grid' | 'lined' | 'dot' | 'blank';
export type PaperTone = 'light' | 'dark';
export type PaperTonePref = 'auto' | 'light' | 'dark';
export type ScratchPadDock = 'right' | 'left' | 'bottom' | 'top' | 'float';
export type ScratchToolKind = 'pen' | 'wire' | 'highlighter' | 'eraser' | 'select';
export type ScratchScrollMode = 'paged' | 'infinite';
export type ScratchScrollDirection = 'vertical' | 'horizontal';
export type ScratchPagedStyle = 'scroll' | 'flip';
export type StylusButtonAction =
  | 'hold-eraser'
  | 'toggle-eraser'
  | 'undo'
  | 'redo'
  | 'switch-wire'
  | 'switch-select'
  | 'none';

export type CircuitStampKind =
  | 'resistor'
  | 'capacitor'
  | 'inductor'
  | 'vsource'
  | 'isource'
  | 'dep-source'
  | 'ground'
  | 'switch'
  | 'wire'
  | 'node';

export type TraceStampKind =
  | 'reg-table'
  | 'stack-frame'
  | 'mem-bytes'
  | 'bits-8'
  | 'bits-16'
  | 'array-trace'
  | 'flow-box';

export type ScratchStampKind = CircuitStampKind | TraceStampKind;

export function isTraceStampKind(kind: ScratchStampKind): kind is TraceStampKind {
  return (
    kind === 'reg-table' ||
    kind === 'stack-frame' ||
    kind === 'mem-bytes' ||
    kind === 'bits-8' ||
    kind === 'bits-16' ||
    kind === 'array-trace' ||
    kind === 'flow-box'
  );
}

export function getTraceStampHalfBox(kind: TraceStampKind): { halfW: number; halfH: number } {
  switch (kind) {
    case 'reg-table':
      return { halfW: 72, halfH: 48 };
    case 'stack-frame':
      return { halfW: 64, halfH: 56 };
    case 'mem-bytes':
      return { halfW: 84, halfH: 28 };
    case 'bits-8':
      return { halfW: 80, halfH: 22 };
    case 'bits-16':
      return { halfW: 112, halfH: 22 };
    case 'array-trace':
      return { halfW: 76, halfH: 30 };
    case 'flow-box':
      return { halfW: 56, halfH: 22 };
  }
}

export interface StrokePoint {
  x: number;
  y: number;
  p: number;
}

export interface Stroke {
  tool: 'pen' | 'highlighter' | 'eraser';
  inkId?: string;
  color: string;
  width: number;
  points: StrokePoint[];
}

export interface WirePoint {
  x: number;
  y: number;
}

export interface ScratchWire {
  id: string;
  points: WirePoint[];
  inkId?: string;
  color?: string;
}

export interface PlacedComponent {
  id: string;
  kind: ScratchStampKind;
  x: number;
  y: number;
  rotation: 0 | 90 | 180 | 270;
  label: string;
  labelLocked?: boolean;
}

export interface ScratchPageData {
  strokes: Stroke[];
  components: PlacedComponent[];
  wires?: ScratchWire[];
}

export interface SavedScratchpad {
  id: string;
  title: string;
  updatedAt: number;
  contextLabel?: string;
  courseMode?: 'circuit' | 'code-trace';
  pattern: PaperPattern;
  tone: PaperTone;
  pages: ScratchPageData[];
}

export interface TrashedScratchpad {
  pad: SavedScratchpad;
  deletedAt: number;
  expiresAt: number;
}

export interface ScratchpadPreferences {
  defaultPattern: PaperPattern;
  tonePref: PaperTonePref;
  snapToGrid: boolean;
  defaultPenOnly: boolean;
  scrollMode: ScratchScrollMode;
  scrollDirection: ScratchScrollDirection;
  pagedStyle: ScratchPagedStyle;
  emrPrimaryAction: StylusButtonAction;
  emrSecondaryAction: StylusButtonAction;
  doubleTapBlankToPen: boolean;
  doubleTapComponentRotate: boolean;
  holdNodeToWire: boolean;
  holdToStraightenShapes: boolean;
}

export const DEFAULT_SCRATCHPAD_PREFS: ScratchpadPreferences = {
  defaultPattern: 'grid',
  tonePref: 'auto',
  snapToGrid: true,
  defaultPenOnly: false,
  scrollMode: 'paged',
  scrollDirection: 'vertical',
  pagedStyle: 'scroll',
  emrPrimaryAction: 'hold-eraser',
  emrSecondaryAction: 'hold-eraser',
  doubleTapBlankToPen: true,
  doubleTapComponentRotate: true,
  holdNodeToWire: true,
  holdToStraightenShapes: true,
};

export const LIGHT_INKS = [
  { id: 'ink', label: 'Charcoal Ink', hex: '#1E1915' },
  { id: 'sage', label: 'Sage', hex: '#3B7A4A' },
  { id: 'terracotta', label: 'Terracotta', hex: '#C85A48' },
  { id: 'gold', label: 'Brass', hex: '#B87B1E' },
  { id: 'cobalt', label: 'Cobalt', hex: '#2563EB' },
] as const;

export const DARK_INKS = [
  { id: 'ink', label: 'Chalk Ivory', hex: '#F4EFE2' },
  { id: 'sage', label: 'Mint', hex: '#6EE79D' },
  { id: 'terracotta', label: 'Coral', hex: '#F27D6A' },
  { id: 'gold', label: 'Amber', hex: '#EAB354' },
  { id: 'cobalt', label: 'Sky', hex: '#60A5FA' },
] as const;

export const CIRCUIT_STAMP_META: Array<{
  kind: CircuitStampKind;
  name: string;
  shortLabel: string;
  defaultLabel: string;
}> = [
  { kind: 'resistor', name: 'Resistor', shortLabel: 'R', defaultLabel: 'R' },
  { kind: 'capacitor', name: 'Capacitor', shortLabel: 'C', defaultLabel: 'C' },
  { kind: 'inductor', name: 'Inductor', shortLabel: 'L', defaultLabel: 'L' },
  { kind: 'vsource', name: 'DC Voltage', shortLabel: 'V', defaultLabel: 'Vs' },
  { kind: 'isource', name: 'Current Src', shortLabel: 'I', defaultLabel: 'Is' },
  { kind: 'dep-source', name: 'Dependent', shortLabel: 'Dep', defaultLabel: 'kx' },
  { kind: 'ground', name: 'Ground', shortLabel: 'GND', defaultLabel: '' },
  { kind: 'switch', name: 'Switch', shortLabel: 'SW', defaultLabel: 't=0' },
  { kind: 'wire', name: 'Wire Segment', shortLabel: 'Wire', defaultLabel: '' },
  { kind: 'node', name: 'Junction Node', shortLabel: 'Node', defaultLabel: 'v₁' },
];

export const TRACE_STAMP_META: Array<{
  kind: TraceStampKind;
  name: string;
  shortLabel: string;
  defaultLabel: string;
}> = [
  { kind: 'reg-table', name: 'Register Sheet (R0..R3 / SP / LR / PC)', shortLabel: 'Regs', defaultLabel: 'Registers' },
  { kind: 'stack-frame', name: 'Full-Descending Stack Frame Table', shortLabel: 'Stack', defaultLabel: 'Stack (FD)' },
  { kind: 'mem-bytes', name: '4-Byte Memory Word Strip (+0..+3)', shortLabel: 'Mem4B', defaultLabel: '0x20000000' },
  { kind: 'bits-8', name: '8-Bit Register Masking Grid [7..0]', shortLabel: '8-Bit', defaultLabel: 'byte[7:0]' },
  { kind: 'bits-16', name: '16-Bit Register / Thumb Grid [15..0]', shortLabel: '16-Bit', defaultLabel: 'half[15:0]' },
  { kind: 'array-trace', name: '4-Element Array / Loop Trace Strip', shortLabel: 'Arr[4]', defaultLabel: 'arr[0..3]' },
  { kind: 'flow-box', name: 'Control-Flow / State Decision Box', shortLabel: 'Flow', defaultLabel: 'branch?' },
];

export const ALL_SCRATCH_STAMP_META: Array<{
  kind: ScratchStampKind;
  name: string;
  shortLabel: string;
  defaultLabel: string;
}> = [...CIRCUIT_STAMP_META, ...TRACE_STAMP_META];

export function snapToGrid(value: number, gridSize = GRID_SIZE): number {
  return Math.round(value / gridSize) * gridSize;
}

function rotatePoint(pt: WirePoint, rotation: 0 | 90 | 180 | 270): WirePoint {
  switch (rotation) {
    case 90:
      return { x: -pt.y, y: pt.x };
    case 180:
      return { x: -pt.x, y: -pt.y };
    case 270:
      return { x: pt.y, y: -pt.x };
    default:
      return { x: pt.x, y: pt.y };
  }
}

export function getLocalComponentTerminals(kind: ScratchStampKind): WirePoint[] {
  if (isTraceStampKind(kind)) {
    return [];
  }
  if (kind === 'ground' || kind === 'node') {
    return [{ x: 0, y: 0 }];
  }
  return [
    { x: -GRID_SIZE, y: 0 },
    { x: GRID_SIZE, y: 0 },
  ];
}

export function getComponentTerminals(comp: PlacedComponent): WirePoint[] {
  return getLocalComponentTerminals(comp.kind).map((local) => {
    const r = rotatePoint(local, comp.rotation);
    return { x: comp.x + r.x, y: comp.y + r.y };
  });
}

export function getComponentLabelPlacement(
  kind: ScratchStampKind,
  rotation: 0 | 90 | 180 | 270,
): { dx: number; dy: number; textAnchor: 'start' | 'middle' | 'end' } {
  if (isTraceStampKind(kind)) {
    const { halfW, halfH } = getTraceStampHalfBox(kind);
    switch (rotation) {
      case 90:
        return { dx: halfH + 8, dy: 4, textAnchor: 'start' };
      case 180:
        return { dx: 0, dy: halfH + 14, textAnchor: 'middle' };
      case 270:
        return { dx: -(halfH + 8), dy: 4, textAnchor: 'end' };
      default:
        return { dx: 0, dy: -(halfH + 7), textAnchor: 'middle' };
    }
    void halfW;
  }
  if (kind === 'ground') {
    switch (rotation) {
      case 90:
        return { dx: -26, dy: 4, textAnchor: 'end' };
      case 180:
        return { dx: 0, dy: -24, textAnchor: 'middle' };
      case 270:
        return { dx: 26, dy: 4, textAnchor: 'start' };
      default:
        return { dx: 0, dy: 30, textAnchor: 'middle' };
    }
  }
  if (kind === 'node') {
    switch (rotation) {
      case 90:
        return { dx: 12, dy: 4, textAnchor: 'start' };
      case 180:
        return { dx: 0, dy: 18, textAnchor: 'middle' };
      case 270:
        return { dx: -12, dy: 4, textAnchor: 'end' };
      default:
        return { dx: 0, dy: -12, textAnchor: 'middle' };
    }
  }

  const halfCross =
    kind === 'vsource' || kind === 'isource' || kind === 'dep-source'
      ? 14
      : kind === 'capacitor'
        ? 12
        : kind === 'wire'
          ? 6
          : 10;

  switch (rotation) {
    case 90:
      return { dx: halfCross + 6, dy: 4, textAnchor: 'start' };
    case 180:
      return { dx: 0, dy: halfCross + 14, textAnchor: 'middle' };
    case 270:
      return { dx: -(halfCross + 6), dy: 4, textAnchor: 'end' };
    default:
      return { dx: 0, dy: -(halfCross + 6), textAnchor: 'middle' };
  }
}

export function pointToSegmentDistance(pt: WirePoint, a: WirePoint, b: WirePoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return Math.hypot(pt.x - a.x, pt.y - a.y);
  }
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(pt.x - projX, pt.y - projY);
}

export function simplifyOrthogonalPolyline(points: WirePoint[]): WirePoint[] {
  const deduped: WirePoint[] = [];
  for (const pt of points) {
    const clean = { x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 };
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(clean.x - prev.x, clean.y - prev.y) >= 0.5) {
      deduped.push(clean);
    }
  }

  let current = deduped;
  let changed = true;
  while (changed && current.length >= 3) {
    changed = false;
    const next: WirePoint[] = [current[0]];
    for (let i = 1; i < current.length - 1; i++) {
      const a = next[next.length - 1];
      const b = current[i];
      const c = current[i + 1];
      const sameX = Math.abs(a.x - b.x) < 0.5 && Math.abs(b.x - c.x) < 0.5;
      const sameY = Math.abs(a.y - b.y) < 0.5 && Math.abs(b.y - c.y) < 0.5;
      if (sameX || sameY) {
        changed = true;
        continue;
      }
      next.push(b);
    }
    next.push(current[current.length - 1]);
    current = next;
  }

  // Re-dedupe in case backtracking collapsed two points onto the same spot
  const finalPts: WirePoint[] = [];
  for (const pt of current) {
    const prev = finalPts[finalPts.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 0.5) {
      finalPts.push(pt);
    }
  }
  return finalPts;
}

export function routeOrthogonalWire(
  rawPoints: WirePoint[],
  startSnap: WirePoint,
  endSnap: WirePoint,
  components: PlacedComponent[] = [],
): WirePoint[] {
  if (Math.hypot(endSnap.x - startSnap.x, endSnap.y - startSnap.y) < 0.5) {
    return [];
  }

  interface Candidate {
    pts: WirePoint[];
    bias: number;
  }

  const candidates: Candidate[] = [];
  const alignedX = Math.abs(startSnap.x - endSnap.x) < 0.5;
  const alignedY = Math.abs(startSnap.y - endSnap.y) < 0.5;

  if (alignedX || alignedY) {
    candidates.push({ pts: [startSnap, endSnap], bias: 0 });
  } else {
    candidates.push({
      pts: [startSnap, { x: endSnap.x, y: startSnap.y }, endSnap],
      bias: 0,
    });
    candidates.push({
      pts: [startSnap, { x: startSnap.x, y: endSnap.y }, endSnap],
      bias: 0,
    });
  }

  if (rawPoints.length >= 4) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of rawPoints) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const sMinX = snapToGrid(minX);
    const sMaxX = snapToGrid(maxX);
    const sMinY = snapToGrid(minY);
    const sMaxY = snapToGrid(maxY);

    for (const extY of [sMinY, sMaxY]) {
      candidates.push({
        pts: [
          startSnap,
          { x: startSnap.x, y: extY },
          { x: endSnap.x, y: extY },
          endSnap,
        ],
        bias: 10,
      });
    }
    for (const extX of [sMinX, sMaxX]) {
      candidates.push({
        pts: [
          startSnap,
          { x: extX, y: startSnap.y },
          { x: extX, y: endSnap.y },
          endSnap,
        ],
        bias: 10,
      });
    }
  }

  const sampled: WirePoint[] = [];
  if (rawPoints.length <= 24) {
    sampled.push(...rawPoints);
  } else {
    const step = (rawPoints.length - 1) / 23;
    for (let i = 0; i < 24; i++) {
      sampled.push(rawPoints[Math.round(i * step)]);
    }
  }

  const scoreCandidate = (cand: Candidate): number => {
    const pts = simplifyOrthogonalPolyline(cand.pts);
    if (pts.length < 2) return Infinity;

    let distSum = 0;
    if (sampled.length > 0) {
      for (const sp of sampled) {
        let minD = Infinity;
        for (let i = 0; i < pts.length - 1; i++) {
          const d = pointToSegmentDistance(sp, pts[i], pts[i + 1]);
          if (d < minD) minD = d;
        }
        distSum += minD;
      }
      distSum /= sampled.length;
    }

    let obstaclePenalty = 0;
    for (const comp of components) {
      if (comp.kind === 'node' || comp.kind === 'wire') continue;
      const center = { x: comp.x, y: comp.y };
      const terminals = getComponentTerminals(comp);
      const isOwnPoint =
        terminals.some(
          (t) =>
            Math.hypot(t.x - startSnap.x, t.y - startSnap.y) < 2 ||
            Math.hypot(t.x - endSnap.x, t.y - endSnap.y) < 2,
        ) && comp.kind === 'ground';
      if (isOwnPoint) continue;

      for (let i = 0; i < pts.length - 1; i++) {
        if (pointToSegmentDistance(center, pts[i], pts[i + 1]) < 14) {
          obstaclePenalty += 45;
          break;
        }
      }
    }

    return distSum + cand.bias + obstaclePenalty;
  };

  let bestPts = simplifyOrthogonalPolyline(candidates[0].pts);
  let bestScore = scoreCandidate(candidates[0]);
  for (let i = 1; i < candidates.length; i++) {
    const sc = scoreCandidate(candidates[i]);
    if (sc < bestScore) {
      bestScore = sc;
      bestPts = simplifyOrthogonalPolyline(candidates[i].pts);
    }
  }

  return bestPts;
}

export function collectSnapTargets(
  page: ScratchPageData,
  excludeCompId?: string,
  includePenEndpoints = false,
): WirePoint[] {
  const targets: WirePoint[] = [];
  for (const comp of page.components) {
    if (comp.id === excludeCompId) continue;
    targets.push(...getComponentTerminals(comp));
  }
  for (const wire of page.wires ?? []) {
    for (const pt of wire.points) {
      targets.push({ x: pt.x, y: pt.y });
    }
  }
  if (includePenEndpoints) {
    for (const stroke of page.strokes) {
      if (stroke.tool !== 'pen' || stroke.points.length < 2) continue;
      const first = stroke.points[0];
      const last = stroke.points[stroke.points.length - 1];
      if (Math.hypot(last.x - first.x, last.y - first.y) >= 16) {
        targets.push({ x: first.x, y: first.y });
        targets.push({ x: last.x, y: last.y });
      }
    }
  }
  return targets;
}

export function findNearestSnapPoint(
  pt: WirePoint,
  targets: WirePoint[],
  maxDist = 18,
): WirePoint | null {
  let best: WirePoint | null = null;
  let bestDist = maxDist;
  for (const t of targets) {
    const d = Math.hypot(pt.x - t.x, pt.y - t.y);
    if (d <= bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

export function snapComponentPosition(
  kind: ScratchStampKind,
  rotation: 0 | 90 | 180 | 270,
  rawX: number,
  rawY: number,
  targets: WirePoint[],
  useGrid: boolean,
  snapDist = 18,
): { x: number; y: number; snappedPoint: WirePoint | null } {
  const localTerms = getLocalComponentTerminals(kind).map((t) => rotatePoint(t, rotation));
  let bestTarget: WirePoint | null = null;
  let bestTermOffset: WirePoint | null = null;
  let bestDist = snapDist;

  for (const offset of localTerms) {
    const candTerm = { x: rawX + offset.x, y: rawY + offset.y };
    for (const t of targets) {
      const d = Math.hypot(candTerm.x - t.x, candTerm.y - t.y);
      if (d <= bestDist) {
        bestDist = d;
        bestTarget = t;
        bestTermOffset = offset;
      }
    }
  }

  if (bestTarget && bestTermOffset) {
    return {
      x: Math.round(bestTarget.x - bestTermOffset.x),
      y: Math.round(bestTarget.y - bestTermOffset.y),
      snappedPoint: { x: bestTarget.x, y: bestTarget.y },
    };
  }

  return {
    x: useGrid ? snapToGrid(rawX) : Math.round(rawX),
    y: useGrid ? snapToGrid(rawY) : Math.round(rawY),
    snappedPoint: null,
  };
}

export function doesStrokeIntersectWire(
  strokePoints: StrokePoint[],
  wire: ScratchWire,
  radius: number,
): boolean {
  if (wire.points.length < 2 || strokePoints.length === 0) return false;
  for (const sp of strokePoints) {
    for (let i = 0; i < wire.points.length - 1; i++) {
      if (pointToSegmentDistance(sp, wire.points[i], wire.points[i + 1]) <= radius) {
        return true;
      }
    }
  }
  return false;
}

export function computeWireJunctions(wires: ScratchWire[]): WirePoint[] {
  const segments: Array<{ a: WirePoint; b: WirePoint }> = [];
  const endpointCounts = new Map<string, { pt: WirePoint; count: number }>();

  const keyOf = (p: WirePoint) => `${Math.round(p.x)},${Math.round(p.y)}`;

  for (const w of wires) {
    for (let i = 0; i < w.points.length - 1; i++) {
      const a = w.points[i];
      const b = w.points[i + 1];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 0.5) continue;
      segments.push({ a, b });
      for (const ep of [a, b]) {
        const k = keyOf(ep);
        const existing = endpointCounts.get(k);
        if (existing) existing.count += 1;
        else endpointCounts.set(k, { pt: ep, count: 1 });
      }
    }
  }

  const junctions = new Map<string, WirePoint>();
  for (const [k, entry] of endpointCounts.entries()) {
    if (entry.count >= 3) {
      junctions.set(k, entry.pt);
      continue;
    }
    for (const seg of segments) {
      const dx = seg.b.x - seg.a.x;
      const dy = seg.b.y - seg.a.y;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) continue;
      if (pointToSegmentDistance(entry.pt, seg.a, seg.b) > 1.5) continue;
      const t = ((entry.pt.x - seg.a.x) * dx + (entry.pt.y - seg.a.y) * dy) / lenSq;
      if (t > 0.02 && t < 0.98) {
        junctions.set(k, entry.pt);
        break;
      }
    }
  }

  return Array.from(junctions.values());
}

export function resolveStrokeColor(stroke: Pick<Stroke, 'inkId' | 'color'>, tone: PaperTone): string {
  if (stroke.inkId) {
    const palette = tone === 'dark' ? DARK_INKS : LIGHT_INKS;
    const match = palette.find((p) => p.id === stroke.inkId);
    if (match) return match.hex;
  }
  return stroke.color;
}

export function drawWireToCanvas(
  ctx: CanvasRenderingContext2D,
  wire: ScratchWire,
  tone: PaperTone,
): void {
  if (wire.points.length < 2) return;
  const fallbackColor = tone === 'dark' ? '#F4EFE2' : '#1E1915';
  const color = wire.inkId
    ? resolveStrokeColor({ inkId: wire.inkId, color: wire.color ?? fallbackColor }, tone)
    : wire.color ?? fallbackColor;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(wire.points[0].x, wire.points[0].y);
  for (let i = 1; i < wire.points.length; i++) {
    ctx.lineTo(wire.points[i].x, wire.points[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  tone: PaperTone,
): void {
  const { points, tool, width } = stroke;
  if (points.length === 0) return;

  const color = resolveStrokeColor(stroke, tone);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
    ctx.fillStyle = 'rgba(0,0,0,1)';
  } else if (tool === 'highlighter') {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
  }

  const baseW = tool === 'eraser' ? width * 4 : tool === 'highlighter' ? width * 3.8 : width;

  if (points.length === 1) {
    const r = Math.max(0.8, (baseW * (tool === 'pen' ? 0.55 + 0.9 * points[0].p : 1)) / 2);
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (tool === 'pen') {
    for (let i = 1; i < points.length; i++) {
      const p0 = points[i - 1];
      const p1 = points[i];
      const prevMid =
        i === 1
          ? p0
          : { x: (points[i - 2].x + p0.x) / 2, y: (points[i - 2].y + p0.y) / 2, p: p0.p };
      const curMid =
        i === points.length - 1
          ? p1
          : { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2, p: (p0.p + p1.p) / 2 };

      const wFactor = 0.55 + 0.9 * ((p0.p + p1.p) / 2);
      ctx.lineWidth = Math.max(1, baseW * wFactor);
      ctx.beginPath();
      ctx.moveTo(prevMid.x, prevMid.y);
      ctx.quadraticCurveTo(p0.x, p0.y, curMid.x, curMid.y);
      ctx.stroke();
    }
  } else {
    ctx.lineWidth = baseW;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length - 1; i++) {
      const midX = (points[i].x + points[i + 1].x) / 2;
      const midY = (points[i].y + points[i + 1].y) / 2;
      ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * O(1) incremental live-canvas renderer for newly appended pointer segments.
 * Draws only indices `[Math.max(1, fromIdx) .. points.length - 1]` (or dot at index 0).
 */
export function drawIncrementalPenSegment(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  fromIdx: number,
  tone: PaperTone,
): void {
  const { points, tool, width } = stroke;
  if (points.length === 0) return;

  const color = resolveStrokeColor(stroke, tone);
  const baseW = tool === 'eraser' ? width * 4 : tool === 'highlighter' ? width * 3.8 : width;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (tool === 'eraser') {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = tone === 'dark' ? 'rgba(242, 125, 106, 0.38)' : 'rgba(200, 90, 72, 0.35)';
    ctx.fillStyle = ctx.strokeStyle;
  } else if (tool === 'highlighter') {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
  }

  if (points.length === 1 || fromIdx === 0) {
    const r = Math.max(0.8, (baseW * (tool === 'pen' ? 0.55 + 0.9 * points[0].p : 1)) / 2);
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, r, 0, Math.PI * 2);
    ctx.fill();
    if (points.length === 1) {
      ctx.restore();
      return;
    }
  }

  const startI = Math.max(1, fromIdx);
  for (let i = startI; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const wFactor = tool === 'pen' ? 0.55 + 0.9 * ((p0.p + p1.p) / 2) : 1;
    ctx.lineWidth = Math.max(1, baseW * wFactor);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawPaperBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  pattern: PaperPattern,
  tone: PaperTone,
): void {
  const isDark = tone === 'dark';
  ctx.fillStyle = isDark ? '#16120E' : '#FAF8F2';
  ctx.fillRect(0, 0, width, height);

  if (pattern === 'blank') return;

  ctx.save();
  if (pattern === 'grid') {
    ctx.strokeStyle = isDark ? 'rgba(230, 222, 200, 0.13)' : 'rgba(74, 61, 49, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x += GRID_SIZE) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 0; y <= height; y += GRID_SIZE) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (pattern === 'lined') {
    ctx.strokeStyle = isDark ? 'rgba(242, 125, 106, 0.25)' : 'rgba(200, 90, 72, 0.26)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(48, 0);
    ctx.lineTo(48, height);
    ctx.stroke();

    ctx.strokeStyle = isDark ? 'rgba(230, 222, 200, 0.16)' : 'rgba(74, 61, 49, 0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = GRID_SIZE; y <= height; y += GRID_SIZE) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (pattern === 'dot') {
    ctx.fillStyle = isDark ? 'rgba(230, 222, 200, 0.28)' : 'rgba(74, 61, 49, 0.28)';
    for (let x = GRID_SIZE / 2; x <= width; x += GRID_SIZE) {
      for (let y = GRID_SIZE / 2; y <= height; y += GRID_SIZE) {
        ctx.beginPath();
        ctx.arc(x, y, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

export function drawCircuitStampToCanvas(
  ctx: CanvasRenderingContext2D,
  comp: PlacedComponent,
  tone: PaperTone,
): void {
  const stroke = tone === 'dark' ? '#F4EFE2' : '#1E1915';
  const accent = tone === 'dark' ? '#EAB354' : '#B87B1E';
  const rad = (comp.rotation * Math.PI) / 180;
  ctx.save();
  ctx.translate(comp.x, comp.y);
  ctx.rotate(rad);
  ctx.strokeStyle = stroke;
  ctx.fillStyle = stroke;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (comp.kind) {
    case 'resistor':
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-14, 0);
      ctx.lineTo(-11, -6);
      ctx.lineTo(-6, 6);
      ctx.lineTo(-1, -6);
      ctx.lineTo(4, 6);
      ctx.lineTo(9, -6);
      ctx.lineTo(13, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      break;
    case 'capacitor':
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-4, 0);
      ctx.moveTo(4, 0);
      ctx.lineTo(24, 0);
      ctx.moveTo(-4, -10);
      ctx.lineTo(-4, 10);
      ctx.moveTo(4, -10);
      ctx.lineTo(4, 10);
      ctx.stroke();
      break;
    case 'inductor':
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-15, 0);
      for (let i = 0; i < 3; i++) {
        ctx.arc(-10 + i * 10, 0, 5, Math.PI, 0, false);
      }
      ctx.moveTo(15, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      break;
    case 'vsource':
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-12, 0);
      ctx.moveTo(12, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.save();
      ctx.translate(-5, 0);
      ctx.rotate(-rad);
      ctx.fillText('+', 0, 0);
      ctx.restore();
      ctx.save();
      ctx.translate(5, 0);
      ctx.rotate(-rad);
      ctx.fillText('−', 0, 0);
      ctx.restore();
      break;
    case 'isource':
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-12, 0);
      ctx.moveTo(12, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, 0);
      ctx.lineTo(6, 0);
      ctx.moveTo(2, -3.5);
      ctx.lineTo(7, 0);
      ctx.lineTo(2, 3.5);
      ctx.stroke();
      break;
    case 'dep-source':
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-13, 0);
      ctx.moveTo(13, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 13);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'ground':
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 10);
      ctx.moveTo(-11, 10);
      ctx.lineTo(11, 10);
      ctx.moveTo(-7, 14);
      ctx.lineTo(7, 14);
      ctx.moveTo(-3, 18);
      ctx.lineTo(3, 18);
      ctx.stroke();
      break;
    case 'switch':
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(-10, 0);
      ctx.moveTo(10, 0);
      ctx.lineTo(24, 0);
      ctx.moveTo(-10, 0);
      ctx.lineTo(8, -10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-10, 0, 2.5, 0, Math.PI * 2);
      ctx.arc(10, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'wire':
      ctx.beginPath();
      ctx.moveTo(-24, 0);
      ctx.lineTo(24, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-24, 0, 2, 0, Math.PI * 2);
      ctx.arc(24, 0, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'node':
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'reg-table': {
      const w = 144;
      const h = 96;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(0, h / 2);
      for (let row = 1; row <= 3; row++) {
        const y = -h / 2 + row * 24;
        ctx.moveTo(-w / 2, y);
        ctx.lineTo(w / 2, y);
      }
      ctx.stroke();
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const leftRegs = ['R0:', 'R1:', 'R2:', 'R3:'];
      const rightRegs = ['R12:', 'SP:', 'LR:', 'PC:'];
      for (let i = 0; i < 4; i++) {
        const cy = -h / 2 + 12 + i * 24;
        ctx.fillText(leftRegs[i], -w / 2 + 5, cy);
        ctx.fillText(rightRegs[i], 5, cy);
      }
      break;
    }
    case 'stack-frame': {
      const w = 128;
      const h = 112;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.beginPath();
      for (let row = 1; row <= 3; row++) {
        const y = -h / 2 + row * 28;
        ctx.moveTo(-w / 2, y);
        ctx.lineTo(w / 2, y);
      }
      ctx.stroke();
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const slots = ['+12', '+8', '+4', 'SP->'];
      for (let i = 0; i < 4; i++) {
        ctx.fillText(slots[i], -w / 2 + 5, -h / 2 + 14 + i * 28);
      }
      break;
    }
    case 'mem-bytes': {
      const w = 168;
      const h = 56;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2 + 18);
      ctx.lineTo(w / 2, -h / 2 + 18);
      for (let col = 1; col <= 3; col++) {
        const x = -w / 2 + col * 42;
        ctx.moveTo(x, -h / 2);
        ctx.lineTo(x, h / 2);
      }
      ctx.stroke();
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let c = 0; c < 4; c++) {
        ctx.fillText(`+${c}`, -w / 2 + 21 + c * 42, -h / 2 + 9);
      }
      break;
    }
    case 'bits-8': {
      const w = 160;
      const h = 44;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2 + 15);
      ctx.lineTo(w / 2, -h / 2 + 15);
      for (let c = 1; c < 8; c++) {
        const x = -w / 2 + c * 20;
        ctx.moveTo(x, -h / 2);
        ctx.lineTo(x, h / 2);
      }
      ctx.stroke();
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let b = 0; b < 8; b++) {
        ctx.fillText(`${7 - b}`, -w / 2 + 10 + b * 20, -h / 2 + 8);
      }
      break;
    }
    case 'bits-16': {
      const w = 224;
      const h = 44;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2 + 15);
      ctx.lineTo(w / 2, -h / 2 + 15);
      for (let c = 1; c < 16; c++) {
        const x = -w / 2 + c * 14;
        ctx.moveTo(x, -h / 2);
        ctx.lineTo(x, h / 2);
      }
      ctx.stroke();
      ctx.font = 'bold 7px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let b = 0; b < 16; b++) {
        ctx.fillText(`${15 - b}`, -w / 2 + 7 + b * 14, -h / 2 + 8);
      }
      break;
    }
    case 'array-trace': {
      const w = 152;
      const h = 60;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2 + 20);
      ctx.lineTo(w / 2, -h / 2 + 20);
      for (let c = 1; c <= 3; c++) {
        const x = -w / 2 + c * 38;
        ctx.moveTo(x, -h / 2);
        ctx.lineTo(x, h / 2);
      }
      ctx.stroke();
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 4; i++) {
        ctx.fillText(`[${i}]`, -w / 2 + 19 + i * 38, -h / 2 + 10);
      }
      break;
    }
    case 'flow-box': {
      const w = 112;
      const h = 44;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.beginPath();
      ctx.moveTo(0, -h / 2 - 8);
      ctx.lineTo(0, -h / 2);
      ctx.moveTo(0, h / 2);
      ctx.lineTo(0, h / 2 + 8);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();

  if (comp.label.trim()) {
    const placement = getComponentLabelPlacement(comp.kind, comp.rotation);
    ctx.save();
    ctx.fillStyle = accent;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign =
      placement.textAnchor === 'start'
        ? 'left'
        : placement.textAnchor === 'end'
          ? 'right'
          : 'center';
    ctx.fillText(comp.label, comp.x + placement.dx, comp.y + placement.dy);
    ctx.restore();
  }
}

function getNetlistBranchPolyline(
  branch: CircuitBranch,
  nodeMap: Map<string, CircuitNode>,
): { points: WirePoint[]; symbolSegIdx: number } {
  const from = nodeMap.get(branch.fromNode);
  const to = nodeMap.get(branch.toNode);
  if (!from || !to) return { points: [], symbolSegIdx: 0 };

  if (branch.waypoints && branch.waypoints.length > 0) {
    const points = [{ x: from.x, y: from.y }, ...branch.waypoints, { x: to.x, y: to.y }];
    const symbolSegIdx =
      branch.symbolSegmentIndex !== undefined
        ? branch.symbolSegmentIndex
        : branch.waypoints.length === 2
          ? 1
          : Math.floor((points.length - 1) / 2);
    return { points, symbolSegIdx };
  }

  if (Math.abs(from.x - to.x) > 1 && Math.abs(from.y - to.y) > 1) {
    if (from.isGround) {
      return {
        points: [
          { x: from.x, y: from.y },
          { x: to.x, y: from.y },
          { x: to.x, y: to.y },
        ],
        symbolSegIdx: branch.symbolSegmentIndex ?? 1,
      };
    }
    return {
      points: [
        { x: from.x, y: from.y },
        { x: from.x, y: to.y },
        { x: to.x, y: to.y },
      ],
      symbolSegIdx: branch.symbolSegmentIndex ?? 0,
    };
  }

  return {
    points: [
      { x: from.x, y: from.y },
      { x: to.x, y: to.y },
    ],
    symbolSegIdx: 0,
  };
}

function clusterValues(values: number[], threshold = 8): number[] {
  if (values.length === 0) return [];
  const sorted = [...values].sort((a, b) => a - b);
  const clusters: number[][] = [[sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const curCluster = clusters[clusters.length - 1];
    const mean = curCluster.reduce((s, v) => s + v, 0) / curCluster.length;
    if (Math.abs(sorted[i] - mean) <= threshold) {
      curCluster.push(sorted[i]);
    } else {
      clusters.push([sorted[i]]);
    }
  }
  return clusters.map((c) => c.reduce((s, v) => s + v, 0) / c.length);
}

function findNearestLevelIdx(val: number, levels: number[]): number {
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < levels.length; i++) {
    const d = Math.abs(val - levels[i]);
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function formatImportedBranchValue(b: CircuitBranch): string {
  if (b.isUnknown) return b.unknownSymbol ?? b.label ?? '?';
  if (b.customValueText !== undefined) {
    return b.label && b.label !== b.customValueText ? `${b.label} ${b.customValueText}` : b.customValueText;
  }

  let valStr = '';
  switch (b.type) {
    case 'R':
      valStr = b.value >= 1000 ? `${Number((b.value / 1000).toFixed(2))}kΩ` : `${b.value}Ω`;
      break;
    case 'V':
    case 'TEST_V':
      valStr =
        b.phasorAngleDeg !== undefined ? `${b.value}∠${b.phasorAngleDeg}°V` : `${b.value}V`;
      break;
    case 'I':
    case 'TEST_I':
      valStr =
        b.phasorAngleDeg !== undefined ? `${b.value}∠${b.phasorAngleDeg}°A` : `${b.value}A`;
      break;
    case 'L':
      valStr = b.value >= 1 ? `${b.value}H` : `${Number((b.value * 1000).toFixed(2))}mH`;
      break;
    case 'C':
      valStr =
        b.value >= 0.001
          ? `${Number((b.value * 1000).toFixed(2))}mF`
          : `${Number((b.value * 1e6).toFixed(2))}µF`;
      break;
    case 'VCVS':
    case 'CCVS':
    case 'VCCS':
    case 'CCCS':
      return b.label;
    case 'SWITCH':
      return b.switchLabel ?? (b.switchState === 'closed' ? 'SW(on)' : 't=0');
    case 'VOLTMETER':
      return 'VM';
    case 'AMMETER':
      return 'AM';
    default:
      return b.label;
  }
  return b.label ? `${b.label} ${valStr}` : valStr;
}

function mapBranchTypeToStamp(branch: CircuitBranch): CircuitStampKind | null {
  switch (branch.type) {
    case 'R':
    case 'VOLTMETER':
    case 'AMMETER':
      return 'resistor';
    case 'C':
      return branch.transientMode === 'open-cap' ? null : 'capacitor';
    case 'L':
      return branch.transientMode === 'short-ind' ? 'wire' : 'inductor';
    case 'V':
    case 'TEST_V':
      return 'vsource';
    case 'I':
    case 'TEST_I':
      return 'isource';
    case 'VCVS':
    case 'CCVS':
    case 'VCCS':
    case 'CCCS':
      return 'dep-source';
    case 'SWITCH':
      return 'switch';
    default:
      return null;
  }
}

export function convertNetlistToScratchPage(
  netlist: CircuitNetlist,
  canvasWidth = 640,
  canvasHeight = 460,
): ScratchPageData {
  const nodeMap = new Map<string, CircuitNode>();
  netlist.nodes.forEach((n) => nodeMap.set(n.id, n));

  const rawBranches = netlist.branches.map((branch) => ({
    branch,
    ...getNetlistBranchPolyline(branch, nodeMap),
  }));

  const rawXList: number[] = [];
  const rawYList: number[] = [];
  for (const n of netlist.nodes) {
    rawXList.push(n.x);
    rawYList.push(n.y);
  }
  for (const rb of rawBranches) {
    for (const p of rb.points) {
      rawXList.push(p.x);
      rawYList.push(p.y);
    }
  }
  if (netlist.portNodes) {
    for (const pid of netlist.portNodes) {
      const pn = nodeMap.get(pid);
      if (pn) {
        rawXList.push(pn.x + 48);
        rawYList.push(pn.y);
      }
    }
  }

  const xLevels = clusterValues(rawXList, 8);
  const yLevels = clusterValues(rawYList, 8);

  const compMinGapX = new Array<number>(Math.max(0, xLevels.length - 1)).fill(2);
  const compMinGapY = new Array<number>(Math.max(0, yLevels.length - 1)).fill(2);

  for (const rb of rawBranches) {
    const b = rb.branch;
    if (
      b.type === 'WIRE' ||
      b.type === 'SHORT' ||
      b.type === 'OPEN' ||
      b.deactivatedState === 'short' ||
      b.deactivatedState === 'open'
    ) {
      continue;
    }
    const pStart = rb.points[rb.symbolSegIdx];
    const pEnd = rb.points[rb.symbolSegIdx + 1];
    if (!pStart || !pEnd) continue;

    const ix0 = findNearestLevelIdx(pStart.x, xLevels);
    const ix1 = findNearestLevelIdx(pEnd.x, xLevels);
    const iy0 = findNearestLevelIdx(pStart.y, yLevels);
    const iy1 = findNearestLevelIdx(pEnd.y, yLevels);

    if (Math.abs(ix1 - ix0) >= Math.abs(iy1 - iy0) && ix0 !== ix1) {
      const lo = Math.min(ix0, ix1);
      const hi = Math.max(ix0, ix1);
      if (hi - lo === 1) compMinGapX[lo] = 4;
    } else if (iy0 !== iy1) {
      const lo = Math.min(iy0, iy1);
      const hi = Math.max(iy0, iy1);
      if (hi - lo === 1) compMinGapY[lo] = 4;
    }
  }

  const buildAxisGrid = (
    levels: number[],
    minGaps: number[],
    availPx: number,
  ): number[] => {
    if (levels.length === 0) return [];
    if (levels.length === 1) return [48];

    // Keep imported circuits at a compact textbook scale (~0.65x) anchored near top-left (48, 48)
    // instead of stretching them across the entire viewport canvas.
    const maxAvailSteps = Math.max(8, Math.floor((availPx - 96) / GRID_SIZE));
    const gaps: number[] = [];
    for (let i = 0; i < levels.length - 1; i++) {
      const rawGap = Math.max(0, levels[i + 1] - levels[i]);
      const scaledSteps = Math.round((rawGap * 0.65) / GRID_SIZE);
      const bounded = Math.min(Math.max(minGaps[i], 5), Math.max(minGaps[i], scaledSteps));
      gaps.push(bounded);
    }

    let totalSteps = gaps.reduce((s, g) => s + g, 0);
    while (totalSteps > maxAvailSteps) {
      let reduced = false;
      for (let i = 0; i < gaps.length; i++) {
        if (gaps[i] > minGaps[i] && totalSteps > maxAvailSteps) {
          gaps[i] -= 1;
          totalSteps -= 1;
          reduced = true;
        }
      }
      if (!reduced) break;
    }

    const startPx = 48;
    const coords = [startPx];
    for (const g of gaps) {
      coords.push(coords[coords.length - 1] + g * GRID_SIZE);
    }
    return coords;
  };

  const mappedX = buildAxisGrid(xLevels, compMinGapX, Math.max(440, canvasWidth));
  const mappedY = buildAxisGrid(yLevels, compMinGapY, Math.max(360, canvasHeight));

  const mapPoint = (pt: WirePoint): WirePoint => ({
    x: mappedX[findNearestLevelIdx(pt.x, xLevels)] ?? 48,
    y: mappedY[findNearestLevelIdx(pt.y, yLevels)] ?? 48,
  });

  const minMappedX = mappedX.length > 0 ? Math.min(...mappedX) : 48;
  const maxMappedY = mappedY.length > 0 ? Math.max(...mappedY) : 240;

  const components: PlacedComponent[] = [];
  const wires: ScratchWire[] = [];
  const usedCenters = new Set<string>();
  let seq = 1;

  const pushWire = (pts: WirePoint[]) => {
    const clean = simplifyOrthogonalPolyline(pts);
    if (clean.length < 2) return;
    wires.push({ id: `imp-w-${seq++}`, points: clean });
  };

  for (const rb of rawBranches) {
    const { branch, points, symbolSegIdx } = rb;
    if (points.length < 2) continue;

    if (branch.type === 'OPEN' || branch.deactivatedState === 'open') {
      continue;
    }

    const rawSymStart = points[symbolSegIdx];
    const rawSymEnd = points[symbolSegIdx + 1];

    const mappedRaw = points.map(mapPoint);
    const deduped: WirePoint[] = [];
    let mappedSymIdx = -1;
    for (let i = 0; i < mappedRaw.length; i++) {
      const mp = mappedRaw[i];
      const prev = deduped[deduped.length - 1];
      if (!prev || Math.hypot(mp.x - prev.x, mp.y - prev.y) >= 0.5) {
        deduped.push(mp);
      }
      if (i === symbolSegIdx && rawSymStart && rawSymEnd) {
        const ms = mapPoint(rawSymStart);
        const me = mapPoint(rawSymEnd);
        if (Math.hypot(me.x - ms.x, me.y - ms.y) >= 0.5) {
          mappedSymIdx = Math.max(0, deduped.length - 1);
        }
      }
    }
    if (deduped.length < 2) continue;

    if (
      branch.type === 'WIRE' ||
      branch.type === 'SHORT' ||
      branch.deactivatedState === 'short' ||
      branch.transientMode === 'short-ind'
    ) {
      pushWire(deduped);
      continue;
    }

    const stampKind = mapBranchTypeToStamp(branch);
    if (!stampKind) {
      continue;
    }

    if (mappedSymIdx < 0 || mappedSymIdx >= deduped.length - 1) {
      // Fall back to longest segment
      let longestLen = -1;
      mappedSymIdx = 0;
      for (let i = 0; i < deduped.length - 1; i++) {
        const len = Math.hypot(
          deduped[i + 1].x - deduped[i].x,
          deduped[i + 1].y - deduped[i].y,
        );
        if (len > longestLen) {
          longestLen = len;
          mappedSymIdx = i;
        }
      }
    }

    const pStart = deduped[mappedSymIdx];
    const pEnd = deduped[mappedSymIdx + 1];
    const dx = pEnd.x - pStart.x;
    const dy = pEnd.y - pStart.y;
    const isHorizontal = Math.abs(dx) >= Math.abs(dy);

    let mx = snapToGrid((pStart.x + pEnd.x) / 2);
    let my = snapToGrid((pStart.y + pEnd.y) / 2);
    if (isHorizontal) {
      const lo = Math.min(pStart.x, pEnd.x) + GRID_SIZE;
      const hi = Math.max(pStart.x, pEnd.x) - GRID_SIZE;
      if (lo <= hi) mx = Math.max(lo, Math.min(hi, mx));
    } else {
      const lo = Math.min(pStart.y, pEnd.y) + GRID_SIZE;
      const hi = Math.max(pStart.y, pEnd.y) - GRID_SIZE;
      if (lo <= hi) my = Math.max(lo, Math.min(hi, my));
    }

    const centerKey = `${mx},${my}`;
    if (usedCenters.has(centerKey)) {
      if (isHorizontal) {
        const altRight = mx + GRID_SIZE;
        const altLeft = mx - GRID_SIZE;
        if (altRight <= Math.max(pStart.x, pEnd.x) - GRID_SIZE && !usedCenters.has(`${altRight},${my}`)) {
          mx = altRight;
        } else if (altLeft >= Math.min(pStart.x, pEnd.x) + GRID_SIZE && !usedCenters.has(`${altLeft},${my}`)) {
          mx = altLeft;
        }
      } else {
        const altDown = my + GRID_SIZE;
        const altUp = my - GRID_SIZE;
        if (altDown <= Math.max(pStart.y, pEnd.y) - GRID_SIZE && !usedCenters.has(`${mx},${altDown}`)) {
          my = altDown;
        } else if (altUp >= Math.min(pStart.y, pEnd.y) + GRID_SIZE && !usedCenters.has(`${mx},${altUp}`)) {
          my = altUp;
        }
      }
    }
    usedCenters.add(`${mx},${my}`);

    let rotation: 0 | 90 | 180 | 270 = isHorizontal ? 0 : 90;
    if (stampKind === 'vsource') {
      if (isHorizontal) {
        const plusRight = dx > 0 ? Boolean(branch.polarityFlipped) : !branch.polarityFlipped;
        rotation = plusRight ? 180 : 0;
      } else {
        const plusBottom = dy > 0 ? Boolean(branch.polarityFlipped) : !branch.polarityFlipped;
        rotation = plusBottom ? 270 : 90;
      }
    } else if (stampKind === 'isource') {
      if (isHorizontal) {
        const arrowRight = dx > 0 ? !branch.currentArrowReversed : Boolean(branch.currentArrowReversed);
        rotation = arrowRight ? 0 : 180;
      } else {
        const arrowDown = dy > 0 ? !branch.currentArrowReversed : Boolean(branch.currentArrowReversed);
        rotation = arrowDown ? 90 : 270;
      }
    } else if (isHorizontal && my >= maxMappedY - 4) {
      rotation = 180;
    } else if (!isHorizontal && mx <= minMappedX + 4) {
      rotation = 270;
    }

    const comp: PlacedComponent = {
      id: `imp-c-${seq++}`,
      kind: stampKind,
      x: mx,
      y: my,
      rotation,
      label: formatImportedBranchValue(branch),
    };
    components.push(comp);

    const terms = getComponentTerminals(comp);
    // Align terminal order so terms[0] is closer to pStart and terms[1] is closer to pEnd
    const d0Start = Math.hypot(terms[0].x - pStart.x, terms[0].y - pStart.y);
    const d1Start = Math.hypot(terms[1].x - pStart.x, terms[1].y - pStart.y);
    const nearStart = d0Start <= d1Start ? terms[0] : terms[1];
    const nearEnd = d0Start <= d1Start ? terms[1] : terms[0];

    if (mappedSymIdx > 0) {
      pushWire([...deduped.slice(0, mappedSymIdx + 1), nearStart]);
    } else {
      pushWire([pStart, nearStart]);
    }

    if (mappedSymIdx + 1 < deduped.length - 1) {
      pushWire([nearEnd, ...deduped.slice(mappedSymIdx + 1)]);
    } else {
      pushWire([nearEnd, pEnd]);
    }
  }

  for (const node of netlist.nodes) {
    const mp = mapPoint({ x: node.x, y: node.y });
    if (node.isGround) {
      components.push({
        id: `imp-c-${seq++}`,
        kind: 'ground',
        x: mp.x,
        y: mp.y,
        rotation: 0,
        label: '',
      });
    } else if (node.showBadge) {
      components.push({
        id: `imp-c-${seq++}`,
        kind: 'node',
        x: mp.x,
        y: mp.y,
        rotation: 0,
        label: node.label,
      });
    }
  }

  if (netlist.portNodes) {
    netlist.portNodes.forEach((pid, idx) => {
      const pn = nodeMap.get(pid);
      if (!pn) return;
      const mp = mapPoint({ x: pn.x, y: pn.y });
      const portEnd = { x: mp.x + GRID_SIZE * 2, y: mp.y };
      pushWire([mp, portEnd]);
      components.push({
        id: `imp-c-${seq++}`,
        kind: 'node',
        x: portEnd.x,
        y: portEnd.y,
        rotation: 0,
        label: idx === 0 ? 'a' : 'b',
      });
    });
  }

  return { strokes: [], components, wires };
}

export function loadScratchpadPrefs(): ScratchpadPreferences {
  if (typeof localStorage === 'undefined') return DEFAULT_SCRATCHPAD_PREFS;
  try {
    const raw = localStorage.getItem(SCRATCHPAD_PREFS_KEY);
    if (!raw) return DEFAULT_SCRATCHPAD_PREFS;
    return { ...DEFAULT_SCRATCHPAD_PREFS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SCRATCHPAD_PREFS;
  }
}

export function saveScratchpadPrefs(prefs: ScratchpadPreferences): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(SCRATCHPAD_PREFS_KEY, JSON.stringify(prefs));
}

export function loadScratchpadLibrary(): SavedScratchpad[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SCRATCHPAD_LIBRARY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLibrary(list: SavedScratchpad[]): SavedScratchpad[] {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SCRATCHPAD_LIBRARY_KEY, JSON.stringify(list));
  }
  return list;
}

export function pruneExpiredTrashedScratchpads(
  items: TrashedScratchpad[],
  now = Date.now(),
): TrashedScratchpad[] {
  return items
    .filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        item.pad &&
        typeof item.expiresAt === 'number' &&
        item.expiresAt > now,
    )
    .sort((a, b) => b.deletedAt - a.deletedAt);
}

function writeTrash(list: TrashedScratchpad[]): TrashedScratchpad[] {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SCRATCHPAD_TRASH_KEY, JSON.stringify(list));
  }
  return list;
}

export function loadTrashedScratchpads(now = Date.now()): TrashedScratchpad[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SCRATCHPAD_TRASH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const pruned = pruneExpiredTrashedScratchpads(parsed, now);
    if (pruned.length !== parsed.length) {
      writeTrash(pruned);
    }
    return pruned;
  } catch {
    return [];
  }
}

export function saveScratchpadToLibrary(pad: SavedScratchpad): SavedScratchpad[] {
  const existing = loadScratchpadLibrary();
  const idx = existing.findIndex((p) => p.id === pad.id);
  const next =
    idx >= 0 ? existing.map((p) => (p.id === pad.id ? pad : p)) : [pad, ...existing];
  next.sort((a, b) => b.updatedAt - a.updatedAt);
  return writeLibrary(next);
}

export function deleteScratchpadFromLibrary(id: string, now = Date.now()): SavedScratchpad[] {
  const existing = loadScratchpadLibrary();
  const target = existing.find((p) => p.id === id);
  if (target) {
    const currentTrash = loadTrashedScratchpads(now).filter((t) => t.pad.id !== target.id);
    const trashed: TrashedScratchpad = {
      pad: target,
      deletedAt: now,
      expiresAt: now + SCRATCHPAD_TRASH_RETENTION_MS,
    };
    writeTrash([trashed, ...currentTrash]);
  }
  const next = existing.filter((p) => p.id !== id);
  return writeLibrary(next);
}

export function restoreScratchpadFromTrash(
  id: string,
  now = Date.now(),
): { library: SavedScratchpad[]; trash: TrashedScratchpad[] } {
  const currentTrash = loadTrashedScratchpads(now);
  const entry = currentTrash.find((t) => t.pad.id === id);
  if (!entry) {
    return { library: loadScratchpadLibrary(), trash: currentTrash };
  }
  const library = saveScratchpadToLibrary({ ...entry.pad, updatedAt: now });
  const trash = writeTrash(currentTrash.filter((t) => t.pad.id !== id));
  return { library, trash };
}

export function permanentlyDeleteTrashedScratchpad(id: string): TrashedScratchpad[] {
  const next = loadTrashedScratchpads().filter((t) => t.pad.id !== id);
  return writeTrash(next);
}

export function emptyScratchpadTrash(): TrashedScratchpad[] {
  return writeTrash([]);
}

export function renameScratchpadInLibrary(id: string, title: string): SavedScratchpad[] {
  const clean = title.trim();
  if (!clean) return loadScratchpadLibrary();
  const next = loadScratchpadLibrary().map((p) =>
    p.id === id ? { ...p, title: clean, updatedAt: Date.now() } : p,
  );
  return writeLibrary(next);
}

export function exportScratchpadToJson(pad: SavedScratchpad): string {
  return JSON.stringify({ format: 'skewl-scratchpad-v1', ...pad }, null, 2);
}

export function parseImportedScratchpadJson(raw: string): SavedScratchpad | null {
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return null;
    if (!Array.isArray(obj.pages) || obj.pages.length === 0) return null;
    const pattern: PaperPattern =
      obj.pattern === 'grid' || obj.pattern === 'lined' || obj.pattern === 'dot' || obj.pattern === 'blank'
        ? obj.pattern
        : 'grid';
    const tone: PaperTone = obj.tone === 'dark' || obj.tone === 'light' ? obj.tone : 'light';
    const pages: ScratchPageData[] = obj.pages.map((pg: unknown) => {
      const pObj = (pg && typeof pg === 'object' ? pg : {}) as Partial<ScratchPageData>;
      const rawWires = Array.isArray(pObj.wires) ? pObj.wires : [];
      const wires: ScratchWire[] = rawWires
        .filter((w): w is ScratchWire => Boolean(w && typeof w === 'object' && Array.isArray(w.points)))
        .map((w, idx) => ({
          id: typeof w.id === 'string' && w.id ? w.id : `w-${Date.now()}-${idx}`,
          points: w.points
            .filter((pt) => pt && typeof pt.x === 'number' && typeof pt.y === 'number')
            .map((pt) => ({ x: pt.x, y: pt.y })),
          inkId: typeof w.inkId === 'string' ? w.inkId : undefined,
          color: typeof w.color === 'string' ? w.color : undefined,
        }));
      return {
        strokes: Array.isArray(pObj.strokes) ? pObj.strokes : [],
        components: Array.isArray(pObj.components) ? pObj.components : [],
        wires,
      };
    });
    return {
      id: typeof obj.id === 'string' && obj.id ? obj.id : `pad-${Date.now()}`,
      title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : 'Imported Scratchpad',
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
      contextLabel: typeof obj.contextLabel === 'string' ? obj.contextLabel : undefined,
      pattern,
      tone,
      pages,
    };
  } catch {
    return null;
  }
}

export function triggerTextDownload(filename: string, content: string, mime = 'application/json'): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportPageToPng(
  page: ScratchPageData,
  width: number,
  height: number,
  pattern: PaperPattern,
  tone: PaperTone,
  filename: string,
): void {
  if (typeof document === 'undefined') return;
  const safeW = Math.max(480, Math.round(width));
  const safeH = Math.max(360, Math.round(height));
  const scale = 2;

  const out = document.createElement('canvas');
  out.width = safeW * scale;
  out.height = safeH * scale;
  const outCtx = out.getContext('2d');
  if (!outCtx) return;

  outCtx.save();
  outCtx.scale(scale, scale);
  drawPaperBackground(outCtx, safeW, safeH, pattern, tone);
  outCtx.restore();

  // Separate ink layer so destination-out eraser never clears paper lines
  const ink = document.createElement('canvas');
  ink.width = safeW * scale;
  ink.height = safeH * scale;
  const inkCtx = ink.getContext('2d');
  if (inkCtx) {
    inkCtx.scale(scale, scale);
    for (const s of page.strokes) {
      drawSmoothStroke(inkCtx, s, tone);
    }
    outCtx.drawImage(ink, 0, 0);
  }

  outCtx.save();
  outCtx.scale(scale, scale);
  const wires = page.wires ?? [];
  for (const w of wires) {
    drawWireToCanvas(outCtx, w, tone);
  }
  const juncColor = tone === 'dark' ? '#F4EFE2' : '#1E1915';
  outCtx.fillStyle = juncColor;
  for (const j of computeWireJunctions(wires)) {
    outCtx.beginPath();
    outCtx.arc(j.x, j.y, 3.2, 0, Math.PI * 2);
    outCtx.fill();
  }
  for (const comp of page.components) {
    drawCircuitStampToCanvas(outCtx, comp, tone);
  }
  outCtx.restore();

  const dataUrl = out.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/* ---------- Component Hit-Testing, Eraser Deletion & Connected Circuit Group Selection ---------- */

export interface GroupBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface CircuitGroupSelection {
  compIds: string[];
  wireIds: string[];
  bounds: GroupBounds;
}

export function isPointOverComponent(
  pt: WirePoint,
  comp: PlacedComponent,
  padding = 0,
): boolean {
  const dx = pt.x - comp.x;
  const dy = pt.y - comp.y;
  const rad = (-comp.rotation * Math.PI) / 180;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);

  if (isTraceStampKind(comp.kind)) {
    const { halfW, halfH } = getTraceStampHalfBox(comp.kind);
    return Math.abs(lx) <= halfW + padding && Math.abs(ly) <= halfH + padding;
  }
  if (comp.kind === 'node') {
    return Math.hypot(lx, ly) <= 10 + padding;
  }
  if (comp.kind === 'ground') {
    return lx >= -15 - padding && lx <= 15 + padding && ly >= -6 - padding && ly <= 22 + padding;
  }
  const halfLen = 25 + padding;
  const halfCross = 15 + padding;
  return Math.abs(lx) <= halfLen && Math.abs(ly) <= halfCross;
}

export function doesStrokeIntersectComponent(
  strokePoints: StrokePoint[],
  comp: PlacedComponent,
  radius: number,
): boolean {
  if (strokePoints.length === 0) return false;
  for (let i = 0; i < strokePoints.length; i++) {
    const pt = strokePoints[i];
    if (isPointOverComponent(pt, comp, radius)) return true;
    if (i > 0) {
      const prev = strokePoints[i - 1];
      const mid = { x: (prev.x + pt.x) / 2, y: (prev.y + pt.y) / 2 };
      if (isPointOverComponent(mid, comp, radius)) return true;
    }
  }
  return false;
}

export function findComponentAtPoint(
  pt: WirePoint,
  components: PlacedComponent[],
  padding = 8,
): PlacedComponent | null {
  for (let i = components.length - 1; i >= 0; i--) {
    if (isPointOverComponent(pt, components[i], padding)) {
      return components[i];
    }
  }
  return null;
}

function getComponentBox(comp: PlacedComponent): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  if (isTraceStampKind(comp.kind)) {
    const { halfW, halfH } = getTraceStampHalfBox(comp.kind);
    const isVert = comp.rotation === 90 || comp.rotation === 270;
    const rx = isVert ? halfH : halfW;
    const ry = isVert ? halfW : halfH;
    return { minX: comp.x - rx, minY: comp.y - ry, maxX: comp.x + rx, maxY: comp.y + ry };
  }
  if (comp.kind === 'node') {
    return { minX: comp.x - 10, minY: comp.y - 10, maxX: comp.x + 10, maxY: comp.y + 10 };
  }
  if (comp.kind === 'ground') {
    return { minX: comp.x - 14, minY: comp.y - 6, maxX: comp.x + 14, maxY: comp.y + 22 };
  }
  const isVert = comp.rotation === 90 || comp.rotation === 270;
  const rx = isVert ? 16 : 24;
  const ry = isVert ? 24 : 16;
  return { minX: comp.x - rx, minY: comp.y - ry, maxX: comp.x + rx, maxY: comp.y + ry };
}

export function getCircuitGroupBounds(
  compIds: string[],
  wireIds: string[],
  page: ScratchPageData,
): GroupBounds {
  const compSet = new Set(compIds);
  const wireSet = new Set(wireIds);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const c of page.components) {
    if (!compSet.has(c.id)) continue;
    const box = getComponentBox(c);
    minX = Math.min(minX, box.minX);
    minY = Math.min(minY, box.minY);
    maxX = Math.max(maxX, box.maxX);
    maxY = Math.max(maxY, box.maxY);
  }
  for (const w of page.wires ?? []) {
    if (!wireSet.has(w.id)) continue;
    for (const pt of w.points) {
      minX = Math.min(minX, pt.x);
      minY = Math.min(minY, pt.y);
      maxX = Math.max(maxX, pt.x);
      maxY = Math.max(maxY, pt.y);
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: GRID_SIZE, maxY: GRID_SIZE, width: GRID_SIZE, height: GRID_SIZE };
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(GRID_SIZE, maxX - minX),
    height: Math.max(GRID_SIZE, maxY - minY),
  };
}

function pointTouchesWire(pt: WirePoint, wire: ScratchWire, tol = 6): boolean {
  for (let i = 0; i < wire.points.length; i++) {
    const wp = wire.points[i];
    if (Math.hypot(pt.x - wp.x, pt.y - wp.y) <= tol) return true;
    if (i > 0 && pointToSegmentDistance(pt, wire.points[i - 1], wp) <= tol) return true;
  }
  return false;
}

function wiresConnect(a: ScratchWire, b: ScratchWire, tol = 6): boolean {
  for (const pt of a.points) {
    if (pointTouchesWire(pt, b, tol)) return true;
  }
  for (const pt of b.points) {
    if (pointTouchesWire(pt, a, tol)) return true;
  }
  return false;
}

export function findConnectedCircuitGroup(
  startCompId: string,
  page: ScratchPageData,
  tol = 6,
): CircuitGroupSelection | null {
  const startComp = page.components.find((c) => c.id === startCompId);
  if (!startComp) return null;

  const wires = page.wires ?? [];
  const compIds = new Set<string>([startComp.id]);
  const wireIds = new Set<string>();
  const compTermsCache = new Map<string, WirePoint[]>();
  for (const c of page.components) {
    compTermsCache.set(c.id, getComponentTerminals(c));
  }

  let changed = true;
  while (changed) {
    changed = false;

    for (const cId of Array.from(compIds)) {
      const terms = compTermsCache.get(cId) ?? [];
      for (const other of page.components) {
        if (compIds.has(other.id)) continue;
        const otherTerms = compTermsCache.get(other.id) ?? [];
        const touches = terms.some((t1) =>
          otherTerms.some((t2) => Math.hypot(t1.x - t2.x, t1.y - t2.y) <= tol),
        );
        if (touches) {
          compIds.add(other.id);
          changed = true;
        }
      }
      for (const w of wires) {
        if (wireIds.has(w.id)) continue;
        if (terms.some((t) => pointTouchesWire(t, w, tol))) {
          wireIds.add(w.id);
          changed = true;
        }
      }
    }

    for (const wId of Array.from(wireIds)) {
      const wire = wires.find((w) => w.id === wId);
      if (!wire) continue;
      for (const c of page.components) {
        if (compIds.has(c.id)) continue;
        const terms = compTermsCache.get(c.id) ?? [];
        if (terms.some((t) => pointTouchesWire(t, wire, tol))) {
          compIds.add(c.id);
          changed = true;
        }
      }
      for (const otherWire of wires) {
        if (wireIds.has(otherWire.id)) continue;
        if (wiresConnect(wire, otherWire, tol)) {
          wireIds.add(otherWire.id);
          changed = true;
        }
      }
    }
  }

  const compList = Array.from(compIds);
  const wireList = Array.from(wireIds);
  return {
    compIds: compList,
    wireIds: wireList,
    bounds: getCircuitGroupBounds(compList, wireList, page),
  };
}

export function translateCircuitGroup(
  page: ScratchPageData,
  compIds: string[],
  wireIds: string[],
  dx: number,
  dy: number,
): ScratchPageData {
  const compSet = new Set(compIds);
  const wireSet = new Set(wireIds);
  return {
    ...page,
    components: page.components.map((c) =>
      compSet.has(c.id) ? { ...c, x: c.x + dx, y: c.y + dy } : c,
    ),
    wires: (page.wires ?? []).map((w) =>
      wireSet.has(w.id)
        ? { ...w, points: w.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })) }
        : w,
    ),
  };
}

export function resizeCircuitGroup(
  page: ScratchPageData,
  compIds: string[],
  wireIds: string[],
  fromBounds: GroupBounds,
  toBounds: GroupBounds,
  snap = true,
): ScratchPageData {
  const compSet = new Set(compIds);
  const wireSet = new Set(wireIds);
  const srcW = Math.max(1, fromBounds.width);
  const srcH = Math.max(1, fromBounds.height);
  const dstW = Math.max(GRID_SIZE * 2, toBounds.width);
  const dstH = Math.max(GRID_SIZE * 2, toBounds.height);

  const mapCoord = (pt: WirePoint): WirePoint => {
    const nx = toBounds.minX + ((pt.x - fromBounds.minX) / srcW) * dstW;
    const ny = toBounds.minY + ((pt.y - fromBounds.minY) / srcH) * dstH;
    return snap ? { x: snapToGrid(nx), y: snapToGrid(ny) } : { x: Math.round(nx), y: Math.round(ny) };
  };

  const terminalLinks: Array<{ oldPt: WirePoint; newPt: WirePoint }> = [];
  const nextComponents = page.components.map((c) => {
    if (!compSet.has(c.id)) return c;
    const oldTerms = getComponentTerminals(c);
    const mappedCenter = mapCoord({ x: c.x, y: c.y });
    const nextComp: PlacedComponent = { ...c, x: mappedCenter.x, y: mappedCenter.y };
    const newTerms = getComponentTerminals(nextComp);
    for (let i = 0; i < oldTerms.length && i < newTerms.length; i++) {
      terminalLinks.push({ oldPt: oldTerms[i], newPt: newTerms[i] });
    }
    return nextComp;
  });

  const nextWires = (page.wires ?? []).map((w) => {
    if (!wireSet.has(w.id)) return w;
    const mappedPts = w.points.map((pt) => {
      for (const link of terminalLinks) {
        if (Math.hypot(pt.x - link.oldPt.x, pt.y - link.oldPt.y) <= 6) {
          return { ...link.newPt };
        }
      }
      return mapCoord(pt);
    });
    return { ...w, points: mappedPts };
  });

  return {
    ...page,
    components: nextComponents,
    wires: nextWires,
  };
}

export function duplicateCircuitGroup(
  page: ScratchPageData,
  compIds: string[],
  wireIds: string[],
  offsetX = GRID_SIZE * 2,
  offsetY = GRID_SIZE * 2,
): { nextPage: ScratchPageData; newCompIds: string[]; newWireIds: string[] } {
  const compSet = new Set(compIds);
  const wireSet = new Set(wireIds);
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const newComps: PlacedComponent[] = [];
  const newWires: ScratchWire[] = [];

  let cSeq = 1;
  for (const c of page.components) {
    if (!compSet.has(c.id)) continue;
    newComps.push({
      ...c,
      id: `cmp-${stamp}-${cSeq++}`,
      x: c.x + offsetX,
      y: c.y + offsetY,
    });
  }

  let wSeq = 1;
  for (const w of page.wires ?? []) {
    if (!wireSet.has(w.id)) continue;
    newWires.push({
      ...w,
      id: `wire-${stamp}-${wSeq++}`,
      points: w.points.map((pt) => ({ x: pt.x + offsetX, y: pt.y + offsetY })),
    });
  }

  return {
    nextPage: {
      ...page,
      components: [...page.components, ...newComps],
      wires: [...(page.wires ?? []), ...newWires],
    },
    newCompIds: newComps.map((c) => c.id),
    newWireIds: newWires.map((w) => w.id),
  };
}

export function deleteCircuitGroup(
  page: ScratchPageData,
  compIds: string[],
  wireIds: string[],
): ScratchPageData {
  const compSet = new Set(compIds);
  const wireSet = new Set(wireIds);
  return {
    ...page,
    components: page.components.filter((c) => !compSet.has(c.id)),
    wires: (page.wires ?? []).filter((w) => !wireSet.has(w.id)),
  };
}

/* ---------- Clipboard Serialization, Paste & Marquee Selection ---------- */

export const SCRATCHPAD_CLIPBOARD_MIME = 'application/x-skewl-scratchpad';
export const SCRATCHPAD_CLIPBOARD_PREFIX = 'SKEWL_SCRATCHPAD_CLIPBOARD_V1:';

export interface ScratchpadClipboardPayload {
  version: 1;
  components: PlacedComponent[];
  wires: ScratchWire[];
  bounds: GroupBounds;
}

const VALID_STAMP_KINDS = new Set<string>(ALL_SCRATCH_STAMP_META.map((m) => m.kind));
let clipboardIdSeq = 1;

export function buildScratchpadClipboardPayload(
  page: ScratchPageData,
  compIds: string[],
  wireIds: string[],
): ScratchpadClipboardPayload | null {
  const compSet = new Set(compIds);
  const wireSet = new Set(wireIds);

  const components = page.components
    .filter((c) => compSet.has(c.id))
    .map((c) => ({ ...c }));
  const wires = (page.wires ?? [])
    .filter((w) => wireSet.has(w.id))
    .map((w) => ({
      ...w,
      points: w.points.map((pt) => ({ x: pt.x, y: pt.y })),
    }));

  if (components.length === 0 && wires.length === 0) {
    return null;
  }

  const foundPage: ScratchPageData = { strokes: [], components, wires };
  const bounds = getCircuitGroupBounds(
    components.map((c) => c.id),
    wires.map((w) => w.id),
    foundPage,
  );

  return {
    version: 1,
    components,
    wires,
    bounds,
  };
}

export function serializeScratchpadClipboard(payload: ScratchpadClipboardPayload): string {
  return `${SCRATCHPAD_CLIPBOARD_PREFIX}${JSON.stringify(payload)}`;
}

export function parseScratchpadClipboard(raw: string): ScratchpadClipboardPayload | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasPrefix = trimmed.startsWith(SCRATCHPAD_CLIPBOARD_PREFIX);
  const jsonText = hasPrefix ? trimmed.slice(SCRATCHPAD_CLIPBOARD_PREFIX.length).trim() : trimmed;
  if (!jsonText.startsWith('{')) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || !Array.isArray(obj.components) || !Array.isArray(obj.wires)) {
    return null;
  }

  const components: PlacedComponent[] = [];
  for (let i = 0; i < obj.components.length; i++) {
    const rawComp = obj.components[i];
    if (!rawComp || typeof rawComp !== 'object') continue;
    const c = rawComp as Record<string, unknown>;
    if (typeof c.kind !== 'string' || !VALID_STAMP_KINDS.has(c.kind)) continue;
    if (typeof c.x !== 'number' || !Number.isFinite(c.x)) continue;
    if (typeof c.y !== 'number' || !Number.isFinite(c.y)) continue;
    if (c.rotation !== 0 && c.rotation !== 90 && c.rotation !== 180 && c.rotation !== 270) {
      continue;
    }
    if (typeof c.label !== 'string') continue;

    components.push({
      id: typeof c.id === 'string' && c.id ? c.id : `clip-c-${i + 1}`,
      kind: c.kind as ScratchStampKind,
      x: c.x,
      y: c.y,
      rotation: c.rotation,
      label: c.label,
      ...(typeof c.labelLocked === 'boolean' ? { labelLocked: c.labelLocked } : {}),
    });
  }

  const wires: ScratchWire[] = [];
  for (let i = 0; i < obj.wires.length; i++) {
    const rawWire = obj.wires[i];
    if (!rawWire || typeof rawWire !== 'object') continue;
    const w = rawWire as Record<string, unknown>;
    if (!Array.isArray(w.points)) continue;
    const pts: WirePoint[] = [];
    let pointsValid = true;
    for (const rawPt of w.points) {
      if (!rawPt || typeof rawPt !== 'object') {
        pointsValid = false;
        break;
      }
      const p = rawPt as Record<string, unknown>;
      if (
        typeof p.x !== 'number' ||
        !Number.isFinite(p.x) ||
        typeof p.y !== 'number' ||
        !Number.isFinite(p.y)
      ) {
        pointsValid = false;
        break;
      }
      pts.push({ x: p.x, y: p.y });
    }
    if (!pointsValid || pts.length < 2) continue;

    wires.push({
      id: typeof w.id === 'string' && w.id ? w.id : `clip-w-${i + 1}`,
      points: pts,
      ...(typeof w.inkId === 'string' ? { inkId: w.inkId } : {}),
      ...(typeof w.color === 'string' ? { color: w.color } : {}),
    });
  }

  if (components.length === 0 && wires.length === 0) {
    return null;
  }

  const bounds = getCircuitGroupBounds(
    components.map((c) => c.id),
    wires.map((w) => w.id),
    { strokes: [], components, wires },
  );

  return {
    version: 1,
    components,
    wires,
    bounds,
  };
}

function clampUniformAxisOffset(
  desiredOffset: number,
  boundsMin: number,
  boundsMax: number,
  maxDim?: number,
): number {
  let offset = desiredOffset;
  if (maxDim !== undefined && Number.isFinite(maxDim) && maxDim > GRID_SIZE * 2) {
    const minOffset = GRID_SIZE - boundsMin;
    const maxOffset = maxDim - GRID_SIZE - boundsMax;
    if (minOffset <= maxOffset) {
      offset = Math.max(minOffset, Math.min(maxOffset, offset));
      if (desiredOffset % GRID_SIZE === 0) {
        const snapped = snapToGrid(offset);
        if (snapped >= minOffset && snapped <= maxOffset) {
          offset = snapped;
        }
      }
    } else {
      offset = minOffset;
    }
  }
  return Math.round(offset);
}

export function pasteScratchpadClipboard(
  page: ScratchPageData,
  payload: ScratchpadClipboardPayload,
  offsetX = GRID_SIZE * 2,
  offsetY = GRID_SIZE * 2,
  maxW?: number,
  maxH?: number,
): { nextPage: ScratchPageData; newCompIds: string[]; newWireIds: string[] } {
  const srcBounds = getCircuitGroupBounds(
    payload.components.map((c) => c.id),
    payload.wires.map((w) => w.id),
    { strokes: [], components: payload.components, wires: payload.wires },
  );

  const dx = clampUniformAxisOffset(offsetX, srcBounds.minX, srcBounds.maxX, maxW);
  const dy = clampUniformAxisOffset(offsetY, srcBounds.minY, srcBounds.maxY, maxH);

  const batchStamp = `${Date.now()}-${clipboardIdSeq++}-${Math.random().toString(36).slice(2, 6)}`;
  let cSeq = 1;
  const newComps: PlacedComponent[] = payload.components.map((c) => ({
    ...c,
    id: `cmp-${batchStamp}-${cSeq++}`,
    x: c.x + dx,
    y: c.y + dy,
  }));

  let wSeq = 1;
  const newWires: ScratchWire[] = payload.wires.map((w) => ({
    ...w,
    id: `wire-${batchStamp}-${wSeq++}`,
    points: w.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })),
  }));

  return {
    nextPage: {
      ...page,
      components: [...page.components, ...newComps],
      wires: [...(page.wires ?? []), ...newWires],
    },
    newCompIds: newComps.map((c) => c.id),
    newWireIds: newWires.map((w) => w.id),
  };
}

function doesSegmentIntersectRect(
  a: WirePoint,
  b: WirePoint,
  rect: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, a.x - rect.minX],
    [dx, rect.maxX - a.x],
    [-dy, a.y - rect.minY],
    [dy, rect.maxY - a.y],
  ];

  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

export function findItemsInMarqueeRect(
  page: ScratchPageData,
  rect: { minX: number; minY: number; maxX: number; maxY: number },
): { compIds: string[]; wireIds: string[] } {
  const norm = {
    minX: Math.min(rect.minX, rect.maxX),
    minY: Math.min(rect.minY, rect.maxY),
    maxX: Math.max(rect.minX, rect.maxX),
    maxY: Math.max(rect.minY, rect.maxY),
  };

  const compIds: string[] = [];
  for (const comp of page.components) {
    const box = getComponentBox(comp);
    if (
      box.maxX >= norm.minX &&
      box.minX <= norm.maxX &&
      box.maxY >= norm.minY &&
      box.minY <= norm.maxY
    ) {
      compIds.push(comp.id);
    }
  }

  const wireIds: string[] = [];
  for (const wire of page.wires ?? []) {
    const pts = wire.points;
    if (pts.length === 0) continue;
    let matched = false;
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      if (pt.x >= norm.minX && pt.x <= norm.maxX && pt.y >= norm.minY && pt.y <= norm.maxY) {
        matched = true;
        break;
      }
      if (i > 0 && doesSegmentIntersectRect(pts[i - 1], pt, norm)) {
        matched = true;
        break;
      }
    }
    if (matched) wireIds.push(wire.id);
  }

  return { compIds, wireIds };
}

/* ---------- Circuit-Aware Auto-Labeling (Isolation per Connected Circuit) ---------- */

const SUBSCRIPT_TO_ASCII: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
};

export function getAutoLabelPrefix(kind: ScratchStampKind): string | null {
  if (isTraceStampKind(kind)) return null;
  switch (kind) {
    case 'resistor':
      return 'R';
    case 'capacitor':
      return 'C';
    case 'inductor':
      return 'L';
    case 'vsource':
      return 'Vs';
    case 'isource':
      return 'Is';
    case 'dep-source':
      return 'Dep';
    case 'switch':
      return 'SW';
    case 'node':
      return 'v';
    case 'ground':
    case 'wire':
      return null;
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractAutoLabelIndex(label: string, prefix: string): number | null {
  if (!label || !prefix) return null;
  const normalized = label
    .trim()
    .split('')
    .map((ch) => SUBSCRIPT_TO_ASCII[ch] ?? ch)
    .join('');
  const re = new RegExp(`^${escapeRegExp(prefix)}_?([1-9]\\d*)(?![A-Za-z0-9_])`, 'i');
  const m = normalized.match(re);
  if (!m) return null;
  const idx = Number(m[1]);
  return Number.isInteger(idx) && idx >= 1 ? idx : null;
}

function isAutoManageableLabel(comp: PlacedComponent, prefix: string): boolean {
  if (comp.labelLocked) return false;
  const trimmed = comp.label.trim();
  if (!trimmed) return true;
  if (extractAutoLabelIndex(trimmed, prefix) !== null) return true;
  const normTrimmed = trimmed
    .split('')
    .map((ch) => SUBSCRIPT_TO_ASCII[ch] ?? ch)
    .join('')
    .toLowerCase();
  if (normTrimmed === prefix.toLowerCase()) return true;
  const meta = ALL_SCRATCH_STAMP_META.find((m) => m.kind === comp.kind);
  if (meta && trimmed === meta.defaultLabel) return true;
  return false;
}

/**
 * Updates auto-labels (R1, R2, C1, Vs1, etc.) for `candidateCompIds` based ONLY on components
 * electrically connected to each candidate in the same circuit group. Unconnected circuits on
 * the same scratchpad page remain isolated without label conflicts.
 */
export function resolveConnectedCircuitLabels(
  page: ScratchPageData,
  candidateCompIds: string[],
  tol = 6,
): ScratchPageData {
  if (candidateCompIds.length === 0) return page;
  let workingPage: ScratchPageData = {
    ...page,
    components: page.components.map((c) => ({ ...c })),
  };
  let changedAny = false;

  for (const cid of candidateCompIds) {
    const target = workingPage.components.find((c) => c.id === cid);
    if (!target) continue;
    const prefix = getAutoLabelPrefix(target.kind);
    if (!prefix) continue;
    if (!isAutoManageableLabel(target, prefix)) continue;

    const grp = findConnectedCircuitGroup(target.id, workingPage, tol);
    const groupIds = new Set(grp?.compIds ?? [target.id]);
    const usedIndices = new Set<number>();

    for (const other of workingPage.components) {
      if (other.id === target.id || !groupIds.has(other.id)) continue;
      if (other.kind !== target.kind) continue;
      const idx = extractAutoLabelIndex(other.label, prefix);
      if (idx !== null) usedIndices.add(idx);
    }

    const existingIdx = extractAutoLabelIndex(target.label, prefix);
    if (existingIdx !== null && !usedIndices.has(existingIdx)) {
      continue;
    }

    let nextIdx = 1;
    while (usedIndices.has(nextIdx)) nextIdx += 1;
    const nextLabel = `${prefix}${nextIdx}`;
    if (target.label !== nextLabel) {
      target.label = nextLabel;
      changedAny = true;
    }
  }

  return changedAny ? workingPage : page;
}

/**
 * Called after a wire is added that may join two previously separate components/sub-circuits.
 * Keeps existing older component indices intact and renumbers colliding newer/manageable ones.
 */
export function resolveLabelsAfterWireAdded(
  page: ScratchPageData,
  wire: ScratchWire,
  tol = 6,
): ScratchPageData {
  if (wire.points.length < 2) return page;
  const touchingCompIds: string[] = [];
  for (const c of page.components) {
    const terms = getComponentTerminals(c);
    if (terms.some((t) => pointTouchesWire(t, wire, tol))) {
      touchingCompIds.push(c.id);
    }
  }
  if (touchingCompIds.length === 0) return page;

  const grp = findConnectedCircuitGroup(touchingCompIds[0], page, tol);
  if (!grp || grp.compIds.length <= 1) return page;

  const groupSet = new Set(grp.compIds);
  const seenByKind = new Map<ScratchStampKind, Set<number>>();
  const collideIds: string[] = [];

  for (const comp of page.components) {
    if (!groupSet.has(comp.id)) continue;
    const prefix = getAutoLabelPrefix(comp.kind);
    if (!prefix) continue;
    let seen = seenByKind.get(comp.kind);
    if (!seen) {
      seen = new Set<number>();
      seenByKind.set(comp.kind, seen);
    }
    const idx = extractAutoLabelIndex(comp.label, prefix);
    if (idx !== null) {
      if (seen.has(idx) && isAutoManageableLabel(comp, prefix)) {
        collideIds.push(comp.id);
      } else {
        seen.add(idx);
      }
    } else if (isAutoManageableLabel(comp, prefix)) {
      collideIds.push(comp.id);
    }
  }

  if (collideIds.length === 0) return page;
  return resolveConnectedCircuitLabels(page, collideIds, tol);
}
