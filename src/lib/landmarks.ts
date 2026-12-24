import { FAR_SERVICE, FAR_VERGE, KERB_NEAR } from './street'

/**
 * What stands and runs between the plot and CBD Punjab, in site metres.
 *
 * Positions come from OpenStreetMap where it has them (the Ali Zaib Road
 * corner, Route 47 into CBD, the underpass line, the Centre Point footprint).
 * The corner mall is placed from the owner's directions and the developer's
 * renders, because the map has no building there. All heights and facades are
 * estimates read off those renders, not surveys.
 */

type Pt = [number, number]

export interface Landmark {
  id: string
  name: string
  note: string
  pts: Pt[]
  h: number
}

export const LANDMARKS: Landmark[] = [
  { id: 'mall', name: 'Tower Mall', note: 'corner of Ali Zaib Road · form estimated', pts: [[99, 14], [146, 14], [148, 0], [121, -44], [99, -44]], h: 42 },
  { id: 'centre', name: 'Centre Point Plaza', note: 'across the boulevard · height estimated', pts: [[149, 86], [175, 86], [175, 126], [149, 126]], h: 47 },
  { id: 'red', name: 'Red-brick offices', note: 'across the boulevard · from the renders', pts: [[62, 68], [92, 68], [92, 94], [62, 94]], h: 27 },
  { id: 'cbd1', name: '', note: '', pts: [[338, -62], [366, -62], [366, -34], [338, -34]], h: 78 },
  { id: 'cbd2', name: 'CBD Punjab', note: 'business district · illustrative massing', pts: [[342, -118], [374, -118], [374, -90], [342, -90]], h: 112 },
  { id: 'cbd3', name: '', note: '', pts: [[382, -92], [408, -92], [408, -60], [382, -60]], h: 62 },
  { id: 'cbd4', name: '', note: '', pts: [[252, -78], [284, -78], [284, -46], [252, -46]], h: 58 },
  { id: 'cbd5', name: '', note: '', pts: [[250, -142], [286, -142], [286, -106], [250, -106]], h: 88 },
]

/** The gateway sign on the island between the two arms of Ali Zaib Road. */
export const CBD_SIGN = { x: 190, z: 17, h: 24 }

/** Openings in the near verge, footpath and trees where side roads join. */
export const JUNCTIONS: ReadonlyArray<{ from: number; to: number }> = [
  { from: 138, to: 174 },
  { from: 236, to: 264 },
  { from: 286, to: 303 },
]
export const atJunction = (x: number, margin = 0): boolean => JUNCTIONS.some((j) => x > j.from - margin && x < j.to + margin)

/** Ground kept free of filler blocks and of mapped buildings we replace. */
const CLEAR = [
  { x0: 96, x1: 152, z0: -48, z1: 22 },
  { x0: 144, x1: 198, z0: 80, z1: 132 },
  { x0: 56, x1: 98, z0: 62, z1: 98 },
  { x0: 176, x1: 210, z0: 4, z1: 26 },
  { x0: 244, x1: 414, z0: -148, z1: 24 },
]
/** The walled garden and houses between the plot and the corner mall. */
export const GARDEN = { x0: 26, x1: 80, z0: -34, z1: 20.4 }
/** Garden, lawns and planting along the CBD road. */
export const LAWNS = [GARDEN, { x0: 246, x1: 282, z0: -40, z1: 2 }, { x0: 332, x1: 408, z0: -26, z1: 19 }, { x0: 380, x1: 408, z0: -140, z1: -98 }]
export const PARK_TREES: ReadonlyArray<{ x: number; z: number; s: number }> = LAWNS.flatMap((g, k) => {
  const out: Array<{ x: number; z: number; s: number }> = []
  for (let x = g.x0 + 5; x < g.x1 - 3; x += 9.5) {
    for (let z = g.z0 + 5; z < g.z1 - 3; z += 10.5) {
      const j = Math.sin(x * 7.3 + z * 3.1 + k)
      if (j > -0.35) out.push({ x: x + j * 2.4, z: z - j * 2, s: 0.8 + 0.45 * Math.abs(j) })
    }
  }
  return out
})
export const keptClear = (x: number, z: number, r = 0): boolean =>
  CLEAR.some((c) => x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r)

/* ------------------------------------------------------------------ */
/* The CBD underpass                                                    */
/* ------------------------------------------------------------------ */

/**
 * Down from the far service road, a right-hand curve under both carriageways,
 * and up into CBD beside Route 47. The mapped slip road has the same start, end
 * and curve; it is drawn here as straight, arc, straight.
 */
export const UNDERPASS = {
  half: 3.4,
  depth: 5.5,
  /** Top of the ramp on the far side, heading −x. */
  x0: 394,
  z0: (FAR_SERVICE.from + FAR_SERVICE.to) / 2,
  bend: { x: 337, z: 35, r: 22 },
  /** Foot of the ramp up into CBD, and its top. */
  riseFrom: 18,
  z1: -36,
}
/** The road carries over between these lines; outside them the cut is open. */
export const DECK = { from: KERB_NEAR - 2.4, to: FAR_VERGE.to }

const U = UNDERPASS
const RUN_IN = U.x0 - U.bend.x
const ARC = (Math.PI / 2) * U.bend.r
const RUN_OUT = U.bend.z - U.z1
export const UNDERPASS_LENGTH = RUN_IN + ARC + RUN_OUT
const LANE_X = U.bend.x - U.bend.r

const ease = (t: number): number => {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

function depthAt(s: number): number {
  const up = RUN_IN + ARC + (U.bend.z - U.riseFrom)
  return -U.depth * Math.min(ease(s / RUN_IN), ease((UNDERPASS_LENGTH - s) / (UNDERPASS_LENGTH - up)))
}

/** A point `off` metres to the right of the centre line, `s` metres along. */
export function underpassPoint(s: number, off = 0): { x: number; y: number; z: number; heading: number } {
  const y = depthAt(s)
  if (s <= RUN_IN) return { x: U.x0 - s, y, z: U.z0 - off, heading: -Math.PI / 2 }
  if (s < RUN_IN + ARC) {
    const a = (s - RUN_IN) / U.bend.r
    const r = U.bend.r - off
    return { x: U.bend.x - r * Math.sin(a), y, z: U.bend.z + r * Math.cos(a), heading: -Math.PI / 2 - a }
  }
  return { x: LANE_X + off, y, z: U.bend.z - (s - RUN_IN - ARC), heading: Math.PI }
}

/** Where a plan point falls on the underpass, or null when it is off it. */
export function underpassAt(x: number, z: number): { y: number; off: number; nx: number; nz: number } | null {
  const reach = U.half + 0.4
  if (x >= U.bend.x && x <= U.x0) {
    const off = U.z0 - z
    return Math.abs(off) <= reach ? { y: depthAt(U.x0 - x), off, nx: 0, nz: -1 } : null
  }
  if (z <= U.bend.z && z >= U.z1) {
    const off = x - LANE_X
    return Math.abs(off) <= reach ? { y: depthAt(RUN_IN + ARC + U.bend.z - z), off, nx: 1, nz: 0 } : null
  }
  if (x < U.bend.x && z > U.bend.z) {
    const dx = x - U.bend.x
    const dz = z - U.bend.z
    const d = Math.hypot(dx, dz)
    const off = U.bend.r - d
    if (Math.abs(off) > reach) return null
    return { y: depthAt(RUN_IN + Math.atan2(-dx, dz) * U.bend.r), off, nx: -dx / d, nz: -dz / d }
  }
  return null
}

export const underDeck = (z: number): boolean => z > DECK.from && z < DECK.to

/** The two rectangles cut out of the ground and the far service road. */
const outer = U.bend.r + U.half
const northWest = U.bend.x - Math.sqrt(outer ** 2 - (DECK.to - U.bend.z) ** 2)
export const CUTS = {
  north: { x0: northWest, x1: U.x0, z0: DECK.to, z1: FAR_SERVICE.to },
  south: { x0: LANE_X - U.half, x1: LANE_X + U.half, z0: U.z1, z1: DECK.from },
}

/** Parapets round the open cuts, for anyone at street level. */
export const PARAPETS = (() => {
  const t = 0.3
  const { north: n, south: s } = CUTS
  return [
    { x0: s.x0 - t, x1: s.x0, z0: s.z0 + 9, z1: s.z1 },
    { x0: s.x1, x1: s.x1 + t, z0: s.z0 + 9, z1: s.z1 },
    { x0: s.x0 - t, x1: s.x1 + t, z0: s.z1, z1: s.z1 + t },
    { x0: n.x0 - t, x1: n.x1 - 9, z0: n.z0 - t, z1: n.z0 },
    { x0: n.x0 - t, x1: n.x1 - 9, z0: n.z1, z1: n.z1 + t },
    { x0: n.x0 - t, x1: n.x0, z0: n.z0, z1: n.z1 },
  ]
})()

/** Mapped tunnels, which the flat road layer must not draw across the street. */
const TUNNELS: Pt[][] = [
  [[262, 45], [242, 41], [229, 37], [219, 33], [206, 23], [185, 3], [163, -25]],
  [[342, 42], [336, 38], [332, 36], [325, 28], [321, 21], [317, 14], [314, 9], [313, 2], [312, -8], [318, -35]],
]
export const isTunnel = (a: Pt, b: Pt): boolean =>
  TUNNELS.some((line) => {
    const near = (p: Pt) => line.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5)
    return near(a) && near(b)
  })
