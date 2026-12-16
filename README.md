# Vision Realty Group (React)

React + Vite associate portal (originally ported from a Flutter app) (login/roles, layout maps, quotations + print, site visits).
It talks to the **same Firebase project** (same collections), so existing data keeps working.

## Run
```bash
npm install
cp .env.example .env   # fill in Firebase web config, Google Maps key, brand + collection names
npm run dev
npm run build          # outputs dist/ (firebase.json already points hosting at it)
```

## Where things are
| Flutter | React |
|---|---|
| `main.dart` / `sessionNotifier` | `src/App.jsx`, `src/context/SessionContext.jsx` |
| `services/*` | `src/services/*` (Firestore/Storage, same collection names) |
| `models/*` | `src/models/*` |
| `login_screen`, `register_employee_screen` | `LoginScreen.jsx`, `RegisterScreen.jsx` |
| `guest_home`, `employee_home` | `GuestHome.jsx`, `EmployeeHome.jsx` (+ `MapsTab`, `QuotationsTab`, `SiteVisitTab`) |
| `map_viewer_screen`, `plot_view_sheet` | `MapViewerScreen.jsx`, `PlotDetails.jsx`, `components/SelectedDimensionOverlay.jsx`, `utils/planGeometry.js` |
| `create_quotation_screen` | `CreateQuotationScreen.jsx` + `utils/quotationCalc.js` |
| `quotation_detail_screen`, `quotation_pdf` | `QuotationDetailScreen.jsx`, `QuotationPrintScreen.jsx` (browser print → Save as PDF) |

## Differences from the Flutter app
- Map: SVG masterplan drawn on a Google Maps `OverlayView` (local-metre projection, aligned road labels, CAD dimension lines for the selected plot, animated camera, compass/zoom, dark-glass HUD) instead of the Flutter tile renderer. Colours come from `utils/plotHelpers.js` (`AC`).
- Public share link: `/share/:mapId` opens a read-only map with sale status hidden.
- PDF: print-styled A4 pages (English / Hindi) using the browser print dialog.
- Map edit mode (boundary editing / delete plot) and the brochure preview are not included.
- Selfie capture uses the browser camera/file picker; address comes from browser geolocation + OpenStreetMap Nominatim reverse geocoding.
- Plot detail sheet uses the same 12m/9m plot list as the map screen (the Flutter sheet had a different, older list).
- Kept as-is from Flutter: detail screen says "Agreement Amount (20%)" and "Registration (0%)".

## 360° view with clickable plots
A layout with a 360° photo gets a "Map | 360° View" switch, and an "Open 360° View" button on its card. The plots drawn on the
photo are the same `plots[]` the Google map uses, so numbers, shapes and booking status are always the same in both.

### Setup
```
VITE_PANORAMAS=/pano/DJI_0863
```
Nothing has to be added in Firestore. The drone's position is in the photo's `panorama.json`, and it is matched to the layout
whose plot corners (from `maps/<mapId>`) it was taken over, or within 150 m of. To tie a photo to a layout by hand, write
`VITE_PANORAMAS=<mapId>=/pano/DJI_0863`. Separate several photos with commas.

Then sign in as an admin, open the layout, choose 360° View and press "Align plots". Drag four or more plot corners, spread around
the drone, onto the matching spots in the photo, and save. Until then clients see the plots marked "approximate"; set
`VITE_PANORAMA_SHOW_UNALIGNED=false` to hide them instead. The result is saved in `maps/<mapId>.panorama`.

### Adding another photo
```bash
pip install pillow
python tools/make-panorama-tiles.py photo.jpg public/pano/<name>
```
Add `/pano/<name>` to `VITE_PANORAMAS`, then rebuild. Tiles can also live in Firebase Storage: upload the folder to
`panoramas/<name>` and list `panoramas/<name>` (no leading slash). For that, deploy `storage.rules` once, put your domain in
`storage-cors.json` and run `gcloud storage buckets update gs://<bucket> --cors-file=storage-cors.json`.

### How it works
- `lib/panoramaCamera.js`: ground point ↔ direction in the photo, and the fit used by "Align plots"
- `lib/panorama.js`: finds a layout's photo; reads and writes the alignment in Firestore
- `components/panorama/PlotLayer.jsx`: draws the plots and finds the one under a tap. All colours, line widths (in metres)
  and fill strengths are in the `FILL`, `SPACE` and `LINE` tables at the top of the file
- `components/panorama/labels.js`: how big each plot number is; numbers are fixed to the middle of their plot
- `components/panorama/groundInk.js`: lines and road names that follow the ground's perspective
- `lib/siteOutline.js`: the layout's outer edge (from `layoutBoundary`, or worked out from the plots when a map has none)
- `components/panorama/PanoramaScreen.jsx`: the full-screen view and the align panel

The ground is treated as flat. On a slope, plots away from the aligned corners will be slightly off.

## Security notes (inherited from the Flutter app)
Passwords are stored in plain text in Firestore, default admin/guest credentials are hard-coded in
`authService.js`, and `storage.rules` allows public read/write. Fix before production
(e.g. Firebase Authentication + proper Firestore/Storage rules).

## Configuration (.env)
Brand name, logo/banner paths, Firestore collection names, the Storage folder, the session key and the
default admin/guest accounts are all read from `.env` (see `.env.example`). Nothing client-specific is
hard-coded in `src/`. `firebase.json` cannot read env vars, so change `hosting.site` there by hand.

## Disabled features (kept in the code)
**Quotations** and **Site Visits** are switched off for this client. The code is still there, just commented out
and marked `QUOTATIONS` / `SITE VISITS`:
- `src/screens/EmployeeHome.jsx` – imports, `TABS`, KPI cards, tab content
- `src/App.jsx` – imports and `/quotations/*` routes
- `src/screens/PlotDetails.jsx` – "Generate Quotation" button
