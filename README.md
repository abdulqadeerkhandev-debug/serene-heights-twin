# Serene Heights Lahore — Interactive 3D Sales Gallery (Prototype)

A runnable MVP for a subscription / white-label property-sales showroom: an interactive 3D tower for **Serene Heights, Gulberg Main Boulevard, Lahore**, with a clickable floor stack, unit availability, and a team-only inventory workspace with public/internal status control.

Built with React + TypeScript + Vite, Three.js via @react-three/fiber and @react-three/drei, Zustand (persisted locally), and lucide-react. Everything runs locally with no backend or API keys.

## Run it

```bash
cd serene-heights-twin
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production bundle in dist/
npm run preview    # serve the production build
npm run lint       # oxlint
```

## Demo walkthrough

1. **Explore 3D** — drag to orbit, scroll to zoom, click any floor on the tower (or pick one from the Levels rail / mobile Level dropdown). The camera flies to that level, isolates it, and shows a floor tag.
2. **Inspect a floor** — the right panel shows the floor description, schematic plan and unit cards. Click a unit on the plan or in the list to see its type, area, price, status and an enquiry link.
3. **Team mode** — click **Team** (top right) and enter demo PIN **`2468`**. You can now:
   - change a unit's status (Available / Reserved / Sold),
   - choose whether the public sees the real status or “Status on request”,
   - add a buyer / hold name and an internal note,
   - open **Inventory** for a filterable, editable spreadsheet-style view of every unit and jump to a unit on the 3D model.
4. **Public mode** — click **Public**. Hidden units show “Status on request” to visitors; the real status is still visible in Team mode. (Try unit **2104** on 21F, which starts hidden.)
5. **Front elevation / Reset view** — bottom-left toolbar buttons.
6. **Project / Amenities / Investment** — marketing pages built from the official website content.
7. Changes persist in this browser under `localStorage` key `serene-heights-demo-v1`. Use **Inventory → Reset demo** to restore the seed data.

> The PIN, buyer names, notes and statuses are demo-only. There is no real authentication or database yet.

## What is official vs. provisional

| Area | Source | Status |
| --- | --- | --- |
| Project narrative, programme, spaces, amenities, investment points, contact details | Official website pages listed below | **Official public content**, reproduced for the prototype |
| Logos, renders, icons, location map | `sereneheightslahore.com` (saved under `public/assets/`) | **Official public assets** — confirm permission before a public launch |
| Tower massing, materials and rooftop | Procedurally modelled in `src/three/Tower.tsx` | **Illustrative 3D**, not survey-accurate or from sanctioned drawings |
| Lower Ground = completed | Client instruction (not stated on the public website) | **Confirmed by client** |
| 23 physical levels + roof (LG, G, 1F–5F, 6F–10F parking, 11F–17F office, 18F–19F co-working, 20F–21F hotel, RF) | Stacked from the public programme lists | **Provisional** — the site brands the project “21-storey”, which conflicts with the listed floor counts |
| Hotel apartment units on 20F–21F | Unit sizes 428 / 532 / 612 / 659 sq ft found publicly; indicative rate PKR 55,000/sq ft | **Sample inventory** — unit numbers, statuses, buyer/hold names are demo |
| Office units on 11F–17F | 8 units per floor, sample areas | **Sample inventory** — no prices (shown “On request”) |
| Commercial, parking, co-working | No public unit sheet | **Awaiting developer drawings/inventory** — no units are invented for these floors |

The UI always shows “Demo inventory” / “Schematic only” chips and a provisional-data notice so the prototype is never mistaken for an authorised sales sheet.

## Data sources

- Project: <https://www.sereneheightslahore.com/lahore/the-project>
- Amenities: <https://www.sereneheightslahore.com/lahore/amenities>
- Investment: <https://www.sereneheightslahore.com/lahore/invest>
- Overview: <https://www.sereneheightslahore.com/lahore> · Contact: <https://www.sereneheightslahore.com/lahore/contact>

Contacts shown in the app: corporate sales `0304-1111106`, hotel apartments / co-working `0321-4979446`, `info@sereneheightslahore.com`.

## What is still needed from the developer

1. Sanctioned architectural drawings, elevations and section (for a model that matches the real building).
2. Unit-by-unit floor plans with net/gross areas, unit numbers and orientations.
3. Inventory sheet: status, buyer/hold reference, prices, payment plans, launch date.
4. Lower Ground fit-out / handover document and commercial inventory.
5. Confirmation of the final floor count and naming, and written permission to use renders, logos and project data publicly.

## Project structure

```
public/assets/            Official images, logos, icons and location map
src/data/project.ts       Floors, unit seed inventory, amenities, investment points, sources
src/store/useProjectStore.ts  Zustand store: selection, camera goals, team mode, inventory edits (persisted)
src/three/Tower.tsx       Procedural tower: per-zone geometry, fade/ghost context, hitboxes, floor tag
src/three/Scene.tsx       Canvas, camera rig (overview / front / floor focus), city context, lighting
src/components/           Header, ExplorerPanels (rails, floor/unit detail, toolbar), FloorPlate (SVG),
                          PinModal, InventoryModal, ContentPages
src/App.tsx               App shell and tab routing
src/App.css, index.css    Design system, responsive layout, modals
```

## Demo limitations / suggested next step for the pitch

This prototype is front-end only so it can be shown immediately. For a paid pilot:

- Move inventory to a database with a real admin login and roles (CEO, sales manager, agent, public).
- Import the developer's real inventory sheet (CSV) and floor plates; replace sample units.
- Upload sanctioned drawings and align the 3D model (or add a 2D plan viewer per floor).
- Capture enquiries as leads (CRM / WhatsApp / email) with source tracking.
- Replace the procedural surroundings with licensed / streamed context only if required.
- White-label theming (logo, colours, domain) and per-project subscriptions.
