// import React, {
//   Suspense,
//   lazy,
//   useCallback,
//   useEffect,
//   useMemo,
//   useRef,
//   useState,
// } from "react";
// import { useLocation, useNavigate, useParams } from "react-router-dom";
// import { ArrowLeft, Share2, Copy, MessageCircle } from "lucide-react";
// import { useSession } from "../context/SessionContext";
// import { getMap, savePanoramaAlignment, watchMap } from "../services/mapService";
// import { plotFromDoc } from "../models/plot";
// import { CenterSpinner } from "../components/Common";
// import { useToast } from "../components/Toast";
// import { isAdmin } from "../models/user";
// import PlotViewSheet from "./PlotDetails";
// import PlanMap from "../components/plan/PlanMap";
// import { buildLayout } from "../lib/buildLayout";
// import { explainNoPhoto, panoramaFor } from "../lib/panorama";
// import { usePanoramas } from "../hooks/usePanoramas";
// import ViewSwitch from "../components/panorama/ViewSwitch";
// import { STATUS_LEGEND, normalizeStatus } from "../utils/plotHelpers";
// // Downloaded only when someone opens the 360° view.
// const PanoramaScreen = lazy(
//   () => import("../components/panorama/PanoramaScreen"),
// );
// // logo.jpg lives in the /public folder, so it is served from the site root
// const logo = `${import.meta.env.BASE_URL}logo.png`;

// /* ── Screen chrome ── */
// const CANVAS = "rgba(251, 249, 244, 0.94)";
// const PANEL = "rgba(251, 249, 244, 0.92)";
// const HAIR = "#C1C8C2";
// const ACCENT = "#012D1D";
// const GRAD = "#012D1D";
// const SOFT = "#F5F3EE";
// const MUTED = "#414844";
// const INK = "#1B1C19";
// const SANS = "'Instrument Sans', -apple-system, 'Segoe UI', sans-serif";
// const MONO =
//   "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, monospace";

// const PUBLIC_USER = { uid: "public", name: "Visitor", role: "guest" };
// const STATUS_KEY = "mv_show_status";

// /* Plot sheet: a 390px card bottom-right on desktop, a compact bar on a phone
//    (≤ 640px). PlanMap frames the picked plot clear of whichever it is. */
// const reserveFor = (vw) => (vw > 640 ? { right: 416 } : { bottom: 96 });

// const sectionLabel = {
//   fontSize: 11,
//   fontWeight: 600,
//   letterSpacing: "0.08em",
//   textTransform: "uppercase",
//   color: MUTED,
// };

// function GlassModal({ title, onClose, children, actions }) {
//   return (
//     <div
//       onClick={onClose}
//       style={{
//         position: "fixed",
//         inset: 0,
//         zIndex: 50,
//         background: "rgba(0,0,0,0.55)",
//         display: "grid",
//         placeItems: "center",
//         padding: 16,
//       }}
//     >
//       <div
//         onClick={(e) => e.stopPropagation()}
//         style={{
//           width: 380,
//           maxWidth: "100%",
//           background: CANVAS,
//           backdropFilter: "blur(18px)",
//           WebkitBackdropFilter: "blur(18px)",
//           border: `1px solid ${HAIR}`,
//           borderRadius: 16,
//           boxShadow: "0 24px 60px rgba(0,0,0,.45)",
//           color: INK,
//           fontFamily: SANS,
//           padding: 18,
//         }}
//       >
//         <div
//           style={{
//             ...sectionLabel,
//             color: ACCENT,
//             fontSize: 13,
//             marginBottom: 12,
//           }}
//         >
//           {title}
//         </div>
//         {children}
//         {actions && (
//           <div
//             style={{
//               display: "flex",
//               justifyContent: "flex-end",
//               gap: 8,
//               marginTop: 16,
//             }}
//           >
//             {actions}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// const glassBtn = (primary) => ({
//   font: `600 13px/1 ${SANS}`,
//   color: primary ? "#FFFFFF" : INK,
//   background: primary ? GRAD : "transparent",
//   border: `1px solid ${primary ? ACCENT : HAIR}`,
//   borderRadius: 12,
//   padding: "11px 16px",
//   cursor: "pointer",
//   display: "inline-flex",
//   alignItems: "center",
//   gap: 8,
//   textDecoration: "none",
// });

// const inputStyle = {
//   font: `400 13px/1 ${MONO}`,
//   color: INK,
//   background: SOFT,
//   border: `1px solid ${HAIR}`,
//   borderRadius: 9,
//   padding: "10px",
//   width: "100%",
//   boxSizing: "border-box",
//   outline: "none",
// };

// /* A plot's geometry, as a string. The layout is rebuilt only when this
//    changes, so a status change (someone books a plot) updates colours and
//    the sheet without re-framing the camera. */
// const geometryKey = (plots) =>
//   plots
//     .map((p) =>
//       [
//         p.srNo,
//         p.plotNo,
//         p.type,
//         p.title,
//         p.area,
//         p.labelPosition ? `${p.labelPosition.lat},${p.labelPosition.lng}` : "",
//         p.corners
//           .map((c) => `${c.lat.toFixed(7)},${c.lng.toFixed(7)}`)
//           .join(";"),
//       ].join("|"),
//     )
//     .join("#");

// /* ── Main screen ────────────────────────────────────────────────────────── */
// export default function MapViewerScreen({ publicView = false }) {
//   const { mapId } = useParams();
//   const { user } = useSession();
//   const viewer = publicView ? PUBLIC_USER : user;
//   const nav = useNavigate();
//   const { pathname, search, state: navState } = useLocation();
//   const toast = useToast();

//   // Status view: ON = plots coloured by sale status. The public share view
//   // never has it. The choice is remembered on this device.
//   const [showStatus, setShowStatus] = useState(() => {
//     if (publicView) return false;
//     try {
//       return localStorage.getItem(STATUS_KEY) !== "0";
//     } catch {
//       return true;
//     }
//   });
//   const hideStatus = publicView || !showStatus;

//   const [mapDoc, setMapDoc] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [selectedName, setSelectedName] = useState(null);
//   const [showShare, setShowShare] = useState(false);
//   const [vw, setVw] = useState(() => window.innerWidth);

//   const mapRef = useRef(null);
//   const fitRef = useRef(null);
//   const lastPlotsJson = useRef("");

//   /* ── data: initial load, then live updates (e.g. someone books a plot) ── */
//   useEffect(() => {
//     lastPlotsJson.current = "";
//     let off = () => {};
//     let cancelled = false;
//     const apply = (m) => {
//       const json = JSON.stringify([m.plots ?? [], m.panorama ?? null]);
//       if (json === lastPlotsJson.current) return; // nothing changed
//       lastPlotsJson.current = json;
//       setMapDoc(m);
//     };
//     getMap(mapId)
//       .then((m) => {
//         if (cancelled) return;
//         if (m) {
//           apply(m);
//           off = watchMap(mapId, apply);
//         }
//       })
//       .catch((e) => console.error("Error loading map data:", e))
//       .finally(() => !cancelled && setLoading(false));
//     return () => {
//       cancelled = true;
//       off();
//     };
//   }, [mapId]);

//   useEffect(() => {
//     const on = () => setVw(window.innerWidth);
//     window.addEventListener("resize", on);
//     return () => window.removeEventListener("resize", on);
//   }, []);

//   const plots = useMemo(
//     () =>
//       (mapDoc?.plots ?? []).map((raw) => {
//         const p = plotFromDoc(raw);
//         // the public share view never reveals sale status
//         return publicView && p.type === "plot"
//           ? { ...p, status: "Available" }
//           : p;
//       }),
//     [mapDoc, publicView],
//   );

//   /* ── the drawable plan ── */
//   const plotsRef = useRef(plots);
//   plotsRef.current = plots;
//   const geoKey = useMemo(() => geometryKey(plots), [plots]);
//   const boundaryKey = JSON.stringify(mapDoc?.layoutBoundary ?? null);
//   // eslint-disable-next-line react-hooks/exhaustive-deps
//   const layout = useMemo(
//     () => buildLayout(plotsRef.current, mapDoc ?? {}),
//     [geoKey, boundaryKey],
//   );

//   /* name → status for PlanMap, and a refresh of each feature's plot record. */
//   const status = useMemo(() => {
//     if (!layout) return {};
//     const usable = plots.filter(
//       (p) => Array.isArray(p.corners) && p.corners.length >= 3,
//     );
//     layout.features.forEach((f) => {
//       if (usable[f.i]) f.doc = usable[f.i];
//     });
//     return Object.fromEntries(layout.plots.map((f) => [f.name, f.doc.status]));
//   }, [layout, plots]);

//   const selectedPlot =
//     selectedName && layout
//       ? (layout.byName.get(selectedName)?.doc ?? null)
//       : null;

//   /* ── 360° view ── kept in the URL (?view=360) so the phone's Back button
//      closes it, and a link can open straight into it. */
//   const photos = usePanoramas();
//   const panorama = useMemo(() => panoramaFor(mapDoc, photos), [mapDoc, photos]);
//   useEffect(() => {
//     if (mapDoc && photos.length && !panorama)
//       console.info(`No 360° view: ${explainNoPhoto(mapDoc, photos)}`);
//   }, [mapDoc, photos, panorama]);
//   const showPanorama =
//     !!panorama && new URLSearchParams(search).get("view") === "360";
//   const openPanorama = () =>
//     nav(`${pathname}?view=360`, { state: { fromMap: true } });
//   const closePanorama = () =>
//     navState?.fromMap ? nav(-1) : nav(pathname, { replace: true });

//   const saveAlignment = async (fields) => {
//     try {
//       await savePanoramaAlignment(mapId, fields);
//       toast("Plots aligned");
//     } catch (e) {
//       toast(`Could not save: ${e.message}`, { error: true });
//       throw e;
//     }
//   };

//   /* ── Share ── */
//   // sharing from the 360° view opens the link there too
//   const shareUrl = `${window.location.origin}/share/${mapId}${showPanorama ? "?view=360" : ""}`;
//   const shareText = `${mapDoc?.name || "Layout"} — view the layout and plots`;
//   const copyLink = async () => {
//     try {
//       await navigator.clipboard.writeText(shareUrl);
//     } catch {
//       const t = document.createElement("textarea");
//       t.value = shareUrl;
//       document.body.appendChild(t);
//       t.select();
//       document.execCommand("copy");
//       t.remove();
//     }
//     toast("Link copied");
//   };
//   const nativeShare = () =>
//     navigator
//       .share({ title: shareText, text: shareText, url: shareUrl })
//       .catch(() => {});
//   const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;

//   /* plots per status, for the legend */
//   const statusCounts = useMemo(() => {
//     const out = {};
//     plots.forEach((p) => {
//       if (p.type !== "plot") return;
//       const k = normalizeStatus(p.status);
//       out[k] = (out[k] || 0) + 1;
//     });
//     return out;
//   }, [plots]);

//   /* ── actions ── */
//   const clearSelection = useCallback(() => setSelectedName(null), []);
//   const onSelect = useCallback((name) => setSelectedName(name || null), []);
//   const onReady = useCallback(() => {}, []);

//   const toggleStatus = useCallback(
//     (next) => {
//       const on = typeof next === "boolean" ? next : !showStatus;
//       setShowStatus(on);
//       try {
//         localStorage.setItem(STATUS_KEY, on ? "1" : "0");
//       } catch {
//         /* ignore */
//       }
//     },
//     [showStatus],
//   );

//   if (loading) return <CenterSpinner />;
//   if (!mapDoc) {
//     return (
//       <div className="center-fill">
//         <p>Map not found.</p>
//         {!publicView && (
//           <button className="btn btn-primary" onClick={() => nav("/")}>
//             Back
//           </button>
//         )}
//       </div>
//     );
//   }

//   return (
//     <div className="ref-map-page" data-fullscreen-root>
//       <style>{`
//         /* --mh-block = space PlanMap's Filters button leaves clear under the top bar */
//         .ref-map-page { position: fixed; inset: 0; overflow: hidden; background: #131411; font-family: ${SANS}; color: ${INK}; user-select: none; --mh-block: 74px; }
//         .ref-hud-top { position: absolute; top: 12px; left: 12px; right: 12px; z-index: 10; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; pointer-events: none; }
//         .ref-topbar { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 8px; max-width: 100%; box-sizing: border-box; background: ${CANVAS}; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
//         .ref-logo { width: 36px; height: 36px; border-radius: 8px; object-fit: contain; background: #fff; border: 1px solid #C1C8C2; display: block; flex-shrink: 0; }
//         .ref-title { font-family: 'Instrument Serif', Georgia, serif; font-size: 20px; font-weight: 400; letter-spacing: -0.2px; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: min(46vw, 320px); padding-right: 4px; }
//         .ref-divider { width: 1px; align-self: stretch; margin: 4px 0; background: ${HAIR}; flex-shrink: 0; }
//         .ref-icon-btn { width: 36px; height: 36px; border-radius: 8px; background: ${SOFT}; border: 1px solid ${HAIR}; color: ${INK}; display: grid; place-items: center; cursor: pointer; transition: border-color 150ms ease, color 150ms ease; flex-shrink: 0; }
//         .ref-icon-btn:hover { border-color: ${ACCENT}; background: #fff; color: ${ACCENT}; }
//         .ref-icon-btn:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

//         /* only for layouts with a 360° photo: the Map | 360° View switch sits beside
//            the top bar, under it on a phone, and both stay up over the 360° view */
//         .ref-hud-top.has-switch { flex-direction: row; align-items: center; gap: 10px; }
//         .ref-hud-top.is-360 { z-index: 22; }
//         .view-switch { pointer-events: auto; display: flex; flex-shrink: 0; padding: 4px; gap: 2px; background: ${CANVAS}; border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
//         .view-switch button { display: flex; align-items: center; gap: 6px; min-height: 42px; padding: 0 13px; border: 0; border-radius: 9px; background: none; color: ${MUTED}; font: 600 13px/1 ${SANS}; white-space: nowrap; cursor: pointer; }
//         .view-switch button[aria-pressed="true"] { background: ${ACCENT}; color: #fff; cursor: default; }
//         .view-switch button:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

//         .mv-status-legend { position: absolute; left: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 8; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; padding: 8px 12px; width: fit-content; max-width: calc(100vw - 180px); box-sizing: border-box; background: ${PANEL}; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 10px 30px rgba(27, 28, 25, 0.16); pointer-events: none; }
//         .mv-status-item { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
//         .mv-status-swatch { width: 12px; height: 12px; border-radius: 3px; border: 1px solid ${HAIR}; box-sizing: border-box; }
//         .mv-status-label { font: 500 12px/1 ${SANS}; color: ${INK}; white-space: nowrap; }
//         .mv-status-count { font: 500 11px/1 ${MONO}; color: ${MUTED}; background: ${SOFT}; padding: 3px 6px; border-radius: 5px; }

//         /* PlanMap's own Filters button sits just under the top bar on a desktop and
//            drops to the bottom-left above the legend on a tablet or phone. */
//         .filter-toggle-btn { position: absolute; top: var(--mh-block); left: 12px; z-index: 6; }
//         @media (max-width: 1024px) {
//           .filter-toggle-btn { top: auto; bottom: calc(58px + env(safe-area-inset-bottom, 0px)); left: 12px; }
//         }
//         @media (max-width: 768px) {
//           .ref-map-page { --mh-block: 66px; }
//           .ref-hud-top { top: 8px; left: 8px; right: 8px; gap: 6px; }
//           .ref-hud-top.has-switch { flex-direction: column; align-items: flex-start; gap: 6px; }
//           .view-switch button { min-height: 38px; }
//           .ref-logo { width: 32px; height: 32px; }
//           .ref-icon-btn { width: 34px; height: 34px; }
//           .ref-title { font-size: 14px; max-width: 52vw; min-width: 0; }
//           .filter-toggle-btn { bottom: calc(52px + env(safe-area-inset-bottom, 0px)); left: 8px; }
//           .mv-status-legend { left: 8px; right: auto; bottom: calc(8px + env(safe-area-inset-bottom, 0px)); width: fit-content; max-width: calc(100vw - 140px); flex-wrap: nowrap; overflow-x: auto; padding: 7px 10px; border-radius: 10px; gap: 8px 10px; scrollbar-width: none; -webkit-overflow-scrolling: touch; pointer-events: auto; }
//           .mv-status-legend::-webkit-scrollbar { display: none; }
//           .mv-status-item { gap: 5px; }
//         }
//       `}</style>

//       {/* ── The map: camera, plan, raised plot, zoom, compass, filters, status ── */}
//       {layout ? (
//         <PlanMap
//           layout={layout}
//           selected={selectedName}
//           onSelect={onSelect}
//           matches={null}
//           status={status}
//           mapRef={mapRef}
//           fitRef={fitRef}
//           onReady={onReady}
//           showStatus={showStatus}
//           setShowStatus={toggleStatus}
//           reserve={reserveFor(vw)}
//           share={publicView}
//         />
//       ) : (
//         <div
//           style={{
//             position: "absolute",
//             inset: 0,
//             display: "grid",
//             placeItems: "center",
//             color: "#E4E2DD",
//             fontFamily: MONO,
//             padding: 24,
//             textAlign: "center",
//           }}
//         >
//           This layout has no plots with map coordinates yet.
//         </div>
//       )}

//       {/* ── HUD: minimal top bar (logo · layout name · share) ── */}
//       <div
//         className={`ref-hud-top${panorama ? " has-switch" : ""}${showPanorama ? " is-360" : ""}`}
//       >
//         <div className="ref-topbar">
//           {!publicView && (
//             <button
//               className="ref-icon-btn"
//               onClick={() => nav(-1)}
//               title="Back"
//               aria-label="Back"
//             >
//               <ArrowLeft size={17} />
//             </button>
//           )}
//           <img className="ref-logo" src={logo} alt="Logo" />
//           <div className="ref-title" title={mapDoc?.name || "Layout Map"}>
//             {mapDoc?.name || "Layout Map"}
//           </div>
//           <div className="ref-divider" />
//           <button
//             className="ref-icon-btn"
//             title="Share layout"
//             aria-label="Share layout"
//             onClick={() => setShowShare(true)}
//           >
//             <Share2 size={16} />
//           </button>
//         </div>
//         {panorama && (
//           <ViewSwitch
//             is360={showPanorama}
//             onMap={closePanorama}
//             on360={openPanorama}
//           />
//         )}
//       </div>

//       {/* ── Status legend (bottom-left) ── */}
//       {!hideStatus && (
//         <div className="mv-status-legend">
//           {STATUS_LEGEND.map(([color, label]) => {
//             const cnt = statusCounts[label] || 0;
//             return (
//               <div key={label} className="mv-status-item">
//                 <span
//                   className="mv-status-swatch"
//                   style={
//                     label === "Booked"
//                       ? {
//                           background: "transparent",
//                           border: "2px solid #000",
//                           borderRadius: "50%",
//                         }
//                       : { background: color }
//                   }
//                 />
//                 <span className="mv-status-label">{label}</span>
//                 {cnt > 0 && <span className="mv-status-count">{cnt}</span>}
//               </div>
//             );
//           })}
//         </div>
//       )}

//       {/* ── Selected plot inspector ── */}
//       {selectedPlot && (
//         <PlotViewSheet
//           plot={hideStatus ? { ...selectedPlot, status: "" } : selectedPlot}
//           mapId={mapId}
//           mapName={mapDoc?.name ?? ""}
//           user={viewer}
//           hideStatus={hideStatus}
//           onClose={clearSelection}
//         />
//       )}

//       {/* ── 360° view ── */}
//       {showPanorama && (
//         <Suspense fallback={null}>
//           <PanoramaScreen
//             panorama={panorama}
//             layout={layout}
//             status={status}
//             showStatus={!hideStatus}
//             onToggleStatus={publicView ? undefined : toggleStatus}
//             selected={selectedName}
//             onSelect={onSelect}
//             reserve={reserveFor(vw)}
//             // onSaveAlignment={
//             //   !publicView && isAdmin(user) ? saveAlignment : undefined
//             // }
//             title={mapDoc?.name || "this layout"}
//             onClose={closePanorama}
//           />
//         </Suspense>
//       )}

//       {/* ── Share ── */}
//       {showShare && (
//         <GlassModal
//           title="Share this layout"
//           onClose={() => setShowShare(false)}
//           actions={
//             <button style={glassBtn(true)} onClick={() => setShowShare(false)}>
//               Done
//             </button>
//           }
//         >
//           <p style={{ marginTop: 0, color: MUTED, fontSize: 13 }}>
//             Anyone with this link can view the layout. No login needed.
//           </p>
//           <input
//             readOnly
//             value={shareUrl}
//             onFocus={(e) => e.target.select()}
//             style={{ ...inputStyle, userSelect: "text" }}
//           />
//           <div
//             style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}
//           >
//             <button style={glassBtn(true)} onClick={copyLink}>
//               <Copy size={15} /> Copy link
//             </button>
//             <a
//               style={{
//                 ...glassBtn(false),
//                 color: "#274E3D",
//                 borderColor: "rgba(39,78,61,.4)",
//               }}
//               href={whatsappUrl}
//               target="_blank"
//               rel="noreferrer"
//             >
//               <MessageCircle size={15} /> WhatsApp
//             </a>
//             {navigator.share && (
//               <button style={glassBtn(false)} onClick={nativeShare}>
//                 <Share2 size={15} /> More…
//               </button>
//             )}
//           </div>
//         </GlassModal>
//       )}
//     </div>
//   );
// }

// import React, {
//   Suspense,
//   lazy,
//   useCallback,
//   useEffect,
//   useMemo,
//   useRef,
//   useState,
// } from "react";
// import { useLocation, useNavigate, useParams } from "react-router-dom";
// import { ArrowLeft, Share2, Copy, MessageCircle } from "lucide-react";
// import { useSession } from "../context/SessionContext";
// import { getMap, savePanoramaAlignment, watchMap } from "../services/mapService";
// import { plotFromDoc } from "../models/plot";
// import { CenterSpinner } from "../components/Common";
// import { useToast } from "../components/Toast";
// import { isAdmin } from "../models/user";
// import PlotViewSheet from "./PlotDetails";
// import PlanMap from "../components/plan/PlanMap";
// import { buildLayout } from "../lib/buildLayout";
// import { explainNoPhoto, panoramaFor } from "../lib/panorama";
// import { usePanoramas } from "../hooks/usePanoramas";
// import ViewSwitch from "../components/panorama/ViewSwitch";
// import { STATUS_LEGEND } from "../utils/plotHelpers";
// // Downloaded only when someone opens the 360° view.
// const PanoramaScreen = lazy(
//   () => import("../components/panorama/PanoramaScreen"),
// );
// // logo.jpg lives in the /public folder, so it is served from the site root
// const logo = `${import.meta.env.BASE_URL}logo.png`;

// /* ── Screen chrome ── */
// const CANVAS = "rgba(251, 249, 244, 0.94)";
// const PANEL = "rgba(251, 249, 244, 0.92)";
// const HAIR = "#C1C8C2";
// const ACCENT = "#012D1D";
// const GRAD = "#012D1D";
// const SOFT = "#F5F3EE";
// const MUTED = "#414844";
// const INK = "#1B1C19";
// const SANS = "'Instrument Sans', -apple-system, 'Segoe UI', sans-serif";
// const MONO =
//   "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, monospace";

// const PUBLIC_USER = { uid: "public", name: "Visitor", role: "guest" };
// const STATUS_KEY = "mv_show_status";

// /* Plot sheet: a 390px card bottom-right on desktop, a compact bar on a phone
//    (≤ 640px). PlanMap frames the picked plot clear of whichever it is. */
// const reserveFor = (vw) => (vw > 640 ? { right: 416 } : { bottom: 96 });

// const sectionLabel = {
//   fontSize: 11,
//   fontWeight: 600,
//   letterSpacing: "0.08em",
//   textTransform: "uppercase",
//   color: MUTED,
// };

// function GlassModal({ title, onClose, children, actions }) {
//   return (
//     <div
//       onClick={onClose}
//       style={{
//         position: "fixed",
//         inset: 0,
//         zIndex: 50,
//         background: "rgba(0,0,0,0.55)",
//         display: "grid",
//         placeItems: "center",
//         padding: 16,
//       }}
//     >
//       <div
//         onClick={(e) => e.stopPropagation()}
//         style={{
//           width: 380,
//           maxWidth: "100%",
//           background: CANVAS,
//           backdropFilter: "blur(18px)",
//           WebkitBackdropFilter: "blur(18px)",
//           border: `1px solid ${HAIR}`,
//           borderRadius: 16,
//           boxShadow: "0 24px 60px rgba(0,0,0,.45)",
//           color: INK,
//           fontFamily: SANS,
//           padding: 18,
//         }}
//       >
//         <div
//           style={{
//             ...sectionLabel,
//             color: ACCENT,
//             fontSize: 13,
//             marginBottom: 12,
//           }}
//         >
//           {title}
//         </div>
//         {children}
//         {actions && (
//           <div
//             style={{
//               display: "flex",
//               justifyContent: "flex-end",
//               gap: 8,
//               marginTop: 16,
//             }}
//           >
//             {actions}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// const glassBtn = (primary) => ({
//   font: `600 13px/1 ${SANS}`,
//   color: primary ? "#FFFFFF" : INK,
//   background: primary ? GRAD : "transparent",
//   border: `1px solid ${primary ? ACCENT : HAIR}`,
//   borderRadius: 12,
//   padding: "11px 16px",
//   cursor: "pointer",
//   display: "inline-flex",
//   alignItems: "center",
//   gap: 8,
//   textDecoration: "none",
// });

// const inputStyle = {
//   font: `400 13px/1 ${MONO}`,
//   color: INK,
//   background: SOFT,
//   border: `1px solid ${HAIR}`,
//   borderRadius: 9,
//   padding: "10px",
//   width: "100%",
//   boxSizing: "border-box",
//   outline: "none",
// };

// /* A plot's geometry, as a string. The layout is rebuilt only when this
//    changes, so a status change (someone books a plot) updates colours and
//    the sheet without re-framing the camera. */
// const geometryKey = (plots) =>
//   plots
//     .map((p) =>
//       [
//         p.srNo,
//         p.plotNo,
//         p.type,
//         p.title,
//         p.area,
//         p.labelPosition ? `${p.labelPosition.lat},${p.labelPosition.lng}` : "",
//         p.corners
//           .map((c) => `${c.lat.toFixed(7)},${c.lng.toFixed(7)}`)
//           .join(";"),
//       ].join("|"),
//     )
//     .join("#");

// /* ── Main screen ────────────────────────────────────────────────────────── */
// export default function MapViewerScreen({ publicView = false }) {
//   const { mapId } = useParams();
//   const { user } = useSession();
//   const viewer = publicView ? PUBLIC_USER : user;
//   const nav = useNavigate();
//   const { pathname, search, state: navState } = useLocation();
//   const toast = useToast();

//   // Status view: ON = plots coloured by sale status. The public share view
//   // never has it. The choice is remembered on this device.
//   const [showStatus, setShowStatus] = useState(() => {
//     if (publicView) return false;
//     try {
//       return localStorage.getItem(STATUS_KEY) !== "0";
//     } catch {
//       return true;
//     }
//   });
//   const hideStatus = publicView || !showStatus;

//   const [mapDoc, setMapDoc] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [selectedName, setSelectedName] = useState(null);
//   const [showShare, setShowShare] = useState(false);
//   const [vw, setVw] = useState(() => window.innerWidth);

//   const mapRef = useRef(null);
//   const fitRef = useRef(null);
//   const lastPlotsJson = useRef("");

//   /* ── data: initial load, then live updates (e.g. someone books a plot) ── */
//   useEffect(() => {
//     lastPlotsJson.current = "";
//     let off = () => {};
//     let cancelled = false;
//     const apply = (m) => {
//       const json = JSON.stringify([m.plots ?? [], m.panorama ?? null]);
//       if (json === lastPlotsJson.current) return; // nothing changed
//       lastPlotsJson.current = json;
//       setMapDoc(m);
//     };
//     getMap(mapId)
//       .then((m) => {
//         if (cancelled) return;
//         if (m) {
//           apply(m);
//           off = watchMap(mapId, apply);
//         }
//       })
//       .catch((e) => console.error("Error loading map data:", e))
//       .finally(() => !cancelled && setLoading(false));
//     return () => {
//       cancelled = true;
//       off();
//     };
//   }, [mapId]);

//   useEffect(() => {
//     const on = () => setVw(window.innerWidth);
//     window.addEventListener("resize", on);
//     return () => window.removeEventListener("resize", on);
//   }, []);

//   const plots = useMemo(
//     () =>
//       (mapDoc?.plots ?? []).map((raw) => {
//         const p = plotFromDoc(raw);
//         // the public share view never reveals sale status
//         return publicView && p.type === "plot"
//           ? { ...p, status: "Available" }
//           : p;
//       }),
//     [mapDoc, publicView],
//   );

//   /* ── the drawable plan ── */
//   const plotsRef = useRef(plots);
//   plotsRef.current = plots;
//   const geoKey = useMemo(() => geometryKey(plots), [plots]);
//   const boundaryKey = JSON.stringify(mapDoc?.layoutBoundary ?? null);
//   // eslint-disable-next-line react-hooks/exhaustive-deps
//   const layout = useMemo(
//     () => buildLayout(plotsRef.current, mapDoc ?? {}),
//     [geoKey, boundaryKey],
//   );

//   /* name → status for PlanMap, and a refresh of each feature's plot record. */
//   const status = useMemo(() => {
//     if (!layout) return {};
//     const usable = plots.filter(
//       (p) => Array.isArray(p.corners) && p.corners.length >= 3,
//     );
//     layout.features.forEach((f) => {
//       if (usable[f.i]) f.doc = usable[f.i];
//     });
//     return Object.fromEntries(layout.plots.map((f) => [f.name, f.doc.status]));
//   }, [layout, plots]);

//   const selectedPlot =
//     selectedName && layout
//       ? (layout.byName.get(selectedName)?.doc ?? null)
//       : null;

//   /* ── 360° view ── kept in the URL (?view=360) so the phone's Back button
//      closes it, and a link can open straight into it. */
//   const photos = usePanoramas();
//   const panorama = useMemo(() => panoramaFor(mapDoc, photos), [mapDoc, photos]);
//   useEffect(() => {
//     if (mapDoc && photos.length && !panorama)
//       console.info(`No 360° view: ${explainNoPhoto(mapDoc, photos)}`);
//   }, [mapDoc, photos, panorama]);
//   const showPanorama =
//     !!panorama && new URLSearchParams(search).get("view") === "360";
//   const openPanorama = () =>
//     nav(`${pathname}?view=360`, { state: { fromMap: true } });
//   const closePanorama = () =>
//     navState?.fromMap ? nav(-1) : nav(pathname, { replace: true });

//   const saveAlignment = async (fields) => {
//     try {
//       await savePanoramaAlignment(mapId, fields);
//       toast("Plots aligned");
//     } catch (e) {
//       toast(`Could not save: ${e.message}`, { error: true });
//       throw e;
//     }
//   };

//   /* ── Share ── */
//   // sharing from the 360° view opens the link there too
//   const shareUrl = `${window.location.origin}/share/${mapId}${showPanorama ? "?view=360" : ""}`;
//   const shareText = `${mapDoc?.name || "Layout"} — view the layout and plots`;
//   const copyLink = async () => {
//     try {
//       await navigator.clipboard.writeText(shareUrl);
//     } catch {
//       const t = document.createElement("textarea");
//       t.value = shareUrl;
//       document.body.appendChild(t);
//       t.select();
//       document.execCommand("copy");
//       t.remove();
//     }
//     toast("Link copied");
//   };
//   const nativeShare = () =>
//     navigator
//       .share({ title: shareText, text: shareText, url: shareUrl })
//       .catch(() => {});
//   const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;

//   /* plots per status, for the legend */
//   const statusCounts = useMemo(() => {
//     const out = {};
//     plots.forEach((p) => {
//       if (p.type !== "plot") return;
//       const raw = String(p.status ?? "").trim().toLowerCase();
//       const hit = STATUS_LEGEND.find((e) => e.keys.includes(raw));
//       const label = hit ? hit.label : "Available";
//       out[label] = (out[label] || 0) + 1;
//     });
//     return out;
//   }, [plots]);

//   /* ── actions ── */
//   const clearSelection = useCallback(() => setSelectedName(null), []);
//   const onSelect = useCallback((name) => setSelectedName(name || null), []);
//   const onReady = useCallback(() => {}, []);

//   const toggleStatus = useCallback(
//     (next) => {
//       const on = typeof next === "boolean" ? next : !showStatus;
//       setShowStatus(on);
//       try {
//         localStorage.setItem(STATUS_KEY, on ? "1" : "0");
//       } catch {
//         /* ignore */
//       }
//     },
//     [showStatus],
//   );

//   if (loading) return <CenterSpinner />;
//   if (!mapDoc) {
//     return (
//       <div className="center-fill">
//         <p>Map not found.</p>
//         {!publicView && (
//           <button className="btn btn-primary" onClick={() => nav("/")}>
//             Back
//           </button>
//         )}
//       </div>
//     );
//   }

//   return (
//     <div className="ref-map-page" data-fullscreen-root>
//       <style>{`
//         /* --mh-block = space PlanMap's Filters button leaves clear under the top bar */
//         .ref-map-page { position: fixed; inset: 0; overflow: hidden; background: #131411; font-family: ${SANS}; color: ${INK}; user-select: none; --mh-block: 74px; }
//         .ref-hud-top { position: absolute; top: 12px; left: 12px; right: 12px; z-index: 10; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; pointer-events: none; }
//         .ref-topbar { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 8px; max-width: 100%; box-sizing: border-box; background: ${CANVAS}; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
//         .ref-logo { width: 36px; height: 36px; border-radius: 8px; object-fit: contain; background: #fff; border: 1px solid #C1C8C2; display: block; flex-shrink: 0; }
//         .ref-title { font-family: 'Instrument Serif', Georgia, serif; font-size: 20px; font-weight: 400; letter-spacing: -0.2px; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: min(46vw, 320px); padding-right: 4px; }
//         .ref-divider { width: 1px; align-self: stretch; margin: 4px 0; background: ${HAIR}; flex-shrink: 0; }
//         .ref-icon-btn { width: 36px; height: 36px; border-radius: 8px; background: ${SOFT}; border: 1px solid ${HAIR}; color: ${INK}; display: grid; place-items: center; cursor: pointer; transition: border-color 150ms ease, color 150ms ease; flex-shrink: 0; }
//         .ref-icon-btn:hover { border-color: ${ACCENT}; background: #fff; color: ${ACCENT}; }
//         .ref-icon-btn:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

//         /* only for layouts with a 360° photo: the Map | 360° View switch sits beside
//            the top bar, under it on a phone, and both stay up over the 360° view */
//         .ref-hud-top.has-switch { flex-direction: row; align-items: center; gap: 10px; }
//         .ref-hud-top.is-360 { z-index: 22; }
//         .view-switch { pointer-events: auto; display: flex; flex-shrink: 0; padding: 4px; gap: 2px; background: ${CANVAS}; border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
//         .view-switch button { display: flex; align-items: center; gap: 6px; min-height: 42px; padding: 0 13px; border: 0; border-radius: 9px; background: none; color: ${MUTED}; font: 600 13px/1 ${SANS}; white-space: nowrap; cursor: pointer; }
//         .view-switch button[aria-pressed="true"] { background: ${ACCENT}; color: #fff; cursor: default; }
//         .view-switch button:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

//         .mv-status-legend { position: absolute; left: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 8; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px; width: fit-content; max-width: calc(100vw - 180px); box-sizing: border-box; background: ${PANEL}; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border: 1px solid ${HAIR}; border-radius: 10px; box-shadow: 0 10px 30px rgba(27, 28, 25, 0.16); pointer-events: none; }
//         .mv-status-item { display: flex; align-items: center; gap: 5px; flex-shrink: 0; height: 24px; padding: 0 6px 0 5px; border-radius: 7px; background: #fff; border: 1px solid ${HAIR}; }
//         .mv-status-swatch { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgba(27, 28, 25, 0.12); }
//         .mv-status-label { font: 500 11px/1 ${SANS}; color: ${INK}; white-space: nowrap; }
//         .mv-status-count { font: 600 10px/1 ${MONO}; color: ${INK}; padding: 3px 4px; border-radius: 4px; min-width: 18px; text-align: center; box-sizing: border-box; }

//         /* PlanMap's own Filters button sits just under the top bar on a desktop and
//            drops to the bottom-left above the legend on a tablet or phone. */
//         .filter-toggle-btn { position: absolute; top: var(--mh-block); left: 12px; z-index: 6; }
//         @media (max-width: 1024px) {
//           .filter-toggle-btn { top: auto; bottom: calc(58px + env(safe-area-inset-bottom, 0px)); left: 12px; }
//         }
//         @media (max-width: 768px) {
//           .ref-map-page { --mh-block: 66px; }
//           .ref-hud-top { top: 8px; left: 8px; right: 8px; gap: 6px; }
//           .ref-hud-top.has-switch { flex-direction: column; align-items: flex-start; gap: 6px; }
//           .view-switch button { min-height: 38px; }
//           .ref-logo { width: 32px; height: 32px; }
//           .ref-icon-btn { width: 34px; height: 34px; }
//           .ref-title { font-size: 14px; max-width: 52vw; min-width: 0; }
//           .filter-toggle-btn { bottom: calc(52px + env(safe-area-inset-bottom, 0px)); left: 8px; }
//           .mv-status-legend { left: 8px; right: auto; bottom: calc(8px + env(safe-area-inset-bottom, 0px)); width: fit-content; max-width: calc(100vw - 140px); flex-wrap: nowrap; overflow-x: auto; padding: 7px 10px; border-radius: 10px; gap: 8px 10px; scrollbar-width: none; -webkit-overflow-scrolling: touch; pointer-events: auto; }
//           .mv-status-legend::-webkit-scrollbar { display: none; }
//           .mv-status-item { gap: 5px; }
//         }
//       `}</style>

//       {/* ── The map: camera, plan, raised plot, zoom, compass, filters, status ── */}
//       {layout ? (
//         <PlanMap
//           layout={layout}
//           selected={selectedName}
//           onSelect={onSelect}
//           matches={null}
//           status={status}
//           mapRef={mapRef}
//           fitRef={fitRef}
//           onReady={onReady}
//           showStatus={showStatus}
//           setShowStatus={toggleStatus}
//           reserve={reserveFor(vw)}
//           share={publicView}
//         />
//       ) : (
//         <div
//           style={{
//             position: "absolute",
//             inset: 0,
//             display: "grid",
//             placeItems: "center",
//             color: "#E4E2DD",
//             fontFamily: MONO,
//             padding: 24,
//             textAlign: "center",
//           }}
//         >
//           This layout has no plots with map coordinates yet.
//         </div>
//       )}

//       {/* ── HUD: minimal top bar (logo · layout name · share) ── */}
//       <div
//         className={`ref-hud-top${panorama ? " has-switch" : ""}${showPanorama ? " is-360" : ""}`}
//       >
//         <div className="ref-topbar">
//           {!publicView && (
//             <button
//               className="ref-icon-btn"
//               onClick={() => nav(-1)}
//               title="Back"
//               aria-label="Back"
//             >
//               <ArrowLeft size={17} />
//             </button>
//           )}
//           <img className="ref-logo" src={logo} alt="Logo" />
//           <div className="ref-title" title={mapDoc?.name || "Layout Map"}>
//             {mapDoc?.name || "Layout Map"}
//           </div>
//           <div className="ref-divider" />
//           <button
//             className="ref-icon-btn"
//             title="Share layout"
//             aria-label="Share layout"
//             onClick={() => setShowShare(true)}
//           >
//             <Share2 size={16} />
//           </button>
//         </div>
//         {panorama && (
//           <ViewSwitch
//             is360={showPanorama}
//             onMap={closePanorama}
//             on360={openPanorama}
//           />
//         )}
//       </div>

//       {/* ── Status legend (bottom-left) ── */}
//       {!hideStatus && (
//         <div className="mv-status-legend">
//           {STATUS_LEGEND.map(({ label, color }) => {
//             const cnt = statusCounts[label] || 0;
//             return (
//               <div key={label} className="mv-status-item">
//                 <span className="mv-status-swatch" style={{ background: color }} />
//                 <span className="mv-status-label">{label}</span>
//                 {cnt > 0 && (
//                   <span className="mv-status-count" style={{ background: `${color}40` }}>{cnt}</span>
//                 )}
//               </div>
//             );
//           })}
//         </div>
//       )}

//       {/* ── Selected plot inspector ── */}
//       {selectedPlot && (
//         <PlotViewSheet
//           // staff keep the real status, so a quotation still shows it with the switch off
//           plot={publicView ? { ...selectedPlot, status: "" } : selectedPlot}
//           mapId={mapId}
//           mapName={mapDoc?.name ?? ""}
//           user={viewer}
//           hideStatus={hideStatus}
//           onClose={clearSelection}
//         />
//       )}

//       {/* ── 360° view ── */}
//       {showPanorama && (
//         <Suspense fallback={null}>
//           <PanoramaScreen
//             panorama={panorama}
//             layout={layout}
//             status={status}
//             showStatus={!hideStatus}
//             onToggleStatus={publicView ? undefined : toggleStatus}
//             selected={selectedName}
//             onSelect={onSelect}
//             reserve={reserveFor(vw)}
//             // onSaveAlignment={
//             //   !publicView && isAdmin(user) ? saveAlignment : undefined
//             // }
//             title={mapDoc?.name || "this layout"}
//             onClose={closePanorama}
//           />
//         </Suspense>
//       )}

//       {/* ── Share ── */}
//       {showShare && (
//         <GlassModal
//           title="Share this layout"
//           onClose={() => setShowShare(false)}
//           actions={
//             <button style={glassBtn(true)} onClick={() => setShowShare(false)}>
//               Done
//             </button>
//           }
//         >
//           <p style={{ marginTop: 0, color: MUTED, fontSize: 13 }}>
//             Anyone with this link can view the layout. No login needed.
//           </p>
//           <input
//             readOnly
//             value={shareUrl}
//             onFocus={(e) => e.target.select()}
//             style={{ ...inputStyle, userSelect: "text" }}
//           />
//           <div
//             style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}
//           >
//             <button style={glassBtn(true)} onClick={copyLink}>
//               <Copy size={15} /> Copy link
//             </button>
//             <a
//               style={{
//                 ...glassBtn(false),
//                 color: "#274E3D",
//                 borderColor: "rgba(39,78,61,.4)",
//               }}
//               href={whatsappUrl}
//               target="_blank"
//               rel="noreferrer"
//             >
//               <MessageCircle size={15} /> WhatsApp
//             </a>
//             {navigator.share && (
//               <button style={glassBtn(false)} onClick={nativeShare}>
//                 <Share2 size={15} /> More…
//               </button>
//             )}
//           </div>
//         </GlassModal>
//       )}
//     </div>
//   );
// }

// import React, {
//   Suspense,
//   lazy,
//   useCallback,
//   useEffect,
//   useMemo,
//   useRef,
//   useState,
// } from "react";
// import { useLocation, useNavigate, useParams } from "react-router-dom";
// import { ArrowLeft, Share2, Copy, MessageCircle } from "lucide-react";
// import { useSession } from "../context/SessionContext";
// import { getMap, savePanoramaAlignment, watchMap } from "../services/mapService";
// import { plotFromDoc } from "../models/plot";
// import { CenterSpinner } from "../components/Common";
// import { useToast } from "../components/Toast";
// import { isAdmin } from "../models/user";
// import PlotViewSheet from "./PlotDetails";
// import PlanMap from "../components/plan/PlanMap";
// import { buildLayout } from "../lib/buildLayout";
// import { explainNoPhoto, panoramaFor } from "../lib/panorama";
// import { usePanoramas } from "../hooks/usePanoramas";
// import ViewSwitch from "../components/panorama/ViewSwitch";
// import { STATUS_LEGEND } from "../utils/plotHelpers";
// // Downloaded only when someone opens the 360° view.
// const PanoramaScreen = lazy(
//   () => import("../components/panorama/PanoramaScreen"),
// );
// // logo.jpg lives in the /public folder, so it is served from the site root
// const logo = `${import.meta.env.BASE_URL}logo.png`;

// /* ── Screen chrome ── */
// const CANVAS = "rgba(251, 249, 244, 0.94)";
// const PANEL = "rgba(251, 249, 244, 0.92)";
// const HAIR = "#C1C8C2";
// const ACCENT = "#012D1D";
// const GRAD = "#012D1D";
// const SOFT = "#F5F3EE";
// const MUTED = "#414844";
// const INK = "#1B1C19";
// const SANS = "'Instrument Sans', -apple-system, 'Segoe UI', sans-serif";
// const MONO =
//   "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, monospace";

// const PUBLIC_USER = { uid: "public", name: "Visitor", role: "guest" };
// const STATUS_KEY = "mv_show_status";

// /* Plot sheet: a 390px card bottom-right on desktop, a compact bar on a phone
//    (≤ 640px). PlanMap frames the picked plot clear of whichever it is. */
// const reserveFor = (vw) => (vw > 640 ? { right: 416 } : { bottom: 96 });

// const sectionLabel = {
//   fontSize: 11,
//   fontWeight: 600,
//   letterSpacing: "0.08em",
//   textTransform: "uppercase",
//   color: MUTED,
// };

// function GlassModal({ title, onClose, children, actions }) {
//   return (
//     <div
//       onClick={onClose}
//       style={{
//         position: "fixed",
//         inset: 0,
//         zIndex: 50,
//         background: "rgba(0,0,0,0.55)",
//         display: "grid",
//         placeItems: "center",
//         padding: 16,
//       }}
//     >
//       <div
//         onClick={(e) => e.stopPropagation()}
//         style={{
//           width: 380,
//           maxWidth: "100%",
//           background: CANVAS,
//           backdropFilter: "blur(18px)",
//           WebkitBackdropFilter: "blur(18px)",
//           border: `1px solid ${HAIR}`,
//           borderRadius: 16,
//           boxShadow: "0 24px 60px rgba(0,0,0,.45)",
//           color: INK,
//           fontFamily: SANS,
//           padding: 18,
//         }}
//       >
//         <div
//           style={{
//             ...sectionLabel,
//             color: ACCENT,
//             fontSize: 13,
//             marginBottom: 12,
//           }}
//         >
//           {title}
//         </div>
//         {children}
//         {actions && (
//           <div
//             style={{
//               display: "flex",
//               justifyContent: "flex-end",
//               gap: 8,
//               marginTop: 16,
//             }}
//           >
//             {actions}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// const glassBtn = (primary) => ({
//   font: `600 13px/1 ${SANS}`,
//   color: primary ? "#FFFFFF" : INK,
//   background: primary ? GRAD : "transparent",
//   border: `1px solid ${primary ? ACCENT : HAIR}`,
//   borderRadius: 12,
//   padding: "11px 16px",
//   cursor: "pointer",
//   display: "inline-flex",
//   alignItems: "center",
//   gap: 8,
//   textDecoration: "none",
// });

// const inputStyle = {
//   font: `400 13px/1 ${MONO}`,
//   color: INK,
//   background: SOFT,
//   border: `1px solid ${HAIR}`,
//   borderRadius: 9,
//   padding: "10px",
//   width: "100%",
//   boxSizing: "border-box",
//   outline: "none",
// };

// /* A plot's geometry, as a string. The layout is rebuilt only when this
//    changes, so a status change (someone books a plot) updates colours and
//    the sheet without re-framing the camera. */
// const geometryKey = (plots) =>
//   plots
//     .map((p) =>
//       [
//         p.srNo,
//         p.plotNo,
//         p.type,
//         p.title,
//         p.area,
//         p.labelPosition ? `${p.labelPosition.lat},${p.labelPosition.lng}` : "",
//         p.corners
//           .map((c) => `${c.lat.toFixed(7)},${c.lng.toFixed(7)}`)
//           .join(";"),
//       ].join("|"),
//     )
//     .join("#");

// /* ── Main screen ────────────────────────────────────────────────────────── */
// export default function MapViewerScreen({ publicView = false }) {
//   const { mapId } = useParams();
//   const { user } = useSession();
//   const viewer = publicView ? PUBLIC_USER : user;
//   const nav = useNavigate();
//   const { pathname, search, state: navState } = useLocation();
//   const toast = useToast();

//   // Status view: ON = plots coloured by sale status. The public share view
//   // never has it. The choice is remembered on this device.
//   const [showStatus, setShowStatus] = useState(() => {
//     if (publicView) return false;
//     try {
//       return localStorage.getItem(STATUS_KEY) !== "0";
//     } catch {
//       return true;
//     }
//   });
//   const hideStatus = publicView || !showStatus;

//   const [mapDoc, setMapDoc] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [selectedName, setSelectedName] = useState(null);
//   const [showShare, setShowShare] = useState(false);
//   const [vw, setVw] = useState(() => window.innerWidth);

//   const mapRef = useRef(null);
//   const fitRef = useRef(null);
//   const lastPlotsJson = useRef("");

//   /* ── data: initial load, then live updates (e.g. someone books a plot) ── */
//   useEffect(() => {
//     lastPlotsJson.current = "";
//     let off = () => {};
//     let cancelled = false;
//     const apply = (m) => {
//       const json = JSON.stringify([m.plots ?? [], m.panorama ?? null]);
//       if (json === lastPlotsJson.current) return; // nothing changed
//       lastPlotsJson.current = json;
//       setMapDoc(m);
//     };
//     getMap(mapId)
//       .then((m) => {
//         if (cancelled) return;
//         if (m) {
//           apply(m);
//           off = watchMap(mapId, apply);
//         }
//       })
//       .catch((e) => console.error("Error loading map data:", e))
//       .finally(() => !cancelled && setLoading(false));
//     return () => {
//       cancelled = true;
//       off();
//     };
//   }, [mapId]);

//   useEffect(() => {
//     const on = () => setVw(window.innerWidth);
//     window.addEventListener("resize", on);
//     return () => window.removeEventListener("resize", on);
//   }, []);

//   const plots = useMemo(
//     () =>
//       (mapDoc?.plots ?? []).map((raw) => {
//         const p = plotFromDoc(raw);
//         // the public share view never reveals sale status
//         return publicView && p.type === "plot"
//           ? { ...p, status: "Available" }
//           : p;
//       }),
//     [mapDoc, publicView],
//   );

//   /* ── the drawable plan ── */
//   const plotsRef = useRef(plots);
//   plotsRef.current = plots;
//   const geoKey = useMemo(() => geometryKey(plots), [plots]);
//   const boundaryKey = JSON.stringify(mapDoc?.layoutBoundary ?? null);
//   // eslint-disable-next-line react-hooks/exhaustive-deps
//   const layout = useMemo(
//     () => buildLayout(plotsRef.current, mapDoc ?? {}),
//     [geoKey, boundaryKey],
//   );

//   /* name → status for PlanMap, and a refresh of each feature's plot record. */
//   const status = useMemo(() => {
//     if (!layout) return {};
//     const usable = plots.filter(
//       (p) => Array.isArray(p.corners) && p.corners.length >= 3,
//     );
//     layout.features.forEach((f) => {
//       if (usable[f.i]) f.doc = usable[f.i];
//     });
//     return Object.fromEntries(layout.plots.map((f) => [f.name, f.doc.status]));
//   }, [layout, plots]);

//   const selectedPlot =
//     selectedName && layout
//       ? (layout.byName.get(selectedName)?.doc ?? null)
//       : null;

//   /* ── 360° view ── kept in the URL (?view=360) so the phone's Back button
//      closes it, and a link can open straight into it. */
//   const photos = usePanoramas();
//   const panorama = useMemo(() => panoramaFor(mapDoc, photos), [mapDoc, photos]);
//   useEffect(() => {
//     if (mapDoc && photos.length && !panorama)
//       console.info(`No 360° view: ${explainNoPhoto(mapDoc, photos)}`);
//   }, [mapDoc, photos, panorama]);
//   const showPanorama =
//     !!panorama && new URLSearchParams(search).get("view") === "360";
//   const openPanorama = () =>
//     nav(`${pathname}?view=360`, { state: { fromMap: true } });
//   const closePanorama = () =>
//     navState?.fromMap ? nav(-1) : nav(pathname, { replace: true });

//   const saveAlignment = async (fields) => {
//     try {
//       await savePanoramaAlignment(mapId, fields);
//       toast("Plots aligned");
//     } catch (e) {
//       toast(`Could not save: ${e.message}`, { error: true });
//       throw e;
//     }
//   };

//   /* ── Share ── */
//   // sharing from the 360° view opens the link there too
//   const shareUrl = `${window.location.origin}/share/${mapId}${showPanorama ? "?view=360" : ""}`;
//   const shareText = `${mapDoc?.name || "Layout"} — view the layout and plots`;
//   const copyLink = async () => {
//     try {
//       await navigator.clipboard.writeText(shareUrl);
//     } catch {
//       const t = document.createElement("textarea");
//       t.value = shareUrl;
//       document.body.appendChild(t);
//       t.select();
//       document.execCommand("copy");
//       t.remove();
//     }
//     toast("Link copied");
//   };
//   const nativeShare = () =>
//     navigator
//       .share({ title: shareText, text: shareText, url: shareUrl })
//       .catch(() => {});
//   const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;

//   /* plots per status, for the legend */
//   const statusCounts = useMemo(() => {
//     const out = {};
//     plots.forEach((p) => {
//       if (p.type !== "plot") return;
//       const raw = String(p.status ?? "").trim().toLowerCase();
//       const hit = STATUS_LEGEND.find((e) => e.keys.includes(raw));
//       const label = hit ? hit.label : "Available";
//       out[label] = (out[label] || 0) + 1;
//     });
//     return out;
//   }, [plots]);

//   /* ── actions ── */
//   const clearSelection = useCallback(() => setSelectedName(null), []);
//   const onSelect = useCallback((name) => setSelectedName(name || null), []);
//   const onReady = useCallback(() => {}, []);

//   const toggleStatus = useCallback(
//     (next) => {
//       const on = typeof next === "boolean" ? next : !showStatus;
//       setShowStatus(on);
//       try {
//         localStorage.setItem(STATUS_KEY, on ? "1" : "0");
//       } catch {
//         /* ignore */
//       }
//     },
//     [showStatus],
//   );

//   if (loading) return <CenterSpinner />;
//   if (!mapDoc) {
//     return (
//       <div className="center-fill">
//         <p>Map not found.</p>
//         {!publicView && (
//           <button className="btn btn-primary" onClick={() => nav("/")}>
//             Back
//           </button>
//         )}
//       </div>
//     );
//   }

//   return (
//     <div className="ref-map-page" data-fullscreen-root>
//       <style>{`
//         /* --mh-block = space PlanMap's Filters button leaves clear under the top bar */
//         .ref-map-page { position: fixed; inset: 0; overflow: hidden; background: #131411; font-family: ${SANS}; color: ${INK}; user-select: none; --mh-block: 74px; }
//         .ref-hud-top { position: absolute; top: 12px; left: 12px; right: 12px; z-index: 10; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; pointer-events: none; }
//         .ref-topbar { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 8px; max-width: 100%; box-sizing: border-box; background: ${CANVAS}; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
//         .ref-logo { width: 36px; height: 36px; border-radius: 8px; object-fit: contain; background: #fff; border: 1px solid #C1C8C2; display: block; flex-shrink: 0; }
//         .ref-title { font-family: 'Instrument Serif', Georgia, serif; font-size: 20px; font-weight: 400; letter-spacing: -0.2px; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: min(46vw, 320px); padding-right: 4px; }
//         .ref-divider { width: 1px; align-self: stretch; margin: 4px 0; background: ${HAIR}; flex-shrink: 0; }
//         .ref-icon-btn { width: 36px; height: 36px; border-radius: 8px; background: ${SOFT}; border: 1px solid ${HAIR}; color: ${INK}; display: grid; place-items: center; cursor: pointer; transition: border-color 150ms ease, color 150ms ease; flex-shrink: 0; }
//         .ref-icon-btn:hover { border-color: ${ACCENT}; background: #fff; color: ${ACCENT}; }
//         .ref-icon-btn:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

//         /* only for layouts with a 360° photo: the Map | 360° View switch sits beside
//            the top bar, under it on a phone, and both stay up over the 360° view */
//         .ref-hud-top.has-switch { flex-direction: row; align-items: center; gap: 10px; }
//         .ref-hud-top.is-360 { z-index: 22; }
//         .view-switch { pointer-events: auto; display: flex; flex-shrink: 0; padding: 4px; gap: 2px; background: ${CANVAS}; border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
//         .view-switch button { display: flex; align-items: center; gap: 6px; min-height: 42px; padding: 0 13px; border: 0; border-radius: 9px; background: none; color: ${MUTED}; font: 600 13px/1 ${SANS}; white-space: nowrap; cursor: pointer; }
//         .view-switch button[aria-pressed="true"] { background: ${ACCENT}; color: #fff; cursor: default; }
//         .view-switch button:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

//         .mv-status-legend { position: absolute; left: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 8; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px; width: fit-content; max-width: calc(100vw - 180px); box-sizing: border-box; background: ${PANEL}; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border: 1px solid ${HAIR}; border-radius: 10px; box-shadow: 0 10px 30px rgba(27, 28, 25, 0.16); pointer-events: none; }
//         .mv-status-item { display: flex; align-items: center; gap: 5px; flex-shrink: 0; height: 24px; padding: 0 6px 0 5px; border-radius: 7px; background: #fff; border: 1px solid ${HAIR}; }
//         .mv-status-swatch { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgba(27, 28, 25, 0.12); }
//         .mv-status-label { font: 500 11px/1 ${SANS}; color: ${INK}; white-space: nowrap; }
//         .mv-status-count { font: 600 10px/1 ${MONO}; color: ${INK}; padding: 3px 4px; border-radius: 4px; min-width: 18px; text-align: center; box-sizing: border-box; }

//         /* PlanMap's own Filters button sits just under the top bar on a desktop and
//            drops to the bottom-left above the legend on a tablet or phone. */
//         .filter-toggle-btn { position: absolute; top: var(--mh-block); left: 12px; z-index: 6; }
//         @media (max-width: 1024px) {
//           .filter-toggle-btn { top: auto; bottom: calc(58px + env(safe-area-inset-bottom, 0px)); left: 12px; }
//         }
//         @media (max-width: 768px) {
//           .ref-map-page { --mh-block: 66px; }
//           .ref-hud-top { top: 8px; left: 8px; right: 8px; gap: 6px; }
//           .ref-hud-top.has-switch { flex-direction: column; align-items: flex-start; gap: 6px; }
//           .view-switch button { min-height: 38px; }
//           .ref-logo { width: 32px; height: 32px; }
//           .ref-icon-btn { width: 34px; height: 34px; }
//           .ref-title { font-size: 14px; max-width: 52vw; min-width: 0; }
//           .filter-toggle-btn { bottom: calc(52px + env(safe-area-inset-bottom, 0px)); left: 8px; }
//           .mv-status-legend { left: 8px; right: auto; bottom: calc(8px + env(safe-area-inset-bottom, 0px)); width: fit-content; max-width: calc(100vw - 140px); flex-wrap: nowrap; overflow-x: auto; padding: 7px 10px; border-radius: 10px; gap: 8px 10px; scrollbar-width: none; -webkit-overflow-scrolling: touch; pointer-events: auto; }
//           .mv-status-legend::-webkit-scrollbar { display: none; }
//           .mv-status-item { gap: 5px; }
//         }
//       `}</style>

//       {/* ── The map: camera, plan, raised plot, zoom, compass, filters, status ── */}
//       {layout ? (
//         <PlanMap
//           layout={layout}
//           selected={selectedName}
//           onSelect={onSelect}
//           matches={null}
//           status={status}
//           mapRef={mapRef}
//           fitRef={fitRef}
//           onReady={onReady}
//           showStatus={showStatus}
//           setShowStatus={toggleStatus}
//           reserve={reserveFor(vw)}
//           share={publicView}
//         />
//       ) : (
//         <div
//           style={{
//             position: "absolute",
//             inset: 0,
//             display: "grid",
//             placeItems: "center",
//             color: "#E4E2DD",
//             fontFamily: MONO,
//             padding: 24,
//             textAlign: "center",
//           }}
//         >
//           This layout has no plots with map coordinates yet.
//         </div>
//       )}

//       {/* ── HUD: minimal top bar (logo · layout name · share) ── */}
//       <div
//         className={`ref-hud-top${panorama ? " has-switch" : ""}${showPanorama ? " is-360" : ""}`}
//       >
//         <div className="ref-topbar">
//           {!publicView && (
//             <button
//               className="ref-icon-btn"
//               onClick={() => nav(-1)}
//               title="Back"
//               aria-label="Back"
//             >
//               <ArrowLeft size={17} />
//             </button>
//           )}
//           <img className="ref-logo" src={logo} alt="Logo" />
//           <div className="ref-title" title={mapDoc?.name || "Layout Map"}>
//             {mapDoc?.name || "Layout Map"}
//           </div>
//           <div className="ref-divider" />
//           <button
//             className="ref-icon-btn"
//             title="Share layout"
//             aria-label="Share layout"
//             onClick={() => setShowShare(true)}
//           >
//             <Share2 size={16} />
//           </button>
//         </div>
//         {panorama && (
//           <ViewSwitch
//             is360={showPanorama}
//             onMap={closePanorama}
//             on360={openPanorama}
//           />
//         )}
//       </div>

//       {/* ── Status legend (bottom-left) ── */}
//       {!hideStatus && (
//         <div className="mv-status-legend">
//           {STATUS_LEGEND.map(({ label, color }) => {
//             const cnt = statusCounts[label] || 0;
//             return (
//               <div key={label} className="mv-status-item">
//                 <span
//                   className="mv-status-swatch"
//                   style={color ? { background: color } : { background: "#fff", border: `1px solid ${HAIR}` }}
//                 />
//                 <span className="mv-status-label">{label}</span>
//                 {cnt > 0 && (
//                   <span className="mv-status-count" style={{ background: `${color}40` }}>{cnt}</span>
//                 )}
//               </div>
//             );
//           })}
//         </div>
//       )}

//       {/* ── Selected plot inspector ── */}
//       {selectedPlot && (
//         <PlotViewSheet
//           // staff keep the real status, so a quotation still shows it with the switch off
//           plot={publicView ? { ...selectedPlot, status: "" } : selectedPlot}
//           mapId={mapId}
//           mapName={mapDoc?.name ?? ""}
//           user={viewer}
//           hideStatus={hideStatus}
//           onClose={clearSelection}
//         />
//       )}

//       {/* ── 360° view ── */}
//       {showPanorama && (
//         <Suspense fallback={null}>
//           <PanoramaScreen
//             panorama={panorama}
//             layout={layout}
//             status={status}
//             showStatus={!hideStatus}
//             onToggleStatus={publicView ? undefined : toggleStatus}
//             selected={selectedName}
//             onSelect={onSelect}
//             reserve={reserveFor(vw)}
//             // onSaveAlignment={
//             //   !publicView && isAdmin(user) ? saveAlignment : undefined
//             // }
//             title={mapDoc?.name || "this layout"}
//             onClose={closePanorama}
//           />
//         </Suspense>
//       )}

//       {/* ── Share ── */}
//       {showShare && (
//         <GlassModal
//           title="Share this layout"
//           onClose={() => setShowShare(false)}
//           actions={
//             <button style={glassBtn(true)} onClick={() => setShowShare(false)}>
//               Done
//             </button>
//           }
//         >
//           <p style={{ marginTop: 0, color: MUTED, fontSize: 13 }}>
//             Anyone with this link can view the layout. No login needed.
//           </p>
//           <input
//             readOnly
//             value={shareUrl}
//             onFocus={(e) => e.target.select()}
//             style={{ ...inputStyle, userSelect: "text" }}
//           />
//           <div
//             style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}
//           >
//             <button style={glassBtn(true)} onClick={copyLink}>
//               <Copy size={15} /> Copy link
//             </button>
//             <a
//               style={{
//                 ...glassBtn(false),
//                 color: "#274E3D",
//                 borderColor: "rgba(39,78,61,.4)",
//               }}
//               href={whatsappUrl}
//               target="_blank"
//               rel="noreferrer"
//             >
//               <MessageCircle size={15} /> WhatsApp
//             </a>
//             {navigator.share && (
//               <button style={glassBtn(false)} onClick={nativeShare}>
//                 <Share2 size={15} /> More…
//               </button>
//             )}
//           </div>
//         </GlassModal>
//       )}
//     </div>
//   );
// }

// import React, {
//   Suspense,
//   lazy,
//   useCallback,
//   useEffect,
//   useMemo,
//   useRef,
//   useState,
// } from "react";
// import { useLocation, useNavigate, useParams } from "react-router-dom";
// import { ArrowLeft, Share2, Copy, MessageCircle } from "lucide-react";
// import { useSession } from "../context/SessionContext";
// import {
//   getMap,
//   savePanoramaAlignment,
//   watchMap,
// } from "../services/mapService";
// import { plotFromDoc } from "../models/plot";
// import { CenterSpinner } from "../components/Common";
// import { useToast } from "../components/Toast";
// import { isAdmin } from "../models/user";
// import PlotViewSheet from "./PlotDetails";
// import PlanMap from "../components/plan/PlanMap";
// import { buildLayout } from "../lib/buildLayout";
// import { explainNoPhoto, panoramaFor } from "../lib/panorama";
// import { usePanoramas } from "../hooks/usePanoramas";
// import ViewSwitch from "../components/panorama/ViewSwitch";
// import { STATUS_LEGEND, isAmenityPlot } from "../utils/plotHelpers";
// // Downloaded only when someone opens the 360° view.
// const PanoramaScreen = lazy(
//   () => import("../components/panorama/PanoramaScreen"),
// );
// // logo.jpg lives in the /public folder, so it is served from the site root
// const logo = `${import.meta.env.BASE_URL}logo.png`;

// /* ── Screen chrome ── */
// const CANVAS = "rgba(251, 249, 244, 0.94)";
// const PANEL = "rgba(251, 249, 244, 0.92)";
// const HAIR = "#C1C8C2";
// const ACCENT = "#012D1D";
// const GRAD = "#012D1D";
// const SOFT = "#F5F3EE";
// const MUTED = "#414844";
// const INK = "#1B1C19";
// const SANS = "'Instrument Sans', -apple-system, 'Segoe UI', sans-serif";
// const MONO =
//   "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, monospace";

// const PUBLIC_USER = { uid: "public", name: "Visitor", role: "guest" };
// const STATUS_KEY = "mv_show_status";

// /* Plot sheet: a 390px card bottom-right on desktop, a compact bar on a phone
//    (≤ 640px). PlanMap frames the picked plot clear of whichever it is. */
// const reserveFor = (vw) => (vw > 640 ? { right: 416 } : { bottom: 96 });

// const sectionLabel = {
//   fontSize: 11,
//   fontWeight: 600,
//   letterSpacing: "0.08em",
//   textTransform: "uppercase",
//   color: MUTED,
// };

// function GlassModal({ title, onClose, children, actions }) {
//   return (
//     <div
//       onClick={onClose}
//       style={{
//         position: "fixed",
//         inset: 0,
//         zIndex: 50,
//         background: "rgba(0,0,0,0.55)",
//         display: "grid",
//         placeItems: "center",
//         padding: 16,
//       }}
//     >
//       <div
//         onClick={(e) => e.stopPropagation()}
//         style={{
//           width: 380,
//           maxWidth: "100%",
//           background: CANVAS,
//           backdropFilter: "blur(18px)",
//           WebkitBackdropFilter: "blur(18px)",
//           border: `1px solid ${HAIR}`,
//           borderRadius: 16,
//           boxShadow: "0 24px 60px rgba(0,0,0,.45)",
//           color: INK,
//           fontFamily: SANS,
//           padding: 18,
//         }}
//       >
//         <div
//           style={{
//             ...sectionLabel,
//             color: ACCENT,
//             fontSize: 13,
//             marginBottom: 12,
//           }}
//         >
//           {title}
//         </div>
//         {children}
//         {actions && (
//           <div
//             style={{
//               display: "flex",
//               justifyContent: "flex-end",
//               gap: 8,
//               marginTop: 16,
//             }}
//           >
//             {actions}
//           </div>
//         )}
//       </div>
//     </div>
//   );
// }

// const glassBtn = (primary) => ({
//   font: `600 13px/1 ${SANS}`,
//   color: primary ? "#FFFFFF" : INK,
//   background: primary ? GRAD : "transparent",
//   border: `1px solid ${primary ? ACCENT : HAIR}`,
//   borderRadius: 12,
//   padding: "11px 16px",
//   cursor: "pointer",
//   display: "inline-flex",
//   alignItems: "center",
//   gap: 8,
//   textDecoration: "none",
// });

// const inputStyle = {
//   font: `400 13px/1 ${MONO}`,
//   color: INK,
//   background: SOFT,
//   border: `1px solid ${HAIR}`,
//   borderRadius: 9,
//   padding: "10px",
//   width: "100%",
//   boxSizing: "border-box",
//   outline: "none",
// };

// /* A plot's geometry, as a string. The layout is rebuilt only when this
//    changes, so a status change (someone books a plot) updates colours and
//    the sheet without re-framing the camera. */
// const geometryKey = (plots) =>
//   plots
//     .map((p) =>
//       [
//         p.srNo,
//         p.plotNo,
//         p.type,
//         p.title,
//         p.area,
//         p.labelPosition ? `${p.labelPosition.lat},${p.labelPosition.lng}` : "",
//         p.corners
//           .map((c) => `${c.lat.toFixed(7)},${c.lng.toFixed(7)}`)
//           .join(";"),
//       ].join("|"),
//     )
//     .join("#");

// /* ── Main screen ────────────────────────────────────────────────────────── */
// export default function MapViewerScreen({ publicView = false }) {
//   const { mapId } = useParams();
//   const { user } = useSession();
//   const viewer = publicView ? PUBLIC_USER : user;
//   const nav = useNavigate();
//   const { pathname, search, state: navState } = useLocation();
//   const toast = useToast();

//   // Status view: ON = plots coloured by sale status. The public share view
//   // never has it. The choice is remembered on this device.
//   const [showStatus, setShowStatus] = useState(() => {
//     if (publicView) return false;
//     try {
//       return localStorage.getItem(STATUS_KEY) !== "0";
//     } catch {
//       return true;
//     }
//   });
//   const hideStatus = publicView || !showStatus;

//   const [mapDoc, setMapDoc] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [selectedName, setSelectedName] = useState(null);
//   const [showShare, setShowShare] = useState(false);
//   const [vw, setVw] = useState(() => window.innerWidth);

//   const mapRef = useRef(null);
//   const fitRef = useRef(null);
//   const lastPlotsJson = useRef("");

//   /* ── data: initial load, then live updates (e.g. someone books a plot) ── */
//   useEffect(() => {
//     lastPlotsJson.current = "";
//     let off = () => {};
//     let cancelled = false;
//     const apply = (m) => {
//       const json = JSON.stringify([m.plots ?? [], m.panorama ?? null]);
//       if (json === lastPlotsJson.current) return; // nothing changed
//       lastPlotsJson.current = json;
//       setMapDoc(m);
//     };
//     getMap(mapId)
//       .then((m) => {
//         if (cancelled) return;
//         if (m) {
//           apply(m);
//           off = watchMap(mapId, apply);
//         }
//       })
//       .catch((e) => console.error("Error loading map data:", e))
//       .finally(() => !cancelled && setLoading(false));
//     return () => {
//       cancelled = true;
//       off();
//     };
//   }, [mapId]);

//   useEffect(() => {
//     const on = () => setVw(window.innerWidth);
//     window.addEventListener("resize", on);
//     return () => window.removeEventListener("resize", on);
//   }, []);

//   const plots = useMemo(
//     () =>
//       (mapDoc?.plots ?? []).map((raw) => {
//         const p = plotFromDoc(raw);
//         // the public share view never reveals sale status
//         return publicView && p.type === "plot"
//           ? { ...p, status: "Available" }
//           : p;
//       }),
//     [mapDoc, publicView],
//   );

//   /* ── the drawable plan ── */
//   const plotsRef = useRef(plots);
//   plotsRef.current = plots;
//   const geoKey = useMemo(() => geometryKey(plots), [plots]);
//   const boundaryKey = JSON.stringify(mapDoc?.layoutBoundary ?? null);
//   // eslint-disable-next-line react-hooks/exhaustive-deps
//   const layout = useMemo(
//     () => buildLayout(plotsRef.current, mapDoc ?? {}),
//     [geoKey, boundaryKey],
//   );

//   /* name → status for PlanMap, and a refresh of each feature's plot record. */
//   const status = useMemo(() => {
//     if (!layout) return {};
//     const usable = plots.filter(
//       (p) => Array.isArray(p.corners) && p.corners.length >= 3,
//     );
//     layout.features.forEach((f) => {
//       if (usable[f.i]) f.doc = usable[f.i];
//     });
//     return Object.fromEntries(layout.plots.map((f) => [f.name, f.doc.status]));
//   }, [layout, plots]);

//   const selectedPlot =
//     selectedName && layout
//       ? (layout.byName.get(selectedName)?.doc ?? null)
//       : null;

//   /* ── 360° view ── kept in the URL (?view=360) so the phone's Back button
//      closes it, and a link can open straight into it. */
//   const photos = usePanoramas();
//   const panorama = useMemo(() => panoramaFor(mapDoc, photos), [mapDoc, photos]);
//   useEffect(() => {
//     if (mapDoc && photos.length && !panorama)
//       console.info(`No 360° view: ${explainNoPhoto(mapDoc, photos)}`);
//   }, [mapDoc, photos, panorama]);
//   const showPanorama =
//     !!panorama && new URLSearchParams(search).get("view") === "360";
//   const openPanorama = () =>
//     nav(`${pathname}?view=360`, { state: { fromMap: true } });
//   const closePanorama = () =>
//     navState?.fromMap ? nav(-1) : nav(pathname, { replace: true });

//   const saveAlignment = async (fields) => {
//     try {
//       await savePanoramaAlignment(mapId, fields);
//       toast("Plots aligned");
//     } catch (e) {
//       toast(`Could not save: ${e.message}`, { error: true });
//       throw e;
//     }
//   };

//   /* ── Share ── */
//   // sharing from the 360° view opens the link there too
//   const shareUrl = `${window.location.origin}/share/${mapId}${showPanorama ? "?view=360" : ""}`;
//   const shareText = `${mapDoc?.name || "Layout"} — view the layout and plots`;
//   const copyLink = async () => {
//     try {
//       await navigator.clipboard.writeText(shareUrl);
//     } catch {
//       const t = document.createElement("textarea");
//       t.value = shareUrl;
//       document.body.appendChild(t);
//       t.select();
//       document.execCommand("copy");
//       t.remove();
//     }
//     toast("Link copied");
//   };
//   const nativeShare = () =>
//     navigator
//       .share({ title: shareText, text: shareText, url: shareUrl })
//       .catch(() => {});
//   const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;

//   /* plots per status, for the legend */
//   const statusCounts = useMemo(() => {
//     const out = {};
//     plots.forEach((p) => {
//       if (p.type !== "plot" && !isAmenityPlot(p)) return;
//       const raw = String(p.status ?? "")
//         .trim()
//         .toLowerCase();
//       const hit = STATUS_LEGEND.find((e) => e.keys.includes(raw));
//       const label = hit ? hit.label : "Available";
//       out[label] = (out[label] || 0) + 1;
//     });
//     return out;
//   }, [plots]);

//   /* ── actions ── */
//   const clearSelection = useCallback(() => setSelectedName(null), []);
//   const onSelect = useCallback((name) => setSelectedName(name || null), []);
//   const onReady = useCallback(() => {}, []);

//   const toggleStatus = useCallback(
//     (next) => {
//       const on = typeof next === "boolean" ? next : !showStatus;
//       setShowStatus(on);
//       try {
//         localStorage.setItem(STATUS_KEY, on ? "1" : "0");
//       } catch {
//         /* ignore */
//       }
//     },
//     [showStatus],
//   );

//   if (loading) return <CenterSpinner />;
//   if (!mapDoc) {
//     return (
//       <div className="center-fill">
//         <p>Map not found.</p>
//         {!publicView && (
//           <button className="btn btn-primary" onClick={() => nav("/")}>
//             Back
//           </button>
//         )}
//       </div>
//     );
//   }

//   return (
//     <div className="ref-map-page" data-fullscreen-root>
//       <style>{`
//         /* --mh-block = space PlanMap's Filters button leaves clear under the top bar */
//         .ref-map-page { position: fixed; inset: 0; overflow: hidden; background: #131411; font-family: ${SANS}; color: ${INK}; user-select: none; --mh-block: 74px; }
//         .ref-hud-top { position: absolute; top: 12px; left: 12px; right: 12px; z-index: 10; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; pointer-events: none; }
//         .ref-topbar { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 8px; max-width: 100%; box-sizing: border-box; background: ${CANVAS}; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
//         .ref-logo { width: 36px; height: 36px; border-radius: 8px; object-fit: contain; background: #fff; border: 1px solid #C1C8C2; display: block; flex-shrink: 0; }
//         .ref-title { font-family: 'Instrument Serif', Georgia, serif; font-size: 20px; font-weight: 400; letter-spacing: -0.2px; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: min(46vw, 320px); padding-right: 4px; }
//         .ref-divider { width: 1px; align-self: stretch; margin: 4px 0; background: ${HAIR}; flex-shrink: 0; }
//         .ref-icon-btn { width: 36px; height: 36px; border-radius: 8px; background: ${SOFT}; border: 1px solid ${HAIR}; color: ${INK}; display: grid; place-items: center; cursor: pointer; transition: border-color 150ms ease, color 150ms ease; flex-shrink: 0; }
//         .ref-icon-btn:hover { border-color: ${ACCENT}; background: #fff; color: ${ACCENT}; }
//         .ref-icon-btn:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

//         /* only for layouts with a 360° photo: the Map | 360° View switch sits beside
//            the top bar, under it on a phone, and both stay up over the 360° view */
//         .ref-hud-top.has-switch { flex-direction: row; align-items: center; gap: 10px; }
//         .ref-hud-top.is-360 { z-index: 22; }
//         .view-switch { pointer-events: auto; display: flex; flex-shrink: 0; padding: 4px; gap: 2px; background: ${CANVAS}; border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
//         .view-switch button { display: flex; align-items: center; gap: 6px; min-height: 42px; padding: 0 13px; border: 0; border-radius: 9px; background: none; color: ${MUTED}; font: 600 13px/1 ${SANS}; white-space: nowrap; cursor: pointer; }
//         .view-switch button[aria-pressed="true"] { background: ${ACCENT}; color: #fff; cursor: default; }
//         .view-switch button:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

//         .mv-status-legend { position: absolute; left: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 8; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px; width: fit-content; max-width: calc(100vw - 180px); box-sizing: border-box; background: ${PANEL}; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border: 1px solid ${HAIR}; border-radius: 10px; box-shadow: 0 10px 30px rgba(27, 28, 25, 0.16); pointer-events: none; }
//         .mv-status-item { display: flex; align-items: center; gap: 5px; flex-shrink: 0; height: 24px; padding: 0 6px 0 5px; border-radius: 7px; background: #fff; border: 1px solid ${HAIR}; }
//         .mv-status-swatch { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgba(27, 28, 25, 0.12); }
//         .mv-status-label { font: 500 11px/1 ${SANS}; color: ${INK}; white-space: nowrap; }
//         .mv-status-count { font: 600 10px/1 ${MONO}; color: ${INK}; padding: 3px 4px; border-radius: 4px; min-width: 18px; text-align: center; box-sizing: border-box; }

//         /* PlanMap's own Filters button sits just under the top bar on a desktop and
//            drops to the bottom-left above the legend on a tablet or phone. */
//         .filter-toggle-btn { position: absolute; top: var(--mh-block); left: 12px; z-index: 6; }
//         @media (max-width: 1024px) {
//           .filter-toggle-btn { top: auto; bottom: calc(58px + env(safe-area-inset-bottom, 0px)); left: 12px; }
//         }
//         @media (max-width: 768px) {
//           .ref-map-page { --mh-block: 66px; }
//           .ref-hud-top { top: 8px; left: 8px; right: 8px; gap: 6px; }
//           .ref-hud-top.has-switch { flex-direction: column; align-items: flex-start; gap: 6px; }
//           .view-switch button { min-height: 38px; }
//           .ref-logo { width: 32px; height: 32px; }
//           .ref-icon-btn { width: 34px; height: 34px; }
//           .ref-title { font-size: 14px; max-width: 52vw; min-width: 0; }
//           .filter-toggle-btn { bottom: calc(52px + env(safe-area-inset-bottom, 0px)); left: 8px; }
//           .mv-status-legend { left: 8px; right: auto; bottom: calc(8px + env(safe-area-inset-bottom, 0px)); width: fit-content; max-width: calc(100vw - 140px); flex-wrap: nowrap; overflow-x: auto; padding: 7px 10px; border-radius: 10px; gap: 8px 10px; scrollbar-width: none; -webkit-overflow-scrolling: touch; pointer-events: auto; }
//           .mv-status-legend::-webkit-scrollbar { display: none; }
//           .mv-status-item { gap: 5px; }
//         }
//       `}</style>

//       {/* ── The map: camera, plan, raised plot, zoom, compass, filters, status ── */}
//       {layout ? (
//         <PlanMap
//           layout={layout}
//           selected={selectedName}
//           onSelect={onSelect}
//           matches={null}
//           status={status}
//           mapRef={mapRef}
//           fitRef={fitRef}
//           onReady={onReady}
//           showStatus={showStatus}
//           setShowStatus={toggleStatus}
//           reserve={reserveFor(vw)}
//           share={publicView}
//         />
//       ) : (
//         <div
//           style={{
//             position: "absolute",
//             inset: 0,
//             display: "grid",
//             placeItems: "center",
//             color: "#E4E2DD",
//             fontFamily: MONO,
//             padding: 24,
//             textAlign: "center",
//           }}
//         >
//           This layout has no plots with map coordinates yet.
//         </div>
//       )}

//       {/* ── HUD: minimal top bar (logo · layout name · share) ── */}
//       <div
//         className={`ref-hud-top${panorama ? " has-switch" : ""}${showPanorama ? " is-360" : ""}`}
//       >
//         <div className="ref-topbar">
//           {!publicView && (
//             <button
//               className="ref-icon-btn"
//               onClick={() => nav(-1)}
//               title="Back"
//               aria-label="Back"
//             >
//               <ArrowLeft size={17} />
//             </button>
//           )}
//           <img className="ref-logo" src={logo} alt="Logo" />
//           <div className="ref-title" title={mapDoc?.name || "Layout Map"}>
//             {mapDoc?.name || "Layout Map"}
//           </div>
//           <div className="ref-divider" />
//           <button
//             className="ref-icon-btn"
//             title="Share layout"
//             aria-label="Share layout"
//             onClick={() => setShowShare(true)}
//           >
//             <Share2 size={16} />
//           </button>
//         </div>
//         {panorama && (
//           <ViewSwitch
//             is360={showPanorama}
//             onMap={closePanorama}
//             on360={openPanorama}
//           />
//         )}
//       </div>

//       {/* ── Status legend (bottom-left) ── */}
//       {!hideStatus && (
//         <div className="mv-status-legend">
//           {STATUS_LEGEND.map(({ label, color }) => {
//             const cnt = statusCounts[label] || 0;
//             return (
//               <div key={label} className="mv-status-item">
//                 <span
//                   className="mv-status-swatch"
//                   style={
//                     color
//                       ? { background: color }
//                       : { background: "#fff", border: `1px solid ${HAIR}` }
//                   }
//                 />
//                 <span className="mv-status-label">{label}</span>
//                 {cnt > 0 && (
//                   <span
//                     className="mv-status-count"
//                     style={{ background: `${color}40` }}
//                   >
//                     {cnt}
//                   </span>
//                 )}
//               </div>
//             );
//           })}
//         </div>
//       )}

//       {/* ── Selected plot inspector ── */}
//       {selectedPlot && (
//         <PlotViewSheet
//           // staff keep the real status, so a quotation still shows it with the switch off
//           plot={publicView ? { ...selectedPlot, status: "" } : selectedPlot}
//           mapId={mapId}
//           mapName={mapDoc?.name ?? ""}
//           user={viewer}
//           hideStatus={hideStatus}
//           onClose={clearSelection}
//         />
//       )}

//       {/* ── 360° view ── */}
//       {showPanorama && (
//         <Suspense fallback={null}>
//           <PanoramaScreen
//             panorama={panorama}
//             layout={layout}
//             status={status}
//             showStatus={!hideStatus}
//             onToggleStatus={publicView ? undefined : toggleStatus}
//             selected={selectedName}
//             onSelect={onSelect}
//             reserve={reserveFor(vw)}
//             // onSaveAlignment={
//             //   !publicView && isAdmin(user) ? saveAlignment : undefined
//             // }
//             title={mapDoc?.name || "this layout"}
//             onClose={closePanorama}
//           />
//         </Suspense>
//       )}

//       {/* ── Share ── */}
//       {showShare && (
//         <GlassModal
//           title="Share this layout"
//           onClose={() => setShowShare(false)}
//           actions={
//             <button style={glassBtn(true)} onClick={() => setShowShare(false)}>
//               Done
//             </button>
//           }
//         >
//           <p style={{ marginTop: 0, color: MUTED, fontSize: 13 }}>
//             Anyone with this link can view the layout. No login needed.
//           </p>
//           <input
//             readOnly
//             value={shareUrl}
//             onFocus={(e) => e.target.select()}
//             style={{ ...inputStyle, userSelect: "text" }}
//           />
//           <div
//             style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}
//           >
//             <button style={glassBtn(true)} onClick={copyLink}>
//               <Copy size={15} /> Copy link
//             </button>
//             <a
//               style={{
//                 ...glassBtn(false),
//                 color: "#274E3D",
//                 borderColor: "rgba(39,78,61,.4)",
//               }}
//               href={whatsappUrl}
//               target="_blank"
//               rel="noreferrer"
//             >
//               <MessageCircle size={15} /> WhatsApp
//             </a>
//             {navigator.share && (
//               <button style={glassBtn(false)} onClick={nativeShare}>
//                 <Share2 size={15} /> More…
//               </button>
//             )}
//           </div>
//         </GlassModal>
//       )}
//     </div>
//   );
// }



import React, {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Share2, Copy, MessageCircle } from "lucide-react";
import { useSession } from "../context/SessionContext";
import { getMap, savePanoramaAlignment, watchMap } from "../services/mapService";
import { plotFromDoc } from "../models/plot";
import { CenterSpinner } from "../components/Common";
import { useToast } from "../components/Toast";
import { isAdmin } from "../models/user";
import PlotViewSheet from "./PlotDetails";
import PlanMap from "../components/plan/PlanMap";
import { buildLayout } from "../lib/buildLayout";
import { explainNoPhoto, panoramaFor } from "../lib/panorama";
import { usePanoramas } from "../hooks/usePanoramas";
import ViewSwitch from "../components/panorama/ViewSwitch";
import { STATUS_LEGEND, isAmenityPlot } from "../utils/plotHelpers";
// Downloaded only when someone opens the 360° view.
const PanoramaScreen = lazy(
  () => import("../components/panorama/PanoramaScreen"),
);
// logo.jpg lives in the /public folder, so it is served from the site root
const logo = `${import.meta.env.BASE_URL}logo.png`;

/* ── Screen chrome ── */
const CANVAS = "rgba(251, 249, 244, 0.94)";
const PANEL = "rgba(251, 249, 244, 0.92)";
const HAIR = "#C1C8C2";
const ACCENT = "#012D1D";
const GRAD = "#012D1D";
const SOFT = "#F5F3EE";
const MUTED = "#414844";
const INK = "#1B1C19";
const SANS = "'Instrument Sans', -apple-system, 'Segoe UI', sans-serif";
const MONO =
  "'Source Code Pro', ui-monospace, SFMono-Regular, Menlo, monospace";

const PUBLIC_USER = { uid: "public", name: "Visitor", role: "guest" };
const STATUS_KEY = "mv_show_status";

/* Plot sheet: a 390px card bottom-right on desktop, a compact bar on a phone
   (≤ 640px). PlanMap frames the picked plot clear of whichever it is. */
const reserveFor = (vw) => (vw > 640 ? { right: 416 } : { bottom: 96 });

const sectionLabel = {
  fontSize: 11,
  fontWeight: 600,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: MUTED,
};

function GlassModal({ title, onClose, children, actions }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(0,0,0,0.55)",
        display: "grid",
        placeItems: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 380,
          maxWidth: "100%",
          background: CANVAS,
          backdropFilter: "blur(18px)",
          WebkitBackdropFilter: "blur(18px)",
          border: `1px solid ${HAIR}`,
          borderRadius: 16,
          boxShadow: "0 24px 60px rgba(0,0,0,.45)",
          color: INK,
          fontFamily: SANS,
          padding: 18,
        }}
      >
        <div
          style={{
            ...sectionLabel,
            color: ACCENT,
            fontSize: 13,
            marginBottom: 12,
          }}
        >
          {title}
        </div>
        {children}
        {actions && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
              marginTop: 16,
            }}
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

const glassBtn = (primary) => ({
  font: `600 13px/1 ${SANS}`,
  color: primary ? "#FFFFFF" : INK,
  background: primary ? GRAD : "transparent",
  border: `1px solid ${primary ? ACCENT : HAIR}`,
  borderRadius: 12,
  padding: "11px 16px",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  textDecoration: "none",
});

const inputStyle = {
  font: `400 13px/1 ${MONO}`,
  color: INK,
  background: SOFT,
  border: `1px solid ${HAIR}`,
  borderRadius: 9,
  padding: "10px",
  width: "100%",
  boxSizing: "border-box",
  outline: "none",
};

/* A plot's geometry, as a string. The layout is rebuilt only when this
   changes, so a status change (someone books a plot) updates colours and
   the sheet without re-framing the camera. */
const geometryKey = (plots) =>
  plots
    .map((p) =>
      [
        p.srNo,
        p.plotNo,
        p.type,
        p.title,
        p.area,
        p.labelPosition ? `${p.labelPosition.lat},${p.labelPosition.lng}` : "",
        p.corners
          .map((c) => `${c.lat.toFixed(7)},${c.lng.toFixed(7)}`)
          .join(";"),
      ].join("|"),
    )
    .join("#");

/* ── Main screen ────────────────────────────────────────────────────────── */
export default function MapViewerScreen({ publicView = false }) {
  const { mapId } = useParams();
  const { user } = useSession();
  const viewer = publicView ? PUBLIC_USER : user;
  const nav = useNavigate();
  const { pathname, search, state: navState } = useLocation();
  const toast = useToast();

  // Status view: ON = plots coloured by sale status. The public share view
  // never has it. The choice is remembered on this device.
  const [showStatus, setShowStatus] = useState(() => {
    if (publicView) return false;
    try {
      return localStorage.getItem(STATUS_KEY) !== "0";
    } catch {
      return true;
    }
  });
  const hideStatus = publicView || !showStatus;

  const [mapDoc, setMapDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedName, setSelectedName] = useState(null);
  const [showShare, setShowShare] = useState(false);
  const [vw, setVw] = useState(() => window.innerWidth);

  const mapRef = useRef(null);
  const fitRef = useRef(null);
  const lastPlotsJson = useRef("");

  /* ── data: initial load, then live updates (e.g. someone books a plot) ── */
  useEffect(() => {
    lastPlotsJson.current = "";
    let off = () => {};
    let cancelled = false;
    const apply = (m) => {
      const json = JSON.stringify([m.plots ?? [], m.panorama ?? null]);
      if (json === lastPlotsJson.current) return; // nothing changed
      lastPlotsJson.current = json;
      setMapDoc(m);
    };
    getMap(mapId)
      .then((m) => {
        if (cancelled) return;
        if (m) {
          apply(m);
          off = watchMap(mapId, apply);
        }
      })
      .catch((e) => console.error("Error loading map data:", e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
      off();
    };
  }, [mapId]);

  useEffect(() => {
    const on = () => setVw(window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const plots = useMemo(
    () =>
      (mapDoc?.plots ?? []).map((raw) => {
        const p = plotFromDoc(raw);
        // the public share view never reveals sale status
        return publicView && p.type === "plot"
          ? { ...p, status: "Available" }
          : p;
      }),
    [mapDoc, publicView],
  );

  /* ── the drawable plan ── */
  const plotsRef = useRef(plots);
  plotsRef.current = plots;
  const geoKey = useMemo(() => geometryKey(plots), [plots]);
  const boundaryKey = JSON.stringify(mapDoc?.layoutBoundary ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(
    () => buildLayout(plotsRef.current, mapDoc ?? {}),
    [geoKey, boundaryKey],
  );

  /* name → status for PlanMap, and a refresh of each feature's plot record. */
  const status = useMemo(() => {
    if (!layout) return {};
    const usable = plots.filter(
      (p) => Array.isArray(p.corners) && p.corners.length >= 3,
    );
    layout.features.forEach((f) => {
      if (usable[f.i]) f.doc = usable[f.i];
    });
    return Object.fromEntries(layout.plots.map((f) => [f.name, f.doc.status]));
  }, [layout, plots]);

  const selectedPlot =
    selectedName && layout
      ? (layout.byName.get(selectedName)?.doc ?? null)
      : null;

  /* ── 360° view ── kept in the URL (?view=360) so the phone's Back button
     closes it, and a link can open straight into it. */
  const photos = usePanoramas();
  const panorama = useMemo(() => panoramaFor(mapDoc, photos), [mapDoc, photos]);
  useEffect(() => {
    if (mapDoc && photos.length && !panorama)
      console.info(`No 360° view: ${explainNoPhoto(mapDoc, photos)}`);
  }, [mapDoc, photos, panorama]);
  const showPanorama =
    !!panorama && new URLSearchParams(search).get("view") === "360";
  const openPanorama = () =>
    nav(`${pathname}?view=360`, { state: { fromMap: true } });
  const closePanorama = () =>
    navState?.fromMap ? nav(-1) : nav(pathname, { replace: true });

  const saveAlignment = async (fields) => {
    try {
      await savePanoramaAlignment(mapId, fields);
      toast("Plots aligned");
    } catch (e) {
      toast(`Could not save: ${e.message}`, { error: true });
      throw e;
    }
  };

  /* ── Share ── */
  // sharing from the 360° view opens the link there too
  const shareUrl = `${window.location.origin}/share/${mapId}${showPanorama ? "?view=360" : ""}`;
  const shareText = `${mapDoc?.name || "Layout"} — view the layout and plots`;
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const t = document.createElement("textarea");
      t.value = shareUrl;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    toast("Link copied");
  };
  const nativeShare = () =>
    navigator
      .share({ title: shareText, text: shareText, url: shareUrl })
      .catch(() => {});
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`;

  /* plots per status, for the legend */
  const statusCounts = useMemo(() => {
    const out = {};
    plots.forEach((p) => {
      if (p.type !== "plot" && !isAmenityPlot(p)) return;
      const raw = String(p.status ?? "").trim().toLowerCase();
      const hit = STATUS_LEGEND.find((e) => e.keys.includes(raw));
      const label = hit ? hit.label : "Available";
      out[label] = (out[label] || 0) + 1;
    });
    return out;
  }, [plots]);

  /* ── actions ── */
  const clearSelection = useCallback(() => setSelectedName(null), []);
  const onSelect = useCallback((name) => setSelectedName(name || null), []);
  const onReady = useCallback(() => {}, []);

  const toggleStatus = useCallback(
    (next) => {
      const on = typeof next === "boolean" ? next : !showStatus;
      setShowStatus(on);
      try {
        localStorage.setItem(STATUS_KEY, on ? "1" : "0");
      } catch {
        /* ignore */
      }
    },
    [showStatus],
  );

  if (loading) return <CenterSpinner />;
  if (!mapDoc) {
    return (
      <div className="center-fill">
        <p>Map not found.</p>
        {!publicView && (
          <button className="btn btn-primary" onClick={() => nav("/")}>
            Back
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="ref-map-page" data-fullscreen-root>
      <style>{`
        /* --mh-block = space PlanMap's Filters button leaves clear under the top bar */
        .ref-map-page { position: fixed; inset: 0; overflow: hidden; background: #131411; font-family: ${SANS}; color: ${INK}; user-select: none; --mh-block: 74px; }
        .ref-hud-top { position: absolute; top: 12px; left: 12px; right: 12px; z-index: 10; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; pointer-events: none; }
        .ref-topbar { pointer-events: auto; display: flex; align-items: center; gap: 10px; padding: 7px 8px 7px 8px; max-width: 100%; box-sizing: border-box; background: ${CANVAS}; backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
        .ref-logo { width: 36px; height: 36px; border-radius: 8px; object-fit: contain; background: #fff; border: 1px solid #C1C8C2; display: block; flex-shrink: 0; }
        .ref-title { font-family: 'Instrument Serif', Georgia, serif; font-size: 20px; font-weight: 400; letter-spacing: -0.2px; color: ${INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: min(46vw, 320px); padding-right: 4px; }
        .ref-divider { width: 1px; align-self: stretch; margin: 4px 0; background: ${HAIR}; flex-shrink: 0; }
        .ref-icon-btn { width: 36px; height: 36px; border-radius: 8px; background: ${SOFT}; border: 1px solid ${HAIR}; color: ${INK}; display: grid; place-items: center; cursor: pointer; transition: border-color 150ms ease, color 150ms ease; flex-shrink: 0; }
        .ref-icon-btn:hover { border-color: ${ACCENT}; background: #fff; color: ${ACCENT}; }
        .ref-icon-btn:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

        /* only for layouts with a 360° photo: the Map | 360° View switch sits beside
           the top bar, under it on a phone, and both stay up over the 360° view */
        .ref-hud-top.has-switch { flex-direction: row; align-items: center; gap: 10px; }
        .ref-hud-top.is-360 { z-index: 22; }
        .view-switch { pointer-events: auto; display: flex; flex-shrink: 0; padding: 4px; gap: 2px; background: ${CANVAS}; border: 1px solid ${HAIR}; border-radius: 12px; box-shadow: 0 12px 32px -8px rgba(27, 28, 25, 0.16); }
        .view-switch button { display: flex; align-items: center; gap: 6px; min-height: 42px; padding: 0 13px; border: 0; border-radius: 9px; background: none; color: ${MUTED}; font: 600 13px/1 ${SANS}; white-space: nowrap; cursor: pointer; }
        .view-switch button[aria-pressed="true"] { background: ${ACCENT}; color: #fff; cursor: default; }
        .view-switch button:focus-visible { outline: 2px solid #B08D57; outline-offset: 2px; }

        .mv-status-legend { position: absolute; left: 12px; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); z-index: 8; display: flex; flex-wrap: wrap; align-items: center; gap: 4px; padding: 4px; width: fit-content; max-width: calc(100vw - 180px); box-sizing: border-box; background: ${PANEL}; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border: 1px solid ${HAIR}; border-radius: 10px; box-shadow: 0 10px 30px rgba(27, 28, 25, 0.16); pointer-events: none; }
        .mv-status-item { display: flex; align-items: center; gap: 5px; flex-shrink: 0; height: 24px; padding: 0 6px 0 5px; border-radius: 7px; background: #fff; border: 1px solid ${HAIR}; }
        .mv-status-swatch { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; box-shadow: inset 0 0 0 1px rgba(27, 28, 25, 0.12); }
        .mv-status-label { font: 500 11px/1 ${SANS}; color: ${INK}; white-space: nowrap; }
        .mv-status-count { font: 600 10px/1 ${MONO}; color: ${INK}; padding: 3px 4px; border-radius: 4px; min-width: 18px; text-align: center; box-sizing: border-box; }

        /* PlanMap's own Filters button sits just under the top bar on a desktop and
           drops to the bottom-left above the legend on a tablet or phone. */
        .filter-toggle-btn { position: absolute; top: var(--mh-block); left: 12px; z-index: 6; }
        @media (max-width: 1024px) {
          .filter-toggle-btn { top: auto; bottom: calc(58px + env(safe-area-inset-bottom, 0px)); left: 12px; }
        }
        @media (max-width: 768px) {
          .ref-map-page { --mh-block: 66px; }
          .ref-hud-top { top: 8px; left: 8px; right: 8px; gap: 6px; }
          .ref-hud-top.has-switch { flex-direction: column; align-items: flex-start; gap: 6px; }
          .view-switch button { min-height: 38px; }
          .ref-logo { width: 32px; height: 32px; }
          .ref-icon-btn { width: 34px; height: 34px; }
          .ref-title { font-size: 14px; max-width: 52vw; min-width: 0; }
          .filter-toggle-btn { bottom: calc(40px + env(safe-area-inset-bottom, 0px)); left: 8px; }

          /* Compact legend: one row, no scrolling, no counts */
          .mv-status-legend { left: 8px; right: auto; bottom: calc(8px + env(safe-area-inset-bottom, 0px)); width: fit-content; max-width: calc(100vw - 140px); flex-wrap: nowrap; overflow: visible; padding: 3px; gap: 3px; border-radius: 8px; pointer-events: none; }
          .mv-status-item { gap: 4px; height: 20px; padding: 0 5px 0 4px; border-radius: 6px; min-width: 0; }
          .mv-status-swatch { width: 8px; height: 8px; }
          .mv-status-label { font-size: 10px; }
          .mv-status-count { display: none; }
        }
        @media (max-width: 340px) {
          .mv-status-label { font-size: 9px; }
        }
      `}</style>

      {/* ── The map: camera, plan, raised plot, zoom, compass, filters, status ── */}
      {layout ? (
        <PlanMap
          layout={layout}
          selected={selectedName}
          onSelect={onSelect}
          matches={null}
          status={status}
          mapRef={mapRef}
          fitRef={fitRef}
          onReady={onReady}
          showStatus={showStatus}
          setShowStatus={toggleStatus}
          reserve={reserveFor(vw)}
          share={publicView}
        />
      ) : (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            color: "#E4E2DD",
            fontFamily: MONO,
            padding: 24,
            textAlign: "center",
          }}
        >
          This layout has no plots with map coordinates yet.
        </div>
      )}

      {/* ── HUD: minimal top bar (logo · layout name · share) ── */}
      <div
        className={`ref-hud-top${panorama ? " has-switch" : ""}${showPanorama ? " is-360" : ""}`}
      >
        <div className="ref-topbar">
          {!publicView && (
            <button
              className="ref-icon-btn"
              onClick={() => nav(-1)}
              title="Back"
              aria-label="Back"
            >
              <ArrowLeft size={17} />
            </button>
          )}
          <img className="ref-logo" src={logo} alt="Logo" />
          <div className="ref-title" title={mapDoc?.name || "Layout Map"}>
            {mapDoc?.name || "Layout Map"}
          </div>
          <div className="ref-divider" />
          <button
            className="ref-icon-btn"
            title="Share layout"
            aria-label="Share layout"
            onClick={() => setShowShare(true)}
          >
            <Share2 size={16} />
          </button>
        </div>
        {panorama && (
          <ViewSwitch
            is360={showPanorama}
            onMap={closePanorama}
            on360={openPanorama}
          />
        )}
      </div>

      {/* ── Status legend (bottom-left) ── */}
      {!hideStatus && (
        <div className="mv-status-legend">
          {STATUS_LEGEND.map(({ label, color }) => {
            const cnt = statusCounts[label] || 0;
            return (
              <div key={label} className="mv-status-item">
                <span
                  className="mv-status-swatch"
                  style={color ? { background: color } : { background: "#fff", border: `1px solid ${HAIR}` }}
                />
                <span className="mv-status-label">{label}</span>
                {cnt > 0 && (
                  <span className="mv-status-count" style={{ background: `${color}40` }}>{cnt}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Selected plot inspector ── */}
      {selectedPlot && (
        <PlotViewSheet
          // staff keep the real status, so a quotation still shows it with the switch off
          plot={publicView ? { ...selectedPlot, status: "" } : selectedPlot}
          mapId={mapId}
          mapName={mapDoc?.name ?? ""}
          user={viewer}
          hideStatus={hideStatus}
          onClose={clearSelection}
        />
      )}

      {/* ── 360° view ── */}
      {showPanorama && (
        <Suspense fallback={null}>
          <PanoramaScreen
            panorama={panorama}
            layout={layout}
            status={status}
            showStatus={!hideStatus}
            onToggleStatus={publicView ? undefined : toggleStatus}
            selected={selectedName}
            onSelect={onSelect}
            reserve={reserveFor(vw)}
            // onSaveAlignment={
            //   !publicView && isAdmin(user) ? saveAlignment : undefined
            // }
            title={mapDoc?.name || "this layout"}
            onClose={closePanorama}
          />
        </Suspense>
      )}

      {/* ── Share ── */}
      {showShare && (
        <GlassModal
          title="Share this layout"
          onClose={() => setShowShare(false)}
          actions={
            <button style={glassBtn(true)} onClick={() => setShowShare(false)}>
              Done
            </button>
          }
        >
          <p style={{ marginTop: 0, color: MUTED, fontSize: 13 }}>
            Anyone with this link can view the layout. No login needed.
          </p>
          <input
            readOnly
            value={shareUrl}
            onFocus={(e) => e.target.select()}
            style={{ ...inputStyle, userSelect: "text" }}
          />
          <div
            style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}
          >
            <button style={glassBtn(true)} onClick={copyLink}>
              <Copy size={15} /> Copy link
            </button>
            <a
              style={{
                ...glassBtn(false),
                color: "#274E3D",
                borderColor: "rgba(39,78,61,.4)",
              }}
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={15} /> WhatsApp
            </a>
            {navigator.share && (
              <button style={glassBtn(false)} onClick={nativeShare}>
                <Share2 size={15} /> More…
              </button>
            )}
          </div>
        </GlassModal>
      )}
    </div>
  );
}