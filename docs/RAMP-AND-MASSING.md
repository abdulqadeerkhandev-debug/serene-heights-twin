# Street section, car ramp and massing illustration

Three things in the gallery have to agree about where the building sits and how a car gets into it: the **3D street**, the **drive walkthrough** and the **massing illustration**. This note records the numbers they share and the trade-offs behind them.

| | |
| --- | --- |
| Street cross-section | `src/lib/street.ts` |
| Ramp layout (no three.js) | `src/lib/rampLayout.ts` |
| Ramp drive curve | `src/lib/ramp.ts` (adds the Catmull-Rom curve) |
| Ramp geometry | `src/three/Ramp.tsx` |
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

### In the 3D model

- `src/three/Ramp.tsx` sweeps one ribbon loop (`sweepRibbon` / `sweepWall`) with lane surface, yellow edge lines, outer and inner parapets, a bronze handrail, one warm marker per deck, the portal frame at grade and a join line.
- `src/three/Vehicle.tsx` has two phases — `idle` and `climbing` — with a `CLIMB_RISE_RATE` of 4.2 m/s, deck-bay detection at `DECK_LANDING`, and a forecourt/apron clamp so the car cannot drive off the kerb or through a planter.
- `src/three/Tower.tsx` cuts a `RAMP_DOOR` (z 5.6 … 10.6) in the west end wall on the parking decks, with bronze jambs and head; the east end keeps its louvre screen.

### In the HUD

`DriveHud.tsx` and `lib/drive.ts` label the controls **Ramp up** / **Ramp down** (keys `E` / `Q`) and quote `LAPS_TO_FIRST` and the grade. Nothing in the UI calls it a lift or a spiral any more.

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
