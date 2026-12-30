// import { useEffect, useMemo, useRef, useState } from 'react';
// import PanoramaViewer, { Tool } from './PanoramaViewer';
// import PlotLayer from './PlotLayer';
// import { alignmentToDoc, cameraToDraw, pinsToDraw } from '../../lib/panorama';
// import { anglesFromDir, makeCamera, pinMiss, solveCamera } from '../../lib/panoramaCamera';
// import { centroid } from '../../lib/geometry';
// import { PANORAMA_SHOW_UNALIGNED } from '../../constants';

// const MIN_PINS = 3;    // below this the fit is mostly guesswork
// const GOOD_PINS = 4;
// const KEY_MS = 5000;   // how long the Available / Booked key stays on small screens
// const PORTRAIT_PITCH = -34;

// /**
//  * The 360° view, over the map and under its top bar, with the layout drawn on it.
//  * `data-map-cover` tells useMapZoom to ignore gestures while it is up: the map
//  * listens on the document, so it would otherwise turn and zoom underneath.
//  *
//  * panorama   from lib/panorama panoramaFor
//  * layout     from lib/buildLayout — the same object PlanMap draws
//  * onToggleStatus   (on) => void; leave out to hide the Status switch (shared links)
//  * reserve    { right, bottom } px the plot sheet covers once a plot is picked
//  * onSaveAlignment  (docFields) => Promise; leave out to hide "Align plots"
//  */
// export default function PanoramaScreen({
//   panorama, layout, status, showStatus, onToggleStatus, selected, onSelect, reserve, title, onClose, onSaveAlignment,
// }) {
//   const rootRef = useRef(null);
//   const layer = useRef({});
//   const [showPlots, setShowPlots] = useState(true);
//   const [draft, setDraft] = useState(null);   // { pins, camera } while aligning
//   const [saving, setSaving] = useState(false);
//   const [ready, setReady] = useState(false);
//   const [keyShown, setKeyShown] = useState(true);   // small screens only, see .is-away
//   const aligning = !!draft;

//   // A tall phone screen would open on half a screen of sky: look further down
//   const [initialView] = useState(() => {
//     const v = panorama.initialView;
//     return window.innerHeight > window.innerWidth * 1.2 ? { ...v, pitch: Math.min(v?.pitch ?? -10, PORTRAIT_PITCH) } : v;
//   });

//   const prior = useMemo(
//     () => (layout ? cameraToDraw(panorama.camera, layout) : null),
//     [layout, panorama],
//   );
//   const saved = useMemo(
//     () => (layout ? cameraToDraw(panorama.aligned, layout) : null),
//     [layout, panorama],
//   );
//   /* Until someone has aligned the photo, GPS alone can leave plots a few metres
//      off. Clients then see them marked "approximate", or not at all if
//      VITE_PANORAMA_SHOW_UNALIGNED is false or the photo has no GPS. */
//   const canAlign = !!onSaveAlignment && !!prior;
//   const unaligned = !!prior && (canAlign
//     || (PANORAMA_SHOW_UNALIGNED && !panorama.rough && prior.heading != null));
//   const camera = draft?.camera ?? saved ?? (unaligned ? { ...prior, heading: prior.heading ?? 0 } : null);
//   const heading = draft?.camera.heading ?? saved?.heading ?? panorama.heading;

//   /* ── keyboard: Escape backs out one step ── */
//   const back = useRef(null);
//   back.current = () => {
//     if (aligning) setDraft(null);
//     else if (selected) onSelect(null);
//     else onClose();
//   };
//   useEffect(() => {
//     const before = document.activeElement;
//     rootRef.current?.querySelector('canvas')?.focus({ preventScroll: true });
//     const onKey = (e) => { if (e.key === 'Escape') back.current(); };
//     document.addEventListener('keydown', onKey);
//     return () => {
//       document.removeEventListener('keydown', onKey);
//       before?.focus?.({ preventScroll: true });
//     };
//   }, []);

//   /* ── the colour key: shown on opening and whenever status is switched on ── */
//   useEffect(() => {
//     setKeyShown(true);
//     if (!ready || !showStatus || !showPlots) return undefined;
//     const t = setTimeout(() => setKeyShown(false), KEY_MS);
//     return () => clearTimeout(t);
//   }, [ready, showStatus, showPlots]);

//   /* ── bring a picked plot out from under the sheet, and nothing else ── */
//   useEffect(() => {
//     const engine = layer.current.engine;
//     const f = selected && layout?.byName.get(selected);
//     if (!engine || !f || !camera) return;
//     const dir = makeCamera(camera).toDir(centroid(f.pts));
//     const view = engine.projector();
//     const v = view.toCamera(dir);
//     const [x, y] = v[2] > 0 ? view.toScreen(v) : [-1, -1];
//     const w = engine.canvas.clientWidth; const h = engine.canvas.clientHeight;
//     const side = w > 640 ? 110 : 60;   // room for its side lengths
//     const right = w - (reserve?.right ?? 0) - side; const bottom = h - (reserve?.bottom ?? 0) - 90;
//     if (x > side && x < right && y > 70 && y < bottom) return;
//     const k = engine.degreesPerPixel();
//     const { yaw, pitch } = anglesFromDir(dir);
//     engine.easeTo({
//       yaw: yaw + ((reserve?.right ?? 0) / 2) * k,
//       pitch: pitch - ((reserve?.bottom ?? 0) / 2) * k,
//     });
//   }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

//   /* ── aligning ── */
//   const refit = (pins) => setDraft({ pins, camera: solveCamera(pins, prior) });
//   const startAlign = () => {
//     onSelect(null);
//     setShowPlots(true);
//     const pins = pinsToDraw(panorama.pins, layout);
//     setDraft({ pins, camera: saved ?? solveCamera(pins, prior) });
//   };
//   const misses = aligning ? draft.pins.map((p) => pinMiss(draft.camera, p)) : [];
//   const worst = misses.length ? Math.max(...misses) : 0;
//   const average = misses.length ? misses.reduce((s, m) => s + m, 0) / misses.length : 0;

//   const save = async () => {
//     setSaving(true);
//     try {
//       await onSaveAlignment(alignmentToDoc(draft.camera, draft.pins, layout));
//       setDraft(null);
//     } catch { /* the caller has told the user; keep the pins so nothing is lost */ }
//     setSaving(false);
//   };

//   const count = draft?.pins.length ?? 0;
//   let verdict = 'Drag a white plot corner onto the same spot in the photo. If it is already right, tap it.';
//   if (count > 0 && count < GOOD_PINS) {
//     verdict = `${GOOD_PINS - count} more to go. Pick corners far apart, on different sides of the drone.`;
//   } else if (count >= GOOD_PINS) {
//     verdict = worst > 3
//       ? `Corner ${misses.indexOf(worst) + 1} is ${worst.toFixed(1)} m off. Check that it is on the right spot.`
//       : `Corners match to ${average.toFixed(1)} m on average.`;
//   }

//   let hint;   // undefined = the viewer's own wording
//   if (aligning) hint = '';
//   else if (camera && showPlots) hint = 'Drag to look around. Tap a plot for its details.';

//   return (
//     <div
//       ref={rootRef} data-map-cover role="region" aria-label={`360° view of ${title}`}
//       className={`pano-screen ${selected ? 'has-sheet' : ''}`}
//     >
//       <PanoramaViewer
//         src={panorama.src}
//         heading={heading}
//         initialView={initialView}
//         onReady={() => setReady(true)}
//         label={`360° view of ${title}`}
//         layer={layer}
//         hint={hint}
//         tools={(
//           <>
//             {camera && (
//               <Tool
//                 icon="plots" label={showPlots ? 'Hide plots' : 'Show plots'} aria-pressed={showPlots}
//                 onClick={() => { if (showPlots) onSelect(null); setShowPlots(!showPlots); }}
//                 disabled={aligning}
//               />
//             )}
//             {/* {canAlign && (
//               <Tool icon="align" label="Align plots to the photo" aria-pressed={aligning} onClick={aligning ? () => setDraft(null) : startAlign} />
//             )} */}
//           </>
//         )}
//       >
//         {layout && camera && showPlots && (
//           <PlotLayer
//             layer={layer} layout={layout} camera={camera} status={status} showStatus={showStatus}
//             selected={selected} onSelect={onSelect} aligning={aligning} pins={draft?.pins}
//             onPinMove={refit}
//           />
//         )}

//         <div className="pano-corner">
//           {camera && showPlots && !aligning && (onToggleStatus || showStatus) && (
//             <div className={`pano-legend ${keyShown ? '' : 'is-away'}`}>
//               {onToggleStatus && (
//                 <button type="button" role="switch" aria-checked={showStatus} onClick={() => onToggleStatus(!showStatus)}>
//                   Status <i className="pano-switch" aria-hidden="true" />
//                 </button>
//               )}
//               {showStatus && (
//                 <div className="pano-key">
//                   <span><i className="is-free" /> Available</span>
//                   <span><i className="is-taken" /> Booked / other</span>
//                 </div>
//               )}
//             </div>
//           )}
//           {camera && showPlots && !saved && !canAlign && (
//             <div className="pano-legend">Plot positions are approximate</div>
//           )}

//           {canAlign && !saved && !aligning && (
//             <div className="pano-align">
//               <strong>Plots are not aligned yet</strong>
//               <p>They are placed from the drone's GPS, which can be a few metres off. {PANORAMA_SHOW_UNALIGNED && !panorama.rough ? 'Clients see them marked "approximate" until you align this photo.' : 'Clients do not see them until you align this photo.'}</p>
//               <div><button type="button" className="is-primary" onClick={startAlign}>Align plots</button></div>
//             </div>
//           )}

//           {aligning && (
//             <div className="pano-align" role="status">
//               <strong>Align plots · {count} {count === 1 ? 'corner' : 'corners'} set</strong>
//               <p>{verdict}</p>
//               <div>
//                 <button type="button" onClick={() => refit(draft.pins.slice(0, -1))} disabled={!count}>Undo</button>
//                 <button type="button" onClick={() => setDraft(null)}>Cancel</button>
//                 <button type="button" className="is-primary" onClick={save} disabled={count < MIN_PINS || saving}>
//                   {saving ? 'Saving…' : 'Save'}
//                 </button>
//               </div>
//             </div>
//           )}
//         </div>
//       </PanoramaViewer>
//     </div>
//   );
// }



// import { useEffect, useMemo, useRef, useState } from 'react';
// import PanoramaViewer, { Tool } from './PanoramaViewer';
// import PlotLayer from './PlotLayer';
// import { alignmentToDoc, cameraToDraw, pinsToDraw } from '../../lib/panorama';
// import { anglesFromDir, makeCamera, pinMiss, solveCamera } from '../../lib/panoramaCamera';
// import { centroid } from '../../lib/geometry';
// import { PANORAMA_SHOW_UNALIGNED } from '../../constants';
// import { STATUS_LEGEND } from '../../utils/plotHelpers';

// const MIN_PINS = 3;    // below this the fit is mostly guesswork
// const GOOD_PINS = 4;
// const KEY_MS = 5000;   // how long the Available / Booked key stays on small screens
// const PORTRAIT_PITCH = -34;

// /**
//  * The 360° view, over the map and under its top bar, with the layout drawn on it.
//  * `data-map-cover` tells useMapZoom to ignore gestures while it is up: the map
//  * listens on the document, so it would otherwise turn and zoom underneath.
//  *
//  * panorama   from lib/panorama panoramaFor
//  * layout     from lib/buildLayout — the same object PlanMap draws
//  * onToggleStatus   (on) => void; leave out to hide the Status switch (shared links)
//  * reserve    { right, bottom } px the plot sheet covers once a plot is picked
//  * onSaveAlignment  (docFields) => Promise; leave out to hide "Align plots"
//  */
// export default function PanoramaScreen({
//   panorama, layout, status, showStatus, onToggleStatus, selected, onSelect, reserve, title, onClose, onSaveAlignment,
// }) {
//   const rootRef = useRef(null);
//   const layer = useRef({});
//   const [showPlots, setShowPlots] = useState(true);
//   const [draft, setDraft] = useState(null);   // { pins, camera } while aligning
//   const [saving, setSaving] = useState(false);
//   const [ready, setReady] = useState(false);
//   const [keyShown, setKeyShown] = useState(true);   // small screens only, see .is-away
//   const aligning = !!draft;

//   // A tall phone screen would open on half a screen of sky: look further down
//   const [initialView] = useState(() => {
//     const v = panorama.initialView;
//     return window.innerHeight > window.innerWidth * 1.2 ? { ...v, pitch: Math.min(v?.pitch ?? -10, PORTRAIT_PITCH) } : v;
//   });

//   const prior = useMemo(
//     () => (layout ? cameraToDraw(panorama.camera, layout) : null),
//     [layout, panorama],
//   );
//   const saved = useMemo(
//     () => (layout ? cameraToDraw(panorama.aligned, layout) : null),
//     [layout, panorama],
//   );
//   /* Until someone has aligned the photo, GPS alone can leave plots a few metres
//      off. Clients then see them marked "approximate", or not at all if
//      VITE_PANORAMA_SHOW_UNALIGNED is false or the photo has no GPS. */
//   const canAlign = !!onSaveAlignment && !!prior;
//   const unaligned = !!prior && (canAlign
//     || (PANORAMA_SHOW_UNALIGNED && !panorama.rough && prior.heading != null));
//   const camera = draft?.camera ?? saved ?? (unaligned ? { ...prior, heading: prior.heading ?? 0 } : null);
//   const heading = draft?.camera.heading ?? saved?.heading ?? panorama.heading;

//   /* ── keyboard: Escape backs out one step ── */
//   const back = useRef(null);
//   back.current = () => {
//     if (aligning) setDraft(null);
//     else if (selected) onSelect(null);
//     else onClose();
//   };
//   useEffect(() => {
//     const before = document.activeElement;
//     rootRef.current?.querySelector('canvas')?.focus({ preventScroll: true });
//     const onKey = (e) => { if (e.key === 'Escape') back.current(); };
//     document.addEventListener('keydown', onKey);
//     return () => {
//       document.removeEventListener('keydown', onKey);
//       before?.focus?.({ preventScroll: true });
//     };
//   }, []);

//   /* ── the colour key: shown on opening and whenever status is switched on ── */
//   useEffect(() => {
//     setKeyShown(true);
//     if (!ready || !showStatus || !showPlots) return undefined;
//     const t = setTimeout(() => setKeyShown(false), KEY_MS);
//     return () => clearTimeout(t);
//   }, [ready, showStatus, showPlots]);

//   /* ── bring a picked plot out from under the sheet, and nothing else ── */
//   useEffect(() => {
//     const engine = layer.current.engine;
//     const f = selected && layout?.byName.get(selected);
//     if (!engine || !f || !camera) return;
//     const dir = makeCamera(camera).toDir(centroid(f.pts));
//     const view = engine.projector();
//     const v = view.toCamera(dir);
//     const [x, y] = v[2] > 0 ? view.toScreen(v) : [-1, -1];
//     const w = engine.canvas.clientWidth; const h = engine.canvas.clientHeight;
//     const side = w > 640 ? 110 : 60;   // room for its side lengths
//     const right = w - (reserve?.right ?? 0) - side; const bottom = h - (reserve?.bottom ?? 0) - 90;
//     if (x > side && x < right && y > 70 && y < bottom) return;
//     const k = engine.degreesPerPixel();
//     const { yaw, pitch } = anglesFromDir(dir);
//     engine.easeTo({
//       yaw: yaw + ((reserve?.right ?? 0) / 2) * k,
//       pitch: pitch - ((reserve?.bottom ?? 0) / 2) * k,
//     });
//   }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

//   /* ── aligning ── */
//   const refit = (pins) => setDraft({ pins, camera: solveCamera(pins, prior) });
//   const startAlign = () => {
//     onSelect(null);
//     setShowPlots(true);
//     const pins = pinsToDraw(panorama.pins, layout);
//     setDraft({ pins, camera: saved ?? solveCamera(pins, prior) });
//   };
//   const misses = aligning ? draft.pins.map((p) => pinMiss(draft.camera, p)) : [];
//   const worst = misses.length ? Math.max(...misses) : 0;
//   const average = misses.length ? misses.reduce((s, m) => s + m, 0) / misses.length : 0;

//   const save = async () => {
//     setSaving(true);
//     try {
//       await onSaveAlignment(alignmentToDoc(draft.camera, draft.pins, layout));
//       setDraft(null);
//     } catch { /* the caller has told the user; keep the pins so nothing is lost */ }
//     setSaving(false);
//   };

//   const count = draft?.pins.length ?? 0;
//   let verdict = 'Drag a white plot corner onto the same spot in the photo. If it is already right, tap it.';
//   if (count > 0 && count < GOOD_PINS) {
//     verdict = `${GOOD_PINS - count} more to go. Pick corners far apart, on different sides of the drone.`;
//   } else if (count >= GOOD_PINS) {
//     verdict = worst > 3
//       ? `Corner ${misses.indexOf(worst) + 1} is ${worst.toFixed(1)} m off. Check that it is on the right spot.`
//       : `Corners match to ${average.toFixed(1)} m on average.`;
//   }

//   let hint;   // undefined = the viewer's own wording
//   if (aligning) hint = '';
//   else if (camera && showPlots) hint = 'Drag to look around. Tap a plot for its details.';

//   return (
//     <div
//       ref={rootRef} data-map-cover role="region" aria-label={`360° view of ${title}`}
//       className={`pano-screen ${selected ? 'has-sheet' : ''}`}
//     >
//       <PanoramaViewer
//         src={panorama.src}
//         heading={heading}
//         initialView={initialView}
//         onReady={() => setReady(true)}
//         label={`360° view of ${title}`}
//         layer={layer}
//         hint={hint}
//         tools={(
//           <>
//             {camera && (
//               <Tool
//                 icon="plots" label={showPlots ? 'Hide plots' : 'Show plots'} aria-pressed={showPlots}
//                 onClick={() => { if (showPlots) onSelect(null); setShowPlots(!showPlots); }}
//                 disabled={aligning}
//               />
//             )}
//             {/* {canAlign && (
//               <Tool icon="align" label="Align plots to the photo" aria-pressed={aligning} onClick={aligning ? () => setDraft(null) : startAlign} />
//             )} */}
//           </>
//         )}
//       >
//         {layout && camera && showPlots && (
//           <PlotLayer
//             layer={layer} layout={layout} camera={camera} status={status} showStatus={showStatus}
//             selected={selected} onSelect={onSelect} aligning={aligning} pins={draft?.pins}
//             onPinMove={refit}
//           />
//         )}

//         <div className="pano-corner">
//           {camera && showPlots && !aligning && (onToggleStatus || showStatus) && (
//             <div className={`pano-legend ${keyShown ? '' : 'is-away'}`}>
//               {onToggleStatus && (
//                 <button type="button" role="switch" aria-checked={showStatus} onClick={() => onToggleStatus(!showStatus)}>
//                   Status <i className="pano-switch" aria-hidden="true" />
//                 </button>
//               )}
//               {showStatus && (
//                 <div className="pano-key">
//                   {STATUS_LEGEND.map(({ label, color }) => (
//                     <span key={label}><i style={{ background: color }} /> {label}</span>
//                   ))}
//                 </div>
//               )}
//             </div>
//           )}
//           {camera && showPlots && !saved && !canAlign && (
//             <div className="pano-legend">Plot positions are approximate</div>
//           )}

//           {canAlign && !saved && !aligning && (
//             <div className="pano-align">
//               <strong>Plots are not aligned yet</strong>
//               <p>They are placed from the drone's GPS, which can be a few metres off. {PANORAMA_SHOW_UNALIGNED && !panorama.rough ? 'Clients see them marked "approximate" until you align this photo.' : 'Clients do not see them until you align this photo.'}</p>
//               <div><button type="button" className="is-primary" onClick={startAlign}>Align plots</button></div>
//             </div>
//           )}

//           {aligning && (
//             <div className="pano-align" role="status">
//               <strong>Align plots · {count} {count === 1 ? 'corner' : 'corners'} set</strong>
//               <p>{verdict}</p>
//               <div>
//                 <button type="button" onClick={() => refit(draft.pins.slice(0, -1))} disabled={!count}>Undo</button>
//                 <button type="button" onClick={() => setDraft(null)}>Cancel</button>
//                 <button type="button" className="is-primary" onClick={save} disabled={count < MIN_PINS || saving}>
//                   {saving ? 'Saving…' : 'Save'}
//                 </button>
//               </div>
//             </div>
//           )}
//         </div>
//       </PanoramaViewer>
//     </div>
//   );
// }












// import { useEffect, useMemo, useRef, useState } from 'react';
// import PanoramaViewer, { Tool } from './PanoramaViewer';
// import PlotLayer from './PlotLayer';
// import { alignmentToDoc, cameraToDraw, pinsToDraw } from '../../lib/panorama';
// import { anglesFromDir, makeCamera, pinMiss, solveCamera } from '../../lib/panoramaCamera';
// import { centroid } from '../../lib/geometry';
// import { PANORAMA_SHOW_UNALIGNED } from '../../constants';
// import { STATUS_LEGEND } from '../../utils/plotHelpers';

// const MIN_PINS = 3;    // below this the fit is mostly guesswork
// const GOOD_PINS = 4;
// const KEY_MS = 5000;   // how long the Available / Booked key stays on small screens
// const PORTRAIT_PITCH = -34;

// /**
//  * The 360° view, over the map and under its top bar, with the layout drawn on it.
//  * `data-map-cover` tells useMapZoom to ignore gestures while it is up: the map
//  * listens on the document, so it would otherwise turn and zoom underneath.
//  *
//  * panorama   from lib/panorama panoramaFor
//  * layout     from lib/buildLayout — the same object PlanMap draws
//  * onToggleStatus   (on) => void; leave out to hide the Status switch (shared links)
//  * reserve    { right, bottom } px the plot sheet covers once a plot is picked
//  * onSaveAlignment  (docFields) => Promise; leave out to hide "Align plots"
//  */
// export default function PanoramaScreen({
//   panorama, layout, status, showStatus, onToggleStatus, selected, onSelect, reserve, title, onClose, onSaveAlignment,
// }) {
//   const rootRef = useRef(null);
//   const layer = useRef({});
//   const [showPlots, setShowPlots] = useState(true);
//   const [draft, setDraft] = useState(null);   // { pins, camera } while aligning
//   const [saving, setSaving] = useState(false);
//   const [ready, setReady] = useState(false);
//   const [keyShown, setKeyShown] = useState(true);   // small screens only, see .is-away
//   const aligning = !!draft;

//   // A tall phone screen would open on half a screen of sky: look further down
//   const [initialView] = useState(() => {
//     const v = panorama.initialView;
//     return window.innerHeight > window.innerWidth * 1.2 ? { ...v, pitch: Math.min(v?.pitch ?? -10, PORTRAIT_PITCH) } : v;
//   });

//   const prior = useMemo(
//     () => (layout ? cameraToDraw(panorama.camera, layout) : null),
//     [layout, panorama],
//   );
//   const saved = useMemo(
//     () => (layout ? cameraToDraw(panorama.aligned, layout) : null),
//     [layout, panorama],
//   );
//   /* Until someone has aligned the photo, GPS alone can leave plots a few metres
//      off. Clients then see them marked "approximate", or not at all if
//      VITE_PANORAMA_SHOW_UNALIGNED is false or the photo has no GPS. */
//   const canAlign = !!onSaveAlignment && !!prior;
//   const unaligned = !!prior && (canAlign
//     || (PANORAMA_SHOW_UNALIGNED && !panorama.rough && prior.heading != null));
//   const camera = draft?.camera ?? saved ?? (unaligned ? { ...prior, heading: prior.heading ?? 0 } : null);
//   const heading = draft?.camera.heading ?? saved?.heading ?? panorama.heading;

//   /* ── keyboard: Escape backs out one step ── */
//   const back = useRef(null);
//   back.current = () => {
//     if (aligning) setDraft(null);
//     else if (selected) onSelect(null);
//     else onClose();
//   };
//   useEffect(() => {
//     const before = document.activeElement;
//     rootRef.current?.querySelector('canvas')?.focus({ preventScroll: true });
//     const onKey = (e) => { if (e.key === 'Escape') back.current(); };
//     document.addEventListener('keydown', onKey);
//     return () => {
//       document.removeEventListener('keydown', onKey);
//       before?.focus?.({ preventScroll: true });
//     };
//   }, []);

//   /* ── the colour key: shown on opening and whenever status is switched on ── */
//   useEffect(() => {
//     setKeyShown(true);
//     if (!ready || !showStatus || !showPlots) return undefined;
//     const t = setTimeout(() => setKeyShown(false), KEY_MS);
//     return () => clearTimeout(t);
//   }, [ready, showStatus, showPlots]);

//   /* ── bring a picked plot out from under the sheet, and nothing else ── */
//   useEffect(() => {
//     const engine = layer.current.engine;
//     const f = selected && layout?.byName.get(selected);
//     if (!engine || !f || !camera) return;
//     const dir = makeCamera(camera).toDir(centroid(f.pts));
//     const view = engine.projector();
//     const v = view.toCamera(dir);
//     const [x, y] = v[2] > 0 ? view.toScreen(v) : [-1, -1];
//     const w = engine.canvas.clientWidth; const h = engine.canvas.clientHeight;
//     const side = w > 640 ? 110 : 60;   // room for its side lengths
//     const right = w - (reserve?.right ?? 0) - side; const bottom = h - (reserve?.bottom ?? 0) - 90;
//     if (x > side && x < right && y > 70 && y < bottom) return;
//     const k = engine.degreesPerPixel();
//     const { yaw, pitch } = anglesFromDir(dir);
//     engine.easeTo({
//       yaw: yaw + ((reserve?.right ?? 0) / 2) * k,
//       pitch: pitch - ((reserve?.bottom ?? 0) / 2) * k,
//     });
//   }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

//   /* ── aligning ── */
//   const refit = (pins) => setDraft({ pins, camera: solveCamera(pins, prior) });
//   const startAlign = () => {
//     onSelect(null);
//     setShowPlots(true);
//     const pins = pinsToDraw(panorama.pins, layout);
//     setDraft({ pins, camera: saved ?? solveCamera(pins, prior) });
//   };
//   const misses = aligning ? draft.pins.map((p) => pinMiss(draft.camera, p)) : [];
//   const worst = misses.length ? Math.max(...misses) : 0;
//   const average = misses.length ? misses.reduce((s, m) => s + m, 0) / misses.length : 0;

//   const save = async () => {
//     setSaving(true);
//     try {
//       await onSaveAlignment(alignmentToDoc(draft.camera, draft.pins, layout));
//       setDraft(null);
//     } catch { /* the caller has told the user; keep the pins so nothing is lost */ }
//     setSaving(false);
//   };

//   const count = draft?.pins.length ?? 0;
//   let verdict = 'Drag a white plot corner onto the same spot in the photo. If it is already right, tap it.';
//   if (count > 0 && count < GOOD_PINS) {
//     verdict = `${GOOD_PINS - count} more to go. Pick corners far apart, on different sides of the drone.`;
//   } else if (count >= GOOD_PINS) {
//     verdict = worst > 3
//       ? `Corner ${misses.indexOf(worst) + 1} is ${worst.toFixed(1)} m off. Check that it is on the right spot.`
//       : `Corners match to ${average.toFixed(1)} m on average.`;
//   }

//   let hint;   // undefined = the viewer's own wording
//   if (aligning) hint = '';
//   else if (camera && showPlots) hint = 'Drag to look around. Tap a plot for its details.';

//   return (
//     <div
//       ref={rootRef} data-map-cover role="region" aria-label={`360° view of ${title}`}
//       className={`pano-screen ${selected ? 'has-sheet' : ''}`}
//     >
//       <PanoramaViewer
//         src={panorama.src}
//         heading={heading}
//         initialView={initialView}
//         onReady={() => setReady(true)}
//         label={`360° view of ${title}`}
//         layer={layer}
//         hint={hint}
//         tools={(
//           <>
//             {camera && (
//               <Tool
//                 icon="plots" label={showPlots ? 'Hide plots' : 'Show plots'} aria-pressed={showPlots}
//                 onClick={() => { if (showPlots) onSelect(null); setShowPlots(!showPlots); }}
//                 disabled={aligning}
//               />
//             )}
//             {/* {canAlign && (
//               <Tool icon="align" label="Align plots to the photo" aria-pressed={aligning} onClick={aligning ? () => setDraft(null) : startAlign} />
//             )} */}
//           </>
//         )}
//       >
//         {layout && camera && showPlots && (
//           <PlotLayer
//             layer={layer} layout={layout} camera={camera} status={status} showStatus={showStatus}
//             selected={selected} onSelect={onSelect} aligning={aligning} pins={draft?.pins}
//             onPinMove={refit}
//           />
//         )}

//         <div className="pano-corner">
//           {camera && showPlots && !aligning && (onToggleStatus || showStatus) && (
//             <div className={`pano-legend ${keyShown ? '' : 'is-away'}`}>
//               {onToggleStatus && (
//                 <button type="button" role="switch" aria-checked={showStatus} onClick={() => onToggleStatus(!showStatus)}>
//                   Status <i className="pano-switch" aria-hidden="true" />
//                 </button>
//               )}
//               {showStatus && (
//                 <div className="pano-key">
//                   {STATUS_LEGEND.map(({ label, color }) => (
//                     <span key={label}>
//                       <i style={color ? { background: color } : { background: 'transparent', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.7)' }} /> {label}
//                     </span>
//                   ))}
//                 </div>
//               )}
//             </div>
//           )}
//           {camera && showPlots && !saved && !canAlign && (
//             <div className="pano-legend">Plot positions are approximate</div>
//           )}

//           {canAlign && !saved && !aligning && (
//             <div className="pano-align">
//               <strong>Plots are not aligned yet</strong>
//               <p>They are placed from the drone's GPS, which can be a few metres off. {PANORAMA_SHOW_UNALIGNED && !panorama.rough ? 'Clients see them marked "approximate" until you align this photo.' : 'Clients do not see them until you align this photo.'}</p>
//               <div><button type="button" className="is-primary" onClick={startAlign}>Align plots</button></div>
//             </div>
//           )}

//           {aligning && (
//             <div className="pano-align" role="status">
//               <strong>Align plots · {count} {count === 1 ? 'corner' : 'corners'} set</strong>
//               <p>{verdict}</p>
//               <div>
//                 <button type="button" onClick={() => refit(draft.pins.slice(0, -1))} disabled={!count}>Undo</button>
//                 <button type="button" onClick={() => setDraft(null)}>Cancel</button>
//                 <button type="button" className="is-primary" onClick={save} disabled={count < MIN_PINS || saving}>
//                   {saving ? 'Saving…' : 'Save'}
//                 </button>
//               </div>
//             </div>
//           )}
//         </div>
//       </PanoramaViewer>
//     </div>
//   );
// }








import { useEffect, useMemo, useRef, useState } from 'react';
import PanoramaViewer, { Tool } from './PanoramaViewer';
import PlotLayer from './PlotLayer';
import LandmarkLayer from './LandmarkLayer';
import { alignmentToDoc, cameraToDraw, pinsToDraw } from '../../lib/panorama';
import { anglesFromDir, makeCamera, pinMiss, solveCamera } from '../../lib/panoramaCamera';
import { centroid } from '../../lib/geometry';
import { PANORAMA_SHOW_UNALIGNED } from '../../constants';
import { STATUS_LEGEND } from '../../utils/plotHelpers';

const MIN_PINS = 3;    // below this the fit is mostly guesswork
const GOOD_PINS = 4;
const KEY_MS = 5000;   // how long the Available / Booked key stays on small screens
const PORTRAIT_PITCH = -34;

/**
 * The 360° view, over the map and under its top bar, with the layout drawn on it.
 * `data-map-cover` tells useMapZoom to ignore gestures while it is up: the map
 * listens on the document, so it would otherwise turn and zoom underneath.
 *
 * panorama   from lib/panorama panoramaFor
 * layout     from lib/buildLayout — the same object PlanMap draws
 * onToggleStatus   (on) => void; leave out to hide the Status switch (shared links)
 * reserve    { right, bottom } px the plot sheet covers once a plot is picked
 * onSaveAlignment  (docFields) => Promise; leave out to hide "Align plots"
 */
export default function PanoramaScreen({
  panorama, layout, status, showStatus, onToggleStatus, selected, onSelect, reserve, title, onClose, onSaveAlignment,
}) {
  const rootRef = useRef(null);
  const layer = useRef({});
  const marks = useRef(null);
  const [showPlots, setShowPlots] = useState(true);
  const [draft, setDraft] = useState(null);   // { pins, camera } while aligning
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [keyShown, setKeyShown] = useState(true);   // small screens only, see .is-away
  const aligning = !!draft;

  // A tall phone screen would open on half a screen of sky: look further down
  const [initialView] = useState(() => {
    const v = panorama.initialView;
    return window.innerHeight > window.innerWidth * 1.2 ? { ...v, pitch: Math.min(v?.pitch ?? -10, PORTRAIT_PITCH) } : v;
  });

  const prior = useMemo(
    () => (layout ? cameraToDraw(panorama.camera, layout) : null),
    [layout, panorama],
  );
  const saved = useMemo(
    () => (layout ? cameraToDraw(panorama.aligned, layout) : null),
    [layout, panorama],
  );
  /* Until someone has aligned the photo, GPS alone can leave plots a few metres
     off. Clients then see them marked "approximate", or not at all if
     VITE_PANORAMA_SHOW_UNALIGNED is false or the photo has no GPS. */
  const canAlign = !!onSaveAlignment && !!prior;
  const unaligned = !!prior && (canAlign
    || (PANORAMA_SHOW_UNALIGNED && !panorama.rough && prior.heading != null));
  const camera = draft?.camera ?? saved ?? (unaligned ? { ...prior, heading: prior.heading ?? 0 } : null);
  const heading = draft?.camera.heading ?? saved?.heading ?? panorama.heading;

  /* ── keyboard: Escape backs out one step ── */
  const back = useRef(null);
  back.current = () => {
    if (aligning) setDraft(null);
    else if (selected) onSelect(null);
    else onClose();
  };
  useEffect(() => {
    const before = document.activeElement;
    rootRef.current?.querySelector('canvas')?.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === 'Escape') back.current(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  /* ── the colour key: shown on opening and whenever status is switched on ── */
  useEffect(() => {
    setKeyShown(true);
    if (!ready || !showStatus || !showPlots) return undefined;
    const t = setTimeout(() => setKeyShown(false), KEY_MS);
    return () => clearTimeout(t);
  }, [ready, showStatus, showPlots]);

  /* ── bring a picked plot out from under the sheet, and nothing else ── */
  useEffect(() => {
    const engine = layer.current.engine;
    const f = selected && layout?.byName.get(selected);
    if (!engine || !f || !camera) return;
    const dir = makeCamera(camera).toDir(centroid(f.pts));
    const view = engine.projector();
    const v = view.toCamera(dir);
    const [x, y] = v[2] > 0 ? view.toScreen(v) : [-1, -1];
    const w = engine.canvas.clientWidth; const h = engine.canvas.clientHeight;
    const side = w > 640 ? 110 : 60;   // room for its side lengths
    const right = w - (reserve?.right ?? 0) - side; const bottom = h - (reserve?.bottom ?? 0) - 90;
    if (x > side && x < right && y > 70 && y < bottom) return;
    const k = engine.degreesPerPixel();
    const { yaw, pitch } = anglesFromDir(dir);
    engine.easeTo({
      yaw: yaw + ((reserve?.right ?? 0) / 2) * k,
      pitch: pitch - ((reserve?.bottom ?? 0) / 2) * k,
    });
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── aligning ── */
  const refit = (pins) => setDraft({ pins, camera: solveCamera(pins, prior) });
  const startAlign = () => {
    onSelect(null);
    setShowPlots(true);
    const pins = pinsToDraw(panorama.pins, layout);
    setDraft({ pins, camera: saved ?? solveCamera(pins, prior) });
  };
  const misses = aligning ? draft.pins.map((p) => pinMiss(draft.camera, p)) : [];
  const worst = misses.length ? Math.max(...misses) : 0;
  const average = misses.length ? misses.reduce((s, m) => s + m, 0) / misses.length : 0;

  const save = async () => {
    setSaving(true);
    try {
      await onSaveAlignment(alignmentToDoc(draft.camera, draft.pins, layout));
      setDraft(null);
    } catch { /* the caller has told the user; keep the pins so nothing is lost */ }
    setSaving(false);
  };

  const count = draft?.pins.length ?? 0;
  let verdict = 'Drag a white plot corner onto the same spot in the photo. If it is already right, tap it.';
  if (count > 0 && count < GOOD_PINS) {
    verdict = `${GOOD_PINS - count} more to go. Pick corners far apart, on different sides of the drone.`;
  } else if (count >= GOOD_PINS) {
    verdict = worst > 3
      ? `Corner ${misses.indexOf(worst) + 1} is ${worst.toFixed(1)} m off. Check that it is on the right spot.`
      : `Corners match to ${average.toFixed(1)} m on average.`;
  }

  let hint;   // undefined = the viewer's own wording
  if (aligning) hint = '';
  else if (camera && showPlots) hint = 'Drag to look around. Tap a plot for its details.';

  return (
    <div
      ref={rootRef} data-map-cover role="region" aria-label={`360° view of ${title}`}
      className={`pano-screen ${selected ? 'has-sheet' : ''}`}
    >
      <PanoramaViewer
        src={panorama.src}
        heading={heading}
        initialView={initialView}
        onReady={() => setReady(true)}
        label={`360° view of ${title}`}
        layer={layer}
        marks={marks}
        hint={hint}
        tools={(
          <>
            {camera && (
              <Tool
                icon="plots" label={showPlots ? 'Hide plots' : 'Show plots'} aria-pressed={showPlots}
                onClick={() => { if (showPlots) onSelect(null); setShowPlots(!showPlots); }}
                disabled={aligning}
              />
            )}
            {/* {canAlign && (
              <Tool icon="align" label="Align plots to the photo" aria-pressed={aligning} onClick={aligning ? () => setDraft(null) : startAlign} />
            )} */}
          </>
        )}
      >
        {layout && camera && showPlots && (
          <PlotLayer
            layer={layer} layout={layout} camera={camera} status={status} showStatus={showStatus}
            selected={selected} onSelect={onSelect} aligning={aligning} pins={draft?.pins}
            onPinMove={refit}
          />
        )}

        {layout && camera && !aligning && (
          <LandmarkLayer marks={marks} layout={layout} camera={camera} onChange={() => layer.current.engine?.draw()} />
        )}

        <div className="pano-corner">
          {camera && showPlots && !aligning && (onToggleStatus || showStatus) && (
            <div className={`pano-legend ${keyShown ? '' : 'is-away'}`}>
              {onToggleStatus && (
                <button type="button" role="switch" aria-checked={showStatus} onClick={() => onToggleStatus(!showStatus)}>
                  Status <i className="pano-switch" aria-hidden="true" />
                </button>
              )}
              {showStatus && (
                <div className="pano-key">
                  {STATUS_LEGEND.map(({ label, color }) => (
                    <span key={label}>
                      <i style={color ? { background: color } : { background: 'transparent', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.7)' }} /> {label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
          {camera && showPlots && !saved && !canAlign && (
            <div className="pano-legend">Plot positions are approximate</div>
          )}

          {canAlign && !saved && !aligning && (
            <div className="pano-align">
              <strong>Plots are not aligned yet</strong>
              <p>They are placed from the drone's GPS, which can be a few metres off. {PANORAMA_SHOW_UNALIGNED && !panorama.rough ? 'Clients see them marked "approximate" until you align this photo.' : 'Clients do not see them until you align this photo.'}</p>
              <div><button type="button" className="is-primary" onClick={startAlign}>Align plots</button></div>
            </div>
          )}

          {aligning && (
            <div className="pano-align" role="status">
              <strong>Align plots · {count} {count === 1 ? 'corner' : 'corners'} set</strong>
              <p>{verdict}</p>
              <div>
                <button type="button" onClick={() => refit(draft.pins.slice(0, -1))} disabled={!count}>Undo</button>
                <button type="button" onClick={() => setDraft(null)}>Cancel</button>
                <button type="button" className="is-primary" onClick={save} disabled={count < MIN_PINS || saving}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </div>
          )}
        </div>
      </PanoramaViewer>
    </div>
  );
}