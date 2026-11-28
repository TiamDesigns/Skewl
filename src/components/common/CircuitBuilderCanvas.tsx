import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eraser,
  FlipHorizontal,
  MousePointer2,
  Redo2,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
  Waypoints,
  XCircle,
} from 'lucide-react';
import {
  buildTwoTerminalTask,
  type CircuitBuildTask,
  type CircuitGradeResult,
} from '../../engine/circuitBuilderGrader';
import {
  CIRCUIT_STAMP_META,
  collectSnapTargets,
  computeWireJunctions,
  findComponentAtPoint,
  findNearestSnapPoint,
  getComponentLabelPlacement,
  GRID_SIZE,
  resolveConnectedCircuitLabels,
  resolveLabelsAfterWireAdded,
  routeOrthogonalWire,
  snapComponentPosition,
  snapToGrid,
  type CircuitStampKind,
  type PlacedComponent,
  type ScratchPageData,
  type ScratchStampKind,
  type ScratchWire,
  type WirePoint,
} from '../../engine/scratchpadStore';
import { EngSvgText, EngText } from './EngText';
import { renderComponentSvgBody } from './ScratchPageSurface';

const CANVAS_W = 560;
const CANVAS_H = 312;

function clonePage(pg: ScratchPageData): ScratchPageData {
  return {
    strokes: [...(pg.strokes ?? [])],
    components: (pg.components ?? []).map((c) => ({ ...c })),
    wires: (pg.wires ?? []).map((w) => ({
      ...w,
      points: w.points.map((pt) => ({ ...pt })),
    })),
  };
}

function defaultPlaceholderForKind(kind: ScratchStampKind): string {
  switch (kind) {
    case 'vsource':
      return 'e.g. 12V';
    case 'isource':
      return 'e.g. 3A';
    case 'resistor':
      return 'e.g. 4Ω';
    case 'capacitor':
      return 'e.g. 1mF';
    case 'inductor':
      return 'e.g. 2H';
    default:
      return 'Value / Label';
  }
}

interface CircuitBuilderCanvasProps {
  task: CircuitBuildTask;
  value: ScratchPageData;
  onChange: (next: ScratchPageData) => void;
  disabled?: boolean;
  gradeResult?: CircuitGradeResult | null;
}

export const CircuitBuilderCanvas: React.FC<CircuitBuilderCanvasProps> = ({
  task,
  value,
  onChange,
  disabled = false,
  gradeResult,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const lastTapRef = useRef<{ compId: string; time: number } | null>(null);

  const [mode, setMode] = useState<'select' | 'wire' | 'erase'>('select');
  const [selectedCompId, setSelectedCompId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<ScratchPageData[]>([]);
  const [redoStack, setRedoStack] = useState<ScratchPageData[]>([]);
  const [snapIndicator, setSnapIndicator] = useState<WirePoint | null>(null);
  const [wirePreview, setWirePreview] = useState<{
    points: WirePoint[];
    startPt: WirePoint;
    endPt: WirePoint;
  } | null>(null);
  const [draggingStamp, setDraggingStamp] = useState<{
    kind: CircuitStampKind;
    x: number | null;
    y: number | null;
  } | null>(null);

  const lockedSet = useMemo(() => new Set(task.lockedCompIds), [task.lockedCompIds]);
  const wires = value.wires ?? [];
  const junctions = useMemo(() => computeWireJunctions(wires), [wires]);
  const visibleSnapNodes = useMemo(
    () => (mode === 'wire' || draggingStamp ? collectSnapTargets(value, undefined, false) : []),
    [mode, draggingStamp, value],
  );

  // Reset local selection/history cleanly when switching to a brand new task ID
  useEffect(() => {
    setSelectedCompId(null);
    setSelectedWireId(null);
    setUndoStack([]);
    setRedoStack([]);
    setWirePreview(null);
    setSnapIndicator(null);
    setMode('select');
  }, [task.id]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
    };
  }, []);

  const commitPage = (nextPage: ScratchPageData) => {
    if (disabled) return;
    setUndoStack((prev) => [...prev.slice(-24), clonePage(value)]);
    setRedoStack([]);
    onChange(nextPage);
  };

  const toCanvasCoords = (clientX: number, clientY: number): WirePoint | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * CANVAS_W,
      y: ((clientY - rect.top) / rect.height) * CANVAS_H,
    };
  };

  const isInsideSvg = (clientX: number, clientY: number): boolean => {
    const svg = svgRef.current;
    if (!svg) return false;
    const rect = svg.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  };

  const handleUndo = () => {
    if (disabled || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, clonePage(value)]);
    onChange(prev);
    setSelectedCompId(null);
    setSelectedWireId(null);
  };

  const handleRedo = () => {
    if (disabled || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, clonePage(value)]);
    onChange(next);
    setSelectedCompId(null);
    setSelectedWireId(null);
  };

  const handleReset = () => {
    if (disabled) return;
    commitPage(clonePage(task.starterPage));
    setSelectedCompId(null);
    setSelectedWireId(null);
  };

  const rotateComponent = (compId: string, degrees: 90 | 180 = 90) => {
    if (disabled || lockedSet.has(compId)) return;
    commitPage({
      ...value,
      components: value.components.map((c) =>
        c.id === compId
          ? { ...c, rotation: (((c.rotation + degrees) % 360) as 0 | 90 | 180 | 270) }
          : c,
      ),
    });
  };

  const deleteComponent = (compId: string) => {
    if (disabled || lockedSet.has(compId)) return;
    commitPage({
      ...value,
      components: value.components.filter((c) => c.id !== compId),
    });
    if (selectedCompId === compId) setSelectedCompId(null);
  };

  const deleteWire = (wireId: string) => {
    if (disabled) return;
    commitPage({
      ...value,
      wires: wires.filter((w) => w.id !== wireId),
    });
    if (selectedWireId === wireId) setSelectedWireId(null);
  };

  const beginWireRoute = (startPtRaw: WirePoint, pointerId: number) => {
    if (disabled) return;
    const targets = collectSnapTargets(value, undefined, false);
    const snapStart = findNearestSnapPoint(startPtRaw, targets, 18);
    const startPt = snapStart ?? { x: snapToGrid(startPtRaw.x), y: snapToGrid(startPtRaw.y) };
    const rawPts: WirePoint[] = [startPt];
    setWirePreview({ points: [startPt], startPt, endPt: startPt });
    setSnapIndicator(snapStart);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const pt = toCanvasCoords(ev.clientX, ev.clientY);
      if (!pt) return;
      const last = rawPts[rawPts.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 2) {
        rawPts.push(pt);
      }
      const nearEnd = findNearestSnapPoint(pt, targets, 18);
      const endPt = nearEnd ?? { x: snapToGrid(pt.x), y: snapToGrid(pt.y) };
      const routed = routeOrthogonalWire(rawPts, startPt, endPt, value.components);
      setWirePreview({ points: routed, startPt, endPt });
      setSnapIndicator(nearEnd);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (cleanupRef.current === cleanup) cleanupRef.current = null;
      setWirePreview(null);
      setSnapIndicator(null);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      const pt = toCanvasCoords(ev.clientX, ev.clientY) ?? startPt;
      const nearEnd = findNearestSnapPoint(pt, targets, 18);
      const endPt = nearEnd ?? { x: snapToGrid(pt.x), y: snapToGrid(pt.y) };
      const routed = routeOrthogonalWire(rawPts, startPt, endPt, value.components);
      if (routed.length >= 2) {
        const newWire: ScratchWire = {
          id: `cb-w-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          points: routed,
        };
        const nextWithWire: ScratchPageData = {
          ...value,
          wires: [...wires, newWire],
        };
        commitPage(resolveLabelsAfterWireAdded(nextWithWire, newWire));
      }
    };

    cleanupRef.current?.();
    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    if (!pt) return;

    if (mode === 'erase') {
      const hitComp = findComponentAtPoint(pt, value.components, 10);
      if (hitComp && !lockedSet.has(hitComp.id)) {
        deleteComponent(hitComp.id);
      }
      return;
    }

    if (mode === 'wire') {
      e.preventDefault();
      beginWireRoute(pt, e.pointerId);
      return;
    }

    // Blank area click in Move mode clears selection
    if (e.target === e.currentTarget) {
      setSelectedCompId(null);
      setSelectedWireId(null);
    }
  };

  const handleComponentPointerDown = (comp: PlacedComponent, e: React.PointerEvent<SVGGElement>) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    if (mode === 'erase') {
      deleteComponent(comp.id);
      return;
    }

    const now = Date.now();
    const isDoubleTap =
      lastTapRef.current &&
      lastTapRef.current.compId === comp.id &&
      now - lastTapRef.current.time <= 360;
    if (isDoubleTap && !lockedSet.has(comp.id)) {
      lastTapRef.current = null;
      rotateComponent(comp.id, 90);
      setSelectedCompId(comp.id);
      return;
    }
    lastTapRef.current = { compId: comp.id, time: now };

    const clickPt = toCanvasCoords(e.clientX, e.clientY);
    if (mode === 'wire' && clickPt) {
      e.preventDefault();
      beginWireRoute(clickPt, e.pointerId);
      return;
    }

    setSelectedCompId(comp.id);
    setSelectedWireId(null);

    if (lockedSet.has(comp.id) || !clickPt) return;

    e.preventDefault();
    const startPt = clickPt;
    const origX = comp.x;
    const origY = comp.y;
    const targets = collectSnapTargets(value, comp.id, false);
    const snapshot = clonePage(value);
    let movedEnough = false;
    let latestPage = value;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const curPt = toCanvasCoords(ev.clientX, ev.clientY);
      if (!curPt) return;
      const dx = curPt.x - startPt.x;
      const dy = curPt.y - startPt.y;
      if (!movedEnough && Math.hypot(dx, dy) < 4) return;
      movedEnough = true;
      const clampedX = Math.max(GRID_SIZE, Math.min(CANVAS_W - GRID_SIZE, origX + dx));
      const clampedY = Math.max(GRID_SIZE, Math.min(CANVAS_H - GRID_SIZE, origY + dy));
      const snapped = snapComponentPosition(
        comp.kind,
        comp.rotation,
        clampedX,
        clampedY,
        targets,
        true,
        18,
      );
      setSnapIndicator(snapped.snappedPoint);
      latestPage = {
        ...snapshot,
        components: snapshot.components.map((c) =>
          c.id === comp.id ? { ...c, x: snapped.x, y: snapped.y } : c,
        ),
      };
      onChange(latestPage);
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (cleanupRef.current === cleanup) cleanupRef.current = null;
      setSnapIndicator(null);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      cleanup();
      if (movedEnough) {
        setUndoStack((u) => [...u.slice(-24), snapshot]);
        setRedoStack([]);
        const relabeled = resolveConnectedCircuitLabels(latestPage, [comp.id]);
        if (relabeled !== latestPage) onChange(relabeled);
      }
    };

    cleanupRef.current?.();
    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handlePaletteDragStart = (kind: CircuitStampKind, e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const pointerId = e.pointerId;
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    const targets = collectSnapTargets(value, undefined, false);
    const meta = CIRCUIT_STAMP_META.find((m) => m.kind === kind)!;

    const getSnappedPos = (cx: number, cy: number) => {
      if (!isInsideSvg(cx, cy)) return { x: null, y: null, snappedPoint: null as WirePoint | null };
      const pt = toCanvasCoords(cx, cy);
      if (!pt) return { x: null, y: null, snappedPoint: null as WirePoint | null };
      const snapped = snapComponentPosition(kind, 0, pt.x, pt.y, targets, true, 18);
      return { x: snapped.x, y: snapped.y, snappedPoint: snapped.snappedPoint };
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 5) moved = true;
      const pos = getSnappedPos(ev.clientX, ev.clientY);
      setSnapIndicator(pos.snappedPoint);
      setDraggingStamp({ kind, x: pos.x, y: pos.y });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (cleanupRef.current === cleanup) cleanupRef.current = null;
      setDraggingStamp(null);
      setSnapIndicator(null);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      const pos = getSnappedPos(ev.clientX, ev.clientY);
      let finalX = pos.x;
      let finalY = pos.y;
      if (!moved) {
        const idx = value.components.length;
        finalX = snapToGrid(168 + (idx % 4) * GRID_SIZE * 2);
        finalY = snapToGrid(120 + (idx % 3) * GRID_SIZE * 2);
      }
      if (finalX !== null && finalY !== null) {
        const defaultRot: 0 | 90 | 180 | 270 =
          task.kind === 'norton' || task.kind === 'thevenin' || task.kind === 'resistive-eq'
            ? kind === 'vsource' || kind === 'isource'
              ? 90
              : 0
            : 0;
        const newComp: PlacedComponent = {
          id: `cb-c-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          kind,
          x: finalX,
          y: finalY,
          rotation: defaultRot,
          label: meta.defaultLabel,
        };
        const nextWithComp: ScratchPageData = {
          ...value,
          components: [...value.components, newComp],
        };
        const relabeled = resolveConnectedCircuitLabels(nextWithComp, [newComp.id]);
        commitPage(relabeled);
        setSelectedCompId(newComp.id);
        setSelectedWireId(null);
        setMode('select');
      }
    };

    cleanupRef.current?.();
    cleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const selectedComp = value.components.find((c) => c.id === selectedCompId) ?? null;
  const selectedCompLocked = selectedComp ? lockedSet.has(selectedComp.id) : false;
  const allowedMetas = CIRCUIT_STAMP_META.filter((m) => task.allowedStamps.includes(m.kind));

  const gridLinesV = [];
  for (let x = 0; x <= CANVAS_W; x += GRID_SIZE) gridLinesV.push(x);
  const gridLinesH = [];
  for (let y = 0; y <= CANVAS_H; y += GRID_SIZE) gridLinesH.push(y);

  return (
    <div className="space-y-2.5">
      {/* Compact Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ['select', 'Move', MousePointer2],
              ['wire', 'Wire', Waypoints],
              ['erase', 'Erase', Eraser],
            ] as const
          ).map(([id, lbl, Icon]) => (
            <button
              key={id}
              type="button"
              disabled={disabled}
              onClick={() => setMode(id)}
              style={
                mode === id
                  ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                  : undefined
              }
              className={`inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn text-[11px] font-bold disabled:opacity-45 ${
                mode === id ? 'skewl-surface-soft' : 'skewl-surface opacity-85'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{lbl}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled || undoStack.length === 0}
            onClick={handleUndo}
            className="p-1 skewl-tactile-btn skewl-surface text-[11px] disabled:opacity-35"
            title="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled || redoStack.length === 0}
            onClick={handleRedo}
            className="p-1 skewl-tactile-btn skewl-surface text-[11px] disabled:opacity-35"
            title="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[10px] font-bold disabled:opacity-40"
            title="Restore initial starter circuit"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Component Stamps Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        {allowedMetas.map((stamp) => (
          <button
            key={stamp.kind}
            type="button"
            disabled={disabled}
            onPointerDown={(e) => handlePaletteDragStart(stamp.kind, e)}
            style={{ touchAction: 'none' }}
            className="inline-flex items-center gap-1.5 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-mono-eng font-bold cursor-grab active:cursor-grabbing disabled:opacity-45"
            title={`Drag or tap to place ${stamp.name}`}
          >
            <svg viewBox="-26 -15 52 30" className="w-7 h-4 overflow-visible pointer-events-none">
              <g transform={stamp.kind === 'ground' ? 'translate(0, -8)' : undefined}>
                {renderComponentSvgBody(stamp.kind, 'currentColor', 'var(--accent-gold)')}
              </g>
            </svg>
            <span>{stamp.name}</span>
          </button>
        ))}
      </div>

      {/* Interactive Circuit Canvas */}
      <div
        className="relative rounded-lg border overflow-hidden select-none"
        style={{
          borderColor: 'var(--border-color)',
          backgroundColor: 'var(--schematic-bg)',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
          onPointerDown={handleSvgPointerDown}
          style={{ touchAction: 'none' }}
          className={`w-full aspect-[560/312] block ${
            mode === 'wire' ? 'cursor-crosshair' : mode === 'erase' ? 'cursor-not-allowed' : ''
          }`}
        >
          {/* Subtle 24px grid */}
          <g stroke="var(--schematic-dot)" strokeOpacity={0.35} strokeWidth={0.8}>
            {gridLinesV.map((x) => (
              <line key={`gv-${x}`} x1={x} y1={0} x2={x} y2={CANVAS_H} />
            ))}
            {gridLinesH.map((y) => (
              <line key={`gh-${y}`} x1={0} y1={y} x2={CANVAS_W} y2={y} />
            ))}
          </g>

          {/* Wires */}
          {wires.map((w) => {
            if (w.points.length < 2) return null;
            const pts = w.points.map((p) => `${p.x},${p.y}`).join(' ');
            const isSel = w.id === selectedWireId;
            return (
              <g
                key={w.id}
                onPointerDown={(e) => {
                  if (disabled) return;
                  e.stopPropagation();
                  if (mode === 'erase') {
                    deleteWire(w.id);
                    return;
                  }
                  if (mode === 'wire') {
                    const pt = toCanvasCoords(e.clientX, e.clientY);
                    if (pt) beginWireRoute(pt, e.pointerId);
                    return;
                  }
                  setSelectedWireId(w.id);
                  setSelectedCompId(null);
                }}
                style={{ cursor: mode === 'erase' ? 'pointer' : 'pointer' }}
              >
                <polyline
                  points={pts}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={pts}
                  fill="none"
                  stroke={isSel ? 'var(--accent-gold)' : 'var(--wire-stroke)'}
                  strokeWidth={isSel ? 3.2 : 2.3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

          {/* Wire junctions */}
          {junctions.map((pt, i) => (
            <circle
              key={`j-${i}`}
              cx={pt.x}
              cy={pt.y}
              r={3.2}
              fill="var(--wire-stroke)"
              className="pointer-events-none"
            />
          ))}

          {/* Snap Halos */}
          {visibleSnapNodes.map((pt, i) => (
            <circle
              key={`sn-${i}`}
              cx={pt.x}
              cy={pt.y}
              r={3.8}
              fill="none"
              stroke="var(--accent-gold)"
              strokeWidth={1.2}
              opacity={0.55}
              className="pointer-events-none"
            />
          ))}

          {/* Wire Preview */}
          {wirePreview && wirePreview.points.length >= 2 && (
            <polyline
              points={wirePreview.points.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke="var(--accent-gold)"
              strokeWidth={2.5}
              strokeDasharray="5 3"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="pointer-events-none"
            />
          )}

          {snapIndicator && (
            <circle
              cx={snapIndicator.x}
              cy={snapIndicator.y}
              r={7}
              fill="rgba(212, 163, 89, 0.25)"
              stroke="var(--accent-gold)"
              strokeWidth={2}
              className="pointer-events-none"
            />
          )}

          {/* Components */}
          {value.components.map((comp) => {
            const selected = comp.id === selectedCompId;
            const locked = lockedSet.has(comp.id);
            const isVert = comp.rotation === 90 || comp.rotation === 270;
            const labelPos = getComponentLabelPlacement(comp.kind, comp.rotation);
            return (
              <g
                key={comp.id}
                transform={`translate(${comp.x}, ${comp.y})`}
                onPointerDown={(e) => handleComponentPointerDown(comp, e)}
                style={{ cursor: disabled || locked ? 'pointer' : 'move', touchAction: 'none' }}
              >
                {selected && (
                  <rect
                    x={isVert ? -18 : -28}
                    y={isVert ? -28 : -18}
                    width={isVert ? 36 : 56}
                    height={isVert ? 56 : 36}
                    rx={6}
                    fill="rgba(212, 163, 89, 0.16)"
                    stroke="var(--accent-gold)"
                    strokeWidth={1.4}
                    strokeDasharray="3 2"
                  />
                )}
                <g transform={`rotate(${comp.rotation})`}>
                  {renderComponentSvgBody(
                    comp.kind,
                    'var(--wire-stroke)',
                    'var(--accent-gold)',
                    comp.rotation,
                  )}
                </g>
                {comp.label && (
                  <text
                    x={labelPos.dx}
                    y={labelPos.dy}
                    textAnchor={labelPos.textAnchor}
                    fill="var(--accent-gold)"
                    fontSize={11}
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    <EngSvgText text={comp.label} />
                  </text>
                )}
                <rect
                  x={isVert ? -18 : -28}
                  y={isVert ? -28 : -18}
                  width={isVert ? 36 : 56}
                  height={isVert ? 56 : 36}
                  fill="transparent"
                />
              </g>
            );
          })}

          {draggingStamp && draggingStamp.x !== null && draggingStamp.y !== null && (
            <g
              transform={`translate(${draggingStamp.x}, ${draggingStamp.y})`}
              opacity={0.75}
              className="pointer-events-none"
            >
              {renderComponentSvgBody(draggingStamp.kind, 'var(--accent-gold)', 'var(--accent-gold)')}
            </g>
          )}
        </svg>
      </div>

      {/* Selected Component / Wire Inline Editor */}
      {!disabled && selectedComp && !selectedCompLocked && (
        <div
          className="skewl-plaque px-2.5 py-2 flex flex-wrap items-center gap-2 text-xs"
          style={{ borderColor: 'var(--accent-gold)' }}
        >
          <span className="font-mono-eng font-bold text-[11px]" style={{ color: 'var(--accent-gold)' }}>
            {CIRCUIT_STAMP_META.find((m) => m.kind === selectedComp.kind)?.shortLabel} Value:
          </span>
          <input
            type="text"
            value={selectedComp.label}
            onChange={(e) => {
              const val = e.target.value;
              onChange({
                ...value,
                components: value.components.map((c) =>
                  c.id === selectedComp.id ? { ...c, label: val, labelLocked: true } : c,
                ),
              });
            }}
            placeholder={defaultPlaceholderForKind(selectedComp.kind)}
            className="w-28 px-2 py-1 rounded border text-xs font-mono-eng skewl-surface focus:outline-none focus:border-[var(--accent-gold)]"
            style={{ borderColor: 'var(--border-color)' }}
          />
          <button
            type="button"
            onClick={() => rotateComponent(selectedComp.id, 90)}
            className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
            title="Rotate 90° (or double-tap part)"
          >
            <RotateCw className="w-3 h-3" />
            <span>90°</span>
          </button>
          <button
            type="button"
            onClick={() => rotateComponent(selectedComp.id, 180)}
            className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
            title="Flip 180° (invert polarity / arrow)"
          >
            <FlipHorizontal className="w-3 h-3" />
            <span>Flip 180°</span>
          </button>
          <button
            type="button"
            onClick={() => deleteComponent(selectedComp.id)}
            className="ml-auto inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
            style={{ color: 'var(--accent-terracotta)' }}
          >
            <Trash2 className="w-3 h-3" />
            <span>Delete</span>
          </button>
        </div>
      )}

      {!disabled && selectedWireId && (
        <div
          className="skewl-plaque px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
          style={{ borderColor: 'var(--accent-gold)' }}
        >
          <span className="font-mono-eng font-bold text-[11px]">Wire segment selected</span>
          <button
            type="button"
            onClick={() => deleteWire(selectedWireId)}
            className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface text-[11px] font-bold"
            style={{ color: 'var(--accent-terracotta)' }}
          >
            <Trash2 className="w-3 h-3" />
            <span>Remove Wire</span>
          </button>
        </div>
      )}

      {/* Grader Diagnostic Feedback */}
      {gradeResult && (
        <div
          className="rounded-lg p-2.5 border text-xs space-y-1"
          style={{
            borderColor: gradeResult.correct ? 'var(--accent)' : 'var(--accent-terracotta)',
            backgroundColor: gradeResult.correct
              ? 'rgba(92, 141, 98, 0.08)'
              : 'rgba(200, 90, 72, 0.08)',
          }}
        >
          <div
            className="flex items-center gap-1.5 font-bold"
            style={{ color: gradeResult.correct ? 'var(--accent)' : 'var(--accent-terracotta)' }}
          >
            {gradeResult.correct ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <XCircle className="w-4 h-4 shrink-0" />
            )}
            <span>
              <EngText text={gradeResult.summary} />
            </span>
          </div>
          {gradeResult.details.map((d, i) => (
            <div key={i} className="text-[11px] pl-5 opacity-90">
              • <EngText text={d} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// Re-export builder factory convenience for consumers
export { buildTwoTerminalTask };
