/* How big a plot number is.

   A number is fixed to the middle of its plot and never moves, hides or makes
   room for another one, so nothing jumps while the view turns or zooms. Its
   size depends only on its own plot: small and the same everywhere near the
   drone, and no taller than the plot itself further away. Plots do not
   overlap, so their numbers cannot either. */

const SMALL_SCREEN = 600;                 // px, the shorter side
export const maxNumber = (W, H) => (Math.min(W, H) < SMALL_SCREEN ? 11 : 13);

const FADE = [3.6, 4.6];                  // px: below this a number is a smudge, so it fades

/** free distance from (x, y) to the shape's edge: up, down, left, right */
function reach(ring, x, y) {
  let up = Infinity; let down = Infinity; let left = Infinity; let right = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, ay] = ring[i]; const [bx, by] = ring[(i + 1) % ring.length];
    if ((ax > x) !== (bx > x)) {
      const d = ay + ((by - ay) * (x - ax)) / (bx - ax) - y;
      if (d < 0) up = Math.min(up, -d); else down = Math.min(down, d);
    }
    if ((ay > y) !== (by > y)) {
      const d = ax + ((bx - ax) * (y - ay)) / (by - ay) - x;
      if (d < 0) left = Math.min(left, -d); else right = Math.min(right, d);
    }
  }
  return [up, down, left, right];
}

/* the whole chord, unless the point sits far off its middle */
const chord = (a, b) => Math.min(a + b, 2.5 * Math.min(a, b));

/** → { size, alpha } for `text` centred on (x, y) inside `ring` */
export function labelSize(ring, [x, y], text, max) {
  const [up, down, left, right] = reach(ring, x, y);
  const tall = chord(up, down); const wide = chord(left, right);
  if (!Number.isFinite(tall) || !Number.isFinite(wide)) return { size: 0, alpha: 0 };
  // digits are 0.72 of the font size tall and about 0.58 wide; leave a fifth of the plot free
  const byHeight = tall * 1.1; const byWidth = wide / (0.58 * text.length + 0.2);
  // a slanted strip is tight both ways at once: then go a little smaller than either limit
  const size = Math.min(max, (byHeight ** -4 + byWidth ** -4) ** -0.25);
  return { size, alpha: Math.max(0, Math.min(1, (size - FADE[0]) / (FADE[1] - FADE[0]))) };
}
