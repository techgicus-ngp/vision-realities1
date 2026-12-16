/* Which lines of a layout matter most.

   outlineOf(layout) sorts the drawing's edges once, so the 360° view can draw
   them with different weights:

     site    the layout's outer edge, as one closed ring
     edges   per feature: `frame` = sides on a road, open space or the site edge
                          `inner` = sides shared with another plot

   Everything is in the layout's drawing metres. The result is kept with the
   layout, so nothing here runs while the view moves. */

const PROBE = 0.6;        // m — how far past a side we look for a neighbour
const SITE_GAP = 0.7;     // m — the outer line sits this far outside the plots
const CLOSE = 10;         // m — gaps up to twice this (roads) are inside the site
const CELL = 0.5;         // m — grid used to find the edge of a map without one
const MAX_CELLS = 560;

export const insideRing = (pts, x, y) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i]; const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

const signedArea = (pts) => pts.reduce((s, [x, y], i) => {
  const [u, v] = pts[(i + 1) % pts.length];
  return s + x * v - u * y;
}, 0) / 2;

const boxOf = (pts) => {
  const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/* drop repeated points, including a last point that repeats the first */
const tidy = (pts) => pts.filter((p, i) => {
  const q = pts[(i + pts.length - 1) % pts.length];
  return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02;
});

/** The ring pushed `d` metres outwards, corners kept sharp. */
function grow(ring, d) {
  const s = signedArea(ring) > 0 ? 1 : -1;
  const n = ring.length;
  const normal = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(s * (b[1] - a[1])) / l, (-s * (b[0] - a[0])) / l];
  };
  return ring.map((p, i) => {
    const a = normal(ring[(i + n - 1) % n], p); const b = normal(p, ring[(i + 1) % n]);
    const k = d / Math.max(0.4, 1 + a[0] * b[0] + a[1] * b[1]);
    return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
  });
}

/* ── a site without a stored boundary ──────────────────────────────────────
   Paint every feature on a grid, swell the result until the roads between
   blocks close up, shrink it back by the same amount, and follow the edge. */

/** Distance, in cells, from each cell to the nearest marked one (capped at R). */
function distances(mark, w, h, R) {
  const col = new Float32Array(w * h).fill(R + 1);
  for (let x = 0; x < w; x += 1) {
    let d = R + 1;
    for (let y = 0; y < h; y += 1) { d = mark[y * w + x] ? 0 : Math.min(R + 1, d + 1); col[y * w + x] = d; }
    d = R + 1;
    for (let y = h - 1; y >= 0; y -= 1) { d = mark[y * w + x] ? 0 : d + 1; if (d < col[y * w + x]) col[y * w + x] = d; }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let best = (R + 1) ** 2;
      for (let i = Math.max(0, x - R); i <= Math.min(w - 1, x + R); i += 1) {
        const v = col[y * w + i];
        const q = v * v + (i - x) * (i - x);
        if (q < best) best = q;
      }
      out[y * w + x] = Math.sqrt(best);
    }
  }
  return out;
}

/** Longest closed line along which `field` crosses zero (marching squares). */
function contour(field, w, h) {
  const next = new Map(); const at = new Map();
  const cut = (x0, y0, x1, y1) => {
    const a = field[y0 * w + x0]; const b = field[y1 * w + x1];
    const t = a / (a - b);
    const key = `${Math.min(x0, x1)},${Math.min(y0, y1)},${x0 === x1 ? 'v' : 'h'}`;
    at.set(key, [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    return key;
  };
  for (let y = 0; y < h - 1; y += 1) {
    for (let x = 0; x < w - 1; x += 1) {
      const c = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]];
      const on = c.map(([i, j]) => field[j * w + i] > 0);
      const enter = []; const leave = [];
      for (let i = 0; i < 4; i += 1) {
        const j = (i + 1) % 4;
        if (on[i] !== on[j]) (on[i] ? leave : enter).push(cut(...c[i], ...c[j]));
      }
      leave.forEach((k, i) => next.set(k, enter[i]));
    }
  }
  let best = [];
  while (next.size) {
    const ring = [];
    let [k] = next.keys();
    while (next.has(k)) { ring.push(at.get(k)); const n = next.get(k); next.delete(k); k = n; }
    if (ring.length > best.length) best = ring;
  }
  return best;
}

/* Douglas–Peucker: the same line with far fewer points */
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const [ax, ay] = pts[0]; const [bx, by] = pts[pts.length - 1];
  const l = Math.hypot(bx - ax, by - ay);
  let far = 0; let at = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const [x, y] = pts[i];
    const d = l ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / l : Math.hypot(x - ax, y - ay);
    if (d > far) { far = d; at = i; }
  }
  if (far <= tol) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)];
}

function traceSite(features) {
  const [x0, y0, x1, y1] = boxOf(features.flatMap((f) => f.pts));
  const cell = Math.max(CELL, Math.max(x1 - x0, y1 - y0) / MAX_CELLS);
  const R = Math.ceil(CLOSE / cell); const pad = R + 4;
  const w = Math.ceil((x1 - x0) / cell) + pad * 2; const h = Math.ceil((y1 - y0) / cell) + pad * 2;
  const X = (i) => x0 + (i - pad) * cell; const Y = (j) => y0 + (j - pad) * cell;

  const mark = new Uint8Array(w * h);
  features.forEach(({ pts }) => {
    for (let j = 0; j < h; j += 1) {
      const y = Y(j); const hits = [];
      pts.forEach(([ax, ay], i) => {
        const [bx, by] = pts[(i + 1) % pts.length];
        if ((ay > y) !== (by > y)) hits.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
      });
      hits.sort((a, b) => a - b);
      for (let k = 0; k + 1 < hits.length; k += 2) {
        for (let i = Math.ceil((hits[k] - x0) / cell) + pad; X(i) <= hits[k + 1]; i += 1) mark[j * w + i] = 1;
      }
    }
  });

  const outside = distances(mark, w, h, R).map((d) => (d > R ? 1 : 0));
  const depth = distances(outside, w, h, R).map((d) => d - (R - SITE_GAP / cell));
  const ring = contour(depth, w, h).map(([i, j]) => [X(i), Y(j)]);
  if (ring.length < 8) return null;
  const half = ring.length >> 1;
  return tidy([
    ...simplify(ring.slice(0, half + 1), 0.35).slice(0, -1),
    ...simplify([...ring.slice(half), ring[0]], 0.35).slice(0, -1),
  ]);
}

/* ── sides of each feature, as runs of points ────────────────────────────── */
function splitEdges(f, others) {
  const pts = tidy(f.pts); const n = pts.length;
  const s = signedArea(pts) > 0 ? 1 : -1;
  const [x0, y0, x1, y1] = boxOf(pts);
  const near = others.filter(({ f: o, box: b }) => o !== f
    && b[0] < x1 + 1 && b[2] > x0 - 1 && b[1] < y1 + 1 && b[3] > y0 - 1);
  const shared = pts.map((a, i) => {
    const b = pts[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const x = (a[0] + b[0]) / 2 + ((s * (b[1] - a[1])) / l) * PROBE;
    const y = (a[1] + b[1]) / 2 - ((s * (b[0] - a[0])) / l) * PROBE;
    return near.some(({ f: o }) => insideRing(o.pts, x, y));
  });
  const out = { ring: pts, frame: [], inner: [] };
  const start = shared.findIndex((v, i) => v !== shared[(i + n - 1) % n]);
  if (start < 0) {
    out[shared[0] ? 'inner' : 'frame'].push({ pts, closed: true });
    return out;
  }
  for (let i = 0; i < n;) {
    const first = (start + i) % n; const run = [pts[first]];
    while (i < n && shared[(start + i) % n] === shared[first]) {
      run.push(pts[(start + i + 1) % n]);
      i += 1;
    }
    out[shared[first] ? 'inner' : 'frame'].push({ pts: run, closed: false });
  }
  return out;
}

const known = new WeakMap();

export function outlineOf(layout) {
  let o = known.get(layout);
  if (o) return o;
  const plots = layout.plots.map((f) => ({ f, box: boxOf(f.pts) }));
  const given = layout.layoutBoundary?.length > 2 ? tidy(layout.layoutBoundary) : null;
  o = {
    site: given?.length > 2 ? grow(given, SITE_GAP) : traceSite(layout.features),
    edges: new Map(layout.features.filter((f) => f.kind !== 'road').map((f) => [f, splitEdges(f, plots)])),
  };
  known.set(layout, o);
  return o;
}
