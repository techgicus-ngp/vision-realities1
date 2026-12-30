
import { useEffect, useMemo, useRef } from 'react';
import { makeCamera } from '../../lib/panoramaCamera';
import { LANDMARKS, NEARBY_M } from '../../config/landmarks';
import './LandmarkLayer.css';

const STEM = 44;        // px from the spot on the ground up to the pin
const LEVEL = 56;       // px each further pin is raised to clear another

/* one line-drawing per kind of place, set by `icon` in config/landmarks.js */
const ICONS = {
  school: 'M2 9l10-5 10 5-10 5zM6 11.5V17c3.5 2.5 8.500 2.500 12 0v-5.500M22 9v6',
  village: 'M3 20V11l5-4 5 4v9M13 20v-6l4-3 4 3v6M2 20h20M7 20v-4h2v4',
  homes: 'M4 21V5h9v16M13 10h7v11M2 21h20M7 9h3M7 13h3M7 17h3M16 14h1M16 17h1',
  power: 'M13 2L4 14h7l-1 8 9-12h-7z',
  place: 'M12 21s-7-6-7-11.500a7 7 0 0 1 14 0C19 15 12 21 12 21zM12 7.500a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
};

const distanceText = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

/* the layout's middle, in drawing metres */
function middleOf(layout) {
  const xs = []; const ys = [];
  layout.plots.forEach((p) => p.pts.forEach(([x, y]) => { xs.push(x); ys.push(y); }));
  if (!xs.length) return null;
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

/**
 * Landmark pins over the panorama, each with its name and distance.
 * `marks` is a ref the viewer calls with its renderer on every frame, so the
 * pins are moved directly and React does not re-render while the view turns.
 */
export default function LandmarkLayer({ marks, layout, camera, onChange }) {
  const redraw = useRef(onChange);
  redraw.current = onChange;
  const pins = useRef(new Map());

  const places = useMemo(() => {
    const centre = middleOf(layout);
    if (!centre) return [];
    const cam = makeCamera(camera);
    return LANDMARKS.map((l) => {
      const at = layout.toDraw(l.lat, l.lng);
      const metres = Math.hypot(at[0] - centre[0], at[1] - centre[1]);
      if (Math.hypot(at[0] - camera.x, at[1] - camera.y) > (l.within ?? NEARBY_M)) return null;
      /* `showAt` moves only the drawing: same direction from the drone, but
         that many metres out. The written distance stays the real one. */
      const k = l.showAt ? l.showAt / Math.hypot(at[0] - camera.x, at[1] - camera.y) : 1;
      const spot = [camera.x + (at[0] - camera.x) * k, camera.y + (at[1] - camera.y) * k];
      return { ...l, dir: cam.toDir(spot), metres };
    }).filter(Boolean);
  }, [layout, camera]);

  useEffect(() => {
    const draw = (engine) => {
      const view = engine.projector();
      const width = engine.canvas.clientWidth;
      const taken = [];

      places.map((p) => {
        const v = view.toCamera(p.dir);
        return { p, at: v[2] > 0 ? view.toScreen(v) : null };
      }).sort((a, b) => a.p.metres - b.p.metres).forEach(({ p, at }) => {
        const el = pins.current.get(p.id);
        if (!el) return;
        if (!at || at[0] < -80 || at[0] > width + 80) { el.style.display = 'none'; return; }
        el.style.display = '';
        el.wide ||= el.lastChild.offsetWidth;   // measured once
        const half = (el.wide || 120) / 2 + 4;
        let level = 0;
        /* raise a pin until its label is clear of the nearer ones */
        while (level < 4 && taken.some((t) => Math.abs(t.x - at[0]) < t.half + half
          && Math.abs(t.y - (at[1] - level * LEVEL)) < LEVEL)) level += 1;
        taken.push({ x: at[0], y: at[1] - level * LEVEL, half });
        el.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`;
        el.style.setProperty('--stem', `${STEM + level * LEVEL}px`);
      });

    };
    marks.current = draw;
    redraw.current?.();
    return () => { marks.current = null; };
  }, [marks, places]);

  return (
    <div className="pano-marks">
      {places.map((p) => (
        <div
          key={p.id}
          className="pano-mark"
          style={{ '--mark': p.color, display: 'none' }}
          ref={(el) => { if (el) pins.current.set(p.id, el); else pins.current.delete(p.id); }}
        >
          <i className="pano-mark-stem" />
          <i className="pano-mark-dot" />
          <span className="pano-mark-card">
            <span className="pano-mark-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[p.icon] || ICONS.place} /></svg>
            </span>
            <span className="pano-mark-text">
              <b>{p.name}</b>
              <small>{distanceText(p.metres)} away</small>
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}