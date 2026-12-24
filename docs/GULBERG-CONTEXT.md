# Real Gulberg context (OpenStreetMap)

The 3D scene does not invent its neighbours. Around the Serene Heights plot, the gallery draws the **real buildings and roads of Gulberg** — from Liberty Roundabout along Main Boulevard to Kalma Chowk / Hafeez Centre — baked from OpenStreetMap.

> Data © OpenStreetMap contributors, licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/). Attribution is also shown in the app.

## What is drawn

| Layer | Count | Notes |
| --- | --- | --- |
| Buildings | 380 footprints | Extruded from OSM `building` outlines (simplified); heights from OSM tags where present, single-storey otherwise |
| Named landmarks | 11 | Pace Mall, Askari Corporate Tower, Hafeez Centre, Century Tower, Al Hafeez Heights, Hassan Tower, Ahad Tower, I.T. Tower, Liberty Plaza, Mall of Gulberg, Main Pavillion |
| Roads | 665 polylines | Class 1–4; Main Boulevard, MM Alam Road, Kalma Chowk link, etc. |
| Roundabouts | 3 rings | Liberty Roundabout, Gaddafi Stadium Roundabout and Kalma Chowk |
| Labels | 11 landmarks + 10 roads | Landmark labels sit at the roof and give the use and distance (*“office tower · 630 m from the site”*); road labels name the boulevard, the Liberty and Kalma Chowk ends and the linking cross streets |

Files:

- `src/data/gulbergMap.ts` — the baked data (origin, rotation, landmarks, footprints, roads, rings, labels, attribution).
- `src/three/GulbergContext.tsx` — renders it inside the Three.js scene (merged geometry, emissive night facade texture, roof caps, road ribbons with a keep-out around the hand-built site).
- `scripts/fetch-osm.mjs` — re-bakes `gulbergMap.ts` from the live Overpass/OSM API if the area changes.

## How the map is aligned to the plot

| | |
| --- | --- |
| Origin | `31.5072619, 74.3382573` (the plot on Main Boulevard) |
| Rotation | `142.4°` so Main Boulevard runs along **+x** in the scene |
| Road centre-line | `ROAD_Z = 29` |
| Keep-out | OSM massing is suppressed within ~150 m of the hand-built site (the tower, forecourt and boulevard walks are modelled separately) |

Buildings land at `(x, z, height)` metres in scene space relative to the plot. Each landmark label reads as *use · distance*, e.g. `Askari Corporate Tower · office tower · 630 m from the site`, so a buyer can place a named tower without knowing the map.

## Re-baking the data

```bash
node scripts/fetch-osm.mjs        # writes src/data/gulbergMap.ts from the public OSM API
npm run build
```

The script fetches the bounding box `74.3120,31.4850,74.3740,31.5480`, projects lat/lon to metres about the origin, rotates by −142.4°, shifts so the boulevard centre-line sits at `z = 29`, and keeps footprints ≥ a minimum size. Named towers carry a hand-checked height/storey note, because OSM `height` tags are sparse.

## What is *not* claimed

- Heights are indicative (OSM tags + published storey counts for the named towers); they are **not** a survey or an architect's model of each neighbour.
- Footprint outlines are simplified for performance.
- The city is context for the sales story ("what is around the plot"), not a planning document.
- The Gulberg data is baked at build time, so the site works offline/static and loads no third-party tiles at runtime.

## Why this matters to the pitch

Buyers and investors orient themselves by landmarks: “next to Pace Mall”, “towards Liberty”, “opposite Hafeez Centre”. Showing the actual boulevard and its towers in the same view as the project makes distances and frontage intuitive, and the landmark labels turn the model into a conversation tool — no separate map needed.

## From the plot to CBD Punjab

`src/lib/landmarks.ts` holds what is built by hand between the plot and CBD, and `src/three/District.tsx` draws it.

| Item | Position | Form and height |
| --- | --- | --- |
| Ali Zaib Road corner, Route 47, service roads | OpenStreetMap, simplified to straight kerbs | Estimated |
| CBD underpass | OpenStreetMap slip road, simplified to straight, arc, straight | 5.5 m deep, estimated |
| Centre Point Plaza | OpenStreetMap footprint area | Estimated from the developer's aerial |
| Tower Mall (owner's name for it) | Owner's directions and the renders; not on OpenStreetMap | Estimated |
| Red-brick offices | Developer's perspective render | Estimated |
| CBD Punjab towers and gateway sign | Beside Route 47 | Illustrative massing, not planned buildings |

The underpass is drivable both ways: `underpassAt` gives the road depth and `ground.ts` keeps bodies between its walls.

## Day and night

`src/lib/daylight.ts` works out the sun for 31.507 N, 74.338 E (PKT) and turns it by the map's rotation. The sky,
shadows, reflections and lamps follow it. The moon, stars, clouds and haze are illustrative.

## From Liberty Roundabout to the plot

`src/lib/liberty.ts` draws the bend, the point where the service road leaves the boulevard, and two U-turns through the
median: one for traffic from Liberty, one that brings Kalma Chowk traffic round to the plot. All are on OpenStreetMap;
here they are smoothed to meet the hand-built section, within about 30 m of their mapped place.
