import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircuitBoard,
  Copy,
  Cpu,
  Download,
  Eraser,
  FileJson,
  GripHorizontal,
  Hand,
  Highlighter,
  Moon,
  MoreHorizontal,
  MousePointer2,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PenTool,
  PictureInPicture2,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  ScrollText,
  SlidersHorizontal,
  Sun,
  Trash2,
  Undo2,
  Waypoints,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CIRCUIT_STAMP_META,
  collectSnapTargets,
  computeWireJunctions,
  convertNetlistToScratchPage,
  DARK_INKS,
  deleteCircuitGroup,
  doesStrokeIntersectComponent,
  doesStrokeIntersectWire,
  drawSmoothStroke,
  duplicateCircuitGroup,
  exportPageToPng,
  exportScratchpadToJson,
  findComponentAtPoint,
  findConnectedCircuitGroup,
  findNearestSnapPoint,
  getCircuitGroupBounds,
  getComponentLabelPlacement,
  GRID_SIZE,
  LIGHT_INKS,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  resizeCircuitGroup,
  resolveStrokeColor,
  routeOrthogonalWire,
  saveScratchpadToLibrary,
  snapComponentPosition,
  snapToGrid,
  translateCircuitGroup,
  triggerTextDownload,
  type CircuitGroupSelection,
  type CircuitStampKind,
  type GroupBounds,
  type PaperPattern,
  type PaperTone,
  type PlacedComponent,
  type SavedScratchpad,
  type ScratchPadDock,
  type ScratchPagedStyle,
  type ScratchpadPreferences,
  type ScratchPageData,
  type ScratchScrollDirection,
  type ScratchScrollMode,
  type ScratchToolKind,
  type ScratchWire,
  type Stroke,
  type StrokePoint,
  type WirePoint,
} from '../../engine/scratchpadStore';
import type { CircuitNetlist } from '../../engine/types';

interface ScratchPadProps {
  open: boolean;
  onClose: () => void;
  appThemeMode: 'dark' | 'light';
  contextLabel?: string;
  activeNetlist?: CircuitNetlist | null;
  dockMode: ScratchPadDock;
  onChangeDockMode: (mode: ScratchPadDock) => void;
  dockSizePct: number;
  onChangeDockSizePct: (pct: number) => void;
  prefs: ScratchpadPreferences;
  onUpdatePrefs?: (prefs: ScratchpadPreferences) => void;
  loadedPad: SavedScratchpad | null;
  onSavedPad: (pad: SavedScratchpad) => void;
  onOpenLibrary: () => void;
}

const WIDTH_PRESETS: Array<{ label: string; width: number }> = [
  { label: 'Fine', width: 2 },
  { label: 'Med', width: 3.5 },
  { label: 'Bold', width: 6 },
];

function isEmrEraseEvent(ev: PointerEvent | React.PointerEvent): boolean {
  if (ev.pointerType !== 'pen') return false;
  return (
    ev.button === 5 ||
    ev.button === 2 ||
    (ev.buttons & 32) !== 0 ||
    (ev.buttons & 2) !== 0
  );
}

function renderComponentSvgBody(
  kind: CircuitStampKind,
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
  }
}

export const ScratchPad: React.FC<ScratchPadProps> = ({
  open,
  onClose,
  appThemeMode,
  contextLabel,
  activeNetlist,
  dockMode,
  onChangeDockMode,
  dockSizePct,
  onChangeDockSizePct,
  prefs,
  onUpdatePrefs,
  loadedPad,
  onSavedPad,
  onOpenLibrary,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const rawWirePointsRef = useRef<WirePoint[]>([]);
  const wireStartSnapRef = useRef<{ pt: WirePoint; snapped: boolean } | null>(null);
  const deletedPageTimerRef = useRef<number | null>(null);
  const statusToastTimerRef = useRef<number | null>(null);
  const longHoldTimerRef = useRef<number | null>(null);
  const longHoldStartRef = useRef<{ x: number; y: number } | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const wheelFlipCooldownRef = useRef(0);
  const erasedSessionRef = useRef<{ snapshotTaken: boolean }>({ snapshotTaken: false });
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    startDist: number;
    lastMidX: number;
    lastMidY: number;
    startZoom: number;
    lastZoom: number;
  } | null>(null);
  const oneFingerScrollRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const [padId, setPadId] = useState<string>(() => `pad-${Date.now()}`);
  const [padTitle, setPadTitle] = useState<string>('Workshop Notes');
  const [pages, setPages] = useState<ScratchPageData[]>([
    { strokes: [], components: [], wires: [] },
  ]);
  const [redoStacks, setRedoStacks] = useState<ScratchPageData[][]>([[]]);
  const [undoStacks, setUndoStacks] = useState<ScratchPageData[][]>([[]]);
  const [pageIdx, setPageIdx] = useState(0);

  const [tool, setTool] = useState<ScratchToolKind>('pen');
  const [pattern, setPattern] = useState<PaperPattern>(() => prefs.defaultPattern);
  const [tone, setTone] = useState<PaperTone>(() =>
    prefs.tonePref === 'auto' ? appThemeMode : prefs.tonePref,
  );
  const [manualToneSession, setManualToneSession] = useState(false);

  const [colorIdx, setColorIdx] = useState(0);
  const [strokeWidth, setStrokeWidth] = useState(3.5);
  const [penOnly, setPenOnly] = useState(() => prefs.defaultPenOnly);
  const [stylusDetected, setStylusDetected] = useState(false);
  const [emrActive, setEmrActive] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [viewportSize, setViewportSize] = useState({ w: 640, h: 460 });
  const [scrollMode, setScrollMode] = useState<ScratchScrollMode>(
    () => prefs.scrollMode ?? 'paged',
  );
  const [scrollDirection, setScrollDirection] = useState<ScratchScrollDirection>(
    () => prefs.scrollDirection ?? 'vertical',
  );
  const [pagedStyle, setPagedStyle] = useState<ScratchPagedStyle>(
    () => prefs.pagedStyle ?? 'scroll',
  );
  const [flipAnimClass, setFlipAnimClass] = useState('');
  const [infiniteExtraX, setInfiniteExtraX] = useState(0);
  const [infiniteExtraY, setInfiniteExtraY] = useState(0);

  const [stampsOpen, setStampsOpen] = useState(true);
  const [openMenu, setOpenMenu] = useState<'style' | 'paper' | 'pages' | 'more' | null>(null);
  const [selectedCompId, setSelectedCompId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<CircuitGroupSelection | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [deletedPageUndo, setDeletedPageUndo] = useState<{
    page: ScratchPageData;
    index: number;
  } | null>(null);

  const [activeSnapIndicator, setActiveSnapIndicator] = useState<WirePoint | null>(null);
  const [activeWirePreview, setActiveWirePreview] = useState<{
    points: WirePoint[];
    startPt: WirePoint;
    endPt: WirePoint;
    startSnapped: boolean;
    endSnapped: boolean;
  } | null>(null);

  // Visible brush / eraser cursor state
  const [cursorInfo, setCursorInfo] = useState<{
    x: number;
    y: number;
    visible: boolean;
    erasing: boolean;
  }>({ x: 0, y: 0, visible: false, erasing: false });

  // Floating geometry + snap ghost
  const [floatRect, setFloatRect] = useState(() => {
    const w = typeof window !== 'undefined' ? Math.min(720, Math.round(window.innerWidth * 0.6)) : 640;
    const h = typeof window !== 'undefined' ? Math.min(540, Math.round(window.innerHeight * 0.62)) : 480;
    return {
      x: typeof window !== 'undefined' ? Math.max(24, window.innerWidth - w - 24) : 80,
      y: 72,
      w,
      h,
    };
  });
  const [snapPreview, setSnapPreview] = useState<Exclude<ScratchPadDock, 'float'> | null>(null);

  // Dragging stamp from palette onto canvas
  const [draggingStamp, setDraggingStamp] = useState<{
    kind: CircuitStampKind;
    clientX: number;
    clientY: number;
    canvasX: number | null;
    canvasY: number | null;
  } | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      if (deletedPageTimerRef.current !== null) window.clearTimeout(deletedPageTimerRef.current);
      if (statusToastTimerRef.current !== null) window.clearTimeout(statusToastTimerRef.current);
      if (longHoldTimerRef.current !== null) window.clearTimeout(longHoldTimerRef.current);
      if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setScrollMode(prefs.scrollMode ?? 'paged');
    setScrollDirection(prefs.scrollDirection ?? 'vertical');
    setPagedStyle(prefs.pagedStyle ?? 'scroll');
  }, [prefs.scrollMode, prefs.scrollDirection, prefs.pagedStyle]);

  // Close nested toolbar popovers on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-scratchpad-popover-root="true"]')) return;
      setOpenMenu(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  // Sync tone automatically with app theme unless user explicitly overrides during session
  useEffect(() => {
    if (prefs.tonePref === 'auto' && !manualToneSession) {
      setTone(appThemeMode);
    } else if (prefs.tonePref !== 'auto') {
      setTone(prefs.tonePref);
      setManualToneSession(false);
    }
  }, [appThemeMode, prefs.tonePref, manualToneSession]);

  // Load pad when selected from Library
  useEffect(() => {
    if (!loadedPad) return;
    setPadId(loadedPad.id);
    setPadTitle(loadedPad.title);
    setPattern(loadedPad.pattern);
    setTone(loadedPad.tone);
    setManualToneSession(true);
    const normalizedPages =
      loadedPad.pages.length > 0
        ? loadedPad.pages.map((pg) => ({
            strokes: pg.strokes ?? [],
            components: pg.components ?? [],
            wires: pg.wires ?? [],
          }))
        : [{ strokes: [], components: [], wires: [] }];
    setPages(normalizedPages);
    setUndoStacks(normalizedPages.map(() => []));
    setRedoStacks(normalizedPages.map(() => []));
    setPageIdx(0);
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedGroup(null);
    setDeletedPageUndo(null);
  }, [loadedPad]);

  const inkPalette = tone === 'dark' ? DARK_INKS : LIGHT_INKS;
  const currentInk = inkPalette[colorIdx] ?? inkPalette[0];
  const currentPage: ScratchPageData = pages[pageIdx] ?? {
    strokes: [],
    components: [],
    wires: [],
  };
  const currentWires = currentPage.wires ?? [];
  const currentUndo = undoStacks[pageIdx] ?? [];
  const currentRedo = redoStacks[pageIdx] ?? [];

  const wireJunctions = useMemo(() => computeWireJunctions(currentWires), [currentWires]);
  const selectedGroupBounds = useMemo(
    () =>
      selectedGroup
        ? getCircuitGroupBounds(selectedGroup.compIds, selectedGroup.wireIds, currentPage)
        : null,
    [selectedGroup, currentPage],
  );
  const selectedCompSet = useMemo(
    () => new Set(selectedGroup?.compIds ?? []),
    [selectedGroup],
  );
  const selectedWireSet = useMemo(
    () => new Set(selectedGroup?.wireIds ?? []),
    [selectedGroup],
  );

  const { logicalW, logicalH } = useMemo(() => {
    const vw = Math.max(viewportSize.w || 640, 420);
    const vh = Math.max(viewportSize.h || 460, 340);
    let maxX = 0;
    let maxY = 0;
    for (const s of currentPage.strokes) {
      for (const pt of s.points) {
        if (pt.x + 24 > maxX) maxX = pt.x + 24;
        if (pt.y + 24 > maxY) maxY = pt.y + 24;
      }
    }
    for (const c of currentPage.components) {
      if (c.x + 48 > maxX) maxX = c.x + 48;
      if (c.y + 48 > maxY) maxY = c.y + 48;
    }
    for (const w of currentWires) {
      for (const pt of w.points) {
        if (pt.x + 24 > maxX) maxX = pt.x + 24;
        if (pt.y + 24 > maxY) maxY = pt.y + 24;
      }
    }

    if (scrollMode === 'infinite') {
      if (scrollDirection === 'horizontal') {
        return {
          logicalW:
            Math.max(vw * 2, PAGE_WIDTH * 2, snapToGrid(maxX + 360)) + infiniteExtraX,
          logicalH: Math.max(vh, snapToGrid(maxY + 96)),
        };
      }
      return {
        logicalW: Math.max(vw, snapToGrid(maxX + 96)),
        logicalH:
          Math.max(vh * 2.2, PAGE_HEIGHT * 2, snapToGrid(maxY + 320)) + infiniteExtraY,
      };
    }

    return {
      logicalW: Math.max(vw, snapToGrid(maxX + 48)),
      logicalH: Math.max(vh, snapToGrid(maxY + 48)),
    };
  }, [
    viewportSize,
    currentPage.strokes,
    currentPage.components,
    currentWires,
    scrollMode,
    scrollDirection,
    infiniteExtraX,
    infiniteExtraY,
  ]);

  const updateScrollPrefs = useCallback(
    (patch: Partial<Pick<ScratchpadPreferences, 'scrollMode' | 'scrollDirection' | 'pagedStyle'>>) => {
      const nextMode = patch.scrollMode ?? scrollMode;
      const nextDir = patch.scrollDirection ?? scrollDirection;
      const nextStyle = patch.pagedStyle ?? pagedStyle;
      if (patch.scrollMode !== undefined) setScrollMode(patch.scrollMode);
      if (patch.scrollDirection !== undefined) setScrollDirection(patch.scrollDirection);
      if (patch.pagedStyle !== undefined) setPagedStyle(patch.pagedStyle);
      onUpdatePrefs?.({
        ...prefs,
        scrollMode: nextMode,
        scrollDirection: nextDir,
        pagedStyle: nextStyle,
      });
    },
    [onUpdatePrefs, prefs, scrollMode, scrollDirection, pagedStyle],
  );

  const goToPage = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(pages.length - 1, targetIdx));
      if (clamped === pageIdx) return;
      const isNext = clamped > pageIdx;
      setPageIdx(clamped);
      setSelectedCompId(null);
      setSelectedWireId(null);
      setSelectedGroup(null);
      if (scrollMode === 'paged' && pagedStyle === 'flip') {
        const cls =
          scrollDirection === 'horizontal'
            ? isNext
              ? 'skewl-page-flip-next-h'
              : 'skewl-page-flip-prev-h'
            : isNext
              ? 'skewl-page-flip-next-v'
              : 'skewl-page-flip-prev-v';
        setFlipAnimClass(cls);
        if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
        flipTimerRef.current = window.setTimeout(() => {
          setFlipAnimClass('');
          flipTimerRef.current = null;
        }, 290);
      }
      if (viewportRef.current) {
        viewportRef.current.scrollTo({ top: 0, left: 0 });
      }
    },
    [pages.length, pageIdx, scrollMode, pagedStyle, scrollDirection],
  );
  const visibleSnapNodes = useMemo(
    () =>
      tool === 'wire' || draggingStamp || activeSnapIndicator
        ? collectSnapTargets(currentPage, undefined, true)
        : [],
    [tool, draggingStamp, activeSnapIndicator, currentPage],
  );

  const showNotice = useCallback((msg: string) => {
    setStatusToast(msg);
    if (statusToastTimerRef.current !== null) {
      window.clearTimeout(statusToastTimerRef.current);
    }
    statusToastTimerRef.current = window.setTimeout(() => {
      setStatusToast(null);
      statusToastTimerRef.current = null;
    }, 2400);
  }, []);

  const pushPageSnapshot = useCallback(
    (updater: (page: ScratchPageData) => ScratchPageData) => {
      setPages((prevPages) => {
        const snapshot = prevPages[pageIdx] ?? { strokes: [], components: [], wires: [] };
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pageIdx ? [...u.slice(-39), snapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((r, i) => (i === pageIdx ? [] : r)));
        return prevPages.map((pg, i) => (i === pageIdx ? updater(pg) : pg));
      });
    },
    [pageIdx],
  );

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const w = logicalW;
    const h = logicalH;
    if (w <= 0 || h <= 0) return;

    const maxDim = Math.max(w, h, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5, 4096 / maxDim);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (const s of currentPage.strokes) {
      drawSmoothStroke(ctx, s, tone);
    }
    if (activeStrokeRef.current) {
      drawSmoothStroke(ctx, activeStrokeRef.current, tone);
    }
  }, [currentPage.strokes, tone, logicalW, logicalH]);

  useEffect(() => {
    if (!open) return;
    redraw();
  }, [open, redraw, dockMode, dockSizePct, floatRect.w, floatRect.h, pageIdx, tone, zoom, scrollMode, scrollDirection]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const updateSize = () => {
      if (vp.clientWidth > 0 && vp.clientHeight > 0) {
        setViewportSize({ w: vp.clientWidth, h: vp.clientHeight });
      }
      if (open) redraw();
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(vp);
    return () => observer.disconnect();
  }, [open, redraw]);

  const clearLongHoldTimer = () => {
    if (longHoldTimerRef.current !== null) {
      window.clearTimeout(longHoldTimerRef.current);
      longHoldTimerRef.current = null;
    }
    longHoldStartRef.current = null;
  };

  const applyLiveEraseAtPoints = (pts: StrokePoint[], radius: number) => {
    const hitCompIds = new Set<string>();
    for (const comp of currentPage.components) {
      if (doesStrokeIntersectComponent(pts, comp, radius)) {
        hitCompIds.add(comp.id);
      }
    }
    const hitWireIds = new Set<string>();
    for (const w of currentWires) {
      if (doesStrokeIntersectWire(pts, w, radius)) {
        hitWireIds.add(w.id);
      }
    }
    if (hitCompIds.size === 0 && hitWireIds.size === 0) return;

    if (!erasedSessionRef.current.snapshotTaken) {
      erasedSessionRef.current.snapshotTaken = true;
      const snapshot = currentPage;
      setUndoStacks((prevUndo) =>
        prevUndo.map((u, i) => (i === pageIdx ? [...u.slice(-39), snapshot] : u)),
      );
      setRedoStacks((prevRedo) => prevRedo.map((r, i) => (i === pageIdx ? [] : r)));
    }

    setPages((prev) =>
      prev.map((pg, i) =>
        i === pageIdx
          ? {
              ...pg,
              components: pg.components.filter((c) => !hitCompIds.has(c.id)),
              wires: (pg.wires ?? []).filter((w) => !hitWireIds.has(w.id)),
            }
          : pg,
      ),
    );
    if (selectedCompId && hitCompIds.has(selectedCompId)) setSelectedCompId(null);
    if (selectedWireId && hitWireIds.has(selectedWireId)) setSelectedWireId(null);
    if (
      selectedGroup &&
      (selectedGroup.compIds.some((id) => hitCompIds.has(id)) ||
        selectedGroup.wireIds.some((id) => hitWireIds.has(id)))
    ) {
      setSelectedGroup(null);
    }
  };

  const toCanvasPoint = (ev: PointerEvent, rect: DOMRect): StrokePoint => {
    const rawP = ev.pointerType === 'pen' && ev.pressure > 0 ? ev.pressure : 0.5;
    return {
      x: (ev.clientX - rect.left) / zoom,
      y: (ev.clientY - rect.top) / zoom,
      p: Math.max(0.12, Math.min(1, rawP)),
    };
  };

  const handleViewportPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen') setStylusDetected(true);
    if (e.pointerType !== 'touch') return;

    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activeTouchesRef.current.size === 2) {
      const pts = Array.from(activeTouchesRef.current.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchStateRef.current = {
        startDist: dist,
        lastMidX: midX,
        lastMidY: midY,
        startZoom: zoom,
        lastZoom: zoom,
      };
      oneFingerScrollRef.current = null;
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      wireStartSnapRef.current = null;
      setActiveWirePreview(null);
      setActiveSnapIndicator(null);
      clearLongHoldTimer();
      redraw();
      e.stopPropagation();
      return;
    }

    if (activeTouchesRef.current.size === 1 && (stylusDetected || penOnly)) {
      if ((e.target as HTMLElement).closest('button, input')) return;
      oneFingerScrollRef.current = {
        pointerId: e.pointerId,
        lastX: e.clientX,
        lastY: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
      };
    }
  };

  const handleViewportPointerMoveCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    if (!activeTouchesRef.current.has(e.pointerId)) return;
    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activeTouchesRef.current.size >= 2 && pinchStateRef.current) {
      e.preventDefault();
      e.stopPropagation();
      const pts = Array.from(activeTouchesRef.current.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const ps = pinchStateRef.current;

      const ratio = dist / ps.startDist;
      const nextZoom = Math.max(0.5, Math.min(2.5, Math.round(ps.startZoom * ratio * 100) / 100));
      const vp = viewportRef.current;
      if (vp) {
        const vpRect = vp.getBoundingClientRect();
        const anchorX = midX - vpRect.left + vp.scrollLeft;
        const anchorY = midY - vpRect.top + vp.scrollTop;
        const scaleFactor = nextZoom / Math.max(ps.lastZoom, 0.1);
        const dx = midX - ps.lastMidX;
        const dy = midY - ps.lastMidY;
        vp.scrollLeft = Math.max(0, anchorX * scaleFactor - (midX - vpRect.left) - dx);
        vp.scrollTop = Math.max(0, anchorY * scaleFactor - (midY - vpRect.top) - dy);
      }
      ps.lastMidX = midX;
      ps.lastMidY = midY;
      ps.lastZoom = nextZoom;
      setZoom(nextZoom);
      return;
    }

    if (oneFingerScrollRef.current && oneFingerScrollRef.current.pointerId === e.pointerId) {
      const vp = viewportRef.current;
      if (vp) {
        const dx = e.clientX - oneFingerScrollRef.current.lastX;
        const dy = e.clientY - oneFingerScrollRef.current.lastY;
        vp.scrollLeft -= dx;
        vp.scrollTop -= dy;
      }
      oneFingerScrollRef.current.lastX = e.clientX;
      oneFingerScrollRef.current.lastY = e.clientY;
    }
  };

  const handleViewportPointerUpCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'touch') return;
    activeTouchesRef.current.delete(e.pointerId);
    if (activeTouchesRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (oneFingerScrollRef.current && oneFingerScrollRef.current.pointerId === e.pointerId) {
      const totalDx = e.clientX - oneFingerScrollRef.current.startX;
      const totalDy = e.clientY - oneFingerScrollRef.current.startY;
      const vp = viewportRef.current;
      if (scrollMode === 'paged' && pages.length > 1 && vp) {
        if (scrollDirection === 'horizontal' && Math.abs(totalDx) > 72 && Math.abs(totalDx) > Math.abs(totalDy) * 1.4) {
          if (totalDx < 0 && pageIdx < pages.length - 1) goToPage(pageIdx + 1);
          else if (totalDx > 0 && pageIdx > 0) goToPage(pageIdx - 1);
        } else if (
          scrollDirection === 'vertical' &&
          Math.abs(totalDy) > 72 &&
          Math.abs(totalDy) > Math.abs(totalDx) * 1.4 &&
          zoom <= 1.05
        ) {
          if (totalDy < 0 && pageIdx < pages.length - 1) goToPage(pageIdx + 1);
          else if (totalDy > 0 && pageIdx > 0) goToPage(pageIdx - 1);
        }
      }
      oneFingerScrollRef.current = null;
    }
  };

  const handleViewportWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;
      setZoom((z) => Math.max(0.5, Math.min(2.5, Math.round(z * factor * 100) / 100)));
      return;
    }
    const vp = viewportRef.current;
    if (
      scrollMode === 'paged' &&
      pages.length > 1 &&
      vp &&
      Date.now() - wheelFlipCooldownRef.current > 320
    ) {
      if (scrollDirection === 'vertical') {
        const atBottom = vp.scrollTop + vp.clientHeight >= vp.scrollHeight - 2;
        const atTop = vp.scrollTop <= 2;
        if (atBottom && e.deltaY > 24 && pageIdx < pages.length - 1) {
          wheelFlipCooldownRef.current = Date.now();
          goToPage(pageIdx + 1);
          return;
        }
        if (atTop && e.deltaY < -24 && pageIdx > 0) {
          wheelFlipCooldownRef.current = Date.now();
          goToPage(pageIdx - 1);
          return;
        }
      } else {
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        const atRight = vp.scrollLeft + vp.clientWidth >= vp.scrollWidth - 2;
        const atLeft = vp.scrollLeft <= 2;
        if (atRight && d > 24 && pageIdx < pages.length - 1) {
          wheelFlipCooldownRef.current = Date.now();
          goToPage(pageIdx + 1);
          return;
        }
        if (atLeft && d < -24 && pageIdx > 0) {
          wheelFlipCooldownRef.current = Date.now();
          goToPage(pageIdx - 1);
          return;
        }
      }
    }
    if (scrollMode === 'infinite' && scrollDirection === 'horizontal' && !e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      if (vp) {
        vp.scrollLeft += e.deltaY;
      }
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'pen') setStylusDetected(true);
    if (e.pointerType === 'touch' && (activeTouchesRef.current.size >= 2 || stylusDetected || penOnly)) {
      return;
    }

    const hardwareErasing = isEmrEraseEvent(e);
    setEmrActive(hardwareErasing);

    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (tool === 'select' && !hardwareErasing) {
      setSelectedCompId(null);
      setSelectedWireId(null);
      setSelectedGroup(null);
      return;
    }

    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    activePointerIdRef.current = e.pointerId;

    const rect = canvas.getBoundingClientRect();
    const pt = toCanvasPoint(e.nativeEvent, rect);
    const isWireMode = tool === 'wire' && !hardwareErasing;
    const isEraseMode = hardwareErasing || tool === 'eraser';

    setCursorInfo({
      x: pt.x,
      y: pt.y,
      visible: true,
      erasing: isEraseMode,
    });

    if (isWireMode) {
      const targets = collectSnapTargets(currentPage, undefined, true);
      const nearest = findNearestSnapPoint(pt, targets, 18);
      const startPt = nearest ?? { x: snapToGrid(pt.x), y: snapToGrid(pt.y) };
      wireStartSnapRef.current = { pt: startPt, snapped: Boolean(nearest) };
      rawWirePointsRef.current = [{ x: pt.x, y: pt.y }];
      setActiveWirePreview({
        points: [startPt],
        startPt,
        endPt: startPt,
        startSnapped: Boolean(nearest),
        endSnapped: false,
      });
      setActiveSnapIndicator(nearest);
      return;
    }

    if (isEraseMode) {
      erasedSessionRef.current = { snapshotTaken: false };
      const eraserRadius = Math.max(12, strokeWidth * 2.2);
      applyLiveEraseAtPoints([pt], eraserRadius);
    } else {
      clearLongHoldTimer();
      const hitComp = findComponentAtPoint(pt, currentPage.components, 8);
      if (hitComp) {
        longHoldStartRef.current = { x: e.clientX, y: e.clientY };
        longHoldTimerRef.current = window.setTimeout(() => {
          longHoldTimerRef.current = null;
          const group = findConnectedCircuitGroup(hitComp.id, currentPage);
          if (group) {
            activeStrokeRef.current = null;
            activePointerIdRef.current = null;
            redraw();
            setSelectedGroup(group);
            setSelectedCompId(null);
            setSelectedWireId(null);
            setTool('select');
            showNotice(
              `Selected connected circuit (${group.compIds.length} parts, ${group.wireIds.length} wires)`,
            );
          }
        }, 420);
      }
    }

    const effectiveTool: Stroke['tool'] = isEraseMode
      ? 'eraser'
      : tool === 'highlighter'
        ? 'highlighter'
        : 'pen';

    activeStrokeRef.current = {
      tool: effectiveTool,
      inkId: currentInk.id,
      color: currentInk.hex,
      width: strokeWidth,
      points: [pt],
    };
    redraw();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hardwareErasing = isEmrEraseEvent(e);
    setEmrActive(hardwareErasing);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / zoom;
    const y = (e.clientY - rect.top) / zoom;
    const showErasing = hardwareErasing || tool === 'eraser';
    setCursorInfo({ x, y, visible: true, erasing: showErasing });

    if (tool === 'wire' && !hardwareErasing && activePointerIdRef.current === null) {
      const targets = collectSnapTargets(currentPage, undefined, true);
      setActiveSnapIndicator(findNearestSnapPoint({ x, y }, targets, 18));
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    if (e.pointerType === 'touch' && (activeTouchesRef.current.size >= 2 || stylusDetected || penOnly)) {
      return;
    }
    e.preventDefault();

    if (
      longHoldStartRef.current &&
      Math.hypot(e.clientX - longHoldStartRef.current.x, e.clientY - longHoldStartRef.current.y) > 7
    ) {
      clearLongHoldTimer();
    }

    if (scrollMode === 'infinite') {
      if (scrollDirection === 'vertical' && y > logicalH - 140) {
        setInfiniteExtraY((ext) => ext + 480);
      } else if (scrollDirection === 'horizontal' && x > logicalW - 140) {
        setInfiniteExtraX((ext) => ext + 640);
      }
    }

    if (tool === 'wire' && !hardwareErasing && wireStartSnapRef.current) {
      const rawPts = rawWirePointsRef.current;
      const last = rawPts[rawPts.length - 1];
      if (!last || Math.hypot(x - last.x, y - last.y) >= 2) {
        rawPts.push({ x, y });
      }
      const targets = collectSnapTargets(currentPage, undefined, true);
      const nearestEnd = findNearestSnapPoint({ x, y }, targets, 18);
      const endPt = nearestEnd ?? { x: snapToGrid(x), y: snapToGrid(y) };
      const routed = routeOrthogonalWire(
        rawPts,
        wireStartSnapRef.current.pt,
        endPt,
        currentPage.components,
      );
      setActiveWirePreview({
        points: routed,
        startPt: wireStartSnapRef.current.pt,
        endPt,
        startSnapped: wireStartSnapRef.current.snapped,
        endSnapped: Boolean(nearestEnd),
      });
      setActiveSnapIndicator(nearestEnd);
      return;
    }

    if (!activeStrokeRef.current) return;

    const coalesced = e.nativeEvent.getCoalescedEvents?.();
    const events = coalesced && coalesced.length > 0 ? coalesced : [e.nativeEvent];

    const pts = activeStrokeRef.current.points;
    for (const ev of events) {
      const nextPt = toCanvasPoint(ev, rect);
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(nextPt.x - prev.x, nextPt.y - prev.y) >= 0.8) {
        pts.push(nextPt);
      }
    }

    if (showErasing) {
      const eraserRadius = Math.max(12, strokeWidth * 2.2);
      applyLiveEraseAtPoints(pts.slice(-4), eraserRadius);
    }

    const ctx = canvas.getContext('2d');
    if (ctx && pts.length >= 2) {
      const maxDim = Math.max(logicalW, logicalH, 1);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5, 4096 / maxDim);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, logicalW, logicalH);
      for (const s of currentPage.strokes) drawSmoothStroke(ctx, s, tone);
      drawSmoothStroke(ctx, activeStrokeRef.current, tone);
    }
  };

  const commitActiveStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    clearLongHoldTimer();
    const hardwareErasing = isEmrEraseEvent(e);
    setEmrActive(hardwareErasing);
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    try {
      if (canvasRef.current?.hasPointerCapture(e.pointerId)) {
        canvasRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (tool === 'wire' && !hardwareErasing && wireStartSnapRef.current) {
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const rawX = rect ? (e.clientX - rect.left) / zoom : wireStartSnapRef.current.pt.x;
      const rawY = rect ? (e.clientY - rect.top) / zoom : wireStartSnapRef.current.pt.y;
      const targets = collectSnapTargets(currentPage, undefined, true);
      const nearestEnd = findNearestSnapPoint({ x: rawX, y: rawY }, targets, 18);
      const endPt = nearestEnd ?? { x: snapToGrid(rawX), y: snapToGrid(rawY) };
      const routed = routeOrthogonalWire(
        rawWirePointsRef.current,
        wireStartSnapRef.current.pt,
        endPt,
        currentPage.components,
      );
      wireStartSnapRef.current = null;
      rawWirePointsRef.current = [];
      setActiveWirePreview(null);
      setActiveSnapIndicator(null);

      if (routed.length >= 2) {
        const newWire: ScratchWire = {
          id: `wire-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          points: routed,
          inkId: currentInk.id,
          color: currentInk.hex,
        };
        pushPageSnapshot((pg) => ({
          ...pg,
          wires: [...(pg.wires ?? []), newWire],
        }));
      }
      return;
    }

    const stroke = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (!stroke || stroke.points.length === 0) return;

    if (stroke.tool === 'eraser') {
      const eraserRadius = Math.max(12, stroke.width * 2.2);
      const alreadySnapshotted = erasedSessionRef.current.snapshotTaken;
      erasedSessionRef.current.snapshotTaken = false;
      const applyErase = (pg: ScratchPageData): ScratchPageData => ({
        ...pg,
        strokes: [...pg.strokes, stroke],
        components: pg.components.filter(
          (c) => !doesStrokeIntersectComponent(stroke.points, c, eraserRadius),
        ),
        wires: (pg.wires ?? []).filter(
          (w) => !doesStrokeIntersectWire(stroke.points, w, eraserRadius),
        ),
      });
      if (alreadySnapshotted) {
        setPages((prev) => prev.map((pg, i) => (i === pageIdx ? applyErase(pg) : pg)));
      } else {
        pushPageSnapshot(applyErase);
      }
      return;
    }

    // Pen auto-routing when drawing between two component/wire nodes
    if (
      stroke.tool === 'pen' &&
      stroke.points.length >= 2 &&
      (currentPage.components.length > 0 || currentWires.length > 0)
    ) {
      const nodeTargets = collectSnapTargets(currentPage, undefined, false);
      const startNode = findNearestSnapPoint(stroke.points[0], nodeTargets, 16);
      const endNode = findNearestSnapPoint(
        stroke.points[stroke.points.length - 1],
        nodeTargets,
        16,
      );

      if (startNode && endNode && Math.hypot(endNode.x - startNode.x, endNode.y - startNode.y) >= 12) {
        let pathLen = 0;
        for (let i = 1; i < stroke.points.length; i++) {
          pathLen += Math.hypot(
            stroke.points[i].x - stroke.points[i - 1].x,
            stroke.points[i].y - stroke.points[i - 1].y,
          );
        }
        const manhattanDist =
          Math.abs(endNode.x - startNode.x) + Math.abs(endNode.y - startNode.y);
        if (pathLen <= Math.max(manhattanDist * 3.5 + 48, 120)) {
          const routed = routeOrthogonalWire(
            stroke.points,
            startNode,
            endNode,
            currentPage.components,
          );
          if (routed.length >= 2) {
            const autoWire: ScratchWire = {
              id: `wire-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              points: routed,
              inkId: stroke.inkId,
              color: stroke.color,
            };
            pushPageSnapshot((pg) => ({
              ...pg,
              wires: [...(pg.wires ?? []), autoWire],
            }));
            return;
          }
        }
      }
    }

    pushPageSnapshot((pg) => ({ ...pg, strokes: [...pg.strokes, stroke] }));
  };

  const handleUndo = () => {
    if (currentUndo.length === 0) return;
    const prevSnapshot = currentUndo[currentUndo.length - 1];
    const nowSnapshot = currentPage;
    setUndoStacks((u) => u.map((s, i) => (i === pageIdx ? s.slice(0, -1) : s)));
    setRedoStacks((r) => r.map((s, i) => (i === pageIdx ? [...s, nowSnapshot] : s)));
    setPages((p) => p.map((pg, i) => (i === pageIdx ? prevSnapshot : pg)));
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedGroup(null);
  };

  const handleRedo = () => {
    if (currentRedo.length === 0) return;
    const nextSnapshot = currentRedo[currentRedo.length - 1];
    const nowSnapshot = currentPage;
    setRedoStacks((r) => r.map((s, i) => (i === pageIdx ? s.slice(0, -1) : s)));
    setUndoStacks((u) => u.map((s, i) => (i === pageIdx ? [...s, nowSnapshot] : s)));
    setPages((p) => p.map((pg, i) => (i === pageIdx ? nextSnapshot : pg)));
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedGroup(null);
  };

  const handleClearPage = () => {
    if (
      currentPage.strokes.length === 0 &&
      currentPage.components.length === 0 &&
      currentWires.length === 0
    ) {
      return;
    }
    pushPageSnapshot(() => ({ strokes: [], components: [], wires: [] }));
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedGroup(null);
    setOpenMenu(null);
  };

  const handleAddPage = () => {
    const newIdx = pages.length;
    setPages((prev) => [...prev, { strokes: [], components: [], wires: [] }]);
    setUndoStacks((prev) => [...prev, []]);
    setRedoStacks((prev) => [...prev, []]);
    goToPage(newIdx);
    setOpenMenu(null);
  };

  const handleDuplicatePage = () => {
    const clone: ScratchPageData = {
      strokes: currentPage.strokes.map((s) => ({ ...s, points: s.points.map((pt) => ({ ...pt })) })),
      components: currentPage.components.map((c, idx) => ({
        ...c,
        id: `cmp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
      wires: currentWires.map((w, idx) => ({
        ...w,
        id: `wire-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        points: w.points.map((pt) => ({ ...pt })),
      })),
    };
    const insertIdx = pageIdx + 1;
    setPages((prev) => [...prev.slice(0, insertIdx), clone, ...prev.slice(insertIdx)]);
    setUndoStacks((prev) => [...prev.slice(0, insertIdx), [], ...prev.slice(insertIdx)]);
    setRedoStacks((prev) => [...prev.slice(0, insertIdx), [], ...prev.slice(insertIdx)]);
    setPageIdx(insertIdx);
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedGroup(null);
    setOpenMenu(null);
  };

  const handleDeletePage = (targetIdx: number) => {
    if (pages.length <= 1) return;
    const removedPage = pages[targetIdx];
    setPages((prev) => prev.filter((_, i) => i !== targetIdx));
    setUndoStacks((prev) => prev.filter((_, i) => i !== targetIdx));
    setRedoStacks((prev) => prev.filter((_, i) => i !== targetIdx));
    setPageIdx((prevIdx) => {
      const nextCount = pages.length - 1;
      if (prevIdx > targetIdx) return prevIdx - 1;
      return Math.min(prevIdx, nextCount - 1);
    });
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedGroup(null);
    setOpenMenu(null);

    if (removedPage) {
      setDeletedPageUndo({ page: removedPage, index: targetIdx });
      if (deletedPageTimerRef.current !== null) {
        window.clearTimeout(deletedPageTimerRef.current);
      }
      deletedPageTimerRef.current = window.setTimeout(() => {
        setDeletedPageUndo(null);
        deletedPageTimerRef.current = null;
      }, 6000);
    }
  };

  const handleUndoDeletePage = () => {
    if (!deletedPageUndo) return;
    const { page, index } = deletedPageUndo;
    const insertAt = Math.max(0, Math.min(index, pages.length));
    setPages((prev) => [...prev.slice(0, insertAt), page, ...prev.slice(insertAt)]);
    setUndoStacks((prev) => [...prev.slice(0, insertAt), [], ...prev.slice(insertAt)]);
    setRedoStacks((prev) => [...prev.slice(0, insertAt), [], ...prev.slice(insertAt)]);
    setPageIdx(insertAt);
    setDeletedPageUndo(null);
    if (deletedPageTimerRef.current !== null) {
      window.clearTimeout(deletedPageTimerRef.current);
      deletedPageTimerRef.current = null;
    }
  };

  const handleImportCurrentCircuit = () => {
    if (!activeNetlist) return;
    const canvasW = Math.max(560, viewportSize.w || 640);
    const canvasH = Math.max(420, viewportSize.h || 440);
    const imported = convertNetlistToScratchPage(activeNetlist, canvasW, canvasH);
    const isEmptyCurrent =
      currentPage.strokes.length === 0 &&
      currentPage.components.length === 0 &&
      currentWires.length === 0;

    if (isEmptyCurrent) {
      pushPageSnapshot(() => imported);
      showNotice(`Imported circuit onto Page ${pageIdx + 1}`);
    } else {
      const newIdx = pages.length;
      setPages((prev) => [...prev, imported]);
      setUndoStacks((prev) => [...prev, []]);
      setRedoStacks((prev) => [...prev, []]);
      setPageIdx(newIdx);
      showNotice(`Imported circuit onto Page ${newIdx + 1}`);
    }

    if (padTitle === 'Workshop Notes' && activeNetlist.title.trim()) {
      const cleanTitle = activeNetlist.title.trim();
      setPadTitle(cleanTitle.length > 36 ? `${cleanTitle.slice(0, 35)}…` : cleanTitle);
    }
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedGroup(null);
    setTool('select');
    setOpenMenu(null);
  };

  // Dragging circuit component stamp from palette onto canvas (works across mouse/touch/stylus)
  const handleStartStampDrag = (kind: CircuitStampKind, e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    const snapTargets = collectSnapTargets(currentPage, undefined, true);

    const computeCanvasPos = (cx: number, cy: number) => {
      const vpRect = viewportRef.current?.getBoundingClientRect();
      const stageRect = containerRef.current?.getBoundingClientRect();
      if (
        !vpRect ||
        !stageRect ||
        cx < vpRect.left ||
        cx > vpRect.right ||
        cy < vpRect.top ||
        cy > vpRect.bottom
      ) {
        return { canvasX: null, canvasY: null, snappedPoint: null as WirePoint | null };
      }
      const rawX = (cx - stageRect.left) / zoom;
      const rawY = (cy - stageRect.top) / zoom;
      const snapped = snapComponentPosition(
        kind,
        0,
        rawX,
        rawY,
        snapTargets,
        prefs.snapToGrid,
        18,
      );
      return {
        canvasX: snapped.x,
        canvasY: snapped.y,
        snappedPoint: snapped.snappedPoint,
      };
    };

    const meta = CIRCUIT_STAMP_META.find((m) => m.kind === kind)!;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 5) moved = true;
      const pos = computeCanvasPos(ev.clientX, ev.clientY);
      setActiveSnapIndicator(pos.snappedPoint);
      setDraggingStamp({
        kind,
        clientX: ev.clientX,
        clientY: ev.clientY,
        canvasX: pos.canvasX,
        canvasY: pos.canvasY,
      });
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
      setDraggingStamp(null);
      setActiveSnapIndicator(null);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();

      const pos = computeCanvasPos(ev.clientX, ev.clientY);
      let finalX = pos.canvasX;
      let finalY = pos.canvasY;

      if (!moved && viewportRef.current) {
        const vp = viewportRef.current;
        const centerX = (vp.scrollLeft + vp.clientWidth / 2) / zoom;
        const centerY = (vp.scrollTop + vp.clientHeight / 2) / zoom;
        const offset = (currentPage.components.length % 5) * GRID_SIZE - GRID_SIZE * 2;
        finalX = snapToGrid(Math.max(48, centerX + offset));
        finalY = snapToGrid(
          Math.max(48, centerY + ((currentPage.components.length % 3) - 1) * GRID_SIZE),
        );
      }

      if (finalX !== null && finalY !== null) {
        const newComp: PlacedComponent = {
          id: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind,
          x: finalX,
          y: finalY,
          rotation: 0,
          label: meta.defaultLabel,
        };
        pushPageSnapshot((pg) => ({ ...pg, components: [...pg.components, newComp] }));
        setSelectedCompId(newComp.id);
        setSelectedWireId(null);
        setSelectedGroup(null);
        setTool('select');
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Translating an already-selected connected circuit group
  const handleStartGroupMove = (group: CircuitGroupSelection, e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initialSnapshot = currentPage;
    let didPushSnapshot = false;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;
      if (!didPushSnapshot && Math.hypot(dx, dy) < 2) return;

      const snappedDx = prefs.snapToGrid ? snapToGrid(dx) : Math.round(dx);
      const snappedDy = prefs.snapToGrid ? snapToGrid(dy) : Math.round(dy);

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pageIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pageIdx ? [] : rd)));
      }

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pageIdx
            ? translateCircuitGroup(initialSnapshot, group.compIds, group.wireIds, snappedDx, snappedDy)
            : pg,
        ),
      );
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Grid-snapped corner resize for selected connected circuit group
  const handleGroupResizeStart = (
    corner: 'nw' | 'ne' | 'sw' | 'se',
    group: CircuitGroupSelection,
    bounds: GroupBounds,
    e: React.PointerEvent,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initialSnapshot = currentPage;
    let didPushSnapshot = false;
    const minSpan = GRID_SIZE * 2;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;
      if (!didPushSnapshot && Math.hypot(dx, dy) < 2) return;

      let minX = bounds.minX;
      let maxX = bounds.maxX;
      let minY = bounds.minY;
      let maxY = bounds.maxY;

      if (corner === 'nw' || corner === 'sw') {
        minX = snapToGrid(Math.min(bounds.maxX - minSpan, bounds.minX + dx));
      } else {
        maxX = snapToGrid(Math.max(bounds.minX + minSpan, bounds.maxX + dx));
      }
      if (corner === 'nw' || corner === 'ne') {
        minY = snapToGrid(Math.min(bounds.maxY - minSpan, bounds.minY + dy));
      } else {
        maxY = snapToGrid(Math.max(bounds.minY + minSpan, bounds.maxY + dy));
      }

      const toBounds: GroupBounds = {
        minX,
        minY,
        maxX,
        maxY,
        width: Math.max(minSpan, maxX - minX),
        height: Math.max(minSpan, maxY - minY),
      };

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pageIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pageIdx ? [] : rd)));
      }

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pageIdx
            ? resizeCircuitGroup(initialSnapshot, group.compIds, group.wireIds, bounds, toBounds, true)
            : pg,
        ),
      );
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Dragging component (tap/drag moves single component; 420ms hold selects connected circuit group!)
  const handleStartComponentMove = (comp: PlacedComponent, e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();

    if (isEmrEraseEvent(e)) {
      pushPageSnapshot((pg) => ({
        ...pg,
        components: pg.components.filter((c) => c.id !== comp.id),
      }));
      setSelectedCompId(null);
      setSelectedGroup(null);
      return;
    }

    if (selectedGroup && selectedGroup.compIds.includes(comp.id)) {
      handleStartGroupMove(selectedGroup, e);
      return;
    }

    setSelectedCompId(comp.id);
    setSelectedWireId(null);
    setSelectedGroup(null);

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = comp.x;
    const origY = comp.y;
    const initialSnapshot = currentPage;
    let didPushSnapshot = false;
    let groupActive: CircuitGroupSelection | null = null;
    const snapTargets = collectSnapTargets(currentPage, comp.id, true);

    const holdTimer = window.setTimeout(() => {
      const grp = findConnectedCircuitGroup(comp.id, initialSnapshot);
      if (grp) {
        groupActive = grp;
        setSelectedCompId(null);
        setSelectedWireId(null);
        setSelectedGroup(grp);
        showNotice(
          `Connected circuit selected (${grp.compIds.length} parts, ${grp.wireIds.length} wires)`,
        );
      }
    }, 420);

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const rawDist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY);
      if (!didPushSnapshot && rawDist < 4) return;
      window.clearTimeout(holdTimer);

      const dx = (ev.clientX - startClientX) / zoom;
      const dy = (ev.clientY - startClientY) / zoom;

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pageIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pageIdx ? [] : rd)));
      }

      if (groupActive) {
        const snappedDx = prefs.snapToGrid ? snapToGrid(dx) : Math.round(dx);
        const snappedDy = prefs.snapToGrid ? snapToGrid(dy) : Math.round(dy);
        const g = groupActive;
        setPages((prev) =>
          prev.map((pg, idx) =>
            idx === pageIdx
              ? translateCircuitGroup(initialSnapshot, g.compIds, g.wireIds, snappedDx, snappedDy)
              : pg,
          ),
        );
        return;
      }

      const rawX = origX + dx;
      const rawY = origY + dy;
      const clampedX = Math.max(GRID_SIZE, Math.min(logicalW - GRID_SIZE, rawX));
      const clampedY = Math.max(GRID_SIZE, Math.min(logicalH - GRID_SIZE, rawY));

      const snapped = snapComponentPosition(
        comp.kind,
        comp.rotation,
        clampedX,
        clampedY,
        snapTargets,
        prefs.snapToGrid,
        18,
      );
      setActiveSnapIndicator(snapped.snappedPoint);

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pageIdx
            ? {
                ...pg,
                components: pg.components.map((c) =>
                  c.id === comp.id ? { ...c, x: snapped.x, y: snapped.y } : c,
                ),
              }
            : pg,
        ),
      );
    };

    const cleanup = () => {
      window.clearTimeout(holdTimer);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
      setActiveSnapIndicator(null);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Title bar drag: moves floating window OR detaches docked window, with Windows-style Snap edge buffer
  const handleTitleBarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, input')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    let originX = e.clientX;
    let originY = e.clientY;
    let originRect = { ...floatRect };
    let isFloating = dockMode === 'float';
    let lastSnap: Exclude<ScratchPadDock, 'float'> | null = null;
    const EDGE_OVERHANG = 48;

    const detectSnapZone = (
      cx: number,
      cy: number,
      nx: number,
      ny: number,
      w: number,
      h: number,
    ): Exclude<ScratchPadDock, 'float'> | null => {
      const ptrBuf = 72;
      const topPtrBuf = 52;
      if (cx <= ptrBuf || nx <= -12) return 'left';
      if (cx >= window.innerWidth - ptrBuf || nx + w >= window.innerWidth + 12) return 'right';
      if (cy <= topPtrBuf || ny <= -8) return 'top';
      if (cy >= window.innerHeight - ptrBuf || ny + h >= window.innerHeight - 16) return 'bottom';
      return null;
    };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.clientX - originX;
      const dy = ev.clientY - originY;
      if (!isFloating && Math.hypot(dx, dy) > 12) {
        isFloating = true;
        onChangeDockMode('float');
        const nw = Math.min(680, Math.round(window.innerWidth * 0.65));
        const nh = Math.min(500, Math.round(window.innerHeight * 0.65));
        const detX = Math.max(8, Math.min(window.innerWidth - nw - 8, ev.clientX - nw / 2));
        const detY = Math.max(8, Math.min(window.innerHeight - 56, ev.clientY - 20));
        originRect = { w: nw, h: nh, x: detX, y: detY };
        originX = ev.clientX;
        originY = ev.clientY;
        setFloatRect(originRect);
        return;
      }

      if (isFloating) {
        const minX = -EDGE_OVERHANG;
        const maxX = Math.max(8, window.innerWidth - originRect.w + EDGE_OVERHANG);
        const minY = -20;
        const maxY = Math.max(8, window.innerHeight - 40);
        const nextX = Math.max(minX, Math.min(maxX, originRect.x + dx));
        const nextY = Math.max(minY, Math.min(maxY, originRect.y + dy));
        setFloatRect((prev) => ({ ...prev, x: nextX, y: nextY }));
        const zone = detectSnapZone(ev.clientX, ev.clientY, nextX, nextY, originRect.w, originRect.h);
        lastSnap = zone;
        setSnapPreview(zone);
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
      setSnapPreview(null);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      if (lastSnap) {
        onChangeDockMode(lastSnap);
      } else if (isFloating) {
        setFloatRect((prev) => ({
          ...prev,
          x: Math.max(8, Math.min(window.innerWidth - prev.w - 8, prev.x)),
          y: Math.max(8, Math.min(window.innerHeight - 56, prev.y)),
        }));
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Edge divider resize for docked split panes (snaps near 33%, 50%, 67%)
  const handleDockResizeStart = (e: React.PointerEvent) => {
    if (dockMode === 'float') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }
    const parent = (containerRef.current?.closest('[data-split-root="true"]') ??
      document.body) as HTMLElement;
    const parentRect = parent.getBoundingClientRect();

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      let pct = 50;
      if (dockMode === 'right') {
        pct = ((parentRect.right - ev.clientX) / Math.max(parentRect.width, 1)) * 100;
      } else if (dockMode === 'left') {
        pct = ((ev.clientX - parentRect.left) / Math.max(parentRect.width, 1)) * 100;
      } else if (dockMode === 'bottom') {
        pct = ((parentRect.bottom - ev.clientY) / Math.max(parentRect.height, 1)) * 100;
      } else if (dockMode === 'top') {
        pct = ((ev.clientY - parentRect.top) / Math.max(parentRect.height, 1)) * 100;
      }
      pct = Math.max(25, Math.min(75, pct));
      for (const target of [33.3, 50, 66.7]) {
        if (Math.abs(pct - target) <= 2.2) pct = Math.round(target);
      }
      onChangeDockSizePct(Math.round(pct));
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Floating window corner/edge resize
  const handleFloatResizeStart = (
    edges: { right?: boolean; bottom?: boolean; left?: boolean },
    e: React.PointerEvent,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }
    const sx = e.clientX;
    const sy = e.clientY;
    const start = { ...floatRect };

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      let nextX = start.x;
      let nextW = start.w;
      let nextH = start.h;

      if (edges.right) {
        nextW = Math.max(320, Math.min(window.innerWidth - start.x - 12, start.w + dx));
      }
      if (edges.left) {
        const candidateW = Math.max(320, start.w - dx);
        const maxLeftShift = start.x - 8;
        const deltaW = Math.min(candidateW - start.w, maxLeftShift);
        nextW = start.w + deltaW;
        nextX = start.x - deltaW;
      }
      if (edges.bottom) {
        nextH = Math.max(280, Math.min(window.innerHeight - start.y - 12, start.h + dy));
      }

      setFloatRect((prev) => ({
        ...prev,
        x: nextX,
        w: snapToGrid(nextW),
        h: snapToGrid(nextH),
      }));
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) {
          targetEl.releasePointerCapture(pointerId);
        }
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) {
        dragCleanupRef.current = null;
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const buildPadObject = (): SavedScratchpad => ({
    id: padId,
    title: padTitle.trim() || 'Untitled Scratchpad',
    updatedAt: Date.now(),
    contextLabel,
    pattern,
    tone,
    pages,
  });

  const handleSavePad = () => {
    const pad = buildPadObject();
    saveScratchpadToLibrary(pad);
    onSavedPad(pad);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1600);
  };

  const handleExportPng = () => {
    const w = containerRef.current?.clientWidth || 720;
    const h = containerRef.current?.clientHeight || 480;
    const safeName = (padTitle.trim() || 'skewl-scratchpad')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    exportPageToPng(currentPage, w, h, pattern, tone, `${safeName}-p${pageIdx + 1}.png`);
    setOpenMenu(null);
  };

  const handleExportJson = () => {
    const pad = buildPadObject();
    const safeName = (pad.title || 'skewl-scratchpad').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerTextDownload(`${safeName}.skewlpad.json`, exportScratchpadToJson(pad));
    setOpenMenu(null);
  };

  if (!open) return null;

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

  const selectedComp = currentPage.components.find((c) => c.id === selectedCompId) ?? null;
  const selectedWire = currentWires.find((w) => w.id === selectedWireId) ?? null;
  const eraserDiameter = Math.max(14, strokeWidth * 4);
  const compStrokeColor = isDarkPaper ? '#F4EFE2' : '#1E1915';
  const compAccentColor = isDarkPaper ? '#EAB354' : '#B87B1E';

  const dockedStyle: React.CSSProperties =
    dockMode === 'float'
      ? {
          position: 'fixed',
          left: floatRect.x,
          top: floatRect.y,
          width: floatRect.w,
          height: floatRect.h,
          zIndex: 45,
          boxShadow: '0 14px 38px rgba(0,0,0,0.48)',
        }
      : dockMode === 'left' || dockMode === 'right'
        ? { width: `${dockSizePct}%`, height: '100%', minWidth: 180 }
        : { width: '100%', height: `${dockSizePct}%`, minHeight: 200 };

  const resizeHandlePos =
    dockMode === 'right'
      ? 'left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[var(--accent-gold)]/25'
      : dockMode === 'left'
        ? 'right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-[var(--accent-gold)]/25'
        : dockMode === 'bottom'
          ? 'top-0 left-0 right-0 h-2 cursor-ns-resize hover:bg-[var(--accent-gold)]/25'
          : dockMode === 'top'
            ? 'bottom-0 left-0 right-0 h-2 cursor-ns-resize hover:bg-[var(--accent-gold)]/25'
            : '';

  return (
    <>
      {/* Windows-style Snap Ghost Overlay */}
      {snapPreview && (
        <div
          className="fixed z-50 pointer-events-none border-2 border-dashed rounded-xl transition-all"
          style={{
            borderColor: 'var(--accent-gold)',
            backgroundColor: 'rgba(212, 163, 89, 0.16)',
            ...(snapPreview === 'left'
              ? { top: 8, bottom: 8, left: 8, width: '48%' }
              : snapPreview === 'right'
                ? { top: 8, bottom: 8, right: 8, width: '48%' }
                : snapPreview === 'top'
                  ? { top: 8, left: 8, right: 8, height: '48%' }
                  : { bottom: 8, left: 8, right: 8, height: '48%' }),
          }}
        />
      )}

      {/* Dragging Stamp Cursor Ghost */}
      {draggingStamp && draggingStamp.canvasX === null && (
        <div
          className="fixed z-50 pointer-events-none px-2.5 py-1.5 rounded-lg skewl-card flex items-center gap-2 text-xs font-mono-eng font-bold"
          style={{
            left: draggingStamp.clientX + 12,
            top: draggingStamp.clientY - 18,
            borderColor: 'var(--accent-gold)',
            color: 'var(--accent-gold)',
          }}
        >
          <svg viewBox="-26 -15 52 30" className="w-7 h-4 overflow-visible shrink-0">
            <g transform={draggingStamp.kind === 'ground' ? 'translate(0, -8)' : undefined}>
              {renderComponentSvgBody(draggingStamp.kind, compAccentColor, compAccentColor)}
            </g>
          </svg>
          <span>{CIRCUIT_STAMP_META.find((m) => m.kind === draggingStamp.kind)?.name}</span>
        </div>
      )}

      <section
        style={{ ...dockedStyle, borderColor: 'var(--border-color)' }}
        className={`relative shrink-0 flex flex-col skewl-surface overflow-hidden ${
          dockMode === 'float'
            ? 'rounded-[14px] border-[2px]'
            : dockMode === 'right'
              ? 'border-l-[2px]'
              : dockMode === 'left'
                ? 'border-r-[2px]'
                : dockMode === 'bottom'
                  ? 'border-t-[2px]'
                  : 'border-b-[2px]'
        }`}
        aria-label="Scratch Pad Workspace"
      >
        {/* Dock Resize Handle */}
        {dockMode !== 'float' && (
          <div
            onPointerDown={handleDockResizeStart}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            style={{ touchAction: 'none' }}
            className={`absolute z-20 ${resizeHandlePos} transition-colors`}
            title="Drag to resize Scratch Pad (snaps at 33%, 50%, 67%)"
          />
        )}

        {/* Row 1: Draggable Window Titlebar */}
        <div
          onPointerDown={handleTitleBarPointerDown}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          className="px-2.5 py-1.5 border-b-[1.5px] flex items-center justify-between gap-2 text-xs cursor-move select-none skewl-surface-soft"
          style={{ borderColor: 'var(--border-color)', touchAction: 'none' }}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <GripHorizontal className="w-3.5 h-3.5 opacity-60 shrink-0" />
            <PenTool className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
            <input
              type="text"
              value={padTitle}
              onChange={(e) => setPadTitle(e.target.value)}
              aria-label="Scratchpad title"
              className="min-w-0 w-28 sm:w-44 px-1.5 py-0.5 rounded border text-xs font-display-ghibli font-bold skewl-surface focus:outline-none focus:border-[var(--accent-gold)]"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
            {stylusDetected && (
              <span className="hidden sm:inline-flex skewl-stamp-seal text-[9px] font-bold">
                Stylus
              </span>
            )}
            {emrActive && (
              <span
                className="inline-flex skewl-stamp-seal text-[9px] font-bold"
                style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
              >
                EMR Eraser
              </span>
            )}
          </div>

          <div
            data-scratchpad-popover-root="true"
            className="relative flex items-center gap-1 shrink-0"
          >
            <button
              type="button"
              onClick={handleSavePad}
              className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
              title="Save Scratchpad to Library"
            >
              {justSaved ? (
                <Check className="w-3 h-3" style={{ color: 'var(--accent)' }} />
              ) : (
                <Save className="w-3 h-3" style={{ color: 'var(--accent-gold)' }} />
              )}
              <span className="hidden sm:inline">{justSaved ? 'Saved' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
              style={
                openMenu === 'more'
                  ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                  : undefined
              }
              className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
              title="More actions: Library, Import Circuit, Export & Dock"
              aria-label="More scratchpad options"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {openMenu === 'more' && (
              <div
                className="absolute right-0 top-full mt-1.5 z-40 w-56 skewl-card p-2 space-y-1.5 text-[11px] shadow-xl"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onOpenLibrary();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg skewl-surface-soft hover:opacity-100 font-bold text-left"
                >
                  <BookMarked className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                  <span>Open Saved Library</span>
                </button>
                <button
                  type="button"
                  disabled={!activeNetlist}
                  onClick={handleImportCurrentCircuit}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg skewl-surface-soft hover:opacity-100 font-bold text-left disabled:opacity-40"
                  title={
                    activeNetlist
                      ? 'Copy the current question circuit schematic onto the scratchpad'
                      : 'Open a circuit question first to import its schematic'
                  }
                >
                  <CircuitBoard className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Import Question Circuit</span>
                </button>
                <div className="border-t pt-1.5 flex gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={handleExportPng}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 skewl-tactile-btn skewl-surface font-bold"
                  >
                    <Download className="w-3 h-3" />
                    <span>PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 skewl-tactile-btn skewl-surface font-bold"
                  >
                    <FileJson className="w-3 h-3" />
                    <span>JSON</span>
                  </button>
                </div>
                <div className="border-t pt-1.5 space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="px-1 text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                    Window Dock
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        ['left', 'Left', PanelLeft],
                        ['bottom', 'Bottom', PanelBottom],
                        ['right', 'Right', PanelRight],
                        ['float', 'Float', PictureInPicture2],
                      ] as const
                    ).map(([dId, tip, Icon]) => (
                      <button
                        key={dId}
                        type="button"
                        onClick={() => {
                          onChangeDockMode(dId);
                          setOpenMenu(null);
                        }}
                        title={`Snap ${tip}`}
                        className={`flex flex-col items-center gap-0.5 py-1 rounded border text-[9px] font-bold ${
                          dockMode === dId
                            ? 'skewl-accent-bg text-white border-transparent'
                            : 'skewl-surface-soft opacity-80 hover:opacity-100'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                        <span>{tip}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Close button anchored in top right */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Scratch Pad"
              title="Close Scratch Pad"
              className="p-1.5 skewl-tactile-btn skewl-surface text-xs font-bold hover:opacity-100"
              style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Row 2: Organized Compact Toolbar with Nested Popovers */}
        <div
          data-scratchpad-popover-root="true"
          className="relative z-30 px-2.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-1.5 text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {/* Left Group: Drawing & Wire Tools + Style Popover */}
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['pen', 'Pen', PenTool, 'Freehand pen (auto-routes if connecting two nodes)'],
                ['wire', 'Wire', Waypoints, 'Grid-snapped orthogonal wire routing pen'],
                ['highlighter', 'Highlight', Highlighter, 'Highlighter'],
                ['eraser', 'Erase', Eraser, 'Eraser (strokes & wires)'],
                ['select', 'Move', MousePointer2, 'Select, move & edit components or wires'],
              ] as const
            ).map(([tId, lbl, Icon, tip]) => (
              <button
                key={tId}
                type="button"
                onClick={() => setTool(tId)}
                style={
                  tool === tId
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className={`inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn text-[11px] font-bold ${
                  tool === tId ? 'skewl-surface-soft' : 'skewl-surface opacity-80 hover:opacity-100'
                }`}
                title={tip}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden xl:inline">{lbl}</span>
              </button>
            ))}

            {/* Nested Style Popover (Ink Swatches + Width + Palm Rejection) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'style' ? null : 'style'))}
                style={
                  openMenu === 'style'
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className="inline-flex items-center gap-1.5 px-2 py-1 skewl-tactile-btn skewl-surface-soft text-[11px] font-bold"
                title="Ink colour, stroke thickness & palm rejection"
              >
                <span
                  className="w-3 h-3 rounded-full border border-black/30 shrink-0"
                  style={{ backgroundColor: currentInk.hex }}
                />
                <Palette className="w-3 h-3 hidden sm:inline" />
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {openMenu === 'style' && (
                <div
                  className="absolute left-0 top-full mt-1.5 z-40 w-56 skewl-card p-2.5 space-y-2.5 text-[11px] shadow-xl"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Ink Colour
                    </div>
                    <div className="flex items-center gap-1.5">
                      {inkPalette.map((ink, idx) => (
                        <button
                          key={ink.id}
                          type="button"
                          title={ink.label}
                          onClick={() => {
                            setColorIdx(idx);
                            if (tool === 'eraser' || tool === 'select') setTool('pen');
                          }}
                          style={{
                            backgroundColor: ink.hex,
                            outline:
                              colorIdx === idx && tool !== 'eraser' && tool !== 'select'
                                ? '2px solid var(--accent-gold)'
                                : 'none',
                            outlineOffset: '1.5px',
                          }}
                          className="w-5 h-5 rounded-full border border-black/30 shrink-0"
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Stroke Size
                    </div>
                    <div className="grid grid-cols-3 gap-1 skewl-plaque p-0.5">
                      {WIDTH_PRESETS.map((wp) => (
                        <button
                          key={wp.label}
                          type="button"
                          onClick={() => setStrokeWidth(wp.width)}
                          className={`py-1 rounded text-[10px] font-mono-eng font-bold ${
                            strokeWidth === wp.width ? 'skewl-accent-bg text-white' : 'opacity-75'
                          }`}
                        >
                          {wp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPenOnly((v) => !v)}
                    style={penOnly ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
                    className={`w-full inline-flex items-center justify-between px-2.5 py-1.5 skewl-tactile-btn text-[11px] font-bold ${
                      penOnly ? 'skewl-surface-soft' : 'skewl-surface opacity-85'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Hand className="w-3.5 h-3.5" />
                      <span>Palm Rejection</span>
                    </span>
                    <span className="font-mono-eng text-[10px]">{penOnly ? 'PEN ONLY' : 'OFF'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Nested Paper & Dock Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'paper' ? null : 'paper'))}
                style={
                  openMenu === 'paper'
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface-soft text-[11px] font-bold"
                title="Paper pattern, light/dark tone & dock layout"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span className="hidden md:inline">Paper</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {openMenu === 'paper' && (
                <div
                  className="absolute left-0 sm:right-0 sm:left-auto top-full mt-1.5 z-40 w-60 skewl-card p-2.5 space-y-2.5 text-[11px] shadow-xl"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Paper Pattern
                    </div>
                    <div className="grid grid-cols-4 gap-1 skewl-plaque p-0.5">
                      {(
                        [
                          ['grid', 'Grid'],
                          ['lined', 'Lined'],
                          ['dot', 'Dot'],
                          ['blank', 'Blank'],
                        ] as const
                      ).map(([pId, lbl]) => (
                        <button
                          key={pId}
                          type="button"
                          onClick={() => setPattern(pId)}
                          className={`py-1 rounded text-[10px] font-bold ${
                            pattern === pId ? 'skewl-accent-bg text-white' : 'opacity-75'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Paper Tone
                    </div>
                    <div className="grid grid-cols-2 gap-1 skewl-plaque p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setTone('light');
                          setManualToneSession(true);
                        }}
                        className={`inline-flex items-center justify-center gap-1 py-1 rounded text-[10px] font-bold ${
                          tone === 'light' ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        <Sun className="w-3 h-3" />
                        <span>Light</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTone('dark');
                          setManualToneSession(true);
                        }}
                        className={`inline-flex items-center justify-center gap-1 py-1 rounded text-[10px] font-bold ${
                          tone === 'dark' ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        <Moon className="w-3 h-3" />
                        <span>Dark</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1 border-t pt-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Scroll Mode
                    </div>
                    <div className="grid grid-cols-2 gap-1 skewl-plaque p-0.5">
                      <button
                        type="button"
                        onClick={() => updateScrollPrefs({ scrollMode: 'paged' })}
                        className={`inline-flex items-center justify-center gap-1 py-1 rounded text-[10px] font-bold ${
                          scrollMode === 'paged' ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>Paged</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateScrollPrefs({ scrollMode: 'infinite' })}
                        className={`inline-flex items-center justify-center gap-1 py-1 rounded text-[10px] font-bold ${
                          scrollMode === 'infinite' ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        <ScrollText className="w-3 h-3" />
                        <span>Infinite</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Scroll Axis
                    </div>
                    <div className="grid grid-cols-2 gap-1 skewl-plaque p-0.5">
                      <button
                        type="button"
                        onClick={() => updateScrollPrefs({ scrollDirection: 'vertical' })}
                        className={`py-1 rounded text-[10px] font-bold ${
                          scrollDirection === 'vertical' ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        Vertical
                      </button>
                      <button
                        type="button"
                        onClick={() => updateScrollPrefs({ scrollDirection: 'horizontal' })}
                        className={`py-1 rounded text-[10px] font-bold ${
                          scrollDirection === 'horizontal' ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        Horizontal
                      </button>
                    </div>
                  </div>

                  {scrollMode === 'paged' && (
                    <div className="space-y-1">
                      <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                        Page Turn Transition
                      </div>
                      <div className="grid grid-cols-2 gap-1 skewl-plaque p-0.5">
                        <button
                          type="button"
                          onClick={() => updateScrollPrefs({ pagedStyle: 'scroll' })}
                          className={`py-1 rounded text-[10px] font-bold ${
                            pagedStyle === 'scroll' ? 'skewl-accent-bg text-white' : 'opacity-75'
                          }`}
                        >
                          Scroll
                        </button>
                        <button
                          type="button"
                          onClick={() => updateScrollPrefs({ pagedStyle: 'flip' })}
                          className={`py-1 rounded text-[10px] font-bold ${
                            pagedStyle === 'flip' ? 'skewl-accent-bg text-white' : 'opacity-75'
                          }`}
                        >
                          3D Flip
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Group: Zoom, History, Pages Popover, Parts Tray Toggle */}
          <div className="flex flex-wrap items-center gap-1">
            <div className="flex items-center gap-0.5 skewl-plaque px-1 py-0.5 text-[10px] font-mono-eng">
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.max(0.5, Math.round((z - 0.15) * 100) / 100))
                }
                className="p-0.5"
                title="Zoom out"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-1 font-bold tabular-nums"
                title="Reset zoom to 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoom((z) => Math.min(2.5, Math.round((z + 0.15) * 100) / 100))
                }
                className="p-0.5"
                title="Zoom in"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3 h-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleUndo}
              disabled={currentUndo.length === 0}
              className="p-1 skewl-tactile-btn skewl-surface-soft disabled:opacity-35"
              title="Undo"
            >
              <Undo2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={currentRedo.length === 0}
              className="p-1 skewl-tactile-btn skewl-surface-soft disabled:opacity-35"
              title="Redo"
            >
              <Redo2 className="w-3 h-3" />
            </button>

            {/* Pages Navigation + Nested Pages Manager Popover */}
            <div className="relative flex items-center gap-0.5 skewl-plaque px-1 py-0.5 text-[10px] font-mono-eng">
              <button
                type="button"
                disabled={pageIdx === 0}
                onClick={() => goToPage(pageIdx - 1)}
                className="p-0.5 disabled:opacity-35"
                title="Previous page"
              >
                <ChevronLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'pages' ? null : 'pages'))}
                className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-black/10 font-bold tabular-nums"
                title="Manage scratchpad pages (add, duplicate, clear, delete)"
              >
                <span>
                  {pageIdx + 1}/{pages.length}
                </span>
                <ChevronDown className="w-2.5 h-2.5 opacity-70" />
              </button>
              <button
                type="button"
                disabled={pageIdx >= pages.length - 1}
                onClick={() => goToPage(pageIdx + 1)}
                className="p-0.5 disabled:opacity-35"
                title="Next page"
              >
                <ChevronRight className="w-3 h-3" />
              </button>

              {openMenu === 'pages' && (
                <div
                  className="absolute right-0 top-full mt-1.5 z-40 w-56 skewl-card p-2 space-y-1.5 text-[11px] font-sans shadow-xl"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold px-1">
                    Pages ({pages.length})
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1">
                    {pages.map((pg, idx) => (
                      <div
                        key={idx}
                        className={`flex items-center justify-between gap-1 px-2 py-1 rounded border ${
                          idx === pageIdx ? 'skewl-surface-soft' : 'border-transparent hover:bg-black/10'
                        }`}
                        style={idx === pageIdx ? { borderColor: 'var(--accent-gold)' } : undefined}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            goToPage(idx);
                            setOpenMenu(null);
                          }}
                          className="flex-1 text-left font-bold truncate"
                        >
                          Page {idx + 1}
                          <span className="ml-1.5 text-[10px] font-mono-eng opacity-65">
                            ({pg.components.length}p · {(pg.wires ?? []).length}w)
                          </span>
                        </button>
                        {pages.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeletePage(idx)}
                            className="p-1 rounded hover:bg-black/15"
                            style={{ color: 'var(--accent-terracotta)' }}
                            title={`Delete Page ${idx + 1}`}
                            aria-label={`Delete Page ${idx + 1}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="border-t pt-1.5 space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                    <button
                      type="button"
                      onClick={handleAddPage}
                      className="w-full flex items-center gap-2 px-2 py-1 rounded skewl-surface-soft font-bold text-left"
                    >
                      <Plus className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                      <span>New Blank Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDuplicatePage}
                      className="w-full flex items-center gap-2 px-2 py-1 rounded skewl-surface-soft font-bold text-left"
                    >
                      <Copy className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      <span>Duplicate Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearPage}
                      disabled={
                        currentPage.strokes.length === 0 &&
                        currentPage.components.length === 0 &&
                        currentWires.length === 0
                      }
                      className="w-full flex items-center gap-2 px-2 py-1 rounded skewl-surface-soft font-bold text-left disabled:opacity-40"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                      <span>Clear Current Page</span>
                    </button>
                    <button
                      type="button"
                      disabled={pages.length <= 1}
                      onClick={() => handleDeletePage(pageIdx)}
                      className="w-full flex items-center gap-2 px-2 py-1 rounded skewl-surface-soft font-bold text-left disabled:opacity-40"
                      style={{ color: 'var(--accent-terracotta)' }}
                      title={
                        pages.length <= 1
                          ? 'Use Clear Current Page when only 1 page exists'
                          : 'Delete this page'
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Current Page</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setStampsOpen((v) => !v)}
              style={
                stampsOpen
                  ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                  : undefined
              }
              className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface-soft text-[10px] font-bold"
              title="Toggle circuit component diagrams & import tray"
            >
              <Cpu className="w-3 h-3" />
              <span className="hidden md:inline">Parts</span>
            </button>
          </div>
        </div>

        {/* Row 3: Visual Circuit Component Diagrams Tray + Import Circuit */}
        {stampsOpen && (
          <div
            className="px-2.5 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto text-[10px]"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-soft)' }}
          >
            {CIRCUIT_STAMP_META.map((stamp) => (
              <button
                key={stamp.kind}
                type="button"
                draggable={false}
                onDragStart={(e) => e.preventDefault()}
                onPointerDown={(e) => handleStartStampDrag(stamp.kind, e)}
                style={{ touchAction: 'none' }}
                className="inline-flex flex-col items-center justify-center px-1.5 py-1 min-w-[46px] skewl-tactile-btn skewl-surface font-mono-eng font-bold shrink-0 cursor-grab active:cursor-grabbing"
                title={`Drag onto pad (or tap) to place ${stamp.name} snapped to ${GRID_SIZE}px grid`}
              >
                <svg viewBox="-26 -15 52 30" className="w-9 h-4 overflow-visible pointer-events-none">
                  <g transform={stamp.kind === 'ground' ? 'translate(0, -8)' : undefined}>
                    {renderComponentSvgBody(stamp.kind, compStrokeColor, compAccentColor)}
                  </g>
                </svg>
                <span className="text-[9px] leading-none mt-0.5" style={{ color: 'var(--accent-gold)' }}>
                  {stamp.shortLabel}
                </span>
              </button>
            ))}

            <button
              type="button"
              disabled={!activeNetlist}
              onClick={handleImportCurrentCircuit}
              className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 skewl-tactile-btn skewl-surface text-[10px] font-bold shrink-0 disabled:opacity-40"
              style={activeNetlist ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
              title={
                activeNetlist
                  ? 'Import the current question circuit schematic into the Scratch Pad'
                  : 'Open a circuit question to enable schematic import'
              }
            >
              <CircuitBoard className="w-3.5 h-3.5 shrink-0" />
              <span>Import Circuit</span>
            </button>
          </div>
        )}

        {/* Scrollable & Zoomable Drawing + Component Canvas Area */}
        <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
          <div
            ref={viewportRef}
            onWheel={handleViewportWheel}
            onPointerDownCapture={handleViewportPointerDownCapture}
            onPointerMoveCapture={handleViewportPointerMoveCapture}
            onPointerUpCapture={handleViewportPointerUpCapture}
            onPointerCancelCapture={handleViewportPointerUpCapture}
            onPointerLeave={() => {
              setCursorInfo((c) => ({ ...c, visible: false }));
              if (activePointerIdRef.current === null) {
                setActiveSnapIndicator(null);
              }
            }}
            className="relative flex-1 min-h-0 w-full select-none overflow-auto"
            style={{
              backgroundColor: isDarkPaper ? '#120F0C' : '#EFECE4',
              touchAction: 'none',
            }}
          >
            <div
              className="relative"
              style={{
                width: logicalW * zoom,
                height: logicalH * zoom,
              }}
            >
              <div
                ref={containerRef}
                onContextMenu={(e) => e.preventDefault()}
                className={`relative select-none overflow-hidden shadow-sm ${flipAnimClass}`}
                style={{
                  ...paperStyleCss,
                  width: logicalW,
                  height: logicalH,
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  touchAction: 'none',
                }}
              >
                {/* Invisible grid hint revealed subtly while dragging components or drawing wires */}
                {(draggingStamp || tool === 'wire') && pattern !== 'grid' && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      backgroundImage: `linear-gradient(to right, ${lineMajorColor} 1px, transparent 1px), linear-gradient(to bottom, ${lineMajorColor} 1px, transparent 1px)`,
                      backgroundSize: `${GRID_SIZE}px ${GRID_SIZE}px`,
                      opacity: 0.55,
                    }}
                  />
                )}

                {/* Ink Canvas */}
                <canvas
                  ref={canvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={commitActiveStroke}
                  onPointerCancel={commitActiveStroke}
                  style={{ touchAction: 'none', width: '100%', height: '100%', display: 'block' }}
                  className={
                    cursorInfo.erasing
                      ? 'cursor-none'
                      : tool === 'select'
                        ? 'cursor-default'
                        : 'cursor-crosshair'
                  }
                />

                {/* Placed Grid-Snapped Wires & Circuit Components SVG Layer */}
                <svg
                  onPointerDown={(e) => {
                    if (tool === 'select' && e.target === e.currentTarget) {
                      setSelectedCompId(null);
                      setSelectedWireId(null);
                      setSelectedGroup(null);
                    }
                  }}
                  className="absolute inset-0 w-full h-full overflow-visible"
                  style={{
                    pointerEvents: tool === 'select' ? 'auto' : 'none',
                    touchAction: 'none',
                  }}
                >
                  {/* Routed Wires */}
                  {currentWires.map((wire) => {
                    if (wire.points.length < 2) return null;
                    const isSelected = wire.id === selectedWireId || selectedWireSet.has(wire.id);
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
                                if (selectedGroup && selectedWireSet.has(wire.id)) {
                                  handleStartGroupMove(selectedGroup, e);
                                } else {
                                  setSelectedWireId(wire.id);
                                  setSelectedCompId(null);
                                  setSelectedGroup(null);
                                }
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

                  {/* Subtle Snap Target Halos while wiring or dragging components */}
                  {visibleSnapNodes.map((pt, idx) => (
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
                  {activeWirePreview && (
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
                  {activeSnapIndicator && (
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
                  {currentPage.components.map((comp) => {
                    const selected = comp.id === selectedCompId || selectedCompSet.has(comp.id);
                    const isVert = comp.rotation === 90 || comp.rotation === 270;
                    const labelPos = getComponentLabelPlacement(comp.kind, comp.rotation);
                    return (
                      <g
                        key={comp.id}
                        transform={`translate(${comp.x}, ${comp.y})`}
                        onPointerDown={
                          tool === 'select' ? (e) => handleStartComponentMove(comp, e) : undefined
                        }
                        style={{ cursor: tool === 'select' ? 'move' : 'default', touchAction: 'none' }}
                      >
                        {selected && (
                          <rect
                            x={isVert ? -18 : -28}
                            y={isVert ? -28 : -18}
                            width={isVert ? 36 : 56}
                            height={isVert ? 56 : 36}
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
                            {comp.label}
                          </text>
                        )}
                        <rect
                          x={isVert ? -16 : -26}
                          y={isVert ? -26 : -16}
                          width={isVert ? 32 : 52}
                          height={isVert ? 52 : 32}
                          fill="transparent"
                        />
                      </g>
                    );
                  })}

                  {/* Connected Circuit Group Bounding Box + 4 Grid-Snapped Corner Resize Handles */}
                  {selectedGroup && selectedGroupBounds && (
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
                        onPointerDown={(e) => handleStartGroupMove(selectedGroup, e)}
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
                            handleGroupResizeStart(corner, selectedGroup, selectedGroupBounds, e)
                          }
                          style={{ cursor: cur, touchAction: 'none' }}
                        />
                      ))}
                    </g>
                  )}

                  {/* Live Snapped Drop Preview while dragging from palette */}
                  {draggingStamp &&
                    draggingStamp.canvasX !== null &&
                    draggingStamp.canvasY !== null && (
                      <g
                        transform={`translate(${draggingStamp.canvasX}, ${draggingStamp.canvasY})`}
                        opacity={0.75}
                        className="pointer-events-none"
                      >
                        <circle cx={0} cy={0} r={3} fill="#D4A359" />
                        {renderComponentSvgBody(draggingStamp.kind, compAccentColor, compAccentColor)}
                      </g>
                    )}
                </svg>

                {/* Visible Eraser Brush Ring */}
                {cursorInfo.visible && cursorInfo.erasing && (
                  <div
                    className="pointer-events-none absolute rounded-full"
                    style={{
                      left: cursorInfo.x - eraserDiameter / 2,
                      top: cursorInfo.y - eraserDiameter / 2,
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
                )}

                {currentPage.strokes.length === 0 &&
                  currentPage.components.length === 0 &&
                  currentWires.length === 0 && (
                    <div
                      className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-xs font-mono-eng opacity-45"
                      style={{ color: isDarkPaper ? '#E6DEC8' : '#2B231D' }}
                    >
                      Draw with Pen/Wire, drag parts onto the {GRID_SIZE}px grid, hold a component to
                      select connected circuits, or click Import Circuit…
                    </div>
                  )}
              </div>
            </div>
          </div>

          {/* Floating Contextual Selection Pill (Connected Group / Component / Wire — unscaled) */}
          {(selectedGroup || selectedComp || selectedWire) && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 skewl-card px-2.5 py-1.5 flex flex-wrap items-center gap-2 text-[11px] shadow-lg max-w-[94%]"
              style={{ borderColor: 'var(--accent-gold)' }}
            >
              {selectedGroup ? (
                <>
                  <span className="font-mono-eng font-bold" style={{ color: 'var(--accent-gold)' }}>
                    Circuit ({selectedGroup.compIds.length}p · {selectedGroup.wireIds.length}w)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const dup = duplicateCircuitGroup(
                        currentPage,
                        selectedGroup.compIds,
                        selectedGroup.wireIds,
                        GRID_SIZE * 2,
                        GRID_SIZE * 2,
                      );
                      pushPageSnapshot(() => dup.nextPage);
                      setSelectedGroup({
                        compIds: dup.newCompIds,
                        wireIds: dup.newWireIds,
                        bounds: getCircuitGroupBounds(
                          dup.newCompIds,
                          dup.newWireIds,
                          dup.nextPage,
                        ),
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold"
                  >
                    <Copy className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                    <span>Copy Circuit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pushPageSnapshot((pg) =>
                        deleteCircuitGroup(pg, selectedGroup.compIds, selectedGroup.wireIds),
                      );
                      setSelectedGroup(null);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold"
                    style={{ color: 'var(--accent-terracotta)' }}
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedGroup(null)}
                    className="px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold opacity-80"
                  >
                    Done
                  </button>
                </>
              ) : selectedComp ? (
                <>
                  <span
                    className="font-mono-eng font-bold shrink-0"
                    style={{ color: 'var(--accent-gold)' }}
                  >
                    {CIRCUIT_STAMP_META.find((m) => m.kind === selectedComp.kind)?.shortLabel}
                  </span>
                  <input
                    type="text"
                    value={selectedComp.label}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPages((prev) =>
                        prev.map((pg, idx) =>
                          idx === pageIdx
                            ? {
                                ...pg,
                                components: pg.components.map((c) =>
                                  c.id === selectedComp.id ? { ...c, label: val } : c,
                                ),
                              }
                            : pg,
                        ),
                      );
                    }}
                    placeholder="Label"
                    className="w-24 px-1.5 py-0.5 rounded border text-[11px] font-mono-eng skewl-surface"
                    style={{ borderColor: 'var(--border-color)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      pushPageSnapshot((pg) => ({
                        ...pg,
                        components: pg.components.map((c) =>
                          c.id === selectedComp.id
                            ? { ...c, rotation: (((c.rotation + 90) % 360) as 0 | 90 | 180 | 270) }
                            : c,
                        ),
                      }));
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold shrink-0"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>Rotate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      pushPageSnapshot((pg) => ({
                        ...pg,
                        components: pg.components.filter((c) => c.id !== selectedComp.id),
                      }));
                      setSelectedCompId(null);
                    }}
                    className="p-1 skewl-tactile-btn skewl-surface font-bold shrink-0"
                    style={{ color: 'var(--accent-terracotta)' }}
                    title="Delete component"
                    aria-label="Delete component"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              ) : (
                selectedWire && (
                  <>
                    <span className="font-mono-eng font-bold" style={{ color: 'var(--accent-gold)' }}>
                      Wire ({selectedWire.points.length} pts)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        pushPageSnapshot((pg) => ({
                          ...pg,
                          wires: (pg.wires ?? []).filter((w) => w.id !== selectedWire.id),
                        }));
                        setSelectedWireId(null);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold"
                      style={{ color: 'var(--accent-terracotta)' }}
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </>
                )
              )}
            </div>
          )}

          {/* Floating Toast for Page Deletion Undo or Import */}
          {(deletedPageUndo || statusToast) && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5"
            >
              {statusToast && (
                <div
                  className="skewl-card px-3 py-1.5 text-[11px] font-bold shadow-lg"
                  style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                >
                  {statusToast}
                </div>
              )}
              {deletedPageUndo && (
                <div
                  className="skewl-card px-3 py-1.5 flex items-center gap-2 text-[11px] font-bold shadow-lg"
                  style={{ borderColor: 'var(--accent-gold)' }}
                >
                  <span>Deleted Page {deletedPageUndo.index + 1}</span>
                  <button
                    type="button"
                    onClick={handleUndoDeletePage}
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-accent-bg text-white font-bold"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Undo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletedPageUndo(null)}
                    className="p-0.5 opacity-70 hover:opacity-100"
                    aria-label="Dismiss"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Floating Resize Handles */}
        {dockMode === 'float' && (
          <>
            <div
              onPointerDown={(e) => handleFloatResizeStart({ right: true }, e)}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              style={{ touchAction: 'none' }}
              className="absolute top-10 bottom-3 right-0 w-2 cursor-ew-resize"
            />
            <div
              onPointerDown={(e) => handleFloatResizeStart({ left: true }, e)}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              style={{ touchAction: 'none' }}
              className="absolute top-10 bottom-3 left-0 w-2 cursor-ew-resize"
            />
            <div
              onPointerDown={(e) => handleFloatResizeStart({ bottom: true }, e)}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              style={{ touchAction: 'none' }}
              className="absolute bottom-0 left-3 right-3 h-2 cursor-ns-resize"
            />
            <div
              onPointerDown={(e) => handleFloatResizeStart({ right: true, bottom: true }, e)}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              style={{ touchAction: 'none' }}
              className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize"
              title="Resize window (snaps to 24px grid)"
            />
          </>
        )}
      </section>
    </>
  );
};
