/**
 * Corner plots.
 *
 * The plot documents carry no "corner" field, so it is read off the drawing:
 * a plot is a corner plot when it faces a road on two sides that are not
 * parallel to each other (road at the front AND the back is not a corner;
 * road at the front and the side is).
 *
 * What counts as road: the app draws the site boundary as a road-coloured
 * backdrop and paints plots, open spaces, amenities and utilities over it, so
 * most roads are simply the ground inside the boundary that nothing else
 * covers. Explicit `road` polygons count too. To test an edge we step
 * PROBE metres straight out from it (past any hairline gap between
 * neighbours) and ask "is that spot road?":
 *    - inside an explicit road polygon → yes
 *    - inside the site boundary (or, if the map has none, the hull of the
 *      whole layout) and not inside any plot / open space / amenity /
 *      utility → yes
 *    - anything else (a neighbouring plot, or land outside the site) → no
 *
 * The road-facing length of each edge is then binned by direction (0–180°,
 * 15° bins) — CAD fillets arrive as runs of ~0.3 m chords, and summing
 * length per direction treats a rounded corner like any other. A plot is a
 * corner when, besides its main road direction, at least MIN_SIDE_LEN metres
 * of road frontage run at 60°–120° to it.
 *
 * Everything is in drawing metres (see lib/geo). If a plot doc ever stores
 * `isCorner` / `corner` as a boolean, that wins over the geometry (see
 * filters.js).
 */

export const PROBE = 1.0;         // m — how far out from an edge we look
export const MIN_SIDE_LEN = 4;    // m — frontage needed on the second road
const BIN_DEG = 15;
const BINS = 180 / BIN_DEG;
const SOLID = new Set(['plot', 'open_space', 'amenity', 'utility']);

const bboxOf = (pts) => {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
};

const inRing = (px, py, pts) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i]; const [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

const signedArea = (pts) => {
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [x1, y1] = pts[i]; const [x2, y2] = pts[(i + 1) % pts.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
};

/* convex hull (monotone chain) — stand-in for the site boundary when a map has none */
const hullOf = (points) => {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (arr) => {
    const h = [];
    for (const pt of arr) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], pt) <= 0) h.pop();
      h.push(pt);
    }
    h.pop();
    return h;
  };
  return [...build(p), ...build([...p].reverse())];
};

const makeShape = (f) => ({ pts: f.pts, holes: f.holes || [], box: bboxOf(f.pts) });
const insideShape = (px, py, s) => {
  const b = s.box;
  if (px < b.x0 || px > b.x1 || py < b.y0 || py > b.y1) return false;
  if (!inRing(px, py, s.pts)) return false;
  return !s.holes.some((h) => inRing(px, py, h));
};

/** Road-facing frontage of one plot, in metres, per 15° direction bin. */
const frontageByDirection = (plot, isRoadAt) => {
  const { pts } = plot;
  const bins = new Array(BINS).fill(0);
  const ccw = signedArea(pts) > 0;
  for (let i = 0; i < pts.length; i += 1) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const dx = bx - ax; const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue; // eslint-disable-line no-continue
    // unit normal pointing away from the plot's inside
    const nx = (ccw ? dy : -dy) / len; const ny = (ccw ? -dx : dx) / len;
    const n = Math.max(1, Math.min(30, Math.ceil(len / 2)));
    let hits = 0;
    for (let k = 0; k < n; k += 1) {
      const t = (k + 0.5) / n;
      if (isRoadAt(ax + dx * t + nx * PROBE, ay + dy * t + ny * PROBE)) hits += 1;
    }
    if (!hits) continue; // eslint-disable-line no-continue
    let ang = Math.atan2(dy, dx) * (180 / Math.PI);
    ang = ((ang % 180) + 180) % 180;
    bins[Math.floor(ang / BIN_DEG) % BINS] += (len * hits) / n;
  }
  return bins;
};

/** Does this frontage profile have road on two non-parallel sides? */
export const isCornerFrontage = (bins, minSide = MIN_SIDE_LEN) => {
  // main direction = the 45°-wide window (3 bins) holding the most frontage
  let best = -1; let bestSum = 0;
  for (let c = 0; c < BINS; c += 1) {
    const s = bins[(c + BINS - 1) % BINS] + bins[c] + bins[(c + 1) % BINS];
    if (s > bestSum) { bestSum = s; best = c; }
  }
  if (best < 0) return false;
  let side = 0;
  for (let c = 0; c < BINS; c += 1) {
    let d = Math.abs(c - best) * BIN_DEG; // bin-centre distance mod 180°, folded to 0–90°
    d = Math.min(d, 180 - d);
    if (d >= 60) side += bins[c];
  }
  return side >= minSide;
};

/**
 * Sets `isCorner` on every plot feature. `features` is the full list from
 * buildLayout (roads included); only kind === 'plot' features are marked.
 * `boundary` is the site's outer ring in drawing metres (layout.layoutBoundary).
 */
export function markCornerPlots(features, { boundary = null } = {}) {
  const roads = features.filter((f) => f.kind === 'road' && f.pts?.length >= 3).map(makeShape);
  const solids = features.filter((f) => SOLID.has(f.kind) && f.pts?.length >= 3).map(makeShape);
  const site = boundary && boundary.length > 2
    ? makeShape({ pts: boundary })
    : makeShape({ pts: hullOf(features.flatMap((f) => f.pts)) });

  const isRoadAt = (x, y) => {
    if (roads.some((r) => insideShape(x, y, r))) return true;
    if (!insideShape(x, y, site)) return false;
    return !solids.some((s) => insideShape(x, y, s));
  };

  features.forEach((f) => {
    if (f.kind !== 'plot') return;
    f.isCorner = isCornerFrontage(frontageByDirection(f, isRoadAt));
  });
}
