// import React, { useMemo } from 'react';
// import { pathWithHoles } from '../../lib/geometry';
// import { fittedNumberSize } from '../../lib/labels';
// import { isBooked } from '../../utils/plotHelpers';
// import {
//   DIM_EDGE, DIM_FILL, DIM_INK,
//   KIND, MAPFONT, MONO, SANS, PLOT_STROKE, SEL_STROKE, SOCKET_FILL,
// } from '../../theme/tokens';
// // Open-space / amenity pictures. Adjust the first path if SpaceImagesLayer lives elsewhere.
// import SpaceImagesLayer from '../SpaceImagesLayer';
// import { buildSpaceImages } from '../../utils/spaceImages';

// /* EVERY plot on the layout, off-white. Change this one constant to
//    recolour the whole layout. */
// const PLAIN_FILL = '#F1ECE2';

// /* ── ROAD NAME SIZE ──────────────────────────────────────────────────
//    ROAD_SCALE : label size as a fraction of the road's inscribed radius
//    ROAD_MIN   : smallest road label drawn
//    ROAD_MAX   : cap, so wide roads stop growing here
//    ROAD_FONT_BOOST : flat amount added on top of everything */
// const ROAD_SCALE = 0.8;   // was 0.55
// const ROAD_MIN = 1.6;     // was 1.2
// const ROAD_MAX = 4.2;     // was 2.8
// const ROAD_FONT_BOOST = 0;

// /* `status` (name → status string) is undefined for the first frames. */
// const bookedOf = (status, name) => isBooked((status || {})[name]);

// /* ── single plot / feature shape: re-renders only if its own props change ── */
// const Shape = React.memo(function Shape({
//   d, plotName, fill, stroke, strokeWidth, fillOpacity, strokeOpacity, opacity,
// }) {
//   return (
//     <path
//       data-plot={plotName}
//       d={d}
//       fill={fill}
//       fillRule="evenodd"
//       stroke={stroke}
//       strokeWidth={strokeWidth}
//       fillOpacity={fillOpacity}
//       strokeOpacity={strokeOpacity}
//       opacity={opacity}
//       style={{ cursor: plotName ? 'pointer' : 'default' }}
//     />
//   );
// });

// /* ── plot numbers: sizes are precomputed per layout ── */
// const NumbersLayer = React.memo(function NumbersLayer({
//   plots, sizes, selected, matches, status, showStatus,
// }) {
//   return plots.map((f, i) => {
//     if (f.name === selected) return null;
//     const size = sizes[i];
//     if (size < 0.85) return null;   // smaller than this is a smudge, not a number
//     const dim = matches && !matches.has(f.name);
//     const ink = '#1A1208';
//     return (
//       <text
//         key={`n${f.i}`} x={f.lp[0]} y={f.lp[1]} textAnchor="middle" dy="0.35em"
//         fontFamily={MAPFONT} fontSize={size * 0.75} fontWeight="600" fill={ink}
//         fillOpacity={dim ? DIM_INK : 1}
//         style={{ pointerEvents: 'none' }}
//       >
//         {f.label ?? f.name}
//       </text>
//     );
//   });
// });

// /* ── booked plots: a black ring around the plot number (outline only, no fill) ── */
// const BookedMarks = React.memo(function BookedMarks({ plots, selected, matches, status }) {
//   return plots.map((f) => {
//     if (f.name === selected || !bookedOf(status, f.name)) return null;
//     const dim = matches && !matches.has(f.name);
//     const r = Math.max(f.ir * 0.7, 0.6);
//     return (
//       <circle
//         key={`b${f.i}`} cx={f.lp[0]} cy={f.lp[1]} r={r}
//         fill="none" stroke="#000" strokeWidth={Math.max(r * 0.1, 0.12)}
//         strokeOpacity={dim ? DIM_FILL : 1}
//         style={{ pointerEvents: 'none' }}
//       />
//     );
//   });
// });

// /* ── road / space / amenity names: depend only on layout ──
//    A road polygon is long and thin, so its longest edge is the direction
//    the name should run, like "9 MT. WIDE ROAD" on the CAD sheet. */
// const FeatureLabels = React.memo(function FeatureLabels({ features }) {
//   return features.map((f) => {
//     if (f.kind === 'plot') return null;
//     const label = (f.title || f.name || '').trim();
//     if (!label) return null;

//     const isRoad = f.kind === 'road';
//     const baseSize = isRoad
//       ? Math.min(Math.max(f.ir * ROAD_SCALE, ROAD_MIN), ROAD_MAX)
//       : Math.min(Math.max(f.ir * 0.9, 1.2), 3.8);
//     const size = isRoad ? baseSize + ROAD_FONT_BOOST : baseSize;
//     if (size < 1.2) return null;

//     const ink = KIND[f.kind].ink;
//     const [x, y] = f.lp;

//     return (
//       <g
//         key={`l${f.i}`} style={{ pointerEvents: 'none' }} paintOrder="stroke"
//         stroke="rgba(0,0,0,0.45)" strokeWidth={size * 0.028}
//         transform={`rotate(${f.angle} ${x} ${y})`}
//       >
//         <text
//           x={x} y={isRoad ? y : y - size * 0.4} textAnchor="middle" dy="0.35em"
//           fontFamily={isRoad ? MAPFONT : SANS} fontSize={size}
//           letterSpacing={isRoad ? 0 : 0.5} fill={ink} fontWeight="600"
//         >
//           {label}
//         </text>
//         {!isRoad && f.area > 200 && (
//           <text
//             x={x} y={y + size * 0.85} textAnchor="middle" dy="0.35em"
//             fontFamily={MONO} fontSize={size * 0.62} fill={ink} opacity="0.85"
//           >
//             {Math.round(f.area).toLocaleString('en-IN')} m²
//           </text>
//         )}
//       </g>
//     );
//   });
// });

// /* ── THE LAYOUT BOUNDARY ─────────────────────────────────────────────
//    Outer edge of the whole site (`layoutBoundary`), already a ring of
//    [x, y] points in drawing-space metres. Draws nothing when absent.
//    Filled in the exact road colour, no stroke, and drawn FIRST so it
//    sits under the whole layout as a backdrop. */
// export default function PlanContent({
//   layout, selected, matches, status, showNumbers, showStatus, hover, setHover, onPick,
// }) {
//   /* ── everything below depends only on `layout`, so it runs once ── */
//   const boundaryD = useMemo(() => {
//     const b = layout.layoutBoundary;
//     return b && b.length > 2 ? pathWithHoles(b) : null;
//   }, [layout]);

//   const pathById = useMemo(() => {
//     const m = {};
//     layout.features.forEach((f) => { m[f.i] = pathWithHoles(f.pts, f.holes); });
//     return m;
//   }, [layout]);

//   const numberSizes = useMemo(
//     () => layout.plots.map((f) => fittedNumberSize(f, 3.2)),
//     [layout]
//   );

//   /* Open-space / amenity pictures. buildSpaceImages was written for the old
//      viewer's features ({ rk, pts, d, raw }); buildLayout's differ, so adapt.
//      Reuses pathById so the clip outline is the exact same path as the shape. */
//   const spaces = useMemo(
//     () => buildSpaceImages(layout.features.map((f) => ({
//       rk: String(f.i), pts: f.pts, d: pathById[f.i], raw: f.doc,
//     }))),
//     [layout, pathById],
//   );

//   /* ── one delegated handler pair instead of two closures per plot ── */
//   const handleOver = (e) => {
//     const n = e.target.getAttribute && e.target.getAttribute('data-plot');
//     if (n) setHover(n);
//   };
//   const handleClick = (e) => {
//     const n = e.target.getAttribute && e.target.getAttribute('data-plot');
//     if (n) onPick(n);
//   };

//   return (
//     <g>
//       {boundaryD && (
//         <path
//           d={boundaryD}
//           fill={KIND.road.fill}
//           fillRule="evenodd"
//           stroke="none"
//           style={{ pointerEvents: 'none' }}
//         />
//       )}

//       <g onMouseOver={handleOver} onClick={handleClick}>
//         {layout.sorted.map((f) => {
//           const k = KIND[f.kind];
//           const isPlot = f.kind === 'plot';
//           const isSel = isPlot && selected === f.name;
//           const dim = isPlot && matches && !matches.has(f.name);

//           let fill = k.fill;
//           if (isPlot) fill = PLAIN_FILL;
//           if (isSel) fill = SOCKET_FILL;   // the raised copy carries the real colour

//           return (
//             <Shape
//               key={f.i}
//               d={pathById[f.i]}
//               plotName={isPlot ? f.name : undefined}
//               fill={fill}
//               stroke={isSel ? '#E9C6F2' : k.stroke}
//               strokeWidth={isSel ? SEL_STROKE : PLOT_STROKE}
//               fillOpacity={dim ? DIM_FILL : 0.92}
//               strokeOpacity={dim ? DIM_EDGE : 1}
//               opacity={hover === f.name && isPlot ? 0.85 : 1}
//             />
//           );
//         })}
//       </g>

//       {/* Open-space / amenity pictures: above the fills, below every label.
//           pointer-events: none inside, so taps and hover behave as before. */}
//       {spaces.length > 0 && <SpaceImagesLayer spaces={spaces} />}

//       {showStatus && (
//         <BookedMarks plots={layout.plots} selected={selected} matches={matches} status={status} />
//       )}

//       {showNumbers && (
//         <NumbersLayer
//           plots={layout.plots}
//           sizes={numberSizes}
//           selected={selected}
//           matches={matches}
//           status={status}
//           showStatus={showStatus}
//         />
//       )}

//       <FeatureLabels features={layout.features} />
//     </g>
//   );
// }


// import React, { useMemo } from 'react';
// import { pathWithHoles } from '../../lib/geometry';
// import { fittedNumberSize, fitFeatureLabel } from '../../lib/labels';
// import { isBooked } from '../../utils/plotHelpers';
// import {
//   DIM_EDGE, DIM_FILL, DIM_INK,
//   KIND, MAPFONT, MONO, SANS, PLOT_STROKE, SEL_STROKE, SOCKET_FILL,
// } from '../../theme/tokens';
// // Open-space / amenity pictures. Adjust the first path if SpaceImagesLayer lives elsewhere.
// import SpaceImagesLayer from '../SpaceImagesLayer';
// import { buildSpaceImages } from '../../utils/spaceImages';

// /* EVERY plot on the layout, off-white. Change this one constant to
//    recolour the whole layout. */
// const PLAIN_FILL = '#F1ECE2';

// /* ── ROAD NAME SIZE ──────────────────────────────────────────────────
//    ROAD_SCALE : label size as a fraction of the road's inscribed radius
//    ROAD_MIN   : smallest road label drawn
//    ROAD_MAX   : cap, so wide roads stop growing here
//    ROAD_FONT_BOOST : flat amount added on top of everything */
// const ROAD_SCALE = 0.55;   // was 0.55
// const ROAD_MIN = 1.2;     // was 1.2
// const ROAD_MAX = 2.8;     // was 2.8
// const ROAD_FONT_BOOST = 0;

// /* `status` (name → status string) is undefined for the first frames. */
// const bookedOf = (status, name) => isBooked((status || {})[name]);

// /* ── single plot / feature shape: re-renders only if its own props change ── */
// const Shape = React.memo(function Shape({
//   d, plotName, fill, stroke, strokeWidth, fillOpacity, strokeOpacity, opacity,
// }) {
//   return (
//     <path
//       data-plot={plotName}
//       d={d}
//       fill={fill}
//       fillRule="evenodd"
//       stroke={stroke}
//       strokeWidth={strokeWidth}
//       fillOpacity={fillOpacity}
//       strokeOpacity={strokeOpacity}
//       opacity={opacity}
//       style={{ cursor: plotName ? 'pointer' : 'default' }}
//     />
//   );
// });

// /* ── plot numbers: sizes are precomputed per layout ── */
// const NumbersLayer = React.memo(function NumbersLayer({
//   plots, sizes, selected, matches, status, showStatus,
// }) {
//   return plots.map((f, i) => {
//     if (f.name === selected) return null;
//     const size = sizes[i];
//     if (size < 0.85) return null;   // smaller than this is a smudge, not a number
//     const dim = matches && !matches.has(f.name);
//     const ink = '#1A1208';
//     return (
//       <text
//         key={`n${f.i}`} x={f.lp[0]} y={f.lp[1]} textAnchor="middle" dy="0.35em"
//         fontFamily={MAPFONT} fontSize={size * 0.75} fontWeight="600" fill={ink}
//         fillOpacity={dim ? DIM_INK : 1}
//         style={{ pointerEvents: 'none' }}
//       >
//         {f.label ?? f.name}
//       </text>
//     );
//   });
// });

// /* ── booked plots: a black ring around the plot number (outline only, no fill) ── */
// const BookedMarks = React.memo(function BookedMarks({ plots, selected, matches, status }) {
//   return plots.map((f) => {
//     if (f.name === selected || !bookedOf(status, f.name)) return null;
//     const dim = matches && !matches.has(f.name);
//     const r = Math.max(f.ir * 0.7, 0.6);
//     return (
//       <circle
//         key={`b${f.i}`} cx={f.lp[0]} cy={f.lp[1]} r={r}
//         fill="none" stroke="#000" strokeWidth={Math.max(r * 0.1, 0.12)}
//         strokeOpacity={dim ? DIM_FILL : 1}
//         style={{ pointerEvents: 'none' }}
//       />
//     );
//   });
// });

// /* ── road / space / amenity names: depend only on layout ──
//    A road polygon is long and thin, so its longest edge is the direction
//    the name should run, like "9 MT. WIDE ROAD" on the CAD sheet. */
// const FeatureLabels = React.memo(function FeatureLabels({ features }) {
//   const labels = useMemo(() => features.map((f) => {
//     if (f.kind === 'plot') return null;
//     const label = (f.title || f.name || '').trim();
//     if (!label) return null;
//     const isRoad = f.kind === 'road';
//     const maxSize = isRoad
//       ? Math.min(Math.max(f.ir * ROAD_SCALE, ROAD_MIN), ROAD_MAX) + ROAD_FONT_BOOST
//       : Math.min(Math.max(f.ir * 0.9, 1.2), 3.8);
//     const showArea = !isRoad && f.area > 200;
//     const fit = fitFeatureLabel(f, label, maxSize, showArea ? 1.1 : 0);
//     return fit ? { f, fit, isRoad, showArea } : null;
//   }), [features]);

//   return labels.map((l) => {
//     if (!l) return null;
//     const { f, fit, isRoad, showArea } = l;
//     const { x, y, angle, size, lines } = fit;
//     const ink = KIND[f.kind].ink;
//     const lh = size * 1.15;
//     const total = lines.length * lh + (showArea ? size * 0.9 : 0);
//     const top = y - total / 2 + lh / 2;

//     return (
//       <g
//         key={`l${f.i}`} style={{ pointerEvents: 'none' }} paintOrder="stroke"
//         stroke="rgba(0,0,0,0.45)" strokeWidth={size * 0.028}
//         transform={`rotate(${angle} ${x} ${y})`}
//       >
//         {lines.map((line, i) => (
//           <text
//             key={line + i} x={x} y={top + i * lh} textAnchor="middle" dy="0.35em"
//             fontFamily={isRoad ? MAPFONT : SANS} fontSize={size}
//             letterSpacing={isRoad ? 0 : size * 0.06} fill={ink} fontWeight="600"
//           >
//             {line}
//           </text>
//         ))}
//         {showArea && (
//           <text
//             x={x} y={top + (lines.length - 1) * lh + lh * 0.95} textAnchor="middle" dy="0.35em"
//             fontFamily={MONO} fontSize={size * 0.62} fill={ink} opacity="0.85"
//           >
//             {Math.round(f.area).toLocaleString('en-IN')} m²
//           </text>
//         )}
//       </g>
//     );
//   });
// });

// /* ── THE LAYOUT BOUNDARY ─────────────────────────────────────────────
//    Outer edge of the whole site (`layoutBoundary`), already a ring of
//    [x, y] points in drawing-space metres. Draws nothing when absent.
//    Filled in the exact road colour, no stroke, and drawn FIRST so it
//    sits under the whole layout as a backdrop. */
// export default function PlanContent({
//   layout, selected, matches, status, showNumbers, showStatus, hover, setHover, onPick,
// }) {
//   /* ── everything below depends only on `layout`, so it runs once ── */
//   const boundaryD = useMemo(() => {
//     const b = layout.layoutBoundary;
//     return b && b.length > 2 ? pathWithHoles(b) : null;
//   }, [layout]);

//   const pathById = useMemo(() => {
//     const m = {};
//     layout.features.forEach((f) => { m[f.i] = pathWithHoles(f.pts, f.holes); });
//     return m;
//   }, [layout]);

//   const numberSizes = useMemo(
//     () => layout.plots.map((f) => fittedNumberSize(f, 3.2)),
//     [layout]
//   );

//   /* Open-space / amenity pictures. buildSpaceImages was written for the old
//      viewer's features ({ rk, pts, d, raw }); buildLayout's differ, so adapt.
//      Reuses pathById so the clip outline is the exact same path as the shape. */
//   const spaces = useMemo(
//     () => buildSpaceImages(layout.features.map((f) => ({
//       rk: String(f.i), pts: f.pts, d: pathById[f.i], raw: f.doc,
//     }))),
//     [layout, pathById],
//   );

//   /* ── one delegated handler pair instead of two closures per plot ── */
//   const handleOver = (e) => {
//     const n = e.target.getAttribute && e.target.getAttribute('data-plot');
//     if (n) setHover(n);
//   };
//   const handleClick = (e) => {
//     const n = e.target.getAttribute && e.target.getAttribute('data-plot');
//     if (n) onPick(n);
//   };

//   return (
//     <g>
//       {boundaryD && (
//         <path
//           d={boundaryD}
//           fill={KIND.road.fill}
//           fillRule="evenodd"
//           stroke="none"
//           style={{ pointerEvents: 'none' }}
//         />
//       )}

//       <g onMouseOver={handleOver} onClick={handleClick}>
//         {layout.sorted.map((f) => {
//           const k = KIND[f.kind];
//           const isPlot = f.kind === 'plot';
//           const isSel = isPlot && selected === f.name;
//           const dim = isPlot && matches && !matches.has(f.name);

//           let fill = k.fill;
//           if (isPlot) fill = PLAIN_FILL;
//           if (isSel) fill = SOCKET_FILL;   // the raised copy carries the real colour

//           return (
//             <Shape
//               key={f.i}
//               d={pathById[f.i]}
//               plotName={isPlot ? f.name : undefined}
//               fill={fill}
//               stroke={isSel ? '#E9C6F2' : k.stroke}
//               strokeWidth={isSel ? SEL_STROKE : PLOT_STROKE}
//               fillOpacity={dim ? DIM_FILL : 0.92}
//               strokeOpacity={dim ? DIM_EDGE : 1}
//               opacity={hover === f.name && isPlot ? 0.85 : 1}
//             />
//           );
//         })}
//       </g>

//       {/* Open-space / amenity pictures: above the fills, below every label.
//           pointer-events: none inside, so taps and hover behave as before. */}
//       {spaces.length > 0 && <SpaceImagesLayer spaces={spaces} />}

//       {showStatus && (
//         <BookedMarks plots={layout.plots} selected={selected} matches={matches} status={status} />
//       )}

//       {showNumbers && (
//         <NumbersLayer
//           plots={layout.plots}
//           sizes={numberSizes}
//           selected={selected}
//           matches={matches}
//           status={status}
//           showStatus={showStatus}
//         />
//       )}

//       <FeatureLabels features={layout.features} />
//     </g>
//   );
// }




// import React, { useMemo } from 'react';
// import { pathWithHoles } from '../../lib/geometry';
// import { fittedNumberSize, fitFeatureLabel } from '../../lib/labels';
// import {
//   DIM_EDGE, DIM_FILL, DIM_INK,
//   KIND, MAPFONT, MONO, SANS, PLOT_STROKE, SEL_STROKE, SOCKET_FILL,
// } from '../../theme/tokens';
// // Open-space / amenity pictures. Adjust the first path if SpaceImagesLayer lives elsewhere.
// import SpaceImagesLayer from '../SpaceImagesLayer';
// import { buildSpaceImages } from '../../utils/spaceImages';

// /* EVERY plot on the layout, off-white. Change this one constant to
//    recolour the whole layout. */
// const PLAIN_FILL = '#F1ECE2';

// /* ── ROAD NAME SIZE ──────────────────────────────────────────────────
//    ROAD_SCALE : label size as a fraction of the road's inscribed radius
//    ROAD_MIN   : smallest road label drawn
//    ROAD_MAX   : cap, so wide roads stop growing here
//    ROAD_FONT_BOOST : flat amount added on top of everything */
// const ROAD_SCALE = 0.55;   // was 0.55
// const ROAD_MIN = 1.2;     // was 1.2
// const ROAD_MAX = 2.8;     // was 2.8
// const ROAD_FONT_BOOST = 0;

// /* ── plot colour by status: the whole plot block takes the colour ──
//    Available green, Part Payment yellow, Booked red, Reserved purple,
//    Hold skin colour. Token / Agreement / Sold count as Booked (red). */
// const STATUS_FILL = {
//   available: '#6FBF94',
//   'part payment': '#EDC96A',
//   booked: '#d02d2de7',
//   token: '#E08383',
//   agreement: '#E08383',
//   sold: '#E08383',
//   reserved: '#B39DDB',
//   hold: '#F2CBAE',
// };
// const plotStatusFill = (status, name) => {
//   const key = String((status || {})[name] ?? '').trim().toLowerCase();
//   return STATUS_FILL[key] ?? STATUS_FILL.available;
// };

// /* ── single plot / feature shape: re-renders only if its own props change ── */
// const Shape = React.memo(function Shape({
//   d, plotName, fill, stroke, strokeWidth, fillOpacity, strokeOpacity, opacity,
// }) {
//   return (
//     <path
//       data-plot={plotName}
//       d={d}
//       fill={fill}
//       fillRule="evenodd"
//       stroke={stroke}
//       strokeWidth={strokeWidth}
//       fillOpacity={fillOpacity}
//       strokeOpacity={strokeOpacity}
//       opacity={opacity}
//       style={{ cursor: plotName ? 'pointer' : 'default' }}
//     />
//   );
// });

// /* ── plot numbers: sizes are precomputed per layout ── */
// const NumbersLayer = React.memo(function NumbersLayer({
//   plots, sizes, selected, matches, status, showStatus,
// }) {
//   return plots.map((f, i) => {
//     if (f.name === selected) return null;
//     const size = sizes[i];
//     if (size < 0.85) return null;   // smaller than this is a smudge, not a number
//     const dim = matches && !matches.has(f.name);
//     const ink = '#1A1208';
//     return (
//       <text
//         key={`n${f.i}`} x={f.lp[0]} y={f.lp[1]} textAnchor="middle" dy="0.35em"
//         fontFamily={MAPFONT} fontSize={size * 0.75} fontWeight="600" fill={ink}
//         fillOpacity={dim ? DIM_INK : 1}
//         style={{ pointerEvents: 'none' }}
//       >
//         {f.label ?? f.name}
//       </text>
//     );
//   });
// });

// /* ── road / space / amenity names: depend only on layout ──
//    A road polygon is long and thin, so its longest edge is the direction
//    the name should run, like "9 MT. WIDE ROAD" on the CAD sheet. */
// const FeatureLabels = React.memo(function FeatureLabels({ features }) {
//   const labels = useMemo(() => features.map((f) => {
//     if (f.kind === 'plot') return null;
//     const label = (f.title || f.name || '').trim();
//     if (!label) return null;
//     const isRoad = f.kind === 'road';
//     const maxSize = isRoad
//       ? Math.min(Math.max(f.ir * ROAD_SCALE, ROAD_MIN), ROAD_MAX) + ROAD_FONT_BOOST
//       : Math.min(Math.max(f.ir * 0.9, 1.2), 3.8);
//     const showArea = !isRoad && f.area > 200;
//     const fit = fitFeatureLabel(f, label, maxSize, showArea ? 1.1 : 0);
//     return fit ? { f, fit, isRoad, showArea } : null;
//   }), [features]);

//   return labels.map((l) => {
//     if (!l) return null;
//     const { f, fit, isRoad, showArea } = l;
//     const { x, y, angle, size, lines } = fit;
//     const ink = KIND[f.kind].ink;
//     const lh = size * 1.15;
//     const total = lines.length * lh + (showArea ? size * 0.9 : 0);
//     const top = y - total / 2 + lh / 2;

//     return (
//       <g
//         key={`l${f.i}`} style={{ pointerEvents: 'none' }} paintOrder="stroke"
//         stroke="rgba(0,0,0,0.45)" strokeWidth={size * 0.028}
//         transform={`rotate(${angle} ${x} ${y})`}
//       >
//         {lines.map((line, i) => (
//           <text
//             key={line + i} x={x} y={top + i * lh} textAnchor="middle" dy="0.35em"
//             fontFamily={isRoad ? MAPFONT : SANS} fontSize={size}
//             letterSpacing={isRoad ? 0 : size * 0.06} fill={ink} fontWeight="600"
//           >
//             {line}
//           </text>
//         ))}
//         {showArea && (
//           <text
//             x={x} y={top + (lines.length - 1) * lh + lh * 0.95} textAnchor="middle" dy="0.35em"
//             fontFamily={MONO} fontSize={size * 0.62} fill={ink} opacity="0.85"
//           >
//             {Math.round(f.area).toLocaleString('en-IN')} m²
//           </text>
//         )}
//       </g>
//     );
//   });
// });

// /* ── THE LAYOUT BOUNDARY ─────────────────────────────────────────────
//    Outer edge of the whole site (`layoutBoundary`), already a ring of
//    [x, y] points in drawing-space metres. Draws nothing when absent.
//    Filled in the exact road colour, no stroke, and drawn FIRST so it
//    sits under the whole layout as a backdrop. */
// export default function PlanContent({
//   layout, selected, matches, status, showNumbers, showStatus, hover, setHover, onPick,
// }) {
//   /* ── everything below depends only on `layout`, so it runs once ── */
//   const boundaryD = useMemo(() => {
//     const b = layout.layoutBoundary;
//     return b && b.length > 2 ? pathWithHoles(b) : null;
//   }, [layout]);

//   const pathById = useMemo(() => {
//     const m = {};
//     layout.features.forEach((f) => { m[f.i] = pathWithHoles(f.pts, f.holes); });
//     return m;
//   }, [layout]);

//   const numberSizes = useMemo(
//     () => layout.plots.map((f) => fittedNumberSize(f, 3.2)),
//     [layout]
//   );

//   /* Open-space / amenity pictures. buildSpaceImages was written for the old
//      viewer's features ({ rk, pts, d, raw }); buildLayout's differ, so adapt.
//      Reuses pathById so the clip outline is the exact same path as the shape. */
//   const spaces = useMemo(
//     () => buildSpaceImages(layout.features.map((f) => ({
//       rk: String(f.i), pts: f.pts, d: pathById[f.i], raw: f.doc,
//     }))),
//     [layout, pathById],
//   );

//   /* ── one delegated handler pair instead of two closures per plot ── */
//   const handleOver = (e) => {
//     const n = e.target.getAttribute && e.target.getAttribute('data-plot');
//     if (n) setHover(n);
//   };
//   const handleClick = (e) => {
//     const n = e.target.getAttribute && e.target.getAttribute('data-plot');
//     if (n) onPick(n);
//   };

//   return (
//     <g>
//       {boundaryD && (
//         <path
//           d={boundaryD}
//           fill={KIND.road.fill}
//           fillRule="evenodd"
//           stroke="none"
//           style={{ pointerEvents: 'none' }}
//         />
//       )}

//       <g onMouseOver={handleOver} onClick={handleClick}>
//         {layout.sorted.map((f) => {
//           const k = KIND[f.kind];
//           const isPlot = f.kind === 'plot';
//           const isSel = isPlot && selected === f.name;
//           const dim = isPlot && matches && !matches.has(f.name);

//           let fill = k.fill;
//           if (isPlot) fill = showStatus ? plotStatusFill(status, f.name) : PLAIN_FILL;
//           if (isSel) fill = SOCKET_FILL;   // the raised copy carries the real colour

//           return (
//             <Shape
//               key={f.i}
//               d={pathById[f.i]}
//               plotName={isPlot ? f.name : undefined}
//               fill={fill}
//               stroke={isSel ? '#E9C6F2' : k.stroke}
//               strokeWidth={isSel ? SEL_STROKE : PLOT_STROKE}
//               fillOpacity={dim ? DIM_FILL : 0.92}
//               strokeOpacity={dim ? DIM_EDGE : 1}
//               opacity={hover === f.name && isPlot ? 0.85 : 1}
//             />
//           );
//         })}
//       </g>

//       {/* Open-space / amenity pictures: above the fills, below every label.
//           pointer-events: none inside, so taps and hover behave as before. */}
//       {spaces.length > 0 && <SpaceImagesLayer spaces={spaces} />}

//       {showNumbers && (
//         <NumbersLayer
//           plots={layout.plots}
//           sizes={numberSizes}
//           selected={selected}
//           matches={matches}
//           status={status}
//           showStatus={showStatus}
//         />
//       )}

//       <FeatureLabels features={layout.features} />
//     </g>
//   );
// }



// import React, { useMemo } from 'react';
// import { pathWithHoles } from '../../lib/geometry';
// import { fittedNumberSize, fitFeatureLabel } from '../../lib/labels';
// import {
//   DIM_EDGE, DIM_FILL, DIM_INK,
//   KIND, MAPFONT, MONO, SANS, PLOT_STROKE, SEL_STROKE, SOCKET_FILL,
// } from '../../theme/tokens';
// // Open-space / amenity pictures. Adjust the first path if SpaceImagesLayer lives elsewhere.
// import SpaceImagesLayer from '../SpaceImagesLayer';
// import { buildSpaceImages } from '../../utils/spaceImages';

// /* EVERY plot on the layout, off-white. Change this one constant to
//    recolour the whole layout. */
// const PLAIN_FILL = '#F1ECE2';

// /* ── ROAD NAME SIZE ──────────────────────────────────────────────────
//    ROAD_SCALE : label size as a fraction of the road's inscribed radius
//    ROAD_MIN   : smallest road label drawn
//    ROAD_MAX   : cap, so wide roads stop growing here
//    ROAD_FONT_BOOST : flat amount added on top of everything */
// const ROAD_SCALE = 0.55;   // was 0.55
// const ROAD_MIN = 1.2;     // was 1.2
// const ROAD_MAX = 2.8;     // was 2.8
// const ROAD_FONT_BOOST = 0;

// /* ── plot colour by status: the whole plot block takes the colour ──
//    Booked green, Reserved yellow, Hold orange. Available (and anything not
//    listed, such as part payment) keeps the plain plot colour.
//    Token / Agreement / Sold count as Booked (green). */
// const STATUS_FILL = {
//   booked: '#6FBF94',
//   token: '#6FBF94',
//   agreement: '#6FBF94',
//   sold: '#6FBF94',
//   reserved: '#FFEA00',
//   hold: '#F2A66B',
// };
// const plotStatusFill = (status, name) => {
//   const key = String((status || {})[name] ?? '').trim().toLowerCase();
//   return STATUS_FILL[key] ?? PLAIN_FILL;
// };

// /* ── single plot / feature shape: re-renders only if its own props change ── */
// const Shape = React.memo(function Shape({
//   d, plotName, fill, stroke, strokeWidth, fillOpacity, strokeOpacity, opacity,
// }) {
//   return (
//     <path
//       data-plot={plotName}
//       d={d}
//       fill={fill}
//       fillRule="evenodd"
//       stroke={stroke}
//       strokeWidth={strokeWidth}
//       fillOpacity={fillOpacity}
//       strokeOpacity={strokeOpacity}
//       opacity={opacity}
//       style={{ cursor: plotName ? 'pointer' : 'default' }}
//     />
//   );
// });

// /* ── plot numbers: sizes are precomputed per layout ── */
// const NumbersLayer = React.memo(function NumbersLayer({
//   plots, sizes, selected, matches, status, showStatus,
// }) {
//   return plots.map((f, i) => {
//     if (f.name === selected) return null;
//     const size = sizes[i];
//     if (size < 0.85) return null;   // smaller than this is a smudge, not a number
//     const dim = matches && !matches.has(f.name);
//     const ink = '#1A1208';
//     return (
//       <text
//         key={`n${f.i}`} x={f.lp[0]} y={f.lp[1]} textAnchor="middle" dy="0.35em"
//         fontFamily={MAPFONT} fontSize={size * 0.75} fontWeight="600" fill={ink}
//         fillOpacity={dim ? DIM_INK : 1}
//         style={{ pointerEvents: 'none' }}
//       >
//         {f.label ?? f.name}
//       </text>
//     );
//   });
// });

// /* ── road / space / amenity names: depend only on layout ──
//    A road polygon is long and thin, so its longest edge is the direction
//    the name should run, like "9 MT. WIDE ROAD" on the CAD sheet. */
// const FeatureLabels = React.memo(function FeatureLabels({ features }) {
//   const labels = useMemo(() => features.map((f) => {
//     if (f.kind === 'plot') return null;
//     const label = (f.title || f.name || '').trim();
//     if (!label) return null;
//     const isRoad = f.kind === 'road';
//     const maxSize = isRoad
//       ? Math.min(Math.max(f.ir * ROAD_SCALE, ROAD_MIN), ROAD_MAX) + ROAD_FONT_BOOST
//       : Math.min(Math.max(f.ir * 0.9, 1.2), 3.8);
//     const showArea = !isRoad && f.area > 200;
//     const fit = fitFeatureLabel(f, label, maxSize, showArea ? 1.1 : 0);
//     return fit ? { f, fit, isRoad, showArea } : null;
//   }), [features]);

//   return labels.map((l) => {
//     if (!l) return null;
//     const { f, fit, isRoad, showArea } = l;
//     const { x, y, angle, size, lines } = fit;
//     const ink = KIND[f.kind].ink;
//     const lh = size * 1.15;
//     const total = lines.length * lh + (showArea ? size * 0.9 : 0);
//     const top = y - total / 2 + lh / 2;

//     return (
//       <g
//         key={`l${f.i}`} style={{ pointerEvents: 'none' }} paintOrder="stroke"
//         stroke="rgba(0,0,0,0.45)" strokeWidth={size * 0.028}
//         transform={`rotate(${angle} ${x} ${y})`}
//       >
//         {lines.map((line, i) => (
//           <text
//             key={line + i} x={x} y={top + i * lh} textAnchor="middle" dy="0.35em"
//             fontFamily={isRoad ? MAPFONT : SANS} fontSize={size}
//             letterSpacing={isRoad ? 0 : size * 0.06} fill={ink} fontWeight="600"
//           >
//             {line}
//           </text>
//         ))}
//         {showArea && (
//           <text
//             x={x} y={top + (lines.length - 1) * lh + lh * 0.95} textAnchor="middle" dy="0.35em"
//             fontFamily={MONO} fontSize={size * 0.62} fill={ink} opacity="0.85"
//           >
//             {Math.round(f.area).toLocaleString('en-IN')} m²
//           </text>
//         )}
//       </g>
//     );
//   });
// });

// /* ── THE LAYOUT BOUNDARY ─────────────────────────────────────────────
//    Outer edge of the whole site (`layoutBoundary`), already a ring of
//    [x, y] points in drawing-space metres. Draws nothing when absent.
//    Filled in the exact road colour, no stroke, and drawn FIRST so it
//    sits under the whole layout as a backdrop. */
// export default function PlanContent({
//   layout, selected, matches, status, showNumbers, showStatus, hover, setHover, onPick,
// }) {
//   /* ── everything below depends only on `layout`, so it runs once ── */
//   const boundaryD = useMemo(() => {
//     const b = layout.layoutBoundary;
//     return b && b.length > 2 ? pathWithHoles(b) : null;
//   }, [layout]);

//   const pathById = useMemo(() => {
//     const m = {};
//     layout.features.forEach((f) => { m[f.i] = pathWithHoles(f.pts, f.holes); });
//     return m;
//   }, [layout]);

//   const numberSizes = useMemo(
//     () => layout.plots.map((f) => fittedNumberSize(f, 3.2)),
//     [layout]
//   );

//   /* Open-space / amenity pictures. buildSpaceImages was written for the old
//      viewer's features ({ rk, pts, d, raw }); buildLayout's differ, so adapt.
//      Reuses pathById so the clip outline is the exact same path as the shape. */
//   const spaces = useMemo(
//     () => buildSpaceImages(layout.features.map((f) => ({
//       rk: String(f.i), pts: f.pts, d: pathById[f.i], raw: f.doc,
//     }))),
//     [layout, pathById],
//   );

//   /* ── one delegated handler pair instead of two closures per plot ── */
//   const handleOver = (e) => {
//     const n = e.target.getAttribute && e.target.getAttribute('data-plot');
//     if (n) setHover(n);
//   };
//   const handleClick = (e) => {
//     const n = e.target.getAttribute && e.target.getAttribute('data-plot');
//     if (n) onPick(n);
//   };

//   return (
//     <g>
//       {boundaryD && (
//         <path
//           d={boundaryD}
//           fill={KIND.road.fill}
//           fillRule="evenodd"
//           stroke="none"
//           style={{ pointerEvents: 'none' }}
//         />
//       )}

//       <g onMouseOver={handleOver} onClick={handleClick}>
//         {layout.sorted.map((f) => {
//           const k = KIND[f.kind];
//           const isPlot = f.kind === 'plot';
//           const isSel = isPlot && selected === f.name;
//           const dim = isPlot && matches && !matches.has(f.name);

//           let fill = k.fill;
//           if (isPlot) fill = showStatus ? plotStatusFill(status, f.name) : PLAIN_FILL;
//           if (isSel) fill = SOCKET_FILL;   // the raised copy carries the real colour

//           return (
//             <Shape
//               key={f.i}
//               d={pathById[f.i]}
//               // plotName={isPlot ? f.name : undefined}
//               plotName={isPlot || f.kind === 'amenity' ? f.name : undefined}
//               fill={fill}
//               stroke={isSel ? '#E9C6F2' : k.stroke}
//               strokeWidth={isSel ? SEL_STROKE : PLOT_STROKE}
//               fillOpacity={dim ? DIM_FILL : 0.92}
//               strokeOpacity={dim ? DIM_EDGE : 1}
//               opacity={hover === f.name && isPlot ? 0.85 : 1}
//             />
//           );
//         })}
//       </g>

//       {/* Open-space / amenity pictures: above the fills, below every label.
//           pointer-events: none inside, so taps and hover behave as before. */}
//       {spaces.length > 0 && <SpaceImagesLayer spaces={spaces} />}

//       {showNumbers && (
//         <NumbersLayer
//           plots={layout.plots}
//           sizes={numberSizes}
//           selected={selected}
//           matches={matches}
//           status={status}
//           showStatus={showStatus}
//         />
//       )}

//       <FeatureLabels features={layout.features} />
//     </g>
//   );
// }









import React, { useMemo } from 'react';
import { pathWithHoles } from '../../lib/geometry';
import { fittedNumberSize, fitFeatureLabel } from '../../lib/labels';
import {
  DIM_EDGE, DIM_FILL, DIM_INK,
  KIND, MAPFONT, MONO, SANS, PLOT_STROKE, SEL_STROKE, SOCKET_FILL,
} from '../../theme/tokens';
// Open-space / amenity pictures. Adjust the first path if SpaceImagesLayer lives elsewhere.
import SpaceImagesLayer from '../SpaceImagesLayer';
import { buildSpaceImages } from '../../utils/spaceImages';

/* EVERY plot on the layout, off-white. Change this one constant to
   recolour the whole layout. */
const PLAIN_FILL = '#F1ECE2';

/* ── ROAD NAME SIZE ──────────────────────────────────────────────────
   ROAD_SCALE : label size as a fraction of the road's inscribed radius
   ROAD_MIN   : smallest road label drawn
   ROAD_MAX   : cap, so wide roads stop growing here
   ROAD_FONT_BOOST : flat amount added on top of everything */
const ROAD_SCALE = 0.55;   // was 0.55
const ROAD_MIN = 1.2;     // was 1.2
const ROAD_MAX = 2.8;     // was 2.8
const ROAD_FONT_BOOST = 0;

/* ── plot colour by status: the whole plot block takes the colour ──
   Booked green, Reserved yellow, Hold orange. Available (and anything not
   listed, such as part payment) keeps the plain plot colour.
   Token / Agreement / Sold count as Booked (green). */
const STATUS_FILL = {
  booked: '#6FBF94',
  token: '#6FBF94',
  agreement: '#6FBF94',
  sold: '#6FBF94',
  reserved: '#FFEA00',
  hold: '#F2A66B',
};
const plotStatusFill = (status, name) => {
  const key = String((status || {})[name] ?? '').trim().toLowerCase();
  return STATUS_FILL[key] ?? PLAIN_FILL;
};

/* ── single plot / feature shape: re-renders only if its own props change ── */
const Shape = React.memo(function Shape({
  d, plotName, fill, stroke, strokeWidth, fillOpacity, strokeOpacity, opacity,
}) {
  return (
    <path
      data-plot={plotName}
      d={d}
      fill={fill}
      fillRule="evenodd"
      stroke={stroke}
      strokeWidth={strokeWidth}
      fillOpacity={fillOpacity}
      strokeOpacity={strokeOpacity}
      opacity={opacity}
      style={{ cursor: plotName ? 'pointer' : 'default' }}
    />
  );
});

/* ── plot numbers: sizes are precomputed per layout ── */
const NumbersLayer = React.memo(function NumbersLayer({
  plots, sizes, selected, matches, status, showStatus,
}) {
  return plots.map((f, i) => {
    if (f.name === selected || f.isAmenity) return null;
    const size = sizes[i];
    if (size < 0.85) return null;   // smaller than this is a smudge, not a number
    const dim = matches && !matches.has(f.name);
    const ink = '#1A1208';
    return (
      <text
        key={`n${f.i}`} x={f.lp[0]} y={f.lp[1]} textAnchor="middle" dy="0.35em"
        fontFamily={MAPFONT} fontSize={size * 0.75} fontWeight="600" fill={ink}
        fillOpacity={dim ? DIM_INK : 1}
        style={{ pointerEvents: 'none' }}
      >
        {f.label ?? f.name}
      </text>
    );
  });
});

/* ── road / space / amenity names: depend only on layout ──
   A road polygon is long and thin, so its longest edge is the direction
   the name should run, like "9 MT. WIDE ROAD" on the CAD sheet. */
const FeatureLabels = React.memo(function FeatureLabels({ features }) {
  const labels = useMemo(() => features.map((f) => {
    if (f.kind === 'plot' && !f.isAmenity) return null;   // amenity keeps its title label
    const label = (f.title || f.name || '').trim();
    if (!label) return null;
    const isRoad = f.kind === 'road';
    const maxSize = isRoad
      ? Math.min(Math.max(f.ir * ROAD_SCALE, ROAD_MIN), ROAD_MAX) + ROAD_FONT_BOOST
      : Math.min(Math.max(f.ir * 0.9, 1.2), 3.8);
    const showArea = !isRoad && f.area > 200;
    const fit = fitFeatureLabel(f, label, maxSize, showArea ? 1.1 : 0);
    return fit ? { f, fit, isRoad, showArea } : null;
  }), [features]);

  return labels.map((l) => {
    if (!l) return null;
    const { f, fit, isRoad, showArea } = l;
    const { x, y, angle, size, lines } = fit;
    const ink = KIND[f.kind].ink;
    const lh = size * 1.15;
    const total = lines.length * lh + (showArea ? size * 0.9 : 0);
    const top = y - total / 2 + lh / 2;

    return (
      <g
        key={`l${f.i}`} style={{ pointerEvents: 'none' }} paintOrder="stroke"
        stroke="rgba(0,0,0,0.45)" strokeWidth={size * 0.028}
        transform={`rotate(${angle} ${x} ${y})`}
      >
        {lines.map((line, i) => (
          <text
            key={line + i} x={x} y={top + i * lh} textAnchor="middle" dy="0.35em"
            fontFamily={isRoad ? MAPFONT : SANS} fontSize={size}
            letterSpacing={isRoad ? 0 : size * 0.06} fill={ink} fontWeight="600"
          >
            {line}
          </text>
        ))}
        {showArea && (
          <text
            x={x} y={top + (lines.length - 1) * lh + lh * 0.95} textAnchor="middle" dy="0.35em"
            fontFamily={MONO} fontSize={size * 0.62} fill={ink} opacity="0.85"
          >
            {Math.round(f.area).toLocaleString('en-IN')} m²
          </text>
        )}
      </g>
    );
  });
});

/* ── THE LAYOUT BOUNDARY ─────────────────────────────────────────────
   Outer edge of the whole site (`layoutBoundary`), already a ring of
   [x, y] points in drawing-space metres. Draws nothing when absent.
   Filled in the exact road colour, no stroke, and drawn FIRST so it
   sits under the whole layout as a backdrop. */
export default function PlanContent({
  layout, selected, matches, status, showNumbers, showStatus, hover, setHover, onPick,
}) {
  /* ── everything below depends only on `layout`, so it runs once ── */
  const boundaryD = useMemo(() => {
    const b = layout.layoutBoundary;
    return b && b.length > 2 ? pathWithHoles(b) : null;
  }, [layout]);

  const pathById = useMemo(() => {
    const m = {};
    layout.features.forEach((f) => { m[f.i] = pathWithHoles(f.pts, f.holes); });
    return m;
  }, [layout]);

  const numberSizes = useMemo(
    () => layout.plots.map((f) => fittedNumberSize(f, 3.2)),
    [layout]
  );

  /* Open-space / amenity pictures. buildSpaceImages was written for the old
     viewer's features ({ rk, pts, d, raw }); buildLayout's differ, so adapt.
     Reuses pathById so the clip outline is the exact same path as the shape. */
  const spaces = useMemo(
    () => buildSpaceImages(layout.features.map((f) => ({
      rk: String(f.i), pts: f.pts, d: pathById[f.i], raw: f.doc,
    }))),
    [layout, pathById],
  );

  /* ── one delegated handler pair instead of two closures per plot ── */
  const handleOver = (e) => {
    const n = e.target.getAttribute && e.target.getAttribute('data-plot');
    if (n) setHover(n);
  };
  const handleClick = (e) => {
    const n = e.target.getAttribute && e.target.getAttribute('data-plot');
    if (n) onPick(n);
  };

  return (
    <g>
      {boundaryD && (
        <path
          d={boundaryD}
          fill={KIND.road.fill}
          fillRule="evenodd"
          stroke="none"
          style={{ pointerEvents: 'none' }}
        />
      )}

      <g onMouseOver={handleOver} onClick={handleClick}>
        {layout.sorted.map((f) => {
          const k = KIND[f.kind];
          const isPlot = f.kind === 'plot';
          const isSel = isPlot && selected === f.name;
          const dim = isPlot && matches && !matches.has(f.name);

          let fill = k.fill;
          if (isPlot) fill = showStatus ? plotStatusFill(status, f.name) : PLAIN_FILL;
          if (isSel) fill = SOCKET_FILL;   // the raised copy carries the real colour

          return (
            <Shape
              key={f.i}
              d={pathById[f.i]}
              plotName={isPlot ? f.name : undefined}
              fill={fill}
              stroke={isSel ? '#E9C6F2' : k.stroke}
              strokeWidth={isSel ? SEL_STROKE : PLOT_STROKE}
              fillOpacity={dim ? DIM_FILL : 0.92}
              strokeOpacity={dim ? DIM_EDGE : 1}
              opacity={hover === f.name && isPlot ? 0.85 : 1}
            />
          );
        })}
      </g>

      {/* Open-space / amenity pictures: above the fills, below every label.
          pointer-events: none inside, so taps and hover behave as before. */}
      {spaces.length > 0 && <SpaceImagesLayer spaces={spaces} />}

      {showNumbers && (
        <NumbersLayer
          plots={layout.plots}
          sizes={numberSizes}
          selected={selected}
          matches={matches}
          status={status}
          showStatus={showStatus}
        />
      )}

      <FeatureLabels features={layout.features} />
    </g>
  );
}