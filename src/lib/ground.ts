import { MAP_BUILDINGS } from '../data/gulbergMap'
import { CITY_FILL } from './cityFill'
import { ENTRY_GUARDS, entrySurfaces } from './entrance'
import { levelParts } from './levelParts'
import { useSettings } from './settings'
import { isInsideLift, liftDoorBox, liftDoorOpen, liftStates } from './lifts'
import {
  FRONT_FACE,
  FT,
  HALF_W,
  RAMP,
  REAR_FACE,
  ROOF_INDEX,
  SHOP_PAIRS,
  STACK,
  STAIRS,
  STAIR_TOP_INDEX,
  dogLegRise,
  inRect,
  levelIndexAt,
  rampParam,
  sheetX,
  sheetZ,
  slabHoles,
  wx,
  wz,
} from './towerLayout'
import { CBD_SIGN, GARDEN, LANDMARKS, PARAPETS, PARK_TREES, UNDERPASS, atJunction, keptClear, underDeck, underpassAt } from './landmarks'
import { BOUNDARY, LAMPS, NEAR_VERGE, PALMS, STREET_TREES } from './street'

/**
 * Where a car or a person may be, for the whole site: open ground, the
 * two entrance ramps and steps, every floor, the ramp, the stairs and the lift cars.
 *
 * Nothing here remembers which "zone" somebody is in. A position has a height,
 * and the only questions are which surfaces pass under this point, and which
 * walls are near it at that height. That is what lets a car roll from the road
 * up the ramp to any deck without a scripted hop, and what stops it from ever
 * being trapped between two rectangles that disagree.
 */

export interface Box2 {
  x0: number
  x1: number
  z0: number
  z1: number
}

interface Circle {
  x: number
  z: number
  r: number
}

/** A round probe fixed to a body: offset along its heading, and radius. */
export interface Probe {
  along: number
  r: number
}

export const CAR_PROBES: Probe[] = [
  { along: 1.45, r: 0.98 },
  { along: 0, r: 0.98 },
  { along: -1.45, r: 0.98 },
]
export const WALK_PROBES: Probe[] = [{ along: 0, r: 0.28 }]

const WORLD_LIMIT = 1300

export const insideTower = (x: number, z: number): boolean =>
  Math.abs(x) <= HALF_W + 0.05 && z <= FRONT_FACE + 0.05 && z >= REAR_FACE - 0.05

/* ------------------------------------------------------------------ */
/* Surfaces                                                             */
/* ------------------------------------------------------------------ */

/** Behind this line on the sheet there is nothing of the entrance. */
const ENTRY_Z = 214
const holesByLevel = STACK.map((item) => slabHoles(item.index))

/**
 * The surface under a point for a body at height `y`: the highest one it could
 * be standing on or step up to. Null means a drop or a wall.
 */
export function surfaceAt(x: number, z: number, y: number, step = 0.5, drop = 0.75): number | null {
  if (!insideTower(x, z)) {
    const u = underpassAt(x, z)
    // Under the road there are two surfaces; the open cut has only the lower.
    if (u && Math.abs(u.off) <= UNDERPASS.half && (!underDeck(z) || y < -1.5)) return u.y >= y - drop && u.y <= y + step ? u.y : null
    return y < 3 && y > -1.2 ? 0 : null
  }
  const fx = sheetX(x)
  const fz = sheetZ(z)
  let best = -Infinity
  const consider = (h: number) => {
    if (h <= y + step && h > best) best = h
  }
  for (const item of STACK) {
    if (item.y > y + 5 || item.y < y - 6) continue
    const i = item.index
    if (!holesByLevel[i].some((h) => inRect(h, fx, fz))) consider(item.y)
    if (i < RAMP.topIndex) {
      const p = rampParam(fx, fz)
      if (p && p.r >= RAMP.inner - 0.6 && p.r <= RAMP.outer + 0.4) consider(item.y + p.t * item.h)
    }
    if (i <= STAIR_TOP_INDEX) {
      for (const stair of STAIRS) if (inRect(stair.rect, fx, fz)) consider(item.y + dogLegRise(stair, fx, fz, item.h))
    }
  }
  if (fz > ENTRY_Z) for (const h of entrySurfaces(fx, fz)) consider(h)
  for (const pair of SHOP_PAIRS) {
    if (inRect(pair.stair, fx, fz)) {
      const item = STACK[pair.lowerIndex]
      consider(item.y + (item.h * (pair.stair.z1 - fz)) / (pair.stair.z1 - pair.stair.z0))
    }
  }
  for (const lift of liftStates) if (inRect(lift.def.shaft, fx, fz)) consider(lift.y)
  return best >= y - drop ? best : null
}

/* ------------------------------------------------------------------ */
/* Solids                                                               */
/* ------------------------------------------------------------------ */

/** A solid with a height range, in metres above its level's floor. */
interface Solid extends Box2 {
  y0: number
  y1: number
}

const solidCache = new Map<number, Solid[]>()

/** Does a solid stand in the way of a body whose feet are `dy` above the floor? */
const blocks = (b: Solid, dy: number): boolean => b.y1 > dy + 0.05 && b.y0 < dy + 1.4

function levelSolids(index: number): Solid[] {
  const hit = solidCache.get(index)
  if (hit) return hit
  const { parts, cars } = levelParts(index)
  const out: Solid[] = parts
    .filter((p) => p.solid)
    .map((p) => ({ x0: wx(p.x0), x1: wx(p.x1), z0: wz(p.z0), z1: wz(p.z1), y0: p.y0,
      // A sliver on the floor marks a line nobody crosses at any height.
      y1: p.y1 <= 0.03 ? 99 : p.y1 }))
  for (const car of cars) {
    const across = Math.abs(Math.sin(car.heading)) > 0.5
    const hx = across ? 2.15 : 0.9
    const hz = across ? 0.9 : 2.15
    out.push({ x0: wx(car.fx) - hx, x1: wx(car.fx) + hx, z0: wz(car.fz) - hz, z1: wz(car.fz) + hz, y0: 0, y1: 1.5 })
  }
  solidCache.set(index, out)
  return out
}

const GROUND_BOXES: Box2[] = [
  { x0: -BOUNDARY.x - BOUNDARY.thickness, x1: -BOUNDARY.x, z0: BOUNDARY.z0, z1: BOUNDARY.z1 },
  { x0: BOUNDARY.x, x1: BOUNDARY.x + BOUNDARY.thickness, z0: BOUNDARY.z0, z1: BOUNDARY.z1 },
  { x0: -BOUNDARY.x, x1: BOUNDARY.x, z0: BOUNDARY.z0 - BOUNDARY.thickness, z1: BOUNDARY.z0 },
  { x0: GARDEN.x0, x1: GARDEN.x1, z0: GARDEN.z1, z1: GARDEN.z1 + 0.3 },
  // The tower itself, seen from outside: the way in is the 46′ front opening
  { x0: -HALF_W - 0.3, x1: -HALF_W, z0: REAR_FACE, z1: FRONT_FACE - 0.4 },
  { x0: HALF_W, x1: HALF_W + 0.3, z0: REAR_FACE, z1: FRONT_FACE - 0.4 },
  { x0: -HALF_W, x1: HALF_W, z0: REAR_FACE - 0.3, z1: REAR_FACE },
]

/** Walls and balustrades of the entrance, with heights above the road. */
const ENTRY_SOLIDS: Solid[] = ENTRY_GUARDS.map((g) => ({ x0: wx(g.x0), x1: wx(g.x1), z0: wz(g.z0), z1: wz(g.z1), y0: g.y0, y1: g.y1 }))

/** Street trees and lamps, less those standing in the mouth of a side road. */
export const TREES = [...STREET_TREES.filter((t) => t.z > NEAR_VERGE.to || !atJunction(t.x, 2)), ...PARK_TREES]
export const LAMP_POSTS = LAMPS.filter((l) => l.z > NEAR_VERGE.to || !atJunction(l.x, 1))

const GROUND_CIRCLES: Circle[] = [
  { x: CBD_SIGN.x, z: CBD_SIGN.z, r: 0.7 },
  ...PALMS.map((p) => ({ x: p.x, z: p.z, r: 0.28 })),
  ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.2 })),
  ...LAMP_POSTS.map((l) => ({ x: l.x, z: l.z, r: 0.14 })),
]

/** Mapped buildings not drawn: those on the plot, and those built by hand. */
export const onPlot = (pts: Array<[number, number]>): boolean =>
  pts.some(([x, z]) => (Math.abs(x) < 25 && z > -82 && z < 26) || keptClear(x, z))

/** The suggested guard's booth, on the forecourt beside the way in. */
export const BOOTH = { x: 9.6, z: 18.6, w: 1.9, d: 1.7, h: 2.5 }
const BOOTH_BOX: Box2 = { x0: BOOTH.x - BOOTH.w / 2, x1: BOOTH.x + BOOTH.w / 2, z0: BOOTH.z - BOOTH.d / 2, z1: BOOTH.z + BOOTH.d / 2 }

const CELL = 60
const cityGrid = (() => {
  const grid = new Map<string, Array<Array<[number, number]>>>()
  const standing = [...MAP_BUILDINGS, ...CITY_FILL].filter((b) => b.h >= 4 && !onPlot(b.pts))
  for (const b of [...standing, ...LANDMARKS]) {
    const xs = b.pts.map((p) => p[0])
    const zs = b.pts.map((p) => p[1])
    for (let i = Math.floor((Math.min(...xs) - 3) / CELL); i <= Math.floor((Math.max(...xs) + 3) / CELL); i += 1) {
      for (let j = Math.floor((Math.min(...zs) - 3) / CELL); j <= Math.floor((Math.max(...zs) + 3) / CELL); j += 1) {
        const key = `${i}:${j}`
        const list = grid.get(key)
        if (list) list.push(b.pts)
        else grid.set(key, [b.pts])
      }
    }
  }
  return grid
})()

interface Push {
  x: number
  z: number
}

function outOfBox(b: Box2, x: number, z: number, r: number): Push | null {
  const qx = Math.min(b.x1, Math.max(b.x0, x))
  const qz = Math.min(b.z1, Math.max(b.z0, z))
  const dx = x - qx
  const dz = z - qz
  const d2 = dx * dx + dz * dz
  if (d2 >= r * r) return null
  if (d2 > 1e-10) {
    const d = Math.sqrt(d2)
    return { x: (dx / d) * (r - d), z: (dz / d) * (r - d) }
  }
  const left = x - b.x0
  const right = b.x1 - x
  const near = z - b.z0
  const far = b.z1 - z
  const least = Math.min(left, right, near, far)
  if (least === left) return { x: -(left + r), z: 0 }
  if (least === right) return { x: right + r, z: 0 }
  if (least === near) return { x: 0, z: -(near + r) }
  return { x: 0, z: far + r }
}

export function outOfPolygon(pts: Array<[number, number]>, x: number, z: number, r: number): Push | null {
  let inside = false
  let best = Infinity
  let nx = 0
  let nz = 0
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [ax, az] = pts[i]
    const [bx, bz] = pts[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
    const ex = bx - ax
    const ez = bz - az
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)))
    const dx = x - (ax + ex * t)
    const dz = z - (az + ez * t)
    const d = Math.hypot(dx, dz)
    if (d < best) {
      best = d
      nx = dx / (d || 1)
      nz = dz / (d || 1)
    }
  }
  if (inside) return { x: -nx * (best + r), z: -nz * (best + r) }
  return best < r ? { x: nx * (r - best), z: nz * (r - best) } : null
}

/** Where the helicopter stands on the roof; `heli.ts` keeps it up to date. */
export const parkedHeli = { x: 0, z: 0, heading: 0, here: false }
/** Its cabin and tail as circles: distance along it, and radius. */
const HELI_BODY = [[-7, 0.5], [-6, 0.5], [-5, 0.5], [-4, 0.6], [-3, 0.7], [-2, 1], [-0.8, 1.4], [0.6, 1.45], [2, 1.3], [3.4, 0.9]]

/** Visit every push that applies to a circle at this place and height. */
function pushes(x: number, y: number, z: number, r: number, apply: (p: Push) => void): void {
  if (y < 4 && z > wz(ENTRY_Z) && z < FRONT_FACE + 2) {
    for (const b of ENTRY_SOLIDS) {
      if (!blocks(b, y)) continue
      const p = outOfBox(b, x, z, r)
      if (p) apply(p)
    }
  }
  if (insideTower(x, z)) {
    const index = levelIndexAt(y)
    const dy = y - STACK[index].y
    for (const b of levelSolids(index)) {
      if (!blocks(b, dy)) continue
      const p = outOfBox(b, x, z, r)
      if (p) apply(p)
    }
    if (index === ROOF_INDEX && parkedHeli.here && Math.hypot(x - parkedHeli.x, z - parkedHeli.z) < 10) {
      for (const [along, wide] of HELI_BODY) {
        const dx = x - parkedHeli.x - Math.sin(parkedHeli.heading) * along
        const dz = z - parkedHeli.z - Math.cos(parkedHeli.heading) * along
        const d = Math.hypot(dx, dz)
        if (d < wide + r) apply({ x: ((dx || 1e-3) / (d || 1)) * (wide + r - d), z: (dz / (d || 1)) * (wide + r - d) })
      }
    }
    for (const lift of liftStates) {
      if (!lift.def.stops.includes(index)) continue
      const riding = isInsideLift(lift, x, y, z)
      if (riding ? lift.target !== null || lift.door < 0.55 : !liftDoorOpen(lift, index)) {
        const p = outOfBox(liftDoorBox(lift.def), x, z, r)
        if (p) apply(p)
      }
    }
    // The outer curve of the ramp
    const ramp = rampParam(sheetX(x), sheetZ(z))
    if (ramp) {
      for (let i = 0; i < RAMP.topIndex; i += 1) {
        if (Math.abs(STACK[i].y + ramp.t * STACK[i].h - y) > 1.2) continue
        const over = ramp.r * FT + r - RAMP.outer * FT
        if (over > 0) {
          const fx = sheetX(x)
          const fz = sheetZ(z)
          const c = fz >= RAMP.front.z ? RAMP.front : fz <= RAMP.rear.z ? RAMP.rear : { x: RAMP.front.x, z: fz }
          const dx = Math.min(0, fx - c.x)
          const dz = fz - c.z
          const d = Math.hypot(dx, dz) || 1
          apply({ x: (-dx / d) * over, z: (-dz / d) * over })
        }
        break
      }
    }
  }
  if (!insideTower(x, z)) {
    // Retaining walls of the underpass, for whoever is down in it
    const u = underpassAt(x, z)
    if (u && y < -0.25) {
      const over = Math.abs(u.off) + r - UNDERPASS.half
      if (over > 0) apply({ x: -Math.sign(u.off) * u.nx * over, z: -Math.sign(u.off) * u.nz * over })
    }
    if (y < -0.9) return
    if (y > -0.25) {
      for (const b of PARAPETS) {
        const p = outOfBox(b, x, z, r)
        if (p) apply(p)
      }
    }
  }
  if (y < 3 && (!insideTower(x, z) || z > FRONT_FACE - 2)) {
    if (useSettings.getState().barriers) {
      const p = outOfBox(BOOTH_BOX, x, z, r)
      if (p) apply(p)
    }
    for (const b of GROUND_BOXES) {
      const p = outOfBox(b, x, z, r)
      if (p) apply(p)
    }
    if (!insideTower(x, z)) {
      // Tower walls either side of the entrance, met from the forecourt
      for (const i of [0, 1]) {
        for (const b of levelSolids(i)) {
          if (b.z1 < FRONT_FACE - 1 || !blocks(b, y - STACK[i].y)) continue
          const p = outOfBox(b, x, z, r)
          if (p) apply(p)
        }
      }
      for (const o of GROUND_CIRCLES) {
        const dx = x - o.x
        const dz = z - o.z
        const reach = o.r + r
        const d = Math.hypot(dx, dz)
        if (d < reach) apply({ x: ((dx || 1e-3) / (d || 1)) * (reach - d), z: (dz / (d || 1)) * (reach - d) })
      }
      const city = cityGrid.get(`${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`)
      if (city) {
        for (const pts of city) {
          const p = outOfPolygon(pts, x, z, r)
          if (p) apply(p)
        }
      }
    }
  }
}

/** How deep a body sits in anything solid; 0 when it is clear. */
export function overlapAt(x: number, y: number, z: number, heading: number, probes: Probe[]): number {
  let worst = 0
  for (const probe of probes) {
    pushes(x + Math.sin(heading) * probe.along, y, z + Math.cos(heading) * probe.along, probe.r, (p) => {
      worst = Math.max(worst, Math.hypot(p.x, p.z))
    })
  }
  return worst
}

export interface MoveResult {
  x: number
  y: number
  z: number
  hit: boolean
}

function settle(x: number, y: number, z: number, heading: number, probes: Probe[]): { x: number; z: number } {
  const fx = Math.sin(heading)
  const fz = Math.cos(heading)
  for (let pass = 0; pass < 8; pass += 1) {
    let moved = false
    for (const probe of probes) {
      pushes(x + fx * probe.along, y, z + fz * probe.along, probe.r, (p) => {
        // Share the push over a few passes so opposing walls settle in the middle.
        x += p.x * 0.55
        z += p.z * 0.55
        if (Math.abs(p.x) + Math.abs(p.z) > 5e-4) moved = true
      })
    }
    if (!moved) break
  }
  return { x, z }
}

/**
 * Move a body. It slides along what it touches, and it is never put back into
 * a pose that is worse than the one it is leaving, so turning the wheel or
 * reversing always works its way out.
 */
export function moveBody(
  from: { x: number; y: number; z: number },
  toX: number,
  toZ: number,
  heading: number,
  probes: Probe[],
): MoveResult {
  const tryAt = (x: number, z: number): MoveResult | null => {
    const s = settle(x, from.y, z, heading, probes)
    if (Math.hypot(s.x, s.z) > WORLD_LIMIT) return null
    const y = surfaceAt(s.x, s.z, from.y)
    if (y === null) return null
    const now = overlapAt(s.x, y, s.z, heading, probes)
    if (now > 0.06 && now > overlapAt(from.x, from.y, from.z, heading, probes) + 1e-3) return null
    return { x: s.x, y, z: s.z, hit: Math.hypot(s.x - toX, s.z - toZ) > 1e-3 }
  }
  const result = tryAt(toX, toZ) ?? tryAt(toX, from.z) ?? tryAt(from.x, toZ)
  if (result) return result
  return { x: from.x, y: surfaceAt(from.x, from.z, from.y) ?? from.y, z: from.z, hit: true }
}

/** Free distance from a point towards another, for the chase camera. */
export function clearLine(
  from: { x: number; y: number; z: number },
  dirX: number,
  dirZ: number,
  distance: number,
  r = 0.25,
): number {
  const stepLen = 0.25
  for (let d = 0.6; d <= distance; d += stepLen) {
    let blocked = false
    pushes(from.x + dirX * d, from.y, from.z + dirZ * d, r, () => {
      blocked = true
    })
    if (blocked) return Math.max(0.6, d - stepLen)
  }
  return distance
}

/** Nearest clear standing place around a point, used when leaving the car. */
export function clearSpotNear(x: number, y: number, z: number, heading: number): { x: number; y: number; z: number } | null {
  for (const dist of [1.6, 2.2, 3, 4, 5.5, 7]) {
    for (const turn of [-Math.PI / 2, Math.PI / 2, Math.PI, 0, -Math.PI / 4, Math.PI / 4, (-Math.PI * 3) / 4, (Math.PI * 3) / 4]) {
      const px = x + Math.sin(heading + turn) * dist
      const pz = z + Math.cos(heading + turn) * dist
      const py = surfaceAt(px, pz, y)
      if (py !== null && overlapAt(px, py, pz, 0, WALK_PROBES) < 0.01) return { x: px, y: py, z: pz }
    }
  }
  return null
}
