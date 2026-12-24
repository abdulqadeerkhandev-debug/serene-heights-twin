# TVC tour

The gallery has a third stage view beside **3D tower** and **2D plan**: the developer's launch film, stepped shot by shot over the live stage.

| | |
| --- | --- |
| Switch | Stage toolbar → `TVC tour` (also in the tour's own bottom bar) |
| Data | `src/data/tvc.ts` |
| Component | `src/components/TvcTour.tsx` |
| Stills | `public/assets/tvc/frames/frame-01.jpg` … `frame-48.jpg` |
| Poster | `public/assets/tvc/poster.jpg` |
| Feature flag | `features.tvc` in `public/tenant.json` (default `true`) |
| Source cut | `TVC LHR.mp4` — 256.4 s, 848 × 478, 25 fps |

A 34-second moving cut of the same film plays on the televisions in the sample homes: `public/assets/tv/highlight.mp4`, see `src/lib/tv.ts`.

## What it is (and is not)

The tour is **a stills sequence, not a video player**. One JPEG per shot, baked from the cut at a known timecode. That keeps the repo light (48 stills, 3.7 MB total, 1024 × 576 at quality 80), works on every device, and — the real reason — lets each frame carry a caption and a link into the 3D model, which a `<video>` cannot.

The `Canvas` is **not** unmounted. It keeps rendering behind the overlay, which is what makes the **3D behind** toggle possible.

The film is the developer's marketing cut. Its captions (*21 storey*, *6 floors of retail*, *7 floors of offices*, *8 feet wide*) are reproduced **as titles, not as verified facts**. The sanctioned drawing set in the gallery is 24 levels. The disclosure line under the tour says so.

## Controls

| Input | Action |
| --- | --- |
| `←` / `→` | previous / next shot (wraps) |
| `Space` | play / pause the sequence (4.2 s per shot, stops on the last) |
| `J` / `K` | scrub back / forward |
| `F` | fullscreen the tour (browser fullscreen API) |
| `3` | toggle **3D behind** |
| `Esc` | back to the 3D tower |
| drag the frame | small parallax pan of the still |
| swipe > 90 px | step a shot |
| chapter chip | jump to that chapter's first frame |
| **Play the film** / **Start from shot 01** | leave the poster and step into the cut |

The tour opens on a **chaptered poster** (the south-east hero view with *Bookings Now Open*). The poster carries the title, the story, the play button and the eight chapter chips, so a visitor who never presses anything still sees a finished card.

## Chapters and frames

Frames are numbered in film order. `startFrame` is 0-based.

| # | Timecode | Shot | Chapter | Camera link |
| --- | --- | --- | --- | --- |
| 01 | 0:01.7 | Gulberg from the air | arrival | `overview` |
| 02 | 0:05.2 | The tower at dusk | arrival | `front` |
| 03 | 0:08.1 | “Next to Liberty Roundabout” | context | `overview` |
| 04 | 0:12.9 | Liberty, Jam-e-Shirin Park, Gaddafi Stadium | context | `overview` |
| 05 | 0:24.0 | Gaddafi Stadium & CBD Route | context | `overview` |
| 06 | 0:38.3 | The site, marked | context | `overview` |
| 07 | 0:47.0 | The plot in the block | context | `overview` |
| 08 | 0:50.0 | Serene Heights at dusk | tower | `front` |
| 09 | 0:54.8 | Along Main Boulevard | tower | `overview` |
| 10 | 1:00.1 | “Strategically placed at the heart of Gulberg” | tower | `overview` |
| 11 | 1:04.7 | “21 storey modern commercial tower” | tower | `front` |
| 12 | 1:12.2 | “Gulberg Main Boulevard” | tower | `front` |
| 13 | 1:15.8 | The drop-off ramp | tower | `L01` |
| 14 | 1:18.8 | Corner entrance | tower | `L01` |
| 15 | 1:23.0 | “46 feet wide entrance” | retail | `L01` |
| 16 | 1:30.9 | “Lower ground luxury retail” | retail | `L01` |
| 17 | 1:37.8 | “With easy parking access to commercial outlets” | retail | `L09` |
| 18 | 1:42.7 | “6 floors of luxury retail” | retail | `L04` |
| 19 | 1:47.4 | “Premium 2 storey retail unit” | retail | `L03` |
| 20 | 1:55.3 | “Private in-unit floor to floor elevator” | retail | `L04` |
| 21 | 1:59.9 | “Separate storefront parking for retail outlets across all six floors” | retail | `L12` |
| 22 | 2:06.6 | “Separate entrance for corporate offices” | offices | `front` |
| 23 | 2:09.8 | “Separate parking for corporate offices” | offices | `front` |
| 24 | 2:17.8 | “4 floors of dedicated parking for corporate offices (Level 9–12)” | offices | `L12` |
| 25 | 2:24.1 | “7 floors of corporate offices” | offices | `L18` |
| 26 | 2:29.1 | “8 feet wide” | offices | `L19` |
| 27 | 2:32.5 | Office reception | offices | `L20` |
| 28 | 2:38.2 | The workspace | offices | `L20` |
| 29 | 2:41.6 | Collaboration lounge | offices | `L21` |
| 30 | 2:44.9 | Boardroom | offices | `L21` |
| 31 | 2:52.6 | “Luxury duplex penthouses” | residences | `L23` |
| 32 | 2:57.2 | “Premium amenities · helipad at the top” | amenities | `L24` |
| 33 | 3:00.4 | The roof terrace | amenities | `L24` |
| 34 | 3:03.6 | “Rooftop restaurant with a spectacular view” | amenities | `L24` |
| 35 | 3:06.5 | Premium amenities · washrooms | amenities | `L02` |
| 36 | 3:10.0 | “Luxury elevators” | amenities | `L01` |
| 37 | 3:13.9 | “Boutique cafe” | amenities | `L01` |
| 38 | 3:16.9 | “Mosque · double heighted (500 capacity)” | amenities | `L23` |
| 39 | 3:19.6 | “Separate mosque for women” | amenities | `L23` |
| 40 | 3:26.2 | Feature list | close | `front` |
| 41 | 3:36.2 | Roof features | close | `L24` |
| 42 | 3:42.8 | The drawings | close | `overview` |
| 43 | 3:46.0 | Site reconnaissance | close | `overview` |
| 44 | 3:49.2 | Along the boulevard | close | `overview` |
| 45 | 3:54.5 | Corner detail | close | `front` |
| 46 | 4:01.6 | The tower by day | close | `front` |
| 47 | 4:04.6 | Boulevard elevation | close | `front` |
| 48 | 4:12.0 | “Booking open now” | close | `front` |

Chapters: `arrival` 0 · `context` 2 · `tower` 7 · `retail` 14 · `offices` 21 · `residences` 30 · `amenities` 31 · `close` 39.

## Camera links

Every shot carries an optional `camera`:

```ts
camera?: { floorId?: string; cameraGoal?: 'overview' | 'front' }
```

- `floorId` focuses that level — it calls the same store action the floor list uses (`selectedFloorId` + `cameraGoal: 'floor'` + a nonce bump), so `CameraRig` animates exactly as it does from the rails.
- `cameraGoal: 'front' | 'overview'` frames the whole envelope.

Links are **editorial**: they say what the frame is *about*, not a survey claim. A retail still points at L01 or L04; an office still at L18–L21; the helipad at L24. Nothing poses the camera unless **3D behind** is on, so plain tour browsing never fights the visitor's own orbit.

`TvcTour` applies the link in two places: an effect on shot change (while the plate is on) and in the plate toggle itself (so switching it on immediately poses the right view).

## 3D behind

Toggling **3D behind**:

1. makes the `Canvas` visible (`App.tsx` keeps `.stage-view` mounted but hidden on the tour; `sceneVisible = stageView === '3d' || (stageView === 'tour' && tour3d)`),
2. drops the still to `opacity: 0.42` with `mix-blend-mode: screen`, so the live tower reads through the film,
3. poses the camera from the current shot's link.

The toggle is hidden on devices without WebGL (there is nothing to reveal) and `3` is ignored there. Leaving the tour (`setStageView('3d')`) resets `tour3d` so the plate never comes back on by surprise.

## Missing frames

A still that fails to load is remembered in a module-level `Set`, and that frame renders a **plate** instead of a broken image: the shot label plus "Add it to `public/assets/tvc/frames/` and push". No build step, no error boundary. So a partially baked tour is still shippable — the frame just shows the instruction until the file lands.

## Feature flag

`features.tvc` (default `true`) is declared in `TenantFeatures`, defaulted in `DEFAULT_TENANT`, set in `public/tenant.json` and `public/tenants/sample-residence.json`, and switchable in **Admin → TVC tour** (HOD and above). When it is `false`:

- the `TVC tour` button disappears from the stage toolbar,
- the tour component returns `null`,
- and if the flag is switched off while the tour is open, the stage falls back to `3d` immediately.

## Re-baking from a new cut

The stills are derived from the cut at **mid-shot** timecodes, so a re-bake lands inside the shot even with a frame or two of drift.

### 1. Find the shot boundaries

Sample the file every 250 ms, build a 64 × 36 signature per sample, take the mean absolute RGB difference against the previous sample, keep local maxima above **0.15** and thin them to **1.5 s** minimum spacing. That is what was used here: **58 cuts → 59 shots**, of which the 48 most distinct are kept.

`scripts/tvc-bake/` holds the AVFoundation version of this (`swiftc scripts/tvc-bake/Analysis.swift scripts/tvc-bake/main.swift -o /tmp/bake-tvc`, then `/tmp/bake-tvc analyze "<cut>"`). **It did not work on `TVC LHR.mp4`**: AVFoundation reports `-11821 Cannot Decode` for that encode. Keep the script for cuts it can open — otherwise use the browser route below, which decoded this file without complaint.

### 2. Bake the stills

With no ffmpeg on the machine, the working route is Chrome's own decoder:

1. Serve the cut over a local range-capable HTTP server.
2. In a page, `fetch` the whole file into a `Blob` and use an object URL — Chrome only reports a usable `seekable` range for an in-memory blob, which is why streaming the URL directly fails to seek.
3. For each target time: `currentTime = t`, wait for `seeked`, `drawImage` into a 1024 × 576 canvas, `toDataURL('image/jpeg', 0.8)`.
4. POST the data URL back to the local server and write it out as `frame-NN.jpg`.

Per batch of 16 frames to stay inside a single evaluation, then move them into `public/assets/tvc/frames/`. Keep the total under ~6 MB; at quality 80 these 48 come to 3.7 MB.

### 3. Update the shot list

`src/data/tvc.ts` is the only file to edit for content. For each frame: `id`, `timecode` (`m:ss.s`), `atMs` (the seek target), `label`, `note`, `chapter`, `camera`, `frame`.

Then fix the chapter offsets in `TVC_CHAPTERS` (`startFrame` is the 0-based index of the chapter's first frame) — `chapterForFrame()` and `framesInChapter()` derive everything else, so the rail and the poster chips stay correct automatically.

### 4. Re-bake the poster

Same method, at the hero timecode (233.9 s, the south-east view with the *Bookings Now Open* card). Write it as `public/assets/tvc/poster.jpg`; it is shown at `TVC_POSTER`.

### 5. Verify

```bash
npx tsc --noEmit -p tsconfig.app.json
npm run build          # dist/assets/tvc/ must contain all 48 frames
npm run lint
npm run preview        # http://localhost:4173 — open TVC tour
```

Check: poster shows, chapter chips jump, `←`/`→` step, `Space` plays, `F` enters fullscreen, `Esc` returns to the tower, and (on a WebGL device) `3` shows the tower through the plate on the right level.

Note that `vite preview` serves `dist/`, so new `public/` files need a `npm run build` before they resolve — a missing path otherwise returns `index.html` with a 200 and the frame renders nothing.

## Files

| Path | Role |
| --- | --- |
| `src/data/tvc.ts` | shot list, chapters, posters, caption copy, helpers |
| `src/components/TvcTour.tsx` | the overlay, keyboard, parallax, chapter rail, plate |
| `src/store/useProjectStore.ts` | `stageView: 'tour'`, `tour3d`, `applyTourCamera` |
| `src/components/ExplorerPanels.tsx` | `ViewSwitch` (3D / 2D / TVC), toolbar hint |
| `src/App.tsx` | mounts the tour over the stage, keeps the canvas for the plate |
| `src/lib/tenant.ts` | `features.tvc` |
| `src/components/AdminModal.tsx` | the admin switch |
| `src/App.css` | `.tvc-*` styles (gold/dark, ≤1100 px and ≤720 px rules) |
| `public/assets/tvc/` | 48 stills + poster |

## Constraints this respects

- **No new dependencies.** No player, no ffmpeg, no JSON manifest fetched at runtime.
- **Static hosting.** Every URL goes through `asset()` (`src/lib/assets.ts`), so it works at the GitHub Pages sub-path.
- **No backend.** Nothing is uploaded; the tour is data in the bundle.
- **Graceful degradation.** No WebGL → tour still works, plate hidden. Missing still → plate with instructions.
- **Style.** Same gold/dark tokens as the rest of the stage; no horizontal overflow down to 390 px.
