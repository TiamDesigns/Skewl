import type { StrokePoint } from './scratchpadStore';

export type RecognizedShapeKind =
  | 'line'
  | 'curve'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'square'
  | 'rectangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'polygon';

export interface RecognizedShapeResult {
  kind: RecognizedShapeKind;
  label: string;
  points: StrokePoint[];
}

interface Pt2 {
  x: number;
  y: number;
}

function dist(a: Pt2, b: Pt2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function arcLength(pts: Pt2[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += dist(pts[i - 1], pts[i]);
  }
  return len;
}

function perpDist(pt: Pt2, a: Pt2, b: Pt2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return dist(pt, a);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

function resampleOpenPath(pts: Pt2[], count: number): Pt2[] {
  if (pts.length === 0) return [];
  if (pts.length === 1 || count <= 1) return [pts[0]];
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  }
  const total = cum[cum.length - 1];
  if (total < 1e-4) return Array.from({ length: count }, () => ({ ...pts[0] }));

  const out: Pt2[] = [{ ...pts[0] }];
  let seg = 0;
  for (let k = 1; k < count - 1; k++) {
    const target = (k / (count - 1)) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const segLen = Math.max(1e-6, cum[seg + 1] - cum[seg]);
    const t = Math.max(0, Math.min(1, (target - cum[seg]) / segLen));
    out.push({
      x: pts[seg].x + t * (pts[seg + 1].x - pts[seg].x),
      y: pts[seg].y + t * (pts[seg + 1].y - pts[seg].y),
    });
  }
  out.push({ ...pts[pts.length - 1] });
  return out;
}

function pointAtFraction(pts: Pt2[], frac: number): Pt2 {
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const total = cum[cum.length - 1];
  if (total < 1e-4) return pts[0];
  const target = frac * total;
  let seg = 0;
  while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
  const segLen = Math.max(1e-6, cum[seg + 1] - cum[seg]);
  const t = Math.max(0, Math.min(1, (target - cum[seg]) / segLen));
  return {
    x: pts[seg].x + t * (pts[seg + 1].x - pts[seg].x),
    y: pts[seg].y + t * (pts[seg + 1].y - pts[seg].y),
  };
}

function rdpOpen(pts: Pt2[], eps: number): Pt2[] {
  if (pts.length <= 2) return pts;
  let maxD = -1;
  let idx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDist(pts[i], first, last);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = rdpOpen(pts.slice(0, idx + 1), eps);
    const right = rdpOpen(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function toStrokePoints(pts: Pt2[], pressure = 0.55): StrokePoint[] {
  return pts.map((p) => ({
    x: Math.round(p.x * 10) / 10,
    y: Math.round(p.y * 10) / 10,
    p: pressure,
  }));
}

function samplePolygonClosed(vertices: Pt2[], ptsPerEdge = 10): Pt2[] {
  const out: Pt2[] = [];
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    for (let s = 0; s < ptsPerEdge; s++) {
      const t = s / ptsPerEdge;
      out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
    }
  }
  if (vertices.length > 0) {
    out.push({ ...vertices[0] });
  }
  return out;
}

function pruneCollinearClosedVertices(verts: Pt2[], minBendDeg: number, minEdgeLen: number): Pt2[] {
  let curr = [...verts];
  let changed = true;
  while (changed && curr.length > 3) {
    changed = false;
    const n = curr.length;
    for (let i = 0; i < n; i++) {
      const prev = curr[(i - 1 + n) % n];
      const pt = curr[i];
      const next = curr[(i + 1) % n];
      if (dist(prev, pt) < minEdgeLen) {
        curr.splice(i, 1);
        changed = true;
        break;
      }
      const dToLine = perpDist(pt, prev, next);
      const v1x = pt.x - prev.x;
      const v1y = pt.y - prev.y;
      const v2x = next.x - pt.x;
      const v2y = next.y - pt.y;
      const l1 = Math.hypot(v1x, v1y);
      const l2 = Math.hypot(v2x, v2y);
      if (l1 > 1e-3 && l2 > 1e-3) {
        const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
        const bendDeg = (Math.acos(cos) * 180) / Math.PI;
        if (bendDeg < minBendDeg || dToLine < 5) {
          curr.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
  }
  return curr;
}

function meanPolygonDistance(samples: Pt2[], vertices: Pt2[]): number {
  if (samples.length === 0 || vertices.length < 3) return Infinity;
  let sq = 0;
  for (const s of samples) {
    let best = Infinity;
    for (let i = 0; i < vertices.length; i++) {
      const d = perpDist(s, vertices[i], vertices[(i + 1) % vertices.length]);
      if (d < best) best = d;
    }
    sq += best * best;
  }
  return Math.sqrt(sq / samples.length);
}

function medianPressure(points: StrokePoint[]): number {
  if (points.length === 0) return 0.55;
  const sorted = points.map((p) => p.p).sort((a, b) => a - b);
  return Math.max(0.35, Math.min(0.85, sorted[Math.floor(sorted.length / 2)]));
}

/**
 * Recognizes a hand-drawn ink stroke held still at the end and converts it into a crisp
 * geometric shape (line, curve, circle, ellipse, triangle, square, rectangle, diamond, pentagon, hexagon).
 */
export function recognizeAndStraightenStroke(points: StrokePoint[]): RecognizedShapeResult | null {
  if (points.length < 5) return null;

  const totalLen = arcLength(points);
  if (totalLen < 28) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const diag = Math.hypot(w, h);
  if (diag < 22) return null;

  const pressure = medianPressure(points);
  const p0 = points[0];
  const pLast = points[points.length - 1];
  const chord = dist(p0, pLast);

  const isClosed = chord <= Math.max(28, diag * 0.28) && totalLen >= diag * 1.75;

  if (!isClosed) {
    // 1) Straight line test
    let maxDev = 0;
    for (const pt of points) {
      const d = perpDist(pt, p0, pLast);
      if (d > maxDev) maxDev = d;
    }
    if (chord >= 20 && maxDev <= Math.max(9, chord * 0.085) && totalLen <= chord * 1.2) {
      let endX = pLast.x;
      let endY = pLast.y;
      const dx = endX - p0.x;
      const dy = endY - p0.y;
      const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const snappedDeg = Math.round(deg / 45) * 45;
      if (Math.abs(deg - snappedDeg) <= 7.5) {
        const rad = (snappedDeg * Math.PI) / 180;
        endX = p0.x + chord * Math.cos(rad);
        endY = p0.y + chord * Math.sin(rad);
      }
      const linePts = resampleOpenPath([p0, { x: endX, y: endY }], 12);
      return {
        kind: 'line',
        label: 'Line',
        points: toStrokePoints(linePts, pressure),
      };
    }

    // 2) Smooth single-bend curve (quadratic Bezier fit)
    if (chord >= 16) {
      const midPt = pointAtFraction(points, 0.5);
      const ctrl: Pt2 = {
        x: 2 * midPt.x - 0.5 * (p0.x + pLast.x),
        y: 2 * midPt.y - 0.5 * (p0.y + pLast.y),
      };
      const bezSamples: Pt2[] = [];
      for (let i = 0; i <= 32; i++) {
        const t = i / 32;
        const mt = 1 - t;
        bezSamples.push({
          x: mt * mt * p0.x + 2 * mt * t * ctrl.x + t * t * pLast.x,
          y: mt * mt * p0.y + 2 * mt * t * ctrl.y + t * t * pLast.y,
        });
      }
      let sqErr = 0;
      const uniformSrc = resampleOpenPath(points, 33);
      for (const sp of uniformSrc) {
        let minD = Infinity;
        for (let i = 1; i < bezSamples.length; i++) {
          const d = perpDist(sp, bezSamples[i - 1], bezSamples[i]);
          if (d < minD) minD = d;
        }
        sqErr += minD * minD;
      }
      const rms = Math.sqrt(sqErr / uniformSrc.length);
      if (rms <= Math.max(12, diag * 0.115)) {
        return {
          kind: 'curve',
          label: 'Curve',
          points: toStrokePoints(bezSamples, pressure),
        };
      }
    }

    return null;
  }

  // CLOSED SHAPE RECOGNITION
  const closedLoopRaw: Pt2[] = [...points, p0];
  const samples = resampleOpenPath(closedLoopRaw, 64).slice(0, 64);

  // Compute centroid & covariance for ellipse fit + farthest-corner anchor
  let cx = 0;
  let cy = 0;
  for (const s of samples) {
    cx += s.x;
    cy += s.y;
  }
  cx /= samples.length;
  cy /= samples.length;

  let cxx = 0;
  let cyy = 0;
  let cxy = 0;
  let farIdx = 0;
  let farDist = -1;
  for (let i = 0; i < samples.length; i++) {
    const ux = samples[i].x - cx;
    const uy = samples[i].y - cy;
    cxx += ux * ux;
    cyy += uy * uy;
    cxy += ux * uy;
    const d = ux * ux + uy * uy;
    if (d > farDist) {
      farDist = d;
      farIdx = i;
    }
  }
  cxx /= samples.length;
  cyy /= samples.length;
  cxy /= samples.length;

  let theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const thetaDeg = (theta * 180) / Math.PI;
  const snappedAxisDeg = Math.round(thetaDeg / 90) * 90;
  if (Math.abs(thetaDeg - snappedAxisDeg) <= 12) {
    theta = (snappedAxisDeg * Math.PI) / 180;
  }

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  let meanU2 = 0;
  let meanV2 = 0;
  for (const s of samples) {
    const ux = s.x - cx;
    const uy = s.y - cy;
    const u = ux * cosT + uy * sinT;
    const v = -ux * sinT + uy * cosT;
    meanU2 += u * u;
    meanV2 += v * v;
  }
  // For points uniformly distributed around an ellipse, E[u^2] = rx^2 / 2
  const rx = Math.max(8, Math.sqrt((2 * meanU2) / samples.length));
  const ry = Math.max(8, Math.sqrt((2 * meanV2) / samples.length));

  let ellipseSqErr = 0;
  for (const s of samples) {
    const ux = s.x - cx;
    const uy = s.y - cy;
    const u = ux * cosT + uy * sinT;
    const v = -ux * sinT + uy * cosT;
    const radialNorm = Math.hypot(u / rx, v / ry) - 1;
    ellipseSqErr += radialNorm * radialNorm;
  }
  const ellipseNormRms = Math.sqrt(ellipseSqErr / samples.length);

  // Rotate closed loop so seam starts at a sharp corner farthest from centroid
  const rotated = [...samples.slice(farIdx), ...samples.slice(0, farIdx), samples[farIdx]];
  const eps = Math.max(7, diag * 0.068);
  const rawRdp = rdpOpen(rotated, eps);
  let polyVerts = rawRdp.slice(0, -1);
  polyVerts = pruneCollinearClosedVertices(polyVerts, 24, Math.max(12, diag * 0.09));

  const polyRms = meanPolygonDistance(samples, polyVerts);
  const meanRadius = Math.max(8, (rx + ry) / 2);
  const polyNormErr = polyRms / meanRadius;

  // Compare ellipse vs simplified polygon
  const preferEllipse =
    polyVerts.length >= 7 ||
    (ellipseNormRms < 0.145 && (polyVerts.length >= 5 || ellipseNormRms <= polyNormErr * 0.92));

  if (preferEllipse) {
    const aspect = Math.min(rx, ry) / Math.max(rx, ry);
    const isCircle = aspect >= 0.84;
    const finalRx = isCircle ? (rx + ry) / 2 : rx;
    const finalRy = isCircle ? (rx + ry) / 2 : ry;
    const ellipsePts: Pt2[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const lu = finalRx * Math.cos(a);
      const lv = finalRy * Math.sin(a);
      ellipsePts.push({
        x: cx + lu * cosT - lv * sinT,
        y: cy + lu * sinT + lv * cosT,
      });
    }
    return {
      kind: isCircle ? 'circle' : 'ellipse',
      label: isCircle ? 'Circle' : 'Ellipse',
      points: toStrokePoints(ellipsePts, pressure),
    };
  }

  if (polyVerts.length === 3) {
    // Snap nearly horizontal/vertical edges softly while preserving triangle geometry
    const snappedVerts = polyVerts.map((v) => ({ ...v }));
    for (let i = 0; i < 3; i++) {
      const a = snappedVerts[i];
      const b = snappedVerts[(i + 1) % 3];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dy) <= Math.max(6, Math.abs(dx) * 0.12)) {
        const avgY = (a.y + b.y) / 2;
        a.y = avgY;
        b.y = avgY;
      } else if (Math.abs(dx) <= Math.max(6, Math.abs(dy) * 0.12)) {
        const avgX = (a.x + b.x) / 2;
        a.x = avgX;
        b.x = avgX;
      }
    }
    return {
      kind: 'triangle',
      label: 'Triangle',
      points: toStrokePoints(samplePolygonClosed(snappedVerts, 14), pressure),
    };
  }

  if (polyVerts.length === 4) {
    const angles: number[] = [];
    const edgeAngles: number[] = [];
    for (let i = 0; i < 4; i++) {
      const prev = polyVerts[(i + 3) % 4];
      const cur = polyVerts[i];
      const next = polyVerts[(i + 1) % 4];
      const ax = prev.x - cur.x;
      const ay = prev.y - cur.y;
      const bx = next.x - cur.x;
      const by = next.y - cur.y;
      const la = Math.hypot(ax, ay);
      const lb = Math.hypot(bx, by);
      if (la > 1e-3 && lb > 1e-3) {
        const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)));
        angles.push((Math.acos(cos) * 180) / Math.PI);
      }
      edgeAngles.push((Math.atan2(next.y - cur.y, next.x - cur.x) * 180) / Math.PI);
    }

    const nearRightAngles = angles.length === 4 && angles.every((deg) => Math.abs(deg - 90) <= 28);
    if (nearRightAngles) {
      // Dominant edge orientation modulo 90 degrees
      let sin4 = 0;
      let cos4 = 0;
      for (const deg of edgeAngles) {
        const rad4 = ((deg * Math.PI) / 180) * 4;
        sin4 += Math.sin(rad4);
        cos4 += Math.cos(rad4);
      }
      let orientDeg = ((Math.atan2(sin4, cos4) * 180) / Math.PI) / 4;
      // Normalize orientDeg into [-45, 45]
      while (orientDeg > 45) orientDeg -= 90;
      while (orientDeg < -45) orientDeg += 90;

      if (Math.abs(orientDeg) <= 14) orientDeg = 0;
      else if (Math.abs(Math.abs(orientDeg) - 45) <= 14) orientDeg = orientDeg > 0 ? 45 : -45;

      const rad = (orientDeg * Math.PI) / 180;
      const axX = Math.cos(rad);
      const axY = Math.sin(rad);
      let uMin = Infinity;
      let uMax = -Infinity;
      let vMin = Infinity;
      let vMax = -Infinity;
      for (const p of samples) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const u = dx * axX + dy * axY;
        const v = -dx * axY + dy * axX;
        if (u < uMin) uMin = u;
        if (u > uMax) uMax = u;
        if (v < vMin) vMin = v;
        if (v > vMax) vMax = v;
      }

      const spanU = uMax - uMin;
      const spanV = vMax - vMin;
      const ratio = Math.min(spanU, spanV) / Math.max(spanU, spanV, 1);
      const isSquareSideRatio = ratio >= 0.85;
      const finalU = isSquareSideRatio ? (spanU + spanV) / 2 : spanU;
      const finalV = isSquareSideRatio ? (spanU + spanV) / 2 : spanV;
      const midU = (uMin + uMax) / 2;
      const midV = (vMin + vMax) / 2;

      const makeCorner = (du: number, dv: number): Pt2 => {
        const u = midU + du;
        const v = midV + dv;
        return {
          x: cx + u * axX - v * axY,
          y: cy + u * axY + v * axX,
        };
      };

      const corners = [
        makeCorner(-finalU / 2, -finalV / 2),
        makeCorner(finalU / 2, -finalV / 2),
        makeCorner(finalU / 2, finalV / 2),
        makeCorner(-finalU / 2, finalV / 2),
      ];

      const isDiamond = Math.abs(Math.abs(orientDeg) - 45) < 1 && isSquareSideRatio;
      const shapeKind: RecognizedShapeKind = isDiamond
        ? 'diamond'
        : isSquareSideRatio
          ? 'square'
          : 'rectangle';
      const shapeLabel = isDiamond ? 'Diamond' : isSquareSideRatio ? 'Square' : 'Rectangle';

      return {
        kind: shapeKind,
        label: shapeLabel,
        points: toStrokePoints(samplePolygonClosed(corners, 12), pressure),
      };
    }

    // Non-orthogonal rhombus / diamond check (e.g. tall stretched diamond)
    const rCx = (minX + maxX) / 2;
    const rCy = (minY + maxY) / 2;
    const diamondVerts = [
      { x: rCx, y: minY },
      { x: maxX, y: rCy },
      { x: rCx, y: maxY },
      { x: minX, y: rCy },
    ];
    const diamondErr = meanPolygonDistance(samples, diamondVerts);
    if (diamondErr / meanRadius <= 0.14) {
      return {
        kind: 'diamond',
        label: 'Diamond',
        points: toStrokePoints(samplePolygonClosed(diamondVerts, 12), pressure),
      };
    }

    return {
      kind: 'polygon',
      label: 'Quadrilateral',
      points: toStrokePoints(samplePolygonClosed(polyVerts, 12), pressure),
    };
  }

  if (polyVerts.length === 5 || polyVerts.length === 6) {
    const kind: RecognizedShapeKind = polyVerts.length === 5 ? 'pentagon' : 'hexagon';
    const label = polyVerts.length === 5 ? 'Pentagon' : 'Hexagon';
    return {
      kind,
      label,
      points: toStrokePoints(samplePolygonClosed(polyVerts, 10), pressure),
    };
  }

  return null;
}
