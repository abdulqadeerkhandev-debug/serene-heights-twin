import {
  ENTRY_VOID,
  PLATE_D,
  STACK,
  STREET_FLOOR_Y,
  STREET_INDEX,
  sheetX,
  sheetZ,
  wx,
  wz,
  type Rect,
} from './towerLayout'

/**
 * The boulevard entrance: two separate car ramps and a flight of steps each side,
 * standing in a well that is open down to the lower ground.
 *
 * Plan from sheets 01 and 02 (the basement ramp is written "12′ WIDE RAMP SLOP
 * 1:5"); the arrangement was confirmed against site photos of 24 December 2026.
 * Drawing, collisions and self-driving all read this file.
 *
 * Seen from the boulevard:
 *   left  - curved ramp DOWN to the lower ground (sheet Level 01)
 *   right - straight ramp UP to the ground floor (sheet Level 02)
 */

export type EntryRampId = 'lg' | 'g'

export interface EntryRamp {
  id: EntryRampId
  /** Level index it lands on. */
  level: number
  /** Sheet z of the inner end; the outer end is the front of the plate. */
  inner: number
  /** Clear edges at `u`: 0 at the street, 1 at the inner end. */
  edges: (u: number) => [number, number]
}

const bend = (u: number): number => 1 - (1 - u) ** 1.7

export const ENTRY_RAMPS: Record<EntryRampId, EntryRamp> = {
  lg: { id: 'lg', level: 0, inner: 217.5, edges: (u) => [32 + 5.9 * bend(u), 44.7 + 5.6 * bend(u)] },
  g: { id: 'g', level: STREET_INDEX, inner: ENTRY_VOID.z0, edges: (u) => [51.4 - 5.8 * u, 64 - 5.8 * u] },
}

/**
 * Which way the cars go round, as the owner described it: in on the right, out on
 * the left. The arrows on sheet 02's side passages run the other way (in on the
 * left), so this is one switch: exchange the two ids and flip `passageIn`.
 */
export const ENTRY_FLOW: { in: EntryRampId; out: EntryRampId; passageIn: 1 | -1 } = { in: 'g', out: 'lg', passageIn: 1 }

export const rampU = (ramp: EntryRamp, fz: number): number => (PLATE_D - fz) / (PLATE_D - ramp.inner)
const uToZ = (ramp: EntryRamp, u: number): number => PLATE_D - u * (PLATE_D - ramp.inner)
export const entryRampY = (ramp: EntryRamp, u: number): number => STACK[ramp.level].y * Math.max(0, Math.min(1, u))

/** Steps from the pavement up to the ground floor, one flight each side. */
export const ENTRY_STEPS = {
  sides: [
    [24.3, 29.5],
    [64.5, 69.7],
  ] as Array<[number, number]>,
  /** Climbs from `foot` to `head`; flat in front and behind. */
  foot: 250,
  head: 230,
  count: 10,
}

const stepY = (fz: number): number =>
  STREET_FLOOR_Y * Math.max(0, Math.min(1, (ENTRY_STEPS.foot - fz) / (ENTRY_STEPS.foot - ENTRY_STEPS.head)))

/** Heights of every entrance surface over a sheet point. */
export function entrySurfaces(fx: number, fz: number): number[] {
  const out: number[] = []
  for (const ramp of Object.values(ENTRY_RAMPS)) {
    const u = rampU(ramp, fz)
    if (u < -0.02 || u > 1) continue
    const [a, b] = ramp.edges(Math.max(0, u))
    if (fx >= a - 0.3 && fx <= b + 0.3) out.push(entryRampY(ramp, u))
  }
  if (fz >= ENTRY_VOID.z0) for (const [a, b] of ENTRY_STEPS.sides) if (fx >= a - 0.3 && fx <= b + 0.3) out.push(stepY(fz))
  return out
}

/** The entrance ramp a body is standing on, if any. */
export function entryRampAt(x: number, y: number, z: number): EntryRamp | null {
  const fx = sheetX(x)
  const fz = sheetZ(z)
  for (const ramp of Object.values(ENTRY_RAMPS)) {
    const u = rampU(ramp, fz)
    if (u <= 0 || u >= 1) continue
    const [a, b] = ramp.edges(u)
    if (fx >= a - 0.3 && fx <= b + 0.3 && Math.abs(entryRampY(ramp, u) - y) < 0.45) return ramp
  }
  return null
}

/** Centre line from the pavement to the flat inside (or back), in world metres. */
export function entryRun(id: EntryRampId, inward: boolean): Array<{ x: number; y: number; z: number }> {
  const ramp = ENTRY_RAMPS[id]
  const out: Array<{ x: number; y: number; z: number }> = []
  for (let fz = PLATE_D + 9; fz >= ramp.inner - 7; fz -= 1.5) {
    const u = Math.max(0, Math.min(1, rampU(ramp, fz)))
    const [a, b] = ramp.edges(u)
    out.push({ x: wx((a + b) / 2), y: entryRampY(ramp, u), z: wz(fz) })
  }
  return inward ? out : out.reverse()
}

/** Something that stops cars and people here; heights above the road. */
export interface Guard extends Rect {
  y0: number
  y1: number
  /** `upstand` is drawn as a smooth sloping wall, `glass` as a balustrade. */
  kind: 'upstand' | 'glass'
}

export const ENTRY_GUARDS: Guard[] = (() => {
  const out: Guard[] = []
  const T = 0.3
  for (const ramp of Object.values(ENTRY_RAMPS)) {
    const n = 20
    for (let i = 0; i < n; i += 1) {
      const u0 = i / n
      const u1 = (i + 1) / n
      const ya = entryRampY(ramp, u0)
      const yb = entryRampY(ramp, u1)
      for (const side of [0, 1] as const) {
        const x = (ramp.edges(u0)[side] + ramp.edges(u1)[side]) / 2
        out.push({
          x0: x - T,
          x1: x + T,
          z0: uToZ(ramp, u1),
          z1: uToZ(ramp, u0),
          // The basement ramp is walled down to its floor, the other one spans.
          y0: ramp.id === 'lg' ? STACK[0].y : Math.min(ya, yb) - 0.3,
          y1: Math.max(ya, yb) + 0.95,
          kind: 'upstand',
        })
      }
    }
  }
  const glass = (x0: number, x1: number, z0: number, z1: number, y: number) => out.push({ x0, x1, z0, z1, y0: y, y1: y + 1.05, kind: 'glass' })
  const [left, right] = ENTRY_STEPS.sides
  const lg = ENTRY_RAMPS.lg.edges(0)
  const g0 = ENTRY_RAMPS.g.edges(0)
  const g1 = ENTRY_RAMPS.g.edges(1)
  // Along the pavement, between the ways in
  for (const [a, b] of [[left[1], lg[0]], [lg[1], g0[0]]]) glass(a, b, PLATE_D - 0.5, PLATE_D - 0.2, 0)
  // Along the ground floor's edge over the well
  for (const [a, b] of [[left[1], g1[0]], [g1[1], right[0]]]) glass(a, b, ENTRY_VOID.z0 - 0.3, ENTRY_VOID.z0, STREET_FLOOR_Y)
  // Both sides of each flight, rising with it
  for (const [a, b] of ENTRY_STEPS.sides) {
    for (const x of [a, b]) {
      const n = 13
      const len = (PLATE_D - ENTRY_VOID.z0) / n
      for (let i = 0; i < n; i += 1) {
        const z1 = PLATE_D - i * len
        glass(x - 0.12, x + 0.12, z1 - len, z1, stepY(z1 - len))
      }
    }
  }
  return out
})()
