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
