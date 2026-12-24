import { INITIAL_UNITS } from '../data/project'
import { STACK, layoutBays, wx, wz } from './towerLayout'

interface Spot {
  x: number
  y: number
  z: number
}
const cache = new Map<number, Spot[]>()

/** Ceiling lights of a level: along the window side of each home, or on a grid. */
function spotsOf(index: number): Spot[] {
  const hit = cache.get(index)
  if (hit) return hit
  const { floor, y, h } = STACK[index]
  const at = (fx: number, fz: number): Spot => ({ x: wx(fx), y: y + h - 1.15, z: wz(fz) })
  const out: Spot[] = []
  if (floor.zone === 'residence' || floor.zone === 'shop') {
    for (const { rect: r } of layoutBays(floor, INITIAL_UNITS)) {
      const n = Math.max(1, Math.round((r.z1 - r.z0) / 16))
      for (let i = 0; i < n; i += 1) {
        const z = r.z0 + ((i + 0.5) * (r.z1 - r.z0)) / n
        for (const k of [0.25, 0.72]) out.push(at(r.x0 + (r.x1 - r.x0) * k, z))
      }
    }
  }
  if (floor.zone !== 'residence') for (const fx of [31, 56, 83]) for (let z = 12; z < 250; z += 17) out.push(at(fx, z))
  cache.set(index, out)
  return out
}

export function lightsNear(index: number, x: number, z: number): Spot[] {
  const d = (s: Spot) => Math.hypot(s.x - x, s.z - z)
  return [...spotsOf(index)].sort((a, b) => d(a) - d(b)).slice(0, 3)
}
