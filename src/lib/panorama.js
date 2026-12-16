/* A layout's 360° photo. Nothing has to be typed into Firestore:

   1. VITE_PANORAMAS in .env lists the tile folders (constants.js PANORAMAS);
   2. each folder's panorama.json, written by tools/make-panorama-tiles.py,
      says where the drone was (lat, lng, height, heading), read off the photo;
   3. the photo is matched to the layout (maps/<id>) whose plots it was taken
      over, using the lat/lng corners already stored in that document.

   "Align plots" then saves its result in the same document:

     panorama: {
       aligned: { lat, lng, height, heading, tiltX, tiltY },
       pins: [{ lat, lng, yaw, pitch }],
     }

   The same `panorama` field may also hold src, lat, lng, height, heading, yaw,
   pitch, fov or isEnabled; whatever is there wins over the file. */
import { PANORAMAS } from '../constants';
import { anglesFromDir, dirFromAngles } from './panoramaCamera';

const num = (v, fallback = null) => (
  v == null || v === '' || !Number.isFinite(Number(v)) ? fallback : Number(v)
);

/* how far outside a layout's edge (metres) a photo may be taken and still be its */
const MATCH_WITHIN = 150;
const M_PER_DEG = 111320;
const DEFAULT_HEIGHT = 40;

let loading = null;
/** The listed photos with their panorama.json, fetched once: [{ mapId, src, meta }]. */
export function loadPanoramas() {
  loading ??= Promise.all(PANORAMAS.map(async ({ mapId, src }) => {
    const clean = src.replace(/\/+$/, '');
    try {
      const res = await fetch(panoramaUrl(clean, 'panorama.json'));
      if (!res.ok) throw new Error(String(res.status));
      return { mapId, src: clean, meta: await res.json() };
    } catch (e) {
      console.warn(`360° photo ${clean}: no panorama.json (${e.message})`);
      return { mapId, src: clean, meta: null };
    }
  }));
  return loading;
}

/* bounding box of every plot corner of a layout, in degrees */
function extentOf(mapDoc) {
  let s = Infinity; let n = -Infinity; let w = Infinity; let e = -Infinity;
  (mapDoc?.plots ?? []).forEach((p) => (p.corners ?? []).forEach((c) => {
    const lat = num(c?.lat); const lng = num(c?.lng);
    if (lat == null || lng == null) return;
    s = Math.min(s, lat); n = Math.max(n, lat); w = Math.min(w, lng); e = Math.max(e, lng);
  }));
  return s <= n ? { s, n, w, e } : null;
}

/* metres from a point to that box; 0 inside it */
function distanceTo(box, lat, lng) {
  const dy = Math.max(box.s - lat, 0, lat - box.n) * M_PER_DEG;
  const dx = Math.max(box.w - lng, 0, lng - box.e) * M_PER_DEG * Math.cos((lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

function matchPhoto(mapDoc, photos, box) {
  const named = photos.find((p) => p.mapId && p.mapId === mapDoc.id);
  if (named || !box) return named ?? null;
  let best = null;
  photos.forEach((p) => {
    const lat = num(p.meta?.lat); const lng = num(p.meta?.lng);
    if (p.mapId || lat == null || lng == null) return;
    const d = distanceTo(box, lat, lng);
    if (d <= MATCH_WITHIN && (!best || d < best.d)) best = { p, d };
  });
  return best?.p ?? null;
}

/** For the console: why a layout has no 360° option although photos are listed. */
export function explainNoPhoto(mapDoc, photos) {
  const box = extentOf(mapDoc);
  return photos.map((p) => {
    if (p.mapId) return `${p.src} is tied to map ${p.mapId}, this is ${mapDoc.id}`;
    if (!p.meta) return `${p.src} has no readable panorama.json`;
    if (!box) return 'this layout has no plots with lat/lng corners';
    const d = distanceTo(box, num(p.meta.lat, NaN), num(p.meta.lng, NaN));
    return Number.isFinite(d)
      ? `${p.src} was taken ${Math.round(d)} m outside this layout (limit ${MATCH_WITHIN} m)`
      : `${p.src} has no lat/lng in panorama.json`;
  }).join('; ');
}

const cameraFrom = (c) => {
  const lat = num(c?.lat); const lng = num(c?.lng); const height = num(c?.height);
  if (lat == null || lng == null || !(height > 0)) return null;
  return {
    lat, lng, height, heading: num(c.heading), tiltX: num(c.tiltX, 0), tiltY: num(c.tiltY, 0),
  };
};

/**
 * @param mapDoc  the maps/<id> document
 * @param photos  from loadPanoramas()
 * @returns the layout's panorama, or null when it has none
 */
export function panoramaFor(mapDoc, photos = []) {
  if (!mapDoc) return null;
  const own = mapDoc.panorama ?? {};
  const box = extentOf(mapDoc);
  const photo = matchPhoto(mapDoc, photos, box);
  const src = String(own.src || photo?.src || '').trim().replace(/\/+$/, '');
  if (!src || own.isEnabled === false) return null;

  const p = { ...(photo && (!own.src || photo.src === src) ? photo.meta : null), ...own };
  /* a photo without GPS starts from the middle of the layout; it can be
     aligned from there, but is too rough to show to anyone else */
  const gps = cameraFrom(p);
  const rough = !gps && !!box;
  const camera = gps ?? (box ? {
    lat: (box.s + box.n) / 2, lng: (box.w + box.e) / 2, height: num(p.height, DEFAULT_HEIGHT),
    heading: num(p.heading), tiltX: 0, tiltY: 0, rough: true,
  } : null);

  return {
    src,
    heading: num(p.heading),
    initialView: { yaw: num(p.yaw, 0), pitch: num(p.pitch, -14), fov: num(p.fov, 95) },
    camera,                           // what the photo itself says
    rough,
    aligned: cameraFrom(p.aligned),   // what the align tool worked out
    pins: Array.isArray(p.pins) ? p.pins : [],
  };
}

/* lat/lng cameras and pins ↔ the layout's drawing metres */
export function cameraToDraw(camera, layout) {
  if (!camera) return null;
  const { lat, lng, ...rest } = camera;
  const [x, y] = layout.toDraw(lat, lng);
  return { x, y, ...rest };
}

export const pinsToDraw = (pins, layout) => pins.map((p) => ({
  at: layout.toDraw(Number(p.lat), Number(p.lng)),
  dir: dirFromAngles(Number(p.yaw), Number(p.pitch)),
}));

export function alignmentToDoc(camera, pins, layout) {
  const { x, y, height, heading, tiltX, tiltY } = camera;
  return {
    aligned: { ...layout.toLL(x, y), height, heading, tiltX, tiltY },
    pins: pins.map((p) => ({ ...layout.toLL(...p.at), ...anglesFromDir(p.dir) })),
  };
}

/**
 * Address of one file of a panorama. `src` may be:
 *   'panoramas/abc'        a folder in this project's Firebase Storage bucket
 *   '/pano/abc'            a folder inside public/
 *   'https://cdn.../abc'   a folder on any other host that allows CORS
 */
export function panoramaUrl(src, file) {
  if (/^(https?:\/)?\.{0,2}\//i.test(src)) return `${src}/${file}`;
  const bucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET;
  return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(`${src}/${file}`)}?alt=media`;
}
