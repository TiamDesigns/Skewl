import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CircuitBranch, CircuitNetlist, CircuitNode, SolvedCircuitState } from '../../engine/types';
import { formatComplexPolar } from '../../engine/solver';
import { EngSvgText } from '../common/EngText';
import { useActiveCircuit } from './ActiveCircuitContext';

interface CircuitSchematicSVGProps {
  netlist: CircuitNetlist;
  solved?: SolvedCircuitState | null;
  showSolvedValues?: boolean;
  /** Interactive Supernode / Supermesh Lasso mode */
  lassoMode?: 'supernode' | 'supermesh' | null;
  selectedLassoIds?: string[];
  onToggleLassoId?: (id: string) => void;
  onLassoBatchSelect?: (ids: string[]) => void;
  /** Interactive Superposition / Thevenin source click */
  sandboxInteractive?: boolean;
  onSourceClick?: (branch: CircuitBranch) => void;
  /** Optional className */
  className?: string;
  /** Whether to register this schematic as active for ScratchPad import (default true) */
  registerActive?: boolean;
}

interface Pt {
  x: number;
  y: number;
}

function getBranchPolyline(branch: CircuitBranch, nodeMap: Map<string, CircuitNode>): {
  points: Pt[];
  symbolSegIdx: number;
} {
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

  // Auto-orthogonal Manhattan routing when diagonal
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

function formatEngineeringValue(b: CircuitBranch): string {
  if (b.isUnknown) return b.unknownSymbol ?? '?';
  if (b.customValueText !== undefined) return b.customValueText;

  switch (b.type) {
    case 'R':
      return `${b.value} Ω`;
    case 'V':
    case 'TEST_V':
      return b.phasorAngleDeg !== undefined
        ? `${b.value}∠${b.phasorAngleDeg}° V`
        : `${b.value} V`;
    case 'I':
    case 'TEST_I':
      return b.phasorAngleDeg !== undefined
        ? `${b.value}∠${b.phasorAngleDeg}° A`
        : `${b.value} A`;
    case 'L':
      return b.value >= 1 ? `${b.value} H` : `${Number((b.value * 1000).toFixed(2))} mH`;
    case 'C':
      return b.value >= 0.001
        ? `${Number((b.value * 1000).toFixed(2))} mF`
        : `${Number((b.value * 1e6).toFixed(2))} µF`;
    case 'VOLTMETER':
      return Number.isFinite(b.value)
        ? b.value >= 1e6
          ? `Rv=${b.value / 1e6}MΩ`
          : `Rv=${b.value / 1e3}kΩ`
        : 'Rv=∞ (Ideal)';
    case 'AMMETER':
      return b.value <= 1e-9 ? 'Ra=0Ω (Ideal)' : `Ra=${b.value}Ω`;
    case 'VCVS':
    case 'CCVS':
    case 'VCCS':
    case 'CCCS':
      return b.label;
    default:
      return '';
  }
}

export const CircuitSchematicSVG: React.FC<CircuitSchematicSVGProps> = ({
  netlist,
  solved,
  showSolvedValues = false,
  lassoMode = null,
  selectedLassoIds = [],
  onToggleLassoId,
  onLassoBatchSelect,
  sandboxInteractive = false,
  onSourceClick,
  className = '',
  registerActive = true,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const instanceIdRef = useRef<symbol>(Symbol('circuit-svg'));
  const { registerNetlist, unregisterNetlist } = useActiveCircuit();
  const [hoveredBranchId, setHoveredBranchId] = useState<string | null>(null);
  const [dragBox, setDragBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  useEffect(() => {
    const id = instanceIdRef.current;
    if (registerActive) {
      registerNetlist(id, netlist);
    } else {
      unregisterNetlist(id);
    }
  }, [netlist, registerActive, registerNetlist, unregisterNetlist]);

  useEffect(() => {
    const id = instanceIdRef.current;
    return () => unregisterNetlist(id);
  }, [unregisterNetlist]);

  const nodeMap = useMemo(() => {
    const m = new Map<string, CircuitNode>();
    netlist.nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [netlist.nodes]);

  // Compute generous padded viewBox around all nodes, waypoints, and port extensions
  const viewBounds = useMemo(() => {
    const xs: number[] = [];
    const ys: number[] = [];
    netlist.nodes.forEach((n) => {
      xs.push(n.x);
      ys.push(n.y);
    });
    netlist.branches.forEach((b) => {
      b.waypoints?.forEach((w) => {
        xs.push(w.x);
        ys.push(w.y);
      });
    });
    if (netlist.portNodes) {
      netlist.portNodes.forEach((pid) => {
        const pn = nodeMap.get(pid);
        if (pn) xs.push(pn.x + 62);
      });
    }

    if (xs.length === 0 || ys.length === 0) {
      return { minX: 0, minY: 0, width: 680, height: 360 };
    }

    const rawMinX = Math.min(...xs);
    const rawMaxX = Math.max(...xs);
    const rawMinY = Math.min(...ys);
    const rawMaxY = Math.max(...ys);

    const padLeft = 118;
    const padRight = 132;
    const padTop = 76;
    const padBottom = 68;

    const minX = rawMinX - padLeft;
    const minY = rawMinY - padTop;
    const width = Math.max(540, rawMaxX - rawMinX + padLeft + padRight);
    const height = Math.max(310, rawMaxY - rawMinY + padTop + padBottom);

    // Center narrower single-element schematics inside min width
    const extraW = width - (rawMaxX - rawMinX + padLeft + padRight);
    const extraH = height - (rawMaxY - rawMinY + padTop + padBottom);

    return {
      minX: minX - extraW / 2,
      minY: minY - extraH / 2,
      width,
      height,
    };
  }, [netlist, nodeMap]);

  const junctionDots = useMemo(() => {
    const nodeKeys = new Set(
      netlist.nodes.map((n) => `${Math.round(n.x * 2) / 2},${Math.round(n.y * 2) / 2}`),
    );
    const branchPolys = netlist.branches.map((b) => {
      const { points } = getBranchPolyline(b, nodeMap);
      const segments: Array<{ a: Pt; b: Pt }> = [];
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i];
        const c = points[i + 1];
        if (Math.hypot(c.x - a.x, c.y - a.y) > 0.5) {
          segments.push({ a, b: c });
        }
      }
      return { id: b.id, points, segments };
    });

    const isOnSegmentInterior = (p: Pt, a: Pt, b: Pt): boolean => {
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const lenSq = abx * abx + aby * aby;
      if (lenSq < 1) return false;
      const cross = Math.abs((p.x - a.x) * aby - (p.y - a.y) * abx) / Math.sqrt(lenSq);
      if (cross > 1.2) return false;
      const t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq;
      return t > 0.01 && t < 0.99;
    };

    const isEndpoint = (p: Pt, seg: { a: Pt; b: Pt }): boolean =>
      Math.hypot(p.x - seg.a.x, p.y - seg.a.y) <= 1.2 ||
      Math.hypot(p.x - seg.b.x, p.y - seg.b.y) <= 1.2;

    const dots = new Map<string, Pt>();
    branchPolys.forEach((bp) => {
      bp.points.forEach((pt) => {
        const key = `${Math.round(pt.x * 2) / 2},${Math.round(pt.y * 2) / 2}`;
        if (nodeKeys.has(key) || dots.has(key)) return;
        let touchingBranches = 0;
        let incidentSegments = 0;
        for (const other of branchPolys) {
          let touched = false;
          for (const seg of other.segments) {
            if (isEndpoint(pt, seg)) {
              incidentSegments += 1;
              touched = true;
            } else if (isOnSegmentInterior(pt, seg.a, seg.b)) {
              incidentSegments += 2;
              touched = true;
            }
          }
          if (touched) touchingBranches += 1;
        }
        if (touchingBranches >= 2 || incidentSegments >= 3) {
          dots.set(key, pt);
        }
      });
    });
    return Array.from(dots.values());
  }, [netlist.nodes, netlist.branches, nodeMap]);

  const toSvgCoords = (clientX: number, clientY: number): Pt | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: viewBounds.minX + ((clientX - rect.left) / rect.width) * viewBounds.width,
      y: viewBounds.minY + ((clientY - rect.top) / rect.height) * viewBounds.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!lassoMode || !onLassoBatchSelect) return;
    if ((e.target as Element).closest('[data-lasso-item="true"]')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    if (pt) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setDragBox({ x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragBox) return;
    const pt = toSvgCoords(e.clientX, e.clientY);
    if (pt) setDragBox((prev) => (prev ? { ...prev, x1: pt.x, y1: pt.y } : null));
  };

  const handlePointerUp = (e?: React.PointerEvent<SVGSVGElement>) => {
    if (e) {
      try {
        e.currentTarget.releasePointerCapture?.(e.pointerId);
      } catch {
        // Ignore if not captured
      }
    }
    if (!dragBox || !lassoMode || !onLassoBatchSelect) {
      setDragBox(null);
      return;
    }
    const minX = Math.min(dragBox.x0, dragBox.x1);
    const maxX = Math.max(dragBox.x0, dragBox.x1);
    const minY = Math.min(dragBox.y0, dragBox.y1);
    const maxY = Math.max(dragBox.y0, dragBox.y1);

    if (maxX - minX > 14 && maxY - minY > 14) {
      const hits: string[] = [];
      if (lassoMode === 'supernode') {
        netlist.nodes.forEach((n) => {
          if (!n.isGround && n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY) {
            hits.push(n.id);
          }
        });
      } else if (lassoMode === 'supermesh' && netlist.meshes) {
        netlist.meshes.forEach((m) => {
          if (m.cx >= minX && m.cx <= maxX && m.cy >= minY && m.cy <= maxY) {
            hits.push(m.id);
          }
        });
      }
      if (hits.length > 0) onLassoBatchSelect(hits);
    }
    setDragBox(null);
  };

  const lassoContour = useMemo(() => {
    if (!lassoMode || selectedLassoIds.length === 0) return null;
    if (lassoMode === 'supernode') {
      const pts = selectedLassoIds
        .map((id) => nodeMap.get(id))
        .filter((n): n is CircuitNode => Boolean(n));
      if (pts.length === 0) return null;
      const minX = Math.min(...pts.map((p) => p.x)) - 36;
      const maxX = Math.max(...pts.map((p) => p.x)) + 36;
      const minY = Math.min(...pts.map((p) => p.y)) - 34;
      const maxY = Math.max(...pts.map((p) => p.y)) + 34;
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, rx: 28 };
    }
    if (lassoMode === 'supermesh' && netlist.meshes) {
      const ms = netlist.meshes.filter((m) => selectedLassoIds.includes(m.id));
      if (ms.length === 0) return null;
      const minX = Math.min(...ms.map((m) => m.cx - (m.width ?? 100) / 2)) - 14;
      const maxX = Math.max(...ms.map((m) => m.cx + (m.width ?? 100) / 2)) + 14;
      const minY = Math.min(...ms.map((m) => m.cy - (m.height ?? 100) / 2)) - 14;
      const maxY = Math.max(...ms.map((m) => m.cy + (m.height ?? 100) / 2)) + 14;
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, rx: 22 };
    }
    return null;
  }, [lassoMode, selectedLassoIds, nodeMap, netlist.meshes]);

  return (
    <div className={`relative select-none ${className}`}>
      <svg
        ref={svgRef}
        viewBox={`${viewBounds.minX} ${viewBounds.minY} ${viewBounds.width} ${viewBounds.height}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragBox(null)}
        style={{ backgroundColor: 'var(--schematic-bg)', borderColor: 'var(--border-color)' }}
        className={`w-full h-auto max-h-[430px] rounded-xl border shadow-inner ${
          lassoMode ? 'cursor-crosshair touch-none' : 'touch-pan-y'
        }`}
      >
        <defs>
          <pattern id="eng-grid" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="0.9" style={{ fill: 'var(--schematic-dot)' }} opacity="0.65" />
          </pattern>
          <marker id="arrow-cyan" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" className="fill-sky-500" />
          </marker>
          <marker id="arrow-amber" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" className="fill-amber-500" />
          </marker>
          <marker id="arrow-mesh" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 8 5 L 0 8.5 z" className="fill-indigo-500 dark:fill-indigo-400" />
          </marker>
        </defs>

        <rect
          x={viewBounds.minX}
          y={viewBounds.minY}
          width={viewBounds.width}
          height={viewBounds.height}
          fill="url(#eng-grid)"
        />

        {/* Selected Supernode / Supermesh glowing contour */}
        {lassoContour && (
          <g>
            <rect
              x={lassoContour.x}
              y={lassoContour.y}
              width={lassoContour.w}
              height={lassoContour.h}
              rx={lassoContour.rx}
              className="fill-cyan-500/10 stroke-cyan-500 dark:fill-cyan-400/10 dark:stroke-cyan-400"
              strokeWidth={2.5}
              strokeDasharray="7 5"
            />
            <text
              x={lassoContour.x + 12}
              y={lassoContour.y - 8}
              className="fill-cyan-600 dark:fill-cyan-400 text-[11px] font-bold uppercase tracking-wider"
            >
              {lassoMode === 'supernode' ? 'Supernode Boundary' : 'Supermesh Perimeter'}
            </text>
          </g>
        )}

        {/* Drag Lasso Rectangle */}
        {dragBox && (
          <rect
            x={Math.min(dragBox.x0, dragBox.x1)}
            y={Math.min(dragBox.y0, dragBox.y1)}
            width={Math.abs(dragBox.x1 - dragBox.x0)}
            height={Math.abs(dragBox.y1 - dragBox.y0)}
            className="fill-sky-500/15 stroke-sky-500"
            strokeWidth={1.5}
            strokeDasharray="4 3"
          />
        )}

        {/* Render Meshes */}
        {netlist.meshes?.map((mesh) => {
          const isSelected = selectedLassoIds.includes(mesh.id);
          const r = 24;
          const solvedMeshVal = solved?.branches && mesh.branchIds?.[0] ? solved.meshCurrents[mesh.id] : undefined;
          return (
            <g
              key={mesh.id}
              data-lasso-item="true"
              onClick={() => lassoMode === 'supermesh' && onToggleLassoId?.(mesh.id)}
              className={lassoMode === 'supermesh' ? 'cursor-pointer' : ''}
            >
              {lassoMode === 'supermesh' && (
                <circle
                  cx={mesh.cx}
                  cy={mesh.cy}
                  r={r + 12}
                  className={`transition-all ${
                    isSelected
                      ? 'fill-cyan-500/20 stroke-cyan-500'
                      : 'fill-indigo-500/5 hover:fill-indigo-500/15 stroke-transparent hover:stroke-indigo-400/50'
                  }`}
                  strokeWidth={2}
                />
              )}
              <path
                d={`M ${mesh.cx - r} ${mesh.cy} A ${r} ${r} 0 1 1 ${mesh.cx + 4} ${mesh.cy + r - 1}`}
                fill="none"
                className={`${isSelected ? 'stroke-cyan-500' : 'stroke-indigo-500 dark:stroke-indigo-400'}`}
                strokeWidth={2}
                markerEnd="url(#arrow-mesh)"
              />
              <text
                x={mesh.cx}
                y={mesh.cy + 4}
                textAnchor="middle"
                className="fill-indigo-600 dark:fill-indigo-300 text-[13px] font-bold font-mono-eng"
              >
                {mesh.label}
              </text>
              {showSolvedValues && solvedMeshVal && (
                <text
                  x={mesh.cx}
                  y={mesh.cy + 19}
                  textAnchor="middle"
                  className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-semibold font-mono-eng"
                >
                  {solvedMeshVal.re.toFixed(2)} A
                </text>
              )}
            </g>
          );
        })}

        {/* Render Branches */}
        {netlist.branches.map((branch) => {
          const { points, symbolSegIdx } = getBranchPolyline(branch, nodeMap);
          if (points.length < 2) return null;

          const pStart = points[symbolSegIdx];
          const pEnd = points[symbolSegIdx + 1];
          const dx = pEnd.x - pStart.x;
          const dy = pEnd.y - pStart.y;
          const segLen = Math.hypot(dx, dy) || 1;
          const ux = dx / segLen;
          const uy = dy / segLen;
          const nx = -uy;
          const ny = ux;
          const mx = (pStart.x + pEnd.x) / 2;
          const my = (pStart.y + pEnd.y) / 2;

          const isHorizontal = Math.abs(ux) > Math.abs(uy);
          const halfGap = branch.type === 'WIRE' || branch.type === 'SHORT' ? 0 : 27;
          const symA = { x: mx - ux * halfGap, y: my - uy * halfGap };
          const symB = { x: mx + ux * halfGap, y: my + uy * halfGap };

          const isSource =
            branch.type === 'V' ||
            branch.type === 'I' ||
            branch.type === 'VCVS' ||
            branch.type === 'CCVS' ||
            branch.type === 'VCCS' ||
            branch.type === 'CCCS';
          const isDependent =
            branch.type === 'VCVS' ||
            branch.type === 'CCVS' ||
            branch.type === 'VCCS' ||
            branch.type === 'CCCS';

          const isClickableSource = sandboxInteractive && isSource;
          const isDeactivated =
            branch.deactivatedState === 'short' || branch.deactivatedState === 'open';
          const isHovered = hoveredBranchId === branch.id;

          const plusAtStart = !branch.polarityFlipped;
          const arrowPointsForward = !branch.currentArrowReversed;

          const valStr = formatEngineeringValue(branch);
          const showValLine = Boolean(valStr && valStr !== branch.label);
          const branchSolved = solved?.branches[branch.id];

          // Strict collision-free label placement:
          // - Horizontal branch: Name+Value centered ABOVE; +/- & voltageLabel BELOW; current arrow on wire lead
          // - Vertical branch: Name+Value anchored RIGHT; +/- & voltageLabel anchored LEFT; current arrow on upper-right lead
          const customDx = branch.labelOffset?.dx ?? 0;
          const customDy = branch.labelOffset?.dy ?? 0;

          const labelAnchor = isHorizontal ? 'middle' : 'start';
          const labelX = isHorizontal ? mx + customDx : mx + 32 + customDx;
          const labelY = isHorizontal
            ? my - (showValLine ? 38 : 26) + customDy
            : my - (showValLine ? 6 : -4) + customDy;
          const valueY = isHorizontal ? my - 22 + customDy : my + 10 + customDy;
          const solvedY = isHorizontal ? my - 52 + customDy : my + 24 + customDy;

          // Polarity (+ / -) and voltageLabel coordinates
          const plusX = isHorizontal
            ? mx + (plusAtStart ? -ux : ux) * 32
            : mx - 22;
          const plusY = isHorizontal
            ? my + 24
            : my + (plusAtStart ? -uy : uy) * 30 + 4;
          const minusX = isHorizontal
            ? mx + (plusAtStart ? ux : -ux) * 32
            : mx - 22;
          const minusY = isHorizontal
            ? my + 24
            : my + (plusAtStart ? uy : -uy) * 30 + 4;
          const voltLabelX = isHorizontal ? mx : mx - 32;
          const voltLabelY = isHorizontal ? my + 39 : my + 4;
          const voltLabelAnchor = isHorizontal ? 'middle' : 'end';

          // Current arrow on clear lead wire
          const leadDist = Math.min(Math.max(segLen * 0.30, 44), 60);
          const dirSign = arrowPointsForward ? 1 : -1;

          // For vertical branch: place arrow cleanly on upper lead (y = my - leadDist) on RIGHT side (x = mx + 12)
          // For horizontal branch: place arrow cleanly on right lead (x = mx + leadDist) BELOW wire (y = my + 14)
          // or above wire if no conflict
          const arrowCenterX = isHorizontal ? mx + leadDist : mx + 12;
          const arrowCenterY = isHorizontal ? my - 12 : my - leadDist;
          const arrowHalfLen = 11;
          const arrowStartX = isHorizontal ? arrowCenterX - ux * dirSign * arrowHalfLen : arrowCenterX;
          const arrowStartY = isHorizontal ? arrowCenterY : arrowCenterY - uy * dirSign * arrowHalfLen;
          const arrowEndX = isHorizontal ? arrowCenterX + ux * dirSign * arrowHalfLen : arrowCenterX;
          const arrowEndY = isHorizontal ? arrowCenterY : arrowCenterY + uy * dirSign * arrowHalfLen;
          const currLabelX = isHorizontal ? arrowCenterX : arrowCenterX + 10;
          const currLabelY = isHorizontal ? arrowCenterY - 9 : arrowCenterY + 4;
          const currLabelAnchor = isHorizontal ? 'middle' : 'start';

          return (
            <g
              key={branch.id}
              onMouseEnter={() => setHoveredBranchId(branch.id)}
              onMouseLeave={() => setHoveredBranchId(null)}
              onClick={() => isClickableSource && onSourceClick?.(branch)}
              className={isClickableSource ? 'cursor-pointer' : ''}
            >
              {/* Invisible hit area */}
              <line
                x1={pStart.x}
                y1={pStart.y}
                x2={pEnd.x}
                y2={pEnd.y}
                stroke="transparent"
                strokeWidth={28}
              />

              {/* Wire segments */}
              {points.map((pt, idx) => {
                if (idx === points.length - 1) return null;
                const next = points[idx + 1];
                if (idx !== symbolSegIdx) {
                  return (
                    <line
                      key={idx}
                      x1={pt.x}
                      y1={pt.y}
                      x2={next.x}
                      y2={next.y}
                      style={{ stroke: 'var(--wire-stroke)' }}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                  );
                }
                return (
                  <g key={idx}>
                    <line
                      x1={pt.x}
                      y1={pt.y}
                      x2={symA.x}
                      y2={symA.y}
                      style={{ stroke: 'var(--wire-stroke)' }}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                    <line
                      x1={symB.x}
                      y1={symB.y}
                      x2={next.x}
                      y2={next.y}
                      style={{ stroke: 'var(--wire-stroke)' }}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                  </g>
                );
              })}

              {/* Deactivated overlays (Module 4) */}
              {branch.deactivatedState === 'short' && (
                <g>
                  <line
                    x1={symA.x}
                    y1={symA.y}
                    x2={symB.x}
                    y2={symB.y}
                    className="stroke-emerald-500"
                    strokeWidth={3.5}
                  />
                  <rect
                    x={mx - 32}
                    y={my - 11}
                    width={64}
                    height={22}
                    rx={6}
                    className="fill-emerald-50 dark:fill-emerald-950 stroke-emerald-500"
                    strokeWidth={1.5}
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor="middle"
                    className="fill-emerald-700 dark:fill-emerald-300 text-[10px] font-bold"
                  >
                    SHORT (0V)
                  </text>
                </g>
              )}

              {branch.deactivatedState === 'open' && (
                <g>
                  <circle cx={symA.x} cy={symA.y} r={3.5} style={{ fill: 'var(--schematic-bg)' }} className="stroke-amber-500" strokeWidth={2} />
                  <circle cx={symB.x} cy={symB.y} r={3.5} style={{ fill: 'var(--schematic-bg)' }} className="stroke-amber-500" strokeWidth={2} />
                  <rect
                    x={mx - 32}
                    y={my - 11}
                    width={64}
                    height={22}
                    rx={6}
                    className="fill-amber-50 dark:fill-amber-950 stroke-amber-500"
                    strokeWidth={1.5}
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor="middle"
                    className="fill-amber-700 dark:fill-amber-300 text-[10px] font-bold"
                  >
                    OPEN (0A)
                  </text>
                </g>
              )}

              {/* Active Component Symbols */}
              {!isDeactivated && (
                <g>
                  {branch.type === 'R' && (
                    <polyline
                      points={[
                        `${symA.x},${symA.y}`,
                        ...Array.from({ length: 6 }, (_, i) => {
                          const t = (i + 0.5) / 6;
                          const bx = symA.x + (symB.x - symA.x) * t;
                          const by = symA.y + (symB.y - symA.y) * t;
                          const side = i % 2 === 0 ? 9.5 : -9.5;
                          return `${bx + nx * side},${by + ny * side}`;
                        }),
                        `${symB.x},${symB.y}`,
                      ].join(' ')}
                      fill="none"
                      style={branch.isUnknown || isHovered ? undefined : { stroke: 'var(--wire-stroke)' }}
                      className={
                        branch.isUnknown
                          ? 'stroke-rose-500 dark:stroke-rose-400'
                          : isHovered
                            ? 'stroke-sky-500'
                            : ''
                      }
                      strokeWidth={2.3}
                      strokeLinejoin="round"
                    />
                  )}

                  {branch.type === 'C' && (
                    <g>
                      {branch.transientMode === 'open-cap' ? (
                        <g>
                          <circle cx={symA.x} cy={symA.y} r={3.5} style={{ fill: 'var(--schematic-bg)' }} className="stroke-cyan-500" strokeWidth={2} />
                          <circle cx={symB.x} cy={symB.y} r={3.5} style={{ fill: 'var(--schematic-bg)' }} className="stroke-cyan-500" strokeWidth={2} />
                          <line
                            x1={mx - ux * 6 + nx * 13}
                            y1={my - uy * 6 + ny * 13}
                            x2={mx - ux * 6 - nx * 13}
                            y2={my - uy * 6 - ny * 13}
                            className="stroke-cyan-400/45"
                            strokeWidth={2}
                            strokeDasharray="3 3"
                          />
                          <line
                            x1={mx + ux * 6 + nx * 13}
                            y1={my + uy * 6 + ny * 13}
                            x2={mx + ux * 6 - nx * 13}
                            y2={my + uy * 6 - ny * 13}
                            className="stroke-cyan-400/45"
                            strokeWidth={2}
                            strokeDasharray="3 3"
                          />
                          <text
                            x={isHorizontal ? mx : mx + 32}
                            y={isHorizontal ? my + 24 : my + 24}
                            textAnchor={isHorizontal ? 'middle' : 'start'}
                            className="fill-cyan-600 dark:fill-cyan-400 text-[10px] font-bold"
                          >
                            OPEN (DC)
                          </text>
                        </g>
                      ) : (
                        <g>
                          <line x1={symA.x} y1={symA.y} x2={mx - ux * 5} y2={my - uy * 5} style={{ stroke: 'var(--wire-stroke)' }} strokeWidth={2.2} />
                          <line x1={mx + ux * 5} y1={my + uy * 5} x2={symB.x} y2={symB.y} style={{ stroke: 'var(--wire-stroke)' }} strokeWidth={2.2} />
                          <line
                            x1={mx - ux * 5 + nx * 13}
                            y1={my - uy * 5 + ny * 13}
                            x2={mx - ux * 5 - nx * 13}
                            y2={my - uy * 5 - ny * 13}
                            className="stroke-cyan-600 dark:stroke-cyan-400"
                            strokeWidth={3}
                          />
                          <line
                            x1={mx + ux * 5 + nx * 13}
                            y1={my + uy * 5 + ny * 13}
                            x2={mx + ux * 5 - nx * 13}
                            y2={my + uy * 5 - ny * 13}
                            className="stroke-cyan-600 dark:stroke-cyan-400"
                            strokeWidth={3}
                          />
                        </g>
                      )}
                    </g>
                  )}

                  {branch.type === 'L' && (
                    <g>
                      {branch.transientMode === 'short-ind' ? (
                        <g>
                          <line x1={symA.x} y1={symA.y} x2={symB.x} y2={symB.y} className="stroke-emerald-500" strokeWidth={3.5} />
                          <text x={mx} y={my - 14} textAnchor="middle" className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-bold">
                            SHORT (DC)
                          </text>
                        </g>
                      ) : (
                        <path
                          d={Array.from({ length: 4 }, (_, i) => {
                            const x1 = symA.x + (symB.x - symA.x) * (i / 4);
                            const y1 = symA.y + (symB.y - symA.y) * (i / 4);
                            const x2 = symA.x + (symB.x - symA.x) * ((i + 1) / 4);
                            const y2 = symA.y + (symB.y - symA.y) * ((i + 1) / 4);
                            const cx = (x1 + x2) / 2 + nx * 13;
                            const cy = (y1 + y2) / 2 + ny * 13;
                            return `${i === 0 ? `M ${x1} ${y1}` : ''} Q ${cx} ${cy} ${x2} ${y2}`;
                          }).join(' ')}
                          fill="none"
                          className={branch.isUnknown ? 'stroke-rose-500' : 'stroke-indigo-600 dark:stroke-indigo-400'}
                          strokeWidth={2.4}
                        />
                      )}
                    </g>
                  )}

                  {branch.type === 'SWITCH' && (
                    <g>
                      <circle cx={symA.x} cy={symA.y} r={3.5} style={{ fill: 'var(--schematic-bg)', stroke: 'var(--wire-stroke)' }} strokeWidth={2} />
                      <circle cx={symB.x} cy={symB.y} r={3.5} style={{ fill: 'var(--schematic-bg)', stroke: 'var(--wire-stroke)' }} strokeWidth={2} />
                      <line
                        x1={symA.x}
                        y1={symA.y}
                        x2={branch.switchState === 'closed' ? symB.x : symB.x - ux * 6 + nx * 16}
                        y2={branch.switchState === 'closed' ? symB.y : symB.y - uy * 6 + ny * 16}
                        className="stroke-amber-500"
                        strokeWidth={2.6}
                        strokeLinecap="round"
                      />
                    </g>
                  )}

                  {(branch.type === 'V' ||
                    branch.type === 'I' ||
                    branch.type === 'TEST_V' ||
                    branch.type === 'TEST_I') && (
                    <g>
                      <circle
                        cx={mx}
                        cy={my}
                        r={21}
                        style={
                          branch.type === 'TEST_V' || branch.type === 'TEST_I' || isClickableSource
                            ? undefined
                            : { fill: 'var(--schematic-bg)', stroke: 'var(--wire-stroke)' }
                        }
                        className={
                          branch.type === 'TEST_V' || branch.type === 'TEST_I'
                            ? 'fill-violet-50 dark:fill-violet-950/60 stroke-violet-500'
                            : isClickableSource
                              ? 'fill-amber-50/70 dark:fill-slate-900 stroke-amber-500 hover:stroke-sky-400'
                              : ''
                        }
                        strokeWidth={isClickableSource ? 2.6 : 2.2}
                      />
                      {(branch.type === 'V' || branch.type === 'TEST_V') && (
                        <>
                          <text
                            x={mx - ux * 9 * (plusAtStart ? 1 : -1)}
                            y={my - uy * 9 * (plusAtStart ? 1 : -1) + 4}
                            textAnchor="middle"
                            className="fill-rose-600 dark:fill-rose-400 text-[13px] font-bold"
                          >
                            +
                          </text>
                          <text
                            x={mx + ux * 9 * (plusAtStart ? 1 : -1)}
                            y={my + uy * 9 * (plusAtStart ? 1 : -1) + 4}
                            textAnchor="middle"
                            className="fill-sky-600 dark:fill-sky-400 text-[14px] font-bold"
                          >
                            −
                          </text>
                        </>
                      )}
                      {(branch.type === 'I' || branch.type === 'TEST_I') && (
                        <line
                          x1={mx - ux * 12 * (arrowPointsForward ? 1 : -1)}
                          y1={my - uy * 12 * (arrowPointsForward ? 1 : -1)}
                          x2={mx + ux * 11 * (arrowPointsForward ? 1 : -1)}
                          y2={my + uy * 11 * (arrowPointsForward ? 1 : -1)}
                          className="stroke-sky-500"
                          strokeWidth={2.5}
                          markerEnd="url(#arrow-cyan)"
                        />
                      )}
                    </g>
                  )}

                  {isDependent && (
                    <g>
                      <polygon
                        points={`${mx - ux * 24},${my - uy * 24} ${mx + nx * 21},${my + ny * 21} ${mx + ux * 24},${my + uy * 24} ${mx - nx * 21},${my - ny * 21}`}
                        className={
                          branch.isUnknown
                            ? 'fill-rose-50 dark:fill-rose-950/50 stroke-rose-500'
                            : 'fill-amber-50 dark:fill-amber-950/40 stroke-amber-500 dark:stroke-amber-400'
                        }
                        strokeWidth={2.4}
                      />
                      {(branch.type === 'VCVS' || branch.type === 'CCVS') && (
                        <>
                          <text
                            x={mx - ux * 10 * (plusAtStart ? 1 : -1)}
                            y={my - uy * 10 * (plusAtStart ? 1 : -1) + 4}
                            textAnchor="middle"
                            className="fill-rose-600 dark:fill-rose-400 text-[12px] font-bold"
                          >
                            +
                          </text>
                          <text
                            x={mx + ux * 10 * (plusAtStart ? 1 : -1)}
                            y={my + uy * 10 * (plusAtStart ? 1 : -1) + 4}
                            textAnchor="middle"
                            className="fill-sky-600 dark:fill-sky-400 text-[13px] font-bold"
                          >
                            −
                          </text>
                        </>
                      )}
                      {(branch.type === 'VCCS' || branch.type === 'CCCS') && (
                        <line
                          x1={mx - ux * 11 * (arrowPointsForward ? 1 : -1)}
                          y1={my - uy * 11 * (arrowPointsForward ? 1 : -1)}
                          x2={mx + ux * 10 * (arrowPointsForward ? 1 : -1)}
                          y2={my + uy * 10 * (arrowPointsForward ? 1 : -1)}
                          className="stroke-amber-500"
                          strokeWidth={2.4}
                          markerEnd="url(#arrow-amber)"
                        />
                      )}
                    </g>
                  )}

                  {(branch.type === 'VOLTMETER' || branch.type === 'AMMETER') && (
                    <g>
                      <circle
                        cx={mx}
                        cy={my}
                        r={19}
                        className="fill-emerald-50 dark:fill-emerald-950/60 stroke-emerald-600 dark:stroke-emerald-400"
                        strokeWidth={2.3}
                      />
                      <text
                        x={mx}
                        y={my + 5}
                        textAnchor="middle"
                        className="fill-emerald-700 dark:fill-emerald-300 text-[14px] font-extrabold"
                      >
                        {branch.type === 'VOLTMETER' ? 'V' : 'A'}
                      </text>
                    </g>
                  )}

                  {branch.type === 'SHORT' && (
                    <line x1={symA.x} y1={symA.y} x2={symB.x} y2={symB.y} className="stroke-emerald-500" strokeWidth={3} />
                  )}
                </g>
              )}

              {/* Locked badge for dependent sources */}
              {sandboxInteractive && branch.locked && (
                <g transform={`translate(${mx + 26}, ${my - 28})`}>
                  <rect width={46} height={16} rx={4} className="fill-amber-500/20 stroke-amber-500" strokeWidth={1} />
                  <text x={23} y={11} textAnchor="middle" className="fill-amber-600 dark:fill-amber-300 text-[9px] font-bold">
                    LOCKED
                  </text>
                </g>
              )}

              {/* External Reference Voltage (+/-) markers & voltageLabel — strictly opposite from element name */}
              {branch.showVoltageMarkers && (
                <g>
                  <text
                    x={plusX}
                    y={plusY}
                    textAnchor="middle"
                    className="fill-rose-600 dark:fill-rose-400 text-[15px] font-extrabold"
                  >
                    +
                  </text>
                  <text
                    x={minusX}
                    y={minusY}
                    textAnchor="middle"
                    className="fill-sky-600 dark:fill-sky-400 text-[16px] font-extrabold"
                  >
                    −
                  </text>
                  {branch.voltageLabel && (
                    <text
                      x={voltLabelX}
                      y={voltLabelY}
                      textAnchor={voltLabelAnchor}
                      className="fill-rose-600 dark:fill-rose-400 text-[11.5px] font-bold font-mono-eng"
                    >
                      <EngSvgText text={branch.voltageLabel} />
                    </text>
                  )}
                </g>
              )}

              {/* External Current Arrow on clear wire lead */}
              {branch.showCurrentArrow && (
                <g>
                  <line
                    x1={arrowStartX}
                    y1={arrowStartY}
                    x2={arrowEndX}
                    y2={arrowEndY}
                    className="stroke-sky-500"
                    strokeWidth={2.4}
                    markerEnd="url(#arrow-cyan)"
                  />
                  {branch.currentLabel && (
                    <text
                      x={currLabelX}
                      y={currLabelY}
                      textAnchor={currLabelAnchor}
                      className="fill-sky-600 dark:fill-sky-400 text-[11.5px] font-bold font-mono-eng"
                    >
                      <EngSvgText text={branch.currentLabel} />
                    </text>
                  )}
                </g>
              )}

              {/* Element Label & Value */}
              {branch.type !== 'WIRE' && branch.type !== 'SHORT' && (
                <g>
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor={labelAnchor}
                    style={branch.isUnknown ? undefined : { fill: 'var(--text-main)' }}
                    className={`text-[11.5px] font-bold ${
                      branch.isUnknown ? 'fill-rose-600 dark:fill-rose-400' : ''
                    }`}
                  >
                    <EngSvgText text={branch.label} />
                  </text>
                  {showValLine && (
                    <text
                      x={labelX}
                      y={valueY}
                      textAnchor={labelAnchor}
                      style={branch.isUnknown ? undefined : { fill: 'var(--text-muted)' }}
                      className={`text-[11px] font-mono-eng font-semibold ${
                        branch.isUnknown ? 'fill-rose-600 dark:fill-rose-400' : ''
                      }`}
                    >
                      <EngSvgText text={valStr} />
                    </text>
                  )}
                </g>
              )}

              {/* Solved Live Overlay Badge */}
              {showSolvedValues && branchSolved && branch.type !== 'WIRE' && (
                <text
                  x={labelX}
                  y={solvedY}
                  textAnchor={labelAnchor}
                  className="fill-emerald-600 dark:fill-emerald-400 text-[10.5px] font-mono-eng font-bold"
                >
                  {netlist.mode === 'dc'
                    ? `p=${branchSolved.powerP.toFixed(1)}W`
                    : `${formatComplexPolar(branchSolved.voltage, 1)}V`}
                </text>
              )}
            </g>
          );
        })}

        {/* Port Terminal Open Circles a-b */}
        {netlist.portNodes && (
          <g>
            {netlist.portNodes.map((pid, idx) => {
              const pn = nodeMap.get(pid);
              if (!pn) return null;
              return (
                <g key={`port-${pid}`}>
                  <line
                    x1={pn.x}
                    y1={pn.y}
                    x2={pn.x + 38}
                    y2={pn.y}
                    style={{ stroke: 'var(--wire-stroke)' }}
                    strokeWidth={2.2}
                  />
                  <circle
                    cx={pn.x + 41}
                    cy={pn.y}
                    r={4.5}
                    style={{ fill: 'var(--schematic-bg)' }}
                    className="stroke-violet-500"
                    strokeWidth={2.5}
                  />
                  <text
                    x={pn.x + 54}
                    y={pn.y + 4}
                    className="fill-violet-600 dark:fill-violet-400 text-[13px] font-extrabold font-mono-eng"
                  >
                    {idx === 0 ? 'a' : 'b'}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        {/* Solder Junction Dots on multi-branch rail intersections */}
        {junctionDots.map((pt, idx) => (
          <circle
            key={`junc-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r={3.3}
            style={{ fill: 'var(--wire-stroke)' }}
          />
        ))}

        {/* Render Nodes & Ground Symbol */}
        {netlist.nodes.map((node) => {
          const isSelected = selectedLassoIds.includes(node.id);
          const solvedV = solved?.nodeVoltages[node.id];

          if (node.isGround) {
            return (
              <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                <circle cx={0} cy={0} r={3.5} style={{ fill: 'var(--wire-stroke)' }} />
                <line x1={0} y1={0} x2={0} y2={14} style={{ stroke: 'var(--wire-stroke)' }} strokeWidth={2.2} />
                <line x1={-14} y1={14} x2={14} y2={14} style={{ stroke: 'var(--wire-stroke)' }} strokeWidth={2.2} />
                <line x1={-9} y1={20} x2={9} y2={20} style={{ stroke: 'var(--wire-stroke)' }} strokeWidth={2.2} />
                <line x1={-4} y1={26} x2={4} y2={26} style={{ stroke: 'var(--wire-stroke)' }} strokeWidth={2.2} />
              </g>
            );
          }

          return (
            <g
              key={node.id}
              data-lasso-item="true"
              onClick={() => lassoMode === 'supernode' && onToggleLassoId?.(node.id)}
              className={lassoMode === 'supernode' ? 'cursor-pointer' : ''}
            >
              {lassoMode === 'supernode' && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={17}
                  className={`transition-all ${
                    isSelected
                      ? 'fill-cyan-500/25 stroke-cyan-500'
                      : 'fill-sky-500/5 hover:fill-sky-500/20 stroke-sky-400/40'
                  }`}
                  strokeWidth={2}
                />
              )}
              <circle
                cx={node.x}
                cy={node.y}
                r={node.showBadge ? 5 : 3.5}
                style={isSelected ? undefined : { fill: 'var(--wire-stroke)' }}
                className={isSelected ? 'fill-cyan-500 stroke-white dark:stroke-slate-950' : ''}
                strokeWidth={isSelected ? 1.5 : 0}
              />
              {node.showBadge && (
                <g transform={`translate(${node.x + (node.badgeOffset?.dx ?? 0)}, ${node.y + (node.badgeOffset?.dy ?? -20)})`}>
                  <rect
                    x={-18}
                    y={-12}
                    width={36}
                    height={20}
                    rx={6}
                    style={
                      isSelected
                        ? undefined
                        : { fill: 'var(--bg-surface-soft)', stroke: 'var(--border-color)' }
                    }
                    className={isSelected ? 'fill-cyan-600 stroke-cyan-400' : ''}
                    strokeWidth={1.2}
                  />
                  <text
                    x={0}
                    y={2}
                    textAnchor="middle"
                    style={isSelected ? undefined : { fill: 'var(--text-main)' }}
                    className={`text-[11px] font-bold font-mono-eng ${isSelected ? 'fill-white' : ''}`}
                  >
                    <EngSvgText text={node.label} />
                  </text>
                </g>
              )}
              {showSolvedValues && solvedV && node.showBadge && (
                <text
                  x={node.x}
                  y={node.y - 38}
                  textAnchor="middle"
                  className="fill-emerald-600 dark:fill-emerald-400 text-[10.5px] font-mono-eng font-bold"
                >
                  {netlist.mode === 'dc' ? `${solvedV.re.toFixed(2)}V` : `${formatComplexPolar(solvedV, 1)}V`}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
