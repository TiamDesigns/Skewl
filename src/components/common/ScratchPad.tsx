import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircuitBoard,
  Code2,
  Copy,
  Cpu,
  Download,
  Eraser,
  FileJson,
  Folder,
  GripHorizontal,
  Hand,
  Highlighter,
  ImagePlus,
  Maximize2,
  Moon,
  MoreHorizontal,
  MousePointer2,
  Notebook,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PenTool,
  PictureInPicture2,
  Pin,
  PinOff,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  ScrollText,
  Search,
  Shapes,
  Sigma,
  SlidersHorizontal,
  Sun,
  Trash2,
  Type,
  Undo2,
  Waypoints,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CourseDefinition } from '../../courses/registry';
import { recognizeAndStraightenStroke } from '../../engine/shapeRecognizer';
import {
  ALL_SCRATCH_STAMP_META,
  buildScratchpadClipboardPayload,
  CIRCUIT_STAMP_META,
  collectSnapTargets,
  compressImageToDataUrl,
  convertNetlistToScratchPage,
  createStrokeId,
  DARK_INKS,
  deleteCircuitGroup,
  doesStrokeIntersectComponent,
  doesStrokeIntersectWire,
  drawIncrementalPenSegment,
  drawSmoothStroke,
  duplicateCircuitGroup,
  ensureStrokeIds,
  eraseStrokesAtPoints,
  exportPageToPng,
  exportScratchpadToJson,
  extractScratchpadSearchText,
  findComponentAtPoint,
  findItemsInMarqueeRect,
  findNearestSnapPoint,
  findStrokeAtPoint,
  getCircuitGroupBounds,
  GRID_SIZE,
  inferDefaultToolkit,
  isScratchpadEmpty,
  isTemplateStampKind,
  LIGHT_INKS,
  MATH_STAMP_META,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  parseScratchpadClipboard,
  pasteScratchpadClipboard,
  recolorSelectedStrokes,
  resizeCircuitGroup,
  resolveConnectedCircuitLabels,
  resolveLabelsAfterWireAdded,
  routeOrthogonalWire,
  saveScratchpadToLibrarySafe,
  SCRATCHPAD_CLIPBOARD_MIME,
  serializeScratchpadClipboard,
  snapComponentPosition,
  snapToGrid,
  TRACE_STAMP_META,
  translateCircuitGroup,
  triggerTextDownload,
  type CircuitGroupSelection,
  type EraserMode,
  type GroupBounds,
  type PaperPattern,
  type PaperTone,
  type PenStyle,
  type PlacedComponent,
  type SavedScratchpad,
  type ScratchImageItem,
  type ScratchpadClipboardPayload,
  type ScratchPadDock,
  type ScratchPagedStyle,
  type ScratchpadPreferences,
  type ScratchPageData,
  type ScratchScrollDirection,
  type ScratchScrollMode,
  type ScratchStampKind,
  type ScratchTextBox,
  type ScratchToolKind,
  type ScratchToolkitId,
  type ScratchWire,
  type Stroke,
  type StrokePoint,
  type StylusButtonAction,
  type WirePoint,
} from '../../engine/scratchpadStore';
import type { CircuitNetlist } from '../../engine/types';
import type { ActiveCodeContextData } from '../../engine/ceg3136/types';
import { CodeTraceWorkbench } from '../ceg3136/CodeTraceWorkbench';
import {
  renderComponentSvgBody,
  ScratchPageSurface,
  type PageSurfaceElements,
} from './ScratchPageSurface';

interface ScratchPadProps {
  open: boolean;
  onClose: () => void;
  appThemeMode: 'dark' | 'light';
  contextLabel?: string;
  courseMode?: 'circuit' | 'code-trace';
  displayMode?: 'docked' | 'standalone';
  defaultToolkit?: ScratchToolkitId;
  availableCourses?: CourseDefinition[];
  activeCourseMeta?: { id: string | null; code?: string; title?: string; accentHex?: string } | null;
  savedLibrary?: SavedScratchpad[];
  onSelectSavedPad?: (pad: SavedScratchpad) => void;
  onDeleteSavedPad?: (id: string) => void;
  onExpandToStandalone?: () => void;
  returnCourseLabel?: string | null;
  onReturnToCourse?: () => void;
  onOpenMasterNotebook?: (filterCourseId?: string | null) => void;
  onToggleCalculator?: () => void;
  calculatorOpen?: boolean;
  onToggleSidebar?: () => void;
  sidebarOpen?: boolean;
  activeNetlist?: CircuitNetlist | null;
  activeCode?: ActiveCodeContextData | null;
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
  { label: 'Thick', width: 10 },
];

type HudKind =
  | 'pen'
  | 'wire'
  | 'eraser'
  | 'select'
  | 'highlighter'
  | 'text'
  | 'rotate'
  | 'shape'
  | 'undo'
  | 'redo';

function snapZoom10(z: number): number {
  return Math.max(0.5, Math.min(2.5, Math.round(z * 10) / 10));
}

function getEmrButtonsState(
  ev: PointerEvent | React.PointerEvent,
  isDownEvent: boolean,
): { primary: boolean; secondary: boolean } {
  if (ev.pointerType !== 'pen') return { primary: false, secondary: false };
  return {
    primary: (isDownEvent && ev.button === 5) || (ev.buttons & 32) !== 0,
    secondary: (isDownEvent && ev.button === 2) || (ev.buttons & 2) !== 0,
  };
}

let memoryScratchpadClipboard: {
  payload: ScratchpadClipboardPayload;
  wasCut: boolean;
  sourcePageIdx: number;
  pasteCount: number;
} | null = null;

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof Element)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return Boolean(el.closest('[contenteditable="true"]'));
}

function hasActiveTextSelection(): boolean {
  const sel = window.getSelection?.();
  return Boolean(sel && !sel.isCollapsed && sel.toString().trim().length > 0);
}

function computePageLogicalDimensions(
  page: ScratchPageData,
  vw: number,
  vh: number,
  scrollMode: ScratchScrollMode,
  scrollDirection: ScratchScrollDirection,
  infiniteExtraX: number,
  infiniteExtraY: number,
): { logicalW: number; logicalH: number } {
  let maxX = 0;
  let maxY = 0;
  for (const s of page.strokes) {
    for (const pt of s.points) {
      if (pt.x + 24 > maxX) maxX = pt.x + 24;
      if (pt.y + 24 > maxY) maxY = pt.y + 24;
    }
  }
  for (const c of page.components) {
    if (c.x + 48 > maxX) maxX = c.x + 48;
    if (c.y + 48 > maxY) maxY = c.y + 48;
  }
  for (const w of page.wires ?? []) {
    for (const pt of w.points) {
      if (pt.x + 24 > maxX) maxX = pt.x + 24;
      if (pt.y + 24 > maxY) maxY = pt.y + 24;
    }
  }
  for (const tb of page.textBoxes ?? []) {
    if (tb.x + tb.width + 24 > maxX) maxX = tb.x + tb.width + 24;
    if (tb.y + 96 > maxY) maxY = tb.y + 96;
  }
  for (const im of page.images ?? []) {
    if (im.x + im.width + 24 > maxX) maxX = im.x + im.width + 24;
    if (im.y + im.height + 24 > maxY) maxY = im.y + im.height + 24;
  }

  if (scrollMode === 'infinite') {
    if (scrollDirection === 'horizontal') {
      return {
        logicalW: Math.max(vw * 2, PAGE_WIDTH * 2, snapToGrid(maxX + 360)) + infiniteExtraX,
        logicalH: Math.max(vh, PAGE_HEIGHT, snapToGrid(maxY + 96)),
      };
    }
    return {
      logicalW: Math.max(vw, 768, snapToGrid(maxX + 96)),
      logicalH: Math.max(vh * 2.2, PAGE_HEIGHT * 2, snapToGrid(maxY + 320)) + infiniteExtraY,
    };
  }

  // Paged mode: consistent roomy sheet dimensions (centered cleanly inside viewport)
  const baseW = Math.min(PAGE_WIDTH, Math.max(672, snapToGrid(vw - 40)));
  const baseH = Math.max(PAGE_HEIGHT, snapToGrid(vh - 48));
  return {
    logicalW: Math.max(baseW, snapToGrid(maxX + 48)),
    logicalH: Math.max(baseH, snapToGrid(maxY + 48)),
  };
}

export const ScratchPad: React.FC<ScratchPadProps> = ({
  open,
  onClose,
  appThemeMode,
  contextLabel,
  courseMode = 'circuit',
  displayMode = 'docked',
  defaultToolkit,
  availableCourses = [],
  activeCourseMeta = null,
  savedLibrary = [],
  onSelectSavedPad,
  onDeleteSavedPad,
  onExpandToStandalone,
  returnCourseLabel,
  onReturnToCourse,
  onOpenMasterNotebook,
  onToggleCalculator,
  calculatorOpen = false,
  onToggleSidebar,
  sidebarOpen = true,
  activeNetlist,
  activeCode = null,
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
  const scratchpadRootRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pageElementsRef = useRef<Map<number, PageSurfaceElements>>(new Map());
  const lastClipboardOpRef = useRef<{ op: 'copy' | 'cut' | 'paste'; time: number }>({
    op: 'copy',
    time: 0,
  });

  const focusScratchpadSurface = useCallback(() => {
    const active = document.activeElement;
    if (isEditableElement(active) && active instanceof HTMLElement) {
      active.blur();
    }
    scratchpadRootRef.current?.focus({ preventScroll: true });
  }, []);

  // Fast O(1) drawing & gesture refs (avoid per-pointermove React state renders)
  const activeStrokeRef = useRef<{ pageIdx: number; stroke: Stroke } | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const activeStageRectRef = useRef<DOMRect | null>(null);
  const activeLogicalDimRef = useRef<{ w: number; h: number }>({ w: 768, h: 720 });
  const liveDrawnIdxRef = useRef<number>(0);
  const drawRafRef = useRef<number | null>(null);
  const scrollSyncRafRef = useRef<number | null>(null);
  const programmaticScrollUntilRef = useRef<number>(0);

  const dragCleanupRef = useRef<(() => void) | null>(null);
  const rawWirePointsRef = useRef<WirePoint[]>([]);
  const wireStartSnapRef = useRef<{ pageIdx: number; pt: WirePoint; snapped: boolean } | null>(
    null,
  );
  const inlineWireActiveRef = useRef<boolean>(false);

  const deletedPageTimerRef = useRef<number | null>(null);
  const statusToastTimerRef = useRef<number | null>(null);
  const toolHudTimerRef = useRef<number | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const wheelFlipCooldownRef = useRef(0);

  const nodeHoldTimerRef = useRef<number | null>(null);
  const nodeHoldAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const shapeHoldTimerRef = useRef<number | null>(null);
  const shapeHoldAnchorRef = useRef<{ x: number; y: number } | null>(null);
  const shapeSnappedRef = useRef<boolean>(false);

  const lastBlankTapRef = useRef<{
    time: number;
    x: number;
    y: number;
    pageIdx: number;
  } | null>(null);
  const lastCompTapRef = useRef<{
    compId: string;
    pageIdx: number;
    time: number;
    x: number;
    y: number;
  } | null>(null);

  const erasedSessionRef = useRef<{ pageIdx: number; snapshotTaken: boolean }>({
    pageIdx: 0,
    snapshotTaken: false,
  });

  // EMR Stylus state tracking (instant release with zero lift-off)
  const emrHoldActiveRef = useRef<boolean>(false);
  const emrPrevPrimaryRef = useRef<boolean>(false);
  const emrPrevSecondaryRef = useRef<boolean>(false);
  const preToggleToolRef = useRef<ScratchToolKind>('pen');

  // Touch pan & smooth zoom refs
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
  const pendingZoomAnchorRef = useRef<{
    prevZoom: number;
    nextZoom: number;
    vpClientX: number;
    vpClientY: number;
    scrollXBefore: number;
    scrollYBefore: number;
  } | null>(null);
  const zoomAnimRafRef = useRef<number | null>(null);
  const wheelSnapTimerRef = useRef<number | null>(null);

  const resolvedInitialToolkit: ScratchToolkitId =
    defaultToolkit ?? (courseMode === 'code-trace' ? 'code-trace' : 'circuit');

  const [padId, setPadId] = useState<string>(() => `pad-${Date.now()}`);
  const [padTitle, setPadTitle] = useState<string>('Untitled Note');
  const [padCreatedAt, setPadCreatedAt] = useState<number>(() => Date.now());
  const [padCourseId, setPadCourseId] = useState<string | null>(() => activeCourseMeta?.id ?? null);
  const [padPinned, setPadPinned] = useState<boolean>(false);
  const [pages, setPages] = useState<ScratchPageData[]>([
    { strokes: [], components: [], wires: [], textBoxes: [], images: [] },
  ]);
  const [undoStacks, setUndoStacks] = useState<ScratchPageData[][]>([[]]);
  const [redoStacks, setRedoStacks] = useState<ScratchPageData[][]>([[]]);
  const [pageIdx, setPageIdx] = useState(0);

  const [activeToolkit, setActiveToolkit] = useState<ScratchToolkitId>(resolvedInitialToolkit);
  const [tool, setTool] = useState<ScratchToolKind>('pen');
  const [penStyle, setPenStyle] = useState<PenStyle>(() => prefs.defaultPenStyle ?? 'fountain');
  const [eraserMode, setEraserMode] = useState<EraserMode>(() => prefs.defaultEraserMode ?? 'stroke');
  const [codeViewMode, setCodeViewMode] = useState<'workbench' | 'split' | 'ink'>('split');

  const activeStampMeta = useMemo(() => {
    switch (activeToolkit) {
      case 'circuit':
        return CIRCUIT_STAMP_META;
      case 'code-trace':
        return TRACE_STAMP_META;
      case 'math':
        return MATH_STAMP_META;
      default:
        return [];
    }
  }, [activeToolkit]);

  useEffect(() => {
    if (activeToolkit !== 'circuit' && tool === 'wire') {
      setTool('pen');
    }
  }, [activeToolkit, tool]);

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
  const zoomRef = useRef(1);
  zoomRef.current = zoom;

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
  const [openMenu, setOpenMenu] = useState<'style' | 'tools' | 'paper' | 'pages' | 'more' | null>(
    null,
  );
  const [selectedCompId, setSelectedCompId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [selectedTextBoxId, setSelectedTextBoxId] = useState<string | null>(null);
  const [editingTextBoxId, setEditingTextBoxId] = useState<string | null>(null);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<CircuitGroupSelection | null>(null);
  const [marqueeDrag, setMarqueeDrag] = useState<{
    pageIdx: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [toolHud, setToolHud] = useState<{ seq: number; kind: HudKind; label: string } | null>(
    null,
  );
  const toolHudSeqRef = useRef(0);

  const [quickNotesOpen, setQuickNotesOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024,
  );
  const [quickNotesSearch, setQuickNotesSearch] = useState('');
  const [quickNotesCourseFilter, setQuickNotesCourseFilter] = useState<'all' | 'current'>('all');

  const editSeqRef = useRef(0);
  const savedSeqRef = useRef(0);
  const skipNextDirtyRef = useRef(true);
  const [dirtyTick, setDirtyTick] = useState(0);
  const textEditUndoPushedRef = useRef<string | null>(null);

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

  const [floatRect, setFloatRect] = useState(() => {
    const w =
      typeof window !== 'undefined' ? Math.min(720, Math.round(window.innerWidth * 0.6)) : 640;
    const h =
      typeof window !== 'undefined' ? Math.min(540, Math.round(window.innerHeight * 0.62)) : 480;
    return {
      x: typeof window !== 'undefined' ? Math.max(24, window.innerWidth - w - 24) : 80,
      y: 72,
      w,
      h,
    };
  });
  const [snapPreview, setSnapPreview] = useState<Exclude<ScratchPadDock, 'float'> | null>(null);

  const [draggingStamp, setDraggingStamp] = useState<{
    kind: ScratchStampKind;
    clientX: number;
    clientY: number;
    targetPageIdx: number | null;
    canvasX: number | null;
    canvasY: number | null;
  } | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      if (deletedPageTimerRef.current !== null) window.clearTimeout(deletedPageTimerRef.current);
      if (statusToastTimerRef.current !== null) window.clearTimeout(statusToastTimerRef.current);
      if (toolHudTimerRef.current !== null) window.clearTimeout(toolHudTimerRef.current);
      if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
      if (autoSaveTimerRef.current !== null) window.clearTimeout(autoSaveTimerRef.current);
      if (nodeHoldTimerRef.current !== null) window.clearTimeout(nodeHoldTimerRef.current);
      if (shapeHoldTimerRef.current !== null) window.clearTimeout(shapeHoldTimerRef.current);
      if (wheelSnapTimerRef.current !== null) window.clearTimeout(wheelSnapTimerRef.current);
      if (drawRafRef.current !== null) window.cancelAnimationFrame(drawRafRef.current);
      if (scrollSyncRafRef.current !== null) window.cancelAnimationFrame(scrollSyncRafRef.current);
      if (zoomAnimRafRef.current !== null) window.cancelAnimationFrame(zoomAnimRafRef.current);
    };
  }, []);

  useEffect(() => {
    setScrollMode(prefs.scrollMode ?? 'paged');
    setScrollDirection(prefs.scrollDirection ?? 'vertical');
    setPagedStyle(prefs.pagedStyle ?? 'scroll');
  }, [prefs.scrollMode, prefs.scrollDirection, prefs.pagedStyle]);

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

  useEffect(() => {
    if (prefs.tonePref === 'auto' && !manualToneSession) {
      setTone(appThemeMode);
    } else if (prefs.tonePref !== 'auto') {
      setTone(prefs.tonePref);
      setManualToneSession(false);
    }
  }, [appThemeMode, prefs.tonePref, manualToneSession]);

  useEffect(() => {
    if (!loadedPad) return;
    skipNextDirtyRef.current = true;
    editSeqRef.current = 0;
    savedSeqRef.current = 0;
    setSaveStatus('idle');
    setPadId(loadedPad.id);
    setPadTitle(loadedPad.title);
    setPadCreatedAt(loadedPad.createdAt ?? loadedPad.updatedAt ?? Date.now());
    setPadCourseId(loadedPad.courseId ?? null);
    setPadPinned(Boolean(loadedPad.pinned));
    setActiveToolkit(inferDefaultToolkit(loadedPad));
    setPattern(loadedPad.pattern);
    setTone(loadedPad.tone);
    setManualToneSession(true);
    const normalizedPages: ScratchPageData[] =
      loadedPad.pages.length > 0
        ? loadedPad.pages.map((pg) => ({
            strokes: ensureStrokeIds(pg.strokes ?? []),
            components: pg.components ?? [],
            wires: pg.wires ?? [],
            textBoxes: pg.textBoxes ?? [],
            images: pg.images ?? [],
          }))
        : [{ strokes: [], components: [], wires: [], textBoxes: [], images: [] }];
    setPages(normalizedPages);
    setUndoStacks(normalizedPages.map(() => []));
    setRedoStacks(normalizedPages.map(() => []));
    setPageIdx(0);
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedTextBoxId(null);
    setEditingTextBoxId(null);
    setSelectedImageId(null);
    setSelectedGroup(null);
    setDeletedPageUndo(null);
  }, [loadedPad]);

  const activeCourseMetaId = activeCourseMeta?.id ?? null;
  useEffect(() => {
    if (loadedPad) return;
    if (editSeqRef.current !== savedSeqRef.current) return;
    if (!isScratchpadEmpty({ pages })) return;
    if (savedLibrary.some((p) => p.id === padId)) return;
    skipNextDirtyRef.current = true;
    setPadCourseId(activeCourseMetaId);
    setActiveToolkit(defaultToolkit ?? (courseMode === 'code-trace' ? 'code-trace' : 'circuit'));
  }, [activeCourseMetaId, defaultToolkit, courseMode, loadedPad, pages, padId, savedLibrary]);

  useEffect(() => {
    if (skipNextDirtyRef.current) {
      skipNextDirtyRef.current = false;
      return;
    }
    editSeqRef.current += 1;
    setSaveStatus('saving');
    setDirtyTick((t) => t + 1);
  }, [pages, padTitle, pattern, tone, padCourseId, padPinned, activeToolkit]);

  const registerPageElements = useCallback(
    (idx: number, els: PageSurfaceElements | null) => {
      if (els) pageElementsRef.current.set(idx, els);
      else pageElementsRef.current.delete(idx);
    },
    [],
  );

  // Measure viewport reliably
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || !open) return;
    const updateSize = () => {
      if (vp.clientWidth > 0 && vp.clientHeight > 0) {
        setViewportSize({ w: vp.clientWidth, h: vp.clientHeight });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(vp);
    return () => observer.disconnect();
  }, [open, displayMode, quickNotesOpen, dockMode, dockSizePct, floatRect.w, floatRect.h]);

  // Lock focal point during zoom changes cleanly in the same commit frame
  useLayoutEffect(() => {
    const anchor = pendingZoomAnchorRef.current;
    const vp = viewportRef.current;
    if (!anchor || !vp) {
      pendingZoomAnchorRef.current = null;
      return;
    }
    const vpRect = vp.getBoundingClientRect();
    const localX = anchor.vpClientX - vpRect.left;
    const localY = anchor.vpClientY - vpRect.top;
    const scaleRatio = zoom / Math.max(anchor.prevZoom, 0.1);
    const contentX = anchor.scrollXBefore + localX;
    const contentY = anchor.scrollYBefore + localY;
    vp.scrollLeft = Math.max(0, contentX * scaleRatio - localX);
    vp.scrollTop = Math.max(0, contentY * scaleRatio - localY);
    pendingZoomAnchorRef.current = null;
  }, [zoom]);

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

  const pageDims = useMemo(() => {
    const vw = Math.max(viewportSize.w || 640, 420);
    const vh = Math.max(viewportSize.h || 460, 340);
    return pages.map((pg, idx) =>
      computePageLogicalDimensions(
        pg,
        vw,
        vh,
        scrollMode,
        scrollDirection,
        idx === pageIdx ? infiniteExtraX : 0,
        idx === pageIdx ? infiniteExtraY : 0,
      ),
    );
  }, [
    pages,
    viewportSize,
    scrollMode,
    scrollDirection,
    pageIdx,
    infiniteExtraX,
    infiniteExtraY,
  ]);

  const showToolHud = useCallback((kind: HudKind, label: string) => {
    const nextSeq = ++toolHudSeqRef.current;
    setToolHud({ seq: nextSeq, kind, label });
    if (toolHudTimerRef.current !== null) window.clearTimeout(toolHudTimerRef.current);
    toolHudTimerRef.current = window.setTimeout(() => {
      setToolHud(null);
      toolHudTimerRef.current = null;
    }, 860);
  }, []);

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

  const clearTimers = () => {
    if (nodeHoldTimerRef.current !== null) {
      window.clearTimeout(nodeHoldTimerRef.current);
      nodeHoldTimerRef.current = null;
    }
    nodeHoldAnchorRef.current = null;
    if (shapeHoldTimerRef.current !== null) {
      window.clearTimeout(shapeHoldTimerRef.current);
      shapeHoldTimerRef.current = null;
    }
    shapeHoldAnchorRef.current = null;
  };

  const clearLiveCanvas = useCallback((pIdx: number) => {
    const els = pageElementsRef.current.get(pIdx);
    const live = els?.liveCanvas;
    if (!live) return;
    const ctx = live.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, live.width, live.height);
  }, []);

  const redrawFullLiveCanvas = useCallback(
    (pIdx: number, stroke: Stroke | null) => {
      const els = pageElementsRef.current.get(pIdx);
      const live = els?.liveCanvas;
      if (!live) return;
      const ctx = live.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, live.width, live.height);
      if (!stroke) return;
      const dim = pageDims[pIdx] ?? { logicalW: 768, logicalH: 720 };
      const maxDim = Math.max(dim.logicalW, dim.logicalH, 1);
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5, 4096 / maxDim);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawSmoothStroke(ctx, stroke, tone);
    },
    [pageDims, tone],
  );

  const positionEraserCursor = useCallback(
    (pIdx: number, x: number, y: number, show: boolean) => {
      const els = pageElementsRef.current.get(pIdx);
      const ring = els?.eraserCursor;
      if (!ring) return;
      if (!show) {
        ring.style.display = 'none';
        return;
      }
      const r = Math.max(14, strokeWidth * 4) / 2;
      ring.style.display = 'block';
      ring.style.transform = `translate3d(${x - r}px, ${y - r}px, 0)`;
    },
    [strokeWidth],
  );

  const pushPageSnapshotFor = useCallback(
    (targetIdx: number, updater: (page: ScratchPageData) => ScratchPageData) => {
      setPages((prevPages) => {
        const snapshot = prevPages[targetIdx] ?? { strokes: [], components: [], wires: [] };
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === targetIdx ? [...u.slice(-39), snapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((r, i) => (i === targetIdx ? [] : r)));
        return prevPages.map((pg, i) => (i === targetIdx ? updater(pg) : pg));
      });
    },
    [],
  );

  const pushPageSnapshot = useCallback(
    (updater: (page: ScratchPageData) => ScratchPageData) => {
      pushPageSnapshotFor(pageIdx, updater);
    },
    [pageIdx, pushPageSnapshotFor],
  );

  // Smooth Zoom Engine (moves smoothly between 10% snapping detents)
  const applyZoomImmediate = useCallback(
    (nextZ: number, focalClient?: { x: number; y: number }) => {
      const clamped = Math.max(0.5, Math.min(2.5, Math.round(nextZ * 1000) / 1000));
      const vp = viewportRef.current;
      if (vp && focalClient) {
        pendingZoomAnchorRef.current = {
          prevZoom: zoomRef.current,
          nextZoom: clamped,
          vpClientX: focalClient.x,
          vpClientY: focalClient.y,
          scrollXBefore: vp.scrollLeft,
          scrollYBefore: vp.scrollTop,
        };
      }
      setZoom(clamped);
    },
    [],
  );

  const animateZoomTo = useCallback(
    (targetZoom: number, focalClient?: { x: number; y: number }) => {
      if (zoomAnimRafRef.current !== null) {
        window.cancelAnimationFrame(zoomAnimRafRef.current);
        zoomAnimRafRef.current = null;
      }
      const startZoom = zoomRef.current;
      const finalZoom = snapZoom10(targetZoom);
      if (Math.abs(finalZoom - startZoom) < 0.002) {
        applyZoomImmediate(finalZoom, focalClient);
        return;
      }
      const startTime = performance.now();
      const durationMs = 135;

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / durationMs);
        const ease = 1 - Math.pow(1 - rawT, 3);
        const curZ = startZoom + (finalZoom - startZoom) * ease;
        applyZoomImmediate(rawT >= 1 ? finalZoom : curZ, focalClient);
        if (rawT < 1) {
          zoomAnimRafRef.current = window.requestAnimationFrame(step);
        } else {
          zoomAnimRafRef.current = null;
        }
      };
      zoomAnimRafRef.current = window.requestAnimationFrame(step);
    },
    [applyZoomImmediate],
  );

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
      setPageIdx(clamped);
      setSelectedCompId(null);
      setSelectedWireId(null);
      setSelectedGroup(null);

      if (scrollMode === 'paged' && pagedStyle === 'scroll') {
        const els = pageElementsRef.current.get(clamped);
        if (els?.sheetEl) {
          programmaticScrollUntilRef.current = Date.now() + 450;
          els.sheetEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        }
        return;
      }

      if (clamped !== pageIdx && scrollMode === 'paged' && pagedStyle === 'flip') {
        const isNext = clamped > pageIdx;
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

  // Sync active page indicator while user smoothly scrolls multi-page view
  const handleViewportScroll = () => {
    if (scrollMode !== 'paged' || pagedStyle !== 'scroll' || pages.length <= 1) return;
    if (Date.now() < programmaticScrollUntilRef.current) return;
    if (scrollSyncRafRef.current !== null) return;
    scrollSyncRafRef.current = window.requestAnimationFrame(() => {
      scrollSyncRafRef.current = null;
      const vp = viewportRef.current;
      if (!vp) return;
      const vpRect = vp.getBoundingClientRect();
      const centerX = vpRect.left + vpRect.width / 2;
      const centerY = vpRect.top + vpRect.height / 2;
      let closestIdx = pageIdx;
      let closestDist = Infinity;
      for (let i = 0; i < pages.length; i++) {
        const sh = pageElementsRef.current.get(i)?.sheetEl;
        if (!sh) continue;
        const r = sh.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const d = scrollDirection === 'horizontal' ? Math.abs(cx - centerX) : Math.abs(cy - centerY);
        if (d < closestDist) {
          closestDist = d;
          closestIdx = i;
        }
      }
      if (closestIdx !== pageIdx) setPageIdx(closestIdx);
    });
  };

  const handleUndo = useCallback(() => {
    if (currentUndo.length === 0) return;
    const prevSnapshot = currentUndo[currentUndo.length - 1];
    const nowSnapshot = currentPage;
    setUndoStacks((u) => u.map((s, i) => (i === pageIdx ? s.slice(0, -1) : s)));
    setRedoStacks((r) => r.map((s, i) => (i === pageIdx ? [...s, nowSnapshot] : s)));
    setPages((p) => p.map((pg, i) => (i === pageIdx ? prevSnapshot : pg)));
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedTextBoxId(null);
    setEditingTextBoxId(null);
    setSelectedImageId(null);
    setSelectedGroup(null);
  }, [currentUndo, currentPage, pageIdx]);

  const handleRedo = useCallback(() => {
    if (currentRedo.length === 0) return;
    const nextSnapshot = currentRedo[currentRedo.length - 1];
    const nowSnapshot = currentPage;
    setRedoStacks((r) => r.map((s, i) => (i === pageIdx ? s.slice(0, -1) : s)));
    setUndoStacks((u) => u.map((s, i) => (i === pageIdx ? [...s, nowSnapshot] : s)));
    setPages((p) => p.map((pg, i) => (i === pageIdx ? nextSnapshot : pg)));
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedTextBoxId(null);
    setEditingTextBoxId(null);
    setSelectedImageId(null);
    setSelectedGroup(null);
  }, [currentRedo, currentPage, pageIdx]);

  const getSelectedIds = (): {
    compIds: string[];
    wireIds: string[];
    strokeIds: string[];
    textBoxIds: string[];
    imageIds: string[];
  } | null => {
    if (
      selectedGroup &&
      (selectedGroup.compIds.length > 0 ||
        selectedGroup.wireIds.length > 0 ||
        (selectedGroup.strokeIds?.length ?? 0) > 0 ||
        (selectedGroup.textBoxIds?.length ?? 0) > 0 ||
        (selectedGroup.imageIds?.length ?? 0) > 0)
    ) {
      return {
        compIds: selectedGroup.compIds,
        wireIds: selectedGroup.wireIds,
        strokeIds: selectedGroup.strokeIds ?? [],
        textBoxIds: selectedGroup.textBoxIds ?? [],
        imageIds: selectedGroup.imageIds ?? [],
      };
    }
    if (selectedCompId && currentPage.components.some((c) => c.id === selectedCompId)) {
      return {
        compIds: [selectedCompId],
        wireIds: [],
        strokeIds: [],
        textBoxIds: [],
        imageIds: [],
      };
    }
    if (selectedWireId && currentWires.some((w) => w.id === selectedWireId)) {
      return {
        compIds: [],
        wireIds: [selectedWireId],
        strokeIds: [],
        textBoxIds: [],
        imageIds: [],
      };
    }
    if (
      selectedTextBoxId &&
      (currentPage.textBoxes ?? []).some((tb) => tb.id === selectedTextBoxId)
    ) {
      return {
        compIds: [],
        wireIds: [],
        strokeIds: [],
        textBoxIds: [selectedTextBoxId],
        imageIds: [],
      };
    }
    if (selectedImageId && (currentPage.images ?? []).some((im) => im.id === selectedImageId)) {
      return {
        compIds: [],
        wireIds: [],
        strokeIds: [],
        textBoxIds: [],
        imageIds: [selectedImageId],
      };
    }
    return null;
  };

  const clearAllSelections = () => {
    setSelectedCompId(null);
    setSelectedWireId(null);
    setSelectedTextBoxId(null);
    setEditingTextBoxId(null);
    setSelectedImageId(null);
    setSelectedGroup(null);
  };

  const handleDeleteSelection = (): boolean => {
    const sel = getSelectedIds();
    if (!sel) return false;
    pushPageSnapshot((pg) =>
      deleteCircuitGroup(pg, sel.compIds, sel.wireIds, sel.strokeIds, sel.textBoxIds, sel.imageIds),
    );
    const total =
      sel.compIds.length +
      sel.wireIds.length +
      sel.strokeIds.length +
      sel.textBoxIds.length +
      sel.imageIds.length;
    const label =
      selectedGroup || total > 1
        ? 'selection'
        : sel.compIds.length === 1
          ? 'component'
          : sel.wireIds.length === 1
            ? 'wire'
            : sel.textBoxIds.length === 1
              ? 'text box'
              : 'image';
    clearAllSelections();
    showNotice(`Deleted ${label}`);
    return true;
  };

  const handleCopySelection = (clipboardData?: DataTransfer | null): boolean => {
    const sel = getSelectedIds();
    if (!sel) return false;
    const payload = buildScratchpadClipboardPayload(
      currentPage,
      sel.compIds,
      sel.wireIds,
      sel.strokeIds,
      sel.textBoxIds,
      sel.imageIds,
    );
    if (!payload) return false;

    memoryScratchpadClipboard = {
      payload,
      wasCut: false,
      sourcePageIdx: pageIdx,
      pasteCount: 0,
    };

    const serialized = serializeScratchpadClipboard(payload);
    if (clipboardData) {
      try {
        clipboardData.setData(SCRATCHPAD_CLIPBOARD_MIME, serialized);
        clipboardData.setData('text/plain', serialized);
      } catch {
        // ignore DataTransfer restrictions
      }
    } else {
      navigator.clipboard?.writeText(serialized).catch(() => {});
    }

    const total =
      payload.components.length +
      payload.wires.length +
      (payload.strokes?.length ?? 0) +
      (payload.textBoxes?.length ?? 0) +
      (payload.images?.length ?? 0);
    showNotice(total === 1 ? 'Copied item' : `Copied ${total} items`);
    return true;
  };

  const handleCutSelection = (clipboardData?: DataTransfer | null): boolean => {
    const sel = getSelectedIds();
    if (!sel) return false;
    const payload = buildScratchpadClipboardPayload(
      currentPage,
      sel.compIds,
      sel.wireIds,
      sel.strokeIds,
      sel.textBoxIds,
      sel.imageIds,
    );
    if (!payload) return false;

    memoryScratchpadClipboard = {
      payload,
      wasCut: true,
      sourcePageIdx: pageIdx,
      pasteCount: 0,
    };

    const serialized = serializeScratchpadClipboard(payload);
    if (clipboardData) {
      try {
        clipboardData.setData(SCRATCHPAD_CLIPBOARD_MIME, serialized);
        clipboardData.setData('text/plain', serialized);
      } catch {
        // ignore DataTransfer restrictions
      }
    } else {
      navigator.clipboard?.writeText(serialized).catch(() => {});
    }

    pushPageSnapshot((pg) =>
      deleteCircuitGroup(pg, sel.compIds, sel.wireIds, sel.strokeIds, sel.textBoxIds, sel.imageIds),
    );
    clearAllSelections();

    const total =
      payload.components.length +
      payload.wires.length +
      (payload.strokes?.length ?? 0) +
      (payload.textBoxes?.length ?? 0) +
      (payload.images?.length ?? 0);
    showNotice(total === 1 ? 'Cut item' : `Cut ${total} items`);
    return true;
  };

  const handlePasteClipboard = (clipboardData?: DataTransfer | null): boolean => {
    let payload: ScratchpadClipboardPayload | null = null;
    let fromMemoryMatch = false;

    const mimeRaw = clipboardData?.getData(SCRATCHPAD_CLIPBOARD_MIME);
    if (mimeRaw) {
      payload = parseScratchpadClipboard(mimeRaw);
    }
    if (!payload) {
      const textRaw = clipboardData?.getData('text/plain');
      if (textRaw) {
        payload = parseScratchpadClipboard(textRaw);
      }
    }
    if (payload && memoryScratchpadClipboard) {
      if (
        JSON.stringify(payload.components) ===
          JSON.stringify(memoryScratchpadClipboard.payload.components) &&
        JSON.stringify(payload.wires) === JSON.stringify(memoryScratchpadClipboard.payload.wires) &&
        JSON.stringify(payload.strokes ?? []) ===
          JSON.stringify(memoryScratchpadClipboard.payload.strokes ?? []) &&
        JSON.stringify(payload.textBoxes ?? []) ===
          JSON.stringify(memoryScratchpadClipboard.payload.textBoxes ?? []) &&
        JSON.stringify(payload.images ?? []) ===
          JSON.stringify(memoryScratchpadClipboard.payload.images ?? [])
      ) {
        fromMemoryMatch = true;
      }
    }
    if (!payload && memoryScratchpadClipboard) {
      payload = memoryScratchpadClipboard.payload;
      fromMemoryMatch = true;
    }
    if (!payload) return false;

    let offset = GRID_SIZE * 2;
    if (fromMemoryMatch && memoryScratchpadClipboard) {
      memoryScratchpadClipboard.pasteCount += 1;
      const step =
        !memoryScratchpadClipboard.wasCut && memoryScratchpadClipboard.sourcePageIdx === pageIdx
          ? memoryScratchpadClipboard.pasteCount
          : memoryScratchpadClipboard.pasteCount - 1;
      offset = (step % 6) * GRID_SIZE * 2;
    }

    const dim = pageDims[pageIdx] ?? { logicalW: PAGE_WIDTH, logicalH: PAGE_HEIGHT };
    const pasted = pasteScratchpadClipboard(
      currentPage,
      payload,
      offset,
      offset,
      dim.logicalW,
      dim.logicalH,
    );

    pushPageSnapshot(() => pasted.nextPage);
    setTool('select');
    clearAllSelections();
    const total =
      pasted.newCompIds.length +
      pasted.newWireIds.length +
      pasted.newStrokeIds.length +
      pasted.newTextBoxIds.length +
      pasted.newImageIds.length;
    if (total === 1 && pasted.newCompIds.length === 1) {
      setSelectedCompId(pasted.newCompIds[0]);
    } else if (total === 1 && pasted.newWireIds.length === 1) {
      setSelectedWireId(pasted.newWireIds[0]);
    } else if (total === 1 && pasted.newTextBoxIds.length === 1) {
      setSelectedTextBoxId(pasted.newTextBoxIds[0]);
    } else if (total === 1 && pasted.newImageIds.length === 1) {
      setSelectedImageId(pasted.newImageIds[0]);
    } else {
      setSelectedGroup({
        compIds: pasted.newCompIds,
        wireIds: pasted.newWireIds,
        strokeIds: pasted.newStrokeIds,
        textBoxIds: pasted.newTextBoxIds,
        imageIds: pasted.newImageIds,
        bounds: getCircuitGroupBounds(
          pasted.newCompIds,
          pasted.newWireIds,
          pasted.nextPage,
          pasted.newStrokeIds,
          pasted.newTextBoxIds,
          pasted.newImageIds,
        ),
      });
    }

    showNotice(total === 1 ? 'Pasted item' : `Pasted ${total} items`);
    return true;
  };

  const handleInsertImageBlob = async (blob: Blob, targetPageIdx = pageIdx) => {
    try {
      const { dataUrl, width, height } = await compressImageToDataUrl(blob, 1200, 0.82);
      const dim = pageDims[targetPageIdx] ?? { logicalW: PAGE_WIDTH, logicalH: PAGE_HEIGHT };
      const maxW = Math.min(dim.logicalW - 72, 480);
      const maxH = Math.min(dim.logicalH - 72, 420);
      const fit = Math.min(1, maxW / Math.max(1, width), maxH / Math.max(1, height));
      const dispW = Math.max(64, Math.round(width * fit));
      const dispH = Math.max(64, Math.round(height * fit));
      const pg = pages[targetPageIdx] ?? currentPage;
      const stagger = ((pg.images?.length ?? 0) % 4) * 24;
      const x = Math.max(24, Math.min(dim.logicalW - dispW - 24, Math.round((dim.logicalW - dispW) / 2) + stagger));
      const y = Math.max(24, Math.min(dim.logicalH - dispH - 24, 48 + stagger));
      const newImg: ScratchImageItem = {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        x,
        y,
        width: dispW,
        height: dispH,
        dataUrl,
      };
      pushPageSnapshotFor(targetPageIdx, (pageItem) => ({
        ...pageItem,
        images: [...(pageItem.images ?? []), newImg],
      }));
      setPageIdx(targetPageIdx);
      clearAllSelections();
      setSelectedImageId(newImg.id);
      setTool('select');
      showNotice('Inserted image (drag corners to resize)');
    } catch {
      showNotice('Could not read image');
    }
  };

  const keyboardActionsRef = useRef({
    isWorkbenchOnly: false,
    hasSelection: () => false as boolean,
    canUndo: () => false as boolean,
    canRedo: () => false as boolean,
    deleteSelection: () => false as boolean,
    copySelection: (_cd?: DataTransfer | null) => false as boolean,
    cutSelection: (_cd?: DataTransfer | null) => false as boolean,
    pasteClipboard: (_cd?: DataTransfer | null) => false as boolean,
    insertImageBlob: (_blob: Blob) => {},
    undo: () => {},
    redo: () => {},
  });

  keyboardActionsRef.current = {
    isWorkbenchOnly: activeToolkit === 'code-trace' && codeViewMode === 'workbench',
    hasSelection: () => getSelectedIds() !== null,
    canUndo: () => currentUndo.length > 0,
    canRedo: () => currentRedo.length > 0,
    deleteSelection: handleDeleteSelection,
    copySelection: handleCopySelection,
    cutSelection: handleCutSelection,
    pasteClipboard: handlePasteClipboard,
    insertImageBlob: (blob: Blob) => {
      void handleInsertImageBlob(blob);
    },
    undo: () => {
      handleUndo();
      showToolHud('undo', 'Undo');
    },
    redo: () => {
      handleRedo();
      showToolHud('redo', 'Redo');
    },
  };

  useEffect(() => {
    if (!open) return;

    const isRecentClipboardOp = (op: 'copy' | 'cut' | 'paste') =>
      lastClipboardOpRef.current.op === op && Date.now() - lastClipboardOpRef.current.time < 80;
    const markClipboardOp = (op: 'copy' | 'cut' | 'paste') => {
      lastClipboardOpRef.current = { op, time: Date.now() };
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const actions = keyboardActionsRef.current;
      if (actions.isWorkbenchOnly) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;

      if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'Backspace' || e.key === 'Delete')) {
        if (actions.hasSelection()) {
          e.preventDefault();
          actions.deleteSelection();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'c' && !e.shiftKey) {
          if (!hasActiveTextSelection() && actions.hasSelection()) {
            e.preventDefault();
            markClipboardOp('copy');
            actions.copySelection();
          }
        } else if (key === 'x' && !e.shiftKey) {
          if (!hasActiveTextSelection() && actions.hasSelection()) {
            e.preventDefault();
            markClipboardOp('cut');
            actions.cutSelection();
          }
        } else if (key === 'v' && !e.shiftKey) {
          if (memoryScratchpadClipboard) {
            e.preventDefault();
            markClipboardOp('paste');
            actions.pasteClipboard();
          }
        } else if (key === 'z' && !e.shiftKey) {
          if (actions.canUndo()) {
            e.preventDefault();
            actions.undo();
          }
        } else if ((key === 'y' && !e.shiftKey) || (key === 'z' && e.shiftKey)) {
          if (actions.canRedo()) {
            e.preventDefault();
            actions.redo();
          }
        }
      }
    };

    const onCopy = (e: ClipboardEvent) => {
      const actions = keyboardActionsRef.current;
      if (actions.isWorkbenchOnly || isRecentClipboardOp('copy')) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      if (hasActiveTextSelection()) return;
      if (actions.copySelection(e.clipboardData)) {
        markClipboardOp('copy');
        e.preventDefault();
      }
    };

    const onCut = (e: ClipboardEvent) => {
      const actions = keyboardActionsRef.current;
      if (actions.isWorkbenchOnly || isRecentClipboardOp('cut')) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;
      if (hasActiveTextSelection()) return;
      if (actions.cutSelection(e.clipboardData)) {
        markClipboardOp('cut');
        e.preventDefault();
      }
    };

    const onPaste = (e: ClipboardEvent) => {
      const actions = keyboardActionsRef.current;
      if (actions.isWorkbenchOnly || isRecentClipboardOp('paste')) return;
      if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return;

      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) {
              markClipboardOp('paste');
              e.preventDefault();
              actions.insertImageBlob(file);
              return;
            }
          }
        }
      }

      if (actions.pasteClipboard(e.clipboardData)) {
        markClipboardOp('paste');
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('copy', onCopy);
    document.addEventListener('cut', onCut);
    document.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('cut', onCut);
      document.removeEventListener('paste', onPaste);
    };
  }, [open]);

  const executeEmrAction = useCallback(
    (action: StylusButtonAction, pressedNow: boolean, wasPressed: boolean) => {
      if (action === 'none') return;
      if (action === 'hold-eraser') {
        if (pressedNow && !emrHoldActiveRef.current) {
          emrHoldActiveRef.current = true;
          setEmrActive(true);
          showToolHud('eraser', 'Eraser');
        }
        return;
      }

      // Discrete action triggers strictly on rising edge
      if (!pressedNow || wasPressed) return;
      if (action === 'toggle-eraser') {
        if (tool === 'eraser') {
          const prevTool = preToggleToolRef.current;
          const next =
            prevTool === 'eraser' || (activeToolkit !== 'circuit' && prevTool === 'wire')
              ? 'pen'
              : prevTool;
          setTool(next);
          showToolHud(
            next,
            next === 'wire'
              ? 'Wire'
              : next === 'select'
                ? 'Move'
                : next === 'text'
                  ? 'Text'
                  : next === 'highlighter'
                    ? 'Highlight'
                    : 'Pen',
          );
        } else {
          preToggleToolRef.current = tool;
          setTool('eraser');
          showToolHud('eraser', 'Eraser');
        }
      } else if (action === 'undo') {
        handleUndo();
        showToolHud('undo', 'Undo');
      } else if (action === 'redo') {
        handleRedo();
        showToolHud('redo', 'Redo');
      } else if (action === 'switch-wire') {
        if (activeToolkit !== 'circuit') {
          setTool('pen');
          showToolHud('pen', 'Pen');
        } else {
          setTool('wire');
          showToolHud('wire', 'Wire');
        }
      } else if (action === 'switch-select') {
        setTool('select');
        showToolHud('select', 'Move');
      }
    },
    [tool, activeToolkit, handleUndo, handleRedo, showToolHud],
  );

  // Sync EMR hover/release transitions instantly (zero lift-off required)
  const syncEmrButtonTransition = useCallback(
    (ev: PointerEvent | React.PointerEvent, isDownEvent: boolean): boolean => {
      if (ev.pointerType !== 'pen') return false;
      const { primary, secondary } = getEmrButtonsState(ev, isDownEvent);
      const prevPrimary = emrPrevPrimaryRef.current;
      const prevSecondary = emrPrevSecondaryRef.current;
      emrPrevPrimaryRef.current = primary;
      emrPrevSecondaryRef.current = secondary;

      const primaryAction = prefs.emrPrimaryAction ?? 'hold-eraser';
      const secondaryAction = prefs.emrSecondaryAction ?? 'hold-eraser';

      if (primary) executeEmrAction(primaryAction, true, prevPrimary);
      if (secondary) executeEmrAction(secondaryAction, true, prevSecondary);

      const holdActiveNow =
        (primary && primaryAction === 'hold-eraser') ||
        (secondary && secondaryAction === 'hold-eraser');

      if (!holdActiveNow && emrHoldActiveRef.current) {
        emrHoldActiveRef.current = false;
        setEmrActive(false);

        // If user released button WITHOUT lifting stylus tip from canvas, transition mid-stroke to Pen/tool!
        const active = activeStrokeRef.current;
        if (active && active.stroke.tool === 'eraser' && (ev.buttons & 1) !== 0) {
          const finishedErase = active.stroke;
          const eraserRadius = Math.max(12, finishedErase.width * 2.2);
          const pIdx = active.pageIdx;
          const useWholeStrokeErase = eraserMode === 'stroke';
          const applyErase = (pg: ScratchPageData): ScratchPageData => ({
            ...pg,
            strokes: useWholeStrokeErase
              ? eraseStrokesAtPoints(pg.strokes, finishedErase.points, eraserRadius).strokes
              : [...pg.strokes, finishedErase],
            components: pg.components.filter(
              (c) => !doesStrokeIntersectComponent(finishedErase.points, c, eraserRadius),
            ),
            wires: (pg.wires ?? []).filter(
              (w) => !doesStrokeIntersectWire(finishedErase.points, w, eraserRadius),
            ),
          });
          if (erasedSessionRef.current.snapshotTaken) {
            setPages((prev) => prev.map((pg, i) => (i === pIdx ? applyErase(pg) : pg)));
          } else {
            pushPageSnapshotFor(pIdx, applyErase);
          }
          erasedSessionRef.current.snapshotTaken = false;
          const lastPt = finishedErase.points[finishedErase.points.length - 1];
          const nextStrokeTool: Stroke['tool'] =
            tool === 'highlighter' ? 'highlighter' : 'pen';
          activeStrokeRef.current = {
            pageIdx: pIdx,
            stroke: {
              id: createStrokeId(),
              tool: nextStrokeTool,
              penStyle: nextStrokeTool === 'pen' ? penStyle : undefined,
              inkId: currentInk.id,
              color: currentInk.hex,
              width: strokeWidth,
              points: lastPt ? [lastPt] : [],
            },
          };
          liveDrawnIdxRef.current = 0;
          clearLiveCanvas(pIdx);
        }

        const backHudKind: HudKind =
          tool === 'wire'
            ? 'wire'
            : tool === 'highlighter'
              ? 'highlighter'
              : tool === 'select'
                ? 'select'
                : tool === 'text'
                  ? 'text'
                  : 'pen';
        const backHudLbl =
          tool === 'wire'
            ? 'Wire'
            : tool === 'highlighter'
              ? 'Highlight'
              : tool === 'select'
                ? 'Move'
                : tool === 'text'
                  ? 'Text'
                  : 'Pen';
        showToolHud(backHudKind, backHudLbl);
      }

      return holdActiveNow;
    },
    [
      prefs.emrPrimaryAction,
      prefs.emrSecondaryAction,
      executeEmrAction,
      eraserMode,
      pushPageSnapshotFor,
      tool,
      penStyle,
      currentInk,
      strokeWidth,
      clearLiveCanvas,
      showToolHud,
    ],
  );

  const visibleSnapNodes = useMemo(
    () =>
      activeToolkit === 'circuit' && (tool === 'wire' || draggingStamp || activeSnapIndicator)
        ? collectSnapTargets(currentPage, undefined, true)
        : [],
    [activeToolkit, tool, draggingStamp, activeSnapIndicator, currentPage],
  );

  const applyLiveEraseAtPoints = (
    pIdx: number,
    pts: StrokePoint[],
    radius: number,
    eraseWholeStrokes: boolean,
  ) => {
    const pg = pages[pIdx] ?? currentPage;
    const hitCompIds = new Set<string>();
    for (const comp of pg.components) {
      if (doesStrokeIntersectComponent(pts, comp, radius)) hitCompIds.add(comp.id);
    }
    const hitWireIds = new Set<string>();
    for (const w of pg.wires ?? []) {
      if (doesStrokeIntersectWire(pts, w, radius)) hitWireIds.add(w.id);
    }
    const strokeRes = eraseWholeStrokes
      ? eraseStrokesAtPoints(pg.strokes, pts, radius)
      : { strokes: pg.strokes, removedCount: 0 };

    if (hitCompIds.size === 0 && hitWireIds.size === 0 && strokeRes.removedCount === 0) return;

    if (!erasedSessionRef.current.snapshotTaken || erasedSessionRef.current.pageIdx !== pIdx) {
      erasedSessionRef.current = { pageIdx: pIdx, snapshotTaken: true };
      const snapshot = pg;
      setUndoStacks((prevUndo) =>
        prevUndo.map((u, i) => (i === pIdx ? [...u.slice(-39), snapshot] : u)),
      );
      setRedoStacks((prevRedo) => prevRedo.map((r, i) => (i === pIdx ? [] : r)));
    }

    setPages((prev) =>
      prev.map((pageItem, i) =>
        i === pIdx
          ? {
              ...pageItem,
              strokes: strokeRes.strokes,
              components: pageItem.components.filter((c) => !hitCompIds.has(c.id)),
              wires: (pageItem.wires ?? []).filter((w) => !hitWireIds.has(w.id)),
            }
          : pageItem,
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

  const toCanvasPointFromRect = (
    ev: PointerEvent,
    rect: DOMRect,
    z: number,
  ): StrokePoint => {
    const rawP = ev.pointerType === 'pen' && ev.pressure > 0 ? ev.pressure : 0.5;
    return {
      x: (ev.clientX - rect.left) / z,
      y: (ev.clientY - rect.top) / z,
      p: Math.max(0.12, Math.min(1, rawP)),
    };
  };

  // Capture phase on viewport: Pinch-zoom + 1-finger pan + EMR button hover/release detection
  const handleViewportPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'pen') {
      setStylusDetected(true);
      syncEmrButtonTransition(e, true);
    }
    if (e.pointerType !== 'touch') return;

    activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activeTouchesRef.current.size === 2) {
      const pts = Array.from(activeTouchesRef.current.values());
      const dist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      if (zoomAnimRafRef.current !== null) {
        window.cancelAnimationFrame(zoomAnimRafRef.current);
        zoomAnimRafRef.current = null;
      }
      pinchStateRef.current = {
        startDist: dist,
        lastMidX: midX,
        lastMidY: midY,
        startZoom: zoomRef.current,
        lastZoom: zoomRef.current,
      };
      oneFingerScrollRef.current = null;
      if (activeStrokeRef.current) {
        clearLiveCanvas(activeStrokeRef.current.pageIdx);
      }
      activeStrokeRef.current = null;
      activePointerIdRef.current = null;
      wireStartSnapRef.current = null;
      inlineWireActiveRef.current = false;
      setActiveWirePreview(null);
      setActiveSnapIndicator(null);
      clearTimers();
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
    if (e.pointerType === 'pen') {
      syncEmrButtonTransition(e, false);
    }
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
      const nextZoom = Math.max(0.5, Math.min(2.5, ps.startZoom * ratio));
      const vp = viewportRef.current;
      if (vp) {
        pendingZoomAnchorRef.current = {
          prevZoom: ps.lastZoom,
          nextZoom,
          vpClientX: midX,
          vpClientY: midY,
          scrollXBefore: vp.scrollLeft - (midX - ps.lastMidX),
          scrollYBefore: vp.scrollTop - (midY - ps.lastMidY),
        };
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
    if (e.pointerType === 'pen') {
      emrPrevPrimaryRef.current = false;
      emrPrevSecondaryRef.current = false;
      if (emrHoldActiveRef.current) {
        emrHoldActiveRef.current = false;
        setEmrActive(false);
        const backKind: HudKind =
          tool === 'wire' ? 'wire' : tool === 'highlighter' ? 'highlighter' : tool === 'select' ? 'select' : 'pen';
        const backLbl =
          tool === 'wire' ? 'Wire' : tool === 'highlighter' ? 'Highlight' : tool === 'select' ? 'Move' : 'Pen';
        showToolHud(backKind, backLbl);
      }
    }
    if (e.pointerType !== 'touch') return;
    activeTouchesRef.current.delete(e.pointerId);

    if (activeTouchesRef.current.size < 2 && pinchStateRef.current) {
      const ps = pinchStateRef.current;
      pinchStateRef.current = null;
      // Smoothly snap zoom to nearest 10% increment around last pinch midpoint
      animateZoomTo(snapZoom10(zoomRef.current), { x: ps.lastMidX, y: ps.lastMidY });
    }

    if (oneFingerScrollRef.current && oneFingerScrollRef.current.pointerId === e.pointerId) {
      const totalDx = e.clientX - oneFingerScrollRef.current.startX;
      const totalDy = e.clientY - oneFingerScrollRef.current.startY;
      // In 3D flip mode only, horizontal/vertical swipe turns pages
      if (scrollMode === 'paged' && pagedStyle === 'flip' && pages.length > 1) {
        if (
          scrollDirection === 'horizontal' &&
          Math.abs(totalDx) > 72 &&
          Math.abs(totalDx) > Math.abs(totalDy) * 1.4
        ) {
          if (totalDx < 0 && pageIdx < pages.length - 1) goToPage(pageIdx + 1);
          else if (totalDx > 0 && pageIdx > 0) goToPage(pageIdx - 1);
        } else if (
          scrollDirection === 'vertical' &&
          Math.abs(totalDy) > 72 &&
          Math.abs(totalDy) > Math.abs(totalDx) * 1.4 &&
          zoomRef.current <= 1.05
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
      const focal = { x: e.clientX, y: e.clientY };
      if (Math.abs(e.deltaY) < 36) {
        // Trackpad smooth pinch-wheel -> continuous glide + 10% snap after idle
        const deltaFactor = 1 - e.deltaY * 0.004;
        const nextContinuous = Math.max(0.5, Math.min(2.5, zoomRef.current * deltaFactor));
        applyZoomImmediate(nextContinuous, focal);
        if (wheelSnapTimerRef.current !== null) window.clearTimeout(wheelSnapTimerRef.current);
        wheelSnapTimerRef.current = window.setTimeout(() => {
          wheelSnapTimerRef.current = null;
          animateZoomTo(snapZoom10(zoomRef.current), focal);
        }, 150);
      } else {
        const stepDir = e.deltaY < 0 ? 0.1 : -0.1;
        animateZoomTo(snapZoom10(zoomRef.current + stepDir), focal);
      }
      return;
    }

    const vp = viewportRef.current;
    if (
      scrollMode === 'paged' &&
      pagedStyle === 'flip' &&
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

    if (
      ((scrollMode === 'infinite' && scrollDirection === 'horizontal') ||
        (scrollMode === 'paged' && pagedStyle === 'scroll' && scrollDirection === 'horizontal')) &&
      !e.shiftKey &&
      Math.abs(e.deltaY) > Math.abs(e.deltaX)
    ) {
      if (vp) vp.scrollLeft += e.deltaY;
    }
  };

  const rotateCompOnPage = (pIdx: number, compId: string) => {
    pushPageSnapshotFor(pIdx, (pg) => ({
      ...pg,
      components: pg.components.map((c) =>
        c.id === compId
          ? { ...c, rotation: (((c.rotation + 90) % 360) as 0 | 90 | 180 | 270) }
          : c,
      ),
    }));
    showToolHud('rotate', 'Rotate 90°');
  };

  const checkDoubleTapBlankToPen = (pIdx: number, clientX: number, clientY: number): boolean => {
    if ((tool !== 'select' && tool !== 'wire') || prefs.doubleTapBlankToPen === false) {
      lastBlankTapRef.current = null;
      return false;
    }
    const now = Date.now();
    const prev = lastBlankTapRef.current;
    if (
      prev &&
      prev.pageIdx === pIdx &&
      now - prev.time <= 340 &&
      Math.hypot(clientX - prev.x, clientY - prev.y) <= 28
    ) {
      lastBlankTapRef.current = null;
      wireStartSnapRef.current = null;
      inlineWireActiveRef.current = false;
      rawWirePointsRef.current = [];
      setActiveWirePreview(null);
      setActiveSnapIndicator(null);
      setTool('pen');
      showToolHud('pen', 'Pen');
      return true;
    }
    lastBlankTapRef.current = { time: now, x: clientX, y: clientY, pageIdx: pIdx };
    return false;
  };

  const scheduleShapeHoldRecognition = (pIdx: number, cx: number, cy: number) => {
    if (prefs.holdToStraightenShapes === false) return;
    if (shapeSnappedRef.current || inlineWireActiveRef.current) return;
    if (shapeHoldAnchorRef.current) {
      const moved = Math.hypot(cx - shapeHoldAnchorRef.current.x, cy - shapeHoldAnchorRef.current.y);
      if (moved <= 5 && shapeHoldTimerRef.current !== null) {
        return; // still holding steady!
      }
    }
    shapeHoldAnchorRef.current = { x: cx, y: cy };
    if (shapeHoldTimerRef.current !== null) window.clearTimeout(shapeHoldTimerRef.current);
    shapeHoldTimerRef.current = window.setTimeout(() => {
      shapeHoldTimerRef.current = null;
      const active = activeStrokeRef.current;
      if (!active || active.pageIdx !== pIdx || active.stroke.tool !== 'pen') return;
      const result = recognizeAndStraightenStroke(active.stroke.points);
      if (!result) return;
      shapeSnappedRef.current = true;
      active.stroke.points = result.points;
      redrawFullLiveCanvas(pIdx, active.stroke);
      showToolHud('shape', result.label);
    }, 460);
  };

  const handleCanvasPointerDown = (pIdx: number, e: React.PointerEvent<HTMLCanvasElement>) => {
    setPageIdx(pIdx);
    focusScratchpadSurface();
    if (e.pointerType === 'pen') setStylusDetected(true);
    if (e.pointerType === 'touch' && (activeTouchesRef.current.size >= 2 || stylusDetected || penOnly)) {
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const hardwareErasing = syncEmrButtonTransition(e, true) || emrHoldActiveRef.current;

    if (tool === 'select' && !hardwareErasing) {
      clearAllSelections();
      checkDoubleTapBlankToPen(pIdx, e.clientX, e.clientY);
      return;
    }

    e.preventDefault();
    const els = pageElementsRef.current.get(pIdx);
    const canvas = els?.committedCanvas ?? e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    activeStageRectRef.current = rect;
    const dim = pageDims[pIdx] ?? { logicalW: 768, logicalH: 720 };
    activeLogicalDimRef.current = { w: dim.logicalW, h: dim.logicalH };

    const pg = pages[pIdx] ?? currentPage;
    const pt = toCanvasPointFromRect(e.nativeEvent, rect, zoomRef.current);

    if (tool === 'text' && !hardwareErasing) {
      const boxW = Math.min(280, Math.max(140, dim.logicalW - 48));
      const clampedX = Math.max(24, Math.min(dim.logicalW - boxW - 24, pt.x));
      const clampedY = Math.max(24, Math.min(dim.logicalH - 64, pt.y));
      const newTb: ScratchTextBox = {
        id: `tb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        x: Math.round(clampedX),
        y: Math.round(clampedY),
        width: boxW,
        text: '',
        fontSize: 16,
        bold: false,
        italic: false,
        align: 'left',
        inkId: currentInk.id,
        color: currentInk.hex,
        style: 'plain',
      };
      pushPageSnapshotFor(pIdx, (pageItem) => ({
        ...pageItem,
        textBoxes: [...(pageItem.textBoxes ?? []), newTb],
      }));
      clearAllSelections();
      setSelectedTextBoxId(newTb.id);
      setEditingTextBoxId(newTb.id);
      return;
    }

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    activePointerIdRef.current = e.pointerId;

    const isWireMode = activeToolkit === 'circuit' && tool === 'wire' && !hardwareErasing;
    const isEraseMode = hardwareErasing || tool === 'eraser';
    const useStrokeErase = eraserMode === 'stroke';

    positionEraserCursor(pIdx, pt.x, pt.y, isEraseMode);

    // Double-tap a component in pen/wire mode rotates it 90 degrees cleanly!
    const hitComp = findComponentAtPoint(pt, pg.components, 8);
    if (hitComp && !isEraseMode && prefs.doubleTapComponentRotate !== false) {
      const now = Date.now();
      const prevTap = lastCompTapRef.current;
      if (
        prevTap &&
        prevTap.compId === hitComp.id &&
        prevTap.pageIdx === pIdx &&
        now - prevTap.time <= 360
      ) {
        lastCompTapRef.current = null;
        clearTimers();
        activePointerIdRef.current = null;
        activeStrokeRef.current = null;
        wireStartSnapRef.current = null;
        inlineWireActiveRef.current = false;
        setActiveWirePreview(null);
        clearLiveCanvas(pIdx);
        rotateCompOnPage(pIdx, hitComp.id);
        return;
      }
      lastCompTapRef.current = {
        compId: hitComp.id,
        pageIdx: pIdx,
        time: now,
        x: e.clientX,
        y: e.clientY,
      };
    }

    if (isWireMode) {
      // Check double-tap on blank space in Wire mode -> switch back to Pen
      const targets = collectSnapTargets(pg, undefined, true);
      const nearest = findNearestSnapPoint(pt, targets, 18);
      if (!hitComp && !nearest && checkDoubleTapBlankToPen(pIdx, e.clientX, e.clientY)) {
        activePointerIdRef.current = null;
        return;
      }
      const startPt = nearest ?? { x: snapToGrid(pt.x), y: snapToGrid(pt.y) };
      wireStartSnapRef.current = { pageIdx: pIdx, pt: startPt, snapped: Boolean(nearest) };
      inlineWireActiveRef.current = false;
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
      erasedSessionRef.current = { pageIdx: pIdx, snapshotTaken: false };
      const eraserRadius = Math.max(12, strokeWidth * 2.2);
      applyLiveEraseAtPoints(pIdx, [pt], eraserRadius, useStrokeErase);
    } else {
      clearTimers();

      // Hold pen on a terminal/wire node -> start drawing wire seamlessly! (Circuit toolkit only)
      if (activeToolkit === 'circuit' && tool === 'pen' && prefs.holdNodeToWire !== false) {
        const nodeTargets = collectSnapTargets(pg, undefined, false);
        const nearNode = findNearestSnapPoint(pt, nodeTargets, 14);
        if (nearNode) {
          nodeHoldAnchorRef.current = { x: e.clientX, y: e.clientY };
          nodeHoldTimerRef.current = window.setTimeout(() => {
            nodeHoldTimerRef.current = null;
            const active = activeStrokeRef.current;
            if (!active || active.pageIdx !== pIdx) return;
            activeStrokeRef.current = null;
            clearLiveCanvas(pIdx);
            inlineWireActiveRef.current = true;
            wireStartSnapRef.current = { pageIdx: pIdx, pt: nearNode, snapped: true };
            rawWirePointsRef.current = [nearNode];
            setTool('wire');
            showToolHud('wire', 'Wire');
            setActiveWirePreview({
              points: [nearNode],
              startPt: nearNode,
              endPt: nearNode,
              startSnapped: true,
              endSnapped: false,
            });
            setActiveSnapIndicator(nearNode);
          }, 350);
        }
      }
    }

    shapeSnappedRef.current = false;
    const effectiveTool: Stroke['tool'] = isEraseMode
      ? 'eraser'
      : tool === 'highlighter'
        ? 'highlighter'
        : 'pen';

    const newStroke: Stroke = {
      id: createStrokeId(),
      tool: effectiveTool,
      penStyle: effectiveTool === 'pen' ? penStyle : undefined,
      inkId: currentInk.id,
      color: currentInk.hex,
      width: strokeWidth,
      points: [pt],
    };
    activeStrokeRef.current = { pageIdx: pIdx, stroke: newStroke };
    liveDrawnIdxRef.current = 0;

    if (els?.liveCanvas) {
      const ctx = els.liveCanvas.getContext('2d');
      if (ctx) {
        const maxDim = Math.max(dim.logicalW, dim.logicalH, 1);
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5, 4096 / maxDim);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawIncrementalPenSegment(ctx, newStroke, 0, tone);
        liveDrawnIdxRef.current = 1;
      }
    }

    if (effectiveTool === 'pen' && !inlineWireActiveRef.current) {
      scheduleShapeHoldRecognition(pIdx, e.clientX, e.clientY);
    }
  };

  const handleCanvasPointerMove = (pIdx: number, e: React.PointerEvent<HTMLCanvasElement>) => {
    const hardwareErasing =
      (e.pointerType === 'pen' ? syncEmrButtonTransition(e, false) : false) ||
      emrHoldActiveRef.current;

    const els = pageElementsRef.current.get(pIdx);
    const canvas = els?.committedCanvas ?? e.currentTarget;
    const rect =
      activePointerIdRef.current === e.pointerId && activeStageRectRef.current
        ? activeStageRectRef.current
        : canvas.getBoundingClientRect();

    const z = zoomRef.current;
    const x = (e.clientX - rect.left) / z;
    const y = (e.clientY - rect.top) / z;
    const showErasing = hardwareErasing || tool === 'eraser';
    positionEraserCursor(pIdx, x, y, showErasing);

    const pg = pages[pIdx] ?? currentPage;

    if (
      activeToolkit === 'circuit' &&
      tool === 'wire' &&
      !hardwareErasing &&
      activePointerIdRef.current === null
    ) {
      const targets = collectSnapTargets(pg, undefined, true);
      setActiveSnapIndicator(findNearestSnapPoint({ x, y }, targets, 18));
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    if (e.pointerType === 'touch' && (activeTouchesRef.current.size >= 2 || stylusDetected || penOnly)) {
      return;
    }
    e.preventDefault();

    if (
      nodeHoldAnchorRef.current &&
      Math.hypot(e.clientX - nodeHoldAnchorRef.current.x, e.clientY - nodeHoldAnchorRef.current.y) > 7
    ) {
      if (nodeHoldTimerRef.current !== null) {
        window.clearTimeout(nodeHoldTimerRef.current);
        nodeHoldTimerRef.current = null;
      }
      nodeHoldAnchorRef.current = null;
    }

    if (scrollMode === 'infinite') {
      const dim = activeLogicalDimRef.current;
      if (scrollDirection === 'vertical' && y > dim.h - 140) {
        setInfiniteExtraY((ext) => ext + 480);
      } else if (scrollDirection === 'horizontal' && x > dim.w - 140) {
        setInfiniteExtraX((ext) => ext + 640);
      }
    }

    // Wire routing (either Wire tool or Hold-on-Node transitioned inline wire)
    if (
      activeToolkit === 'circuit' &&
      ((tool === 'wire' && !hardwareErasing) || inlineWireActiveRef.current) &&
      wireStartSnapRef.current &&
      wireStartSnapRef.current.pageIdx === pIdx
    ) {
      const rawPts = rawWirePointsRef.current;
      const last = rawPts[rawPts.length - 1];
      if (!last || Math.hypot(x - last.x, y - last.y) >= 2) {
        rawPts.push({ x, y });
      }
      const targets = collectSnapTargets(pg, undefined, true);
      const nearestEnd = findNearestSnapPoint({ x, y }, targets, 18);
      const endPt = nearestEnd ?? { x: snapToGrid(x), y: snapToGrid(y) };
      const routed = routeOrthogonalWire(
        rawPts,
        wireStartSnapRef.current.pt,
        endPt,
        pg.components,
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

    const active = activeStrokeRef.current;
    if (!active || active.pageIdx !== pIdx) return;

    // If shape already snapped while finger held down, don't smudge with trailing jitter
    if (shapeSnappedRef.current) return;

    const coalesced = e.nativeEvent.getCoalescedEvents?.();
    const events = coalesced && coalesced.length > 0 ? coalesced : [e.nativeEvent];

    const pts = active.stroke.points;
    for (const ev of events) {
      const nextPt = toCanvasPointFromRect(ev, rect, z);
      const prev = pts[pts.length - 1];
      if (!prev || Math.hypot(nextPt.x - prev.x, nextPt.y - prev.y) >= 0.9) {
        pts.push(nextPt);
      }
    }

    if (showErasing) {
      const eraserRadius = Math.max(12, strokeWidth * 2.2);
      applyLiveEraseAtPoints(pIdx, pts.slice(-4), eraserRadius, eraserMode === 'stroke');
    }

    if (active.stroke.tool === 'pen') {
      scheduleShapeHoldRecognition(pIdx, e.clientX, e.clientY);
    }

    // Schedule O(1) incremental live stroke render on next animation frame
    if (drawRafRef.current === null) {
      drawRafRef.current = window.requestAnimationFrame(() => {
        drawRafRef.current = null;
        const cur = activeStrokeRef.current;
        if (!cur) return;
        const curEls = pageElementsRef.current.get(cur.pageIdx);
        const live = curEls?.liveCanvas;
        if (!live) return;
        const ctx = live.getContext('2d');
        if (!ctx) return;
        const dim = activeLogicalDimRef.current;
        const maxDim = Math.max(dim.w, dim.h, 1);
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5, 4096 / maxDim);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (cur.stroke.tool === 'highlighter') {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, live.width, live.height);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawSmoothStroke(ctx, cur.stroke, tone);
        } else {
          const fromIdx = liveDrawnIdxRef.current;
          if (cur.stroke.points.length > fromIdx) {
            drawIncrementalPenSegment(ctx, cur.stroke, fromIdx, tone);
            liveDrawnIdxRef.current = cur.stroke.points.length;
          }
        }
      });
    }
  };

  const commitActiveStroke = (pIdx: number, e: React.PointerEvent<HTMLCanvasElement>) => {
    clearTimers();
    if (drawRafRef.current !== null) {
      window.cancelAnimationFrame(drawRafRef.current);
      drawRafRef.current = null;
    }

    const hardwareErasing =
      (e.pointerType === 'pen' ? syncEmrButtonTransition(e, false) : false) ||
      emrHoldActiveRef.current;
    if (e.pointerType === 'pen' && e.type === 'pointerup') {
      emrHoldActiveRef.current = false;
      emrPrevPrimaryRef.current = false;
      emrPrevSecondaryRef.current = false;
      setEmrActive(false);
    }

    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    activeStageRectRef.current = null;
    try {
      const els = pageElementsRef.current.get(pIdx);
      if (els?.committedCanvas?.hasPointerCapture(e.pointerId)) {
        els.committedCanvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const pg = pages[pIdx] ?? currentPage;

    if (
      activeToolkit === 'circuit' &&
      ((tool === 'wire' && !hardwareErasing) || inlineWireActiveRef.current) &&
      wireStartSnapRef.current &&
      wireStartSnapRef.current.pageIdx === pIdx
    ) {
      const els = pageElementsRef.current.get(pIdx);
      const rect = els?.committedCanvas?.getBoundingClientRect();
      const z = zoomRef.current;
      const rawX = rect ? (e.clientX - rect.left) / z : wireStartSnapRef.current.pt.x;
      const rawY = rect ? (e.clientY - rect.top) / z : wireStartSnapRef.current.pt.y;
      const targets = collectSnapTargets(pg, undefined, true);
      const nearestEnd = findNearestSnapPoint({ x: rawX, y: rawY }, targets, 18);
      const endPt = nearestEnd ?? { x: snapToGrid(rawX), y: snapToGrid(rawY) };
      const routed = routeOrthogonalWire(
        rawWirePointsRef.current,
        wireStartSnapRef.current.pt,
        endPt,
        pg.components,
      );
      wireStartSnapRef.current = null;
      inlineWireActiveRef.current = false;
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
        pushPageSnapshotFor(pIdx, (pageItem) => {
          const withWire: ScratchPageData = {
            ...pageItem,
            wires: [...(pageItem.wires ?? []), newWire],
          };
          return resolveLabelsAfterWireAdded(withWire, newWire);
        });
      }
      return;
    }

    const active = activeStrokeRef.current;
    activeStrokeRef.current = null;
    shapeSnappedRef.current = false;
    clearLiveCanvas(pIdx);
    if (!active || active.pageIdx !== pIdx || active.stroke.points.length === 0) return;

    const stroke = active.stroke;
    if (stroke.tool === 'eraser') {
      const eraserRadius = Math.max(12, stroke.width * 2.2);
      const useWholeStrokeErase = eraserMode === 'stroke';
      const alreadySnapshotted =
        erasedSessionRef.current.snapshotTaken && erasedSessionRef.current.pageIdx === pIdx;
      erasedSessionRef.current.snapshotTaken = false;
      if (useWholeStrokeErase) {
        applyLiveEraseAtPoints(pIdx, stroke.points, eraserRadius, true);
        erasedSessionRef.current.snapshotTaken = false;
        return;
      }
      const applyErase = (pageItem: ScratchPageData): ScratchPageData => ({
        ...pageItem,
        strokes: [...pageItem.strokes, stroke],
        components: pageItem.components.filter(
          (c) => !doesStrokeIntersectComponent(stroke.points, c, eraserRadius),
        ),
        wires: (pageItem.wires ?? []).filter(
          (w) => !doesStrokeIntersectWire(stroke.points, w, eraserRadius),
        ),
      });
      if (alreadySnapshotted) {
        setPages((prev) => prev.map((pageItem, i) => (i === pIdx ? applyErase(pageItem) : pageItem)));
      } else {
        pushPageSnapshotFor(pIdx, applyErase);
      }
      return;
    }

    // Pen auto-routing when drawing between two component/wire nodes (Circuit toolkit only)
    if (
      activeToolkit === 'circuit' &&
      stroke.tool === 'pen' &&
      stroke.points.length >= 2 &&
      (pg.components.length > 0 || (pg.wires ?? []).length > 0)
    ) {
      const nodeTargets = collectSnapTargets(pg, undefined, false);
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
          const routed = routeOrthogonalWire(stroke.points, startNode, endNode, pg.components);
          if (routed.length >= 2) {
            const autoWire: ScratchWire = {
              id: `wire-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              points: routed,
              inkId: stroke.inkId,
              color: stroke.color,
            };
            pushPageSnapshotFor(pIdx, (pageItem) => {
              const withWire: ScratchPageData = {
                ...pageItem,
                wires: [...(pageItem.wires ?? []), autoWire],
              };
              return resolveLabelsAfterWireAdded(withWire, autoWire);
            });
            return;
          }
        }
      }
    }

    pushPageSnapshotFor(pIdx, (pageItem) => ({
      ...pageItem,
      strokes: [...pageItem.strokes, stroke],
    }));
  };

  const handleClearPage = () => {
    if (
      currentPage.strokes.length === 0 &&
      currentPage.components.length === 0 &&
      currentWires.length === 0 &&
      (currentPage.textBoxes?.length ?? 0) === 0 &&
      (currentPage.images?.length ?? 0) === 0
    ) {
      return;
    }
    pushPageSnapshot(() => ({ strokes: [], components: [], wires: [], textBoxes: [], images: [] }));
    clearAllSelections();
    setOpenMenu(null);
  };

  const handleAddPage = () => {
    const newIdx = pages.length;
    setPages((prev) => [...prev, { strokes: [], components: [], wires: [], textBoxes: [], images: [] }]);
    setUndoStacks((prev) => [...prev, []]);
    setRedoStacks((prev) => [...prev, []]);
    setPageIdx(newIdx);
    setOpenMenu(null);
    window.requestAnimationFrame(() => {
      const els = pageElementsRef.current.get(newIdx);
      if (els?.sheetEl && scrollMode === 'paged' && pagedStyle === 'scroll') {
        programmaticScrollUntilRef.current = Date.now() + 450;
        els.sheetEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      }
    });
  };

  const handleDuplicatePage = () => {
    const clone: ScratchPageData = {
      strokes: currentPage.strokes.map((s) => ({
        ...s,
        id: createStrokeId(),
        points: s.points.map((pt) => ({ ...pt })),
      })),
      components: currentPage.components.map((c, idx) => ({
        ...c,
        id: `cmp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
      wires: currentWires.map((w, idx) => ({
        ...w,
        id: `wire-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        points: w.points.map((pt) => ({ ...pt })),
      })),
      textBoxes: (currentPage.textBoxes ?? []).map((tb, idx) => ({
        ...tb,
        id: `tb-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
      images: (currentPage.images ?? []).map((im, idx) => ({
        ...im,
        id: `img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      })),
    };
    const insertIdx = pageIdx + 1;
    setPages((prev) => [...prev.slice(0, insertIdx), clone, ...prev.slice(insertIdx)]);
    setUndoStacks((prev) => [...prev.slice(0, insertIdx), [], ...prev.slice(insertIdx)]);
    setRedoStacks((prev) => [...prev.slice(0, insertIdx), [], ...prev.slice(insertIdx)]);
    setPageIdx(insertIdx);
    clearAllSelections();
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
    clearAllSelections();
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
    const dim = pageDims[pageIdx] ?? { logicalW: 768, logicalH: 720 };
    const imported = convertNetlistToScratchPage(activeNetlist, dim.logicalW, dim.logicalH);
    const isEmptyCurrent =
      currentPage.strokes.length === 0 &&
      currentPage.components.length === 0 &&
      currentWires.length === 0 &&
      (currentPage.textBoxes?.length ?? 0) === 0 &&
      (currentPage.images?.length ?? 0) === 0;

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

    if ((padTitle === 'Workshop Notes' || padTitle === 'Untitled Note') && activeNetlist.title.trim()) {
      const cleanTitle = activeNetlist.title.trim();
      setPadTitle(cleanTitle.length > 36 ? `${cleanTitle.slice(0, 35)}…` : cleanTitle);
    }
    clearAllSelections();
    setTool('select');
    setOpenMenu(null);
  };

  // Dragging stamp/template from palette onto any visible page
  const handleStartStampDrag = (kind: ScratchStampKind, e: React.PointerEvent) => {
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

    const findTargetPageDrop = (cx: number, cy: number) => {
      const vpRect = viewportRef.current?.getBoundingClientRect();
      if (!vpRect || cx < vpRect.left || cx > vpRect.right || cy < vpRect.top || cy > vpRect.bottom) {
        return { pIdx: null as number | null, canvasX: null, canvasY: null, snappedPoint: null as WirePoint | null };
      }

      const candidateIndices =
        scrollMode === 'paged' && pagedStyle === 'scroll'
          ? pages.map((_, i) => i)
          : [pageIdx];

      for (const idx of candidateIndices) {
        const els = pageElementsRef.current.get(idx);
        const stageRect = els?.stageEl?.getBoundingClientRect();
        if (!stageRect) continue;
        if (cx >= stageRect.left && cx <= stageRect.right && cy >= stageRect.top && cy <= stageRect.bottom) {
          const z = zoomRef.current;
          const rawX = (cx - stageRect.left) / z;
          const rawY = (cy - stageRect.top) / z;
          const pg = pages[idx] ?? currentPage;
          const snapTargets = collectSnapTargets(pg, undefined, true);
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
            pIdx: idx,
            canvasX: snapped.x,
            canvasY: snapped.y,
            snappedPoint: snapped.snappedPoint,
          };
        }
      }
      return { pIdx: null as number | null, canvasX: null, canvasY: null, snappedPoint: null as WirePoint | null };
    };

    const meta = ALL_SCRATCH_STAMP_META.find((m) => m.kind === kind)!;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 5) moved = true;
      const pos = findTargetPageDrop(ev.clientX, ev.clientY);
      if (pos.pIdx !== null && pos.pIdx !== pageIdx) {
        setPageIdx(pos.pIdx);
      }
      setActiveSnapIndicator(pos.snappedPoint);
      setDraggingStamp({
        kind,
        clientX: ev.clientX,
        clientY: ev.clientY,
        targetPageIdx: pos.pIdx,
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
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
      setDraggingStamp(null);
      setActiveSnapIndicator(null);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();

      const pos = findTargetPageDrop(ev.clientX, ev.clientY);
      let destIdx = pos.pIdx ?? pageIdx;
      let finalX = pos.canvasX;
      let finalY = pos.canvasY;

      if (!moved && viewportRef.current) {
        destIdx = pageIdx;
        const dim = pageDims[destIdx] ?? { logicalW: 768, logicalH: 720 };
        const centerX = dim.logicalW / 2;
        const centerY = dim.logicalH / 2;
        const pg = pages[destIdx] ?? currentPage;
        const offset = (pg.components.length % 5) * GRID_SIZE - GRID_SIZE * 2;
        finalX = snapToGrid(Math.max(48, centerX + offset));
        finalY = snapToGrid(
          Math.max(48, centerY + ((pg.components.length % 3) - 1) * GRID_SIZE),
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
        setPageIdx(destIdx);
        pushPageSnapshotFor(destIdx, (pg) => {
          const withComp: ScratchPageData = {
            ...pg,
            components: [...pg.components, newComp],
          };
          return isTemplateStampKind(newComp.kind)
            ? withComp
            : resolveConnectedCircuitLabels(withComp, [newComp.id]);
        });
        clearAllSelections();
        setSelectedCompId(newComp.id);
        setTool('select');
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Translating an already-selected unified group (components, wires, strokes, textBoxes, images)
  const handleStartGroupMove = (
    pIdx: number,
    group: CircuitGroupSelection,
    e: React.PointerEvent,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    focusScratchpadSurface();
    setPageIdx(pIdx);

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initialSnapshot = pages[pIdx] ?? currentPage;
    let didPushSnapshot = false;
    const hasCircuitItems = group.compIds.length > 0 || group.wireIds.length > 0;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const z = zoomRef.current;
      const dx = (ev.clientX - startClientX) / z;
      const dy = (ev.clientY - startClientY) / z;
      if (!didPushSnapshot && Math.hypot(dx, dy) < 2) return;

      const snappedDx = prefs.snapToGrid && hasCircuitItems ? snapToGrid(dx) : Math.round(dx);
      const snappedDy = prefs.snapToGrid && hasCircuitItems ? snapToGrid(dy) : Math.round(dy);

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pIdx ? [] : rd)));
      }

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pIdx
            ? translateCircuitGroup(
                initialSnapshot,
                group.compIds,
                group.wireIds,
                snappedDx,
                snappedDy,
                group.strokeIds ?? [],
                group.textBoxIds ?? [],
                group.imageIds ?? [],
              )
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
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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

  // Corner resize for selected group (grid-snapped for pure circuit groups, smooth for ink/text/image)
  const handleGroupResizeStart = (
    pIdx: number,
    corner: 'nw' | 'ne' | 'sw' | 'se',
    group: CircuitGroupSelection,
    bounds: GroupBounds,
    e: React.PointerEvent,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    focusScratchpadSurface();
    setPageIdx(pIdx);

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const initialSnapshot = pages[pIdx] ?? currentPage;
    let didPushSnapshot = false;
    const minSpan = GRID_SIZE * 2;
    const snapCoords =
      (group.strokeIds?.length ?? 0) === 0 &&
      (group.textBoxIds?.length ?? 0) === 0 &&
      (group.imageIds?.length ?? 0) === 0;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const z = zoomRef.current;
      const dx = (ev.clientX - startClientX) / z;
      const dy = (ev.clientY - startClientY) / z;
      if (!didPushSnapshot && Math.hypot(dx, dy) < 2) return;

      let minX = bounds.minX;
      let maxX = bounds.maxX;
      let minY = bounds.minY;
      let maxY = bounds.maxY;

      const snapFn = snapCoords ? snapToGrid : (v: number) => Math.round(v);

      if (corner === 'nw' || corner === 'sw') {
        minX = snapFn(Math.min(bounds.maxX - minSpan, bounds.minX + dx));
      } else {
        maxX = snapFn(Math.max(bounds.minX + minSpan, bounds.maxX + dx));
      }
      if (corner === 'nw' || corner === 'ne') {
        minY = snapFn(Math.min(bounds.maxY - minSpan, bounds.minY + dy));
      } else {
        maxY = snapFn(Math.max(bounds.minY + minSpan, bounds.maxY + dy));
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
          prevUndo.map((u, i) => (i === pIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pIdx ? [] : rd)));
      }

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pIdx
            ? resizeCircuitGroup(
                initialSnapshot,
                group.compIds,
                group.wireIds,
                bounds,
                toBounds,
                snapCoords,
                group.strokeIds ?? [],
                group.textBoxIds ?? [],
                group.imageIds ?? [],
              )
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
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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

  // Dragging component (double-tap rotates 90°, 420ms hold selects connected circuit group!)
  const handleStartComponentMove = (
    pIdx: number,
    comp: PlacedComponent,
    e: React.PointerEvent,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    focusScratchpadSurface();
    setPageIdx(pIdx);

    const hardwareErasing = syncEmrButtonTransition(e, true) || emrHoldActiveRef.current;
    if (hardwareErasing) {
      pushPageSnapshotFor(pIdx, (pg) => ({
        ...pg,
        components: pg.components.filter((c) => c.id !== comp.id),
      }));
      setSelectedCompId(null);
      setSelectedGroup(null);
      return;
    }

    // Double-tap component to rotate +90°
    if (prefs.doubleTapComponentRotate !== false) {
      const now = Date.now();
      const prevTap = lastCompTapRef.current;
      if (
        prevTap &&
        prevTap.compId === comp.id &&
        prevTap.pageIdx === pIdx &&
        now - prevTap.time <= 360
      ) {
        lastCompTapRef.current = null;
        rotateCompOnPage(pIdx, comp.id);
        setSelectedCompId(comp.id);
        return;
      }
      lastCompTapRef.current = {
        compId: comp.id,
        pageIdx: pIdx,
        time: now,
        x: e.clientX,
        y: e.clientY,
      };
    }

    if (
      pIdx === pageIdx &&
      selectedGroup &&
      selectedGroup.compIds.includes(comp.id)
    ) {
      handleStartGroupMove(pIdx, selectedGroup, e);
      return;
    }

    clearAllSelections();
    setSelectedCompId(comp.id);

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
    const initialSnapshot = pages[pIdx] ?? currentPage;
    let didPushSnapshot = false;
    let movedSingleComp = false;
    let groupActive: CircuitGroupSelection | null = null;
    const snapTargets = collectSnapTargets(initialSnapshot, comp.id, true);
    const dim = pageDims[pIdx] ?? { logicalW: 768, logicalH: 720 };
    let latestSinglePage = initialSnapshot;

    const holdTimer =
      activeToolkit === 'circuit' && !isTemplateStampKind(comp.kind)
        ? window.setTimeout(() => {
            import('../../engine/scratchpadStore').then(({ findConnectedCircuitGroup }) => {
              const grp = findConnectedCircuitGroup(comp.id, initialSnapshot);
              if (grp) {
                groupActive = grp;
                clearAllSelections();
                setSelectedGroup(grp);
                showNotice(
                  `Connected circuit selected (${grp.compIds.length} parts, ${grp.wireIds.length} wires)`,
                );
              }
            });
          }, 420)
        : null;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const rawDist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY);
      if (!didPushSnapshot && rawDist < 4) return;
      if (holdTimer !== null) window.clearTimeout(holdTimer);

      const z = zoomRef.current;
      const dx = (ev.clientX - startClientX) / z;
      const dy = (ev.clientY - startClientY) / z;

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pIdx ? [] : rd)));
      }

      if (groupActive) {
        const snappedDx = prefs.snapToGrid ? snapToGrid(dx) : Math.round(dx);
        const snappedDy = prefs.snapToGrid ? snapToGrid(dy) : Math.round(dy);
        const g = groupActive;
        setPages((prev) =>
          prev.map((pg, idx) =>
            idx === pIdx
              ? translateCircuitGroup(
                  initialSnapshot,
                  g.compIds,
                  g.wireIds,
                  snappedDx,
                  snappedDy,
                  g.strokeIds ?? [],
                  g.textBoxIds ?? [],
                  g.imageIds ?? [],
                )
              : pg,
          ),
        );
        return;
      }

      movedSingleComp = true;
      const rawX = origX + dx;
      const rawY = origY + dy;
      const clampedX = Math.max(GRID_SIZE, Math.min(dim.logicalW - GRID_SIZE, rawX));
      const clampedY = Math.max(GRID_SIZE, Math.min(dim.logicalH - GRID_SIZE, rawY));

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

      latestSinglePage = {
        ...initialSnapshot,
        components: initialSnapshot.components.map((c) =>
          c.id === comp.id ? { ...c, x: snapped.x, y: snapped.y } : c,
        ),
      };

      setPages((prev) => prev.map((pg, idx) => (idx === pIdx ? latestSinglePage : pg)));
    };

    const cleanup = () => {
      if (holdTimer !== null) window.clearTimeout(holdTimer);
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
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
      setActiveSnapIndicator(null);
    };

    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
      if (
        movedSingleComp &&
        !groupActive &&
        activeToolkit === 'circuit' &&
        !isTemplateStampKind(comp.kind)
      ) {
        const relabeled = resolveConnectedCircuitLabels(latestSinglePage, [comp.id]);
        if (relabeled !== latestSinglePage) {
          setPages((prev) => prev.map((pg, idx) => (idx === pIdx ? relabeled : pg)));
        }
      }
    };

    dragCleanupRef.current?.();
    dragCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  // Dragging & editing text boxes
  const handleStartTextBoxMove = (
    pIdx: number,
    tb: ScratchTextBox,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (editingTextBoxId === tb.id) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    focusScratchpadSurface();
    setPageIdx(pIdx);

    if (pIdx === pageIdx && selectedGroup?.textBoxIds?.includes(tb.id)) {
      handleStartGroupMove(pIdx, selectedGroup, e);
      return;
    }

    clearAllSelections();
    setSelectedTextBoxId(tb.id);

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = tb.x;
    const origY = tb.y;
    const initialSnapshot = pages[pIdx] ?? currentPage;
    const dim = pageDims[pIdx] ?? { logicalW: 768, logicalH: 720 };
    let didPushSnapshot = false;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY);
      if (!didPushSnapshot && dist < 3) return;
      const z = zoomRef.current;
      const dx = (ev.clientX - startClientX) / z;
      const dy = (ev.clientY - startClientY) / z;
      const nextX = Math.max(8, Math.min(dim.logicalW - Math.min(tb.width, 80), Math.round(origX + dx)));
      const nextY = Math.max(8, Math.min(dim.logicalH - 28, Math.round(origY + dy)));

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pIdx ? [] : rd)));
      }

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pIdx
            ? {
                ...pg,
                textBoxes: (pg.textBoxes ?? []).map((item) =>
                  item.id === tb.id ? { ...item, x: nextX, y: nextY } : item,
                ),
              }
            : pg,
        ),
      );
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) targetEl.releasePointerCapture(pointerId);
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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

  const handleTextBoxDoubleClick = (pIdx: number, tb: ScratchTextBox) => {
    setPageIdx(pIdx);
    clearAllSelections();
    setSelectedTextBoxId(tb.id);
    setEditingTextBoxId(tb.id);
    textEditUndoPushedRef.current = null;
  };

  const handleTextBoxChangeText = (pIdx: number, tbId: string, text: string) => {
    if (textEditUndoPushedRef.current !== tbId) {
      textEditUndoPushedRef.current = tbId;
      pushPageSnapshotFor(pIdx, (pg) => ({
        ...pg,
        textBoxes: (pg.textBoxes ?? []).map((tb) => (tb.id === tbId ? { ...tb, text } : tb)),
      }));
      return;
    }
    setPages((prev) =>
      prev.map((pg, idx) =>
        idx === pIdx
          ? {
              ...pg,
              textBoxes: (pg.textBoxes ?? []).map((tb) => (tb.id === tbId ? { ...tb, text } : tb)),
            }
          : pg,
      ),
    );
  };

  const handleTextBoxFinishEdit = (pIdx: number, tbId: string) => {
    textEditUndoPushedRef.current = null;
    setEditingTextBoxId((cur) => (cur === tbId ? null : cur));
    setPages((prev) =>
      prev.map((pg, idx) => {
        if (idx !== pIdx) return pg;
        const target = (pg.textBoxes ?? []).find((tb) => tb.id === tbId);
        if (target && !target.text.trim()) {
          setSelectedTextBoxId((cur) => (cur === tbId ? null : cur));
          return {
            ...pg,
            textBoxes: (pg.textBoxes ?? []).filter((tb) => tb.id !== tbId),
          };
        }
        return pg;
      }),
    );
  };

  const handleStartTextBoxResize = (
    pIdx: number,
    tb: ScratchTextBox,
    e: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setPageIdx(pIdx);
    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const origWidth = tb.width;
    const initialSnapshot = pages[pIdx] ?? currentPage;
    const dim = pageDims[pIdx] ?? { logicalW: 768, logicalH: 720 };
    let didPushSnapshot = false;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = (ev.clientX - startClientX) / zoomRef.current;
      if (!didPushSnapshot && Math.abs(dx) < 2) return;
      const nextWidth = Math.max(96, Math.min(dim.logicalW - tb.x - 12, Math.round(origWidth + dx)));

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pIdx ? [] : rd)));
      }

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pIdx
            ? {
                ...pg,
                textBoxes: (pg.textBoxes ?? []).map((item) =>
                  item.id === tb.id ? { ...item, width: nextWidth } : item,
                ),
              }
            : pg,
        ),
      );
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) targetEl.releasePointerCapture(pointerId);
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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

  // Dragging & aspect-ratio corner resizing pasted images
  const handleStartImageMove = (
    pIdx: number,
    img: ScratchImageItem,
    e: React.PointerEvent<SVGRectElement>,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    focusScratchpadSurface();
    setPageIdx(pIdx);

    if (pIdx === pageIdx && selectedGroup?.imageIds?.includes(img.id)) {
      handleStartGroupMove(pIdx, selectedGroup, e);
      return;
    }

    clearAllSelections();
    setSelectedImageId(img.id);

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = img.x;
    const origY = img.y;
    const initialSnapshot = pages[pIdx] ?? currentPage;
    const dim = pageDims[pIdx] ?? { logicalW: 768, logicalH: 720 };
    let didPushSnapshot = false;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dist = Math.hypot(ev.clientX - startClientX, ev.clientY - startClientY);
      if (!didPushSnapshot && dist < 3) return;
      const z = zoomRef.current;
      const dx = (ev.clientX - startClientX) / z;
      const dy = (ev.clientY - startClientY) / z;
      const nextX = Math.max(8, Math.min(dim.logicalW - Math.min(img.width, 64), Math.round(origX + dx)));
      const nextY = Math.max(8, Math.min(dim.logicalH - Math.min(img.height, 64), Math.round(origY + dy)));

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pIdx ? [] : rd)));
      }

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pIdx
            ? {
                ...pg,
                images: (pg.images ?? []).map((item) =>
                  item.id === img.id ? { ...item, x: nextX, y: nextY } : item,
                ),
              }
            : pg,
        ),
      );
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) targetEl.releasePointerCapture(pointerId);
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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

  const handleStartImageResize = (
    pIdx: number,
    corner: 'nw' | 'ne' | 'sw' | 'se',
    img: ScratchImageItem,
    e: React.PointerEvent<SVGRectElement>,
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    setPageIdx(pIdx);

    const targetEl = e.currentTarget;
    const pointerId = e.pointerId;
    try {
      targetEl.setPointerCapture(pointerId);
    } catch {
      // ignore
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = img.x;
    const origY = img.y;
    const origW = img.width;
    const origH = img.height;
    const aspect = origW / Math.max(1, origH);
    const initialSnapshot = pages[pIdx] ?? currentPage;
    const dim = pageDims[pIdx] ?? { logicalW: 768, logicalH: 720 };
    let didPushSnapshot = false;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const z = zoomRef.current;
      const dx = (ev.clientX - startClientX) / z;
      const dy = (ev.clientY - startClientY) / z;
      if (!didPushSnapshot && Math.hypot(dx, dy) < 2) return;

      const xSign = corner === 'nw' || corner === 'sw' ? -1 : 1;
      const ySign = corner === 'nw' || corner === 'ne' ? -1 : 1;
      const candidateW = Math.max(origW + dx * xSign, (origH + dy * ySign) * aspect);
      const maxW = corner === 'nw' || corner === 'sw' ? origX + origW - 8 : dim.logicalW - origX - 8;
      const nextW = Math.max(64, Math.min(Math.max(64, maxW), Math.round(candidateW)));
      const nextH = Math.max(40, Math.round(nextW / aspect));
      const nextX = corner === 'nw' || corner === 'sw' ? Math.round(origX + (origW - nextW)) : origX;
      const nextY = corner === 'nw' || corner === 'ne' ? Math.round(origY + (origH - nextH)) : origY;

      if (!didPushSnapshot) {
        didPushSnapshot = true;
        setUndoStacks((prevUndo) =>
          prevUndo.map((u, i) => (i === pIdx ? [...u.slice(-39), initialSnapshot] : u)),
        );
        setRedoStacks((prevRedo) => prevRedo.map((rd, i) => (i === pIdx ? [] : rd)));
      }

      setPages((prev) =>
        prev.map((pg, idx) =>
          idx === pIdx
            ? {
                ...pg,
                images: (pg.images ?? []).map((item) =>
                  item.id === img.id
                    ? { ...item, x: Math.max(8, nextX), y: Math.max(8, nextY), width: nextW, height: nextH }
                    : item,
                ),
              }
            : pg,
        ),
      );
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      try {
        if (targetEl.hasPointerCapture(pointerId)) targetEl.releasePointerCapture(pointerId);
      } catch {
        // ignore
      }
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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

  // Title bar drag (floating window move & Windows-style dock edge snap)
  const handleTitleBarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (displayMode === 'standalone') return;
    if ((e.target as HTMLElement).closest('button, input, select, option')) return;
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
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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

  // Dock split resize handle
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
    const parent = (viewportRef.current?.closest('[data-split-root="true"]') ??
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
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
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

  const resolveCourseMetaForId = useCallback(
    (courseId: string | null) => {
      if (!courseId) {
        return {
          courseId: null,
          courseCode: undefined,
          courseTitle: undefined,
          courseAccentHex: undefined,
        };
      }
      const matched = availableCourses.find((c) => c.id === courseId);
      if (matched) {
        return {
          courseId: matched.id,
          courseCode: matched.code,
          courseTitle: matched.title,
          courseAccentHex: matched.accentHex,
        };
      }
      if (activeCourseMeta && activeCourseMeta.id === courseId) {
        return {
          courseId,
          courseCode: activeCourseMeta.code,
          courseTitle: activeCourseMeta.title,
          courseAccentHex: activeCourseMeta.accentHex,
        };
      }
      if (loadedPad && loadedPad.courseId === courseId) {
        return {
          courseId,
          courseCode: loadedPad.courseCode,
          courseTitle: loadedPad.courseTitle,
          courseAccentHex: loadedPad.courseAccentHex,
        };
      }
      return {
        courseId,
        courseCode: undefined,
        courseTitle: undefined,
        courseAccentHex: undefined,
      };
    },
    [availableCourses, activeCourseMeta, loadedPad],
  );

  const latestPadStateRef = useRef({
    padId,
    padTitle,
    padCreatedAt,
    padCourseId,
    padPinned,
    activeToolkit,
    contextLabel,
    pattern,
    tone,
    pages,
    savedLibrary,
  });
  latestPadStateRef.current = {
    padId,
    padTitle,
    padCreatedAt,
    padCourseId,
    padPinned,
    activeToolkit,
    contextLabel,
    pattern,
    tone,
    pages,
    savedLibrary,
  };

  const buildPadObject = useCallback((): SavedScratchpad => {
    const s = latestPadStateRef.current;
    const cMeta = resolveCourseMetaForId(s.padCourseId);
    return {
      id: s.padId,
      title: s.padTitle.trim() || 'Untitled Note',
      createdAt: s.padCreatedAt,
      updatedAt: Date.now(),
      contextLabel: s.contextLabel,
      courseMode: s.activeToolkit === 'code-trace' ? 'code-trace' : 'circuit',
      toolkit: s.activeToolkit,
      courseId: cMeta.courseId,
      courseCode: cMeta.courseCode,
      courseTitle: cMeta.courseTitle,
      courseAccentHex: cMeta.courseAccentHex,
      pinned: s.padPinned,
      pattern: s.pattern,
      tone: s.tone,
      pages: s.pages,
    };
  }, [resolveCourseMetaForId]);

  const savePadNow = useCallback(
    (explicit = false): boolean => {
      const seq = editSeqRef.current;
      const pad = buildPadObject();
      const res = saveScratchpadToLibrarySafe(pad);
      if (!res.ok) {
        setSaveStatus('error');
        showNotice(res.error ?? 'Storage full — remove large images or old notes');
        return false;
      }
      savedSeqRef.current = seq;
      setSaveStatus('saved');
      onSavedPad(pad);
      if (explicit) {
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 1600);
        showNotice('Note saved');
      }
      return true;
    },
    [buildPadObject, onSavedPad, showNotice],
  );

  const flushAutoSaveIfDirty = useCallback(() => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    if (editSeqRef.current === savedSeqRef.current) return;
    const s = latestPadStateRef.current;
    const existsInLib = s.savedLibrary.some((p) => p.id === s.padId);
    if (isScratchpadEmpty({ pages: s.pages }) && !existsInLib) {
      savedSeqRef.current = editSeqRef.current;
      setSaveStatus('idle');
      return;
    }
    savePadNow(false);
  }, [savePadNow]);

  const flushAutoSaveRef = useRef(flushAutoSaveIfDirty);
  flushAutoSaveRef.current = flushAutoSaveIfDirty;

  useEffect(() => {
    if (dirtyTick === 0 || editSeqRef.current === savedSeqRef.current) return;
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      flushAutoSaveRef.current();
    }, 1200);
    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [dirtyTick]);

  useEffect(() => {
    const onUnload = () => flushAutoSaveRef.current();
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, []);

  const handleSavePad = () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    savePadNow(true);
  };

  const resetToFreshBlankNote = useCallback(
    (targetCourseId?: string | null) => {
      skipNextDirtyRef.current = true;
      editSeqRef.current = 0;
      savedSeqRef.current = 0;
      setSaveStatus('idle');
      setPadId(`pad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
      setPadTitle('Untitled Note');
      setPadCreatedAt(Date.now());
      setPadCourseId(
        targetCourseId !== undefined ? targetCourseId : (activeCourseMeta?.id ?? null),
      );
      setPadPinned(false);
      setPages([{ strokes: [], components: [], wires: [], textBoxes: [], images: [] }]);
      setUndoStacks([[]]);
      setRedoStacks([[]]);
      setPageIdx(0);
      clearAllSelections();
      setDeletedPageUndo(null);
    },
    [activeCourseMeta],
  );

  const handleNewNote = (targetCourseId?: string | null) => {
    flushAutoSaveIfDirty();
    resetToFreshBlankNote(targetCourseId);
    setOpenMenu(null);
    showNotice('Started new note');
  };

  const handleDeleteFromQuickList = (id: string) => {
    if (id === padId) {
      resetToFreshBlankNote(padCourseId);
    }
    onDeleteSavedPad?.(id);
  };

  const handleTogglePin = () => {
    setPadPinned((prev) => !prev);
  };

  const handleSelectToolkit = (tk: ScratchToolkitId) => {
    setActiveToolkit(tk);
    if (tk !== 'none') setStampsOpen(true);
    setOpenMenu(null);
  };

  const handleExportPng = () => {
    const dim = pageDims[pageIdx] ?? { logicalW: 768, logicalH: 720 };
    const safeName = (padTitle.trim() || 'skewl-scratchpad')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    exportPageToPng(currentPage, dim.logicalW, dim.logicalH, pattern, tone, `${safeName}-p${pageIdx + 1}.png`);
    setOpenMenu(null);
  };

  const handleExportJson = () => {
    const pad = buildPadObject();
    const safeName = (pad.title || 'skewl-scratchpad').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    triggerTextDownload(`${safeName}.skewlpad.json`, exportScratchpadToJson(pad));
    setOpenMenu(null);
  };

  const quickNotesFiltered = useMemo(() => {
    const q = quickNotesSearch.trim().toLowerCase();
    return savedLibrary
      .filter((note) => {
        if (quickNotesCourseFilter === 'current' && padCourseId) {
          if ((note.courseId ?? null) !== padCourseId) return false;
        } else if (quickNotesCourseFilter === 'current' && !padCourseId) {
          if (note.courseId) return false;
        }
        if (!q) return true;
        return (
          note.title.toLowerCase().includes(q) ||
          (note.courseCode ?? '').toLowerCase().includes(q) ||
          (note.courseTitle ?? '').toLowerCase().includes(q) ||
          extractScratchpadSearchText(note).toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        return b.updatedAt - a.updatedAt;
      });
  }, [savedLibrary, quickNotesSearch, quickNotesCourseFilter, padCourseId]);

  if (!open) return null;

  const isStandalone = displayMode === 'standalone';
  const isDarkPaper = tone === 'dark';
  const selectedComp = currentPage.components.find((c) => c.id === selectedCompId) ?? null;
  const selectedWire = currentWires.find((w) => w.id === selectedWireId) ?? null;
  const selectedTextBox =
    (currentPage.textBoxes ?? []).find((tb) => tb.id === selectedTextBoxId) ?? null;
  const selectedImage =
    (currentPage.images ?? []).find((im) => im.id === selectedImageId) ?? null;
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

  const showAllPagesStack = scrollMode === 'paged' && pagedStyle === 'scroll';
  const visiblePageIndices = showAllPagesStack ? pages.map((_, i) => i) : [pageIdx];
  const isHorizontalStack = showAllPagesStack && scrollDirection === 'horizontal';

  const toolkitLabel =
    activeToolkit === 'circuit'
      ? 'Circuits'
      : activeToolkit === 'code-trace'
        ? 'Code'
        : activeToolkit === 'math'
          ? 'Math'
          : 'Notes';

  const renderHudIcon = (kind: HudKind) => {
    switch (kind) {
      case 'pen':
        return <PenTool className="w-7 h-7" />;
      case 'wire':
        return <Waypoints className="w-7 h-7" />;
      case 'eraser':
        return <Eraser className="w-7 h-7" />;
      case 'select':
        return <MousePointer2 className="w-7 h-7" />;
      case 'highlighter':
        return <Highlighter className="w-7 h-7" />;
      case 'text':
        return <Type className="w-7 h-7" />;
      case 'rotate':
        return <RotateCw className="w-7 h-7" />;
      case 'shape':
        return <Shapes className="w-7 h-7" />;
      case 'undo':
        return <Undo2 className="w-7 h-7" />;
      case 'redo':
        return <Redo2 className="w-7 h-7" />;
    }
  };

  return (
    <>
      {!isStandalone && snapPreview && (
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
          <svg
            viewBox={isTemplateStampKind(draggingStamp.kind) ? '-125 -95 250 190' : '-26 -15 52 30'}
            className="w-8 h-5 overflow-visible shrink-0"
          >
            <g transform={draggingStamp.kind === 'ground' ? 'translate(0, -8)' : undefined}>
              {renderComponentSvgBody(draggingStamp.kind, compAccentColor, compAccentColor)}
            </g>
          </svg>
          <span>{ALL_SCRATCH_STAMP_META.find((m) => m.kind === draggingStamp.kind)?.name}</span>
        </div>
      )}

      <section
        ref={scratchpadRootRef}
        tabIndex={-1}
        style={isStandalone ? undefined : { ...dockedStyle, borderColor: 'var(--border-color)' }}
        className={
          isStandalone
            ? 'relative flex-1 min-w-0 min-h-0 h-full w-full flex flex-col skewl-surface overflow-hidden focus:outline-none'
            : `relative shrink-0 flex flex-col skewl-surface overflow-hidden focus:outline-none ${
                dockMode === 'float'
                  ? 'rounded-[14px] border-[2px]'
                  : dockMode === 'right'
                    ? 'border-l-[2px]'
                    : dockMode === 'left'
                      ? 'border-r-[2px]'
                      : dockMode === 'bottom'
                        ? 'border-t-[2px]'
                        : 'border-b-[2px]'
              }`
        }
        aria-label="Scratch Pad Workspace"
      >
        {!isStandalone && dockMode !== 'float' && (
          <div
            onPointerDown={handleDockResizeStart}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            style={{ touchAction: 'none' }}
            className={`absolute z-20 ${resizeHandlePos} transition-colors`}
            title="Drag to resize Scratch Pad (snaps at 33%, 50%, 67%)"
          />
        )}

        {/* Row 1: Titlebar */}
        <div
          onPointerDown={handleTitleBarPointerDown}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          className={`px-2.5 py-1.5 border-b-[1.5px] flex items-center justify-between gap-2 text-xs select-none skewl-surface-soft ${
            isStandalone ? '' : 'cursor-move'
          }`}
          style={{ borderColor: 'var(--border-color)', touchAction: 'none' }}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isStandalone ? (
              <>
                {onToggleSidebar && !sidebarOpen && (
                  <button
                    type="button"
                    onClick={onToggleSidebar}
                    className="p-1 skewl-tactile-btn skewl-surface text-[11px] font-bold shrink-0"
                    title="Show sidebar"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setQuickNotesOpen((v) => !v)}
                  style={
                    quickNotesOpen
                      ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                      : undefined
                  }
                  className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold shrink-0"
                  title="Toggle Quick Notes Drawer"
                >
                  <PanelLeft className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Notes</span>
                </button>
                {onOpenMasterNotebook && (
                  <button
                    type="button"
                    onClick={() => {
                      flushAutoSaveIfDirty();
                      onOpenMasterNotebook(padCourseId);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold shrink-0"
                    title="Open Master Notebook"
                  >
                    <Notebook className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                    <span className="hidden md:inline">Notebook</span>
                  </button>
                )}
                {returnCourseLabel && onReturnToCourse && (
                  <button
                    type="button"
                    onClick={() => {
                      flushAutoSaveIfDirty();
                      onReturnToCourse();
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold shrink-0"
                    style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
                    title={`Return to ${returnCourseLabel}`}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline truncate max-w-[120px]">{returnCourseLabel}</span>
                  </button>
                )}
              </>
            ) : (
              <GripHorizontal className="w-3.5 h-3.5 opacity-60 shrink-0" />
            )}
            <PenTool className="w-3.5 h-3.5 shrink-0 hidden sm:inline" style={{ color: 'var(--accent-gold)' }} />
            <input
              type="text"
              value={padTitle}
              onChange={(e) => setPadTitle(e.target.value)}
              aria-label="Scratchpad title"
              className={`min-w-0 px-1.5 py-0.5 rounded border text-xs font-display-ghibli font-bold skewl-surface focus:outline-none focus:border-[var(--accent-gold)] ${
                isStandalone ? 'w-32 sm:w-52' : 'w-24 sm:w-36'
              }`}
              style={{ borderColor: 'var(--border-subtle)' }}
            />
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              <Folder className="w-3 h-3 opacity-65 shrink-0" />
              <select
                value={padCourseId ?? ''}
                onChange={(e) => setPadCourseId(e.target.value ? e.target.value : null)}
                aria-label="Course folder"
                title="Assign note to course folder"
                className="max-w-[130px] px-1.5 py-0.5 rounded border text-[11px] font-bold skewl-surface focus:outline-none focus:border-[var(--accent-gold)]"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <option value="">General / Textbook</option>
                {availableCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            </div>
            {stylusDetected && (
              <span className="hidden xl:inline-flex skewl-stamp-seal text-[9px] font-bold">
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
            {activeToolkit === 'code-trace' && (
              <div className="flex items-center gap-0.5 skewl-plaque p-0.5 text-[10px] font-bold">
                {(
                  [
                    ['workbench', 'Trace Tools'],
                    ['split', 'Split'],
                    ['ink', 'Ink Pad'],
                  ] as const
                ).map(([mId, mLbl]) => (
                  <button
                    key={mId}
                    type="button"
                    onClick={() => setCodeViewMode(mId)}
                    className={`px-1.5 py-0.5 rounded transition-colors ${
                      codeViewMode === mId ? 'skewl-accent-bg text-white' : 'opacity-75 hover:opacity-100'
                    }`}
                    title={`Switch code-trace scratchpad view: ${mLbl}`}
                  >
                    {mLbl}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleTogglePin}
              style={padPinned ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' } : undefined}
              className="p-1.5 skewl-tactile-btn skewl-surface text-[11px] font-bold"
              title={padPinned ? 'Unpin note' : 'Pin note to top'}
              aria-label={padPinned ? 'Unpin note' : 'Pin note'}
            >
              {padPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5 opacity-70" />}
            </button>

            <button
              type="button"
              onClick={() => handleNewNote()}
              className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
              title="Start a blank note (auto-saves current note)"
            >
              <Plus className="w-3 h-3" style={{ color: 'var(--accent)' }} />
              <span className="hidden md:inline">New</span>
            </button>

            <button
              type="button"
              onClick={handleSavePad}
              className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
              style={
                saveStatus === 'error'
                  ? { borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }
                  : undefined
              }
              title="Save Note Now (auto-saves continuously)"
            >
              {justSaved || saveStatus === 'saved' ? (
                <Check className="w-3 h-3" style={{ color: 'var(--accent)' }} />
              ) : (
                <Save className="w-3 h-3" style={{ color: 'var(--accent-gold)' }} />
              )}
              <span className="hidden sm:inline">
                {justSaved
                  ? 'Saved'
                  : saveStatus === 'saving'
                    ? 'Saving…'
                    : saveStatus === 'saved'
                      ? 'Saved'
                      : saveStatus === 'error'
                        ? 'Retry Save'
                        : 'Save'}
              </span>
            </button>

            {isStandalone && onToggleCalculator && (
              <button
                type="button"
                onClick={onToggleCalculator}
                style={
                  calculatorOpen
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
                title="Toggle Scientific / Programmer Calculator"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Calc</span>
              </button>
            )}

            {!isStandalone && onExpandToStandalone && (
              <button
                type="button"
                onClick={() => {
                  flushAutoSaveIfDirty();
                  onExpandToStandalone();
                }}
                className="p-1.5 skewl-tactile-btn skewl-surface text-xs font-bold"
                title="Expand to Full-Screen Scratchpad Workspace"
                aria-label="Expand Scratchpad"
              >
                <Maximize2 className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
              </button>
            )}

            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
              style={
                openMenu === 'more'
                  ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                  : undefined
              }
              className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface text-[11px] font-bold"
              title="More actions: Master Notebook, Library, Export & Dock"
              aria-label="More scratchpad options"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {openMenu === 'more' && (
              <div
                className="absolute right-0 top-full mt-1.5 z-40 w-56 skewl-card p-2 space-y-1.5 text-[11px] shadow-xl"
                style={{ borderColor: 'var(--border-color)' }}
              >
                {onOpenMasterNotebook && (
                  <button
                    type="button"
                    onClick={() => {
                      flushAutoSaveIfDirty();
                      setOpenMenu(null);
                      onOpenMasterNotebook(padCourseId);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg skewl-surface-soft hover:opacity-100 font-bold text-left"
                  >
                    <Notebook className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                    <span>Open Master Notebook</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    flushAutoSaveIfDirty();
                    setOpenMenu(null);
                    onOpenLibrary();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg skewl-surface-soft hover:opacity-100 font-bold text-left"
                >
                  <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
                  <span>Quick Saved Library</span>
                </button>
                {activeToolkit === 'circuit' && (
                  <button
                    type="button"
                    disabled={!activeNetlist}
                    onClick={handleImportCurrentCircuit}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg skewl-surface-soft hover:opacity-100 font-bold text-left disabled:opacity-40"
                  >
                    <CircuitBoard className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Import Question Circuit</span>
                  </button>
                )}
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
                {!isStandalone && (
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
                )}
              </div>
            )}

            {!isStandalone && (
              <button
                type="button"
                onClick={() => {
                  flushAutoSaveIfDirty();
                  onClose();
                }}
                aria-label="Close Scratch Pad"
                title="Close Scratch Pad"
                className="p-1.5 skewl-tactile-btn skewl-surface text-xs font-bold hover:opacity-100"
                style={{ borderColor: 'var(--accent-terracotta)', color: 'var(--accent-terracotta)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Compact Toolbar (hidden in full-workbench code-trace mode) */}
        {(activeToolkit !== 'code-trace' || codeViewMode !== 'workbench') && (
        <div
          data-scratchpad-popover-root="true"
          className="relative z-30 px-2.5 py-1.5 border-b flex flex-wrap items-center justify-between gap-1.5 text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['pen', 'Pen', PenTool, activeToolkit === 'circuit' ? 'Freehand pen (hold node to wire, hold end to straighten shape)' : 'Freehand pen (hold end to straighten shape)'],
                ['wire', 'Wire', Waypoints, 'Grid-snapped orthogonal wire routing (double-tap blank to return to Pen)'],
                ['highlighter', 'Highlight', Highlighter, 'Highlighter'],
                ['eraser', 'Erase', Eraser, 'Eraser (toggle Stroke / Area)'],
                ['select', 'Move', MousePointer2, 'Lasso & select strokes, text, images, wires & parts'],
                ['text', 'Text', Type, 'Insert or edit typed text box (T)'],
              ] as const
            )
              .filter(([tId]) => !(activeToolkit !== 'circuit' && tId === 'wire'))
              .map(([tId, lbl, Icon, tip]) => (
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

            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface opacity-85 hover:opacity-100 text-[11px] font-bold"
              title="Insert image / textbook screenshot (or Ctrl+V / drag-drop onto page)"
            >
              <ImagePlus className="w-3 h-3" style={{ color: 'var(--accent)' }} />
              <span className="hidden 2xl:inline">Image</span>
            </button>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleInsertImageBlob(f, pageIdx);
                e.target.value = '';
              }}
            />

            {tool === 'eraser' && (
              <div className="flex items-center gap-0.5 skewl-plaque p-0.5 text-[10px] font-bold">
                {(
                  [
                    ['stroke', 'Stroke'],
                    ['area', 'Area'],
                  ] as const
                ).map(([emId, emLbl]) => (
                  <button
                    key={emId}
                    type="button"
                    onClick={() => setEraserMode(emId)}
                    className={`px-1.5 py-0.5 rounded ${
                      eraserMode === emId ? 'skewl-accent-bg text-white' : 'opacity-75 hover:opacity-100'
                    }`}
                    title={
                      emId === 'stroke'
                        ? 'Stroke Eraser: removes whole strokes on contact'
                        : 'Area Eraser: erases pixels along path'
                    }
                  >
                    {emLbl}
                  </button>
                ))}
              </div>
            )}

            {/* Style Popover */}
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
                title="Pen tip, ink colour, stroke thickness, eraser mode & palm rejection"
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
                  className="absolute left-0 top-full mt-1.5 z-40 w-64 skewl-card p-2.5 space-y-2.5 text-[11px] shadow-xl"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Pen Tip Style
                    </div>
                    <div className="grid grid-cols-4 gap-1 skewl-plaque p-0.5">
                      {(
                        [
                          ['fountain', 'Fountain'],
                          ['ballpoint', 'Ball'],
                          ['pencil', 'Pencil'],
                          ['marker', 'Marker'],
                        ] as const
                      ).map(([psId, psLbl]) => (
                        <button
                          key={psId}
                          type="button"
                          onClick={() => {
                            setPenStyle(psId);
                            if (tool !== 'pen' && tool !== 'highlighter') setTool('pen');
                          }}
                          className={`py-1 rounded text-[10px] font-bold ${
                            penStyle === psId ? 'skewl-accent-bg text-white' : 'opacity-75'
                          }`}
                        >
                          {psLbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Ink Colour
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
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
                    <div className="flex items-center justify-between text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      <span>Stroke Size</span>
                      <span>{strokeWidth}px</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 skewl-plaque p-0.5">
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
                    <input
                      type="range"
                      min={1}
                      max={16}
                      step={0.5}
                      value={strokeWidth}
                      onChange={(e) => setStrokeWidth(parseFloat(e.target.value))}
                      className="w-full accent-[var(--accent-gold)] cursor-pointer"
                      aria-label="Continuous stroke width"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                      Eraser Mode
                    </div>
                    <div className="grid grid-cols-2 gap-1 skewl-plaque p-0.5">
                      <button
                        type="button"
                        onClick={() => setEraserMode('stroke')}
                        className={`py-1 rounded text-[10px] font-bold ${
                          eraserMode === 'stroke' ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        Whole Stroke
                      </button>
                      <button
                        type="button"
                        onClick={() => setEraserMode('area')}
                        className={`py-1 rounded text-[10px] font-bold ${
                          eraserMode === 'area' ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        Pixel Area
                      </button>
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

            {/* Toolkit Switcher Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'tools' ? null : 'tools'))}
                style={
                  openMenu === 'tools' || activeToolkit !== 'none'
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface-soft text-[11px] font-bold"
                title="Switch specialized toolkit (Notes, Circuits, Code & Bits, Math & Graphs)"
              >
                {activeToolkit === 'circuit' ? (
                  <Cpu className="w-3 h-3" />
                ) : activeToolkit === 'code-trace' ? (
                  <Code2 className="w-3 h-3" />
                ) : activeToolkit === 'math' ? (
                  <Sigma className="w-3 h-3" />
                ) : (
                  <Notebook className="w-3 h-3" />
                )}
                <span className="hidden md:inline">{toolkitLabel}</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {openMenu === 'tools' && (
                <div
                  className="absolute left-0 top-full mt-1.5 z-40 w-64 skewl-card p-2 space-y-1 text-[11px] shadow-xl"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <div className="px-1 text-[10px] font-mono-eng uppercase opacity-70 font-bold">
                    Specialized Toolkit
                  </div>
                  {(
                    [
                      ['none', 'Notes (Clean Canvas)', 'Pure notes, handwriting, text & images', Notebook],
                      ['circuit', 'Circuits & Schematics', 'Orthogonal wires, nodes & 10 parts', Cpu],
                      ['code-trace', 'Code & Bits Trace', 'CPU, ALU, tables & trace workbench', Code2],
                      ['math', 'Math & Graphs', 'XY axes, polar, unit circle, matrix & table', Sigma],
                    ] as const
                  ).map(([tkId, tkTitle, tkDesc, Icon]) => {
                    const selected = activeToolkit === tkId;
                    return (
                      <button
                        key={tkId}
                        type="button"
                        onClick={() => handleSelectToolkit(tkId)}
                        className={`w-full flex items-start gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors ${
                          selected ? 'skewl-surface-soft' : 'border-transparent hover:bg-black/10'
                        }`}
                        style={selected ? { borderColor: 'var(--accent-gold)' } : undefined}
                      >
                        <Icon
                          className="w-3.5 h-3.5 mt-0.5 shrink-0"
                          style={selected ? { color: 'var(--accent-gold)' } : undefined}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-bold leading-tight">{tkTitle}</div>
                          <div className="text-[10px] opacity-65 leading-snug">{tkDesc}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Paper & Scroll Popover */}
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
                title="Paper pattern, tone & page scroll style"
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
                        Page Turn Style
                      </div>
                      <div className="grid grid-cols-2 gap-1 skewl-plaque p-0.5">
                        <button
                          type="button"
                          onClick={() => updateScrollPrefs({ pagedStyle: 'scroll' })}
                          className={`py-1 rounded text-[10px] font-bold ${
                            pagedStyle === 'scroll' ? 'skewl-accent-bg text-white' : 'opacity-75'
                          }`}
                        >
                          Multi-Page Scroll
                        </button>
                        <button
                          type="button"
                          onClick={() => updateScrollPrefs({ pagedStyle: 'flip' })}
                          className={`py-1 rounded text-[10px] font-bold ${
                            pagedStyle === 'flip' ? 'skewl-accent-bg text-white' : 'opacity-75'
                          }`}
                        >
                          3D Page Flip
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Group: 10%-Snap Smooth Zoom, Undo/Redo, Pages, Parts */}
          <div className="flex flex-wrap items-center gap-1">
            <div className="flex items-center gap-0.5 skewl-plaque px-1 py-0.5 text-[10px] font-mono-eng">
              <button
                type="button"
                onClick={() => animateZoomTo(snapZoom10(zoom - 0.1))}
                className="p-0.5"
                title="Zoom out 10%"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => animateZoomTo(1)}
                className="px-1 font-bold tabular-nums"
                title="Reset zoom to 100%"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => animateZoomTo(snapZoom10(zoom + 0.1))}
                className="p-0.5"
                title="Zoom in 10%"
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

            {/* Pages Popover */}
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
                title="Manage scratchpad pages"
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
                            {pg.components.length > 0 || (pg.wires ?? []).length > 0
                              ? `(${pg.components.length}p · ${(pg.wires ?? []).length}w)`
                              : `(${pg.strokes.length + (pg.textBoxes?.length ?? 0) + (pg.images?.length ?? 0)})`}
                          </span>
                        </button>
                        {pages.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeletePage(idx)}
                            className="p-1 rounded hover:bg-black/15"
                            style={{ color: 'var(--accent-terracotta)' }}
                            title={`Delete Page ${idx + 1}`}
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
                        currentWires.length === 0 &&
                        (currentPage.textBoxes?.length ?? 0) === 0 &&
                        (currentPage.images?.length ?? 0) === 0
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
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Current Page</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {activeToolkit !== 'none' && (
              <button
                type="button"
                onClick={() => setStampsOpen((v) => !v)}
                style={
                  stampsOpen
                    ? { borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }
                    : undefined
                }
                className="inline-flex items-center gap-1 px-2 py-1 skewl-tactile-btn skewl-surface-soft text-[10px] font-bold"
                title={`Toggle ${toolkitLabel.toLowerCase()} stamp tray`}
              >
                {activeToolkit === 'code-trace' ? (
                  <Code2 className="w-3 h-3" />
                ) : activeToolkit === 'math' ? (
                  <Sigma className="w-3 h-3" />
                ) : (
                  <Cpu className="w-3 h-3" />
                )}
                <span className="hidden md:inline">
                  {activeToolkit === 'code-trace'
                    ? 'Templates'
                    : activeToolkit === 'math'
                      ? 'Graphs'
                      : 'Parts'}
                </span>
              </button>
            )}
          </div>
        </div>
        )}

        {/* Row 3: Stamp Diagrams / Trace & Math Templates Tray */}
        {stampsOpen &&
          activeToolkit !== 'none' &&
          (activeToolkit !== 'code-trace' || codeViewMode !== 'workbench') && (
          <div
            className="px-2.5 py-1.5 border-b flex items-center gap-1.5 overflow-x-auto text-[10px]"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-soft)' }}
          >
            {activeStampMeta.map((stamp) => (
              <button
                key={stamp.kind}
                type="button"
                draggable={false}
                onDragStart={(e) => e.preventDefault()}
                onPointerDown={(e) => handleStartStampDrag(stamp.kind, e)}
                style={{ touchAction: 'none' }}
                className="inline-flex flex-col items-center justify-center px-1.5 py-1 min-w-[48px] skewl-tactile-btn skewl-surface font-mono-eng font-bold shrink-0 cursor-grab active:cursor-grabbing"
                title={`Drag onto pad (or tap) to place ${stamp.name}`}
              >
                <svg
                  viewBox={isTemplateStampKind(stamp.kind) ? '-125 -95 250 190' : '-26 -15 52 30'}
                  className="w-10 h-5 overflow-visible pointer-events-none"
                >
                  <g transform={stamp.kind === 'ground' ? 'translate(0, -8)' : undefined}>
                    {renderComponentSvgBody(stamp.kind, compStrokeColor, compAccentColor)}
                  </g>
                </svg>
                <span className="text-[9px] leading-none mt-0.5" style={{ color: 'var(--accent-gold)' }}>
                  {stamp.shortLabel}
                </span>
              </button>
            ))}

            {activeToolkit === 'circuit' && (
              <button
                type="button"
                disabled={!activeNetlist}
                onClick={handleImportCurrentCircuit}
                className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 skewl-tactile-btn skewl-surface text-[10px] font-bold shrink-0 disabled:opacity-40"
                style={activeNetlist ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
              >
                <CircuitBoard className="w-3.5 h-3.5 shrink-0" />
                <span>Import Circuit</span>
              </button>
            )}
          </div>
        )}

        {/* Workspace Body: Standalone Quick Notes Drawer + Code-Trace Workbench + Multi-Page Ink Stage */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {isStandalone && quickNotesOpen && (
            <aside
              className="w-64 shrink-0 border-r flex flex-col skewl-surface overflow-hidden"
              style={{ borderColor: 'var(--border-color)' }}
              aria-label="Quick Notes Drawer"
            >
              <div
                className="p-2 border-b space-y-2 shrink-0"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-[11px] font-display-ghibli font-bold opacity-85">
                    Quick Notes ({quickNotesFiltered.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      handleNewNote(quickNotesCourseFilter === 'current' ? padCourseId : undefined)
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-accent-bg text-white text-[10px] font-bold"
                  >
                    <Plus className="w-3 h-3" />
                    <span>New</span>
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                  <input
                    type="text"
                    value={quickNotesSearch}
                    onChange={(e) => setQuickNotesSearch(e.target.value)}
                    placeholder="Search notes & text..."
                    className="w-full pl-6 pr-2 py-1 rounded border text-[11px] skewl-surface-soft focus:outline-none focus:border-[var(--accent-gold)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-1 skewl-plaque p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setQuickNotesCourseFilter('all')}
                    className={`py-0.5 rounded ${
                      quickNotesCourseFilter === 'all' ? 'skewl-accent-bg text-white' : 'opacity-75'
                    }`}
                  >
                    All Notes
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickNotesCourseFilter('current')}
                    className={`py-0.5 rounded truncate px-1 ${
                      quickNotesCourseFilter === 'current' ? 'skewl-accent-bg text-white' : 'opacity-75'
                    }`}
                  >
                    {padCourseId
                      ? availableCourses.find((c) => c.id === padCourseId)?.code ?? 'Course'
                      : 'General'}
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                {quickNotesFiltered.length === 0 ? (
                  <div className="p-4 text-center text-[11px] opacity-60 font-mono-eng">
                    No saved notes match yet. Start sketching or click + New.
                  </div>
                ) : (
                  quickNotesFiltered.map((note) => {
                    const isCurrent = note.id === padId;
                    const noteColor = note.courseAccentHex ?? 'var(--accent-gold)';
                    return (
                      <div
                        key={note.id}
                        className={`group flex items-start gap-1.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                          isCurrent
                            ? 'skewl-surface-soft'
                            : 'border-transparent hover:bg-black/10'
                        }`}
                        style={isCurrent ? { borderColor: 'var(--accent-gold)' } : undefined}
                        onClick={() => {
                          if (isCurrent) return;
                          flushAutoSaveIfDirty();
                          onSelectSavedPad?.(note);
                        }}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1">
                            {note.pinned && (
                              <Pin className="w-2.5 h-2.5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                            )}
                            <span className="text-[11px] font-bold truncate">
                              {note.title || 'Untitled Note'}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] font-mono-eng opacity-70">
                            <span
                              className="inline-block w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: noteColor }}
                            />
                            <span className="truncate">{note.courseCode ?? 'General'}</span>
                            <span>·</span>
                            <span>{note.pages.length}p</span>
                          </div>
                        </div>
                        {onDeleteSavedPad && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteFromQuickList(note.id);
                            }}
                            title="Move note to Recently Deleted"
                            className="opacity-0 group-hover:opacity-80 hover:!opacity-100 p-1 rounded hover:bg-black/10 shrink-0"
                            style={{ color: 'var(--accent-terracotta)' }}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          <div
            className={`flex-1 min-w-0 min-h-0 flex overflow-hidden ${
              activeToolkit === 'code-trace' && codeViewMode === 'split'
                ? !isStandalone && dockMode === 'bottom'
                  ? 'flex-row'
                  : 'flex-col'
                : 'flex-col'
            }`}
          >
          {activeToolkit === 'code-trace' && codeViewMode !== 'ink' && (
            <div
              className={
                codeViewMode === 'workbench'
                  ? 'flex-1 min-h-0 overflow-hidden flex flex-col'
                  : !isStandalone && dockMode === 'bottom'
                    ? 'w-[46%] min-w-[290px] h-full border-r overflow-hidden flex flex-col'
                    : 'h-[47%] min-h-[220px] border-b overflow-hidden flex flex-col'
              }
              style={{ borderColor: 'var(--border-color)' }}
            >
              <CodeTraceWorkbench activeCode={activeCode} />
            </div>
          )}

          {(activeToolkit !== 'code-trace' || codeViewMode !== 'workbench') && (
            <div className="relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
          <div
            ref={viewportRef}
            onScroll={handleViewportScroll}
            onWheel={handleViewportWheel}
            onPointerDownCapture={handleViewportPointerDownCapture}
            onPointerMoveCapture={handleViewportPointerMoveCapture}
            onPointerUpCapture={handleViewportPointerUpCapture}
            onPointerCancelCapture={handleViewportPointerUpCapture}
            onPointerLeave={() => setActiveSnapIndicator(null)}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('Files')) e.preventDefault();
            }}
            onDrop={(e) => {
              const files = Array.from(e.dataTransfer.files);
              const imgFile = files.find((f) => f.type.startsWith('image/'));
              if (!imgFile) return;
              e.preventDefault();
              void handleInsertImageBlob(imgFile, pageIdx);
            }}
            className="relative flex-1 min-h-0 w-full select-none overflow-auto"
            style={{
              backgroundColor: isDarkPaper ? '#120F0C' : '#E8E3D9',
              touchAction: 'none',
            }}
          >
            {/* Outer centering box expands cleanly to max-content when zoomed so center never clips left */}
            <div
              className="min-w-full min-h-full flex items-center justify-center p-4 sm:p-6"
              style={{ width: 'max-content' }}
            >
              <div
                className={`mx-auto flex gap-6 ${
                  isHorizontalStack ? 'flex-row items-start' : 'flex-col items-center'
                }`}
              >
                {visiblePageIndices.map((idx) => {
                  const pg = pages[idx];
                  if (!pg) return null;
                  const dim = pageDims[idx] ?? { logicalW: 768, logicalH: 720 };
                  const isCur = idx === pageIdx;
                  return (
                    <ScratchPageSurface
                      key={idx}
                      pageIndex={idx}
                      page={pg}
                      logicalW={dim.logicalW}
                      logicalH={dim.logicalH}
                      zoom={zoom}
                      pattern={pattern}
                      tone={tone}
                      tool={tool}
                      isActivePage={isCur}
                      showPageHeader={showAllPagesStack && pages.length > 1}
                      flipAnimClass={scrollMode === 'paged' && pagedStyle === 'flip' && isCur ? flipAnimClass : ''}
                      courseMode={activeToolkit === 'code-trace' ? 'code-trace' : 'circuit'}
                      activeToolkit={activeToolkit}
                      draggingStampKind={
                        draggingStamp && draggingStamp.targetPageIdx === idx ? draggingStamp.kind : null
                      }
                      draggingCanvasPos={
                        draggingStamp &&
                        draggingStamp.targetPageIdx === idx &&
                        draggingStamp.canvasX !== null &&
                        draggingStamp.canvasY !== null
                          ? { x: draggingStamp.canvasX, y: draggingStamp.canvasY }
                          : null
                      }
                      activeSnapIndicator={isCur ? activeSnapIndicator : null}
                      activeWirePreview={isCur ? activeWirePreview : null}
                      visibleSnapNodes={isCur ? visibleSnapNodes : []}
                      selectedCompId={isCur ? selectedCompId : null}
                      selectedWireId={isCur ? selectedWireId : null}
                      selectedTextBoxId={isCur ? selectedTextBoxId : null}
                      editingTextBoxId={isCur ? editingTextBoxId : null}
                      selectedImageId={isCur ? selectedImageId : null}
                      selectedGroup={isCur ? selectedGroup : null}
                      marqueeRect={marqueeDrag && marqueeDrag.pageIdx === idx ? marqueeDrag : null}
                      eraserDiameter={eraserDiameter}
                      emrActive={emrActive}
                      registerPageElements={registerPageElements}
                      onSelectPageIndex={setPageIdx}
                      onCanvasPointerDown={handleCanvasPointerDown}
                      onCanvasPointerMove={handleCanvasPointerMove}
                      onCanvasPointerUp={commitActiveStroke}
                      onCanvasPointerLeave={(pi) => positionEraserCursor(pi, 0, 0, false)}
                      onSvgBackgroundPointerDown={(pi, ev) => {
                        setPageIdx(pi);
                        focusScratchpadSurface();
                        if (tool !== 'select' || ev.target !== ev.currentTarget) return;
                        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
                        if (ev.pointerType === 'touch' && (stylusDetected || penOnly)) return;

                        const els = pageElementsRef.current.get(pi);
                        const rect =
                          els?.committedCanvas?.getBoundingClientRect() ??
                          els?.stageEl?.getBoundingClientRect();
                        if (!rect) {
                          clearAllSelections();
                          checkDoubleTapBlankToPen(pi, ev.clientX, ev.clientY);
                          return;
                        }

                        const z = zoomRef.current;
                        const startClientX = ev.clientX;
                        const startClientY = ev.clientY;
                        const startCanvasX = (ev.clientX - rect.left) / z;
                        const startCanvasY = (ev.clientY - rect.top) / z;
                        const targetEl = ev.currentTarget;
                        const pointerId = ev.pointerId;
                        let isDraggingMarquee = false;
                        let curBounds = {
                          minX: startCanvasX,
                          minY: startCanvasY,
                          maxX: startCanvasX,
                          maxY: startCanvasY,
                        };

                        try {
                          targetEl.setPointerCapture(pointerId);
                        } catch {
                          // ignore
                        }

                        const onMove = (moveEv: PointerEvent) => {
                          if (moveEv.pointerId !== pointerId) return;
                          const dist = Math.hypot(
                            moveEv.clientX - startClientX,
                            moveEv.clientY - startClientY,
                          );
                          if (!isDraggingMarquee && dist <= 6) return;
                          isDraggingMarquee = true;
                          const curRect =
                            els?.committedCanvas?.getBoundingClientRect() ??
                            els?.stageEl?.getBoundingClientRect() ??
                            rect;
                          const curZ = zoomRef.current;
                          const cx = (moveEv.clientX - curRect.left) / curZ;
                          const cy = (moveEv.clientY - curRect.top) / curZ;
                          curBounds = {
                            minX: Math.min(startCanvasX, cx),
                            minY: Math.min(startCanvasY, cy),
                            maxX: Math.max(startCanvasX, cx),
                            maxY: Math.max(startCanvasY, cy),
                          };
                          setMarqueeDrag({ pageIdx: pi, ...curBounds });
                        };

                        const cleanup = () => {
                          window.removeEventListener('pointermove', onMove);
                          window.removeEventListener('pointerup', onUp);
                          window.removeEventListener('pointercancel', onCancel);
                          try {
                            if (targetEl.hasPointerCapture(pointerId)) {
                              targetEl.releasePointerCapture(pointerId);
                            }
                          } catch {
                            // ignore
                          }
                          if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
                          setMarqueeDrag(null);
                        };

                        const onUp = (upEv: PointerEvent) => {
                          if (upEv.pointerId !== pointerId) return;
                          const didDrag = isDraggingMarquee;
                          const finalBounds = curBounds;
                          cleanup();

                          const pgSnap = pages[pi] ?? currentPage;

                          if (!didDrag) {
                            const hitStroke = findStrokeAtPoint(
                              { x: startCanvasX, y: startCanvasY },
                              pgSnap.strokes,
                              10,
                            );
                            if (hitStroke?.id) {
                              clearAllSelections();
                              setSelectedGroup({
                                compIds: [],
                                wireIds: [],
                                strokeIds: [hitStroke.id],
                                textBoxIds: [],
                                imageIds: [],
                                bounds: getCircuitGroupBounds([], [], pgSnap, [hitStroke.id], [], []),
                              });
                              return;
                            }
                            clearAllSelections();
                            checkDoubleTapBlankToPen(pi, upEv.clientX, upEv.clientY);
                            return;
                          }

                          const { compIds, wireIds, strokeIds, textBoxIds, imageIds } =
                            findItemsInMarqueeRect(pgSnap, finalBounds);
                          const total =
                            compIds.length +
                            wireIds.length +
                            strokeIds.length +
                            textBoxIds.length +
                            imageIds.length;
                          clearAllSelections();
                          if (total === 0) return;

                          if (compIds.length === 1 && total === 1) {
                            setSelectedCompId(compIds[0]);
                          } else if (wireIds.length === 1 && total === 1) {
                            setSelectedWireId(wireIds[0]);
                          } else if (textBoxIds.length === 1 && total === 1) {
                            setSelectedTextBoxId(textBoxIds[0]);
                          } else if (imageIds.length === 1 && total === 1) {
                            setSelectedImageId(imageIds[0]);
                          } else {
                            setSelectedGroup({
                              compIds,
                              wireIds,
                              strokeIds,
                              textBoxIds,
                              imageIds,
                              bounds: getCircuitGroupBounds(
                                compIds,
                                wireIds,
                                pgSnap,
                                strokeIds,
                                textBoxIds,
                                imageIds,
                              ),
                            });
                          }
                        };

                        const onCancel = (cancelEv: PointerEvent) => {
                          if (cancelEv.pointerId !== pointerId) return;
                          cleanup();
                        };

                        dragCleanupRef.current?.();
                        dragCleanupRef.current = cleanup;
                        window.addEventListener('pointermove', onMove);
                        window.addEventListener('pointerup', onUp);
                        window.addEventListener('pointercancel', onCancel);
                      }}
                      onWirePointerDown={(pi, wireId, ev) => {
                        setPageIdx(pi);
                        focusScratchpadSurface();
                        if (selectedGroup && selectedGroup.wireIds.includes(wireId)) {
                          handleStartGroupMove(pi, selectedGroup, ev);
                        } else {
                          clearAllSelections();
                          setSelectedWireId(wireId);
                        }
                      }}
                      onComponentPointerDown={handleStartComponentMove}
                      onGroupPointerDown={handleStartGroupMove}
                      onGroupResizePointerDown={handleGroupResizeStart}
                      onTextBoxPointerDown={handleStartTextBoxMove}
                      onTextBoxDoubleClick={handleTextBoxDoubleClick}
                      onTextBoxChangeText={handleTextBoxChangeText}
                      onTextBoxFinishEdit={handleTextBoxFinishEdit}
                      onTextBoxResizePointerDown={handleStartTextBoxResize}
                      onImagePointerDown={handleStartImageMove}
                      onImageResizePointerDown={handleStartImageResize}
                    />
                  );
                })}

                {showAllPagesStack && (
                  <button
                    type="button"
                    onClick={handleAddPage}
                    className="inline-flex items-center gap-1.5 px-4 py-2 skewl-tactile-btn skewl-surface text-xs font-bold opacity-85 hover:opacity-100 shrink-0"
                    style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Page {pages.length + 1}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Samsung Notes-style Centered Low-Opacity Tool Switch Squircle HUD */}
          {toolHud && (
            <div
              key={toolHud.seq}
              className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center"
            >
              <div
                className="skewl-hud-squircle w-20 h-20 rounded-[24px] flex flex-col items-center justify-center gap-1 shadow-2xl border backdrop-blur-sm"
                style={{
                  backgroundColor: isDarkPaper
                    ? 'rgba(30, 24, 19, 0.72)'
                    : 'rgba(250, 246, 236, 0.78)',
                  borderColor: 'var(--accent-gold)',
                  color: 'var(--accent-gold)',
                }}
              >
                {renderHudIcon(toolHud.kind)}
                <span className="text-[10px] font-mono-eng font-bold tracking-wide leading-none">
                  {toolHud.label}
                </span>
              </div>
            </div>
          )}

          {/* Contextual Selection Pill */}
          {(selectedGroup || selectedComp || selectedWire || selectedTextBox || selectedImage) && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 skewl-card px-2.5 py-1.5 flex flex-wrap items-center gap-2 text-[11px] shadow-lg max-w-[94%]"
              style={{ borderColor: 'var(--accent-gold)' }}
            >
              {selectedGroup ? (
                <>
                  <span className="font-mono-eng font-bold" style={{ color: 'var(--accent-gold)' }}>
                    Selection (
                    {[
                      (selectedGroup.strokeIds?.length ?? 0) > 0
                        ? `${selectedGroup.strokeIds?.length}s`
                        : '',
                      (selectedGroup.textBoxIds?.length ?? 0) > 0
                        ? `${selectedGroup.textBoxIds?.length}t`
                        : '',
                      (selectedGroup.imageIds?.length ?? 0) > 0
                        ? `${selectedGroup.imageIds?.length}img`
                        : '',
                      selectedGroup.compIds.length > 0 ? `${selectedGroup.compIds.length}p` : '',
                      selectedGroup.wireIds.length > 0 ? `${selectedGroup.wireIds.length}w` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    )
                  </span>
                  {(selectedGroup.strokeIds?.length ?? 0) > 0 && (
                    <div className="flex items-center gap-1 border-x px-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                      {inkPalette.slice(0, 5).map((ink) => (
                        <button
                          key={ink.id}
                          type="button"
                          title={`Recolor strokes (${ink.label})`}
                          onClick={() => {
                            const sIds = selectedGroup.strokeIds ?? [];
                            pushPageSnapshot((pg) =>
                              recolorSelectedStrokes(pg, sIds, ink.id, ink.hex),
                            );
                          }}
                          style={{ backgroundColor: ink.hex }}
                          className="w-4 h-4 rounded-full border border-black/30 hover:scale-110 transition-transform"
                        />
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const sIds = selectedGroup.strokeIds ?? [];
                      const tIds = selectedGroup.textBoxIds ?? [];
                      const iIds = selectedGroup.imageIds ?? [];
                      const dup = duplicateCircuitGroup(
                        currentPage,
                        selectedGroup.compIds,
                        selectedGroup.wireIds,
                        GRID_SIZE * 2,
                        GRID_SIZE * 2,
                        sIds,
                        tIds,
                        iIds,
                      );
                      pushPageSnapshot(() => dup.nextPage);
                      setSelectedGroup({
                        compIds: dup.newCompIds,
                        wireIds: dup.newWireIds,
                        strokeIds: dup.newStrokeIds,
                        textBoxIds: dup.newTextBoxIds,
                        imageIds: dup.newImageIds,
                        bounds: getCircuitGroupBounds(
                          dup.newCompIds,
                          dup.newWireIds,
                          dup.nextPage,
                          dup.newStrokeIds,
                          dup.newTextBoxIds,
                          dup.newImageIds,
                        ),
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold"
                    title="Duplicate selection (Ctrl+C / Ctrl+V)"
                  >
                    <Copy className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteSelection();
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold"
                    style={{ color: 'var(--accent-terracotta)' }}
                    title="Delete selection (Del / Backspace)"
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
              ) : selectedTextBox ? (
                <>
                  <span className="font-mono-eng font-bold" style={{ color: 'var(--accent-gold)' }}>
                    Text
                  </span>
                  <div className="flex items-center gap-0.5 skewl-plaque p-0.5 text-[10px] font-bold">
                    {(
                      [
                        ['plain', 'Plain'],
                        ['heading', 'Heading'],
                        ['callout', 'Callout'],
                      ] as const
                    ).map(([stId, stLbl]) => (
                      <button
                        key={stId}
                        type="button"
                        onClick={() => {
                          pushPageSnapshot((pg) => ({
                            ...pg,
                            textBoxes: (pg.textBoxes ?? []).map((tb) =>
                              tb.id === selectedTextBox.id ? { ...tb, style: stId } : tb,
                            ),
                          }));
                        }}
                        className={`px-1.5 py-0.5 rounded ${
                          (selectedTextBox.style ?? 'plain') === stId
                            ? 'skewl-accent-bg text-white'
                            : 'opacity-75'
                        }`}
                      >
                        {stLbl}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-0.5 skewl-plaque p-0.5 text-[10px] font-mono-eng font-bold">
                    {(
                      [
                        ['S', 13],
                        ['M', 16],
                        ['L', 20],
                        ['XL', 26],
                      ] as const
                    ).map(([szLbl, szPx]) => (
                      <button
                        key={szLbl}
                        type="button"
                        onClick={() => {
                          pushPageSnapshot((pg) => ({
                            ...pg,
                            textBoxes: (pg.textBoxes ?? []).map((tb) =>
                              tb.id === selectedTextBox.id ? { ...tb, fontSize: szPx } : tb,
                            ),
                          }));
                        }}
                        className={`px-1.5 py-0.5 rounded ${
                          selectedTextBox.fontSize === szPx ? 'skewl-accent-bg text-white' : 'opacity-75'
                        }`}
                      >
                        {szLbl}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      pushPageSnapshot((pg) => ({
                        ...pg,
                        textBoxes: (pg.textBoxes ?? []).map((tb) =>
                          tb.id === selectedTextBox.id ? { ...tb, bold: !tb.bold } : tb,
                        ),
                      }));
                    }}
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                      selectedTextBox.bold ? 'skewl-accent-bg text-white border-transparent' : 'skewl-surface'
                    }`}
                    title="Toggle bold"
                  >
                    B
                  </button>
                  <div className="flex items-center gap-1">
                    {inkPalette.slice(0, 5).map((ink) => (
                      <button
                        key={ink.id}
                        type="button"
                        title={ink.label}
                        onClick={() => {
                          pushPageSnapshot((pg) => ({
                            ...pg,
                            textBoxes: (pg.textBoxes ?? []).map((tb) =>
                              tb.id === selectedTextBox.id
                                ? { ...tb, inkId: ink.id, color: ink.hex }
                                : tb,
                            ),
                          }));
                        }}
                        style={{
                          backgroundColor: ink.hex,
                          outline:
                            selectedTextBox.color === ink.hex
                              ? '2px solid var(--accent-gold)'
                              : 'none',
                          outlineOffset: '1px',
                        }}
                        className="w-4 h-4 rounded-full border border-black/30"
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      textEditUndoPushedRef.current = null;
                      setEditingTextBoxId(selectedTextBox.id);
                    }}
                    className="px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSelection()}
                    className="p-1 skewl-tactile-btn skewl-surface font-bold"
                    style={{ color: 'var(--accent-terracotta)' }}
                    title="Delete text box"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </>
              ) : selectedImage ? (
                <>
                  <span className="font-mono-eng font-bold" style={{ color: 'var(--accent-gold)' }}>
                    Image ({Math.round(selectedImage.width)}×{Math.round(selectedImage.height)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const clone: ScratchImageItem = {
                        ...selectedImage,
                        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                        x: selectedImage.x + 24,
                        y: selectedImage.y + 24,
                      };
                      pushPageSnapshot((pg) => ({
                        ...pg,
                        images: [...(pg.images ?? []), clone],
                      }));
                      setSelectedImageId(clone.id);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold"
                  >
                    <Copy className="w-3 h-3" style={{ color: 'var(--accent)' }} />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSelection()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 skewl-tactile-btn skewl-surface font-bold"
                    style={{ color: 'var(--accent-terracotta)' }}
                    title="Delete image"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                </>
              ) : selectedComp ? (
                <>
                  <span
                    className="font-mono-eng font-bold shrink-0"
                    style={{ color: 'var(--accent-gold)' }}
                  >
                    {ALL_SCRATCH_STAMP_META.find((m) => m.kind === selectedComp.kind)?.shortLabel}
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
                                  c.id === selectedComp.id ? { ...c, label: val, labelLocked: true } : c,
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
                    onClick={() => rotateCompOnPage(pageIdx, selectedComp.id)}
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
                    title="Delete component (Del / Backspace)"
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
                      title="Delete wire (Del / Backspace)"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </>
                )
              )}
            </div>
          )}

          {/* Toasts */}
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
          )}
          </div>
        </div>

        {/* Floating Resize Handles */}
        {!isStandalone && dockMode === 'float' && (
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
              title="Resize window"
            />
          </>
        )}
      </section>
    </>
  );
};
