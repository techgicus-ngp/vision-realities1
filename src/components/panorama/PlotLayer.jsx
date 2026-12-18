// import { useEffect, useRef } from 'react';
// import { buildRuns, centroid } from '../../lib/geometry';
// import { makeCamera } from '../../lib/panoramaCamera';
// import { insideRing, outlineOf } from '../../lib/siteOutline';
// import { isAvailable } from '../../utils/plotHelpers';
// import { SANS } from '../../theme/tokens';
// import { makePen } from './groundInk';
// import { labelSize, maxNumber } from './labels';

// /* The layout, painted over the 360° photo. Same features, names and statuses
//    as the Google map (lib/buildLayout), so a plot is the same plot in both.

//    It is a plain canvas redrawn in the renderer's own frame, which is what
//    keeps the lines glued to the photo while it turns. Clicks are not matched
//    against drawn shapes: the tap is followed down to the ground and tested
//    against the real plot polygon.

//    Lines carry the drawing and fills stay glass-thin, in this order of weight:
//    the layout's outer edge (gold), the edge of each block of plots (bright
//    white), the lines between neighbours (fine white). Widths are in metres on
//    the ground, see groundInk. */

// const NEAR = 0.1;          // metres in front of the lens
// const GRAB_PX = 24;        // how close a finger must land to a corner

// const FILL = {
//   around: 'rgba(6,10,8,0.40)',
//   road: 'rgba(8,11,12,0.26)',
//   plot: 'rgba(255,248,232,0.07)',
//   plotHover: 'rgba(255,248,232,0.26)',
//   // with the status switch on
//   free: 'rgba(34,197,94,0.24)',
//   freeHover: 'rgba(34,197,94,0.42)',
//   taken: 'rgba(230,44,44,0.30)',
//   takenHover: 'rgba(230,44,44,0.48)',
// };
// /* open spaces and amenity spaces look the same: one blue for all shared land */
// const SHARED = { fill: 'rgba(62,150,230,0.22)', line: '#9FD6FF', glow: 'rgba(84,172,250', ink: '#E6F4FF' };
// const SPACE = {
//   open_space: SHARED,
//   amenity: SHARED,
//   utility: { fill: 'rgba(110,140,185,0.24)', line: '#C3D4F0', glow: 'rgba(140,170,220', ink: '#EDF2F8' },
//   htl: { fill: 'rgba(150,172,110,0.22)', quiet: 'rgba(214,224,170,0.10)', line: '#DCE8BE', glow: 'rgba(170,196,120', ink: '#F1F4EB' },
// };
// /* a glow: the same line again, wider and fainter, in steps too small to see */
// const soft = (rgb, alpha, px) => [1, 0.74, 0.52, 0.33, 0.17].map((k) => [`${rgb},${(alpha / 5).toFixed(3)})`, px * k]);
// const WHITE_RGB = 'rgba(255,255,255';
// const shade = (px) => soft('rgba(4,8,6', 0.55, px);   // under every line, so white holds on pale soil
// const INK = 'rgba(8,12,10,0.66)';
// const GOLD = '#FFD98C';
// const GOLD_RGB = 'rgba(255,196,92';
// const PICK_RGB = 'rgba(196,84,226';        // SELECTED_FILL, lifted so it glows on dark ground

// /* painted width in metres, then the fewest and most pixels it may take */
// const LINE = {
//   inner: { metres: 0.2, min: 0.75, max: 2.4 },
//   frame: { metres: 0.32, min: 1.1, max: 3.8 },
//   space: { metres: 0.26, min: 0.9, max: 3 },
//   site: { metres: 0.45, min: 1.5, max: 4.6 },
//   hover: { metres: 0.36, min: 1.6, max: 4 },
//   align: { metres: 0.16, min: 0.8, max: 2 },
// };

// const REVEAL_MS = 1700;
// const LIFT_MS = 420;
// const LIFT_H = 2.5;          // metres the picked plot stands up
// const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - ((2 - 2 * t) ** 2) / 2);

// const circle = ({ x, y }, r) => Array.from({ length: 72 }, (_, i) => [
//   x + Math.cos((i / 36) * Math.PI) * r, y + Math.sin((i / 36) * Math.PI) * r,
// ]);
// /* from the drone to the farthest corner of the layout */
// const reachOf = ({ bounds: b }, c) => Math.hypot(
//   Math.max(Math.abs(b.x0 - c.x), Math.abs(b.x1 - c.x)), Math.max(Math.abs(b.y0 - c.y), Math.abs(b.y1 - c.y)),
// ) + 4;

// /* Where a road's name fits on the road itself: at its label point, then again
//    every REPEAT metres, at the largest size that stays on the tarmac. */
// const REPEAT = 70;
// const lettering = new WeakMap();
// function roadLettering(f, text) {
//   let spots = lettering.get(f);
//   if (spots) return spots;
//   spots = [];
//   const along = (f.angle * Math.PI) / 180;
//   for (const angle of [along, along + Math.PI / 2]) {
//     const u = [Math.cos(angle), Math.sin(angle)];
//     for (let size = 3.4; size >= 1.8 && !spots.length; size -= 0.4) {
//       const l = text.length * size * 0.36; const h = size * 0.6;
//       const fits = ([x, y]) => [-1, -0.5, 0, 0.5, 1].every((a) => [-1, 1].every((b) => insideRing(
//         f.pts, x + u[0] * l * a - u[1] * h * b, y + u[1] * l * a + u[0] * h * b,
//       )));
//       for (let k = -8; k <= 8; k += 1) {
//         const at = [f.lp[0] + u[0] * k * REPEAT, f.lp[1] + u[1] * k * REPEAT];
//         if (fits(at)) spots.push({ at, angle, size });
//       }
//     }
//     if (spots.length) break;
//   }
//   lettering.set(f, spots);
//   return spots;
// }

// const haloWidth = (size) => Math.max(1.2, Math.min(3, size * 0.2));

// const edgeDistance = (ring, [px, py]) => {
//   let best = Infinity;
//   for (let i = 0; i < ring.length; i += 1) {
//     const [ax, ay] = ring[i]; const [bx, by] = ring[(i + 1) % ring.length];
//     const vx = bx - ax; const vy = by - ay;
//     const l2 = vx * vx + vy * vy;
//     const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2)) : 0;
//     best = Math.min(best, Math.hypot(px - ax - vx * t, py - ay - vy * t));
//   }
//   return best;
// };

// const cornerKey = ([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`;

// export default function PlotLayer({
//   layer, layout, camera, status, showStatus, selected, onSelect,
//   aligning = false, pins = [], onPinMove,
// }) {
//   const canvasRef = useRef(null);
//   const hoverRef = useRef(null);
//   const grabRef = useRef(null);
//   const revealRef = useRef({});
//   const pickRef = useRef({});
//   const spotsRef = useRef([]);   // where each number was last drawn
//   const props = useRef({});
//   props.current = {
//     layout, camera, status, showStatus, selected, onSelect, aligning, pins, onPinMove,
//   };

//   useEffect(() => {
//     const L = layer.current;

//     const plotAt = (engine, x, y) => {
//       const { camera: c, layout: lay } = props.current;
//       // far plots are a few pixels tall: pressing a number always means that plot
//       const near = spotsRef.current.filter((s) => Math.abs(s.x - x) < s.hw && Math.abs(s.y - y) < s.hh)
//         .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
//       if (near) return near.name;
//       const g = c && makeCamera(c).toGround(engine.unproject(x, y));
//       return (g && lay.plots.find((f) => insideRing(f.pts, g[0], g[1]))?.name) || null;
//     };

//     L.draw = (engine) => {
//       const cv = canvasRef.current;
//       if (!cv) return;
//       const { width, height } = engine.canvas;
//       if (cv.width !== width || cv.height !== height) { cv.width = width; cv.height = height; }
//       const ctx = cv.getContext('2d');
//       const p = props.current;
//       const W = engine.canvas.clientWidth || 1; const H = engine.canvas.clientHeight || 1;
//       ctx.setTransform(width / W, 0, 0, height / H, 0, 0);
//       ctx.clearRect(0, 0, W, H);
//       if (!p.camera) return;

//       const cam = makeCamera(p.camera);
//       const view = engine.projector();
//       const pen = makePen(ctx, cam, view, W, H);
//       const { site, edges } = outlineOf(p.layout);
//       const halo = (text, x, y, size, color = '#fff', weight = 600) => {
//         ctx.font = `${weight} ${size}px ${SANS}`;
//         ctx.lineWidth = haloWidth(size);
//         ctx.strokeStyle = INK;
//         ctx.strokeText(text, x, y);
//         ctx.fillStyle = color;
//         ctx.fillText(text, x, y);
//       };
//       ctx.textAlign = 'center';
//       ctx.textBaseline = 'middle';
//       ctx.lineJoin = 'round';

//       /* ── the layout sweeps out from under the drone when it first appears ── */
//       const reveal = revealRef.current;
//       let sweep = 1;
//       if (p.aligning) reveal.start = -Infinity;
//       if (reveal.start == null) {
//         if (!engine.layers?.some(Boolean)) return;   // no photo yet
//         reveal.start = still() ? -Infinity : performance.now();
//       }
//       const t = (performance.now() - reveal.start) / REVEAL_MS;
//       if (t < 1) { sweep = easeInOut(Math.max(0, t)); engine.draw(); }
//       const front = sweep < 1 ? circle(p.camera, 4 + reachOf(p.layout, p.camera) * sweep) : null;
//       ctx.save();
//       if (front) {
//         ctx.beginPath();
//         pen.trace(pen.ring(front));
//         ctx.clip();
//       }

//       /* ── what is in view ── */
//       const shown = [];
//       p.layout.sorted.forEach((f) => {
//         const ring = pen.ring(f.pts);
//         if (ring.length < 3 || !pen.onScreen(ring)) return;
//         const isPlot = f.kind === 'plot';
//         shown.push({
//           f, ring, isPlot,
//           picked: isPlot && f.name === p.selected,
//           hover: isPlot && f.name === hoverRef.current,
//           look: isPlot && p.showStatus ? (isAvailable(p.status?.[f.name]) ? 'free' : 'taken') : 'plot',
//         });
//       });
//       const rings = (test) => shown.filter(test).map((s) => s.ring);
//       const sides = (test, kind) => shown.filter(test).flatMap((s) => edges.get(s.f)[kind].flatMap(pen.line));

//       /* ── tints ── the photo stays the picture; colour only says what is what */
//       if (!p.aligning) {
//         // everything that is not the site steps back
//         if (site) {
//           ctx.beginPath();
//           ctx.rect(-1, -1, W + 2, H + 2);
//           pen.trace(pen.ring(site));
//           ctx.closePath();
//           ctx.fillStyle = FILL.around;
//           ctx.fill('evenodd');
//         }
//         // roads are whatever is left of the site once the rest is cleared off it,
//         // so the tint has no seams where two road shapes meet
//         const ground = site ? [pen.ring(site)] : rings((s) => s.f.kind === 'road');
//         pen.fill(ground.filter((r) => r.length > 2), FILL.road);
//         ctx.globalCompositeOperation = 'destination-out';
//         rings((s) => s.f.kind !== 'road').forEach((r) => pen.fill([r], '#000'));
//         ctx.globalCompositeOperation = 'source-over';
//       }
//       shown.forEach((s) => {
//         if (s.f.kind === 'road' || (p.aligning && s.isPlot)) return;
//         pen.fill([s.ring], s.isPlot
//           ? FILL[s.look + (s.hover ? 'Hover' : '')]
//           // a green space would read as a free plot while status is shown
//           : (p.showStatus && SPACE[s.f.kind].quiet) || SPACE[s.f.kind].fill);
//       });

//       /* ── borders ── */
//       const plot = (s) => s.isPlot;
//       if (p.aligning) {
//         pen.stroke([...sides(plot, 'inner'), ...sides(plot, 'frame')], LINE.align, [['rgba(255,255,255,0.95)', 0]]);
//       } else {
//         Object.entries(SPACE).forEach(([kind, { line, glow }]) => {
//           const is = (s) => s.f.kind === kind;
//           pen.stroke([...sides(is, 'frame'), ...sides(is, 'inner')], LINE.space, [...soft(glow, 0.5, 18), [line, 0]]);
//         });
//         const inner = sides(plot, 'inner'); const frame = sides(plot, 'frame');
//         pen.stroke(inner, LINE.inner, [...shade(6), ...soft(WHITE_RGB, 0.2, 8), ['rgba(255,255,255,0.96)', 0]]);
//         pen.stroke(frame, LINE.frame, [...shade(9), ...soft(WHITE_RGB, 0.4, 18), ['#fff', 0]]);
//         if (site) {
//           pen.stroke(pen.line({ pts: site, closed: true }), LINE.site, [...shade(10), ...soft(GOLD_RGB, 0.6, 22), [GOLD, 0]]);
//         }
//         pen.stroke(
//           shown.filter((s) => s.hover && !s.picked).flatMap((s) => pen.line({ pts: s.f.pts, closed: true })),
//           LINE.hover, [...soft(WHITE_RGB, 0.6, 22), ['#fff', 0]],
//         );
//       }

//       /* ── names ── */
//       const names = [];
//       const biggest = maxNumber(W, H);
//       shown.forEach(({ f, ring, isPlot, picked }) => {
//         if (picked) return;
//         const text = isPlot ? String(f.label ?? f.name) : (f.title || '').trim();
//         if (!text) return;
//         if (f.kind === 'road' && !p.aligning) {
//           const spots = roadLettering(f, text);
//           if (spots.length) {
//             spots.forEach((s) => pen.paint(text, s.at, s.angle, s.size, SANS));
//             return;
//           }
//         }
//         const c = pen.point(f.lp);
//         if (!c) return;
//         const { size, alpha } = labelSize(ring, c, text, isPlot ? biggest : biggest + 1);
//         if (!alpha) return;
//         names.push({ f, text, x: c[0], y: c[1], size, alpha, plot: isPlot, colour: SPACE[f.kind]?.ink ?? '#fff' });
//       });

//       /* ── the picked plot stands up out of the ground as a glass block ── */
//       const top = [];   // its own text, drawn last
//       const pick = shown.find((s) => s.picked);
//       if (pickRef.current.name !== p.selected) pickRef.current = { name: p.selected, start: performance.now() };
//       if (pick) {
//         const k = still() ? 1 : Math.min(1, (performance.now() - pickRef.current.start) / LIFT_MS);
//         if (k < 1) engine.draw();
//         const up = 1 - (1 - k) ** 3;
//         const { f, ring } = pick;

//         ctx.beginPath();
//         ctx.rect(-1, -1, W + 2, H + 2);
//         pen.trace(ring); ctx.closePath();
//         ctx.fillStyle = `rgba(6,10,8,${0.3 * up})`;
//         ctx.fill('evenodd');

//         const raised = makeCamera({ ...p.camera, height: p.camera.height - Math.min(LIFT_H, p.camera.height * 0.4) * up });
//         const roof = pen.ring(f.pts, raised);
//         const walls = f.pts.map((a, i) => {
//           const b = f.pts[(i + 1) % f.pts.length];
//           return {
//             far: Math.hypot((a[0] + b[0]) / 2 - cam.x, (a[1] + b[1]) / 2 - cam.y),
//             quad: [pen.point(a), pen.point(b), pen.point(b, raised), pen.point(a, raised)],
//           };
//         }).filter((w) => w.quad.every(Boolean)).sort((a, b) => b.far - a.far);
//         pen.fill([ring], `${PICK_RGB},0.14)`);
//         walls.forEach(({ quad }) => {
//           const g = ctx.createLinearGradient(quad[0][0], quad[0][1], quad[3][0], quad[3][1] - 0.01);
//           g.addColorStop(0, `${PICK_RGB},0.36)`);
//           g.addColorStop(1, `${PICK_RGB},0.06)`);
//           pen.fill([quad], g);
//         });
//         pen.fill([roof], `${PICK_RGB},0.16)`);
//         pen.stroke(pen.line({ pts: f.pts, closed: true }), LINE.hover, [...soft(PICK_RGB, 0.35, 14), ['rgba(246,222,252,0.8)', -1]]);
//         const loop = [...roof, roof[0]];
//         pen.stroke([{ pts: loop, closed: true }], LINE.hover, [...soft(PICK_RGB, 0.6, 16), ['#FDF1FF', 0]]);

//         const c = pen.point(f.lp, raised); const g = pen.point(f.lp);
//         if (c && g) {
//           const text = String(f.label ?? f.name);
//           const size = Math.max(13, Math.min(biggest + 6, (edgeDistance(roof, c) * 1.1) / Math.hypot(0.3 * text.length, 0.5)));
//           top.push([text, c[0], c[1], size, '#fff', 700]);
//           // the same corner-to-corner figures the map prints
//           buildRuns(f.pts, f.sides, centroid(f.pts)).forEach((run) => {
//             const s = pen.point(run.p1); const e = pen.point(run.p2);
//             if (!s || !e || Math.hypot(e[0] - s[0], e[1] - s[1]) < 44) return;
//             const mx = (s[0] + e[0]) / 2; const my = (s[1] + e[1]) / 2;
//             const away = Math.hypot(mx - g[0], my - g[1]) || 1;
//             // past the far side, also clear the block itself
//             const rise = my < g[1] ? g[1] - c[1] : 0;
//             top.push([`${run.len.toFixed(2)} m`, mx + ((mx - g[0]) / away) * 30, my - rise * Math.min(1, Math.abs(my - g[1]) / away) + ((my - g[1]) / away) * 17, 12]);
//           });
//         }
//       }

//       // only the picked plot's own text may cover a neighbour's number
//       const clear = names.filter((n) => !top.some(([text, x, y, size]) => Math.abs(n.x - x) < (n.text.length * n.size + text.length * size) * 0.3
//         && Math.abs(n.y - y) < (n.size + size) * 0.5));
//       // every dark edge first, then every number, so no edge dims the number next to it
//       const write = (n, how) => {
//         ctx.font = `${n.plot ? 700 : 600} ${n.size}px ${SANS}`;
//         ctx.globalAlpha = n.alpha * (pick ? 0.75 : 1);
//         how(n);
//       };
//       ctx.strokeStyle = INK;
//       clear.forEach((n) => write(n, () => { ctx.lineWidth = haloWidth(n.size); ctx.strokeText(n.text, n.x, n.y); }));
//       clear.forEach((n) => write(n, () => { ctx.fillStyle = n.colour; ctx.fillText(n.text, n.x, n.y); }));
//       spotsRef.current = clear.filter((n) => n.plot)
//         .map((n) => ({ name: n.f.name, x: n.x, y: n.y, hw: n.text.length * n.size * 0.3 + 4, hh: n.size * 0.37 + 1 }));
//       ctx.globalAlpha = 1;
//       top.forEach((l) => halo(...l));

//       ctx.restore();
//       if (front) {
//         const fade = Math.min(1, (1 - sweep) * 3);
//         ctx.globalAlpha = fade;
//         pen.stroke(pen.line({ pts: front, closed: true }), LINE.site, [...soft(GOLD_RGB, 0.8, 46), [GOLD, 0]]);
//         ctx.globalAlpha = 1;
//       }

//       if (p.aligning) {
//         ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(12,12,10,0.7)'; ctx.lineWidth = 1;
//         const seen = new Set();
//         p.layout.plots.forEach((f) => f.pts.forEach((q) => {
//           const k = cornerKey(q);
//           if (seen.has(k)) return;
//           seen.add(k);
//           const v = view.toCamera(cam.toDir(q));
//           if (v[2] <= NEAR) return;
//           const s = view.toScreen(v);
//           ctx.beginPath(); ctx.arc(s[0], s[1], 3.5, 0, 7); ctx.fill(); ctx.stroke();
//         }));
//         p.pins.forEach((pin, i) => {
//           const v = view.toCamera(pin.dir);
//           if (v[2] <= 0) return;
//           const s = view.toScreen(v);
//           const to = view.toCamera(cam.toDir(pin.at));
//           if (to[2] > NEAR) {
//             ctx.beginPath(); ctx.moveTo(...s); ctx.lineTo(...view.toScreen(to));
//             ctx.strokeStyle = '#FFD24A'; ctx.lineWidth = 2; ctx.stroke();
//           }
//           ctx.beginPath(); ctx.arc(s[0], s[1], 10, 0, 7);
//           ctx.fillStyle = '#FFD24A'; ctx.fill();
//           ctx.font = `700 12px ${SANS}`; ctx.fillStyle = '#1B1C19';
//           ctx.fillText(String(i + 1), s[0], s[1] + 0.5);
//         });
//       }
//     };

//     L.tap = (engine, x, y) => {
//       const p = props.current;
//       if (p.aligning) return;
//       const name = plotAt(engine, x, y);
//       if (name) p.onSelect(name === p.selected ? null : name);
//     };

//     L.hover = (engine, x, y) => {
//       const name = x == null || props.current.aligning ? null : plotAt(engine, x, y);
//       if (name === hoverRef.current) return;
//       hoverRef.current = name;
//       engine.canvas.style.cursor = name ? 'pointer' : '';
//       engine.draw();
//     };

//     /* align mode: true when the press landed on a plot corner (or a pin) */
//     L.grab = (engine, x, y) => {
//       const p = props.current;
//       if (!p.aligning || !p.camera) return false;
//       const cam = makeCamera(p.camera); const view = engine.projector();
//       let best = null;
//       const offer = (dir, at, index, reach) => {
//         const v = view.toCamera(dir);
//         if (v[2] <= NEAR * 1e-3) return;
//         const s = view.toScreen(v);
//         const d = Math.hypot(s[0] - x, s[1] - y);
//         if (d < reach && (!best || d < best.d)) best = { d, at, index };
//       };
//       p.pins.forEach((pin, i) => offer(pin.dir, pin.at, i, GRAB_PX));
//       if (!best) {
//         const taken = new Set(p.pins.map((pin) => cornerKey(pin.at)));
//         p.layout.plots.forEach((f) => f.pts.forEach((q) => {
//           if (!taken.has(cornerKey(q))) offer(cam.toDir(q), q, p.pins.length, GRAB_PX);
//         }));
//       }
//       grabRef.current = best;
//       return !!best;
//     };
//     const pinHere = (engine, x, y) => {
//       const { at, index } = grabRef.current;
//       const next = [...props.current.pins];
//       next[index] = { at, dir: engine.unproject(x, y) };
//       return next;
//     };
//     L.dragTo = (engine, x, y) => {
//       grabRef.current.moved = true;
//       props.current.onPinMove(pinHere(engine, x, y));
//     };
//     /* a corner tapped without dragging means "this one is already right" */
//     L.drop = () => {
//       const { at, index, moved } = grabRef.current; const p = props.current;
//       grabRef.current = null;
//       if (moved || index < p.pins.length) return;
//       const d = makeCamera(p.camera).toDir(at); const l = Math.hypot(...d);
//       p.onPinMove([...p.pins, { at, dir: d.map((v) => v / l) }]);
//     };

//     return () => ['draw', 'tap', 'hover', 'grab', 'dragTo', 'drop'].forEach((k) => { delete L[k]; });
//   }, [layer]);

//   /* anything that changes the picture without the view moving */
//   useEffect(() => { layer.current.engine?.draw(); });

//   return <canvas ref={canvasRef} className="pano-plots" aria-hidden="true" />;
// }





// import { useEffect, useRef } from 'react';
// import { buildRuns, centroid } from '../../lib/geometry';
// import { makeCamera } from '../../lib/panoramaCamera';
// import { insideRing, outlineOf } from '../../lib/siteOutline';
// import { STATUS_LEGEND } from '../../utils/plotHelpers';
// import { SANS } from '../../theme/tokens';
// import { makePen } from './groundInk';
// import { labelSize, maxNumber } from './labels';

// /* The layout, painted over the 360° photo. Same features, names and statuses
//    as the Google map (lib/buildLayout), so a plot is the same plot in both.

//    It is a plain canvas redrawn in the renderer's own frame, which is what
//    keeps the lines glued to the photo while it turns. Clicks are not matched
//    against drawn shapes: the tap is followed down to the ground and tested
//    against the real plot polygon.

//    Lines carry the drawing and fills stay glass-thin, in this order of weight:
//    the layout's outer edge (gold), the edge of each block of plots (bright
//    white), the lines between neighbours (fine white). Widths are in metres on
//    the ground, see groundInk. */

// const NEAR = 0.1;          // metres in front of the lens
// const GRAB_PX = 24;        // how close a finger must land to a corner

// const FILL = {
//   around: 'rgba(6,10,8,0.40)',
//   road: 'rgba(8,11,12,0.26)',
//   plot: 'rgba(255,248,232,0.07)',
//   plotHover: 'rgba(255,248,232,0.26)',
// };
// /* with the status switch on: one tint per status, taken from the same colours as the map and legend */
// const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
// const statusLook = (label) => label.toLowerCase().replace(/\s+/g, '-');
// STATUS_LEGEND.forEach(({ label, color }) => {
//   FILL[statusLook(label)] = `rgba(${hexRgb(color)},0.36)`;
//   FILL[statusLook(label) + 'Hover'] = `rgba(${hexRgb(color)},0.55)`;
// });
// /* raw status (e.g. 'token', 'sold') → the legend entry it counts under */
// const lookOf = (raw) => {
//   const k = String(raw ?? '').trim().toLowerCase();
//   const hit = STATUS_LEGEND.find((e) => e.keys.includes(k));
//   return statusLook(hit ? hit.label : 'Available');
// };
// /* open spaces and amenity spaces look the same: one blue for all shared land */
// const SHARED = { fill: 'rgba(62,150,230,0.22)', line: '#9FD6FF', glow: 'rgba(84,172,250', ink: '#E6F4FF' };
// const SPACE = {
//   open_space: SHARED,
//   amenity: SHARED,
//   utility: { fill: 'rgba(110,140,185,0.24)', line: '#C3D4F0', glow: 'rgba(140,170,220', ink: '#EDF2F8' },
//   htl: { fill: 'rgba(150,172,110,0.22)', quiet: 'rgba(214,224,170,0.10)', line: '#DCE8BE', glow: 'rgba(170,196,120', ink: '#F1F4EB' },
// };
// /* a glow: the same line again, wider and fainter, in steps too small to see */
// const soft = (rgb, alpha, px) => [1, 0.74, 0.52, 0.33, 0.17].map((k) => [`${rgb},${(alpha / 5).toFixed(3)})`, px * k]);
// const WHITE_RGB = 'rgba(255,255,255';
// const shade = (px) => soft('rgba(4,8,6', 0.55, px);   // under every line, so white holds on pale soil
// const INK = 'rgba(8,12,10,0.66)';
// const GOLD = '#FFD98C';
// const GOLD_RGB = 'rgba(255,196,92';
// const PICK_RGB = 'rgba(196,84,226';        // SELECTED_FILL, lifted so it glows on dark ground

// /* painted width in metres, then the fewest and most pixels it may take */
// const LINE = {
//   inner: { metres: 0.2, min: 0.75, max: 2.4 },
//   frame: { metres: 0.32, min: 1.1, max: 3.8 },
//   space: { metres: 0.26, min: 0.9, max: 3 },
//   site: { metres: 0.45, min: 1.5, max: 4.6 },
//   hover: { metres: 0.36, min: 1.6, max: 4 },
//   align: { metres: 0.16, min: 0.8, max: 2 },
// };

// const REVEAL_MS = 1700;
// const LIFT_MS = 420;
// const LIFT_H = 2.5;          // metres the picked plot stands up
// const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - ((2 - 2 * t) ** 2) / 2);

// const circle = ({ x, y }, r) => Array.from({ length: 72 }, (_, i) => [
//   x + Math.cos((i / 36) * Math.PI) * r, y + Math.sin((i / 36) * Math.PI) * r,
// ]);
// /* from the drone to the farthest corner of the layout */
// const reachOf = ({ bounds: b }, c) => Math.hypot(
//   Math.max(Math.abs(b.x0 - c.x), Math.abs(b.x1 - c.x)), Math.max(Math.abs(b.y0 - c.y), Math.abs(b.y1 - c.y)),
// ) + 4;

// /* Where a road's name fits on the road itself: at its label point, then again
//    every REPEAT metres, at the largest size that stays on the tarmac. */
// const REPEAT = 70;
// const lettering = new WeakMap();
// function roadLettering(f, text) {
//   let spots = lettering.get(f);
//   if (spots) return spots;
//   spots = [];
//   const along = (f.angle * Math.PI) / 180;
//   for (const angle of [along, along + Math.PI / 2]) {
//     const u = [Math.cos(angle), Math.sin(angle)];
//     for (let size = 3.4; size >= 1.8 && !spots.length; size -= 0.4) {
//       const l = text.length * size * 0.36; const h = size * 0.6;
//       const fits = ([x, y]) => [-1, -0.5, 0, 0.5, 1].every((a) => [-1, 1].every((b) => insideRing(
//         f.pts, x + u[0] * l * a - u[1] * h * b, y + u[1] * l * a + u[0] * h * b,
//       )));
//       for (let k = -8; k <= 8; k += 1) {
//         const at = [f.lp[0] + u[0] * k * REPEAT, f.lp[1] + u[1] * k * REPEAT];
//         if (fits(at)) spots.push({ at, angle, size });
//       }
//     }
//     if (spots.length) break;
//   }
//   lettering.set(f, spots);
//   return spots;
// }

// const haloWidth = (size) => Math.max(1.2, Math.min(3, size * 0.2));

// const edgeDistance = (ring, [px, py]) => {
//   let best = Infinity;
//   for (let i = 0; i < ring.length; i += 1) {
//     const [ax, ay] = ring[i]; const [bx, by] = ring[(i + 1) % ring.length];
//     const vx = bx - ax; const vy = by - ay;
//     const l2 = vx * vx + vy * vy;
//     const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2)) : 0;
//     best = Math.min(best, Math.hypot(px - ax - vx * t, py - ay - vy * t));
//   }
//   return best;
// };

// const cornerKey = ([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`;

// export default function PlotLayer({
//   layer, layout, camera, status, showStatus, selected, onSelect,
//   aligning = false, pins = [], onPinMove,
// }) {
//   const canvasRef = useRef(null);
//   const hoverRef = useRef(null);
//   const grabRef = useRef(null);
//   const revealRef = useRef({});
//   const pickRef = useRef({});
//   const spotsRef = useRef([]);   // where each number was last drawn
//   const props = useRef({});
//   props.current = {
//     layout, camera, status, showStatus, selected, onSelect, aligning, pins, onPinMove,
//   };

//   useEffect(() => {
//     const L = layer.current;

//     const plotAt = (engine, x, y) => {
//       const { camera: c, layout: lay } = props.current;
//       // far plots are a few pixels tall: pressing a number always means that plot
//       const near = spotsRef.current.filter((s) => Math.abs(s.x - x) < s.hw && Math.abs(s.y - y) < s.hh)
//         .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
//       if (near) return near.name;
//       const g = c && makeCamera(c).toGround(engine.unproject(x, y));
//       return (g && lay.plots.find((f) => insideRing(f.pts, g[0], g[1]))?.name) || null;
//     };

//     L.draw = (engine) => {
//       const cv = canvasRef.current;
//       if (!cv) return;
//       const { width, height } = engine.canvas;
//       if (cv.width !== width || cv.height !== height) { cv.width = width; cv.height = height; }
//       const ctx = cv.getContext('2d');
//       const p = props.current;
//       const W = engine.canvas.clientWidth || 1; const H = engine.canvas.clientHeight || 1;
//       ctx.setTransform(width / W, 0, 0, height / H, 0, 0);
//       ctx.clearRect(0, 0, W, H);
//       if (!p.camera) return;

//       const cam = makeCamera(p.camera);
//       const view = engine.projector();
//       const pen = makePen(ctx, cam, view, W, H);
//       const { site, edges } = outlineOf(p.layout);
//       const halo = (text, x, y, size, color = '#fff', weight = 600) => {
//         ctx.font = `${weight} ${size}px ${SANS}`;
//         ctx.lineWidth = haloWidth(size);
//         ctx.strokeStyle = INK;
//         ctx.strokeText(text, x, y);
//         ctx.fillStyle = color;
//         ctx.fillText(text, x, y);
//       };
//       ctx.textAlign = 'center';
//       ctx.textBaseline = 'middle';
//       ctx.lineJoin = 'round';

//       /* ── the layout sweeps out from under the drone when it first appears ── */
//       const reveal = revealRef.current;
//       let sweep = 1;
//       if (p.aligning) reveal.start = -Infinity;
//       if (reveal.start == null) {
//         if (!engine.layers?.some(Boolean)) return;   // no photo yet
//         reveal.start = still() ? -Infinity : performance.now();
//       }
//       const t = (performance.now() - reveal.start) / REVEAL_MS;
//       if (t < 1) { sweep = easeInOut(Math.max(0, t)); engine.draw(); }
//       const front = sweep < 1 ? circle(p.camera, 4 + reachOf(p.layout, p.camera) * sweep) : null;
//       ctx.save();
//       if (front) {
//         ctx.beginPath();
//         pen.trace(pen.ring(front));
//         ctx.clip();
//       }

//       /* ── what is in view ── */
//       const shown = [];
//       p.layout.sorted.forEach((f) => {
//         const ring = pen.ring(f.pts);
//         if (ring.length < 3 || !pen.onScreen(ring)) return;
//         const isPlot = f.kind === 'plot';
//         shown.push({
//           f, ring, isPlot,
//           picked: isPlot && f.name === p.selected,
//           hover: isPlot && f.name === hoverRef.current,
//           look: isPlot && p.showStatus ? lookOf(p.status?.[f.name]) : 'plot',
//         });
//       });
//       const rings = (test) => shown.filter(test).map((s) => s.ring);
//       const sides = (test, kind) => shown.filter(test).flatMap((s) => edges.get(s.f)[kind].flatMap(pen.line));

//       /* ── tints ── the photo stays the picture; colour only says what is what */
//       if (!p.aligning) {
//         // everything that is not the site steps back
//         if (site) {
//           ctx.beginPath();
//           ctx.rect(-1, -1, W + 2, H + 2);
//           pen.trace(pen.ring(site));
//           ctx.closePath();
//           ctx.fillStyle = FILL.around;
//           ctx.fill('evenodd');
//         }
//         // roads are whatever is left of the site once the rest is cleared off it,
//         // so the tint has no seams where two road shapes meet
//         const ground = site ? [pen.ring(site)] : rings((s) => s.f.kind === 'road');
//         pen.fill(ground.filter((r) => r.length > 2), FILL.road);
//         ctx.globalCompositeOperation = 'destination-out';
//         rings((s) => s.f.kind !== 'road').forEach((r) => pen.fill([r], '#000'));
//         ctx.globalCompositeOperation = 'source-over';
//       }
//       shown.forEach((s) => {
//         if (s.f.kind === 'road' || (p.aligning && s.isPlot)) return;
//         pen.fill([s.ring], s.isPlot
//           ? FILL[s.look + (s.hover ? 'Hover' : '')]
//           // a green space would read as a free plot while status is shown
//           : (p.showStatus && SPACE[s.f.kind].quiet) || SPACE[s.f.kind].fill);
//       });

//       /* ── borders ── */
//       const plot = (s) => s.isPlot;
//       if (p.aligning) {
//         pen.stroke([...sides(plot, 'inner'), ...sides(plot, 'frame')], LINE.align, [['rgba(255,255,255,0.95)', 0]]);
//       } else {
//         Object.entries(SPACE).forEach(([kind, { line, glow }]) => {
//           const is = (s) => s.f.kind === kind;
//           pen.stroke([...sides(is, 'frame'), ...sides(is, 'inner')], LINE.space, [...soft(glow, 0.5, 18), [line, 0]]);
//         });
//         const inner = sides(plot, 'inner'); const frame = sides(plot, 'frame');
//         pen.stroke(inner, LINE.inner, [...shade(6), ...soft(WHITE_RGB, 0.2, 8), ['rgba(255,255,255,0.96)', 0]]);
//         pen.stroke(frame, LINE.frame, [...shade(9), ...soft(WHITE_RGB, 0.4, 18), ['#fff', 0]]);
//         if (site) {
//           pen.stroke(pen.line({ pts: site, closed: true }), LINE.site, [...shade(10), ...soft(GOLD_RGB, 0.6, 22), [GOLD, 0]]);
//         }
//         pen.stroke(
//           shown.filter((s) => s.hover && !s.picked).flatMap((s) => pen.line({ pts: s.f.pts, closed: true })),
//           LINE.hover, [...soft(WHITE_RGB, 0.6, 22), ['#fff', 0]],
//         );
//       }

//       /* ── names ── */
//       const names = [];
//       const biggest = maxNumber(W, H);
//       shown.forEach(({ f, ring, isPlot, picked }) => {
//         if (picked) return;
//         const text = isPlot ? String(f.label ?? f.name) : (f.title || '').trim();
//         if (!text) return;
//         if (f.kind === 'road' && !p.aligning) {
//           const spots = roadLettering(f, text);
//           if (spots.length) {
//             spots.forEach((s) => pen.paint(text, s.at, s.angle, s.size, SANS));
//             return;
//           }
//         }
//         const c = pen.point(f.lp);
//         if (!c) return;
//         const { size, alpha } = labelSize(ring, c, text, isPlot ? biggest : biggest + 1);
//         if (!alpha) return;
//         names.push({ f, text, x: c[0], y: c[1], size, alpha, plot: isPlot, colour: SPACE[f.kind]?.ink ?? '#fff' });
//       });

//       /* ── the picked plot stands up out of the ground as a glass block ── */
//       const top = [];   // its own text, drawn last
//       const pick = shown.find((s) => s.picked);
//       if (pickRef.current.name !== p.selected) pickRef.current = { name: p.selected, start: performance.now() };
//       if (pick) {
//         const k = still() ? 1 : Math.min(1, (performance.now() - pickRef.current.start) / LIFT_MS);
//         if (k < 1) engine.draw();
//         const up = 1 - (1 - k) ** 3;
//         const { f, ring } = pick;

//         ctx.beginPath();
//         ctx.rect(-1, -1, W + 2, H + 2);
//         pen.trace(ring); ctx.closePath();
//         ctx.fillStyle = `rgba(6,10,8,${0.3 * up})`;
//         ctx.fill('evenodd');

//         const raised = makeCamera({ ...p.camera, height: p.camera.height - Math.min(LIFT_H, p.camera.height * 0.4) * up });
//         const roof = pen.ring(f.pts, raised);
//         const walls = f.pts.map((a, i) => {
//           const b = f.pts[(i + 1) % f.pts.length];
//           return {
//             far: Math.hypot((a[0] + b[0]) / 2 - cam.x, (a[1] + b[1]) / 2 - cam.y),
//             quad: [pen.point(a), pen.point(b), pen.point(b, raised), pen.point(a, raised)],
//           };
//         }).filter((w) => w.quad.every(Boolean)).sort((a, b) => b.far - a.far);
//         pen.fill([ring], `${PICK_RGB},0.14)`);
//         walls.forEach(({ quad }) => {
//           const g = ctx.createLinearGradient(quad[0][0], quad[0][1], quad[3][0], quad[3][1] - 0.01);
//           g.addColorStop(0, `${PICK_RGB},0.36)`);
//           g.addColorStop(1, `${PICK_RGB},0.06)`);
//           pen.fill([quad], g);
//         });
//         pen.fill([roof], `${PICK_RGB},0.16)`);
//         pen.stroke(pen.line({ pts: f.pts, closed: true }), LINE.hover, [...soft(PICK_RGB, 0.35, 14), ['rgba(246,222,252,0.8)', -1]]);
//         const loop = [...roof, roof[0]];
//         pen.stroke([{ pts: loop, closed: true }], LINE.hover, [...soft(PICK_RGB, 0.6, 16), ['#FDF1FF', 0]]);

//         const c = pen.point(f.lp, raised); const g = pen.point(f.lp);
//         if (c && g) {
//           const text = String(f.label ?? f.name);
//           const size = Math.max(13, Math.min(biggest + 6, (edgeDistance(roof, c) * 1.1) / Math.hypot(0.3 * text.length, 0.5)));
//           top.push([text, c[0], c[1], size, '#fff', 700]);
//           // the same corner-to-corner figures the map prints
//           buildRuns(f.pts, f.sides, centroid(f.pts)).forEach((run) => {
//             const s = pen.point(run.p1); const e = pen.point(run.p2);
//             if (!s || !e || Math.hypot(e[0] - s[0], e[1] - s[1]) < 44) return;
//             const mx = (s[0] + e[0]) / 2; const my = (s[1] + e[1]) / 2;
//             const away = Math.hypot(mx - g[0], my - g[1]) || 1;
//             // past the far side, also clear the block itself
//             const rise = my < g[1] ? g[1] - c[1] : 0;
//             top.push([`${run.len.toFixed(2)} m`, mx + ((mx - g[0]) / away) * 30, my - rise * Math.min(1, Math.abs(my - g[1]) / away) + ((my - g[1]) / away) * 17, 12]);
//           });
//         }
//       }

//       // only the picked plot's own text may cover a neighbour's number
//       const clear = names.filter((n) => !top.some(([text, x, y, size]) => Math.abs(n.x - x) < (n.text.length * n.size + text.length * size) * 0.3
//         && Math.abs(n.y - y) < (n.size + size) * 0.5));
//       // every dark edge first, then every number, so no edge dims the number next to it
//       const write = (n, how) => {
//         ctx.font = `${n.plot ? 700 : 600} ${n.size}px ${SANS}`;
//         ctx.globalAlpha = n.alpha * (pick ? 0.75 : 1);
//         how(n);
//       };
//       ctx.strokeStyle = INK;
//       clear.forEach((n) => write(n, () => { ctx.lineWidth = haloWidth(n.size); ctx.strokeText(n.text, n.x, n.y); }));
//       clear.forEach((n) => write(n, () => { ctx.fillStyle = n.colour; ctx.fillText(n.text, n.x, n.y); }));
//       spotsRef.current = clear.filter((n) => n.plot)
//         .map((n) => ({ name: n.f.name, x: n.x, y: n.y, hw: n.text.length * n.size * 0.3 + 4, hh: n.size * 0.37 + 1 }));
//       ctx.globalAlpha = 1;
//       top.forEach((l) => halo(...l));

//       ctx.restore();
//       if (front) {
//         const fade = Math.min(1, (1 - sweep) * 3);
//         ctx.globalAlpha = fade;
//         pen.stroke(pen.line({ pts: front, closed: true }), LINE.site, [...soft(GOLD_RGB, 0.8, 46), [GOLD, 0]]);
//         ctx.globalAlpha = 1;
//       }

//       if (p.aligning) {
//         ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(12,12,10,0.7)'; ctx.lineWidth = 1;
//         const seen = new Set();
//         p.layout.plots.forEach((f) => f.pts.forEach((q) => {
//           const k = cornerKey(q);
//           if (seen.has(k)) return;
//           seen.add(k);
//           const v = view.toCamera(cam.toDir(q));
//           if (v[2] <= NEAR) return;
//           const s = view.toScreen(v);
//           ctx.beginPath(); ctx.arc(s[0], s[1], 3.5, 0, 7); ctx.fill(); ctx.stroke();
//         }));
//         p.pins.forEach((pin, i) => {
//           const v = view.toCamera(pin.dir);
//           if (v[2] <= 0) return;
//           const s = view.toScreen(v);
//           const to = view.toCamera(cam.toDir(pin.at));
//           if (to[2] > NEAR) {
//             ctx.beginPath(); ctx.moveTo(...s); ctx.lineTo(...view.toScreen(to));
//             ctx.strokeStyle = '#FFD24A'; ctx.lineWidth = 2; ctx.stroke();
//           }
//           ctx.beginPath(); ctx.arc(s[0], s[1], 10, 0, 7);
//           ctx.fillStyle = '#FFD24A'; ctx.fill();
//           ctx.font = `700 12px ${SANS}`; ctx.fillStyle = '#1B1C19';
//           ctx.fillText(String(i + 1), s[0], s[1] + 0.5);
//         });
//       }
//     };

//     L.tap = (engine, x, y) => {
//       const p = props.current;
//       if (p.aligning) return;
//       const name = plotAt(engine, x, y);
//       if (name) p.onSelect(name === p.selected ? null : name);
//     };

//     L.hover = (engine, x, y) => {
//       const name = x == null || props.current.aligning ? null : plotAt(engine, x, y);
//       if (name === hoverRef.current) return;
//       hoverRef.current = name;
//       engine.canvas.style.cursor = name ? 'pointer' : '';
//       engine.draw();
//     };

//     /* align mode: true when the press landed on a plot corner (or a pin) */
//     L.grab = (engine, x, y) => {
//       const p = props.current;
//       if (!p.aligning || !p.camera) return false;
//       const cam = makeCamera(p.camera); const view = engine.projector();
//       let best = null;
//       const offer = (dir, at, index, reach) => {
//         const v = view.toCamera(dir);
//         if (v[2] <= NEAR * 1e-3) return;
//         const s = view.toScreen(v);
//         const d = Math.hypot(s[0] - x, s[1] - y);
//         if (d < reach && (!best || d < best.d)) best = { d, at, index };
//       };
//       p.pins.forEach((pin, i) => offer(pin.dir, pin.at, i, GRAB_PX));
//       if (!best) {
//         const taken = new Set(p.pins.map((pin) => cornerKey(pin.at)));
//         p.layout.plots.forEach((f) => f.pts.forEach((q) => {
//           if (!taken.has(cornerKey(q))) offer(cam.toDir(q), q, p.pins.length, GRAB_PX);
//         }));
//       }
//       grabRef.current = best;
//       return !!best;
//     };
//     const pinHere = (engine, x, y) => {
//       const { at, index } = grabRef.current;
//       const next = [...props.current.pins];
//       next[index] = { at, dir: engine.unproject(x, y) };
//       return next;
//     };
//     L.dragTo = (engine, x, y) => {
//       grabRef.current.moved = true;
//       props.current.onPinMove(pinHere(engine, x, y));
//     };
//     /* a corner tapped without dragging means "this one is already right" */
//     L.drop = () => {
//       const { at, index, moved } = grabRef.current; const p = props.current;
//       grabRef.current = null;
//       if (moved || index < p.pins.length) return;
//       const d = makeCamera(p.camera).toDir(at); const l = Math.hypot(...d);
//       p.onPinMove([...p.pins, { at, dir: d.map((v) => v / l) }]);
//     };

//     return () => ['draw', 'tap', 'hover', 'grab', 'dragTo', 'drop'].forEach((k) => { delete L[k]; });
//   }, [layer]);

//   /* anything that changes the picture without the view moving */
//   useEffect(() => { layer.current.engine?.draw(); });

//   return <canvas ref={canvasRef} className="pano-plots" aria-hidden="true" />;
// }







import { useEffect, useRef } from 'react';
import { buildRuns, centroid } from '../../lib/geometry';
import { makeCamera } from '../../lib/panoramaCamera';
import { insideRing, outlineOf } from '../../lib/siteOutline';
import { STATUS_LEGEND } from '../../utils/plotHelpers';
import { SANS } from '../../theme/tokens';
import { makePen } from './groundInk';
import { labelSize, maxNumber } from './labels';

/* The layout, painted over the 360° photo. Same features, names and statuses
   as the Google map (lib/buildLayout), so a plot is the same plot in both.

   It is a plain canvas redrawn in the renderer's own frame, which is what
   keeps the lines glued to the photo while it turns. Clicks are not matched
   against drawn shapes: the tap is followed down to the ground and tested
   against the real plot polygon.

   Lines carry the drawing and fills stay glass-thin, in this order of weight:
   the layout's outer edge (gold), the edge of each block of plots (bright
   white), the lines between neighbours (fine white). Widths are in metres on
   the ground, see groundInk. */

const NEAR = 0.1;          // metres in front of the lens
const GRAB_PX = 24;        // how close a finger must land to a corner

const FILL = {
  around: 'rgba(6,10,8,0.40)',
  road: 'rgba(8,11,12,0.26)',
  plot: 'rgba(255,248,232,0.07)',
  plotHover: 'rgba(255,248,232,0.26)',
};
/* with the status switch on: one tint per status, taken from the same colours as the map and legend */
const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
const statusLook = (label) => label.toLowerCase().replace(/\s+/g, '-');
STATUS_LEGEND.forEach(({ label, color }) => {
  if (!color) return;   // Available: no colour, drawn as a plain plot
  FILL[statusLook(label)] = `rgba(${hexRgb(color)},0.36)`;
  FILL[statusLook(label) + 'Hover'] = `rgba(${hexRgb(color)},0.55)`;
});
/* raw status (e.g. 'token', 'sold') → the legend entry it counts under */
const lookOf = (raw) => {
  const k = String(raw ?? '').trim().toLowerCase();
  const hit = STATUS_LEGEND.find((e) => e.keys.includes(k));
  return hit && hit.color ? statusLook(hit.label) : 'plot';
};
/* open spaces and amenity spaces look the same: one blue for all shared land */
const SHARED = { fill: 'rgba(62,150,230,0.22)', line: '#9FD6FF', glow: 'rgba(84,172,250', ink: '#E6F4FF' };
const SPACE = {
  open_space: SHARED,
  amenity: SHARED,
  utility: { fill: 'rgba(110,140,185,0.24)', line: '#C3D4F0', glow: 'rgba(140,170,220', ink: '#EDF2F8' },
  htl: { fill: 'rgba(150,172,110,0.22)', quiet: 'rgba(214,224,170,0.10)', line: '#DCE8BE', glow: 'rgba(170,196,120', ink: '#F1F4EB' },
};
/* a glow: the same line again, wider and fainter, in steps too small to see */
const soft = (rgb, alpha, px) => [1, 0.74, 0.52, 0.33, 0.17].map((k) => [`${rgb},${(alpha / 5).toFixed(3)})`, px * k]);
const WHITE_RGB = 'rgba(255,255,255';
const shade = (px) => soft('rgba(4,8,6', 0.55, px);   // under every line, so white holds on pale soil
const INK = 'rgba(8,12,10,0.66)';
const GOLD = '#FFD98C';
const GOLD_RGB = 'rgba(255,196,92';
const PICK_RGB = 'rgba(196,84,226';        // SELECTED_FILL, lifted so it glows on dark ground

/* painted width in metres, then the fewest and most pixels it may take */
const LINE = {
  inner: { metres: 0.2, min: 0.75, max: 2.4 },
  frame: { metres: 0.32, min: 1.1, max: 3.8 },
  space: { metres: 0.26, min: 0.9, max: 3 },
  site: { metres: 0.45, min: 1.5, max: 4.6 },
  hover: { metres: 0.36, min: 1.6, max: 4 },
  align: { metres: 0.16, min: 0.8, max: 2 },
};

const REVEAL_MS = 1700;
const LIFT_MS = 420;
const LIFT_H = 2.5;          // metres the picked plot stands up
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - ((2 - 2 * t) ** 2) / 2);

const circle = ({ x, y }, r) => Array.from({ length: 72 }, (_, i) => [
  x + Math.cos((i / 36) * Math.PI) * r, y + Math.sin((i / 36) * Math.PI) * r,
]);
/* from the drone to the farthest corner of the layout */
const reachOf = ({ bounds: b }, c) => Math.hypot(
  Math.max(Math.abs(b.x0 - c.x), Math.abs(b.x1 - c.x)), Math.max(Math.abs(b.y0 - c.y), Math.abs(b.y1 - c.y)),
) + 4;

/* Where a road's name fits on the road itself: at its label point, then again
   every REPEAT metres, at the largest size that stays on the tarmac. */
const REPEAT = 70;
const lettering = new WeakMap();
function roadLettering(f, text) {
  let spots = lettering.get(f);
  if (spots) return spots;
  spots = [];
  const along = (f.angle * Math.PI) / 180;
  for (const angle of [along, along + Math.PI / 2]) {
    const u = [Math.cos(angle), Math.sin(angle)];
    for (let size = 3.4; size >= 1.8 && !spots.length; size -= 0.4) {
      const l = text.length * size * 0.36; const h = size * 0.6;
      const fits = ([x, y]) => [-1, -0.5, 0, 0.5, 1].every((a) => [-1, 1].every((b) => insideRing(
        f.pts, x + u[0] * l * a - u[1] * h * b, y + u[1] * l * a + u[0] * h * b,
      )));
      for (let k = -8; k <= 8; k += 1) {
        const at = [f.lp[0] + u[0] * k * REPEAT, f.lp[1] + u[1] * k * REPEAT];
        if (fits(at)) spots.push({ at, angle, size });
      }
    }
    if (spots.length) break;
  }
  lettering.set(f, spots);
  return spots;
}

const haloWidth = (size) => Math.max(1.2, Math.min(3, size * 0.2));

const edgeDistance = (ring, [px, py]) => {
  let best = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, ay] = ring[i]; const [bx, by] = ring[(i + 1) % ring.length];
    const vx = bx - ax; const vy = by - ay;
    const l2 = vx * vx + vy * vy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2)) : 0;
    best = Math.min(best, Math.hypot(px - ax - vx * t, py - ay - vy * t));
  }
  return best;
};

const cornerKey = ([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`;

export default function PlotLayer({
  layer, layout, camera, status, showStatus, selected, onSelect,
  aligning = false, pins = [], onPinMove,
}) {
  const canvasRef = useRef(null);
  const hoverRef = useRef(null);
  const grabRef = useRef(null);
  const revealRef = useRef({});
  const pickRef = useRef({});
  const spotsRef = useRef([]);   // where each number was last drawn
  const props = useRef({});
  props.current = {
    layout, camera, status, showStatus, selected, onSelect, aligning, pins, onPinMove,
  };

  useEffect(() => {
    const L = layer.current;

    const plotAt = (engine, x, y) => {
      const { camera: c, layout: lay } = props.current;
      // far plots are a few pixels tall: pressing a number always means that plot
      const near = spotsRef.current.filter((s) => Math.abs(s.x - x) < s.hw && Math.abs(s.y - y) < s.hh)
        .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      if (near) return near.name;
      const g = c && makeCamera(c).toGround(engine.unproject(x, y));
      return (g && lay.plots.find((f) => insideRing(f.pts, g[0], g[1]))?.name) || null;
    };

    L.draw = (engine) => {
      const cv = canvasRef.current;
      if (!cv) return;
      const { width, height } = engine.canvas;
      if (cv.width !== width || cv.height !== height) { cv.width = width; cv.height = height; }
      const ctx = cv.getContext('2d');
      const p = props.current;
      const W = engine.canvas.clientWidth || 1; const H = engine.canvas.clientHeight || 1;
      ctx.setTransform(width / W, 0, 0, height / H, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!p.camera) return;

      const cam = makeCamera(p.camera);
      const view = engine.projector();
      const pen = makePen(ctx, cam, view, W, H);
      const { site, edges } = outlineOf(p.layout);
      const halo = (text, x, y, size, color = '#fff', weight = 600) => {
        ctx.font = `${weight} ${size}px ${SANS}`;
        ctx.lineWidth = haloWidth(size);
        ctx.strokeStyle = INK;
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
      };
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';

      /* ── the layout sweeps out from under the drone when it first appears ── */
      const reveal = revealRef.current;
      let sweep = 1;
      if (p.aligning) reveal.start = -Infinity;
      if (reveal.start == null) {
        if (!engine.layers?.some(Boolean)) return;   // no photo yet
        reveal.start = still() ? -Infinity : performance.now();
      }
      const t = (performance.now() - reveal.start) / REVEAL_MS;
      if (t < 1) { sweep = easeInOut(Math.max(0, t)); engine.draw(); }
      const front = sweep < 1 ? circle(p.camera, 4 + reachOf(p.layout, p.camera) * sweep) : null;
      ctx.save();
      if (front) {
        ctx.beginPath();
        pen.trace(pen.ring(front));
        ctx.clip();
      }

      /* ── what is in view ── */
      const shown = [];
      p.layout.sorted.forEach((f) => {
        const ring = pen.ring(f.pts);
        if (ring.length < 3 || !pen.onScreen(ring)) return;
        const isPlot = f.kind === 'plot';
        shown.push({
          f, ring, isPlot,
          picked: isPlot && f.name === p.selected,
          hover: isPlot && f.name === hoverRef.current,
          look: isPlot && p.showStatus ? lookOf(p.status?.[f.name]) : 'plot',
        });
      });
      const rings = (test) => shown.filter(test).map((s) => s.ring);
      const sides = (test, kind) => shown.filter(test).flatMap((s) => edges.get(s.f)[kind].flatMap(pen.line));

      /* ── tints ── the photo stays the picture; colour only says what is what */
      if (!p.aligning) {
        // everything that is not the site steps back
        if (site) {
          ctx.beginPath();
          ctx.rect(-1, -1, W + 2, H + 2);
          pen.trace(pen.ring(site));
          ctx.closePath();
          ctx.fillStyle = FILL.around;
          ctx.fill('evenodd');
        }
        // roads are whatever is left of the site once the rest is cleared off it,
        // so the tint has no seams where two road shapes meet
        const ground = site ? [pen.ring(site)] : rings((s) => s.f.kind === 'road');
        pen.fill(ground.filter((r) => r.length > 2), FILL.road);
        ctx.globalCompositeOperation = 'destination-out';
        rings((s) => s.f.kind !== 'road').forEach((r) => pen.fill([r], '#000'));
        ctx.globalCompositeOperation = 'source-over';
      }
      shown.forEach((s) => {
        if (s.f.kind === 'road' || (p.aligning && s.isPlot)) return;
        pen.fill([s.ring], s.isPlot
          ? FILL[s.look + (s.hover ? 'Hover' : '')]
          // a green space would read as a free plot while status is shown
          : (p.showStatus && SPACE[s.f.kind].quiet) || SPACE[s.f.kind].fill);
      });

      /* ── borders ── */
      const plot = (s) => s.isPlot;
      if (p.aligning) {
        pen.stroke([...sides(plot, 'inner'), ...sides(plot, 'frame')], LINE.align, [['rgba(255,255,255,0.95)', 0]]);
      } else {
        Object.entries(SPACE).forEach(([kind, { line, glow }]) => {
          const is = (s) => s.f.kind === kind;
          pen.stroke([...sides(is, 'frame'), ...sides(is, 'inner')], LINE.space, [...soft(glow, 0.5, 18), [line, 0]]);
        });
        const inner = sides(plot, 'inner'); const frame = sides(plot, 'frame');
        pen.stroke(inner, LINE.inner, [...shade(6), ...soft(WHITE_RGB, 0.2, 8), ['rgba(255,255,255,0.96)', 0]]);
        pen.stroke(frame, LINE.frame, [...shade(9), ...soft(WHITE_RGB, 0.4, 18), ['#fff', 0]]);
        if (site) {
          pen.stroke(pen.line({ pts: site, closed: true }), LINE.site, [...shade(10), ...soft(GOLD_RGB, 0.6, 22), [GOLD, 0]]);
        }
        pen.stroke(
          shown.filter((s) => s.hover && !s.picked).flatMap((s) => pen.line({ pts: s.f.pts, closed: true })),
          LINE.hover, [...soft(WHITE_RGB, 0.6, 22), ['#fff', 0]],
        );
      }

      /* ── names ── */
      const names = [];
      const biggest = maxNumber(W, H);
      shown.forEach(({ f, ring, isPlot, picked }) => {
        if (picked) return;
        const text = isPlot ? String(f.label ?? f.name) : (f.title || '').trim();
        if (!text) return;
        if (f.kind === 'road' && !p.aligning) {
          const spots = roadLettering(f, text);
          if (spots.length) {
            spots.forEach((s) => pen.paint(text, s.at, s.angle, s.size, SANS));
            return;
          }
        }
        const c = pen.point(f.lp);
        if (!c) return;
        const { size, alpha } = labelSize(ring, c, text, isPlot ? biggest : biggest + 1);
        if (!alpha) return;
        names.push({ f, text, x: c[0], y: c[1], size, alpha, plot: isPlot, colour: SPACE[f.kind]?.ink ?? '#fff' });
      });

      /* ── the picked plot stands up out of the ground as a glass block ── */
      const top = [];   // its own text, drawn last
      const pick = shown.find((s) => s.picked);
      if (pickRef.current.name !== p.selected) pickRef.current = { name: p.selected, start: performance.now() };
      if (pick) {
        const k = still() ? 1 : Math.min(1, (performance.now() - pickRef.current.start) / LIFT_MS);
        if (k < 1) engine.draw();
        const up = 1 - (1 - k) ** 3;
        const { f, ring } = pick;

        ctx.beginPath();
        ctx.rect(-1, -1, W + 2, H + 2);
        pen.trace(ring); ctx.closePath();
        ctx.fillStyle = `rgba(6,10,8,${0.3 * up})`;
        ctx.fill('evenodd');

        const raised = makeCamera({ ...p.camera, height: p.camera.height - Math.min(LIFT_H, p.camera.height * 0.4) * up });
        const roof = pen.ring(f.pts, raised);
        const walls = f.pts.map((a, i) => {
          const b = f.pts[(i + 1) % f.pts.length];
          return {
            far: Math.hypot((a[0] + b[0]) / 2 - cam.x, (a[1] + b[1]) / 2 - cam.y),
            quad: [pen.point(a), pen.point(b), pen.point(b, raised), pen.point(a, raised)],
          };
        }).filter((w) => w.quad.every(Boolean)).sort((a, b) => b.far - a.far);
        pen.fill([ring], `${PICK_RGB},0.14)`);
        walls.forEach(({ quad }) => {
          const g = ctx.createLinearGradient(quad[0][0], quad[0][1], quad[3][0], quad[3][1] - 0.01);
          g.addColorStop(0, `${PICK_RGB},0.36)`);
          g.addColorStop(1, `${PICK_RGB},0.06)`);
          pen.fill([quad], g);
        });
        pen.fill([roof], `${PICK_RGB},0.16)`);
        pen.stroke(pen.line({ pts: f.pts, closed: true }), LINE.hover, [...soft(PICK_RGB, 0.35, 14), ['rgba(246,222,252,0.8)', -1]]);
        const loop = [...roof, roof[0]];
        pen.stroke([{ pts: loop, closed: true }], LINE.hover, [...soft(PICK_RGB, 0.6, 16), ['#FDF1FF', 0]]);

        const c = pen.point(f.lp, raised); const g = pen.point(f.lp);
        if (c && g) {
          const text = String(f.label ?? f.name);
          const size = Math.max(13, Math.min(biggest + 6, (edgeDistance(roof, c) * 1.1) / Math.hypot(0.3 * text.length, 0.5)));
          top.push([text, c[0], c[1], size, '#fff', 700]);
          // the same corner-to-corner figures the map prints
          buildRuns(f.pts, f.sides, centroid(f.pts)).forEach((run) => {
            const s = pen.point(run.p1); const e = pen.point(run.p2);
            if (!s || !e || Math.hypot(e[0] - s[0], e[1] - s[1]) < 44) return;
            const mx = (s[0] + e[0]) / 2; const my = (s[1] + e[1]) / 2;
            const away = Math.hypot(mx - g[0], my - g[1]) || 1;
            // past the far side, also clear the block itself
            const rise = my < g[1] ? g[1] - c[1] : 0;
            top.push([`${run.len.toFixed(2)} m`, mx + ((mx - g[0]) / away) * 30, my - rise * Math.min(1, Math.abs(my - g[1]) / away) + ((my - g[1]) / away) * 17, 12]);
          });
        }
      }

      // only the picked plot's own text may cover a neighbour's number
      const clear = names.filter((n) => !top.some(([text, x, y, size]) => Math.abs(n.x - x) < (n.text.length * n.size + text.length * size) * 0.3
        && Math.abs(n.y - y) < (n.size + size) * 0.5));
      // every dark edge first, then every number, so no edge dims the number next to it
      const write = (n, how) => {
        ctx.font = `${n.plot ? 700 : 600} ${n.size}px ${SANS}`;
        ctx.globalAlpha = n.alpha * (pick ? 0.75 : 1);
        how(n);
      };
      ctx.strokeStyle = INK;
      clear.forEach((n) => write(n, () => { ctx.lineWidth = haloWidth(n.size); ctx.strokeText(n.text, n.x, n.y); }));
      clear.forEach((n) => write(n, () => { ctx.fillStyle = n.colour; ctx.fillText(n.text, n.x, n.y); }));
      spotsRef.current = clear.filter((n) => n.plot)
        .map((n) => ({ name: n.f.name, x: n.x, y: n.y, hw: n.text.length * n.size * 0.3 + 4, hh: n.size * 0.37 + 1 }));
      ctx.globalAlpha = 1;
      top.forEach((l) => halo(...l));

      ctx.restore();
      if (front) {
        const fade = Math.min(1, (1 - sweep) * 3);
        ctx.globalAlpha = fade;
        pen.stroke(pen.line({ pts: front, closed: true }), LINE.site, [...soft(GOLD_RGB, 0.8, 46), [GOLD, 0]]);
        ctx.globalAlpha = 1;
      }

      if (p.aligning) {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(12,12,10,0.7)'; ctx.lineWidth = 1;
        const seen = new Set();
        p.layout.plots.forEach((f) => f.pts.forEach((q) => {
          const k = cornerKey(q);
          if (seen.has(k)) return;
          seen.add(k);
          const v = view.toCamera(cam.toDir(q));
          if (v[2] <= NEAR) return;
          const s = view.toScreen(v);
          ctx.beginPath(); ctx.arc(s[0], s[1], 3.5, 0, 7); ctx.fill(); ctx.stroke();
        }));
        p.pins.forEach((pin, i) => {
          const v = view.toCamera(pin.dir);
          if (v[2] <= 0) return;
          const s = view.toScreen(v);
          const to = view.toCamera(cam.toDir(pin.at));
          if (to[2] > NEAR) {
            ctx.beginPath(); ctx.moveTo(...s); ctx.lineTo(...view.toScreen(to));
            ctx.strokeStyle = '#FFD24A'; ctx.lineWidth = 2; ctx.stroke();
          }
          ctx.beginPath(); ctx.arc(s[0], s[1], 10, 0, 7);
          ctx.fillStyle = '#FFD24A'; ctx.fill();
          ctx.font = `700 12px ${SANS}`; ctx.fillStyle = '#1B1C19';
          ctx.fillText(String(i + 1), s[0], s[1] + 0.5);
        });
      }
    };

    L.tap = (engine, x, y) => {
      const p = props.current;
      if (p.aligning) return;
      const name = plotAt(engine, x, y);
      if (name) p.onSelect(name === p.selected ? null : name);
    };

    L.hover = (engine, x, y) => {
      const name = x == null || props.current.aligning ? null : plotAt(engine, x, y);
      if (name === hoverRef.current) return;
      hoverRef.current = name;
      engine.canvas.style.cursor = name ? 'pointer' : '';
      engine.draw();
    };

    /* align mode: true when the press landed on a plot corner (or a pin) */
    L.grab = (engine, x, y) => {
      const p = props.current;
      if (!p.aligning || !p.camera) return false;
      const cam = makeCamera(p.camera); const view = engine.projector();
      let best = null;
      const offer = (dir, at, index, reach) => {
        const v = view.toCamera(dir);
        if (v[2] <= NEAR * 1e-3) return;
        const s = view.toScreen(v);
        const d = Math.hypot(s[0] - x, s[1] - y);
        if (d < reach && (!best || d < best.d)) best = { d, at, index };
      };
      p.pins.forEach((pin, i) => offer(pin.dir, pin.at, i, GRAB_PX));
      if (!best) {
        const taken = new Set(p.pins.map((pin) => cornerKey(pin.at)));
        p.layout.plots.forEach((f) => f.pts.forEach((q) => {
          if (!taken.has(cornerKey(q))) offer(cam.toDir(q), q, p.pins.length, GRAB_PX);
        }));
      }
      grabRef.current = best;
      return !!best;
    };
    const pinHere = (engine, x, y) => {
      const { at, index } = grabRef.current;
      const next = [...props.current.pins];
      next[index] = { at, dir: engine.unproject(x, y) };
      return next;
    };
    L.dragTo = (engine, x, y) => {
      grabRef.current.moved = true;
      props.current.onPinMove(pinHere(engine, x, y));
    };
    /* a corner tapped without dragging means "this one is already right" */
    L.drop = () => {
      const { at, index, moved } = grabRef.current; const p = props.current;
      grabRef.current = null;
      if (moved || index < p.pins.length) return;
      const d = makeCamera(p.camera).toDir(at); const l = Math.hypot(...d);
      p.onPinMove([...p.pins, { at, dir: d.map((v) => v / l) }]);
    };

    return () => ['draw', 'tap', 'hover', 'grab', 'dragTo', 'drop'].forEach((k) => { delete L[k]; });
  }, [layer]);

  /* anything that changes the picture without the view moving */
  useEffect(() => { layer.current.engine?.draw(); });

  return <canvas ref={canvasRef} className="pano-plots" aria-hidden="true" />;
}