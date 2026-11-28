import React, { memo, useLayoutEffect, useMemo, useRef } from 'react';
import {
  computeWireJunctions,
  drawSmoothStroke,
  getCircuitGroupBounds,
  getComponentLabelPlacement,
  getTraceStampHalfBox,
  GRID_SIZE,
  isTraceStampKind,
  resolveStrokeColor,
  type CircuitGroupSelection,
  type GroupBounds,
  type PaperPattern,
  type PaperTone,
  type PlacedComponent,
  type ScratchPageData,
  type ScratchStampKind,
  type ScratchToolKind,
  type ScratchWire,
  type WirePoint,
} from '../../engine/scratchpadStore';
import { EngSvgText } from './EngText';

export function renderComponentSvgBody(
  kind: ScratchStampKind,
  strokeColor: string,
  accentColor: string,
  rotation: 0 | 90 | 180 | 270 = 0,
) {
  switch (kind) {
    case 'resistor':
      return (
        <path
          d="M -24 0 L -14 0 L -11 -6 L -6 6 L -1 -6 L 4 6 L 9 -6 L 13 0 L 24 0"
          fill="none"
          stroke={strokeColor}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'capacitor':
      return (
        <g stroke={strokeColor} strokeWidth={2} strokeLinecap="round">
          <line x1={-24} y1={0} x2={-4} y2={0} />
          <line x1={4} y1={0} x2={24} y2={0} />
          <line x1={-4} y1={-10} x2={-4} y2={10} />
          <line x1={4} y1={-10} x2={4} y2={10} />
        </g>
      );
    case 'inductor':
      return (
        <path
          d="M -24 0 L -15 0 A 5 5 0 0 1 -5 0 A 5 5 0 0 1 5 0 A 5 5 0 0 1 15 0 L 24 0"
          fill="none"
          stroke={strokeColor}
          strokeWidth={2}
          strokeLinecap="round"
        />
      );
    case 'vsource':
      return (
        <g stroke={strokeColor} strokeWidth={1.9} fill="none">
          <line x1={-24} y1={0} x2={-12} y2={0} />
          <line x1={12} y1={0} x2={24} y2={0} />
          <circle cx={0} cy={0} r={12} />
          <text
            x={-5}
            y={0}
            textAnchor="middle"
            dominantBaseline="central"
            fill={strokeColor}
            stroke="none"
            fontSize={10}
            fontWeight="bold"
            transform={`rotate(${-rotation}, -5, 0)`}
          >
            +
          </text>
          <text
            x={5}
            y={0}
            textAnchor="middle"
            dominantBaseline="central"
            fill={strokeColor}
            stroke="none"
            fontSize={10}
            fontWeight="bold"
            transform={`rotate(${-rotation}, 5, 0)`}
          >
            −
          </text>
        </g>
      );
    case 'isource':
      return (
        <g stroke={strokeColor} strokeWidth={1.9} fill="none">
          <line x1={-24} y1={0} x2={-12} y2={0} />
          <line x1={12} y1={0} x2={24} y2={0} />
          <circle cx={0} cy={0} r={12} />
          <line x1={-7} y1={0} x2={6} y2={0} strokeLinecap="round" />
          <polyline points="2,-3.5 7,0 2,3.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case 'dep-source':
      return (
        <g stroke={accentColor} strokeWidth={1.9} fill="none">
          <line x1={-24} y1={0} x2={-13} y2={0} />
          <line x1={13} y1={0} x2={24} y2={0} />
          <polygon points="0,-13 13,0 0,13 -13,0" />
        </g>
      );
    case 'ground':
      return (
        <g stroke={strokeColor} strokeWidth={2} strokeLinecap="round">
          <line x1={0} y1={0} x2={0} y2={10} />
          <line x1={-11} y1={10} x2={11} y2={10} />
          <line x1={-7} y1={14} x2={7} y2={14} />
          <line x1={-3} y1={18} x2={3} y2={18} />
        </g>
      );
    case 'switch':
      return (
        <g stroke={strokeColor} strokeWidth={2} strokeLinecap="round">
          <line x1={-24} y1={0} x2={-10} y2={0} />
          <line x1={10} y1={0} x2={24} y2={0} />
          <line x1={-10} y1={0} x2={8} y2={-10} />
          <circle cx={-10} cy={0} r={2.3} fill={strokeColor} />
          <circle cx={10} cy={0} r={2.3} fill={strokeColor} />
        </g>
      );
    case 'wire':
      return (
        <g stroke={strokeColor} strokeWidth={2.2} strokeLinecap="round">
          <line x1={-24} y1={0} x2={24} y2={0} />
          <circle cx={-24} cy={0} r={2} fill={strokeColor} />
          <circle cx={24} cy={0} r={2} fill={strokeColor} />
        </g>
      );
    case 'node':
      return <circle cx={0} cy={0} r={4.5} fill={accentColor} />;
    case 'reg-table': {
      const w = 144;
      const h = 96;
      const leftRegs = ['R0:', 'R1:', 'R2:', 'R3:'];
      const rightRegs = ['R12:', 'SP:', 'LR:', 'PC:'];
      return (
        <g stroke={strokeColor} strokeWidth={1.4} fill="none">
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} />
          <line x1={0} y1={-h / 2} x2={0} y2={h / 2} />
          {[1, 2, 3].map((r) => (
            <line key={r} x1={-w / 2} y1={-h / 2 + r * 24} x2={w / 2} y2={-h / 2 + r * 24} />
          ))}
          {leftRegs.map((lbl, i) => (
            <text
              key={lbl}
              x={-w / 2 + 5}
              y={-h / 2 + 15 + i * 24}
              stroke="none"
              fill={accentColor}
              fontSize={9}
              fontFamily="monospace"
              fontWeight="bold"
            >
              {lbl}
            </text>
          ))}
          {rightRegs.map((lbl, i) => (
            <text
              key={lbl}
              x={5}
              y={-h / 2 + 15 + i * 24}
              stroke="none"
              fill={accentColor}
              fontSize={9}
              fontFamily="monospace"
              fontWeight="bold"
            >
              {lbl}
            </text>
          ))}
        </g>
      );
    }
    case 'stack-frame': {
      const w = 128;
      const h = 112;
      const slots = ['+12', '+8', '+4', 'SP->'];
      return (
        <g stroke={strokeColor} strokeWidth={1.4} fill="none">
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} />
          {[1, 2, 3].map((r) => (
            <line key={r} x1={-w / 2} y1={-h / 2 + r * 28} x2={w / 2} y2={-h / 2 + r * 28} />
          ))}
          {slots.map((lbl, i) => (
            <text
              key={lbl}
              x={-w / 2 + 5}
              y={-h / 2 + 17 + i * 28}
              stroke="none"
              fill={accentColor}
              fontSize={8.5}
              fontFamily="monospace"
              fontWeight="bold"
            >
              {lbl}
            </text>
          ))}
        </g>
      );
    }
    case 'mem-bytes': {
      const w = 168;
      const h = 56;
      return (
        <g stroke={strokeColor} strokeWidth={1.4} fill="none">
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} />
          <line x1={-w / 2} y1={-h / 2 + 18} x2={w / 2} y2={-h / 2 + 18} />
          {[1, 2, 3].map((c) => (
            <line key={c} x1={-w / 2 + c * 42} y1={-h / 2} x2={-w / 2 + c * 42} y2={h / 2} />
          ))}
          {[0, 1, 2, 3].map((c) => (
            <text
              key={c}
              x={-w / 2 + 21 + c * 42}
              y={-h / 2 + 12}
              textAnchor="middle"
              stroke="none"
              fill={accentColor}
              fontSize={8.5}
              fontFamily="monospace"
              fontWeight="bold"
            >
              +{c}
            </text>
          ))}
        </g>
      );
    }
    case 'bits-8': {
      const w = 160;
      const h = 44;
      return (
        <g stroke={strokeColor} strokeWidth={1.3} fill="none">
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} />
          <line x1={-w / 2} y1={-h / 2 + 15} x2={w / 2} y2={-h / 2 + 15} />
          {[1, 2, 3, 4, 5, 6, 7].map((c) => (
            <line
              key={c}
              x1={-w / 2 + c * 20}
              y1={-h / 2}
              x2={-w / 2 + c * 20}
              y2={h / 2}
              strokeWidth={c === 4 ? 1.8 : 1}
            />
          ))}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((b) => (
            <text
              key={b}
              x={-w / 2 + 10 + b * 20}
              y={-h / 2 + 11}
              textAnchor="middle"
              stroke="none"
              fill={accentColor}
              fontSize={8}
              fontFamily="monospace"
              fontWeight="bold"
            >
              {7 - b}
            </text>
          ))}
        </g>
      );
    }
    case 'bits-16': {
      const w = 224;
      const h = 44;
      return (
        <g stroke={strokeColor} strokeWidth={1.2} fill="none">
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} />
          <line x1={-w / 2} y1={-h / 2 + 15} x2={w / 2} y2={-h / 2 + 15} />
          {Array.from({ length: 15 }, (_, idx) => idx + 1).map((c) => (
            <line
              key={c}
              x1={-w / 2 + c * 14}
              y1={-h / 2}
              x2={-w / 2 + c * 14}
              y2={h / 2}
              strokeWidth={c % 4 === 0 ? 1.8 : 0.9}
            />
          ))}
          {Array.from({ length: 16 }, (_, b) => (
            <text
              key={b}
              x={-w / 2 + 7 + b * 14}
              y={-h / 2 + 11}
              textAnchor="middle"
              stroke="none"
              fill={accentColor}
              fontSize={7}
              fontFamily="monospace"
              fontWeight="bold"
            >
              {15 - b}
            </text>
          ))}
        </g>
      );
    }
    case 'array-trace': {
      const w = 152;
      const h = 60;
      return (
        <g stroke={strokeColor} strokeWidth={1.4} fill="none">
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={4} />
          <line x1={-w / 2} y1={-h / 2 + 20} x2={w / 2} y2={-h / 2 + 20} />
          {[1, 2, 3].map((c) => (
            <line key={c} x1={-w / 2 + c * 38} y1={-h / 2} x2={-w / 2 + c * 38} y2={h / 2} />
          ))}
          {[0, 1, 2, 3].map((i) => (
            <text
              key={i}
              x={-w / 2 + 19 + i * 38}
              y={-h / 2 + 13}
              textAnchor="middle"
              stroke="none"
              fill={accentColor}
              fontSize={8.5}
              fontFamily="monospace"
              fontWeight="bold"
            >
              [{i}]
            </text>
          ))}
        </g>
      );
    }
    case 'flow-box': {
      const w = 112;
      const h = 44;
      return (
        <g stroke={strokeColor} strokeWidth={1.6} fill="none">
          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={6} />
          <line x1={0} y1={-h / 2 - 8} x2={0} y2={-h / 2} />
          <line x1={0} y1={h / 2} x2={0} y2={h / 2 + 8} />
        </g>
      );
    }
  }
}

export interface PageSurfaceElements {
  sheetEl: HTMLDivElement | null;
  stageEl: HTMLDivElement | null;
  committedCanvas: HTMLCanvasElement | null;
  liveCanvas: HTMLCanvasElement | null;
  eraserCursor: HTMLDivElement | null;
}

export interface ScratchPageSurfaceProps {
  pageIndex: number;
  page: ScratchPageData;
  logicalW: number;
  logicalH: number;
  zoom: number;
  pattern: PaperPattern;
  tone: PaperTone;
  tool: ScratchToolKind;
  isActivePage: boolean;
  showPageHeader: boolean;
  flipAnimClass?: string;
  courseMode?: 'circuit' | 'code-trace';
  draggingStampKind: ScratchStampKind | null;
  draggingCanvasPos: { x: number; y: number } | null;
  activeSnapIndicator: WirePoint | null;
  activeWirePreview: {
    points: WirePoint[];
    startPt: WirePoint;
    endPt: WirePoint;
    startSnapped: boolean;
    endSnapped: boolean;
  } | null;
  visibleSnapNodes: WirePoint[];
  selectedCompId: string | null;
  selectedWireId: string | null;
  selectedGroup: CircuitGroupSelection | null;
  marqueeRect?: { minX: number; minY: number; maxX: number; maxY: number } | null;
  eraserDiameter: number;
  emrActive: boolean;
  registerPageElements: (pageIdx: number, els: PageSurfaceElements | null) => void;
  onSelectPageIndex: (pageIdx: number) => void;
  onCanvasPointerDown: (pageIdx: number, e: React.PointerEvent<HTMLCanvasElement>) => void;
  onCanvasPointerMove: (pageIdx: number, e: React.PointerEvent<HTMLCanvasElement>) => void;
  onCanvasPointerUp: (pageIdx: number, e: React.PointerEvent<HTMLCanvasElement>) => void;
  onCanvasPointerLeave: (pageIdx: number) => void;
  onSvgBackgroundPointerDown: (pageIdx: number, e: React.PointerEvent<SVGSVGElement>) => void;
  onWirePointerDown: (
    pageIdx: number,
    wireId: string,
    e: React.PointerEvent<SVGGElement>,
  ) => void;
  onComponentPointerDown: (
    pageIdx: number,
    comp: PlacedComponent,
    e: React.PointerEvent<SVGGElement>,
  ) => void;
  onGroupPointerDown: (
    pageIdx: number,
    group: CircuitGroupSelection,
    e: React.PointerEvent<SVGRectElement>,
  ) => void;
  onGroupResizePointerDown: (
    pageIdx: number,
    corner: 'nw' | 'ne' | 'sw' | 'se',
    group: CircuitGroupSelection,
    bounds: GroupBounds,
    e: React.PointerEvent<SVGRectElement>,
  ) => void;
}

export const ScratchPageSurface = memo<ScratchPageSurfaceProps>(
  ({
    pageIndex,
    page,
    logicalW,
    logicalH,
    zoom,
    pattern,
    tone,
    tool,
    isActivePage,
    showPageHeader,
    flipAnimClass,
    courseMode = 'circuit',
    draggingStampKind,
    draggingCanvasPos,
    activeSnapIndicator,
    activeWirePreview,
    visibleSnapNodes,
    selectedCompId,
    selectedWireId,
    selectedGroup,
    marqueeRect = null,
    eraserDiameter,
    emrActive,
    registerPageElements,
    onSelectPageIndex,
    onCanvasPointerDown,
    onCanvasPointerMove,
    onCanvasPointerUp,
    onCanvasPointerLeave,
    onSvgBackgroundPointerDown,
    onWirePointerDown,
    onComponentPointerDown,
    onGroupPointerDown,
    onGroupResizePointerDown,
  }) => {
    const sheetRef = useRef<HTMLDivElement | null>(null);
    const stageRef = useRef<HTMLDivElement | null>(null);
    const committedCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const eraserCursorRef = useRef<HTMLDivElement | null>(null);

    const wires: ScratchWire[] = page.wires ?? [];
    const wireJunctions = useMemo(() => computeWireJunctions(wires), [wires]);

    const selectedGroupBounds = useMemo(
      () =>
        isActivePage && selectedGroup
          ? getCircuitGroupBounds(selectedGroup.compIds, selectedGroup.wireIds, page)
          : null,
      [isActivePage, selectedGroup, page],
    );

    const selectedCompSet = useMemo(
      () => new Set(isActivePage ? selectedGroup?.compIds ?? [] : []),
      [isActivePage, selectedGroup],
    );
    const selectedWireSet = useMemo(
      () => new Set(isActivePage ? selectedGroup?.wireIds ?? [] : []),
      [isActivePage, selectedGroup],
    );

    useLayoutEffect(() => {
      registerPageElements(pageIndex, {
        sheetEl: sheetRef.current,
        stageEl: stageRef.current,
        committedCanvas: committedCanvasRef.current,
        liveCanvas: liveCanvasRef.current,
        eraserCursor: eraserCursorRef.current,
      });
      return () => registerPageElements(pageIndex, null);
    }, [pageIndex, registerPageElements]);

    // Redraw committed static strokes ONLY when page strokes, tone, or sheet bounds change (NEVER on zoom or pointermove)
    useLayoutEffect(() => {
      const canvas = committedCanvasRef.current;
      const liveCanvas = liveCanvasRef.current;
      if (!canvas) return;
      const maxDim = Math.max(logicalW, logicalH, 1);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5, 4096 / maxDim);
      const targetW = Math.round(logicalW * dpr);
      const targetH = Math.round(logicalH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      if (liveCanvas) {
        if (liveCanvas.width !== targetW || liveCanvas.height !== targetH) {
          liveCanvas.width = targetW;
          liveCanvas.height = targetH;
        }
        const liveCtx = liveCanvas.getContext('2d');
        if (liveCtx) {
          liveCtx.setTransform(1, 0, 0, 1, 0, 0);
          liveCtx.clearRect(0, 0, liveCanvas.width, liveCanvas.height);
        }
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, logicalW, logicalH);
      for (const s of page.strokes) {
        drawSmoothStroke(ctx, s, tone);
      }
    }, [page.strokes, tone, logicalW, logicalH]);

    const isDarkPaper = tone === 'dark';
    const lineMajorColor = isDarkPaper ? 'rgba(230, 222, 200, 0.13)' : 'rgba(74, 61, 49, 0.13)';
    const lineRuledColor = isDarkPaper ? 'rgba(230, 222, 200, 0.16)' : 'rgba(74, 61, 49, 0.15)';
    const marginColor = isDarkPaper ? 'rgba(242, 125, 106, 0.25)' : 'rgba(200, 90, 72, 0.25)';

    const paperStyleCss: React.CSSProperties =
      pattern === 'grid'
        ? {
            backgroundColor: isDarkPaper ? '#16120E' : '#FAF8F2',
            backgroundImage: `linear-gradient(to right, ${lineMajorColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineMajorColor} 1px, transparent 1px)`,
            backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`,
          }
        : pattern === 'lined'
          ? {
              backgroundColor: isDarkPaper ? '#16120E' : '#FAF8F2',
              backgroundImage: `linear-gradient(90deg, transparent 48px, ${marginColor} 48px, ${marginColor} 49.5px, transparent 49.5px), repeating-linear-gradient(180deg, transparent 0px, transparent ${GRID_SIZE - 1}px, ${lineRuledColor} ${GRID_SIZE - 1}px, ${lineRuledColor} ${GRID_SIZE}px)`,
            }
          : pattern === 'dot'
            ? {
                backgroundColor: isDarkPaper ? '#16120E' : '#FAF8F2',
                backgroundImage: `radial-gradient(${isDarkPaper ? 'rgba(230, 222, 200, 0.28)' : 'rgba(74, 61, 49, 0.28)'} 1.1px, transparent 1.1px)`,
                backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`,
                backgroundPosition: `${GRID_SIZE / 2}px ${GRID_SIZE / 2}px`,
              }
            : {
                backgroundColor: isDarkPaper ? '#16120E' : '#FAF8F2',
              };

    const compStrokeColor = isDarkPaper ? '#F4EFE2' : '#1E1915';
    const compAccentColor = isDarkPaper ? '#EAB354' : '#B87B1E';
    const showErasingCursor = emrActive || tool === 'eraser';

    return (
      <div
        ref={sheetRef}
        data-page-idx={pageIndex}
        onPointerDown={() => onSelectPageIndex(pageIndex)}
        className="flex flex-col items-center shrink-0"
      >
        {showPageHeader && (
          <div className="mb-1.5 flex items-center gap-2 text-[10px] font-mono-eng font-bold opacity-75">
            <span
              className="px-2 py-0.5 rounded-full border"
              style={
                isActivePage
                  ? {
                      borderColor: 'var(--accent-gold)',
                      color: 'var(--accent-gold)',
                      backgroundColor: 'var(--bg-surface-soft)',
                    }
                  : {
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-soft)',
                    }
              }
            >
              Page {pageIndex + 1}
            </span>
          </div>
        )}

        <div
          className="relative shrink-0"
          style={{
            width: logicalW * zoom,
            height: logicalH * zoom,
          }}
        >
          <div
            ref={stageRef}
            onContextMenu={(e) => e.preventDefault()}
            className={`relative select-none overflow-hidden rounded-[6px] border ${flipAnimClass ?? ''}`}
            style={{
              ...paperStyleCss,
              width: logicalW,
              height: logicalH,
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
              touchAction: 'none',
              borderColor: isActivePage
                ? 'var(--accent-gold)'
                : isDarkPaper
                  ? 'rgba(230,222,200,0.18)'
                  : 'rgba(74,61,49,0.22)',
              boxShadow: isDarkPaper
                ? '0 8px 24px rgba(0, 0, 0, 0.45)'
                : '0 6px 20px rgba(43, 35, 29, 0.14)',
            }}
          >
            {/* Subtle alignment grid shown while dragging components or wiring on non-grid paper */}
            {((draggingStampKind && draggingCanvasPos) || (isActivePage && tool === 'wire')) &&
              pattern !== 'grid' && (
                <div
                  className="pointer-events-none absolute inset-0"
                  style={{
                    backgroundImage: `linear-gradient(to right, ${lineMajorColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineMajorColor} 1px, transparent 1px)`,
                    backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`,
                    opacity: 0.55,
                  }}
                />
              )}

            {/* Layer 1: Committed Static Ink Canvas */}
            <canvas
              ref={committedCanvasRef}
              onPointerDown={(e) => onCanvasPointerDown(pageIndex, e)}
              onPointerMove={(e) => onCanvasPointerMove(pageIndex, e)}
              onPointerUp={(e) => onCanvasPointerUp(pageIndex, e)}
              onPointerCancel={(e) => onCanvasPointerUp(pageIndex, e)}
              onPointerLeave={() => onCanvasPointerLeave(pageIndex)}
              style={{
                touchAction: 'none',
                width: '100%',
                height: '100%',
                display: 'block',
                backgroundColor: 'transparent',
              }}
              className={
                showErasingCursor
                  ? 'cursor-none'
                  : tool === 'select'
                    ? 'cursor-default'
                    : 'cursor-crosshair'
              }
            />

            {/* Layer 2: Incremental Zero-Lag Live Stroke Canvas */}
            <canvas
              ref={liveCanvasRef}
              className="pointer-events-none absolute inset-0 w-full h-full block"
              style={{ touchAction: 'none', backgroundColor: 'transparent' }}
            />

            {/* Layer 3: Placed Grid-Snapped Wires & Circuit Components SVG */}
            <svg
              onPointerDown={(e) => onSvgBackgroundPointerDown(pageIndex, e)}
              className="absolute inset-0 w-full h-full overflow-visible"
              style={{
                pointerEvents: tool === 'select' ? 'auto' : 'none',
                touchAction: 'none',
              }}
            >
              {/* Routed Wires */}
              {wires.map((wire) => {
                if (wire.points.length < 2) return null;
                const isSelected =
                  isActivePage && (wire.id === selectedWireId || selectedWireSet.has(wire.id));
                const ptsAttr = wire.points.map((p) => `${p.x},${p.y}`).join(' ');
                const wireColor = wire.inkId
                  ? resolveStrokeColor(
                      { inkId: wire.inkId, color: wire.color ?? compStrokeColor },
                      tone,
                    )
                  : wire.color ?? compStrokeColor;
                return (
                  <g
                    key={wire.id}
                    onPointerDown={
                      tool === 'select'
                        ? (e) => {
                            e.stopPropagation();
                            onWirePointerDown(pageIndex, wire.id, e);
                          }
                        : undefined
                    }
                    style={{
                      cursor:
                        tool === 'select'
                          ? selectedGroup && selectedWireSet.has(wire.id)
                            ? 'move'
                            : 'pointer'
                          : 'default',
                    }}
                  >
                    {tool === 'select' && (
                      <polyline
                        points={ptsAttr}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <polyline
                      points={ptsAttr}
                      fill="none"
                      stroke={isSelected ? compAccentColor : wireColor}
                      strokeWidth={isSelected ? 3.2 : 2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                );
              })}

              {/* Wire T/Cross Junction Dots */}
              {wireJunctions.map((pt, idx) => (
                <circle
                  key={`wj-${idx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={3.2}
                  fill={compStrokeColor}
                  className="pointer-events-none"
                />
              ))}

              {/* Subtle Snap Target Halos */}
              {isActivePage &&
                visibleSnapNodes.map((pt, idx) => (
                  <circle
                    key={`sn-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={3.5}
                    fill="none"
                    stroke={compAccentColor}
                    strokeWidth={1.2}
                    opacity={0.5}
                    className="pointer-events-none"
                  />
                ))}

              {/* Active Wire Routing Preview */}
              {isActivePage && activeWirePreview && (
                <g className="pointer-events-none">
                  {activeWirePreview.points.length >= 2 && (
                    <polyline
                      points={activeWirePreview.points.map((p) => `${p.x},${p.y}`).join(' ')}
                      fill="none"
                      stroke={compAccentColor}
                      strokeWidth={2.4}
                      strokeDasharray="5 3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  <circle
                    cx={activeWirePreview.startPt.x}
                    cy={activeWirePreview.startPt.y}
                    r={activeWirePreview.startSnapped ? 5.5 : 3.5}
                    fill="none"
                    stroke={compAccentColor}
                    strokeWidth={1.8}
                  />
                  <circle
                    cx={activeWirePreview.endPt.x}
                    cy={activeWirePreview.endPt.y}
                    r={activeWirePreview.endSnapped ? 5.5 : 3.5}
                    fill="none"
                    stroke={compAccentColor}
                    strokeWidth={1.8}
                  />
                </g>
              )}

              {/* Active Snap Highlight Ring */}
              {isActivePage && activeSnapIndicator && (
                <circle
                  cx={activeSnapIndicator.x}
                  cy={activeSnapIndicator.y}
                  r={7}
                  fill="rgba(212, 163, 89, 0.22)"
                  stroke={compAccentColor}
                  strokeWidth={2}
                  className="pointer-events-none"
                />
              )}

              {/* Placed Circuit Components */}
              {page.components.map((comp) => {
                const selected =
                  isActivePage && (comp.id === selectedCompId || selectedCompSet.has(comp.id));
                const isVert = comp.rotation === 90 || comp.rotation === 270;
                const labelPos = getComponentLabelPlacement(comp.kind, comp.rotation);
                const traceBox = isTraceStampKind(comp.kind) ? getTraceStampHalfBox(comp.kind) : null;
                const hitHalfW = traceBox ? (isVert ? traceBox.halfH : traceBox.halfW) : isVert ? 16 : 26;
                const hitHalfH = traceBox ? (isVert ? traceBox.halfW : traceBox.halfH) : isVert ? 26 : 16;
                const selHalfW = hitHalfW + 3;
                const selHalfH = hitHalfH + 3;
                const plainLabel = courseMode === 'code-trace' || isTraceStampKind(comp.kind);
                return (
                  <g
                    key={comp.id}
                    transform={`translate(${comp.x}, ${comp.y})`}
                    onPointerDown={
                      tool === 'select'
                        ? (e) => {
                            e.stopPropagation();
                            onComponentPointerDown(pageIndex, comp, e);
                          }
                        : undefined
                    }
                    style={{ cursor: tool === 'select' ? 'move' : 'default', touchAction: 'none' }}
                  >
                    {selected && (
                      <rect
                        x={-selHalfW}
                        y={-selHalfH}
                        width={selHalfW * 2}
                        height={selHalfH * 2}
                        rx={6}
                        fill="rgba(212, 163, 89, 0.14)"
                        stroke="#D4A359"
                        strokeWidth={1.3}
                        strokeDasharray="3 2"
                      />
                    )}
                    <g transform={`rotate(${comp.rotation})`}>
                      {renderComponentSvgBody(
                        comp.kind,
                        compStrokeColor,
                        compAccentColor,
                        comp.rotation,
                      )}
                    </g>
                    {comp.label && (
                      <text
                        x={labelPos.dx}
                        y={labelPos.dy}
                        textAnchor={labelPos.textAnchor}
                        fill={compAccentColor}
                        fontSize={11}
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        {plainLabel ? comp.label : <EngSvgText text={comp.label} />}
                      </text>
                    )}
                    <rect
                      x={-hitHalfW}
                      y={-hitHalfH}
                      width={hitHalfW * 2}
                      height={hitHalfH * 2}
                      fill="transparent"
                    />
                  </g>
                );
              })}

              {/* Connected Circuit Group Bounding Box + 4 Grid-Snapped Corner Resize Handles */}
              {isActivePage && selectedGroup && selectedGroupBounds && (
                <g>
                  <rect
                    x={selectedGroupBounds.minX - 8}
                    y={selectedGroupBounds.minY - 8}
                    width={selectedGroupBounds.width + 16}
                    height={selectedGroupBounds.height + 16}
                    rx={8}
                    fill="rgba(212, 163, 89, 0.06)"
                    stroke="#D4A359"
                    strokeWidth={1.8}
                    strokeDasharray="6 4"
                    onPointerDown={(e) => onGroupPointerDown(pageIndex, selectedGroup, e)}
                    style={{ cursor: 'move', touchAction: 'none' }}
                  />
                  {(
                    [
                      ['nw', selectedGroupBounds.minX - 8, selectedGroupBounds.minY - 8, 'nwse-resize'],
                      ['ne', selectedGroupBounds.maxX + 8, selectedGroupBounds.minY - 8, 'nesw-resize'],
                      ['sw', selectedGroupBounds.minX - 8, selectedGroupBounds.maxY + 8, 'nesw-resize'],
                      ['se', selectedGroupBounds.maxX + 8, selectedGroupBounds.maxY + 8, 'nwse-resize'],
                    ] as const
                  ).map(([corner, cx, cy, cur]) => (
                    <rect
                      key={corner}
                      x={cx - 6}
                      y={cy - 6}
                      width={12}
                      height={12}
                      rx={3}
                      fill="#D4A359"
                      stroke={isDarkPaper ? '#16120E' : '#FAF8F2'}
                      strokeWidth={1.6}
                      onPointerDown={(e) =>
                        onGroupResizePointerDown(
                          pageIndex,
                          corner,
                          selectedGroup,
                          selectedGroupBounds,
                          e,
                        )
                      }
                      style={{ cursor: cur, touchAction: 'none' }}
                    />
                  ))}
                </g>
              )}

              {/* Marquee Box Selection Overlay */}
              {isActivePage && marqueeRect && (
                <rect
                  x={marqueeRect.minX}
                  y={marqueeRect.minY}
                  width={Math.max(1, marqueeRect.maxX - marqueeRect.minX)}
                  height={Math.max(1, marqueeRect.maxY - marqueeRect.minY)}
                  rx={4}
                  fill="rgba(212, 163, 89, 0.12)"
                  stroke="#D4A359"
                  strokeWidth={1.5}
                  strokeDasharray="5 3"
                  className="pointer-events-none"
                />
              )}

              {/* Live Snapped Drop Preview while dragging from palette */}
              {draggingStampKind && draggingCanvasPos && (
                <g
                  transform={`translate(${draggingCanvasPos.x}, ${draggingCanvasPos.y})`}
                  opacity={0.78}
                  className="pointer-events-none"
                >
                  <circle cx={0} cy={0} r={3} fill="#D4A359" />
                  {renderComponentSvgBody(draggingStampKind, compAccentColor, compAccentColor)}
                </g>
              )}
            </svg>

            {/* Direct DOM Eraser Brush Ring (updated via ref.style with zero React re-renders) */}
            <div
              ref={eraserCursorRef}
              className="pointer-events-none absolute top-0 left-0 rounded-full"
              style={{
                display: 'none',
                width: eraserDiameter,
                height: eraserDiameter,
                border: isDarkPaper ? '2px solid #F4EFE2' : '2px solid #1E1915',
                boxShadow: isDarkPaper
                  ? '0 0 0 1px rgba(22,18,14,0.85), inset 0 0 0 1px rgba(22,18,14,0.65)'
                  : '0 0 0 1px rgba(250,248,242,0.9), inset 0 0 0 1px rgba(250,248,242,0.85)',
                backgroundColor: isDarkPaper
                  ? 'rgba(242, 125, 106, 0.16)'
                  : 'rgba(200, 90, 72, 0.14)',
              }}
            />

            {page.strokes.length === 0 &&
              page.components.length === 0 &&
              wires.length === 0 &&
              pageIndex === 0 && (
                <div
                  className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-xs font-mono-eng opacity-45"
                  style={{ color: isDarkPaper ? '#E6DEC8' : '#2B231D' }}
                >
                  {courseMode === 'code-trace'
                    ? `Write trace tables with Pen (hold end to straighten boxes), drag Regs / Stack / Mem / Bit templates, or switch to Trace Tools…`
                    : `Draw with Pen/Wire (hold stroke end to straighten shapes), hold a node to wire, drag parts onto the ${GRID_SIZE}px grid, or double-tap parts to rotate…`}
                </div>
              )}
          </div>
        </div>
      </div>
    );
  },
);
ScratchPageSurface.displayName = 'ScratchPageSurface';
