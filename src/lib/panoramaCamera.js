/* Where a point on the ground appears in a 360° photo, and the reverse.

   Ground points are the layout's own drawing metres (lib/geo): x east, y
   south. The photo is a sphere seen from a camera standing `height` metres
   above that ground. A camera is

     { x, y, height, heading, tiltX, tiltY }

   heading = compass bearing of the photo's centre; tiltX / tiltY = how far
   the photo's horizon is off level. All angles in degrees.

   Directions are [right, up, back] vectors, the same axes the renderer uses:
   the photo's centre is [0, 0, -1]. The ground is taken as one flat plane. */

const RAD = Math.PI / 180;
const CAMERA_KEYS = ['x', 'y', 'height', 'heading', 'tiltX', 'tiltY'];

/** Precomputes the sines once; call it per frame, not per point. */
export function makeCamera(c) {
  const ch = Math.cos(c.heading * RAD); const sh = Math.sin(c.heading * RAD);
  const ca = Math.cos((c.tiltX || 0) * RAD); const sa = Math.sin((c.tiltX || 0) * RAD);
  const cb = Math.cos((c.tiltY || 0) * RAD); const sb = Math.sin((c.tiltY || 0) * RAD);

  return {
    ...c,
    /** ground point → direction in the photo (length = distance in metres) */
    toDir([x, y]) {
      const e = x - c.x; const n = c.y - y; const u = -c.height;
      const r = e * ch - n * sh; const f = e * sh + n * ch;
      const u1 = u * ca - f * sa; const f1 = u * sa + f * ca;
      return [r * cb - u1 * sb, r * sb + u1 * cb, -f1];
    },
    /** direction in the photo → ground point, or null above the horizon */
    toGround([dx, dy, dz]) {
      const r = dx * cb + dy * sb; const u1 = -dx * sb + dy * cb; const f1 = -dz;
      const u = u1 * ca + f1 * sa; const f = -u1 * sa + f1 * ca;
      if (u > -0.004 * Math.hypot(r, u, f)) return null;
      const t = -c.height / u;
      return [c.x + (r * ch + f * sh) * t, c.y - (f * ch - r * sh) * t];
    },
  };
}

export const dirFromAngles = (yaw, pitch) => [
  Math.sin(yaw * RAD) * Math.cos(pitch * RAD),
  Math.sin(pitch * RAD),
  -Math.cos(yaw * RAD) * Math.cos(pitch * RAD),
];

export const anglesFromDir = ([x, y, z]) => ({
  yaw: Math.atan2(x, -z) / RAD,
  pitch: Math.atan2(y, Math.hypot(x, z)) / RAD,
});

/* ── ALIGNMENT ───────────────────────────────────────────────────────────
   Given pins { at: [x, y] ground, dir: where it really is in the photo },
   finds the camera that explains them best.

   The photo's own GPS, height and heading are used as a starting belief with
   the error a normal drone has. That keeps one or two pins from bending the
   camera into nonsense; with four or more the pins decide everything. */
const SPREAD = { x: 4, y: 4, height: 3, heading: 12, tiltX: 0.6, tiltY: 0.6 };
const ROUGH = { ...SPREAD, x: 300, y: 300, height: 40 };   // a photo without GPS
const PIN_SPREAD = 0.1;   // degrees — how exactly a person can place a pin

function residuals(v, pins, prior, spread) {
  const cam = makeCamera(Object.fromEntries(CAMERA_KEYS.map((k, i) => [k, v[i]])));
  const out = [];
  pins.forEach(({ at, dir }) => {
    const p = cam.toDir(at); const l = Math.hypot(...p);
    for (let i = 0; i < 3; i += 1) out.push((p[i] / l - dir[i]) / RAD / PIN_SPREAD);
  });
  CAMERA_KEYS.forEach((k, i) => out.push((v[i] - prior[k]) / spread[k]));
  return out;
}

/* Gaussian elimination with pivoting, for the 6×6 step */
function solveLinear(A, b) {
  const n = b.length;
  const m = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c += 1) {
    let p = c;
    for (let r = c + 1; r < n; r += 1) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-14) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = c + 1; r < n; r += 1) {
      const k = m[r][c] / m[c][c];
      for (let j = c; j <= n; j += 1) m[r][j] -= k * m[c][j];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r -= 1) {
    let s = m[r][n];
    for (let j = r + 1; j < n; j += 1) s -= m[r][j] * x[j];
    x[r] = s / m[r][r];
  }
  return x;
}

const sumSq = (r) => r.reduce((s, q) => s + q * q, 0);

/* Levenberg–Marquardt from one starting heading */
function descend(pins, prior, spread, start) {
  let v = CAMERA_KEYS.map((k) => start[k]);
  let r = residuals(v, pins, prior, spread);
  let cost = sumSq(r);
  let damp = 1e-3;
  for (let it = 0; it < 40; it += 1) {
    const J = v.map((x, i) => {
      const w = [...v]; w[i] = x + 1e-4;
      return residuals(w, pins, prior, spread).map((q, j) => (q - r[j]) / 1e-4);
    });
    const g = J.map((col) => -col.reduce((s, q, j) => s + q * r[j], 0));
    const A = J.map((a, i) => J.map((b, k) => {
      const s = a.reduce((t, q, j) => t + q * b[j], 0);
      return i === k ? s * (1 + damp) : s;
    }));
    const step = solveLinear(A, g);
    if (!step) break;
    const next = v.map((x, i) => x + step[i]);
    next[2] = Math.max(2, next[2]);
    const nr = residuals(next, pins, prior, spread);
    const nc = sumSq(nr);
    if (nc < cost) {
      const done = cost - nc < 1e-9 * (1 + cost);
      v = next; r = nr; cost = nc; damp = Math.max(1e-9, damp / 5);
      if (done) break;
    } else {
      damp *= 6;
      if (damp > 1e9) break;
    }
  }
  return { v, cost };
}

/**
 * @param pins   [{ at: [x, y], dir: [x, y, z] }]
 * @param prior  the camera from the photo's metadata; `heading: null` = unknown
 * @returns the camera that best fits the pins
 */
export function solveCamera(pins, prior) {
  const base = { tiltX: 0, tiltY: 0, ...prior };
  if (!pins.length) return { ...base, heading: base.heading ?? 0 };
  const known = base.heading != null;
  const belief = base.rough ? ROUGH : SPREAD;
  const spread = known ? belief : { ...belief, heading: 1e6 };
  const starts = known ? [base.heading] : Array.from({ length: 12 }, (_, i) => i * 30);
  let best = null;
  starts.forEach((heading) => {
    const p = { ...base, heading };
    const got = descend(pins, p, spread, p);
    if (!best || got.cost < best.cost) best = got;
  });
  const cam = Object.fromEntries(CAMERA_KEYS.map((k, i) => [k, best.v[i]]));
  cam.heading = ((cam.heading % 360) + 360) % 360;
  return cam;
}

/** How far, in metres on the ground, a pin lands from its plot corner. */
export function pinMiss(camera, pin) {
  const g = makeCamera(camera).toGround(pin.dir);
  return g ? Math.hypot(g[0] - pin.at[0], g[1] - pin.at[1]) : Infinity;
}
