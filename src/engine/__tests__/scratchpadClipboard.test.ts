import { describe, expect, it } from 'vitest';
import {
  buildScratchpadClipboardPayload,
  deleteCircuitGroup,
  findItemsInMarqueeRect,
  GRID_SIZE,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  parseScratchpadClipboard,
  pasteScratchpadClipboard,
  SCRATCHPAD_CLIPBOARD_PREFIX,
  serializeScratchpadClipboard,
  type ScratchPageData,
} from '../scratchpadStore';

function makeSamplePage(): ScratchPageData {
  return {
    strokes: [],
    components: [
      { id: 'c1', kind: 'vsource', x: 96, y: 144, rotation: 90, label: '12V' },
      { id: 'c2', kind: 'resistor', x: 192, y: 96, rotation: 0, label: '4Ω' },
      { id: 'c3', kind: 'capacitor', x: 528, y: 384, rotation: 180, label: '2mF', labelLocked: true },
    ],
    wires: [
      {
        id: 'w1',
        points: [
          { x: 96, y: 120 },
          { x: 96, y: 96 },
          { x: 168, y: 96 },
        ],
        inkId: 'ink',
        color: '#1E1915',
      },
      {
        id: 'w2',
        points: [
          { x: 480, y: 384 },
          { x: 504, y: 384 },
        ],
      },
    ],
  };
}

describe('ScratchPad Clipboard, Delete & Marquee Selection', () => {
  it('builds clipboard payloads for single component, single wire, circuit group, and returns null when empty', () => {
    const page = makeSamplePage();

    expect(buildScratchpadClipboardPayload(page, [], [])).toBeNull();
    expect(buildScratchpadClipboardPayload(page, ['missing'], ['also-missing'])).toBeNull();

    const singleComp = buildScratchpadClipboardPayload(page, ['c1'], []);
    expect(singleComp).not.toBeNull();
    expect(singleComp!.components).toHaveLength(1);
    expect(singleComp!.wires).toHaveLength(0);
    expect(singleComp!.components[0].label).toBe('12V');

    const singleWire = buildScratchpadClipboardPayload(page, [], ['w1']);
    expect(singleWire).not.toBeNull();
    expect(singleWire!.components).toHaveLength(0);
    expect(singleWire!.wires).toHaveLength(1);
    expect(singleWire!.wires[0].points).toHaveLength(3);

    const groupPayload = buildScratchpadClipboardPayload(page, ['c1', 'c2'], ['w1']);
    expect(groupPayload).not.toBeNull();
    expect(groupPayload!.components.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(groupPayload!.wires.map((w) => w.id)).toEqual(['w1']);
    expect(groupPayload!.bounds.minX).toBeLessThan(groupPayload!.bounds.maxX);
  });

  it('serializes and parses clipboard text round-trip while rejecting invalid payloads', () => {
    const page = makeSamplePage();
    const payload = buildScratchpadClipboardPayload(page, ['c1', 'c3'], ['w1'])!;
    const raw = serializeScratchpadClipboard(payload);
    expect(raw.startsWith(SCRATCHPAD_CLIPBOARD_PREFIX)).toBe(true);

    const parsed = parseScratchpadClipboard(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.version).toBe(1);
    expect(parsed!.components).toEqual(payload.components);
    expect(parsed!.wires).toEqual(payload.wires);

    // Also supports bare version-1 JSON without prefix
    const bareJson = raw.slice(SCRATCHPAD_CLIPBOARD_PREFIX.length);
    expect(parseScratchpadClipboard(bareJson)?.components).toHaveLength(2);

    // Rejects arbitrary plain text, corrupted JSON, unknown versions, or empty items
    expect(parseScratchpadClipboard('')).toBeNull();
    expect(parseScratchpadClipboard('hello world')).toBeNull();
    expect(parseScratchpadClipboard(`${SCRATCHPAD_CLIPBOARD_PREFIX}{bad json`)).toBeNull();
    expect(
      parseScratchpadClipboard(JSON.stringify({ version: 2, components: [], wires: [] })),
    ).toBeNull();
    expect(
      parseScratchpadClipboard(
        JSON.stringify({
          version: 1,
          components: [{ id: 'bad', kind: 'unknown-part', x: 10, y: 10, rotation: 0, label: 'x' }],
          wires: [{ id: 'badw', points: [{ x: 10, y: 10 }] }],
        }),
      ),
    ).toBeNull();
  });

  it('pastes with unique IDs across consecutive pastes, preserves attributes, and clamps inside page bounds', () => {
    const page = makeSamplePage();
    const payload = buildScratchpadClipboardPayload(page, ['c1', 'c2'], ['w1'])!;

    const first = pasteScratchpadClipboard(page, payload, GRID_SIZE * 2, GRID_SIZE * 2, PAGE_WIDTH, PAGE_HEIGHT);
    expect(first.newCompIds).toHaveLength(2);
    expect(first.newWireIds).toHaveLength(1);
    expect(first.newCompIds[0]).not.toBe('c1');
    expect(first.newWireIds[0]).not.toBe('w1');

    const pastedC1 = first.nextPage.components.find((c) => c.id === first.newCompIds[0])!;
    expect(pastedC1.x).toBe(96 + GRID_SIZE * 2);
    expect(pastedC1.y).toBe(144 + GRID_SIZE * 2);
    expect(pastedC1.rotation).toBe(90);
    expect(pastedC1.label).toBe('12V');

    const second = pasteScratchpadClipboard(
      first.nextPage,
      payload,
      GRID_SIZE * 4,
      GRID_SIZE * 4,
      PAGE_WIDTH,
      PAGE_HEIGHT,
    );
    expect(second.newCompIds[0]).not.toBe(first.newCompIds[0]);
    expect(second.newWireIds[0]).not.toBe(first.newWireIds[0]);

    // Edge clamping preserves uniform group translation when pasted near boundary
    const nearEdgePage: ScratchPageData = {
      strokes: [],
      components: [
        { id: 'ec1', kind: 'resistor', x: PAGE_WIDTH - 48, y: PAGE_HEIGHT - 48, rotation: 0, label: 'R1' },
        { id: 'ec2', kind: 'node', x: PAGE_WIDTH - 24, y: PAGE_HEIGHT - 48, rotation: 0, label: 'v1' },
      ],
      wires: [
        {
          id: 'ew1',
          points: [
            { x: PAGE_WIDTH - 72, y: PAGE_HEIGHT - 48 },
            { x: PAGE_WIDTH - 24, y: PAGE_HEIGHT - 48 },
          ],
          color: '#2563EB',
        },
      ],
    };
    const edgePayload = buildScratchpadClipboardPayload(nearEdgePage, ['ec1', 'ec2'], ['ew1'])!;
    const edgePasted = pasteScratchpadClipboard(
      nearEdgePage,
      edgePayload,
      GRID_SIZE * 4,
      GRID_SIZE * 4,
      PAGE_WIDTH,
      PAGE_HEIGHT,
    );
    const ec1New = edgePasted.nextPage.components.find((c) => c.id === edgePasted.newCompIds[0])!;
    const ec2New = edgePasted.nextPage.components.find((c) => c.id === edgePasted.newCompIds[1])!;
    expect(ec2New.x - ec1New.x).toBe(24);
    expect(ec2New.x).toBeLessThanOrEqual(PAGE_WIDTH - GRID_SIZE);
    expect(ec1New.y).toBeLessThanOrEqual(PAGE_HEIGHT - GRID_SIZE);
  });

  it('deletes selected components and wires via deleteCircuitGroup', () => {
    const page = makeSamplePage();
    const next = deleteCircuitGroup(page, ['c1', 'c2'], ['w1']);
    expect(next.components.map((c) => c.id)).toEqual(['c3']);
    expect((next.wires ?? []).map((w) => w.id)).toEqual(['w2']);
  });

  it('matches intersecting components and wires inside marquee rectangles (including segment crossings)', () => {
    const page = makeSamplePage();

    // Box around first circuit group + segment of w1 crossing without endpoints strictly inside
    const partialWireRect = { minX: 110, minY: 80, maxX: 150, maxY: 110 };
    const hit1 = findItemsInMarqueeRect(page, partialWireRect);
    expect(hit1.wireIds).toEqual(['w1']);
    expect(hit1.compIds).toEqual([]);

    // Normalized even if coordinates are reversed (bottom-right to top-left drag)
    const fullGroupHit = findItemsInMarqueeRect(page, {
      minX: 230,
      minY: 180,
      maxX: 80,
      maxY: 70,
    });
    expect(fullGroupHit.compIds).toEqual(['c1', 'c2']);
    expect(fullGroupHit.wireIds).toEqual(['w1']);
  });
});
