import { FAR_CARRIAGE, NEAR_CARRIAGE, NEAR_SERVICE, FAR_SERVICE, ROAD_WEST } from './street'

/**
 * The boulevard between Liberty Roundabout and the straight section in front of
 * the plot.
 *
 * The bend, the two U-turns through the median and the point where the service
 * road leaves the boulevard are on OpenStreetMap. They are drawn here as smooth
 * curves that meet the hand-built section at `ROAD_WEST`, so each sits within
 * about 30 m of its mapped place.
 */

export const WEST_END = -340

type Line = ReadonlyArray<readonly [number, number]>
const mid = (b: { from: number; to: number }): number => (b.from + b.to) / 2

const SERVICE: Line = [[-330, 77], [-318, 64], [-300, 53], [-275, 42], [-258, 36], [-240, 31.2], [-222, 28.4], [ROAD_WEST, mid(NEAR_SERVICE)]]
const NEAR: Line = [[WEST_END, 84], [-329, 80.5], [-300, 66], [-275, 54], [-258, 47], [-240, 41.5], [-222, 38], [ROAD_WEST, mid(NEAR_CARRIAGE)]]
const FAR: Line = [[WEST_END, 119], [-325, 110], [-297, 92], [-270, 77], [-250, 66], [-232, 55.5], [-218, 49.5], [ROAD_WEST, mid(FAR_CARRIAGE)]]
const FAR_SIDE: Line = [[-322, 120], [-297, 104], [-270, 88], [-250, 76.5], [-232, 65.5], [-218, 59.2], [ROAD_WEST, mid(FAR_SERVICE)]]

/** A smooth curve through the points; level at the east end, constant beyond. */
function curve(line: Line): (x: number) => number {
  const n = line.length
  const slope = line.map((_, i) => {
    if (i === n - 1) return 0
    const a = line[Math.max(0, i - 1)]
    const b = line[i + 1]
    return (b[1] - a[1]) / (b[0] - a[0])
  })
  return (x) => {
    if (x >= line[n - 1][0]) return line[n - 1][1]
    if (x <= line[0][0]) return line[0][1] + (x - line[0][0]) * slope[0]
    let i = 0
    while (x > line[i + 1][0]) i += 1
    const h = line[i + 1][0] - line[i][0]
    const t = (x - line[i][0]) / h
    const t2 = t * t
    const t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * line[i][1] + (t3 - 2 * t2 + t) * h * slope[i] + (3 * t2 - 2 * t3) * line[i + 1][1] + (t3 - t2) * h * slope[i + 1]
  }
}

export interface Approach {
  id: 'service' | 'near' | 'far' | 'farSide'
  from: number
  half: number
  z: (x: number) => number
}

export const APPROACH: Record<Approach['id'], Approach> = {
  service: { id: 'service', from: -330, half: 3.6, z: curve(SERVICE) },
  near: { id: 'near', from: WEST_END, half: 3.8, z: curve(NEAR) },
  far: { id: 'far', from: WEST_END, half: 3.8, z: curve(FAR) },
  farSide: { id: 'farSide', from: -322, half: 3.6, z: curve(FAR_SIDE) },
}

export interface UTurn {
  id: string
  name: string
  x: number
  /** How far the loop swings along the road, and to which side. */
  swing: number
  /** Lane centre it leaves, and the one it joins. */
  from: 'near' | 'far'
}

/** Coming from Liberty, the first lets you turn back; the second brings Kalma Chowk traffic round to the plot. */
export const U_TURNS: ReadonlyArray<UTurn> = [
  { id: 'back', name: 'U-turn to Liberty', x: -270, swing: 11, from: 'near' },
  { id: 'plot', name: 'U-turn to Serene Heights', x: -234, swing: -9, from: 'far' },
]

/** A point on a U-turn: t runs 0 to 1 from the carriageway it leaves. */
export function uTurnPoint(turn: UTurn, t: number): { x: number; z: number } {
  const a = APPROACH.near.z(turn.x) + 1.9
  const b = APPROACH.far.z(turn.x) - 1.9
  const [z0, z1] = turn.from === 'near' ? [a, b] : [b, a]
  return { x: turn.x + turn.swing * Math.sin(Math.PI * t), z: (z0 + z1) / 2 - ((z1 - z0) / 2) * Math.cos(Math.PI * t) }
}

/** Is this point on the hand-drawn approach? Mapped roads give way to it. */
export function onApproach(x: number, z: number, margin = 0): boolean {
  if (x > ROAD_WEST + margin || x < WEST_END - margin) return false
  const low = x > -330 ? APPROACH.service.z(x) : APPROACH.near.z(x)
  const high = x > -322 ? APPROACH.farSide.z(x) : APPROACH.far.z(x)
  return z > low - 6 - margin && z < high + 6 + margin
}
