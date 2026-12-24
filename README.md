# Serene Heights Lahore — Interactive 3D Sales Gallery

A working, demo-ready sales showroom for **Serene Heights, 5 Main Boulevard, Gulberg III, Lahore** (Fatir Developers · DM Consortium). Buyers explore a true-to-scale 3D tower and its real Gulberg surroundings; the sales team manages units, leads and publication from the same URL.

**Live:** <https://abdulqadeerkhandev-debug.github.io/serene-heights-twin/>
**Repo:** <https://github.com/abdulqadeerkhandev-debug/serene-heights-twin>

Every push to `main` rebuilds and republishes the site — all viewers get the new version automatically.

---

## What's inside

| Area | What it does |
| --- | --- |
| **3D explorer** | 24-level tower modelled to the sanctioned drawings (94′ × 256′ hall), hover/click floors and units, tap-to-zoom at the bay you click (from any orbit side), real Gulberg context (380 OSM footprints, Main Boulevard → Liberty → Kalma Chowk, 11 labelled landmark towers), animated traffic |
| **X-ray** | Lifts the building open at one floor: that level turns see-through and furnished, gold bays are available, pale steel reserved, dim sold and neutral grey “on request”. Click another floor to open that one instead. Toggling never moves the camera |
| **2D plan view** | Grayscale sanctioned sheets per level with clickable per-unit hotspots: area, dimensions and availability — the "shop square feet" view buyers ask for |
| **3D massing illustration** | An axonometric beside the sheet: the 94′ × 256′ hall with its narrow side to the boulevard and all 24 levels. Plain SVG, so it also renders where WebGL is off; hovering names a level, clicking opens it |
| **Signs and status inside** | Hanging signs for the lifts, ramp up and ramp down on every level, floor arrows and zebra crossings after the launch film, and an availability plate at each unit's door. **Continue drive** returns to the car from any floor. Suggested signage, demo availability |
| **Moves by itself** | **Clean view** (or `H`) and **More → Whole building** start from the straight front view, then the camera goes round the building and through the parking, shops, offices, café and roof terrace restaurant, and round again. Any mouse movement, tap or key stops it where it is; **Move by itself** starts it again. The restaurant is a sample, not on the drawings |
| **Photo and video** | **Photo** (`P`) and **Record** (`O`), top right of every 3D view, while flying, walking, driving or in the moving view. Files go to the Downloads folder, without the buttons and panels, marked as an illustrative 3D model. **My voice** adds the microphone; the building's sounds are included. Nothing is uploaded. At most 10 minutes a video |
| **Fly the helicopter** | A Bell 429 stands on the rooftop helipad. **Fly** takes off from there and goes round the tower and over Gulberg, by keys or the on-screen stick; one button flies it back and lands. On foot, walk up to it on L24 and press `F`. It cannot hit a building and lands only on the pad. Credits: `public/assets/heli/CREDITS.md` |
| **Drive, park, walk, ride** | Drive a detailed BMW saloon, with working headlights, along Main Boulevard, in between the two glazed corner shops and up the internal ramp to the parking decks (L09–L13). Get out anywhere, walk the shops and furnished apartments, use the stairs, and ride the lifts to any level. Look out of a window and change the hour from inside the room. Car models are CC BY 4.0, credited in `public/assets/cars/CREDITS.md` |
| **TVC tour** | The developer's launch film as a third stage view: 48 baked stills, 8 chapters, a chaptered poster, keyboard stepping, fullscreen, and **3D behind** — the film as a translucent plate over the live tower, camera posed per shot |
| **Unit detail** | Code, type, area, printed dimensions, floor, indicative price basis, enquiry CTA |
| **Client vs Team** | Public “Status on request” for hidden units; five team roles (Sales, Floor, HOD, Director, CEO) with an HOD+ approval step before a hidden status goes public |
| **Inventory workspace** | Editable unit table, visibility toggles, reset demo |
| **Lead capture + CRM workspace** | Enquiry forms → pipeline stages → sync log (demo connector until a real CRM is supplied) |
| **Site layer** | Construction-progress timeline per level and camera slots (demo feeds) |
| **Ask Nexora** | Evidence-first assistant on the project knowledge pack, bridged to the user's Nexora Intelligence instance |
| **Admin & settings** | Feature switches, branding/accent, Nexora endpoint, camera sources, export `tenant.json` |
| **Plug-and-play** | Rebrand and re-feature another project from `public/tenant.json` or `?tenant=<id>` |

## Run it

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # type-check + production bundle in dist/
npm run preview   # serve the production build at :4173
npm run lint      # oxlint
```

No backend, no API keys, no environment variables.

## Demo walkthrough

1. **Explore 3D** — drag to orbit, scroll to zoom; click a floor on the tower or in the Levels rail, or click a shop bay to zoom straight to it from the side you are looking from. Hover for floor IDs.
2. **Inspect a level** — the right rail shows the level, unit cards and a compact sanctioned-plan preview. Clicking a unit card or a 2D hotspot zooms the camera to that unit.
3. **X-ray** — select a floor and press **X-ray**: only that floor opens, with a tag on every unit and a count of what is available. Pick another floor to move the opening; click a unit for its details.
4. **2D plan** — use the **3D tower / 2D plan** switch at the bottom; click hotspots to read each unit's area and dimensions on the drawing. On a wide screen the axonometric massing sits beside the sheet — click a level in it to open that floor.
5. **Drive, then walk** — press **Drive the tower**. `W A S D` drives, `E` drives you up a deck, `Q` down one, `F` gets out. On foot, `E` calls the lift; walk in and pick a floor. **Walk** (or **Walk into …** on a unit) starts you on foot. `Esc` leaves.
6. **TVC tour** — the same switch has **TVC tour**: play the launch film shot by shot, jump by chapter, press `3` on a WebGL device to see the tower live behind the frame.
7. **Team mode** — **Team** (top right) → PIN **`2468`**. Edit a status, hide a unit, then switch to **Client** to see “Status on request”.
8. **Publishing approval** — as Sales, publishing a hidden unit raises a pending request; HOD/Director/CEO approve it.
9. **Workspace** — open the CRM workspace, submit an enquiry, watch it appear as a lead and move stages.
10. **Admin** — Team mode → **Admin**: flip Nexora or cameras off/on, change the accent, set the Nexora URL, edit camera sources, then **Export tenant.json**.
11. **Reset** — Inventory → **Reset demo** restores the seed.

Team PIN `2468` and all buyer names/notes are demo-only; there is no real authentication yet.

## Roles

| Role | Clearance | Notes |
| --- | --- | --- |
| Client (public) | public | Real statuses only for published units; no buyer/notes/workspace |
| Sales Executive | team | Leads + inventory edits; publishing needs approval |
| Floor In-charge | team | + progress/camera edits |
| HOD · Sales | team | + publishing approval, Admin |
| Director / CEO | executive | Full control |

Full detail: [docs/ROLES-AND-VISIBILITY.md](docs/ROLES-AND-VISIBILITY.md).

## Official vs provisional data

- **From the sanctioned drawing set** (`public/assets/docs/SH-Lahore-Floor-Plan.pdf`, 15 sheets): 24 levels — L01–L07 shops, L08 open hall, L09–L13 parking decks, L14–L17 open halls, L18–L23 residences, L24 roof. 78 shops and 68 residences. Unit codes, areas and dimensions come from the drawings.
- **Assumed, not on the drawings**: storey heights, which corner shops are joined over two floors (57+88 and 36+67 are a labelled sample), and all furniture, shopfits and planting.
- **Level 01 (LG)** has its grey structure complete and the ground-floor slab is next (owner, December 2026). No level is handed over; all other status is provisional.
- **Clean view:** the button or H hides every panel; a floor click opens that floor first, a second click shows its details.
- **Leaving the car** inside the building puts you on foot beside it.
- **Show me round:** a self-running tour in nine stops, with pause, back, next and full screen. Moving by hand pauses it.
- **Television:** every sample home has one. T or a click plays a 34-second cut of the launch film (`public/assets/tv/highlight.mp4`), full screen if wanted.
- **People:** walkers on the pavements and floors, and a guard at a suggested booth beside the way in. Microsoft Rocketbox models, MIT, credited in `public/assets/people/CREDITS.md`. A button turns walkers off.
- **Voices:** the lifts and ramps announce themselves, and people answer when clicked, in a speech bubble and aloud. Voice on/off, how fast it speaks, and the speed of the lifts and the self-driving car are in the drive panel. The visitor's own browser does the speaking.
- **People and cars:** walkers step aside for the car, the car slows and stops for them, and they walk round a parked one.
- **Trees, front shops and guard:** trees use photographed bark and leaves. The two corner shops have an illustrative marble-and-brass fit-out with dressed figures, statues and chandeliers, and their doors stand clear of the columns. The guard says "Hello sir" when you arrive and salutes passing cars.
- **Opening view:** the front door at eye level, with the sign, shops, people and guard. Side panels and neighbouring buildings are off until **Show info** or **More → Surroundings** is pressed; the city always shows while driving or walking.
- **Camera planner:** for the ground outside or any floor, shows what each camera sees, the blind spots, better positions, and how lens, picture size and video format change the view, cable load and storage.
- **CCTV & network:** see-through tower with every cable in its service colour, moving data, a control room, a ten-step tour and a preview through each camera. Suggested layout, no live feed. The owner's finished office project opens from the same panel as a sample.
- **Liberty side:** service road and both U-turns between Liberty Roundabout and the plot.
- **Day and night:** the toolbar switches the scene, and its clock sets any hour with the real sunrise and sunset for the plot.
- **Surroundings:** road layout is from OpenStreetMap; the corner mall, buildings opposite and CBD towers are estimated forms, labelled as such.
- **Prices are indicative benchmarks only.** No developer price exists for any drawn unit; the UI marks everything “demo” / “on request” / “indicative”.
- **June 2026 catalogue programme** (21 levels: LG+6, parking, offices, hotel, penthouses) is kept and shown beside the drawings (`CATALOGUE_PROGRAMME`) rather than silently reconciled — the storey count, areas and use mix are still to be confirmed in writing.
- **Gulberg context** is baked from OpenStreetMap: © OpenStreetMap contributors, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/); heights are indicative.

## Still needed from the developer

1. Written reconciliation of the storey count and use mix (catalogue 21 vs drawings 24 vs portals/artwork).
2. Net/gross areas and which floors are commercial vs office/hotel.
3. Final inventory sheet: statuses, prices, payment plans, launch date.
4. Level 01 fit-out and handover document.
5. Real CRM name/API access and live camera stream URLs.
6. Permission for renders, logo and confidential data.

## Documentation

| Doc | Covers |
| --- | --- |
| [docs/WHAT-WE-NEED.md](docs/WHAT-WE-NEED.md) | Checklist of data, drawings, permissions and accounts still to come |
| [docs/BUSINESS-GUIDE.md](docs/BUSINESS-GUIDE.md) | What each part does for the business, questions for the client, where AI fits |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | GitHub Pages deploy, hosting elsewhere, what lives where |
| [docs/ROLES-AND-VISIBILITY.md](docs/ROLES-AND-VISIBILITY.md) | Roles, capabilities, public vs internal fields, approval flow |
| [docs/ADMIN-CONTROL.md](docs/ADMIN-CONTROL.md) | Admin panel, feature switches, overrides vs permanent config |
| [docs/PLUG-AND-PLAY.md](docs/PLUG-AND-PLAY.md) | Tenant JSON reference, second project, white-label checklist |
| [docs/NEXORA-INTEGRATION.md](docs/NEXORA-INTEGRATION.md) | Ask Nexora: question routing (LG, named levels, zone stock), answer assembly, endpoint config, event bridge, next steps |
| [docs/CRM-INTEGRATION-ANALYSIS.md](docs/CRM-INTEGRATION-ANALYSIS.md) | Current demo sync, real integration options, security |
| [docs/COMPETITIVE-PITCH-ANALYSIS.md](docs/COMPETITIVE-PITCH-ANALYSIS.md) | Market, competitors, demo script, objections |
| [docs/GULBERG-CONTEXT.md](docs/GULBERG-CONTEXT.md) | How the real-city 3D context is built and re-baked |
| [docs/TVC-TOUR.md](docs/TVC-TOUR.md) | The TVC stage: shot map, chapters, camera links, re-baking from a new cut |

## Project structure

```
public/assets/plans/        24 sanctioned plan PNGs (level-01 … level-24)
public/assets/docs/         Source plan + catalogue PDFs
public/assets/tvc/          48 launch-film stills + the chaptered poster
public/tenant.json          Deployed site config (brand, features, cameras)
public/tenants/             Extra configs, opened with ?tenant=<id>
scripts/fetch-osm.mjs       Re-bakes the Gulberg context from OSM
src/data/plans.ts           24-level inventory from the drawings (codes, areas, dims, hotspots)
src/data/project.ts         PROJECT, FLOORS, units, zones, spaces, sources
src/data/roles.ts           Roles and capabilities
src/data/gulbergMap.ts      Baked OSM context
src/data/tvc.ts             Launch-film shot list, chapters, camera links
src/data/crm.ts             Connectors, seed leads
src/three/Scene.tsx         Canvas, camera rig, site context
src/three/Tower.tsx         True-scale tower geometry per level/unit
src/three/GulbergContext.tsx Real-city massing, roads, labels
src/three/Player.tsx        Drive/walk camera, keys and HUD feed
src/lib/street.ts           Boulevard cross-section, plot and street furniture
src/lib/towerLayout.ts      Plate arithmetic: levels, units, voids, ramp, stairs, lifts
src/lib/levelParts.ts       Every solid part of a level (drawn and collided from one list)
src/lib/interiors.ts        Illustrative shop and apartment furniture
src/lib/playSim.ts          Car, walker, autopilot and lifts (no three.js)
src/components/MassingIllustration.tsx Axonometric massing (SVG)
src/components/TvcTour.tsx  TVC tour overlay (poster, chapters, 3D-behind plate)
src/components/             Header, rails, PlanViewer, Inventory, CRM, Admin, Nexora, pages
src/lib/tenant.ts           Tenant config + overrides (useTenant)
src/store/useProjectStore.ts Persisted state (v6)
```

## Credits & attribution

- Project information and public imagery: <https://www.sereneheightslahore.com>
- Map context: © OpenStreetMap contributors, ODbL 1.0
- Fonts: Cormorant Garamond, Manrope (Fontsource, SIL OFL)
- Icons: lucide
