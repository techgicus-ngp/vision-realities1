// /** "9 Meter Wide Road" rather than the CAD's "9 MT. WIDE ROAD" */
// export function roadLabelText(r) {
//   const t = r.text.toUpperCase();
//   if (t.includes('HIGHWAY')) return `${r.w} Meter Wide State Highway (SH-347)`;
//   if (t.includes('SERVICE')) return `${r.w} Meter Wide Service Road`;
//   return `${r.w} Meter Wide Road`;
// }

// /**
//  * How large a plot number can be drawn before it overruns the plot edge.
//  * `ir` is the radius of the largest circle fitting inside the plot. The
//  * plan sits on the ground, so the number is sized in metres and simply
//  * gets bigger as you zoom in, the way printed type would.
//  */
// export function fittedNumberSize(plot, preferred) {
//   const budget = (plot.ir || 3) / Math.hypot(0.29 * plot.name.length, 0.35);
//   return Math.min(preferred, budget);
// }
/** "9 Meter Wide Road" rather than the CAD's "9 MT. WIDE ROAD" */
export function roadLabelText(r) {
  const t = r.text.toUpperCase();
  if (t.includes('HIGHWAY')) return `${r.w} Meter Wide State Highway (SH-347)`;
  if (t.includes('SERVICE')) return `${r.w} Meter Wide Service Road`;
  return `${r.w} Meter Wide Road`;
}

/**
 * How large a plot number can be drawn before it overruns the plot edge.
 * `ir` is the radius of the largest circle fitting inside the plot. The
 * plan sits on the ground, so the number is sized in metres and simply
 * gets bigger as you zoom in, the way printed type would.
 */
export function fittedNumberSize(plot, preferred) {
  const budget = (plot.ir || 3) / Math.hypot(0.29 * plot.name.length, 0.35);
  return Math.min(preferred, budget);
}

/* ── FEATURE NAMES (open space, amenity, utility, roads) ─────────────────
   The name must sit INSIDE its own shape, along its long axis. Size comes
   from the room actually there (chord lengths through the polygon), and a
   long name is split over up to three lines before it is shrunk. */
const CHAR_W = 0.7;     // average capital width as a share of the font size
const LINE_H = 1.15;
const FILL = 0.88;      // share of the room the text may use

const inside = (pts, x, y) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};

/* length of the chord through (x,y) in direction (dx,dy), inside pts */
function chord(pts, x, y, dx, dy) {
  if (!inside(pts, x, y)) return 0;
  let fwd = Infinity;
  let back = Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    const ex = bx - ax;
    const ey = by - ay;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = ((ax - x) * ey - (ay - y) * ex) / den;
    const u = ((ax - x) * dy - (ay - y) * dx) / den;
    if (u < 0 || u > 1) continue;
    if (t > 1e-9 && t < fwd) fwd = t;
    if (t < -1e-9 && -t < back) back = -t;
  }
  return Number.isFinite(fwd) && Number.isFinite(back) ? fwd + back : 0;
}

/* long axis of the smallest rectangle around the ring, in degrees,
   folded to (-90, 90] so the text always reads left to right */
function longAxisDeg(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const th = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const c = Math.cos(-th);
    const s = Math.sin(-th);
    let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
    pts.forEach((p) => {
      const rx = p[0] * c - p[1] * s;
      const ry = p[0] * s + p[1] * c;
      x0 = Math.min(x0, rx); x1 = Math.max(x1, rx);
      y0 = Math.min(y0, ry); y1 = Math.max(y1, ry);
    });
    const w = x1 - x0;
    const h = y1 - y0;
    if (!best || w * h < best.a) best = { a: w * h, th: w >= h ? th : th + Math.PI / 2 };
  }
  let d = (best.th * 180) / Math.PI;
  while (d > 90) d -= 180;
  while (d <= -90) d += 180;
  return d;
}

/* a point well inside the ring: the given one if it is, else the roomiest grid cell */
function anchorFor(pts, lp) {
  if (lp && inside(pts, lp[0], lp[1])) return lp;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs);
  const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  let best = lp || [(x0 + x1) / 2, (y0 + y1) / 2];
  let bestW = -1;
  for (let i = 1; i < 16; i += 1) {
    for (let j = 1; j < 16; j += 1) {
      const x = x0 + ((x1 - x0) * i) / 16;
      const y = y0 + ((y1 - y0) * j) / 16;
      const w = chord(pts, x, y, 1, 0) * chord(pts, x, y, 0, 1);
      if (w > bestW) { bestW = w; best = [x, y]; }
    }
  }
  return best;
}

const splitLines = (text, n) => {
  const words = text.split(/\s+/).filter(Boolean);
  if (n <= 1 || words.length < 2) return [text];
  if (n === 2 || words.length === 2) {
    let best = [text];
    let bl = Infinity;
    for (let i = 1; i < words.length; i += 1) {
      const p = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      const m = Math.max(p[0].length, p[1].length);
      if (m < bl) { bl = m; best = p; }
    }
    return best;
  }
  // three lines: greedy fill to a third of the length
  const target = text.length / 3;
  const out = [];
  let cur = '';
  words.forEach((w) => {
    if (cur && (cur + ' ' + w).length > target * 1.15 && out.length < 2) { out.push(cur); cur = w; }
    else cur = cur ? `${cur} ${w}` : w;
  });
  out.push(cur);
  return out;
};

/**
 * @param f        layout feature { pts, lp }
 * @param text     the name
 * @param maxSize  largest font size wanted, metres
 * @param extra    lines' worth of height to keep free below (the area figure)
 * @returns { x, y, angle, size, lines } or null when it cannot fit legibly
 */
export function fitFeatureLabel(f, text, maxSize, extra = 0, minSize = 0.7) {
  const pts = f.pts;
  const [x, y] = anchorFor(pts, f.lp);
  const angle = longAxisDeg(pts);
  const r = (angle * Math.PI) / 180;
  const ux = Math.cos(r); const uy = Math.sin(r);
  const vx = -uy; const vy = ux;

  let best = null;
  [1, 2, 3].forEach((n) => {
    const lines = splitLines(text, n);
    if (lines.length !== n && n > 1) return;
    const longest = Math.max(...lines.map((l) => l.length));
    for (let s = maxSize; s >= minSize; s *= 0.93) {
      const w = longest * CHAR_W * s;
      const h = (lines.length * LINE_H + extra) * s;
      // text block runs from -h/2 to h/2 across; test its ends and middle
      const ok = [-0.5, 0, 0.5].every((k) => (
        chord(pts, x + ux * w * k, y + uy * w * k, vx, vy) * FILL >= h
      )) && [-0.5, 0.5].every((k) => (
        chord(pts, x + vx * h * k * 0.8, y + vy * h * k * 0.8, ux, uy) * FILL >= w
      ));
      if (ok) {
        if (!best || s > best.size * 1.04) best = { x, y, angle, size: s, lines };
        break;
      }
    }
  });
  return best;
}