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
npm run lint     # oxlint (about 25 warnings, 0 errors)
npx tsc --noEmit -p tsconfig.app.json
```

## 3. Ground rules (do not break)

- **No new npm dependencies. No backend / API keys.** Everything is static + browser-side.
- **Do not touch `work/`** (sibling folder). `nexora/` is a separate project the owner opened for work on 2026-12-24; it has its own README.
- Keep the gold/dark visual language (`src/App.css`, Manrope + Cormorant Garamond).
- Asset URLs go through `asset()` (`src/lib/assets.ts`) so the base path `./` keeps GitHub Pages working.
- Docs live as markdown in `docs/`; update the relevant doc + `README.md` when behaviour changes.
- **Sanctioned vs demo data:** unit codes, areas, dimensions, level programme come from the supplied
  24-level drawing set; availability, buyers, prices, progress, leads are demo seed and must be
  labelled demo/indicative in the UI. The June 2026 catalogue's 21-level programme conflicts with the
  24-level drawings; both are disclosed side by side, never silently reconciled.
- **Public (Client) view must never leak hidden units' status** — hidden units read "Status on request"
  and count as "on request" in availability. Team views need PIN `2468` (demo-grade auth only).
- **Level 01 (LG): grey structure complete; G slab is next (owner, 2026-12-24).** Nothing is handed over. In code its
  status id is still `completed`, shown as "Grey structure complete". Upper-floor progress figures are demo.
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
    CameraPlanner.tsx, PlayPads.tsx  # camera planner; see-through stick and buttons
    GuidedTour.tsx, TvFull.tsx  # tour bar; TV film over the whole screen
    TvcTour.tsx, MediaGallery.tsx, HoverCard.tsx, PinModal.tsx, LeadModal.tsx
    ViewControls.tsx # clean view (H), floor bar, security-camera card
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
    levelParts.ts    # every part of a level: drawn and collided from one list
    interiors.ts     # illustrative shop and apartment furniture
    entrance.ts      # front ramps, steps, wells, ENTRY_FLOW (in/out direction)
    showcase.ts, terrace.ts  # the view that moves by itself; sample roof restaurant
    record.ts        # photos and videos of the 3D view, saved to Downloads
    heli.ts          # the helicopter's flight, collisions and way home
    ground.ts, playSim.ts, lifts.ts   # surfaces, car/walker/autopilot, lifts (three-free)
    liberty.ts       # bend from Liberty Roundabout, service-road split, two U-turns
    crowd.ts, tv.ts, tvSet.ts, tour.ts  # people near the visitor, the TV in homes, the self-running tour
    cctv.ts          # illustrative security cameras, cable runs, view state
    wayfinding.ts    # signs, floor arrows, door plates and floor tags for every level
    cameraPlan.ts    # what cameras see: lens maths, blind spots, best positions (common areas only)
    settings.ts, sound.ts, roomLights.ts  # drive settings, generated sound, lamps near a walker
    network.ts       # cables, devices, rack list and tour steps for the network views
    landmarks.ts     # corner mall, Centre Point, red offices, CBD towers/sign, underpass path + drivable depth
    daylight.ts      # Lahore sun position in scene axes, sunrise/sunset, time-of-day store
    shopNames.ts     # shop-front names (only those on the developer's renders)
    cityFill.ts      # unnamed low-rise filler around the OSM buildings
    drive.ts         # HUD state and helpers for drive/walk
    availability.ts  # floorAvailability / counts (masking-aware)
    units.ts, time.ts, tenant.ts, media.ts, assets.ts, nexora.ts
    retail.ts        # UNTRACKED WIP for premium shop showcase (see §7)
  store/useProjectStore.ts   # Zustand store: selection, camera goals, xray, reveal, drive, roles, CRM, persist
  three/
    Scene.tsx        # Canvas, CameraRig, SceneContent, SkyDome, ProceduralEnvironment, SiteContext
    Tower.tsx        # merged level geometry, picking, level tag
    Xray.tsx         # OpenFloor: the one opened level with unit tags
    Daylight.tsx, dayNight.ts  # sky, sun, moon, reflections, lamps; onNight() for anything that lights up
    Liberty.tsx, Cctv.tsx, Network.tsx  # drawing for liberty.ts, cctv.ts and network.ts
    District.tsx     # landmarks and the CBD underpass
    Signs.tsx        # facade logo and shop names
    cars.tsx         # loads public/assets/cars/*.car; parked, traffic and the visitor's car
    kit.ts, Merged.tsx  # materials and the merged-geometry builder
    Furniture.tsx, Barriers.tsx  # scanned furniture (rooms.glb), suggested ramp barriers
    People.tsx, Tv.tsx  # Rocketbox people and guard (public/assets/people); the TV picture
    Player.tsx       # drive/walk camera, keys, HUD feed (window.__play in dev)
    Site.tsx            # plot, street, planting
    Traffic.tsx, GulbergContext.tsx, GpuFallback.tsx
public/
  assets/home/hero-{front,perspective,brand,close,prime}.jpg   # developer renders
  assets/tvc/frames/frame-01..48.jpg, assets/plans/level-XX.png, tenant.json
docs/  WHAT-WE-NEED (open requests), BUSINESS-GUIDE, ADMIN-CONTROL, COMPETITIVE-PITCH-ANALYSIS, CRM-INTEGRATION-ANALYSIS, DEPLOYMENT,
       GULBERG-CONTEXT, NEXORA-INTEGRATION, PLUG-AND-PLAY, RAMP-AND-MASSING, ROLES-AND-VISIBILITY, TVC-TOUR
```

## 5. Key numbers & conventions (metres; site frame: x along boulevard, z into plot, y up)

- **Tower plate:** 94′ (x, along the boulevard) × 256′ (z, into the plot). `FRONT_FACE` 14.33,
  `REAR_FACE` ≈ −63.7, `FT = 0.3048`. Sheet frame in feet: `fx` 0–94, `fz` 0 (rear) – 256 (front);
  convert with `wx/wz/sheetX/sheetZ`.
- **24 levels** (`STACK`, index 0 = L01): L01 is the lower ground (LG, floor y −2.4), **L02 is the ground
  floor** (G, `STREET_INDEX` 1, floor y 1.7), L03–L07 shops, L08 open hall, **L09–L13 parking**, L14–L17 open
  halls, L18–L23 residences, L24 roof. Storey heights are assumed.
- **78 shops** on L01–L07 and **68 residences** on L18–L23. Codes and areas are from the drawings.
- **Entrance** (`entrance.ts`): left ramp down to LG, right ramp up to G, both 1:5. Cars go in right and
  out left (`ENTRY_FLOW`, the owner's description; sheet 02's passage arrows run the other way).
- **One parts list:** `levelParts(index)` feeds rendering, X-ray and collision. Change it there only.
- **Two-storey sample shops:** `SHOP_PAIRS` 57+88 and 36+67, with own stair and lift; labelled sample.
- **Driving and walking:** `playSim.ts` (three-free) with `ground.ts` and `lifts.ts`; `Player.tsx`
  owns the camera. See `docs/RAMP-AND-MASSING.md`.
- **X-ray** opens one floor (`OpenFloor` in `Xray.tsx`); it must not move the camera.
- **Doors on L01 and L02:** `unitDoor` slides a door along to clear the heavy hall columns (`HALL_COLUMNS`); on G it must also stay behind the entrance steps.
- **Corner shops:** `flagship()` in `interiors.ts` (illustrative). Their furniture also shows from the street (`front` in `Furniture.tsx`); figures and statues are in `decor.glb`.
- **Trees:** `src/three/trees.ts` builds them; textures in `public/assets/trees`. The facade pine is `FacadePine` in `Tower.tsx`.
- **Guard:** greets once per arrival (`guardGreets`) and salutes the visitor's car and service-road traffic (`serviceRoad`); the arm is posed over the idle clip by `saluteArm`.
- **Opening view:** camera goal `entrance` (`doorPose` in `Scene.tsx`); `resetView` returns to it, `showWhole` gives the old three-quarter view. Side panels start
  closed (`panelsWanted`), and `useNeighbours` hides nearby buildings and labels until asked for, or while driving. People also walk here (`WATCHING` in `People.tsx`).
- **Clicks:** a click on the building calls `viewFloor` (opens the floor, `xray: 'floor'`, rails away through
  `panelsOpen`); a second click, a unit, or Details brings the cards back. `pureView` hides everything else.
- **Leaving the car:** use `leaveDrive`, not `stopDrive`. Inside the tower it puts the driver on foot beside the car.
- **Parking decks:** bays are 10.5 ft and about 60% empty by choice; the sheets draw a fuller centre row.
- **Signs inside** (`wayfinding.ts`, `Wayfinding.tsx`): hanging boards, floor arrows, door plates and the tags on an opened
  floor all come from one list per level. Suggested layout after the launch film; no signage drawing was supplied. Arrows keep left.
- **Continue drive:** `continueDrive` puts the visitor back in the car where it was left (`play.carAt()`, `pausedDrive`).
- **Cars** (`cars.tsx`, `carModels.ts`): five simplified third-party models, full detail only near the visitor. Licences are as
  labelled by the uploaders and unverified. The owner approved branded cars in public (2026-12-24). Credits: `public/assets/cars/CREDITS.md`.
- **Helicopter** (`heli.ts` three-free, `Helicopter.tsx`, `public/assets/heli`): third play mode `fly` (`startFly`, `startFly()` in the
  store). Holds still hands-off, `floorAt` is the lowest it may be anywhere, buildings push it aside, and it lands only on `PAD`.
  `goHome` is the autopilot. Leaving a flight in the air puts it back on the pad. `parkedHeli` in `ground.ts` makes it solid on foot.
  Exterior only: the windows are opaque, so the second camera sits at the nose. An illustration; the drawings show only the helipad.
- **Self-moving view** (`showcase.ts`, `Showcase.tsx`): `LEGS` lists the places; `CameraRig` asks `stepShow` for the pose. Started by the Clean
  view and Whole building buttons and `H`, never by `setPureView` or `showWhole` (the guided tour and CCTV use those). `stopShow` leaves
  the camera where it is; the next camera goal calls `clearShow`. The front pose must stay level or above its target, or it never arrives.
- **Roof restaurant** (`terrace.ts`): a sample, always labelled so; keep it under 3 m, below the helicopter's `ROOF_CLEAR`.
- **Photo and video** (`record.ts` three-free, `RecordSource.tsx`, `Recorder.tsx`): `recordFrame` copies each finished frame to a flat canvas after
  render, so page labels and panels are never in the file; the name and "3D model, illustrative" line are drawn on it and must stay. Sound comes
  from `soundTap()` plus the microphone. Browser speech (`voice.ts`) and the TV's sound cannot be captured. Nothing is uploaded.
- **Headlights:** two spot lights on the visitor's car follow `onNight`; L or the HUD button overrides. Keep them mounted
  at intensity 0 when off, or every material recompiles.
- **Time from a room:** `TimeStrip` in `DriveHud`; `goToWindow()` picks a spot with a clear view. The toolbar's Walk button is hidden
  while driving or walking because it restarts outside.
- **Unit status colours and wording** come only from `unitTone()` in `availability.ts`, which masks hidden units.
- **CCTV & network** (`cctv.ts`, `network.ts`, `Network.tsx`) is a suggested layout modelled on the owner's office
  network viewer; no security drawing was supplied, so keep that label. Devices run to a cabinet on their own floor and
  fibre goes down to an assumed control room on L01. `public/assets/cctv/office-sample.html` is the owner's viewer
  for a different building, opened as a labelled sample.
- **Camera positions** are baked in `src/data/cameraLayout.ts` by `bestPositions`; if walls or columns change, bake them again.
  A visitor's changes live in `useCctv.edits` (localStorage `serene-heights-cameras-v1`); cables, network and views all follow
  `camerasOf(edits)`. Shop and home interiors are never filmed. Datasheet figures are typical values, not a brand's.
- **Furniture** (`rooms.glb`, Poly Haven, CC0) is drawn only near a walker, on an opened floor, or on the floor a camera looks at.
- **People** (`crowd.ts`): run only while driving or walking, on straight runs tested clear of walls (`lanesOn`). They walk round the car
  and the visitor (`way`), and the car has right of way: `play.route()` is the strip it is about to take (path or wheel curve), and anyone on it hurries to a `refuge`
  even when the car is crawling. `giveWay` in `playSim.ts` slows only for the moment that takes; nobody may ever touch the car
  (`carGap`, `guard`). One person per floor waits at the lifts. Clicking somebody runs `talkTo` in `voice.ts`. The guard and booth (`BOOTH` in `ground.ts`, solid) follow the `barriers` setting and are suggestions.
- **Voices** (`voice.ts`): browser speech, English, no files. `announce` listens to lifts and ramps; `voiceRate` and `rideSpeed` are in `settings.ts`.
- **TV:** one shared `<video>`, parked in the page when not full screen, because a video taken off the page stops. The 34 s cut leaves out
  shots whose captions clash with the drawings (21 storeys, corporate floors). Keep those out of any new cut.
- **Guided tour** (`TOUR` in `tour.ts`) uses the same store actions as the buttons and runs in the clean view; any drive or walk key pauses it.
- **Windows:** the stone-and-slot facade follows the developer's side render; exact openings per home are assumed. "Full view"
  hides the outer walls and says so. L14–L17 are furnished as sample offices; their use is unconfirmed.
- **Sound** is generated in the browser, no files, and starts only after the first click or key.
- **Labels over the canvas** must have `pointer-events: none`, or a click on one picks the wrong floor.
- **Sun:** `sunAt()` uses the same −142.4° rotation as the map. The front faces north-west, so in winter it is in
  shade most of the day; that is correct, not a bug.
- **Hand-built street** runs x −205 (`ROAD_WEST`) to 410 (`ROAD_EAST`), with the Liberty bend west of it to −340; side-road openings are `JUNCTIONS`.
- **Street cross-section and plot** live in `src/lib/street.ts`; read them there.
- **Camera goals** (store `cameraGoal`, `cameraFocus`, `cameraNonce`; rig in `Scene.tsx`):
  `overview` (OVERVIEW_TARGET/OFFSET), `front` (`FRONT_TARGET` = (0, 33, 0), `FRONT_OFFSET` = (5, 15, 208)),
  `floor` (`FLOOR_OFFSET` = (4.6, 6.6, 38); narrow variant for portrait), `unit` / `spot`
  (preserve current camera→target direction and zoom to `cameraFocus` at `distance`), `drive`
  (camera owned by `VehicleDrive`). Canvas fov 38, ACES tone mapping, exposure 1.08.
  Changing goal always bumps `cameraNonce`. Toggling X-ray must never move the camera.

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

### Known gaps (audit, 2026-12-24)

- Every unit's status, hidden ones included, and the team PIN ship in the public JavaScript. The mask is visual only;
  real data needs a server before launch.
- No automated tests or lint step in the deploy workflow.
- `og:image` is a relative URL, so link previews may show no picture.

### A. Waiting on the developer / owner

Which shops are sold as two-storey pairs; use of L08 and L14–L17; one-way direction (sheet 02's arrows
disagree with the owner); G's height above the road; the rear opening on sheet 02; the name and shape
of the corner mall ("Tower Mall" is the owner's wording; not found on OSM or the web); reference video. `src/lib/retail.ts` is untracked, unused and
was written before the rebuild.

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

- **Visual checks:** installed Google Chrome runs the 3D headless over the DevTools protocol. The
  Playwright smoke test is not runnable here; keep it passing by not breaking selectors/texts.
- **Dev-only console noise:** drei `Html` logs "synchronously unmount a root" under StrictMode; it
  is absent from production builds.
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
- **Windows/values to remember:** `FRONT_FACE` 14.33;
  `STACK` index 0 = L01; floor ids lowercase `l01`…`l24`; unit ids `l{level}-{code}`.
