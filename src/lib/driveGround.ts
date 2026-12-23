import {
  CANOPY_COLUMNS,
  ENTRANCE,
  ENTRANCE_BOLLARDS,
  ENTRANCE_PORTAL_Z,
  FORECOURT_PLANTERS,
  FORECOURT_TREES,
  FRONTAGE_PALM_XS,
  FRONTAGE_PALM_Z,
  LANES,
  NEAR_SERVICE,
  PLOT,
} from './street'
import { RAMP_APRON } from './rampLayout'

/**
 * Where the car may be at street level — one source of truth, free of three.js
 * so it can be reasoned about and tested on its own.
 *
 * The ground the car can use is a union of four overlapping rectangles:
 *
 *   ROAD    the near service road lane, along the whole frontage
 *   GATE    the 46′ kerb cut: the only way between the road and the forecourt
 *   COURT   the paved forecourt in front of the slab, from the west strip to
 *           the east planters
 *   APRON   the west service strip in front of the ramp portal
 *
 * The rectangles overlap on purpose (GATE overlaps ROAD and COURT, APRON sits
 * inside COURT and extends south), so the union is one connected surface with
 * no gaps to hop. A car that leaves the union is pulled back into a rectangle
 * it was already on before the move — never into a rectangle that merely
 * happens to be nearer, which is how a car on the forecourt could otherwise
 * pop over the kerb onto the road.
 *
 * Furniture that stands on this ground (the canopy columns, bollards, kerb
 * stones, frontage palms and the west planter) is solid. The car is modelled
 * as two circles along its axis, so its bonnet stops at a column instead of
 * passing through it.
 */

/** The car's footprint, matching the body drawn in `Vehicle.tsx`. */
const CAR_HALF_WIDTH = 0.95
const CAR_HALF_LENGTH = 2.3
/** Two circles of this radius at ±`CAR_CIRCLE_OFFSET` cover the footprint. */
const CAR_RADIUS = 1.02
const CAR_CIRCLE_OFFSET = 1.12

/** Where the drive starts: on the near service road west of the plot, facing +x (east). */
export const DRIVE_START = { x: -78, z: LANES.nearServiceOuter, heading: Math.PI / 2 } as const

/* ------------------------------------------------------------------ */
/* Drivable rectangles                                                  */
/* ------------------------------------------------------------------ */

interface Rect {
  readonly x0: number
  readonly x1: number
  readonly z0: number
  readonly z1: number
}

/** Inset of the near service road lane from its paved band. */
const ROAD_INSET = 0.5
/** Half-depth of the near kerb stones, centred on the kerb line. */
const KERB_HALF_DEPTH = 0.17
/** Inner face of the near kerb (the side the forecourt sees). */
const KERB_FACE = PLOT.front - KERB_HALF_DEPTH
/** Outer face of the kerb (the road side). */
const KERB_BACK = PLOT.front + KERB_HALF_DEPTH

/** Forecourt north limit: a half-width clear of the kerb face. */
const COURT_Z_MAX = KERB_FACE - CAR_HALF_WIDTH
/** Forecourt south limit: the bonnet stops at the dark entrance portal. */
const COURT_Z_MIN = ENTRANCE_PORTAL_Z + CAR_HALF_LENGTH
/** West limit: the plot boundary (x = −47) less a half-width and a margin. */
const COURT_X_MIN = -PLOT.halfWidth + CAR_HALF_WIDTH + 0.05
/** East limit: where the landscaped east court begins. */
const COURT_X_MAX = ENTRANCE.halfWidth + 12
/** Half-width of the centre line a car may hold while passing through the kerb cut. */
const GATE_HALF = ENTRANCE.halfWidth - CAR_HALF_WIDTH

/** The near service road lane. */
const ROAD: Rect = { x0: -150, x1: 150, z0: NEAR_SERVICE.from + ROAD_INSET, z1: NEAR_SERVICE.to - ROAD_INSET }
/** The 46′ kerb cut. It overlaps the forecourt and the road, so it joins them. */
const GATE: Rect = { x0: -GATE_HALF, x1: GATE_HALF, z0: COURT_Z_MAX - 0.5, z1: ROAD.z0 + 0.6 }
/** The paved forecourt in front of the slab, west strip included. */
const COURT: Rect = { x0: COURT_X_MIN, x1: COURT_X_MAX, z0: COURT_Z_MIN, z1: COURT_Z_MAX }
/** The apron in front of the ramp portal, south of the forecourt proper. */
const APRON: Rect = { x0: RAMP_APRON.x0, x1: RAMP_APRON.x1, z0: RAMP_APRON.z0, z1: COURT_Z_MAX }

const RECTS: readonly Rect[] = [ROAD, GATE, COURT, APRON]

function inRect(r: Rect, x: number, z: number): boolean {
  return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1
}

/** True while (x, z) is on the near service road lane. */
export function inRoad(x: number, z: number): boolean {
  return inRect(ROAD, x, z)
}

/** True while (x, z) is in the 46′ kerb cut between the road and the forecourt. */
export function inEntrance(x: number, z: number): boolean {
  return inRect(GATE, x, z)
}

/** True while (x, z) is on the paved forecourt in front of the slab. */
export function inCourt(x: number, z: number): boolean {
  return inRect(COURT, x, z)
}

/** True while (x, z) is on the ramp apron at the portal — where E starts a climb. */
export function inApron(x: number, z: number): boolean {
  return inRect(APRON, x, z)
}

/* ------------------------------------------------------------------ */
/* Solid furniture                                                      */
/* ------------------------------------------------------------------ */

interface Circle {
  x: number
  z: number
  r: number
}

interface Box {
  x0: number
  x1: number
  z0: number
  z1: number
}

const CIRCLES: readonly Circle[] = [
  // Bronze canopy columns (base radius 0.34 m)
  ...CANOPY_COLUMNS.map((c) => ({ x: c.x, z: c.z, r: 0.34 })),
  // Brass bollards edging the driveway
  ...ENTRANCE_BOLLARDS.map((b) => ({ x: b.x, z: b.z, r: 0.12 })),
  // Frontage date palms (trunk radius 0.24 m at the base)
  ...FRONTAGE_PALM_XS.map((x) => ({ x, z: FRONTAGE_PALM_Z, r: 0.26 })),
  // Courtyard trees inside the plot
  ...FORECOURT_TREES.map((t) => ({ x: t.x, z: t.z, r: 0.3 })),
]

const BOXES: readonly Box[] = [
  // The near kerb, broken at the 46′ entrance cut
  { x0: ENTRANCE.halfWidth, x1: 400, z0: KERB_FACE, z1: KERB_BACK },
  { x0: -400, x1: -ENTRANCE.halfWidth, z0: KERB_FACE, z1: KERB_BACK },
  // Landscaped planters
  ...FORECOURT_PLANTERS.map((p) => ({
    x0: p.x - p.halfWidth,
    x1: p.x + p.halfWidth,
    z0: p.z - p.halfDepth,
    z1: p.z + p.halfDepth,
  })),
]

/**
 * Push the car out of any furniture it overlaps. Both footprint circles are
 * tested; the car centre is moved by whatever each contact needs.
 */
function pushOut(x: number, z: number, heading: number): { x: number; z: number; moved: boolean } {
  const fx = Math.sin(heading)
  const fz = Math.cos(heading)
  let px = x
  let pz = z
  let moved = false

  for (let pass = 0; pass < 4; pass += 1) {
    let touched = false
    for (const offset of [CAR_CIRCLE_OFFSET, -CAR_CIRCLE_OFFSET]) {
      let cx = px + fx * offset
      let cz = pz + fz * offset

      for (const o of CIRCLES) {
        const dx = cx - o.x
        const dz = cz - o.z
        const reach = o.r + CAR_RADIUS
        const d2 = dx * dx + dz * dz
        if (d2 >= reach * reach) continue
        const d = Math.sqrt(d2)
        // Degenerate case (centre exactly on the obstacle): back out forwards.
        const nx = d > 1e-6 ? dx / d : fx
        const nz = d > 1e-6 ? dz / d : fz
        const push = reach - d + 1e-3
        px += nx * push
        pz += nz * push
        cx += nx * push
        cz += nz * push
        touched = true
      }

      for (const b of BOXES) {
        const qx = Math.min(b.x1, Math.max(b.x0, cx))
        const qz = Math.min(b.z1, Math.max(b.z0, cz))
        const dx = cx - qx
        const dz = cz - qz
        const d2 = dx * dx + dz * dz
        if (d2 >= CAR_RADIUS * CAR_RADIUS) continue
        let nx: number
        let nz: number
        let push: number
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2)
          nx = dx / d
          nz = dz / d
          push = CAR_RADIUS - d + 1e-3
        } else {
          // Circle centre inside the box: leave through the nearest face.
          const left = cx - b.x0
          const right = b.x1 - cx
          const near = cz - b.z0
          const far = b.z1 - cz
          const least = Math.min(left, right, near, far)
          if (least === left) {
            nx = -1
            nz = 0
            push = left + CAR_RADIUS + 1e-3
          } else if (least === right) {
            nx = 1
            nz = 0
            push = right + CAR_RADIUS + 1e-3
          } else if (least === near) {
            nx = 0
            nz = -1
            push = near + CAR_RADIUS + 1e-3
          } else {
            nx = 0
            nz = 1
            push = far + CAR_RADIUS + 1e-3
          }
        }
        px += nx * push
        pz += nz * push
        cx += nx * push
        cz += nz * push
        touched = true
      }
    }
    if (!touched) break
    moved = true
  }

  return { x: px, z: pz, moved }
}

function nearestInRect(r: Rect, x: number, z: number): { x: number; z: number; d2: number } {
  const cx = Math.min(r.x1, Math.max(r.x0, x))
  const cz = Math.min(r.z1, Math.max(r.z0, z))
  return { x: cx, z: cz, d2: (cx - x) * (cx - x) + (cz - z) * (cz - z) }
}

export interface GroundPose {
  x: number
  z: number
  heading: number
}

/**
 * Resolve a ground move. `prev` is where the car was at the end of the last
 * frame, `next` is where the physics moved it this frame. Returns the legal
 * position and whether it differs from `next` (`hit`), which the caller uses
 * to scrub speed.
 */
export function clampGround(prev: { x: number; z: number }, next: GroundPose): { x: number; z: number; hit: boolean } {
  // Rectangles the car was on before this frame's move. A position that ends
  // up outside the union is pulled back into one of these.
  const from = RECTS.filter((r) => inRect(r, prev.x, prev.z))
  const pool = from.length > 0 ? from : RECTS

  let x = next.x
  let z = next.z

  for (let pass = 0; pass < 6; pass += 1) {
    const sx = x
    const sz = z
    const pushed = pushOut(x, z, next.heading)
    let nx = pushed.x
    let nz = pushed.z

    if (!RECTS.some((r) => inRect(r, nx, nz))) {
      let best = Number.POSITIVE_INFINITY
      let bx = nx
      let bz = nz
      for (const r of pool) {
        const p = nearestInRect(r, nx, nz)
        if (p.d2 < best) {
          best = p.d2
          bx = p.x
          bz = p.z
        }
      }
      nx = bx
      nz = bz
    }

    x = nx
    z = nz
    if (Math.abs(x - sx) < 1e-4 && Math.abs(z - sz) < 1e-4) break
  }

  // A pinch between furniture and the kerb can leave a contact unresolved after
  // the last pass. Hold the car where it was rather than let it tunnel through.
  if (!RECTS.some((r) => inRect(r, x, z)) || pushOut(x, z, next.heading).moved) {
    return { x: prev.x, z: prev.z, hit: true }
  }

  return {
    x,
    z,
    hit: Math.abs(x - next.x) > 5e-4 || Math.abs(z - next.z) > 5e-4,
  }
}
