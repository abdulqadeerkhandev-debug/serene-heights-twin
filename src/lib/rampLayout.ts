import { FLOORS } from '../data/project'

/**
 * The car ramp's layout arithmetic — everything except the driven curve.
 *
 * This file is deliberately free of three.js: the 3D geometry, the vehicle
 * physics *and* the 2D massing illustration all read the same numbers, so the
 * ramp you see from outside, the ramp you drive and the ramp drawn in the
 * section can never drift apart. `lib/ramp.ts` adds the Catmull-Rom drive
 * curve on top of this.
 *
 * The film's arrival ends with the car turning off the service road, rolling
 * past the entrance and continuing *up* into the building — not parking at
 * street level. The sanctioned parking sheets put the 25′ two-lane ramp in the
 * west bay of the slab, with a turning head at each end and the lift core
 * beside it; a car climbs one deck per lap, which is what every helical or
 * switchback car-park ramp does.
 *
 * In this walkthrough the ramp is modelled as a **glazed switchback ramp tower
 * on the west flank**, in the 8 m service strip between the building's west
 * wall (x = −39) and the plot boundary (x = −47). Two reasons:
 *
 *   - it can be driven and seen from outside, which is the point of the
 *     walkthrough, without cutting a hole through seven shop plates;
 *   - it keeps every sanctioned shop bay intact instead of deleting 20% of the
 *     floor area to make room for a ramp the drawings dimension but do not
 *     place on a grid.
 *
 * The trade-off is written up in `docs/RAMP-AND-MASSING.md`. If the developer
 * issues a ramp setting-out drawing, change `RAMP` here and the geometry, the
 * physics, the camera, the HUD and the massing illustration all follow.
 *
 * A lap is two 21 m flights and two 3.4 m-radius hairpins — 63.4 m, gaining
 * 2.7 m, a 4.3% grade. That is gentle for a car, and correct for a helix: one
 * turn must clear the deck below, so the grade follows from the radius.
 * Everything is metres in the site frame: `x` along the boulevard, `z` into the
 * plot, `y` up.
 */

export const RAMP = {
  /** Centre line of the southbound lane, nearest the plot boundary. */
  laneA: -45.3,
  /** Centre line of the northbound lane, against the building's west wall. */
  laneB: -41.2,
  /** Half-width of a drivable lane. Two 3.4 m lanes. */
  laneHalf: 1.7,
  /** Front end of the flights: where the car joins at grade. */
  zFront: 10.5,
  /** Rear end of the flights: the back turning head. */
  zBack: -10.5,
  /** Radius of the hairpin at each end. */
  headRadius: 3.4,
  /** Height of the guard parapet. */
  wallHeight: 0.95,
} as const

const MID_X = (RAMP.laneA + RAMP.laneB) / 2
/** Length of one straight flight. */
const RUN = RAMP.zFront - RAMP.zBack
/** Length of one hairpin, along its centre line. */
const HEAD = Math.PI * RAMP.headRadius
/** Length of one lap: both flights and both heads. */
export const LAP = 2 * RUN + 2 * HEAD

const PARKING = FLOORS.filter((floor) => floor.zone === 'parking')

/** Floor-to-floor rise between two parking decks, from the sanctioned heights. */
export const DECK_RISE = PARKING.length > 0 ? PARKING[0].height : 2.7

/** The height the wheels sit at on the forecourt. */
export const RAMP_BASE_Y = 0.06

/** Deck-top height of a parking level (the slab is 0.26 m thick). */
export function deckTopY(levelId: string | null): number {
  if (!levelId) return 0
  let y = 0
  for (const item of FLOORS) {
    if (item.id === levelId) return y + 0.26
    y += item.height
  }
  return y
}

/** The first parking deck's slab: L08. */
export const Y_FIRST_DECK = PARKING.length > 0 ? deckTopY(PARKING[0].id) : 28.36

/** Top of the ramp: the last parking deck's slab, L17. */
export const SHAFT_TOP_Y =
  PARKING.length > 0 ? deckTopY(PARKING[PARKING.length - 1].id) : Y_FIRST_DECK + DECK_RISE * 9

/** One deck per lap, so the number of laps from grade to L08 follows from the heights. */
export const LAPS_TO_FIRST = Math.max(1, Math.round((Y_FIRST_DECK - RAMP_BASE_Y) / DECK_RISE))

/** Laps between L08 and L17. */
export const LAPS_ABOVE_FIRST = Math.max(0, Math.round((SHAFT_TOP_Y - Y_FIRST_DECK) / DECK_RISE))

/** Total laps from the forecourt to L17. */
export const LAPS_TOTAL = LAPS_TO_FIRST + LAPS_ABOVE_FIRST

/** Grade of the climb, in percent. Shown in the HUD. */
export const RAMP_GRADE = (DECK_RISE / LAP) * 100

/** Height of the ramp surface at arc length `s` from the portal. */
export function rampYAt(s: number): number {
  if (s <= 0) return RAMP_BASE_Y
  return Math.min(SHAFT_TOP_Y, RAMP_BASE_Y + (s / LAP) * DECK_RISE)
}

/** Arc length at which the ramp passes height `y`. */
export function sAtHeight(y: number): number {
  if (y <= RAMP_BASE_Y) return 0
  return ((y - RAMP_BASE_Y) / DECK_RISE) * LAP
}

/** The arc length at which a deck's landing sits: a whole number of laps. */
export function landingS(levelId: string | null): number {
  const index = PARKING.findIndex((floor) => floor.id === levelId)
  if (index < 0) return 0
  return (LAPS_TO_FIRST + index) * LAP
}

/** The portal at grade: the north end of the northbound lane, on the forecourt. */
export const PORTAL = { x: RAMP.laneB, z: RAMP.zFront }

/** Where a car leaves the ramp onto a deck's drive aisle, through the west wall. */
export const DECK_LANDING = { x: -32.0, z: 8.0 }

/**
 * A point on the lap, with its direction of travel, at arc length `s`.
 *
 * South down the east lane, round the back hairpin, north up the west lane,
 * round the front hairpin — one deck gained per lap. The lap starts and ends at
 * the north-east corner, which is the portal, so the exit onto every deck is the
 * same opening in the west wall.
 */
export function loopPointAt(s: number): { x: number; z: number; dx: number; dz: number } {
  const t = ((s % LAP) + LAP) % LAP
  const r = RAMP.headRadius

  // Outbound flight: south along the east lane.
  if (t < RUN) {
    return { x: RAMP.laneB, z: RAMP.zFront - t, dx: 0, dz: -1 }
  }
  // Back hairpin: round the south end, east lane to west lane.
  if (t < RUN + HEAD) {
    const th = ((t - RUN) / HEAD) * Math.PI
    return {
      x: MID_X + r * Math.cos(th),
      z: RAMP.zBack - r * Math.sin(th),
      dx: -Math.sin(th),
      dz: -Math.cos(th),
    }
  }
  // Return flight: north along the west lane.
  if (t < 2 * RUN + HEAD) {
    return { x: RAMP.laneA, z: RAMP.zBack + (t - RUN - HEAD), dx: 0, dz: 1 }
  }
  // Front hairpin: round the north end, back onto the east lane.
  const th = Math.PI * (1 - (t - 2 * RUN - HEAD) / HEAD)
  return {
    x: MID_X + r * Math.cos(th),
    z: RAMP.zFront + r * Math.sin(th),
    dx: Math.sin(th),
    dz: -Math.cos(th),
  }
}

/** True when the car is on the forecourt apron at the portal, ready to climb. */
export function inRampApron(x: number, z: number): boolean {
  return x > RAMP.laneA - 1.0 && x < RAMP.laneB + 2.6 && z > RAMP.zFront - 0.6 && z < 23.0
}

/** True when the point is over the ramp strip at all. */
export function onRamp(x: number, z: number): boolean {
  return (
    x > RAMP.laneA - RAMP.laneHalf - 0.4 &&
    x < RAMP.laneB + RAMP.laneHalf + 0.4 &&
    z > RAMP.zBack - 4.0 &&
    z < RAMP.zFront + 4.0
  )
}
