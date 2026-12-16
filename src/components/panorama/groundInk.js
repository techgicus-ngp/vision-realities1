/* Lines and lettering that look painted on the ground in a 360° photo:
   thick near the drone, thin far away, in true perspective.

   A pen is made once per frame. It turns drawing metres into screen points
   [x, y, s], where s is how many pixels one metre covers there. */

const NEAR = 0.1;          // metres in front of the lens
const LONG_EDGE = 25;      // metres; longer sides are cut so their width can taper
const MITER = 2;
const MAX_LETTER_PX = 16;  // lettering right under the drone would shout otherwise

export function makePen(ctx, cam, view, W, H) {
  const eye = (q) => view.toCamera(cam.toDir(q));
  const screen = (v) => [...view.toScreen(v), view.focal / v[2]];

  /** one ground point, or null behind the camera */
  const point = (q, from = cam) => {
    const v = view.toCamera(from.toDir(q));
    return v[2] > NEAR ? screen(v) : null;
  };

  /** closed shape, cut where it passes behind the camera */
  const ring = (pts, from = cam) => {
    const out = [];
    const v = pts.map((q) => view.toCamera(from.toDir(q)));
    v.forEach((a, i) => {
      const b = v[(i + 1) % v.length];
      if (a[2] > NEAR) out.push(screen(a));
      if ((a[2] > NEAR) !== (b[2] > NEAR)) {
        const t = (NEAR - a[2]) / (b[2] - a[2]);
        out.push(screen([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]));
      }
    });
    return out;
  };

  const onScreen = (pts, margin = 30) => {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    pts.forEach(([x, y]) => {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    });
    return x1 > -margin && x0 < W + margin && y1 > -margin && y0 < H + margin;
  };

  /** a line on the ground → the pieces of it in view */
  const line = ({ pts, closed }) => {
    const path = [];
    const ends = closed ? [...pts, pts[0]] : pts;
    ends.forEach((q, i) => {
      if (i) {
        const p = ends[i - 1];
        const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / LONG_EDGE);
        for (let k = 1; k < n; k += 1) path.push(eye([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]));
      }
      path.push(eye(q));
    });
    const pieces = []; let run = [];
    path.forEach((v, i) => {
      const u = path[i - 1];
      if (u && (u[2] > NEAR) !== (v[2] > NEAR)) {
        const t = (NEAR - u[2]) / (v[2] - u[2]);
        run.push(screen([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, NEAR]));
      }
      if (v[2] > NEAR) run.push(screen(v));
      else if (run.length) { pieces.push({ pts: run }); run = []; }
    });
    if (run.length) pieces.push({ pts: run, closed: closed && !pieces.length && run.length === path.length });
    return pieces.map((p) => {
      // a far-off rounded corner is thirty points on one pixel: keep one
      const keep = p.pts.filter((q, i, all) => {
        if (!i || i === all.length - 1) return true;
        let j = i - 1; while (j > 0 && all[j].skip) j -= 1;
        q.skip = Math.hypot(q[0] - all[j][0], q[1] - all[j][1]) < 0.7;
        return !q.skip;
      });
      return { pts: keep, closed: p.closed };
    }).filter((p) => p.pts.length > 1 && onScreen(p.pts));
  };

  const trace = (pts) => pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));

  /* One strip per line, all in one path, so lines that overlap (two plots
     sharing a side) never add up to a darker or brighter one. */
  const strip = ({ pts, closed }, width) => {
    const n = pts.length;
    const normal = (a, b) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    };
    const sides = pts.map((p, i) => {
      const before = i ? pts[i - 1] : closed && pts[n - 2];
      const after = i < n - 1 ? pts[i + 1] : closed && pts[1];
      const a = before ? normal(before, p) : normal(p, after);
      const b = after ? normal(p, after) : a;
      const k = (width(p[2]) / 2) * Math.min(MITER, 2 / Math.max(0.2, 1 + a[0] * b[0] + a[1] * b[1]));
      return [((a[0] + b[0]) / 2) * k, ((a[1] + b[1]) / 2) * k];
    });
    for (let i = 0; i < n; i += 1) ctx[i ? 'lineTo' : 'moveTo'](pts[i][0] + sides[i][0], pts[i][1] + sides[i][1]);
    for (let i = n - 1; i >= 0; i -= 1) ctx.lineTo(pts[i][0] - sides[i][0], pts[i][1] - sides[i][1]);
    ctx.closePath();
  };

  /** lines from line(); layers = [[colour, extra px], …], widest first.
      metres = painted width, kept between min and max pixels */
  const stroke = (lines, { metres, min, max }, layers) => {
    if (!lines.length) return;
    layers.forEach(([colour, extra]) => {
      ctx.beginPath();
      lines.forEach((l) => strip(l, (s) => {
        const w = Math.max(min, Math.min(max, metres * s));
        return w + extra * Math.min(1, w / max + 0.25);   // glow shrinks with distance too
      }));
      ctx.fillStyle = colour;
      ctx.fill();
    });
  };

  const fill = (rings, colour) => {
    if (!rings.length) return;
    ctx.beginPath();
    rings.forEach((r) => { trace(r); ctx.closePath(); });
    ctx.fillStyle = colour;
    ctx.fill();
  };

  /** lettering laid on the ground along `angle`; size in metres */
  const paint = (text, at, angle, size, font) => {
    const middle = point(at);
    if (!middle || !onScreen([middle], size * text.length * middle[2])) return;
    let u = [Math.cos(angle), Math.sin(angle)];
    const ahead = point([at[0] + u[0], at[1] + u[1]]);
    if (!ahead) return;
    // never upside down: read left to right, or bottom to top on a road running away
    const dx = ahead[0] - middle[0]; const dy = ahead[1] - middle[1];
    if (Math.abs(dx) > Math.abs(dy) * 0.15 ? dx < 0 : dy > 0) u = [-u[0], -u[1]];
    const v = [-u[1], u[0]];

    ctx.save();
    const base = ctx.getTransform();
    ctx.font = `600 100px ${font}`;
    const unit = Math.min(size, MAX_LETTER_PX / middle[2]) / 100;
    const wide = [...text].map((ch) => ctx.measureText(ch).width + 8);
    let along = -wide.reduce((a, b) => a + b, 0) / 2;
    const letters = [];
    [...text].forEach((ch, i) => {
      const k = (along + wide[i] / 2) * unit;
      along += wide[i];
      const q = [at[0] + u[0] * k, at[1] + u[1] * k];
      const o = point(q); const a = point([q[0] + u[0] * 0.5, q[1] + u[1] * 0.5]); const b = point([q[0] + v[0] * 0.5, q[1] + v[1] * 0.5]);
      if (!o || !a || !b || ch === ' ') return;
      const m = [a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]].map((z) => z * 2 * unit);
      // how readable this letter is: 0 = too small or too flat
      const tall = (Math.abs(m[0] * m[3] - m[1] * m[2]) / (Math.hypot(m[0], m[1]) || 1)) * 70;
      const flat = (Math.abs(m[0] * m[3] - m[1] * m[2]) / (Math.hypot(m[2], m[3]) || 1)) * 60;
      letters.push({ ch, m, o, show: Math.max(0, Math.min(1, (Math.min(tall, flat * 1.3) - 4) / 3)) });
    });
    // the whole name fades together, never "9M" without its "ROAD"
    const show = letters.reduce((sum, l) => sum + l.show, 0) / (letters.length || 1);
    if (show < 0.3) { ctx.restore(); return; }
    ctx.globalAlpha = Math.min(1, show * 1.25);
    letters.forEach(({ ch, m, o }) => {
      ctx.setTransform(base);
      ctx.transform(...m, o[0], o[1]);
      ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(8,12,10,0.45)'; ctx.strokeText(ch, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillText(ch, 0, 0);
    });
    ctx.restore();
  };

  return { point, ring, line, stroke, fill, trace, paint, onScreen };
}
