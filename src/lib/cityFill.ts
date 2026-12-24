import { MAP_BUILDINGS, MAP_RINGS, MAP_ROADS, type MapBuilding } from '../data/gulbergMap'
import { GARDEN, keptClear } from './landmarks'
import { onApproach } from './liberty'
import { ROAD_EAST, ROAD_WEST } from './street'

/**
 * Low-rise filler between the mapped buildings.
 *
 * OpenStreetMap has only the larger footprints here, which leaves the plot
 * standing in an empty field. These blocks are illustrative, carry no names,
 * stay two to five storeys high, and keep clear of every mapped building and
 * road, so the real landmarks still read as themselves.
 */

const hash = (a: number, b: number): number => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return x - Math.floor(x)
}

const HALF_ROAD: Record<number, number> = { 1: 7.5, 2: 6, 3: 4.75, 4: 3.25 }

const segments = [
  ...MAP_ROADS.flatMap((road) => road.p.slice(1).map((b, i) => ({ a: road.p[i], b, w: HALF_ROAD[road.c] ?? 4 }))),
  ...MAP_RINGS.flatMap((ring) => ring.p.map((a, i) => ({ a, b: ring.p[(i + 1) % ring.p.length], w: 8 }))),
]

const nearRoad = (x: number, z: number, r: number): boolean =>
  segments.some(({ a, b, w }) => {
    const ex = b[0] - a[0]
    const ez = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1)))
    return Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t) < r + w + 3
  })

const mapped = MAP_BUILDINGS.map((b) => {
  const xs = b.pts.map((p) => p[0])
  const zs = b.pts.map((p) => p[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
})

export const CITY_FILL: MapBuilding[] = (() => {
  const out: MapBuilding[] = []
  const step = 27
  for (let i = -26; i <= 26; i += 1) {
    for (let j = -22; j <= 24; j += 1) {
      const roll = hash(i, j)
      if (roll < 0.16) continue
      const x = i * step + (hash(j, i) - 0.5) * 5
      const z = j * step + 10 + (hash(i + 9, j) - 0.5) * 5
      const hx = 7 + hash(i, j + 5) * 4
      const hz = 7 + hash(i + 3, j) * 4
      const r = Math.max(hx, hz)
      // The plot, its side passages and the hand-built boulevard stay clear.
      if (Math.abs(x) < 24 + r && z > -78 - r && z < 26) continue
      if (x > ROAD_WEST - r && x < ROAD_EAST + r && z > 17 - r && z < 66 + r) continue
      if (keptClear(x, z, r) || onApproach(x, z, r)) continue
      if (x > GARDEN.x0 - r && x < GARDEN.x1 + 14 + r && z > GARDEN.z0 - r && z < 26) continue
      if (mapped.some((m) => x + hx + 3 > m.x0 && x - hx - 3 < m.x1 && z + hz + 3 > m.z0 && z - hz - 3 < m.z1)) continue
      if (nearRoad(x, z, r)) continue
      const storeys = 2 + Math.floor(hash(i * 3, j * 7) ** 2 * 4)
      out.push({
        n: '',
        a: 0,
        x: 0,
        h: storeys * 3.35 + 0.9,
        pts: [[x - hx, z - hz], [x + hx, z - hz], [x + hx, z + hz], [x - hx, z + hz]],
      } as unknown as MapBuilding)
    }
  }
  return out
})()

/** Garden trees in the gaps between the filler blocks. */
export const CITY_TREES: Array<{ x: number; z: number; s: number }> = CITY_FILL.filter((_, i) => i % 2 === 0)
  .map((b, i) => ({ x: b.pts[1][0] + 2.2, z: b.pts[1][1] + 3 + (i % 5) * 2, s: 0.8 + hash(i, 3) * 0.6 }))
  .filter((t) => !nearRoad(t.x, t.z, 0.6) && !keptClear(t.x, t.z, 1.5) && !onApproach(t.x, t.z, 1))
