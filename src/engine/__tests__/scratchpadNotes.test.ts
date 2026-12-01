import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildScratchpadClipboardPayload,
  deleteCircuitGroup,
  doesStrokeIntersectStroke,
  duplicateCircuitGroup,
  duplicateScratchpadInLibrary,
  eraseStrokesAtPoints,
  exportScratchpadToJson,
  extractScratchpadSearchText,
  findItemsInMarqueeRect,
  findStrokeAtPoint,
  getCircuitGroupBounds,
  GRID_SIZE,
  inferDefaultToolkit,
  isScratchpadEmpty,
  normalizeScratchpadCourseMeta,
  parseImportedScratchpadJson,
  parseScratchpadClipboard,
  pasteScratchpadClipboard,
  recolorSelectedStrokes,
  resizeCircuitGroup,
  saveScratchpadToLibrarySafe,
  serializeScratchpadClipboard,
  translateCircuitGroup,
  updateScratchpadMetaInLibrary,
  type SavedScratchpad,
  type ScratchPageData,
  type Stroke,
} from '../scratchpadStore';

function createRichPage(): ScratchPageData {
  return {
    strokes: [
      {
        id: 'st-1',
        tool: 'pen',
        penStyle: 'fountain',
        inkId: 'ink',
        color: '#1E1915',
        width: 3,
        points: [
          { x: 40, y: 40, p: 0.5 },
          { x: 140, y: 40, p: 0.7 },
          { x: 140, y: 110, p: 0.6 },
        ],
      },
      {
        id: 'st-2',
        tool: 'highlighter',
        inkId: 'gold',
        color: '#E5A93B',
        width: 4,
        points: [
          { x: 420, y: 360, p: 0.5 },
          { x: 520, y: 360, p: 0.5 },
        ],
      },
    ],
    components: [
      { id: 'c1', kind: 'resistor', x: 96, y: 192, rotation: 0, label: 'R1' },
      { id: 'm1', kind: 'xy-axes', x: 560, y: 380, rotation: 0, label: 'Graph 1' },
    ],
    wires: [
      {
        id: 'w1',
        points: [
          { x: 48, y: 192 },
          { x: 72, y: 192 },
        ],
        inkId: 'ink',
        color: '#1E1915',
      },
    ],
    textBoxes: [
      {
        id: 'tb-1',
        x: 60,
        y: 260,
        width: 180,
        text: 'Ohm Law: V = I * R\nSolve for node A',
        fontSize: 16,
        inkId: 'blue',
        color: '#2563EB',
        bold: true,
        style: 'callout',
      },
    ],
    images: [
      {
        id: 'im-1',
        x: 420,
        y: 60,
        width: 160,
        height: 120,
        dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      },
    ],
  };
}

describe('Scratchpad Notes & Multimodal Canvas Operations', () => {
  const origLocalStorage = (globalThis as { localStorage?: Storage }).localStorage;

  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
        clear: () => {
          store.clear();
        },
        key: (i: number) => Array.from(store.keys())[i] ?? null,
        get length() {
          return store.size;
        },
      } as Storage,
    });
  });

  afterEach(() => {
    if (origLocalStorage === undefined) {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    } else {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        writable: true,
        value: origLocalStorage,
      });
    }
  });

  it('detects stroke hits and erases whole strokes at eraser path without erasing missed strokes', () => {
    const page = createRichPage();
    const hit = findStrokeAtPoint({ x: 90, y: 42 }, page.strokes, 10);
    expect(hit?.id).toBe('st-1');
    expect(findStrokeAtPoint({ x: 260, y: 200 }, page.strokes, 10)).toBeNull();

    const eraserPath = [
      { x: 95, y: 30, p: 0.5 },
      { x: 95, y: 55, p: 0.5 },
    ];
    expect(doesStrokeIntersectStroke(eraserPath, page.strokes[0], 8)).toBe(true);
    expect(doesStrokeIntersectStroke(eraserPath, page.strokes[1], 8)).toBe(false);

    const erased = eraseStrokesAtPoints(page.strokes, eraserPath, 8);
    expect(erased.removedCount).toBe(1);
    expect(erased.strokes.map((s) => s.id)).toEqual(['st-2']);
  });

  it('ignores eraser strokes when testing hits and recolors selected strokes only', () => {
    const eraserStroke: Stroke = {
      id: 'st-eraser',
      tool: 'eraser',
      inkId: 'ink',
      color: '#000',
      width: 6,
      points: [
        { x: 10, y: 10, p: 0.5 },
        { x: 30, y: 10, p: 0.5 },
      ],
    };
    const penStroke: Stroke = {
      id: 'st-pen',
      tool: 'pen',
      inkId: 'ink',
      color: '#1E1915',
      width: 3,
      points: [
        { x: 10, y: 10, p: 0.5 },
        { x: 30, y: 10, p: 0.5 },
      ],
    };
    expect(doesStrokeIntersectStroke([{ x: 20, y: 10, p: 0.5 }], eraserStroke, 10)).toBe(false);

    const page: ScratchPageData = {
      strokes: [penStroke, eraserStroke],
      components: [],
    };
    const recolored = recolorSelectedStrokes(page, ['st-pen'], 'crimson', '#C85A48');
    expect(recolored.strokes[0].inkId).toBe('crimson');
    expect(recolored.strokes[0].color).toBe('#C85A48');
    expect(recolored.strokes[1].color).toBe('#000');
  });

  it('selects, moves, resizes, duplicates, deletes, and copies/pastes unified objects across strokes, textBoxes, images, parts, and wires', () => {
    const page = createRichPage();

    // Marquee enclosing st-1, c1, w1, tb-1, im-1 (excluding st-2 at y=360 and m1 at y=260,x=300)
    const found = findItemsInMarqueeRect(page, { minX: 20, minY: 20, maxX: 250, maxY: 320 });
    expect(found.strokeIds).toEqual(['st-1']);
    expect(found.compIds).toEqual(['c1']);
    expect(found.wireIds).toEqual(['w1']);
    expect(found.textBoxIds).toEqual(['tb-1']);
    expect(found.imageIds).toEqual([]);

    const allFound = findItemsInMarqueeRect(page, { minX: 0, minY: 0, maxX: 700, maxY: 500 });
    expect(allFound.strokeIds).toEqual(['st-1', 'st-2']);
    expect(allFound.imageIds).toEqual(['im-1']);
    expect(allFound.textBoxIds).toEqual(['tb-1']);
    expect(allFound.compIds).toEqual(['c1', 'm1']);

    const bounds = getCircuitGroupBounds(['c1'], ['w1'], page, ['st-1'], ['tb-1'], ['im-1']);
    expect(bounds.minX).toBeLessThanOrEqual(40);
    expect(bounds.maxX).toBeGreaterThanOrEqual(580);

    const moved = translateCircuitGroup(page, ['c1'], ['w1'], 24, 24, ['st-1'], ['tb-1'], ['im-1']);
    expect(moved.strokes[0].points[0]).toMatchObject({ x: 64, y: 64 });
    expect(moved.strokes[1].points[0]).toMatchObject({ x: 420, y: 360 });
    expect(moved.textBoxes?.[0]).toMatchObject({ x: 84, y: 284 });
    expect(moved.images?.[0]).toMatchObject({ x: 444, y: 84 });

    const targetBounds = {
      minX: bounds.minX,
      minY: bounds.minY,
      maxX: bounds.minX + bounds.width * 1.2,
      maxY: bounds.minY + bounds.height * 1.2,
      width: bounds.width * 1.2,
      height: bounds.height * 1.2,
    };
    const resized = resizeCircuitGroup(
      page,
      ['c1'],
      ['w1'],
      bounds,
      targetBounds,
      false,
      ['st-1'],
      ['tb-1'],
      ['im-1'],
    );
    expect(resized.images![0].width).toBeGreaterThan(160);
    expect(resized.textBoxes![0].width).toBeGreaterThan(180);

    const dup = duplicateCircuitGroup(
      page,
      ['c1'],
      ['w1'],
      GRID_SIZE,
      GRID_SIZE,
      ['st-1'],
      ['tb-1'],
      ['im-1'],
    );
    expect(dup.nextPage.strokes).toHaveLength(3);
    expect(dup.nextPage.textBoxes).toHaveLength(2);
    expect(dup.nextPage.images).toHaveLength(2);
    expect(dup.newStrokeIds).toHaveLength(1);
    expect(dup.newTextBoxIds).toHaveLength(1);
    expect(dup.newImageIds).toHaveLength(1);

    const payload = buildScratchpadClipboardPayload(
      page,
      ['c1', 'm1'],
      ['w1'],
      ['st-1'],
      ['tb-1'],
      ['im-1'],
    );
    expect(payload).not.toBeNull();
    const parsed = parseScratchpadClipboard(serializeScratchpadClipboard(payload!));
    expect(parsed).not.toBeNull();
    const pasted = pasteScratchpadClipboard(page, parsed!, 32, 32, 960, 720);
    expect(pasted.newCompIds).toHaveLength(2);
    expect(pasted.newStrokeIds).toHaveLength(1);
    expect(pasted.newTextBoxIds).toHaveLength(1);
    expect(pasted.newImageIds).toHaveLength(1);

    const afterDelete = deleteCircuitGroup(page, ['c1'], ['w1'], ['st-1'], ['tb-1'], ['im-1']);
    expect(afterDelete.strokes.map((s) => s.id)).toEqual(['st-2']);
    expect(afterDelete.components.map((c) => c.id)).toEqual(['m1']);
    expect(afterDelete.wires).toEqual([]);
    expect(afterDelete.textBoxes).toEqual([]);
    expect(afterDelete.images).toEqual([]);
  });

  it('normalizes legacy notes, infers toolkits, detects blank notes, and extracts searchable text', () => {
    const legacyCircuit: SavedScratchpad = {
      id: 'legacy-1',
      title: 'KVL Mesh Practice',
      updatedAt: 1700000000000,
      contextLabel: 'Mesh & Nodal · Tier 2',
      courseMode: 'circuit',
      pattern: 'grid',
      tone: 'light',
      pages: [createRichPage()],
    };

    const normalized = normalizeScratchpadCourseMeta(legacyCircuit);
    expect(normalized.courseId).toBe('elg-2138');
    expect(normalized.courseCode).toBe('ELG 2138');
    expect(normalized.toolkit).toBe('circuit');
    expect(normalized.createdAt).toBe(1700000000000);

    const legacyStandalone: SavedScratchpad = {
      id: 'legacy-standalone',
      title: 'General Calculus Scratch',
      updatedAt: 1700000000000,
      courseMode: 'circuit',
      pattern: 'blank',
      tone: 'light',
      pages: [createRichPage()],
    };
    expect(normalizeScratchpadCourseMeta(legacyStandalone).courseId).toBeNull();

    expect(inferDefaultToolkit({ courseMode: 'code-trace' })).toBe('code-trace');
    expect(inferDefaultToolkit({ toolkit: 'math', courseMode: 'circuit' })).toBe('math');
    expect(inferDefaultToolkit({ toolkit: 'none', courseMode: 'circuit' })).toBe('none');

    expect(
      isScratchpadEmpty({
        pages: [{ strokes: [], components: [], wires: [], textBoxes: [], images: [] }],
      }),
    ).toBe(true);
    expect(isScratchpadEmpty(normalized)).toBe(false);

    const searchText = extractScratchpadSearchText(normalized);
    expect(searchText).toContain('kvl mesh practice');
    expect(searchText).toContain('elg 2138');
    expect(searchText).toContain('ohm law');
    expect(searchText).toContain('r1');
  });

  it('saves quota-safely, updates metadata, duplicates notes, and round-trips full JSON export/import', () => {
    const note: SavedScratchpad = {
      id: 'pad-notes-1',
      title: 'Stewart Ch 4 Maxima',
      createdAt: 1710000000000,
      updatedAt: 1710000005000,
      courseId: 'custom-calc-2',
      courseCode: 'MAT 1322',
      courseTitle: 'Calculus II',
      courseAccentHex: '#8b5cf6',
      toolkit: 'math',
      pinned: true,
      courseMode: 'circuit',
      pattern: 'dot',
      tone: 'dark',
      pages: [createRichPage()],
    };

    const saveRes = saveScratchpadToLibrarySafe(note);
    expect(saveRes.ok).toBe(true);
    expect(saveRes.library).toHaveLength(1);

    const updated = updateScratchpadMetaInLibrary('pad-notes-1', {
      title: 'Stewart Sec 4.7 Optimization',
      pinned: false,
      courseId: null,
      courseCode: undefined,
    });
    expect(updated[0].title).toBe('Stewart Sec 4.7 Optimization');
    expect(updated[0].pinned).toBe(false);
    expect(updated[0].courseId).toBeNull();

    const dup = duplicateScratchpadInLibrary('pad-notes-1');
    expect(dup.duplicate).not.toBeNull();
    expect(dup.library).toHaveLength(2);
    expect(dup.duplicate?.id).not.toBe('pad-notes-1');
    expect(dup.duplicate?.title).toContain('Copy');

    const json = exportScratchpadToJson(note);
    const imported = parseImportedScratchpadJson(json);
    expect(imported).not.toBeNull();
    expect(imported?.courseId).toBe('custom-calc-2');
    expect(imported?.courseCode).toBe('MAT 1322');
    expect(imported?.toolkit).toBe('math');
    expect(imported?.pinned).toBe(true);
    expect(imported?.pages[0].strokes[0].penStyle).toBe('fountain');
    expect(imported?.pages[0].textBoxes?.[0].text).toContain('Ohm Law');
    expect(imported?.pages[0].images?.[0].width).toBe(160);

    // Quota failure simulation returns ok: false instead of throwing
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
        removeItem: () => {},
        clear: () => {},
        key: () => null,
        length: 0,
      } as Storage,
    });
    const failedSave = saveScratchpadToLibrarySafe(note);
    expect(failedSave.ok).toBe(false);
    expect(failedSave.error).toBeTruthy();
  });
});
