# Building layout, driving, walking and X-ray

How the 3D building is laid out and how a visitor moves through it. Everything is metres in the site
frame: `x` along Main Boulevard (+x towards Kalma Chowk and CBD, −x towards Liberty), `z` towards the
road, `y` up from the road surface.

| | |
| --- | --- |
| Levels, units, voids, ramp, stairs, lifts | `src/lib/towerLayout.ts` |
| Every part of a level, drawn and collided from one list | `src/lib/levelParts.ts` |
| Shop and apartment furniture | `src/lib/interiors.ts` |
| Entrance: both front ramps, steps, wells, direction of travel | `src/lib/entrance.ts` |
| Street, plot, palms, lamps | `src/lib/street.ts` |
| Unnamed low-rise filler around the mapped buildings | `src/lib/cityFill.ts` |
| Surfaces and obstacles for car and walker | `src/lib/ground.ts` |
| Lifts | `src/lib/lifts.ts` |
| Car, walker and autopilot | `src/lib/playSim.ts` |
| Rendering | `src/three/Tower.tsx`, `Xray.tsx`, `Site.tsx`, `Player.tsx`, `cars.tsx`, `kit.ts` |

## What the drawings say

- **The narrow 94′ side faces the boulevard.** Sheet 02 writes the 30′ front setback under the 94′
  edge and draws 13′ passages down both 256′ sides; the developer's renders agree.
- **Level 01 is the lower ground (LG); Level 02 is the ground floor (G).** The site photos of
  24 December 2026 show both. Level numbers are always the sheet's own.
- **Two ramps at the front.** Seen from the boulevard, the left one curves down to LG (sheet 01: 12′
  wide, slope 1:5) and the right one runs straight up to G (sheet 02).
- **Heights.** 1:5 over about 39′ puts LG 2.4 m below the road. The same slope over 28′ puts G 1.7 m
  above it. The second figure is derived, not written on a sheet: check it on site.
- **Parking on L01, L02, L04 and L06** is two nose-in rows with a 20′ driveway between.
- **Parking is L09–L13.** Only those sheets are titled PARKING and show bays. L08 is HALL-801 and
  L14–L17 are open halls with no bays drawn.
- **The ramp** is the drawn 25′ two-lane loop at the rear left, inside the building. Cars can climb it
  from the street to L17; the drive controls stop at the parking decks.

Storey heights are not on the sheets and are assumed. The joined two-storey corner shops (57+88 and
36+67), with their own stair and lift, are a labelled sample until the developer says which shops are
sold as pairs.

## What the site photos show (IMG_3910 to IMG_3926, 24 December 2026)

- Bare concrete frame up to the slab over G; LG floor wet, no shop fronts, block walls part built.
- Open wells beside the ramps, light reaching LG; heavy columns between the shop fronts.
- The right-hand side passage is a brick lane between the building and a brick boundary wall.

The model shows the finished building, not the site condition. The photos are not in the repository.

**Direction of travel.** The owner describes cars going in on the right and out on the left, and the
model follows that. The arrows on sheet 02's side passages run the other way. `ENTRY_FLOW` in
`entrance.ts` holds the direction for the arrows, signs and self-driving.

Not modelled: the opening sheet 02 draws at the rear of G onto the rear passage. No photo shows it.

## Moving around

- Car: `W A S D`, `E` drive up a deck, `Q` down one (from the road, to LG), `F` get out, `C` camera, `R` reset.
- On foot: `W A S D`, drag to look, `E` call the lift, `F` get back in beside the car.
- `E`/`Q` in the car hand over to an autopilot; any drive key takes control back.

The car and the walker collide with the same parts that are drawn, so a wall you can see is a wall you
cannot pass and there are no invisible edges to get stuck on.

## X-ray

X-ray opens one floor at a time: the selected one, or street level when none is selected. The levels
above lift clear, the floor's walls turn see-through, and each unit carries its status. Counts come
from `floorAvailability`, the same function as the stock board, and hidden units read
“Status on request” in the public view. Switching X-ray on or off does not move the camera.

## Facade, December 2026 pass

- Boulevard corners are single sheets of `glassFront` between black posts, with a pale slab edge between storeys.
- The developer's emblem and name (cut from `logo-white.png`) stand on the stone band over the entrance.
- Side slots vary in width and show a lit ceiling band per storey; black piers with light lines carry the base.
- Passenger lifts stop at all 24 levels, parking decks included, and ask for a floor once somebody is inside.

## Parking decks and security cameras

Bays on L09 to L13 are 10.5 ft wide with two short centre islands and a zebra walkway to the lifts. The sheets draw
narrower bays and a fuller centre row, so do not read a parking count off the model. `cctv.ts` holds a suggested camera
layout (see *Camera planner* below) and an assumed control room on L01; it is not a security drawing. `network.ts` adds the
data, Wi-Fi, door and street services: copper to a cabinet on each floor (90 m limit), fibre down to the control room.

## Signs and finding the way

`src/lib/wayfinding.ts` lists every hanging sign, floor arrow and door plate per level; `src/three/Wayfinding.tsx` draws
them. The look follows the launch film (green lift signs, white arrows, yellow lane lines). Positions are suggested, as no
signage drawing was supplied. Door plates show demo availability and read "On request" for hidden units in the public view.

Leaving the car keeps it where it stands. **Continue drive** (V) returns to it from any floor, or from the outside view.

## Cars, headlights and the view from a room

- The visitor drives a BMW 7-series; a Mercedes, BMW, Land Cruiser, Range Rover or the odd Ferrari stands in each taken bay. They are
  illustrative. Files, uploaders and licence labels: `public/assets/cars/CREDITS.md`.
- Each file has a detailed and a light version. The detailed one is used on the visitor's level and the ones either side.
- Headlights come on after dark. **L** or **Lights** switches them by hand; brake lights follow the brake.
- Indoors, the panel has its own time slider with Sunrise, Noon, Sunset and Night. **Look out of a window** turns the visitor to the
  clearest window of the room, or the nearest on the floor when the room has none. Changing the time never moves them.

## Camera planner

Open **CCTV & network → Blind spots and camera planner**. Choose the ground outside or a floor.

- The area is cut into two-foot squares. A square counts as seen when a straight line from the camera reaches somebody
  standing there without meeting a wall or column, inside the lens angle and past the blind patch below the camera.
- Colours follow the pixel densities of IEC 62676-4: 250 px/m identify, 125 recognise, 62.5 observe, 25 detect.
- Only shared space is planned. Shops and homes are private and are left out.
- *Find best positions* tries places on walls and columns and keeps the camera that adds most, one at a time.
- Drag a camera to move it, the white dot to turn it. Lens, picture size, frame rate and codec change the coverage,
  the view through the camera, cable load, power and storage.
- Lens angles use typical sensor sizes and loads use typical bits per pixel. Cars, furniture and doors are not counted.
- Layout, barriers and control room are suggestions; no security drawing was supplied.

## Driving, sound and rooms

- Top speed 60, 120 or 180 km/h. `B` is the horn. The see-through stick can be faded or switched off.
- Breeze, birds, tyres, engine and distant horns are generated in the browser and start after the first click.
- Homes and the sample offices use scanned furniture (`public/assets/interiors/CREDITS.md`).
- **Full view** hides the outer walls at a window. The facade as drawn has stone between narrow windows.
