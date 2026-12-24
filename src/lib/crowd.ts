import { FLOORS, INITIAL_UNITS } from '../data/project'
import { ENTRY_STEPS } from './entrance'
import { BOOTH, WALK_PROBES, overlapAt, surfaceAt, type Probe } from './ground'
import { liftFront, liftStates } from './lifts'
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
  /** Sideways place, metres from the middle of the lane, and where they are heading. */
  lat: number
  aside: number
  /** Seconds they have had no way on. */
  held: number
  /** The same, but not forgotten on turning round. */
  boxed: number
  /** Seconds left of standing still to talk to the visitor. */
  talk: number
  /** Standing by the lift doors, waiting. */
  waiting: boolean
  /** Where they are hurrying to, out of the way of a car. */
  flee: { x: number; z: number } | null
}

/** Somebody or something people give way to. */
export interface Body {
  x: number
  y: number
  z: number
  heading: number
  car: boolean
  /** m/s, negative in reverse. */
  speed?: number
  /** The ground a driven car is about to take, even while it is held up; `d` is metres from its middle. */
  route?: RoutePoint[]
}

export interface RoutePoint {
  x: number
  y: number
  z: number
  d: number
}

/** How fast people hurry out of a car's way, m/s. */
const HURRY = 2.9

/** Sideways metres from the strip the car is about to take, within `reach` metres of its middle. */
export function routeGap(car: Body, x: number, y: number, z: number, reach = Infinity): number {
  let best = Infinity
  for (const p of car.route ?? []) {
    if (p.d > reach) break
    if (Math.abs(p.y - y) < 1.8) best = Math.min(best, Math.hypot(p.x - x, p.z - z) - CAR_BOX.across)
  }
  return best
}

/** Half the length and width of the visitor's car, mirrors included. */
export const CAR_BOX = { along: 2.6, across: 1.05 }

/** Distance from a point to the car's body; negative inside it. `sweep` stretches it the way it is going. */
export function carGap(car: Body, x: number, z: number, sweep = 0): number {
  const sin = Math.sin(car.heading)
  const cos = Math.cos(car.heading)
  const dx = x - car.x
  const dz = z - car.z
  const along = dx * sin + dz * cos
  const across = Math.abs(dx * cos - dz * sin)
  const a = Math.max(along - CAR_BOX.along - Math.max(0, sweep), -along - CAR_BOX.along - Math.max(0, -sweep))
  const b = across - CAR_BOX.across
  return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b)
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

const [left, right] = ENTRY_STEPS.sides.map(([a, b]) => wx((a + b) / 2))
const OUTSIDE: Lane[] = [
  { axis: 'x', at: KERB_NEAR - 0.8, from: ROAD_WEST + 8, to: ROAD_EAST - 12, y: 0 },
  // Up the right-hand steps into the ground floor, and back out
  { axis: 'z', at: right, from: wz(224), to: KERB_NEAR - 1.6, y: 0 },
  // Across the forecourt, and the left-hand steps
  { axis: 'x', at: 20.9, from: -16.5, to: 16.5, y: 0 },
  { axis: 'z', at: left, from: wz(224), to: KERB_NEAR - 1.6, y: 0 },
  { axis: 'x', at: FAR_WALK.from + 0.8, from: ROAD_WEST + 8, to: ROAD_EAST - 12, y: 0 },
]

const headcount = (index: number | null): number => {
  if (index === null) return PEOPLE.length
  const { zone } = FLOORS[index]
  return zone === 'shop' ? 7 : zone === 'residence' ? 2 : zone === 'parking' ? 3 : 4
}

/** The ground a car will cover in the next second and a half. */
const sweepOf = (car: Body): number => Math.max(-9, Math.min(16, (car.speed ?? 0) * 1.5))

/** Sideways choices when something is in the way, nearest first. */
const ASIDE = [0, 0.7, -0.7, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, 3.4, -3.4]

export class Crowd {
  walkers: Walker[] = PEOPLE.map((name, i) => ({
    name, show: false, x: 0, y: 0, z: 0, yaw: 0, walking: false,
    pace: (WOMEN.includes(name) ? 1.18 : 1.3) + (i % 3) * 0.07,
    lane: null, dir: i % 2 ? 1 : -1, rest: 0, next: 6 + i * 2.3, lat: 0, aside: 0, held: 0, boxed: 0, talk: 0, waiting: false, flee: null,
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
        Object.assign(w, { show: false, rest: 0, talk: 0, aside: 0, held: 0, boxed: 0, waiting: false, flee: null })
        if (i === 1 && index !== null && this.queue(w, index, you)) return
        if (w.lane) this.place(w, you, true)
      })
    }
    const cars = you.car ? [you] : parked ? [parked] : []
    for (const w of this.walkers) {
      this.move(w, dt, you, cars)
      if (w.show) for (const car of cars) this.keepOff(w, car)
    }
  }

  /** Stand beside the doors of a lift that stops here. */
  private queue(w: Walker, index: number, you: Body): boolean {
    const y = STACK[index].y
    for (const lift of liftStates) {
      if (!lift.def.stops.includes(index)) continue
      const p = liftFront(lift.def)
      const face = lift.def.door === '+z' ? Math.PI : lift.def.door === '+x' ? -Math.PI / 2 : Math.PI / 2
      for (const side of [1.25, -1.25, 1.6, -1.6]) {
        const x = p.x + Math.cos(face) * side
        const z = p.z - Math.sin(face) * side
        if (!clear(x, y, z, WALK_PROBES) || Math.hypot(x - you.x, z - you.z) < 1.2) continue
        Object.assign(w, { x, y, z, yaw: face, show: true, walking: false, waiting: true, lane: null })
        return true
      }
    }
    return false
  }

  private at(lane: Lane, s: number, lat: number): { x: number; z: number } {
    return lane.axis === 'x' ? { x: s, z: lane.at + lat } : { x: lane.at + lat, z: s }
  }

  /** A little to the left of the line, so people coming the other way pass. */
  private side(w: Walker): number {
    return w.lane!.axis === 'x' ? -0.3 * w.dir : 0.3 * w.dir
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
      const lat = this.side(w)
      const p = this.at(lane, a + (b - a) * u, lat)
      const y = surfaceAt(p.x, p.z, lane.y)
      if (y === null || overlapAt(p.x, y, p.z, 0, WALK_PROBES) > 0.01) continue
      if (Math.hypot(p.x - you.x, p.z - you.z) < (first ? (you.car ? 9 : 4) : 14)) continue
      if (you.car && (carGap(you, p.x, p.z, sweepOf(you)) < 1 || routeGap(you, p.x, y, p.z) < 0.8)) continue
      Object.assign(w, { x: p.x, y, z: p.z, show: true, walking: true, held: 0, lat, aside: 0 })
      w.yaw = this.course(w)
      return
    }
  }

  private course(w: Walker): number {
    return w.lane!.axis === 'x' ? (w.dir * Math.PI) / 2 : w.dir > 0 ? 0 : Math.PI
  }

  private face(w: Walker, want: number, rate: number): void {
    const off = Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw))
    w.yaw += Math.sign(off) * Math.min(Math.abs(off), rate)
  }

  /** Is this spot free of walls, and of where the visitor and the cars are or will be? */
  private open(w: Walker, x: number, z: number, you: Body, cars: Body[], margin: number): boolean {
    const y = surfaceAt(x, z, w.y)
    if (y === null || Math.abs(y - w.y) > 0.9 || overlapAt(x, y, z, 0, WALK_PROBES) > 0.02) return false
    for (const car of cars) {
      if (Math.abs(car.y - w.y) < 1.8 && carGap(car, x, z, car.route ? 0 : sweepOf(car)) < margin) return false
      if (routeGap(car, x, y, z) < margin) return false
    }
    return you.car || Math.abs(you.y - w.y) > 1.6 || Math.hypot(you.x - x, you.z - z) > 0.85
  }

  /** Can they get along at this sideways place for the next few steps? */
  private way(w: Walker, s: number, lat: number, you: Body, cars: Body[]): boolean {
    for (const ahead of [0.7, 1.4, 2.2, 3, 4]) {
      const to = s + w.dir * ahead
      if ((to - (w.dir > 0 ? w.lane!.to : w.lane!.from)) * w.dir > 0) break
      // They cross over as they go, not all at once.
      const k = Math.min(1, (ahead * 1.1) / (Math.abs(lat - w.lat) || 1))
      const p = this.at(w.lane!, to, w.lat + (lat - w.lat) * k)
      if (!this.open(w, p.x, p.z, you, cars, 0.45)) return false
    }
    return true
  }

  /** Is this car coming their way? A driven car has right of way, even one that is crawling. */
  private inWay(w: Walker, car: Body): boolean {
    if (car.route) return routeGap(car, w.x, w.y, w.z, Math.max(11, 4 + Math.abs(car.speed ?? 0) * 2.6)) < 0.4
    return Math.abs(car.y - w.y) < 1.8 && Math.abs(car.speed ?? 0) > 0.3 && carGap(car, w.x, w.z, sweepOf(car)) < 0.45
  }

  /** The nearest place off the car's strip that they can walk straight to. */
  private refuge(w: Walker, you: Body, cars: Body[]): { x: number; z: number } | null {
    for (let far = 0.5; far < 6; far += 0.5) {
      let best: { x: number; z: number } | null = null
      let room = -1
      for (let k = 0; k < 16; k += 1) {
        const sin = Math.sin((k * Math.PI) / 8)
        const cos = Math.cos((k * Math.PI) / 8)
        const x = w.x + sin * far
        const z = w.z + cos * far
        if (!this.open(w, x, z, you, cars, 0.5)) continue
        let free = true
        for (let d = 0.25; free && d < far; d += 0.25) {
          const y = surfaceAt(w.x + sin * d, w.z + cos * d, w.y)
          free = y !== null && Math.abs(y - w.y) < 0.4 && overlapAt(w.x + sin * d, y, w.z + cos * d, 0, WALK_PROBES) < 0.02
            && cars.every((c) => Math.abs(c.y - w.y) > 1.8 || carGap(c, w.x + sin * d, w.z + cos * d) > 0.3)
        }
        if (!free) continue
        const gap = Math.min(...cars.map((c) => routeGap(c, x, w.y, z)))
        if (gap > room) {
          room = gap
          best = { x, z }
        }
      }
      if (best) return best
    }
    return null
  }

  /** Hurry to the refuge. False when there is a wall in the way after all. */
  private hurry(w: Walker, dt: number): boolean {
    const to = w.flee!
    const dx = to.x - w.x
    const dz = to.z - w.z
    const d = Math.hypot(dx, dz)
    if (d < 0.05) return true
    const go = Math.min(d, HURRY * dt)
    const x = w.x + (dx / d) * go
    const z = w.z + (dz / d) * go
    const y = surfaceAt(x, z, w.y)
    if (y === null || Math.abs(y - w.y) > 0.4 || overlapAt(x, y, z, 0, WALK_PROBES) > 0.04) return false
    this.face(w, Math.atan2(dx, dz), 9 * dt)
    Object.assign(w, { x, y, z, walking: true })
    if (w.lane) w.lat = (w.lane.axis === 'x' ? z : x) - w.lane.at
    return true
  }

  private move(w: Walker, dt: number, you: Body, cars: Body[]): void {
    const chat = w.talk > 0
    if (chat) w.talk -= dt
    // The car has right of way: out of it first, everything else after.
    if (w.show && cars.some((car) => this.inWay(w, car))) {
      if (!w.flee || !this.open(w, w.flee.x, w.flee.z, you, cars, 0.42)) w.flee = this.refuge(w, you, cars)
      if (w.flee) {
        w.talk = 0
        w.rest = 0
        w.walking = false
        if (this.hurry(w, dt)) return
      }
    } else if (w.flee) {
      // Clear of it: finish the step, then let the car by before going on.
      const near = cars.some((car) => routeGap(car, w.x, w.y, w.z, 9) < 1.6)
      w.walking = false
      if (Math.hypot(w.flee.x - w.x, w.flee.z - w.z) > 0.05 && this.hurry(w, dt)) return
      if (near) {
        this.face(w, Math.atan2(you.x - w.x, you.z - w.z), 3 * dt)
        return
      }
      w.flee = null
    }
    if (w.waiting) {
      w.walking = false
      if (chat) this.face(w, Math.atan2(you.x - w.x, you.z - w.z), 3 * dt)
      else this.face(w, this.doorway(w), 2 * dt)
      return
    }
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
    const danger = cars.some((car) => this.inWay(w, car))
    if (chat && !danger) {
      this.face(w, Math.atan2(you.x - w.x, you.z - w.z), 4 * dt)
      return
    }
    const home = this.side(w)
    const busy = danger || cars.some((c) => Math.abs(c.y - w.y) < 1.8 && (carGap(c, w.x, w.z, sweepOf(c)) < 5.5 || routeGap(c, w.x, w.y, w.z) < 3)) || (!you.car && Math.abs(you.y - w.y) < 1.6 && Math.hypot(you.x - w.x, you.z - w.z) < 5)
    let along = 1
    if (danger) {
      // In the way of a moving car: straight to the nearest side that is free.
      const out = ASIDE.map((d) => w.lat + d).filter((lat) => {
        const p = this.at(w.lane!, s, lat)
        const half = this.at(w.lane!, s, (lat + w.lat) / 2)
        return this.open(w, p.x, p.z, you, cars, 0.5) && surfaceAt(half.x, half.z, w.y) !== null && overlapAt(half.x, w.y, half.z, 0, WALK_PROBES) < 0.02
      })[0]
      if (out !== undefined) {
        w.aside = out - home
        along = 0.25
      } else {
        along = this.way(w, s, w.lat, you, cars) ? 1.5 : -1.2
        w.boxed += dt
      }
      w.rest = 0
    } else if (busy) {
      const pick = ASIDE.find((d) => this.way(w, s, home + d, you, cars))
      if (pick === undefined) {
        // No way past just now: wait a moment, then go back.
        w.held += dt
        w.boxed += dt
        if (w.boxed > 2.4) this.leave(w, you, cars)
        else if (w.held > 1.1) this.turn(w)
        return
      }
      w.aside = pick
    } else w.aside = 0
    w.held = Math.max(0, w.held - dt)
    w.boxed = Math.max(0, w.boxed - dt * 0.4)

    if (w.rest > 0) {
      w.rest -= dt
      return
    }
    w.next -= dt
    if (w.next <= 0) {
      w.next = 9 + this.rand() * 16
      if (!busy && this.rand() < 0.4) {
        w.rest = 2 + this.rand() * 3
        return
      }
    }
    // Nose to tail: the one behind waits.
    if (!danger) for (const o of this.walkers) {
      if (o === w || !o.show || o.lane !== w.lane || o.dir !== w.dir || Math.abs(o.lat - w.lat) > 0.6) continue
      const gap = ((w.lane.axis === 'x' ? o.x : o.z) - s) * w.dir
      if (gap > 0 && gap < 1.1) return
    }
    w.walking = true
    const goal = home + w.aside
    const drift = Math.sign(goal - w.lat) * Math.min(Math.abs(goal - w.lat), (danger ? 2.6 : 0.95) * dt)
    // Swing round at the ends rather than flip, and lean into a side-step.
    const go = w.dir * w.pace * along
    const want = w.lane.axis === 'x' ? Math.atan2(go, drift / dt) : Math.atan2(drift / dt, go)
    this.face(w, want, (danger ? 9 : 3.4) * dt)
    const off = Math.atan2(Math.sin(this.course(w) - w.yaw), Math.cos(this.course(w) - w.yaw))
    const to = s + (danger || Math.abs(off) < 1.3 ? go * dt : 0)
    const p = this.at(w.lane, to, w.lat + drift)
    const y = surfaceAt(p.x, p.z, w.y)
    const end = (to - (w.dir > 0 ? w.lane.to : w.lane.from)) * w.dir > 0
    if (end || y === null || Math.abs(y - w.y) > 0.4 || overlapAt(p.x, y, p.z, 0, WALK_PROBES) > 0.02) {
      if (!danger) this.turn(w)
      return
    }
    Object.assign(w, { x: p.x, y, z: p.z })
    w.lat += drift
  }

  private doorway(w: Walker): number {
    let best = w.yaw
    let bestD = Infinity
    for (const { def } of liftStates) {
      const p = liftFront(def)
      const d = Math.hypot(p.x - w.x, p.z - w.z)
      if (d < bestD) {
        bestD = d
        best = def.door === '+z' ? Math.PI : def.door === '+x' ? -Math.PI / 2 : Math.PI / 2
      }
    }
    return best
  }

  /** After the car has moved: nobody may be left touching it. */
  guard(car: Body): void {
    for (const w of this.walkers) if (w.show) this.keepOff(w, car)
  }

  /** Last resort: nobody is ever left touching a car. */
  private keepOff(w: Walker, car: Body): void {
    if (Math.abs(car.y - w.y) > 1.8 || carGap(car, w.x, w.z) > 0.3) return
    const sin = Math.sin(car.heading)
    const cos = Math.cos(car.heading)
    const along = (w.x - car.x) * sin + (w.z - car.z) * cos
    const across = (w.x - car.x) * cos - (w.z - car.z) * sin
    const near = Math.sign(across) || 1
    const tries = [near, -near].map((k) => [along, k * (CAR_BOX.across + 0.34)])
    tries.push([Math.sign(along || 1) * (CAR_BOX.along + 0.34), across])
    for (const [u, v] of tries) {
      const x = car.x + u * sin + v * cos
      const z = car.z + u * cos - v * sin
      const y = surfaceAt(x, z, w.y)
      if (y === null || overlapAt(x, y, z, 0, WALK_PROBES) > 0.02 || Math.hypot(x - w.x, z - w.z) > 0.8) continue
      Object.assign(w, { x, y, z })
      if (w.lane) w.lat = (w.lane.axis === 'x' ? z : x) - w.lane.at
      return
    }
    w.show = false
    w.waiting = false
    w.next = 3
  }

  /** Boxed in on their own line: take whichever straight way out is longest. */
  private leave(w: Walker, you: Body, cars: Body[]): void {
    let best: { axis: 'x' | 'z'; dir: 1 | -1; far: number } | null = null
    for (const axis of ['x', 'z'] as const) {
      for (const dir of [1, -1] as const) {
        let far = 0
        while (far < 9) {
          const d = (far + 0.4) * dir
          if (!this.open(w, w.x + (axis === 'x' ? d : 0), w.z + (axis === 'z' ? d : 0), you, cars, 0.32)) break
          far += 0.4
        }
        if (far > 1.2 && (!best || far > best.far)) best = { axis, dir, far }
      }
    }
    w.boxed = 0
    w.held = 0
    if (!best) {
      this.turn(w)
      return
    }
    const s = best.axis === 'x' ? w.x : w.z
    const end = s + best.dir * best.far
    w.dir = best.dir
    w.lane = { axis: best.axis, at: best.axis === 'x' ? w.z : w.x, from: Math.min(s, end), to: Math.max(s, end), y: w.y }
    // Straight along the line just found, not to one side of it.
    w.lane.at -= this.side(w)
    w.lat = this.side(w)
    w.aside = 0
    w.next = 12
  }

  private turn(w: Walker): void {
    w.dir = w.dir === 1 ? -1 : 1
    w.held = 0
  }

  /**
   * How fast a car may go without reaching anybody. Somebody already hurrying
   * aside needs only the moment that takes; anyone else is stopped short of.
   */
  limit(car: Body): number {
    const dir = (car.speed ?? 0) < 0 ? -1 : 1
    const sin = Math.sin(car.heading) * dir
    const cos = Math.cos(car.heading) * dir
    let most = Infinity
    for (const w of this.walkers) {
      if (!w.show || Math.abs(w.y - car.y) > 1.8) continue
      const along = (w.x - car.x) * sin + (w.z - car.z) * cos
      const across = Math.abs((w.x - car.x) * cos - (w.z - car.z) * sin)
      const over = CAR_BOX.across + 0.4 - across
      if (along <= 0 || over <= 0) continue
      const gap = Math.max(0, along - CAR_BOX.along - 0.6)
      most = Math.min(most, gap / (w.flee ? Math.max(0.3, over / HURRY + 0.1) : 0.67))
    }
    return most
  }

  /** Where people are, for keeping the visitor from walking through them. */
  near(x: number, y: number, z: number, reach: number): Walker | null {
    return this.walkers.find((w) => w.show && Math.abs(w.y - y) < 1.5 && Math.hypot(w.x - x, w.z - z) < reach) ?? null
  }
}

export const crowd = new Crowd()

/** Where the guard stands, between the booth and the way in. */
export const GUARD = { x: BOOTH.x - 1.75, z: BOOTH.z + 0.1 }

/** Cars on the near service road, filled in by `Traffic.tsx`; the guard salutes them. */
export const serviceRoad: Array<{ x: number }> = []
