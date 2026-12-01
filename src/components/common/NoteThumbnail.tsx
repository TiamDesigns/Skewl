import React, { useEffect, useRef } from 'react';
import {
  isScratchpadEmpty,
  loadPageImages,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  renderPageToCanvas,
  type SavedScratchpad,
  type ScratchPageData,
} from '../../engine/scratchpadStore';

interface NoteThumbnailProps {
  pad: SavedScratchpad;
  className?: string;
}

const THUMB_W = 320;
const THUMB_H = 220;

function computeThumbSourceBounds(page: ScratchPageData): { w: number; h: number } {
  let maxX = PAGE_WIDTH;
  let maxY = PAGE_HEIGHT;
  for (const s of page.strokes) {
    for (const pt of s.points) {
      if (pt.x + 36 > maxX) maxX = pt.x + 36;
      if (pt.y + 36 > maxY) maxY = pt.y + 36;
    }
  }
  for (const c of page.components) {
    if (c.x + 72 > maxX) maxX = c.x + 72;
    if (c.y + 72 > maxY) maxY = c.y + 72;
  }
  for (const w of page.wires ?? []) {
    for (const pt of w.points) {
      if (pt.x + 36 > maxX) maxX = pt.x + 36;
      if (pt.y + 36 > maxY) maxY = pt.y + 36;
    }
  }
  for (const tb of page.textBoxes ?? []) {
    if (tb.x + tb.width + 24 > maxX) maxX = tb.x + tb.width + 24;
    if (tb.y + 120 > maxY) maxY = tb.y + 120;
  }
  for (const im of page.images ?? []) {
    if (im.x + im.width + 24 > maxX) maxX = im.x + im.width + 24;
    if (im.y + im.height + 24 > maxY) maxY = im.y + im.height + 24;
  }
  return {
    w: Math.min(PAGE_WIDTH * 2, Math.max(PAGE_WIDTH, maxX)),
    h: Math.min(PAGE_HEIGHT * 2, Math.max(PAGE_HEIGHT, maxY)),
  };
}

export const NoteThumbnail: React.FC<NoteThumbnailProps> = React.memo(({ pad, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const firstPage = pad.pages[0] ?? { strokes: [], components: [], wires: [] };
  const empty = isScratchpadEmpty({ pages: [firstPage] });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    canvas.width = THUMB_W * dpr;
    canvas.height = THUMB_H * dpr;

    const drawWithImages = (loadedImages?: Map<string, HTMLImageElement>) => {
      if (cancelled) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const src = computeThumbSourceBounds(firstPage);
      const scale = Math.min(THUMB_W / src.w, THUMB_H / src.h);
      const drawW = Math.round(THUMB_W / scale);
      const drawH = Math.round(THUMB_H / scale);

      ctx.save();
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
      renderPageToCanvas(
        ctx,
        firstPage,
        drawW,
        drawH,
        pad.pattern,
        pad.tone,
        loadedImages,
        1,
      );
      ctx.restore();
    };

    drawWithImages();
    if (firstPage.images && firstPage.images.length > 0) {
      void loadPageImages(firstPage).then((imgMap) => {
        drawWithImages(imgMap);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [firstPage, pad.pattern, pad.tone, pad.updatedAt]);

  return (
    <div
      className={`relative overflow-hidden rounded-lg border ${className}`}
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: pad.tone === 'dark' ? '#16120E' : '#FAF8F2',
      }}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-36 object-cover block"
        aria-label={`Preview of ${pad.title}`}
      />
      {empty && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-[10px] font-mono-eng opacity-45"
          style={{ color: pad.tone === 'dark' ? '#E6DEC8' : '#2B231D' }}
        >
          Blank Page
        </div>
      )}
      {pad.pages.length > 1 && (
        <span
          className="pointer-events-none absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[9px] font-mono-eng font-bold border shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-color)',
            color: 'var(--text-main)',
          }}
        >
          {pad.pages.length} pages
        </span>
      )}
    </div>
  );
});

NoteThumbnail.displayName = 'NoteThumbnail';
