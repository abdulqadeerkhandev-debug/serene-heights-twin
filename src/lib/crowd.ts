import { FLOORS, INITIAL_UNITS } from '../data/project'
import { ENTRY_STEPS } from './entrance'
import { BOOTH, WALK_PROBES, overlapAt, surfaceAt, type Probe } from './ground'
import { FAR_WALK, KERB_NEAR, ROAD_EAST, ROAD_WEST } from './street'
import { PLATE_D, PLATE_W, STACK, layoutBays, wx, wz } from './towerLayout'

/**
 * People walking about near the visitor: on the pavements, up the entrance
 * steps, and along the passages of whichever floor the visitor is on. Plain
 * arithmetic, no three.js, so it can be checked on its own.
 */

export const PEOPLE = ['shalwar', 'hijab', 'shirt', 'cardigan', 'office', 'jacket', 'jumper', 'suit'] as const
export type PersonName = (typeof PEOPLE)[number]
const WOMEN: PersonName[] = ['hijab', 'cardigan', 'jacket']

/** A straight, clear run somebody can walk up and down. */
export interface Lane {
  axis: 'x' | 'z'
  /** The coordinate that does not change. */
  at: number
  from: number
  to: number
  y: number
}

export interface Walker {
  name: PersonName
  show: boolean
  x: number
  y: number
  z: number
  yaw: number
  walking: boolean
  /** Metres a second; the walk animation is played to match. */
  pace: number
  lane: Lane | null
  dir: 1 | -1
  rest: number
  next: number
  held: number
}

/** Somebody or something people give way to. */
export interface Body {
  x: number
  y: number
  z: number
  heading: number
  car: boolean
}

const ROOM: Probe[] = [{ along: 0, r: 0.62 }]
const STEP = 0.5
/** How far along the pavement people are kept alive around the visitor. */
const REACH = 58

const clear = (x: number, y: number, z: number, probes: Probe[]): boolean => {
  const s = surfaceAt(x, z, y)
  return s !== null && Math.abs(s - y) < 0.05 && overlapAt(x, y, z, 0, probes) < 0.01
}

const cache = new Map<number, Lane[]>()

/** The clear runs on a floor, longest first, outside every shop and home. */
export function lanesOn(index: number): Lane[] {
  const hit = cache.get(index)
  if (hit) return hit
  const y = STACK[index].y
  const bays = layoutBays(STACK[index].floor, INITIAL_UNITS).map((b) => b.rect)
  const free = (fx: number, fz: number): boolean =>
    !bays.some((r) => fx > r.x0 && fx < r.x1 && fz > r.z0 && fz < r.z1) && clear(wx(fx), y, wz(fz), ROOM)
  const runs: Lane[] = []
  const scan = (axis: 'x' | 'z', across: number, length: number) => {
    const ft = STEP / 0.3048
    for (let a = 3; a < across - 2; a += 3) {
      let start: number | null = null
      for (let s = 2; s <= length; s += ft) {
        const ok = s < length - 2 && (axis === 'z' ? free(a, s) : free(s, a))
        if (ok && start === null) start = s
        if (!ok && start !== null) {
          const end = s - ft
          if (end - start > 24) {
            const w = axis === 'z' ? wz : wx
            const lo = Math.min(w(start), w(end))
            const hi = Math.max(w(start), w(end))
            runs.push({ axis, at: axis === 'z' ? wx(a) : wz(a), from: lo, to: hi, y })
          }
          start = null
        }
      }
    }
  }
  scan('z', PLATE_W, PLATE_D)
  scan('x', PLATE_D, PLATE_W)
  runs.sort((a, b) => b.to - b.from - (a.to - a.from))
  const out: Lane[] = []
  for (const run of runs) {
    // Keep them apart, so people spread over the floor.
    if (out.some((o) => o.axis === run.axis && Math.abs(o.at - run.at) < 3.2 && o.from < run.to && o.to > run.from)) continue
    out.push(run)
    if (out.length === 6) break
  }
  cache.set(index, out)
  return out
}

const [stepA, stepB] = ENTRY_STEPS.sides[1]
const OUTSIDE: Lane[] = [
  { axis: 'x', at: KERB_NEAR - 0.8, from: ROAD_WEST + 8, to: ROAD_EAST - 12, y: 0 },
  { axis: 'x', at: FAR_WALK.from + 0.8, from: ROAD_WEST + 8, to: ROAD_EAST - 12, y: 0 },
  { axis: 'x', at: FAR_WALK.to - 0.6, from: ROAD_WEST + 8, to: ROAD_EAST - 12, y: 0 },
  // Up the right-hand steps into the ground floor, and back out
  { axis: 'z', at: wx((stepA + stepB) / 2), from: wz(224), to: KERB_NEAR - 1.6, y: 0 },
]

const headcount = (index: number | null): number => {
  if (index === null) return PEOPLE.length
  const { zone } = FLOORS[index]
  return zone === 'shop' ? 7 : zone === 'residence' ? 2 : zone === 'parking' ? 3 : 4
}

export class Crowd {
  walkers: Walker[] = PEOPLE.map((name, i) => ({
    name, show: false, x: 0, y: 0, z: 0, yaw: 0, walking: false,
    pace: (WOMEN.includes(name) ? 1.18 : 1.3) + (i % 3) * 0.07,
    lane: null, dir: i % 2 ? 1 : -1, rest: 0, next: 6 + i * 2.3, held: 0,
  }))
  private index: number | null | undefined = undefined
  private rand: () => number

  constructor(rand: () => number = Math.random) {
    this.rand = rand
  }

  /** `you` is the visitor, on foot or in the car; `parked` their car when they have left it. */
  step(dt: number, index: number | null, you: Body, parked: Body | null): void {
    if (index !== this.index) {
      this.index = index
      const lanes = index === null ? OUTSIDE : lanesOn(index)
      const n = headcount(index)
      this.walkers.forEach((w, i) => {
        w.lane = i < n && lanes.length > 0 ? lanes[i % lanes.length] : null
        w.show = false
        w.rest = 0
        if (w.lane) this.place(w, you, true)
      })
    }
    for (const w of this.walkers) this.move(w, dt, you, parked)
  }

  /** A little to the left of the line, so people coming the other way pass. */
  private point(w: Walker, s: number): { x: number; z: number } {
    const lane = w.lane!
    const side = 0.3 * w.dir
    return lane.axis === 'x' ? { x: s, z: lane.at - side } : { x: lane.at + side, z: s }
  }

  private span(lane: Lane, you: Body): [number, number] {
    if (lane.axis === 'z' || this.index !== null) return [lane.from, lane.to]
    return [Math.max(lane.from, you.x - REACH), Math.min(lane.to, you.x + REACH)]
  }

  /** Put somebody on their lane, out of the visitor's way. */
  private place(w: Walker, you: Body, first: boolean): void {
    const lane = w.lane!
    const [a, b] = this.span(lane, you)
    w.show = false
    if (b - a < 3) return
    for (let tries = 0; tries < 14; tries += 1) {
      // Arriving walkers start at the far end, not in front of the visitor.
      const u = first || lane.axis === 'z' || this.index !== null ? this.rand() : this.rand() < 0.5 ? this.rand() * 0.12 : 1 - this.rand() * 0.12
      const p = this.point(w, a + (b - a) * u)
      const y = surfaceAt(p.x, p.z, lane.y)
      if (y === null || overlapAt(p.x, y, p.z, 0, WALK_PROBES) > 0.01) continue
      if (Math.hypot(p.x - you.x, p.z - you.z) < (first ? 4 : 14)) continue
      Object.assign(w, { x: p.x, y, z: p.z, show: true, walking: true, held: 0 })
      w.yaw = this.course(w)
      return
    }
  }

  private course(w: Walker): number {
    return w.lane!.axis === 'x' ? (w.dir * Math.PI) / 2 : w.dir > 0 ? 0 : Math.PI
  }

  private move(w: Walker, dt: number, you: Body, parked: Body | null): void {
    if (!w.lane) return
    const [a, b] = this.span(w.lane, you)
    const s = w.lane.axis === 'x' ? w.x : w.z
    if (!w.show || s < a - 4 || s > b + 4) {
      w.next -= dt
      if (!w.show && w.next > 0) return
      w.next = 2
      this.place(w, you, false)
      return
    }
    w.walking = false
    const fx = Math.sin(w.yaw)
    const fz = Math.cos(w.yaw)
    for (const o of parked ? [you, parked] : [you]) {
      if (Math.abs(o.y - w.y) > 1.6) continue
      const dx = o.x - w.x
      const dz = o.z - w.z
      const d = Math.hypot(dx, dz)
      const ahead = dx * fx + dz * fz
      const beside = Math.abs(dx * fz - dz * fx)
      if (o.car && d < 2.5) {
        // Never under a car: they turn up again somewhere else.
        w.show = false
        w.next = 3
        return
      }
      if (d < (o.car ? 6.5 : 1.7) && (ahead > 0 || (o.car && d < 4)) && beside < (o.car ? 3.4 : 0.9)) {
        w.held += dt
        if (w.held > 3.5) this.turn(w)
        else return
      }
    }
    // Swing round at the ends rather than flip.
    const want = this.course(w)
    const off = Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw))
    w.yaw += Math.sign(off) * Math.min(Math.abs(off), 2.6 * dt)
    if (w.rest > 0) {
      w.rest -= dt
      return
    }
    w.next -= dt
    if (w.next <= 0) {
      w.next = 9 + this.rand() * 16
      if (this.rand() < 0.45) {
        w.rest = 2 + this.rand() * 4
        return
      }
    }
    // Nose to tail: the one behind waits.
    for (const o of this.walkers) {
      if (o === w || !o.show || o.lane !== w.lane || o.dir !== w.dir) continue
      const gap = ((w.lane.axis === 'x' ? o.x : o.z) - s) * w.dir
      if (gap > 0 && gap < 1.1) return
    }
    w.walking = true
    if (Math.abs(off) > 0.9) return
    const to = s + w.dir * w.pace * dt
    const line = this.point(w, to)
    // Ease back on to the walker's own side after a turn.
    const p = w.lane.axis === 'x' ? { x: to, z: w.z + (line.z - w.z) * Math.min(1, dt * 1.6) } : { x: w.x + (line.x - w.x) * Math.min(1, dt * 1.6), z: to }
    const y = surfaceAt(p.x, p.z, w.y)
    const end = (to - (w.dir > 0 ? w.lane.to : w.lane.from)) * w.dir > 0
    if (end || y === null || Math.abs(y - w.y) > 0.4 || overlapAt(p.x + fx * 0.4, y, p.z + fz * 0.4, 0, WALK_PROBES) > 0.02) {
      this.turn(w)
      return
    }
    Object.assign(w, { x: p.x, y, z: p.z })
    w.held = Math.max(0, w.held - dt)
  }

  private turn(w: Walker): void {
    w.dir = w.dir === 1 ? -1 : 1
    w.held = 0
  }

  /** Where people are, for keeping the visitor from walking through them. */
  near(x: number, y: number, z: number, reach: number): Walker | null {
    return this.walkers.find((w) => w.show && Math.abs(w.y - y) < 1.5 && Math.hypot(w.x - x, w.z - z) < reach) ?? null
  }
}

export const crowd = new Crowd()

/** Where the guard stands, between the booth and the way in. */
export const GUARD = { x: BOOTH.x - 1.75, z: BOOTH.z + 0.1 }
