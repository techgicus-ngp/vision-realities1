
const parseIds = (v) =>
  String(v ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

// Firestore document IDs (in the `maps` collection) that employees and
// guests are allowed to browse/open.
export const ALLOWED_MAP_IDS = parseIds(import.meta.env.VITE_ALLOWED_MAP_IDS);

// The "Garden + Clubhouse" map gets special colours for amenity/garden areas.
export const GARDEN_CLUBHOUSE_MAP_ID = (import.meta.env.VITE_GARDEN_CLUBHOUSE_MAP_ID ?? '').trim();

// Plot numbers that sit on a 12 m road (every other plot is treated as 9 m).
// No such list yet, so it is empty and the "Road" tile and "Road width"
// filter stay hidden. To use them, list the plot numbers here, e.g. new Set(['95', '96']).
export const PLOTS_ON_12M_ROAD = new Set([]);
export const HAS_ROAD_WIDTHS = PLOTS_ON_12M_ROAD.size > 0;

// Fixed booking/token tiers → days the plot is held. Must stay in sync with
// the admin app's BookingService.kTokenTiers.
export const BOOKING_AMOUNT_TIERS = [
  [5000, 7],
  [11000, 11],
  [21000, 15],
  [50000, 30],
];

export const PAYMENT_MODES = ['Monthly', 'Seasonal'];
export const EMI_MONTH_OPTIONS = [6,9,12];
export const DOWN_PAYMENT_OPTIONS = [
  // ['10%', 'Down Payment  10%'],
  ['20%', '20% -Down Payment'],
  ['25%', '25% -Down Payment  '],
  ['30%', '30% -Down Payment'],
  ['50%', '50% -Down Payment'],
];

/* Everything below comes from .env so the same code can be re-branded per client. */
const env = (key, fallback = '') => {
  const v = import.meta.env[key];
  return v === undefined || String(v).trim() === '' ? fallback : String(v).trim();
};

export const BRAND = {
  name: env('VITE_APP_NAME', 'Vision Realty Group'),
  shortName: env('VITE_APP_SHORT_NAME', 'VRG'),
  portalLabel: env('VITE_APP_PORTAL_LABEL', 'Associate Portal'),
  tagline: env('VITE_APP_TAGLINE'),
  logo: env('VITE_APP_LOGO', '/logo.png'),
  logoMark: env('VITE_APP_LOGO_MARK', '/logo-mark.png'),
  banner: env('VITE_APP_BANNER', '/assets/vrg-banner.jpg'),
  address: env('VITE_COMPANY_ADDRESS'),
  phone: env('VITE_COMPANY_PHONE'),
};
export const BRAND_NAME_UPPER = BRAND.name.toUpperCase();

export const COLLECTIONS = {
  users: env('VITE_COLLECTION_USERS', 'vision_user'),
  maps: env('VITE_COLLECTION_MAPS', 'maps'),
  quotations: env('VITE_COLLECTION_QUOTATIONS', 'quotations_vision'),
  siteVisits: env('VITE_COLLECTION_SITE_VISITS', 'site_visits_vision'),
};

// 360° photos, comma-separated. Each entry is a tile folder ("/pano/DJI_0863"), matched to the
// layout it was taken over by location, or "mapId=/pano/DJI_0863" to tie it to one layout by hand.
export const PANORAMAS = parseIds(env('VITE_PANORAMAS')).map((entry) => {
  const i = entry.indexOf('=');
  return i < 0
    ? { mapId: null, src: entry }
    : { mapId: entry.slice(0, i).trim(), src: entry.slice(i + 1).trim() };
});
// true = clients see the plots, marked "approximate", before an admin has aligned the photo.
export const PANORAMA_SHOW_UNALIGNED = env('VITE_PANORAMA_SHOW_UNALIGNED', 'true') !== 'false';

// Firebase Storage folder that site-visit selfies are uploaded to.
export const SITE_VISITS_STORAGE_FOLDER = env('VITE_STORAGE_SITE_VISITS_FOLDER', 'site_visits');

export const SESSION_KEY = env('VITE_SESSION_KEY', 'vrg_session_user');

// Accounts seeded on first launch (see authService.ensureAdminExists).
export const DEFAULT_ACCOUNTS = [
  {
    name: env('VITE_DEFAULT_ADMIN_NAME', 'Admin'),
    email: env('VITE_DEFAULT_ADMIN_EMAIL', 'admin@gmail.com'),
    password: env('VITE_DEFAULT_ADMIN_PASSWORD', 'admin@1223'),
    role: 'admin',
  },
  {
    name: env('VITE_DEFAULT_GUEST_NAME', 'Guest'),
    email: env('VITE_DEFAULT_GUEST_EMAIL', 'guest@visionrealtygroup.com'),
    password: env('VITE_DEFAULT_GUEST_PASSWORD', 'guest@pass'),
    role: 'guest',
  },
];
