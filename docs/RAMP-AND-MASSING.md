# Street section, car ramp and massing illustration

Three things in the gallery have to agree about where the building sits and how a car gets into it: the **3D street**, the **drive walkthrough** and the **massing illustration**. This note records the numbers they share and the trade-offs behind them.

| | |
| --- | --- |
| Street cross-section | `src/lib/street.ts` |
| Ramp layout (no three.js) | `src/lib/rampLayout.ts` |
| Ramp drive curve | `src/lib/ramp.ts` (adds the Catmull-Rom curve) |
| Ramp geometry | `src/three/Ramp.tsx` |
| Street-level ground the car may use (no three.js) | `src/lib/driveGround.ts` |
| Car physics + HUD prompts | `src/three/Vehicle.tsx` |
| Massing illustration | `src/components/MassingIllustration.tsx` |

## The street section

The film's arrival is a boulevard, not a single road. `src/lib/street.ts` owns the cross-section so the massing, the traffic, the walkthrough and the film route cannot disagree about where the kerb is. Everything is metres in the site frame: `x` runs along Main Boulevard (+x towards Kalma Chowk), `z` away from the plot, `y` up.

| Band | `z` (m) |
| --- | --- |
| Tower slab (94′ depth) | −14.33 … +14.33 |
| Forecourt / entrance apron | 14.33 … 24.0 |
| **Kerb line (near)** | 24.0 |
| Near service road | 24.2 … 31.4 |
| Verge | 31.4 … 33.4 |
| Near carriageway (3 lanes) | 33.4 … 41.0 |
| **Planted median** | 41.0 … 43.8 |
| Far carriageway (3 lanes) | 43.8 … 51.4 |
| Verge | 51.4 … 53.4 |
| Far service road | 53.4 … 60.6 |
| Far footpath | 60.6 … 64.4 |
| Plot half-width (along the boulevard) | ±47.0 |

Both service roads are real: the near one carries the drop-off traffic and the valet loop, the far one serves the opposite frontage. The planted median is what makes it read as Main Boulevard rather than a wide street.

## Entry and the canopy

`ENTRANCE` is the 46′ kerb cut from the film: `halfWidth` 7.0 m, canopy from `z` 15.4 to 22.4 at `canopyY` 3.6 m. The forecourt is a single grade surface — the sanctioned drawing set starts at Level 01, so no undercroft or lower-ground floor is claimed.

## The car ramp

The film ends with the car turning off the service road and continuing **up into the building**. The sanctioned parking sheets put a 25′ two-lane ramp in the west bay of the slab with a turning head at each end; a car climbs one deck per lap, which is what every helical or switchback car-park ramp does.

In this walkthrough the ramp is modelled as a **switchback ramp in the 8 m strip between the building's west wall (x = −39) and the plot boundary (x = −47)**. Two reasons:

- it can be driven and seen from outside — the point of the walkthrough — without cutting a hole through seven shop plates;
- every sanctioned shop bay stays intact instead of deleting ~20% of the floor area to make room for a ramp the drawings dimension but do not place on a grid.

If the developer issues a ramp setting-out drawing, change `RAMP` in `src/lib/rampLayout.ts`; the geometry, the physics, the camera, the HUD and the massing illustration all follow from it.

### Geometry

| | |
| --- | --- |
| Lanes (centre line) | `laneA` −45.3 (southbound), `laneB` −41.2 (northbound) |
| Lane half-width | 1.7 m (two 3.4 m lanes) |
| Flights | `zFront` 10.5 → `zBack` −10.5 (21 m each) |
| Hairpin radius | **2.05 m — derived, not chosen**: half the 4.1 m lane separation |
| Lap | `2 × RUN + 2 × HEAD` ≈ 54.9 m |
| Rise per lap | 2.83 m for the first ten laps, 2.7 m above (`DECK_RISE`) |
| **Grade** | **≈ 5.2 % below L08, ≈ 4.9 % above** (`RAMP_GRADE`, `RAMP_GRADE_UPPER`) |
| Guard parapet | 0.95 m (`wallHeight`) |
| Base | `RAMP_BASE_Y` 0.06 (wheel height on the forecourt) |
| Portal (at grade) | `PORTAL` = (`laneB`, `zFront`) |
| Deck landing | `DECK_LANDING` (−32.0, 8.0), through the west wall opening |
| Laps to L08 | `LAPS_TO_FIRST` (derived from the sanctioned heights) |
| Laps L08 → L17 | `LAPS_ABOVE_FIRST` |

One lap gains one deck. `loopPointAt(s)` walks south down the east lane, round the back hairpin, north up the west lane and round the front hairpin, so every lap starts and ends at the same portal — which is why the exit onto each deck is the same opening in the west wall.

The hairpin radius is not a style choice. Joining two parallel lanes whose centre lines are `d` apart with a 180° turn only closes at `r = d / 2`; any larger arc meets the flight ends to one side and leaves a lateral jump at each tangent point. A 3.4 m radius against the 4.1 m lane separation left a 1.35 m step at every flight end, which tore the swept ribbon and put a kink in the car's curve. `headRadius` is therefore derived from the lane centres in `rampLayout.ts`, so the loop is closed by construction and the invariant can be tested (`worstJump` ≈ 0 at all four boundaries).

The lane separation also bounds the head size: the 8 m strip carries two 3.4 m lanes, so the heads are 2.05 m, the first ten laps gain 2.83 m each to reach the sanctioned 28.36 m L08 slab exactly (2.7 m × 10 = 27.06 m came up 1.3 m short), and the nine above gain 2.7 m each. Every landing is checked to sit on its slab to floating-point accuracy.

`climbPath()` in `src/lib/ramp.ts` samples that same loop into the Catmull-Rom curve the car follows, so the car is always on the surface you can see.

### Driving in at street level

The walkthrough starts on the near service road west of the plot, facing east, so the building is on the driver's left. The route is the film's: **east along the near service road → left through the 46′ kerb cut → under the canopy, between the bronze columns → left again and west along the forecourt → onto the ramp apron in the west strip**, where `E` starts the climb. Coming out is the reverse: east along the forecourt, out through the kerb cut, then left onto the eastbound service lane.

Where the car may be is a union of four overlapping rectangles in `src/lib/driveGround.ts` (rectangles are the car **centre**):

| Rectangle | x (m) | z (m) | Why |
| --- | --- | --- | --- |
| Road | −150 … 150 | 24.7 … 30.9 | Near service lane, inset 0.5 m from its paving |
| Gate | −6.05 … 6.05 | 22.38 … 25.3 | 46′ kerb cut, less half a car width |
| Forecourt | −46.05 … 19.0 | 17.5 … 22.88 | North limit is the kerb face less a half-width; south limit stops the bonnet at the entrance portal; west limit is the plot boundary |
| Apron | −46.0 … −40.0 | 12.8 … 22.88 | West service strip in front of the ramp portal — where `E` is accepted |

`clampGround(prev, next)` resolves each physics step in two parts:

1. **Furniture is solid.** The car is two circles (r 1.02 m at ±1.12 m along its axis). They are pushed out of the canopy columns, the kerb-edge bollards, the frontage date palms, the courtyard trees and the landscape planters, then out of the near kerb stones, which are two boxes split at the kerb cut. Up to six push → clamp passes are tried; an unresolved pinch (furniture against the kerb) holds the car where it was instead of letting it tunnel.
2. **Never hop the kerb.** A position that ends up outside the union is pulled back into one of the rectangles the car was *already in* on the previous step, never into whichever rectangle is nearest. The old clamp chose the nearest of forecourt/apron, but its `inDriveway` test already counted the near service road from x −46.5 to 19 as forecourt — so a car driving east at the start was clamped to the forecourt rectangle the moment it reached x = −46.5 (thrown from the road to the kerb inside the forecourt) instead of being kept on the road by the kerb and the 46′ cut. That was the "stuck before entering" bug: the car was thrown onto the forecourt edge long before the entrance, along the kerb, and could never line up with the kerb cut.

The return value also carries `hit`. On a hit, `scrubSpeed` scales the speed by the fraction of the intended move the clamp removed (`1 − lost·6·dt`, floored at 0.2 per frame): a kerb met at a shallow angle only loses its sideways component, so the car keeps rolling and slides along it, while a head-on hit loses almost everything and the car stops. (A flat ×0.7 per contacting frame stopped a car that merely brushed the kerb — at 60 fps that reads as being stuck.)

On the decks the same idea applies to the drive aisle: `clampToDeck` keeps the car in the 7.2 m aisle between the parked rows and the bay where the ramp lands.

`climbPath()` starts with a lead-in on the apron: across to the portal line at `PORTAL.x`, then onto the loop at the height the car is leaving from. A descent ends on the forecourt at (−38.6, 18.0), which is inside the forecourt rectangle, so the car is on legal ground the moment the run ends.

### In the 3D model

- `src/three/Ramp.tsx` sweeps one ribbon loop (`sweepRibbon` / `sweepWall`) with lane surface, yellow edge lines, outer and inner parapets, a bronze handrail, one warm marker per deck, the portal frame at grade and a join line.
- `src/three/Vehicle.tsx` has two phases — `idle` and `climbing` — with a `CLIMB_RISE_RATE` of 4.2 m/s and deck-bay detection at `DECK_LANDING`. At street level every step goes through `clampGround`; prompts are written per zone (road, gate, forecourt, apron, deck) and rewritten whenever the car enters a new one.
- `src/lib/street.ts` is the shared source for the kerb cut, canopy columns, bollards, frontage palms, planters and courtyard trees, so `Scene.tsx` draws exactly the furniture `driveGround.ts` treats as solid.
- `src/three/Tower.tsx` cuts a `RAMP_DOOR` (z 5.6 … 10.6) in the west end wall on the parking decks, with bronze jambs and head; the east end keeps its louvre screen.

### In the HUD

`DriveHud.tsx` and `lib/drive.ts` label the controls **Ramp up** / **Ramp down** (keys `E` / `Q`) and quote `LAPS_TO_FIRST` and the grade. Nothing in the UI calls it a lift or a spiral any more.

### Inspecting the shops from the car

The ramp deliberately lands only on the parking decks, L08–L17. L02–L07 are shop plates with a designed bay in every inch of the 256′ frontage; opening a `RAMP_DOOR` there would either delete a sanctioned shop bay or put the car on the outside of a glazed shopfront with nowhere to drive. So the walkthrough separates *driving* from *inspecting*:

- the tower stays clickable while you are in the car — in solid view as well as in X-ray. Clicking a floor rim or a shop bay opens the same right rail as orbit mode (floor plan, unit cards, status, price, enquiry) with the public/team masking unchanged; clicking a unit frames it for when you leave the car;
- before anything is selected, the right rail in drive mode is a **floor picker**: the seven shop floors L01–L07 and the six residence floors L18–L23, each with its live available count (and “on request” for statuses the public view may not publish). Picking one opens that floor's plan and units; the car camera stays exactly where it is because the vehicle owns the camera while `driveMode` is on;
- picking a parking deck (or pressing the deck chip in the HUD) opens the deck card, which states that the level is parking only and repeats the shop-floor picker — the answer to “where are the shops?” while sitting on L12;
- leaving drive mode with a floor or unit still open hands the camera to the orbit rig on that selection (tap-to-zoom from the car's last side), rather than resetting to the overview. Leaving with nothing selected returns to the overview as before.

## X-ray: the 3D line drawing

The **X-ray** button in the stage toolbar switches the tower from solid plates to a true 3D line model — the “black-and-white layout” a buyer expects when asking what is on each floor and which shops are still available. It is not a texture or a flat overlay: every level is rebuilt from `src/lib/towerLayout.ts` in `src/three/Xray.tsx`.

| Element | Drawn as |
| --- | --- |
| Slab | Ivory outline for all four edges, with a dark translucent wash so depth reads without hiding the floor below |
| Shop / residence bays | Wire boxes on the real 94′ × 256′ plate (same `layoutBays` arithmetic as the solid tower): **gold** outline + warm translucent fill for available, pale steel for reserved, dim blue-grey for sold |
| Hidden status (public view) | Neutral grey box and “on request” count only — never a colour that would reveal the unpublished status; team mode sees the real status colours |
| Parking decks | Column grid lines, edge beam and deck slab; no opaque louvres or cars |
| Roof | Parapet outline and helipad ring in gold |
| Floors outside the spotlight | Faint ghost wire silhouette (when X-ray is filtered to shops, residences, parking or a stock reveal) |

Each saleable level carries a clickable tag on the boulevard face reading `L02 · 4 of 11 shops available · N on request` (wording follows the floor's zone), computed with `floorAvailability` — the same function behind the stock board, the floor picker and Nexora's stock answers, so the number in the tag always equals the number in the list. In orbit mode the street, traffic, sky, ramp and contact shadows drop away and the background becomes a near-black blueprint with a faint ground grid, so nothing competes with the lines. In drive mode the street stays and only the tower becomes lines, so you can drive with X-ray on.

**Tap-to-zoom from any side.** Turning X-ray on or off never moves the camera: the orbit stays exactly where it was, including a side or rear angle. Clicking a unit or a level in the line model calls `zoomToUnit` / `zoomToSpot` in `useProjectStore`. The camera rig reads the direction from the current camera to the orbit target and keeps it, then eases the target to the tapped bay (or the tapped point on the slab) and closes to ~15–26 m for a unit or ~44 m for a spot. OrbitControls is re-enabled around the tapped target, so the next drag orbits *that* bay — a tap from the side zooms in from that side, not from a fixed front pose. The same action runs when a unit card in the right rail or a hotspot in the 2D sheet is clicked. In X-ray, closing the floor card (`clearFloor`) leaves the camera where it is instead of pulling back to the overview.

## Massing: 2D sheets and a 3D illustration

The explorer describes the building two ways, on purpose:

- **The sheet** (`PlanViewer.tsx`) — the sanctioned grayscale drawing for the level you picked, with a hotspot on every unit. This is the "what is on this floor" document, and it is what the smoke test asserts.
- **The illustration** (`MassingIllustration.tsx`) — an axonometric of the whole object: the 94′ × 256′ hall, all 24 levels at their drawn heights, the boulevard cross-section in front of it and the ramp volume on the west flank.

The illustration is hand-rolled plain SVG with an orthographic projection — no GPU, no canvas, no dependency. That matters twice: it renders on the locked-down machines where WebGL is off and the 3D stage falls back to a notice, and it prints.

Every number in it is read from the same modules as the 3D stage (`FLOORS`, `street.ts`, `rampLayout.ts`), so it cannot drift. The copy beside the sheet is a working diagram: hovering a level names it, clicking it selects that floor everywhere else in the gallery.

Keyboard behaviour is one tab stop, not twenty-four. Inside it, `↑`/`→` and `↓`/`←` walk the levels, `Home`/`End` jump to L01 and L24, and `Enter` or `Space` opens the level you are on — so the diagram does not become a second 24-row list to tab through next to the level rail. The compact copy in the right rail and the one on the project page are read-only (`interactive={false}`) and expose nothing to the keyboard; for assistive tech the interactive copy is a labelled group of 24 buttons rather than a single image, because an `img` role would hide the levels from screen readers entirely.

The elevation treatment follows the film rather than a generic box:

| Zone | Drawn as |
| --- | --- |
| L01 | Double-height glazed retail base, interior glow, gold transom line |
| L02–L07 | Pale stone panels, tall lit slots, bronze piers at the 43′ module |
| L08–L17 | Dark bronze louvre bands, amber deck opening, fins on the west flank |
| L18–L23 | Curtain glazing with a deterministic scatter of lit panels; planted ledges on L19/L21/L23 |
| L24 | Dark oversailing crown with the helipad ring and `H` |

Where it appears:

- the **2D stage**, beside the sheet (wide windows only, so the drawing is never starved);
- the **right rail** empty state, as a compact version;
- the **Project page** build-status card, replacing the supplied exploded render.

## Deliberately not claimed

- The ramp is not on sanction. It is placed where the drawings dimension a ramp, and flagged as such in the code.
- Grade, lane widths and hairpin radius are a plausible design, not a measured one.
- The illustration is a massing diagram. It is not a photoreal visualisation and is labelled as drawn from the sanctioned set, not as the developer's render.
- The X-ray bay boxes are laid out from the transcribed sheet labels and dimensions (`layoutBays`), not from a CAD/BIM export; they agree with the solid tower and the right rail, but a survey drawing may differ by a few centimetres at party walls.
