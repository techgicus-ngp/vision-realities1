import { useCallback, useEffect, useRef } from 'react';
import { clamp } from '../lib/units';

/* =====================================================================
   useMapZoom — all zoom behaviour for a Google Map, in one hook.

   • double-tap                     → nudgeZoom(ZOOM_STEP)
   • touch pinch (anywhere on screen, document capture phase)
   • mouse wheel / trackpad (smooth glide to a target zoom)
   • Safari Mac trackpad pinch (gesturestart / gesturechange)
   • zoom PAST Google's imagery limit as a CSS magnification ("lens")
   • the browser's own page zoom locked while the map is mounted

   NO FLICKER RULES
   • Nothing in here calls setState. Every frame of a zoom is a camera
     move plus, at most, one style write on the lens element.
   • The map host's GPU layer is never touched. Toggling will-change
     on the element that holds the Google map forces the browser to
     rebuild its layer, which shows as a one-frame blank of the tiles.
     Only the lens wrapper gets will-change, and only while moving.

   Pinch, wheel and the lens are only active while `selected` is set.
   With nothing selected, Google's own gestures zoom the map.
   ===================================================================== */

export const MAP_MAX_Z = 24;        // Google's max zoom on the map
export const MAP_MIN_Z = 3;         // how far anyone may zoom OUT
export const VIRTUAL_MAX_Z = 26;    // CSS magnification past the imagery
export const LENS_MAX = 10;         // 10 = 1000% of the frame a pick opened at
export const LENS_SETTLE_MS = 220;  // zoom counts as settled after this
export const WHEEL_PER_PX = 0.0035; // zoom levels per px of wheel delta
export const WHEEL_EASE = 0.28;     // share of remaining distance per frame
export const PINCH_GAIN = 2.5;      // pinch travel multiplier
export const ZOOM_STEP = 0.75;      // one press of + / −, in zoom levels
export const ZOOM_STEP_MS = 220;
export const DOUBLE_TAP_MS = 300;
export const DOUBLE_TAP_PX = 24;

const easeOut = (t) => 1 - (1 - t) ** 3;

const reducedMotion = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (err) {
    return false;
  }
};

/**
 * @param {object}   o
 * @param {object}   o.mapRef       ref to the google.maps.Map
 * @param {object}   o.viewRef      ref to the visible viewport (overflow:hidden)
 * @param {*}        o.selected     the picked item, or null
 * @param {object}   o.selRef       ref mirroring `selected`
 * @param {object}  [o.overlayRef]  OverlayView ref, redrawn after a zoom
 * @param {Function}[o.pickFrame]   (name, z) => ({ z, aim }) keeps the pick
 *                                  centred while zooming; without it, zoom
 *                                  happens about the map centre
 * @param {object}  [o.inset]       { left, right, top, bottom } px covered by chrome
 * @param {object}  [o.flyRef]      shared rAF ref for camera animations
 * @param {object}  [o.flyingRef]   shared "camera is animating" flag
 * @param {Function}[o.beginTurn]   called when a zoom starts moving
 * @param {Function}[o.endTurn]     called when a zoom has settled
 * @param {Function}[o.onUserZoom]  called on every hand zoom (pinch, wheel, button)
 * @param {boolean} [o.lockPageZoom=true] stop the browser zooming the page
 */
export function useMapZoom({
  mapRef,
  viewRef,
  selected,
  selRef,
  overlayRef,
  pickFrame,
  inset,
  flyRef: flyRefIn,
  flyingRef: flyingRefIn,
  beginTurn,
  endTurn,
  onUserZoom,
  lockPageZoom = true,
}) {
  const ownFlyRef = useRef(0);
  const ownFlyingRef = useRef(false);
  const flyRef = flyRefIn || ownFlyRef;
  const flyingRef = flyingRefIn || ownFlyingRef;

  const zoomRef = useRef(null);        // wrapper scaled past Google's limit
  const digiRef = useRef(1);           // current CSS magnification (1 = none)
  const frameZRef = useRef(null);      // Google zoom the pick was framed at
  const commitRef = useRef(0);         // settle timer
  const manualZoomRef = useRef(false); // set once the user zooms by hand
  const wheelRafRef = useRef(0);
  const wheelTargetRef = useRef(null);
  const tapRef = useRef(null);

  const insetRef = useRef(inset || {});
  insetRef.current = inset || {};

  /* keep the latest callbacks without re-binding listeners */
  const cbRef = useRef({});
  cbRef.current = { beginTurn, endTurn, onUserZoom, pickFrame };

  const redraw = useCallback(() => {
    if (overlayRef && overlayRef.current) overlayRef.current.draw();
  }, [overlayRef]);

  const userZoomed = useCallback(() => {
    if (cbRef.current.onUserZoom) cbRef.current.onUserZoom();
  }, []);

  /* is the pointer over the map? Never while a full-screen layer (the 360°
     view) covers it: these listeners sit on the document, so without this the
     map would move underneath. */
  const insideMe = useCallback((e) => {
    if (document.querySelector('[data-map-cover]')) return false;
    const r = viewRef.current && viewRef.current.getBoundingClientRect();
    return !!r && e.clientX >= r.left && e.clientX <= r.right
      && e.clientY >= r.top && e.clientY <= r.bottom;
  }, [viewRef]);

  /* middle of what is VISIBLE once panels take their share */
  const lensOrigin = useCallback(() => {
    const v = viewRef.current;
    const i = insetRef.current;
    const W = v ? v.clientWidth : 0;
    const H = v ? v.clientHeight : 0;
    return {
      ox: (W + (i.left || 0) - (i.right || 0)) / 2,
      oy: (H + (i.top || 0) - (i.bottom || 0)) / 2,
    };
  }, [viewRef]);

  /* The CSS magnification past Google's limit. A GPU layer on the lens
     wrapper while moving; dropped once settled so text and lines are
     re-rasterised sharp. Writes are skipped when nothing changed, so a
     zoom inside Google's range costs no style work at all. */
  const lastLensRef = useRef({ k: 1, live: false });
  const setDigital = useCallback((scale, live = false) => {
    const k = Math.abs(scale - 1) > 0.001 ? scale : 1;
    digiRef.current = k;
    const el = zoomRef.current;
    if (!el) return;
    const last = lastLensRef.current;
    const wantLive = live && k !== 1;
    if (last.k === k && last.live === wantLive) return;
    lastLensRef.current = { k, live: wantLive };

    el.style.willChange = wantLive ? 'transform' : 'auto';
    if (k === 1) { el.style.transform = ''; return; }
    const { ox, oy } = lensOrigin();
    el.style.transformOrigin = `${ox}px ${oy}px`;
    el.style.transform = `scale(${k})`;
  }, [lensOrigin]);

  /* cancel every running camera / zoom animation */
  const stopFly = useCallback(() => {
    cancelAnimationFrame(flyRef.current);
    flyingRef.current = false;
    cancelAnimationFrame(wheelRafRef.current);
    wheelRafRef.current = 0;
  }, [flyRef, flyingRef]);

  /* the zoom the view is SHOWING: Google's plus the magnification */
  const viewZoom = useCallback(
    () => (mapRef.current?.getZoom?.() || 18) + Math.log2(digiRef.current),
    [mapRef],
  );

  /* the deepest the lens goes */
  const lensMax = useCallback(() => {
    const base = frameZRef.current ?? (mapRef.current?.getZoom?.() || 18);
    return Math.min(base + Math.log2(LENS_MAX), VIRTUAL_MAX_Z + 4);
  }, [mapRef]);

  /* zoom has stopped: drop the GPU layer, let the plan settle once */
  const settleZoom = useCallback(() => {
    setDigital(digiRef.current, false);
    if (cbRef.current.endTurn) cbRef.current.endTurn();
  }, [setDigital]);

  /* Call when a flight / fit has landed on a pick: the lens limit
     (LENS_MAX) is measured from this frame. */
  const markFrame = useCallback(() => {
    frameZRef.current = mapRef.current?.getZoom?.() ?? null;
  }, [mapRef]);

  /* Call before a new flight: drops any magnification. */
  const resetLens = useCallback(() => {
    clearTimeout(commitRef.current);
    setDigital(1);
  }, [setDigital]);

  /* ── THE core zoom. Pinch, wheel and buttons all come through here.
     Google's camera zooms as deep as its imagery goes; the remainder
     (pick only) is a CSS scale rising smoothly from 1. ── */
  const zoomAtPlot = useCallback((zIn) => {
    const m = mapRef.current;
    if (!m) return;
    const raised = !!selRef.current;

    const want = clamp(zIn, MAP_MIN_Z, raised ? lensMax() : MAP_MAX_Z);
    const zMap = Math.min(want, MAP_MAX_Z);

    if (cbRef.current.beginTurn) cbRef.current.beginTurn();

    const pf = cbRef.current.pickFrame;
    const f = raised && pf ? pf(selRef.current, zMap) : null;
    if (f) {
      if (typeof m.moveCamera === 'function') m.moveCamera({ zoom: f.z, center: f.aim });
      else { m.setZoom(f.z); m.setCenter(f.aim); }
    } else if (typeof m.moveCamera === 'function') {
      m.moveCamera({ zoom: zMap });
    } else {
      m.setZoom(zMap);
    }

    const reached = m.getZoom() || zMap;
    const extra = raised && want > reached + 0.005 ? 2 ** (want - reached) : 1;
    setDigital(extra, true);

    clearTimeout(commitRef.current);
    commitRef.current = setTimeout(settleZoom, LENS_SETTLE_MS);
  }, [mapRef, selRef, setDigital, lensMax, settleZoom]);

  /* one press of + / −, or a double-tap — eased, never a jump */
  const nudgeZoom = useCallback((d) => {
    const m = mapRef.current;
    if (!m) return;
    stopFly();
    if (selRef.current) manualZoomRef.current = true;
    userZoomed();
    const z0 = viewZoom();
    const z1 = clamp(z0 + d, MAP_MIN_Z, selRef.current ? lensMax() : MAP_MAX_Z);
    if (Math.abs(z1 - z0) < 0.01) return;

    const ms = reducedMotion() ? 1 : ZOOM_STEP_MS;
    flyingRef.current = true;
    const t0 = performance.now();
    const step = (now) => {
      const t = easeOut(Math.min(1, (now - t0) / ms));
      zoomAtPlot(z0 + (z1 - z0) * t);
      if (t < 1) {
        flyRef.current = requestAnimationFrame(step);
      } else {
        flyingRef.current = false;
        redraw();
      }
    };
    flyRef.current = requestAnimationFrame(step);
  }, [mapRef, selRef, stopFly, userZoomed, viewZoom, lensMax, zoomAtPlot, flyRef, flyingRef, redraw]);

  /* Call from a tap handler. True = it was a double-tap and was zoomed. */
  const handleDoubleTap = useCallback((e) => {
    const now = Date.now();
    const last = tapRef.current;
    tapRef.current = { x: e.clientX, y: e.clientY, t: now };
    if (last && now - last.t < DOUBLE_TAP_MS
      && Math.hypot(e.clientX - last.x, e.clientY - last.y) < DOUBLE_TAP_PX) {
      tapRef.current = null;
      nudgeZoom(ZOOM_STEP);
      return true;
    }
    return false;
  }, [nudgeZoom]);

  useEffect(() => () => clearTimeout(commitRef.current), []);

  /* nothing picked: no lens, no frame, no hand zoom to keep */
  useEffect(() => {
    if (selected) return;
    clearTimeout(commitRef.current);
    frameZRef.current = null;
    manualZoomRef.current = false;
    setDigital(1);
  }, [selected, setDigital]);

  /* ── TOUCH PINCH, on the document so it works anywhere ── */
  useEffect(() => {
    if (!selected) return undefined;

    let start = null;
    const two = (t) => {
      const p = t[0];
      const q = t[1];
      return {
        dist: Math.max(1, Math.hypot(q.clientX - p.clientX, q.clientY - p.clientY)),
        mx: (p.clientX + q.clientX) / 2,
        my: (p.clientY + q.clientY) / 2,
      };
    };
    const begin = (t) => {
      const g = two(t);
      if (!insideMe({ clientX: g.mx, clientY: g.my })) { start = null; return; }
      start = { dist: g.dist, zoom: viewZoom() };
      stopFly();
    };

    const onTouchStart = (e) => {
      if (e.touches.length >= 2) begin(e.touches);
    };
    const onPinchMove = (e) => {
      if (e.touches.length < 2) { start = null; return; }
      if (!start) begin(e.touches);
      if (!start) return;
      if (e.cancelable) e.preventDefault();
      const g = two(e.touches);
      manualZoomRef.current = true;
      zoomAtPlot(start.zoom + Math.log2(g.dist / start.dist) * PINCH_GAIN);
      userZoomed();
    };
    const onTouchEnd = (e) => {
      if (e.touches.length >= 2) begin(e.touches);
      else start = null;
    };
    const onGesture = (e) => { if (e.cancelable) e.preventDefault(); };

    const live = { capture: true, passive: false };
    document.addEventListener('touchstart', onTouchStart, live);
    document.addEventListener('touchmove', onPinchMove, live);
    document.addEventListener('touchend', onTouchEnd, live);
    document.addEventListener('touchcancel', onTouchEnd, live);
    document.addEventListener('gesturestart', onGesture, live);
    document.addEventListener('gesturechange', onGesture, live);
    return () => {
      document.removeEventListener('touchstart', onTouchStart, live);
      document.removeEventListener('touchmove', onPinchMove, live);
      document.removeEventListener('touchend', onTouchEnd, live);
      document.removeEventListener('touchcancel', onTouchEnd, live);
      document.removeEventListener('gesturestart', onGesture, live);
      document.removeEventListener('gesturechange', onGesture, live);
    };
  }, [selected, zoomAtPlot, stopFly, insideMe, viewZoom, userZoomed]);

  /* ── THE PAGE STAYS AT 100%; THE MAP DOES THE ZOOMING ── */
  useEffect(() => {
    if (!lockPageZoom || typeof document === 'undefined') return undefined;
    const html = document.documentElement;
    const body = document.body;
    const prev = {
      html: html.style.touchAction,
      body: body.style.touchAction,
      overscroll: body.style.overscrollBehavior,
    };
    html.style.touchAction = 'pan-x pan-y';
    body.style.touchAction = 'pan-x pan-y';
    body.style.overscrollBehavior = 'none';

    let meta = document.querySelector('meta[name="viewport"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'viewport';
      document.head.appendChild(meta);
    }
    const prevContent = meta.getAttribute('content');
    meta.setAttribute(
      'content',
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover',
    );

    const noPageZoom = (e) => {
      if (e.touches && e.touches.length > 1 && e.cancelable) e.preventDefault();
    };
    const noSafariZoom = (e) => { if (e.cancelable) e.preventDefault(); };
    const opt = { capture: true, passive: false };
    document.addEventListener('touchmove', noPageZoom, opt);
    document.addEventListener('gesturestart', noSafariZoom, opt);
    document.addEventListener('gesturechange', noSafariZoom, opt);
    document.addEventListener('gestureend', noSafariZoom, opt);

    return () => {
      document.removeEventListener('touchmove', noPageZoom, opt);
      document.removeEventListener('gesturestart', noSafariZoom, opt);
      document.removeEventListener('gesturechange', noSafariZoom, opt);
      document.removeEventListener('gestureend', noSafariZoom, opt);
      html.style.touchAction = prev.html;
      body.style.touchAction = prev.body;
      body.style.overscrollBehavior = prev.overscroll;
      if (created) meta.remove();
      else if (prevContent != null) meta.setAttribute('content', prevContent);
    };
  }, [lockPageZoom]);

  /* ── WHEEL / TRACKPAD: each notch moves the target, the view glides ── */
  const onWheel = useCallback((e) => {
    const m = mapRef.current;
    if (!selected || !m) return;
    if (!insideMe(e)) return;
    e.preventDefault();
    e.stopPropagation();

    cancelAnimationFrame(flyRef.current);
    flyingRef.current = false;

    const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;   // lines → px
    const gain = e.ctrlKey ? WHEEL_PER_PX * 4 : WHEEL_PER_PX;  // ctrl = trackpad pinch
    const base = wheelRafRef.current && wheelTargetRef.current != null
      ? wheelTargetRef.current
      : viewZoom();
    wheelTargetRef.current = clamp(base - dy * gain, MAP_MIN_Z, lensMax());
    manualZoomRef.current = true;
    userZoomed();

    if (wheelRafRef.current) return;
    const step = () => {
      const target = wheelTargetRef.current;
      const now = viewZoom();
      const diff = target - now;
      if (Math.abs(diff) < 0.004) {
        zoomAtPlot(target);
        wheelRafRef.current = 0;
        wheelTargetRef.current = null;
        redraw();
        return;
      }
      zoomAtPlot(now + diff * WHEEL_EASE);
      wheelRafRef.current = requestAnimationFrame(step);
    };
    wheelRafRef.current = requestAnimationFrame(step);
  }, [selected, mapRef, insideMe, flyRef, flyingRef, viewZoom, lensMax, zoomAtPlot, redraw, userZoomed]);

  /* non-passive on the document, or preventDefault is ignored */
  useEffect(() => {
    const opt = { capture: true, passive: false };
    document.addEventListener('wheel', onWheel, opt);
    return () => document.removeEventListener('wheel', onWheel, opt);
  }, [onWheel]);

  /* ── SAFARI MAC TRACKPAD PINCH (no touches on screen) ── */
  useEffect(() => {
    if (!selected) return undefined;
    let start = null;
    let touching = 0;
    const onTS = (e) => { touching = e.touches.length; };
    const onTE = (e) => { touching = e.touches.length; };
    const onGStart = (e) => {
      if (touching || !insideMe(e)) return;
      if (e.cancelable) e.preventDefault();
      start = viewZoom();
      stopFly();
    };
    const onGChange = (e) => {
      if (touching || start == null) return;
      if (e.cancelable) e.preventDefault();
      manualZoomRef.current = true;
      zoomAtPlot(start + Math.log2(Math.max(0.05, e.scale || 1)));
      userZoomed();
    };
    const onGEnd = (e) => {
      if (e.cancelable) e.preventDefault();
      start = null;
    };
    const opt = { capture: true, passive: false };
    document.addEventListener('touchstart', onTS, opt);
    document.addEventListener('touchend', onTE, opt);
    document.addEventListener('touchcancel', onTE, opt);
    document.addEventListener('gesturestart', onGStart, opt);
    document.addEventListener('gesturechange', onGChange, opt);
    document.addEventListener('gestureend', onGEnd, opt);
    return () => {
      document.removeEventListener('touchstart', onTS, opt);
      document.removeEventListener('touchend', onTE, opt);
      document.removeEventListener('touchcancel', onTE, opt);
      document.removeEventListener('gesturestart', onGStart, opt);
      document.removeEventListener('gesturechange', onGChange, opt);
      document.removeEventListener('gestureend', onGEnd, opt);
    };
  }, [selected, viewZoom, stopFly, insideMe, zoomAtPlot, userZoomed]);

  return {
    /* refs to attach / read */
    zoomRef,        // <div ref={zoomRef}> between viewport and map host
    digiRef,        // current magnification, for the draw window
    manualZoomRef,  // true once the user has zoomed the current pick

    /* actions */
    zoomAtPlot,
    nudgeZoom,
    handleDoubleTap,
    stopFly,
    markFrame,
    resetLens,

    /* readers */
    viewZoom,
    lensMax,
    lensOrigin,
    insideMe,
  };
}

export default useMapZoom;