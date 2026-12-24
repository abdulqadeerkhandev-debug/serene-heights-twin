# CLAUDE.md — working context for Serene Heights Twin

_Last updated: 2026-12-24. Keep this file current when you finish a feature._

## 1. What this project is

A demo-ready interactive sales gallery for **Serene Heights, 5 Main Boulevard, Gulberg III, Lahore**
(Fatir Developers / DM Consortium). Buyers explore a true-to-scale 3D tower and its Gulberg
surroundings; the sales team manages units, leads and publication from the same build.

- **Live:** https://abdulqadeerkhandev-debug.github.io/serene-heights-twin/
- **Repo:** https://github.com/abdulqadeerkhandev-debug/serene-heights-twin (branch `main`)
- **Local path:** `/Users/abdulqadeerkhan/Documents/Default Project/serene-heights-twin`
- **Deploy:** every push to `main` runs `.github/workflows/deploy.yml` (npm ci → npm run build → GitHub Pages).

## 2. Stack & commands

React 19, TypeScript, Vite 8, Three.js 0.187, @react-three/fiber 9, @react-three/drei 10, Zustand 5
(persist key `serene-heights-demo-v1`), lucide-react, oxlint. No backend, no API keys, no env vars.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # tsc -b && vite build (dist/)
npm run preview  # serves dist/ at http://localhost:4173
npm run lint     # oxlint (14 pre-existing warnings, 0 errors)
npx tsc --noEmit -p tsconfig.app.json
```

## 3. Ground rules (do not break)

- **No new npm dependencies. No backend / API keys.** Everything is static + browser-side.
- **Do not touch `nexora/` or `work/`** (sibling folders of the app).
- Keep the gold/dark visual language (`src/App.css`, Manrope + Cormorant Garamond).
- Asset URLs go through `asset()` (`src/lib/assets.ts`) so the base path `./` keeps GitHub Pages working.
- Docs live as markdown in `docs/`; update the relevant doc + `README.md` when behaviour changes.
- **Sanctioned vs demo data:** unit codes, areas, dimensions, level programme come from the supplied
  24-level drawing set; availability, buyers, prices, progress, leads are demo seed and must be
  labelled demo/indicative in the UI. The June 2026 catalogue's 21-level programme conflicts with the
  24-level drawings; both are disclosed side by side, never silently reconciled.
- **Public (Client) view must never leak hidden units' status** — hidden units read "Status on request"
  and count as "on request" in availability. Team views need PIN `2468` (demo-grade auth only).
- **Level 01 is the only completed / handed-over level.** Other levels are under construction/planned.
- **LG is never silently added** — the sanctioned drawing set starts at Level 01; the 21-level
  catalogue's LG appears only as disclosed comparison.
- Do not claim anything as official that is illustrative dressing.
- Playwright smoke test must stay passing (not runnable in this sandbox, see §8).

## 4. Architecture map

```
src/
  App.tsx, App.css, index.css, main.tsx
  components/
    Header.tsx, ExplorerPanels.tsx (toolbar, FloorPicker, UnitDetail, drive rail)
    PlanViewer.tsx (2D sanctioned plan + hotspots), MassingIllustration.tsx (SVG axonometric)
    TvcTour.tsx, MediaGallery.tsx, HoverCard.tsx, PinModal.tsx, LeadModal.tsx
    DriveHud.tsx, InventoryModal.tsx, AvailabilityBoard.tsx, NexoraModal.tsx
    AdminModal.tsx, CrmModal.tsx, SiteTab.tsx, ContentPages.tsx
  data/
    plans.ts      # PLAN_LEVELS: 24 sanctioned levels, heights, zones, unit rows (demo flags)
    project.ts    # FLOORS / INITIAL_UNITS / ZONES / STATUS_META built from plans.ts
    tvc.ts        # 48-shot launch-film tour, 8 chapters, frame→camera links
    roles.ts, crm.ts, site.ts, gulbergMap.ts
  lib/
    towerLayout.ts   # three.js-free plate arithmetic (see §5)
    street.ts        # shared street cross-section + forecourt furniture (single source of truth)
    rampLayout.ts    # ramp lanes / lap / grade arithmetic (three-free)
    ramp.ts          # Catmull-Rom ramp drive curve
    driveGround.ts   # drivable ground union + solid furniture + clampGround()
    drive.ts         # HUD copy/helpers for drive
    availability.ts  # floorAvailability / counts (masking-aware)
    units.ts, time.ts, tenant.ts, media.ts, assets.ts, nexora.ts
    retail.ts        # UNTRACKED WIP for premium shop showcase (see §7)
  store/useProjectStore.ts   # Zustand store: selection, camera goals, xray, reveal, drive, roles, CRM, persist
  three/
    Scene.tsx        # Canvas, CameraRig, SceneContent, SkyDome, ProceduralEnvironment, SiteContext
    Tower.tsx        # 24 level plates: ShopPlate, ParkingDeck, ResidencePlate, RoofPlate, Crown,
                     #   picking, FadeContext / Std / Basic / ghostTint
    Xray.tsx         # XrayLevel / XrayGhost wire layout + Html floor tags
    facade.ts        # procedural canvas textures (stone, bronze, retail glazing, slots, louvre, signage)
    Vehicle.tsx      # drive physics + CarBody + camera ownership while driving
    Ramp.tsx         # swept switchback ramp geometry
    Traffic.tsx, GulbergContext.tsx, GpuFallback.tsx
public/
  assets/home/hero-{front,perspective,brand,close,prime}.jpg   # developer renders
  assets/tvc/frames/frame-01..48.jpg, assets/plans/level-XX.png, tenant.json
docs/  ADMIN-CONTROL, COMPETITIVE-PITCH-ANALYSIS, CRM-INTEGRATION-ANALYSIS, DEPLOYMENT,
       GULBERG-CONTEXT, NEXORA-INTEGRATION, PLUG-AND-PLAY, RAMP-AND-MASSING, ROLES-AND-VISIBILITY, TVC-TOUR
```

## 5. Key numbers & conventions (metres; site frame: x along boulevard, z into plot, y up)

- **Tower plate:** 94′ × 256′ → `TOWER_WIDTH` 78.03 (x), `TOWER_DEPTH` 28.65 (z), `HALF_W` 39.015,
  `HALF_D` 14.325, `FRONT_FACE = +HALF_D` (boulevard side, +z), `PASSAGE_W` 2.44, `BANK_DEPTH` ≈ 13.1,
  `FT = 0.3048`.
- **24 levels** (`STACK`, index 0 = L01): L01 shops (h 4.4, only completed), L02–L06 shops (h 3.9),
  L07 shops + sky garden (h 4.2), L08–L17 parking (h 2.7), L18–L23 residences (h 3.5), L24 roof (h 4.4).
  `BUILDING_HEIGHT` ≈ 80.5.
- **78 shops / showrooms on L01–L07** (L01 14 shops; others 10–11; units 464–4,772 sq ft).
  68 residences on L18–L23. L08–L17 parking only.
- **Bays:** `layoutBays(floor, units)` splits units into front (`side: +1`, boulevard) and rear
  (`side: -1`) banks and lays them across the 256′ frontage at true scale. Front bays on L01–L07
  are 7 per level at x = ±33.4, ±22.3, ±11.1, 0 (11.0 m wide each). Each level's bay group sits at
  `[bay.x, 0, bay.z]`; outer face at `bay.z + bay.side * bay.depth / 2`.
- **`unitWorldCenter(unitId, units)`** gives zoom targets; `stackItemFor(floorId)` gives level centre.
- **Street cross-section** (`src/lib/street.ts`): tower face z=14.33 → forecourt → kerb z=24.0 →
  near service road 24.2–31.4 → verge → near carriageway 33.4–41.0 → median 41.0–43.8 → far
  carriageway 43.8–51.4 → verge → far service road 53.4–60.6 → far footpath 60.6–64.4.
  Plot half-width ±47. Entrance cut: `ENTRANCE.halfWidth` 7.0, canopy z 15.4–22.4 at y 3.6.
  Forecourt planters x = −33, 33, 40 (z 21.6); palms z 22.8 at x = −35, −24, −14, 16, 26, 36, 44;
  courtyard trees (40, 17), (31, 19.4); canopy columns at x = ±5.4, z = 16.6 / 21.2.
- **Ramp:** switchback in the 8 m west strip (between x = −39 and −47); lanes x = −45.3 / −41.2,
  z −10.5 … 10.5, hairpin radius 2.05 (derived), lap ≈ 54.9 m, rise 2.83 m (to L08) / 2.7 m above,
  grade ≈ 5.2 % / 4.9 %. Lands only on parking decks L08–L17 (`RAMP_DOOR` z 5.6–10.6 in west wall).
- **Drivable ground** (`driveGround.ts`): union of ROAD (z 24.7–30.9), GATE (x ±6.05, z 22.38–25.3),
  COURT (x −46.05…19.0, z 17.5–22.88), APRON (x −46…−40, z 12.8–22.88); the car is two circles
  r 1.02 at ±1.12 along its axis; furniture (columns, bollards, palms, trees, planters, kerbs) is
  solid. `DRIVE_START = { x: -78, z: 26.1, heading: π/2 }` (heading 0 = +z, π/2 = +x, π = −z).
- **Camera goals** (store `cameraGoal`, `cameraFocus`, `cameraNonce`; rig in `Scene.tsx`):
  `overview` (OVERVIEW_TARGET/OFFSET), `front` (`FRONT_TARGET` = (0, 33, 0), `FRONT_OFFSET` = (5, 15, 208)),
  `floor` (`FLOOR_OFFSET` = (4.6, 6.6, 38); narrow variant for portrait), `unit` / `spot`
  (preserve current camera→target direction and zoom to `cameraFocus` at `distance`), `drive`
  (camera owned by `VehicleDrive`). Canvas fov 38, ACES tone mapping, exposure 1.08.
  Changing goal always bumps `cameraNonce`. Toggling X-ray must never move the camera.
- **X-ray:** `XrayLevel` (slab outline, bays, parking columns, roof parapet/helipad ring; gold
  available, pale steel reserved, dim sold, neutral grey hidden) + clickable Html floor tags
  (`.xray-tag`). Orbit X-ray = blueprint backdrop (`gridHelper`, street hidden); drive X-ray keeps
  street. `FloorGeometry` is skipped when `xray !== 'off'`.

### Rendering conventions in `Tower.tsx`

- `FadeContext { fade, shell }`: ghosting is done by **opaque tinting** (`ghostTint(color, fade)`), not
  alpha stacking. Materials must be created through `Std` (meshStandardMaterial) or `Basic`
  (meshBasicMaterial) so they obey fade/shell. `shell` marks envelope geometry that X-ray can fade.
- Glass planes sit 40–100 mm proud of the wall (never coplanar). Glow comes from low-intensity
  `emissiveMap` textures, not big flat emissive faces (avoids "light bulb" aliasing when orbiting).
- `ShopPlate` currently: L01 front = glazed base (`retailGlazing` texture, sign band); L02–L07 front =
  pale stone volume + `GlazingSlots` + 4 bronze `Fin`s; rear bays = stone box + party mullion;
  each level gets a boulevard canopy band + warm strip; L03 planted ledge; L07 sky-garden terrace
  (planters, trees, glass balustrade); `SlabBand` on every level.
- Picking: per-bay invisible pick boxes (`showUnitPicks`) call `zoomToUnit`; `FloorRimPick` (slab rim)
  opens the level (`selectFloor` / `zoomToSpot` in X-ray); hover sets `hoveredFloorId`. Selected bay
  shows gold `Edges`; active/hovered level gets edge highlight; `reveal` adds a status-tinted glow
  plane and (residences) Html pins.
- `ParkingDeck`: open-sided decks, columns, louvre east end, ramp-door opening west end, service
  wall rear, core at west, 12 parked `Car`s in two rear rows, bronze fascia + warm strip.
- Drive: `VehicleDrive` owns camera; `E`/`Q` climb/descend the ramp; `zonePrompt` gives per-zone copy;
  tower/bays remain clickable in drive; right rail shows `FloorPicker` (shops L01–L07, residences
  L18–L23 with availability counts) until something is selected; `stopDrive` keeps the inspection
  goal/focus so the orbit camera glides to the selected floor/unit/spot.

## 6. What has been done (commit history, oldest → newest)

| Commit | Summary |
| --- | --- |
| `6e9fcf8` | Initial 3D sales gallery (hover floor ID, leads, CRM demo, roles, Pages deploy) |
| `1df8524` | 24-level sanctioned inventory, 2D plan view, real Gulberg context, roles/approvals, admin, Nexora |
| `5a9237b` | Levels rail shows actual 24 levels |
| `bf73e3b` | Copy pass: price/area disclosure matches drawings; no "office floor" wording |
| `a2a50a0` | Map labels: Liberty Roundabout, Kalma Chowk names |
| `818e4ce` | Bake script + docs follow landmark/road label scheme |
| `16e28c1` | TVC tour stage view + pending workspace updates |
| `0e3fab2` | Nexora: LG and named-level stock answers, no answer truncation |
| `5613355` | Rebuilt street & switchback ramp, redesigned tower envelope, 3D SVG massing illustration |
| `de85c65` | Massing illustration read-only in rail and project page |
| `36743af` | Ramp loop closed, every deck landing on its slab, massing stage tuned |
| `86282f0` | **Drive-stuck fix:** street-level drivable ground as a union of rectangles; hit response scrubs speed; `driveGround.ts`; docs |
| `77c4776` | **X-ray 3D line layout** + **tap-to-zoom** (`unit`/`spot` goals, `cameraFocus`, `zoomToUnit`/`zoomToSpot`, FloorPicker, FloorRimPick, per-bay picks) + **shop inspection while driving** (`stopDrive` keeps selection, X-ray `clearFloor` doesn't move camera, `src/three/Xray.tsx`, `towerLayout.ts`); docs + README updated |

Verified after `77c4776`: `tsc --noEmit -p tsconfig.app.json` clean, `npm run lint` 14 pre-existing
warnings, `npm run build` ✓, throwaway Vite-SSR harnesses (`store`, `panels`, `verify` drive path,
`path` ramp curve, `load3d`) all passing.

## 7. Pending / next work

### A. Premium retail showcase (current ask — NOT implemented; only notes + WIP data file)

User wants the L01–L07 shop floors to look like the developer's hero renders and the
"LEVELS 01–07 · 78 SHOPS" reference image:

- double-height glazed shop cases (split over two storeys) with **slim black/bronze mullions**,
  glass corner wrap, premium reflective glass;
- **real 3D dummy-shop interiors** behind the glass, visible when zoomed (not baked flat facade
  textures): warm ceiling light strips, track spotlights, mannequins, clothing racks, display
  tables/plinths, café counters, shelving, potted plants, interior signage;
- **brand signage** on shopfront fascias (film names used as demo labels: CROSS STITCH, COFFEE
  ABODE, SAPPHIRE, HOT, MOON; more demo names in `retail.ts` — clearly marked illustrative, not a
  tenancy schedule);
- **cars parked at the shopfronts** (forecourt, under the retail canopy) and retail parking — the
  reference shows dark sedans/SUVs lined up along the glass and a parking aisle with bay markings;
- **perspective matching the image-2 renders** (`public/assets/home/hero-perspective.jpg` = boulevard
  3/4 view, `hero-brand.jpg` = arrival/signage, `hero-close.jpg` = double-height glazed shopfront
  detail with cars, `hero-prime.jpg` = corner perspective, `hero-front.jpg` = frontal). Consider a
  street-level / 3/4 shopfront camera standpoint and framing the selected shop floors like these
  renders.

Reference images the user attached earlier (not stored in the repo): a 2-storey corner glass case
with mannequins/racks/tables/plants, warm ceiling coves, "CROSS STITCH" signage, parked cars in
front; and the MediaGallery screenshot of the four hero renders.

Suggested approach (not yet started):
- New `src/three/Retail.tsx` (or extend `ShopPlate` in `Tower.tsx`) + branded fascia textures via
  `facade.ts` (canvas-generated, cached, no binary assets) + per-shop-kind prop sets in a
  three-free helper.
- Keep `Std`/`Basic` materials so `FadeContext` ghosting and X-ray hiding keep working; keep glass
  proud of walls; watch mesh count (49 front bays × props) — memoise/instance where sensible.
- Reuse/extend a nicer parked-car model (`Vehicle.tsx` `CarBody` is not exported; `Tower.tsx` `Car`
  is the simple deck car).
- Update `docs/RAMP-AND-MASSING.md` elevation table (currently: L01 glazed base, L02–L07 pale stone
  slots) and `README.md`.

**WIP file (untracked, not imported anywhere yet):** `src/lib/retail.ts` — `SHOP_BRANDS`,
`SHOWROOM_BRAND`, `shopForBay({ floorIndex, level, side, unitId, rank })`, `SHOWROOM_UNITS`,
`FORECOURT_CARS` (9 display-car specs at x −35.2…28.2, z 16.15, rotation ±π/2; rotate parallel to
frontage), `DISPLAY_CAR_SIZE`. Note: if cars are placed at z 16.15, check clearance against the
drivable forecourt (player car body can reach z ≈ 16.48 at the COURT south limit of 17.5); either
pull them to z ≈ 15.4–15.6 or add them as solid boxes in `driveGround.ts` and re-run the drive
harness. Avoid the entrance axis (|x| < 9), canopy columns, bollards, palms, planters and trees.

### B. Older pending asks (user mentioned earlier, not started)

1. **Smarter Nexora** for inventory/stock: answer "which building, what portion is selling fast"
   (currently stock-by-floor works; sales-velocity framing does not).
2. **Branded shop pictures** as pieces of the building — e.g. a shop like Tim Hortons shown with
   its real signage/look as part of the 3D facade.
3. **Twin-shop concept** in the project/booking data: G + L01 (or L01 + L02) booked together with
   internal stairs and front glass as a single 2-storey unit, so the inventory/booking flow can
   offer a double-height flagship. (The reference shop showcase is a visual example of the same
   idea.)

## 8. Environment constraints & gotchas

- **No WebGL in the sandbox:** in-app browser reports `webgl: false` (`.gpu-fallback`),
  Playwright Chromium / headless Chrome fail. New 3D visuals cannot be screenshot locally; the user
  confirms visuals in a real browser. Playwright smoke can't run here — keep it passing by not
  breaking existing selectors/texts.
- **Preview:** a `vite preview` server may be running on `http://localhost:4173` serving `dist/`
  (rebuild with `npm run build` after changes); no dev server on 5173 unless started.
- **Push:** GitHub was unreachable earlier (DNS) and `gh` token invalid; it worked again on
  2026-12-24. After committing, run `git push origin main` and check `git status -sb`.
- **SSR harnesses** (throwaway, in `/private/var/folders/dv/b32g7qtn0qv8xyp82ttk90b80000gn/T/opencode/verify/`):
  `store.mjs`, `panels.mjs` (needs `React.useSyncExternalStore = (_s, getSnapshot) => getSnapshot()`
  patch so zustand SSR reads live state; toolbar text is split by React comments, e.g.
  `X-ray <!-- -->on`), `verify.mjs` (drive path vs `driveGround`), `path.mjs` (ramp curve),
  `load3d.mjs` (Vite `ssrLoadModule` of Xray/Tower). They use Vite's
  `createServer({ root, middlewareMode: true, appType: 'custom' })` + `ssrLoadModule`.
- **Zustand persist** v6 key `serene-heights-demo-v1` — schema changes may need a version bump.
- **GitHub Pages** uses relative base (`./`) via `asset()`; never hard-code `/assets/...`.
- **Team PIN** `2468` (demo). **Demo data** clearly labelled; prices indicative.
- **Windows/values to remember:** `FRONT_FACE = HALF_D`; `bayFace(bay) = bay.z + bay.side * bay.depth/2`;
  `STACK` index 0 = L01; floor ids lowercase `l01`…`l24`; unit ids `l{level}-{code}`.
