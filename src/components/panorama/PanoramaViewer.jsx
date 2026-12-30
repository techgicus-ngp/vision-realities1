// import { useCallback, useEffect, useRef, useState } from 'react';
// import { PanoramaRenderer, wrap } from './PanoramaRenderer';
// import './PanoramaViewer.css';

// const ICONS = {
//   in: 'M12 5v14M5 12h14',
//   out: 'M5 12h14',
//   play: 'M8 5.5v13l10.5-6.5z',
//   pause: 'M8.5 5.5v13M15.5 5.5v13',
//   plots: 'M4 6.5 10 4l10 3v12.5L14 20 4 17zM10 4v14.2M4 12l16 1.2',
//   align: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 11.9v.2',
//   reset: 'M4 11.5 12 5l8 6.5M6.5 10v9h11v-9',
//   expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
//   shrink: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
// };

// export function Tool({ icon, label, ...props }) {
//   return (
//     <button type="button" aria-label={label} title={label} {...props}>
//       <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg>
//     </button>
//   );
// }

// const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

// /**
//  * 360° viewer for an equirectangular panorama cut by tools/make-panorama-tiles.py.
//  *
//  * src          folder holding preview.jpg, base.jpg and tiles/{row}_{col}.jpg (see lib/panorama)
//  * cols, rows   tile grid
//  * initialView  { yaw, pitch, fov } in degrees; yaw 0 is the centre of the photo
//  * heading      compass bearing of the photo's centre; leave out to hide the compass
//  * label        description for screen readers
//  * layer        ref to { draw, tap, hover, grab, dragTo, drop } drawn over the photo (see PlotLayer)
//  * tools        extra buttons for the toolbar
//  * onReady      called once the photo can be seen
//  * children     extra controls drawn over the photo (kept in full screen too)
//  */
// export default function PanoramaViewer({
//   src, cols = 8, rows = 4, initialView, heading, label = '360° panorama', layer, tools, onReady, children,
//   hint = 'Drag to look around. Scroll or pinch to zoom.',
// }) {
//   const root = useRef(null);
//   const canvas = useRef(null);
//   const needle = useRef(null);
//   const bearing = useRef(null);
//   const engine = useRef(null);
//   const home = useRef({ yaw: 0, pitch: -10, fov: 95, ...initialView });
//   const pointers = useRef(new Map());
//   const press = useRef(null);      // a press that may still turn out to be a tap
//   const grabbed = useRef(false);   // the layer is dragging something of its own
//   const motion = useRef({ yaw: 0, pitch: 0, time: 0 });

//   const [ready, setReady] = useState(false);
//   const [error, setError] = useState('');
//   const [spinning, setSpinning] = useState(false);
//   const [touched, setTouched] = useState(false);
//   const [full, setFull] = useState(false);

//   // The compass changes every frame, so it is written straight to the DOM
//   // and React does not re-render while the view moves.
//   const headingRef = useRef(heading);
//   headingRef.current = heading;
//   const showView = useCallback((view, viewer) => {
//     layer?.current.draw?.(viewer);
//     if (headingRef.current == null || !needle.current) return;
//     const deg = (Math.round(headingRef.current + view.yaw) + 720) % 360;
//     needle.current.style.transform = `rotate(${-deg}deg)`;
//     bearing.current.textContent = DIRECTIONS[Math.round(deg / 45) % 8];
//   }, [layer]);
//   useEffect(() => { engine.current?.draw(); }, [heading]);
//   useEffect(() => { if (ready) onReady?.(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

//   useEffect(() => {
//     setReady(false);
//     setError('');
//     const viewer = new PanoramaRenderer(canvas.current, {
//       src, cols, rows, view: home.current,
//       onView: showView, onReady: () => setReady(true), onError: setError,
//     });
//     engine.current = viewer;
//     if (layer) layer.current.engine = viewer;
//     return () => {
//       engine.current = null;
//       if (layer) layer.current.engine = null;
//       viewer.destroy();
//     };
//   }, [src, cols, rows, showView, layer]);

//   useEffect(() => { engine.current?.setSpin(spinning ? 5 : 0); }, [spinning, src, cols, rows, showView]);

//   useEffect(() => {
//     const onFull = () => setFull(!!document.fullscreenElement);
//     document.addEventListener('fullscreenchange', onFull);
//     return () => document.removeEventListener('fullscreenchange', onFull);
//   }, []);

//   // React attaches wheel listeners as passive, which cannot stop page scroll.
//   useEffect(() => {
//     const el = canvas.current;
//     const onWheel = (e) => {
//       e.preventDefault();
//       const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
//       engine.current.zoomBy(Math.exp(Math.max(-120, Math.min(120, pixels)) * 0.002));
//       setTouched(true);
//     };
//     el.addEventListener('wheel', onWheel, { passive: false });
//     return () => el.removeEventListener('wheel', onWheel);
//   }, []);

//   const spot = (e) => {
//     const r = canvas.current.getBoundingClientRect();
//     return [e.clientX - r.left, e.clientY - r.top];
//   };
//   const endGrab = () => {
//     if (!grabbed.current) return;
//     grabbed.current = false;
//     layer.current.drop();
//   };

//   const onPointerDown = (e) => {
//     if (e.button) return;
//     e.currentTarget.setPointerCapture(e.pointerId);
//     press.current = pointers.current.size ? null : { x: e.clientX, y: e.clientY, time: e.timeStamp };
//     if (pointers.current.size) endGrab();
//     else grabbed.current = !!layer?.current.grab?.(engine.current, ...spot(e));
//     pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
//     motion.current = { yaw: 0, pitch: 0, time: e.timeStamp };
//     engine.current.stop();
//     setSpinning(false);
//     setTouched(true);
//   };

//   const onPointerMove = (e) => {
//     const all = pointers.current;
//     const prev = all.get(e.pointerId);
//     if (!prev) {
//       if (e.pointerType === 'mouse') layer?.current.hover?.(engine.current, ...spot(e));
//       return;
//     }
//     const from = press.current;
//     if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6) press.current = null;
//     if (grabbed.current) {
//       all.set(e.pointerId, { x: e.clientX, y: e.clientY });
//       if (!press.current) layer.current.dragTo(engine.current, ...spot(e));
//       return;
//     }
//     // a press that has not moved yet may still be a tap: don't nudge the view
//     if (press.current) return;
//     const next = { x: e.clientX, y: e.clientY };
//     if (all.size === 2) {
//       const other = [...all].find(([id]) => id !== e.pointerId)[1];
//       const gap = (p) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
//       const v = engine.current;
//       v.setView({ fov: (v.view.fov * gap(prev)) / gap(next) });
//     }
//     const moved = engine.current.dragBy((next.x - prev.x) / all.size, (next.y - prev.y) / all.size);
//     const m = motion.current;
//     const dt = Math.max(1, e.timeStamp - m.time) / 1000;
//     const mix = (a, b) => a * 0.6 + b * 0.4;
//     motion.current = { yaw: mix(m.yaw, moved.yaw / dt), pitch: mix(m.pitch, moved.pitch / dt), time: e.timeStamp };
//     all.set(e.pointerId, next);
//   };

//   const onPointerUp = (e) => {
//     if (!pointers.current.delete(e.pointerId) || pointers.current.size) return;
//     if (grabbed.current) { press.current = null; endGrab(); return; }
//     if (press.current) {
//       const quick = e.type === 'pointerup' && e.timeStamp - press.current.time < 600;
//       press.current = null;
//       if (quick) layer?.current.tap?.(engine.current, ...spot(e));
//       return;
//     }
//     const { yaw, pitch, time } = motion.current;
//     const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
//     if (e.type === 'pointerup' && e.timeStamp - time < 60 && !still) engine.current.fling(yaw, pitch);
//   };

//   const onKeyDown = (e) => {
//     const v = engine.current;
//     const now = v.target ?? v.view;
//     const step = now.fov / 8;
//     const act = {
//       ArrowLeft: () => v.easeTo({ yaw: now.yaw - step }),
//       ArrowRight: () => v.easeTo({ yaw: now.yaw + step }),
//       ArrowUp: () => v.easeTo({ pitch: now.pitch + step }),
//       ArrowDown: () => v.easeTo({ pitch: now.pitch - step }),
//       '+': () => v.zoomBy(0.8), '=': () => v.zoomBy(0.8), '-': () => v.zoomBy(1.25),
//       Home: () => v.easeTo(home.current),
//     }[e.key];
//     if (!act || e.ctrlKey || e.metaKey) return;
//     e.preventDefault();
//     setTouched(true);
//     act();
//   };

//   const toggleFull = () => {
//     const change = document.fullscreenElement
//       ? document.exitFullscreen()
//       // the plot sheet sits beside the viewer, so the whole map page goes full screen
//       : (root.current.closest('[data-fullscreen-root]') ?? root.current).requestFullscreen();
//     change.catch(() => {});
//   };

//   return (
//     <div className="pano" ref={root}>
//       <canvas
//         ref={canvas} tabIndex={0} role="application" aria-label={`${label}. Arrow keys look around, plus and minus zoom.`}
//         onPointerDown={onPointerDown} onPointerMove={onPointerMove}
//         onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onKeyDown={onKeyDown}
//         onPointerLeave={() => layer?.current.hover?.(engine.current, null)}
//       />

//       {children}

//       {heading != null && !error && (
//         <button
//           type="button" className="pano-compass" title="Face north" aria-label="Face north"
//           onClick={() => engine.current.easeTo({ yaw: wrap(-heading) })}
//         >
//           <svg viewBox="0 0 48 48" ref={needle} aria-hidden="true">
//             <path className="north" d="M24 3l5 9H19z" /><path d="M24 45l-3-5h6z" />
//           </svg>
//           <span ref={bearing} />
//         </button>
//       )}

//       {error
//         ? <p className="pano-note" role="alert">{error}</p>
//         : !ready
//           ? <p className="pano-note" role="status">Loading panorama…</p>
//           : hint && !touched && <p className="pano-note">{hint}</p>}

//       {!error && (
//         <div className="pano-tools" role="toolbar" aria-label="View controls">
//           <Tool icon="out" label="Zoom out" onClick={() => engine.current.zoomBy(1.35)} />
//           <Tool icon="in" label="Zoom in" onClick={() => engine.current.zoomBy(0.74)} />
//           <Tool
//             icon={spinning ? 'pause' : 'play'} label={spinning ? 'Stop rotating' : 'Rotate automatically'}
//             onClick={() => { engine.current.stop(); setSpinning(!spinning); setTouched(true); }}
//           />
//           <Tool icon="reset" label="Back to start view" onClick={() => { setSpinning(false); engine.current.easeTo(home.current); }} />
//           {tools}
//           {document.fullscreenEnabled && (
//             <Tool icon={full ? 'shrink' : 'expand'} label={full ? 'Exit full screen' : 'Full screen'} onClick={toggleFull} />
//           )}
//         </div>
//       )}
//     </div>
//   );
// }




import { useCallback, useEffect, useRef, useState } from 'react';
import { PanoramaRenderer, wrap } from './PanoramaRenderer';
import './PanoramaViewer.css';

const ICONS = {
  in: 'M12 5v14M5 12h14',
  out: 'M5 12h14',
  play: 'M8 5.5v13l10.5-6.5z',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  plots: 'M4 6.5 10 4l10 3v12.5L14 20 4 17zM10 4v14.2M4 12l16 1.2',
  align: 'M12 3v5M12 16v5M3 12h5M16 12h5M12 11.9v.2',
  reset: 'M4 11.5 12 5l8 6.5M6.5 10v9h11v-9',
  expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  shrink: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
};

export function Tool({ icon, label, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} {...props}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg>
    </button>
  );
}

const DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/**
 * 360° viewer for an equirectangular panorama cut by tools/make-panorama-tiles.py.
 *
 * src          folder holding preview.jpg, base.jpg and tiles/{row}_{col}.jpg (see lib/panorama)
 * cols, rows   tile grid
 * initialView  { yaw, pitch, fov } in degrees; yaw 0 is the centre of the photo
 * heading      compass bearing of the photo's centre; leave out to hide the compass
 * label        description for screen readers
 * layer        ref to { draw, tap, hover, grab, dragTo, drop } drawn over the photo (see PlotLayer)
 * marks        ref to a function called with the renderer on each frame (see LandmarkLayer)
 * tools        extra buttons for the toolbar
 * onReady      called once the photo can be seen
 * children     extra controls drawn over the photo (kept in full screen too)
 */
export default function PanoramaViewer({
  src, cols = 8, rows = 4, initialView, heading, label = '360° panorama', layer, marks, tools, onReady, children,
  hint = 'Drag to look around. Scroll or pinch to zoom.',
}) {
  const root = useRef(null);
  const canvas = useRef(null);
  const needle = useRef(null);
  const bearing = useRef(null);
  const engine = useRef(null);
  const home = useRef({ yaw: 0, pitch: -10, fov: 95, ...initialView });
  const pointers = useRef(new Map());
  const press = useRef(null);      // a press that may still turn out to be a tap
  const grabbed = useRef(false);   // the layer is dragging something of its own
  const motion = useRef({ yaw: 0, pitch: 0, time: 0 });

  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [spinning, setSpinning] = useState(false);
  const [touched, setTouched] = useState(false);
  const [full, setFull] = useState(false);

  // The compass changes every frame, so it is written straight to the DOM
  // and React does not re-render while the view moves.
  const headingRef = useRef(heading);
  headingRef.current = heading;
  const showView = useCallback((view, viewer) => {
    layer?.current.draw?.(viewer);
    marks?.current?.(viewer);
    if (headingRef.current == null || !needle.current) return;
    const deg = (Math.round(headingRef.current + view.yaw) + 720) % 360;
    needle.current.style.transform = `rotate(${-deg}deg)`;
    bearing.current.textContent = DIRECTIONS[Math.round(deg / 45) % 8];
  }, [layer, marks]);
  useEffect(() => { engine.current?.draw(); }, [heading]);
  useEffect(() => { if (ready) onReady?.(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setReady(false);
    setError('');
    const viewer = new PanoramaRenderer(canvas.current, {
      src, cols, rows, view: home.current,
      onView: showView, onReady: () => setReady(true), onError: setError,
    });
    engine.current = viewer;
    if (layer) layer.current.engine = viewer;
    return () => {
      engine.current = null;
      if (layer) layer.current.engine = null;
      viewer.destroy();
    };
  }, [src, cols, rows, showView, layer]);

  useEffect(() => { engine.current?.setSpin(spinning ? 5 : 0); }, [spinning, src, cols, rows, showView]);

  useEffect(() => {
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFull);
    return () => document.removeEventListener('fullscreenchange', onFull);
  }, []);

  // React attaches wheel listeners as passive, which cannot stop page scroll.
  useEffect(() => {
    const el = canvas.current;
    const onWheel = (e) => {
      e.preventDefault();
      const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      engine.current.zoomBy(Math.exp(Math.max(-120, Math.min(120, pixels)) * 0.002));
      setTouched(true);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const spot = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const endGrab = () => {
    if (!grabbed.current) return;
    grabbed.current = false;
    layer.current.drop();
  };

  const onPointerDown = (e) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = pointers.current.size ? null : { x: e.clientX, y: e.clientY, time: e.timeStamp };
    if (pointers.current.size) endGrab();
    else grabbed.current = !!layer?.current.grab?.(engine.current, ...spot(e));
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    motion.current = { yaw: 0, pitch: 0, time: e.timeStamp };
    engine.current.stop();
    setSpinning(false);
    setTouched(true);
  };

  const onPointerMove = (e) => {
    const all = pointers.current;
    const prev = all.get(e.pointerId);
    if (!prev) {
      if (e.pointerType === 'mouse') layer?.current.hover?.(engine.current, ...spot(e));
      return;
    }
    const from = press.current;
    if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6) press.current = null;
    if (grabbed.current) {
      all.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!press.current) layer.current.dragTo(engine.current, ...spot(e));
      return;
    }
    // a press that has not moved yet may still be a tap: don't nudge the view
    if (press.current) return;
    const next = { x: e.clientX, y: e.clientY };
    if (all.size === 2) {
      const other = [...all].find(([id]) => id !== e.pointerId)[1];
      const gap = (p) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
      const v = engine.current;
      v.setView({ fov: (v.view.fov * gap(prev)) / gap(next) });
    }
    const moved = engine.current.dragBy((next.x - prev.x) / all.size, (next.y - prev.y) / all.size);
    const m = motion.current;
    const dt = Math.max(1, e.timeStamp - m.time) / 1000;
    const mix = (a, b) => a * 0.6 + b * 0.4;
    motion.current = { yaw: mix(m.yaw, moved.yaw / dt), pitch: mix(m.pitch, moved.pitch / dt), time: e.timeStamp };
    all.set(e.pointerId, next);
  };

  const onPointerUp = (e) => {
    if (!pointers.current.delete(e.pointerId) || pointers.current.size) return;
    if (grabbed.current) { press.current = null; endGrab(); return; }
    if (press.current) {
      const quick = e.type === 'pointerup' && e.timeStamp - press.current.time < 600;
      press.current = null;
      if (quick) layer?.current.tap?.(engine.current, ...spot(e));
      return;
    }
    const { yaw, pitch, time } = motion.current;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (e.type === 'pointerup' && e.timeStamp - time < 60 && !still) engine.current.fling(yaw, pitch);
  };

  const onKeyDown = (e) => {
    const v = engine.current;
    const now = v.target ?? v.view;
    const step = now.fov / 8;
    const act = {
      ArrowLeft: () => v.easeTo({ yaw: now.yaw - step }),
      ArrowRight: () => v.easeTo({ yaw: now.yaw + step }),
      ArrowUp: () => v.easeTo({ pitch: now.pitch + step }),
      ArrowDown: () => v.easeTo({ pitch: now.pitch - step }),
      '+': () => v.zoomBy(0.8), '=': () => v.zoomBy(0.8), '-': () => v.zoomBy(1.25),
      Home: () => v.easeTo(home.current),
    }[e.key];
    if (!act || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    setTouched(true);
    act();
  };

  const toggleFull = () => {
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      // the plot sheet sits beside the viewer, so the whole map page goes full screen
      : (root.current.closest('[data-fullscreen-root]') ?? root.current).requestFullscreen();
    change.catch(() => {});
  };

  return (
    <div className="pano" ref={root}>
      <canvas
        ref={canvas} tabIndex={0} role="application" aria-label={`${label}. Arrow keys look around, plus and minus zoom.`}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onKeyDown={onKeyDown}
        onPointerLeave={() => layer?.current.hover?.(engine.current, null)}
      />

      {children}

      {heading != null && !error && (
        <button
          type="button" className="pano-compass" title="Face north" aria-label="Face north"
          onClick={() => engine.current.easeTo({ yaw: wrap(-heading) })}
        >
          <svg viewBox="0 0 48 48" ref={needle} aria-hidden="true">
            <path className="north" d="M24 3l5 9H19z" /><path d="M24 45l-3-5h6z" />
          </svg>
          <span ref={bearing} />
        </button>
      )}

      {error
        ? <p className="pano-note" role="alert">{error}</p>
        : !ready
          ? <p className="pano-note" role="status">Loading panorama…</p>
          : hint && !touched && <p className="pano-note">{hint}</p>}

      {!error && (
        <div className="pano-tools" role="toolbar" aria-label="View controls">
          <Tool icon="out" label="Zoom out" onClick={() => engine.current.zoomBy(1.35)} />
          <Tool icon="in" label="Zoom in" onClick={() => engine.current.zoomBy(0.74)} />
          <Tool
            icon={spinning ? 'pause' : 'play'} label={spinning ? 'Stop rotating' : 'Rotate automatically'}
            onClick={() => { engine.current.stop(); setSpinning(!spinning); setTouched(true); }}
          />
          <Tool icon="reset" label="Back to start view" onClick={() => { setSpinning(false); engine.current.easeTo(home.current); }} />
          {tools}
          {document.fullscreenEnabled && (
            <Tool icon={full ? 'shrink' : 'expand'} label={full ? 'Exit full screen' : 'Full screen'} onClick={toggleFull} />
          )}
        </div>
      )}
    </div>
  );
}