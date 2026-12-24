import { ENTRY_FLOW, entryRampAt, entryRun } from './entrance'
import { CAR_PROBES, WALK_PROBES, clearSpotNear, insideTower, moveBody, overlapAt, surfaceAt } from './ground'
import { isInsideLift, liftNear, liftStates, resetLifts, sendLift, tickLifts, type LiftState } from './lifts'
import {
  RAMP,
  RAMP_LENGTH_FT,
  ROOF_INDEX,
  STACK,
  STREET_INDEX,
  FT,
  PLATE_D,
  PLATE_W,
  layoutBays,
  levelIndexAt,
  rampPoint,
  sheetX,
  sheetZ,
  wx,
  wz,
  type Rect,
} from './towerLayout'
import { useSettings } from './settings'
import { crowd, type RoutePoint } from './crowd'
import { heli } from './heli'
import { announceCall } from './voice'
import { LANES } from './street'
import { INITIAL_UNITS } from '../data/project'
import { levelParts, unitDoor, type Part } from './levelParts'

/**
 * The drive and the walk, as plain state and arithmetic: no three.js, no React.
 * The scene draws this each frame, and it can be run on its own to check that a
 * car really gets from the road to the top deck.
 */

export type PlayMode = 'drive' | 'walk' | 'fly'

export interface PlayInput {
  forward: boolean
  back: boolean
  left: boolean
  right: boolean
  brake: boolean
  run: boolean
  /** Steering from the on-screen stick, 1 is full left. */
  turn?: number
  /** The stick pushed forward or pulled back, -1..1, for flying. */
  ahead?: number
}

export interface CarState {
  x: number
  y: number
  z: number
  heading: number
  speed: number
  steer: number
  pitch: number
}

export interface PersonState {
  x: number
  y: number
  z: number
  yaw: number
  look: number
  moving: number
}

interface PathPoint {
  x: number
  y: number
  z: number
}

export interface Autopilot {
  path: PathPoint[]
  i: number
  goal: number
}

export const CAR_START = { x: -78, z: LANES.nearServiceOuter, heading: Math.PI / 2 }

const ACCEL = 6.8
const BRAKE = 13
const DRAG = 0.55
const ROLL = 1.1
const MAX_INSIDE = 10
const MAX_REVERSE = -5
const WHEELBASE = 2.75

const ENTRY_LEVEL = { lg: 0, g: STREET_INDEX }
/** Where a car leaving the plot joins the near service road. */
const STREET_EXIT = { x: 9, z: 25.6 }

export const PARKING_INDEXES = STACK.filter((item) => item.floor.zone === 'parking').map((item) => item.index)

export class PlaySim {
  mode: PlayMode = 'drive'
  car: CarState = { ...CAR_START, y: 0, speed: 0, steer: 0, pitch: 0 }
  person: PersonState = { x: 0, y: 0, z: 22.6, yaw: Math.PI, look: 0, moving: 0 }
  auto: Autopilot | null = null
  /** Which way the driver is asking to go: 1, -1, or 0 when only rolling. */
  private wants = 0
  /** A short-lived line for the HUD. */
  notice = ''
  private noticeLeft = 0
  private safe: Array<{ x: number; y: number; z: number; heading: number }> = []
  private safeClock = 0
  /** Where the car last made progress, and how long it has been pushed without any. */
  private wedge = { x: 0, z: 0, time: 0 }

  say(text: string, seconds = 3.2): void {
    this.notice = text
    this.noticeLeft = seconds
  }

  resetCar(): void {
    this.car = { ...CAR_START, y: 0, speed: 0, steer: 0, pitch: 0 }
    this.auto = null
    this.safe = []
    this.mode = 'drive'
  }

  /** Put a person down on a level, in front of the lifts, or on the forecourt. */
  startWalk(index: number | null, unitId: string | null = null): void {
    this.mode = 'walk'
    this.auto = null
    if (index === null) {
      this.person = { x: 0, y: 0, z: 22.4, yaw: Math.PI, look: 0.04, moving: 0 }
      return
    }
    const bay = unitId ? layoutBays(STACK[index].floor, INITIAL_UNITS).find((entry) => entry.unit.id === unitId) : undefined
    if (bay) {
      // Just inside the front door, looking across the room to the windows.
      const [a, b] = unitDoor(bay, index)
      const y = STACK[index].y
      const wide = bay.rect.x1 - bay.rect.x0 > 90
      const fx = wide ? 47 : bay.side === -1 ? bay.rect.x1 - 3 : bay.rect.x0 + 3
      const fz = wide ? bay.rect.z0 + 3 : index === 0 && bay.rect.x1 > 50 && bay.side === -1 ? 28 : (a + b) / 2
      const spot = { x: wx(fx), y, z: wz(fz) }
      const free = overlapAt(spot.x, y, spot.z, 0, WALK_PROBES) < 0.02 ? spot : clearSpotNear(spot.x, y, spot.z, bay.side === -1 ? -Math.PI / 2 : Math.PI / 2)
      if (free) {
        this.person = { ...free, yaw: wide ? 0 : bay.side === -1 ? -Math.PI / 2 : Math.PI / 2, look: 0, moving: 0 }
        return
      }
    }
    const x = index === 0 ? wx(33) : STACK[index].floor.zone === 'parking' ? wx(37) : wx(28)
    const z = wz(195.5)
    this.person = { x, y: STACK[index].y, z, yaw: STACK[index].floor.zone === 'parking' ? -Math.PI / 2 : Math.PI / 2, look: 0, moving: 0 }
    const clear = overlapAt(x, this.person.y, z, 0, WALK_PROBES) < 0.02 ? null : clearSpotNear(x, this.person.y, z, 0)
    if (clear) Object.assign(this.person, clear)
  }

  /** At the controls of the helicopter on the roof. */
  startFly(): void {
    this.mode = 'fly'
    this.auto = null
    if (!heli.landed) heli.reset()
    this.say(heli.rotor < 1 ? 'Starting the engine…' : 'Hold Space, or Up, to take off.', 4.5)
  }

  nearHeli(): boolean {
    return heli.landed && Math.hypot(this.person.x - heli.x, this.person.z - heli.z) < 5 && Math.abs(this.person.y - heli.y) < 1.2
  }

  /** Out on to the roof beside the helicopter. False while it is in the air. */
  private leaveHeli(): boolean {
    if (!heli.landed) return false
    const spot = clearSpotNear(heli.x, STACK[ROOF_INDEX].y, heli.z, heli.heading)
    if (spot) {
      this.person = { ...spot, yaw: heli.heading, look: 0, moving: 0 }
      this.mode = 'walk'
    } else this.startWalk(ROOF_INDEX)
    this.say('You are on the roof. Press F beside the helicopter to fly again.', 5)
    return true
  }

  place(): { x: number; y: number; z: number; index: number | null } {
    if (this.mode === 'fly') return { x: heli.x, y: heli.y, z: heli.z, index: heli.landed ? ROOF_INDEX : null }
    const body = this.mode === 'drive' ? this.car : this.person
    const index = insideTower(body.x, body.z) ? (entryRampAt(body.x, body.y, body.z)?.level ?? levelIndexAt(body.y, 0.9)) : null
    return { x: body.x, y: body.y, z: body.z, index }
  }

  nearCar(): boolean {
    return Math.hypot(this.person.x - this.car.x, this.person.z - this.car.z) < 3.4 && Math.abs(this.person.y - this.car.y) < 1.2
  }

  /**
   * Leaving the drive. Inside the building the driver steps out beside the car,
   * wherever it is, and carries on on foot. False means there is nothing to
   * step out into, so the visit itself should end.
   */
  stepOut(): boolean {
    if (this.mode === 'fly') return this.leaveHeli()
    if (this.mode !== 'drive' || this.place().index === null) return false
    const { index } = this.place()
    const spot = clearSpotNear(this.car.x, this.car.y, this.car.z, this.car.heading)
    if (!spot) {
      // Boxed in on every side: put them by the lifts on the same level.
      this.car.speed = 0
      this.startWalk(index)
      return true
    }
    this.auto = null
    this.car.speed = 0
    this.car.steer = 0
    this.person = { ...spot, yaw: this.car.heading, look: 0, moving: 0 }
    this.mode = 'walk'
    this.say('You are out, beside your car. Look round any floor, then press Continue drive.', 6)
    return true
  }

  /** Where the car was left: a level, the road, or null if it has not moved yet. */
  carAt(): number | 'road' | null {
    const c = this.car
    if (insideTower(c.x, c.z)) return entryRampAt(c.x, c.y, c.z)?.level ?? levelIndexAt(c.y, 0.9)
    return Math.hypot(c.x - CAR_START.x, c.z - CAR_START.z) < 2 ? null : 'road'
  }

  /** Back behind the wheel, wherever the car was left. */
  resume(): void {
    const at = this.carAt()
    this.mode = 'drive'
    this.auto = null
    this.car.speed = 0
    this.car.steer = 0
    this.say(at === null || at === 'road' ? 'Back in your car. Drive on.' : `Back in your car on ${STACK[at].floor.code}. Drive on, or press E for the next deck.`, 5)
  }

  /** With the facade hidden, any outer edge of the room is a window. */
  private goToEdge(r: Rect, fz: number, index: number): boolean {
    const y = STACK[index].y
    const cz = Math.min(r.z1 - 3, Math.max(r.z0 + 3, fz))
    const tries: Array<[number, number, number]> = []
    for (const back of [4, 6, 8]) {
      for (const z of [cz, (r.z0 + r.z1) / 2, r.z0 + 5, r.z1 - 5]) {
        if (r.x0 < 1) tries.push([back, z, -Math.PI / 2])
        if (r.x1 > PLATE_W - 1) tries.push([PLATE_W - back, z, Math.PI / 2])
      }
    }
    if (r.z1 > PLATE_D - 3) for (const x of [r.x0 + 8, (r.x0 + r.x1) / 2, r.x1 - 8]) tries.push([x, PLATE_D - 6, 0])
    const { items } = levelParts(index)
    for (const [x, z, yaw] of tries) {
      // Nothing tall between here and the glass
      const ahead = (it: { fx: number; fz: number }) => (it.fx - x) * Math.sin(yaw) + (it.fz - z) * Math.cos(yaw)
      const aside = (it: { fx: number; fz: number }) => Math.abs((it.fx - x) * Math.cos(yaw) - (it.fz - z) * Math.sin(yaw))
      if (items.some((it) => /plant|lounger|armchair|shelf/i.test(it.name) && ahead(it) > -1 && ahead(it) < 9 && aside(it) < 5)) continue
      if (overlapAt(wx(x), y, wz(z), 0, WALK_PROBES) > 0.02 || surfaceAt(wx(x), wz(z), y) === null) continue
      this.person = { x: wx(x), y, z: wz(z), yaw, look: -0.04, moving: 0 }
      return true
    }
    this.say('No clear spot at the edge of this room.')
    return false
  }

  /** Share of the view, 0..1, that reaches the open from an eye here. */
  private openView(solid: Part[], fx: number, fz: number, yaw: number): number {
    const reach = 9
    const near = solid.filter((p) => p.x0 < fx + reach && p.x1 > fx - reach && p.z0 < fz + reach && p.z1 > fz - reach)
    let open = 0
    let rays = 0
    for (let a = -4; a <= 4; a += 1) {
      for (const drop of [-0.22, -0.08, 0.08]) {
        rays += 1
        const dx = Math.sin(yaw + a * 0.12)
        const dz = Math.cos(yaw + a * 0.12)
        let hit = false
        for (let d = 0.4; d < reach && !hit; d += 0.2) {
          const px = fx + dx * d
          const pz = fz + dz * d
          const py = 1.64 + drop * d * 0.3048
          hit = near.some((p) => px > p.x0 && px < p.x1 && pz > p.z0 && pz < p.z1 && py > p.y0 && py < p.y1)
        }
        if (!hit) open += 1
      }
    }
    return open / rays
  }

  /** Stand at a window of this unit, or of this floor, looking out. */
  goToWindow(): boolean {
    const { index, x, z } = this.place()
    if (this.mode !== 'walk' || index === null) return false
    const fx = sheetX(x)
    const fz = sheetZ(z)
    const inside = layoutBays(STACK[index].floor, INITIAL_UNITS).find(({ rect: r }) => fx > r.x0 && fx < r.x1 && fz > r.z0 && fz < r.z1)
    const r0 = inside?.rect ?? { x0: 0, x1: PLATE_W, z0: 0, z1: PLATE_D }
    const whole = { x0: 0, x1: PLATE_W, z0: 0, z1: PLATE_D }
    const { parts } = levelParts(index)
    if (useSettings.getState().fullView) return this.goToEdge(r0, fz, index)
    const clear = (p: { mat: string }) => p.mat === 'glass' || p.mat === 'glassTint' || p.mat === 'glassFront'
    const solid = parts.filter((p) => !clear(p) && p.y1 > 0.2)
    const y = STACK[index].y
    let best: { score: number; fx: number; fz: number; yaw: number } | null = null
    // This room first; if it has no window, the nearest one on the floor.
    let own = true
    for (const r of inside ? [inside.rect, whole] : [whole]) {
      if (best) break
      own = r !== whole || !inside
      for (const p of parts) {
        if (!clear(p) || p.y0 > 1.05 || p.y1 < 1.75) continue
        const x0 = Math.max(p.x0, r.x0)
        const x1 = Math.min(p.x1, r.x1)
        const z0 = Math.max(p.z0, r.z0)
        const z1 = Math.min(p.z1, r.z1)
        // Which way out: the front, or one of the two sides.
        const out =
          p.z0 > PLATE_D - 3 && r.z1 > PLATE_D - 3 && x1 - x0 > 1.2 ? 0
          : p.x1 < 1.2 && r.x0 < 1 && z1 - z0 > 1.2 ? -1
          : p.x0 > PLATE_W - 1.2 && r.x1 > PLATE_W - 1 && z1 - z0 > 1.2 ? 1
          : null
        if (out === null) continue
        const yaw = (out * Math.PI) / 2
        for (const t of [0.5, 0.3, 0.7]) {
          for (const back of [2.6, 3.6, 5]) {
            const sx = out === 0 ? x0 + (x1 - x0) * t : out < 0 ? back : PLATE_W - back
            const sz = out === 0 ? PLATE_D - back : z0 + (z1 - z0) * t
            if (sx < r.x0 || sx > r.x1 || sz < r.z0 || sz > r.z1) continue
            if (overlapAt(wx(sx), y, wz(sz), 0, WALK_PROBES) > 0.02 || surfaceAt(wx(sx), wz(sz), y) === null) continue
            const seen = this.openView(solid, sx, sz, yaw)
            if (seen < 0.3) continue
            // In a room take its best view; on an open floor, a good one close by.
            const score = seen - (r !== whole ? 0 : Math.hypot(sx - fx, sz - fz) / 60)
            if (!best || score > best.score) best = { score, fx: sx, fz: sz, yaw }
          }
        }
      }
    }
    if (best) {
      this.person = { x: wx(best.fx), y, z: wz(best.fz), yaw: best.yaw, look: -0.04, moving: 0 }
      this.say(own ? 'Change the time below and watch the light and the city.' : 'That room has no window, so this is the nearest one on the floor.', 6)
      return true
    }
    this.say('No clear window on this floor.')
    return false
  }

  /** Stand on this level facing the lift lobby. */
  /** Stand where the screen can be seen, unless the visitor already can. */
  faceTv(tv: { x: number; y: number; z: number }): boolean {
    const p = this.person
    const see = (Math.sin(p.yaw) * (tv.x - p.x) + Math.cos(p.yaw) * (tv.z - p.z)) / (Math.hypot(tv.x - p.x, tv.z - p.z) || 1)
    if (see > 0.82 && p.z - tv.z > 1.4 && Math.abs(tv.x - p.x) < (p.z - tv.z) * 0.9 && p.z - tv.z < 6) return false
    for (const back of [3, 2.6, 2.2, 3.5, 1.8, 4.2, 4.8]) {
      for (const side of [0, 0.5, -0.5, 1, -1]) {
        const x = tv.x + side
        const z = tv.z + back
        if (surfaceAt(x, z, p.y) === null || overlapAt(x, p.y, z, 0, WALK_PROBES) > 0.02) continue
        this.person = { x, y: p.y, z, yaw: Math.atan2(tv.x - x, tv.z - z), look: Math.atan2(tv.y - p.y - 1.64, back), moving: 0 }
        return true
      }
    }
    return false
  }

  goToLifts(): void {
    const { index } = this.place()
    if (this.mode !== 'walk' || index === null) return
    this.startWalk(index)
    this.person.yaw = -Math.PI / 2
    this.say('The lifts are straight ahead. Walk up and press E.', 5)
  }

  /** F: get out of the car, or back into it. */
  toggleSeat(): void {
    if (this.mode === 'fly') {
      if (!this.leaveHeli()) this.say('Land first: press Fly me back to the helipad.')
      return
    }
    if (this.mode === 'walk' && this.nearHeli()) {
      this.startFly()
      return
    }
    if (this.mode === 'drive') {
      if (this.auto) {
        this.say('The car is driving itself. Press S to take over, then stop to get out.')
        return
      }
      if (Math.abs(this.car.speed) > 1.2) {
        this.say('Stop the car first, then press F to get out.')
        return
      }
      const spot = clearSpotNear(this.car.x, this.car.y, this.car.z, this.car.heading)
      if (!spot) {
        this.say('No room to open the door here. Move the car a little.')
        return
      }
      this.car.speed = 0
      this.person = { ...spot, yaw: this.car.heading, look: 0, moving: 0 }
      this.mode = 'walk'
      this.say('You are on foot. Walk to the lifts, or press F beside the car to get back in.', 5)
      return
    }
    if (!this.nearCar()) {
      this.say('Walk up to your car, then press F to get in.')
      return
    }
    this.mode = 'drive'
  }

  /* ---- Lifts -------------------------------------------------------- */

  ridingLift(): LiftState | null {
    if (this.mode !== 'walk') return null
    const p = this.person
    return liftStates.find((lift) => isInsideLift(lift, p.x, p.y, p.z)) ?? null
  }

  liftAhead(): LiftState | null {
    if (this.mode !== 'walk') return null
    const { index } = this.place()
    return index === null ? null : liftNear(this.person.x, this.person.z, index)
  }

  /** E on foot: call the lift. */
  callLift(): void {
    const lift = this.liftAhead()
    const { index } = this.place()
    if (!lift || index === null) return
    if (lift.level === index && lift.target === null) this.say(`${lift.def.name} is here. Walk in.`)
    else {
      sendLift(lift, index)
      this.say(`${lift.def.name} is coming.`)
      announceCall()
    }
  }

  rideTo(index: number): void {
    const lift = this.ridingLift()
    if (lift) sendLift(lift, index)
  }

  /* ---- Self-driving to a deck ---------------------------------------- */

  /** The next parking level above or below the car, the lower ground, or the street. */
  nextStop(dir: 1 | -1): number | 'street' | null {
    const at = this.place().index
    if (at === null) return dir === 1 ? PARKING_INDEXES[0] : 0
    if (dir === 1) return PARKING_INDEXES.find((i) => i > at) ?? null
    return [...PARKING_INDEXES].reverse().find((i) => i < at) ?? 'street'
  }

  driveTo(dir: 1 | -1): void {
    if (this.mode !== 'drive' || this.auto) return
    const goal = this.nextStop(dir)
    if (goal === null) {
      this.say('This is the top parking deck.')
      return
    }
    const path = this.plan(goal)
    if (!path) {
      this.say('No clear way from here. Reverse a little, or press R to reset the car.')
      return
    }
    this.auto = { path, i: 0, goal: goal === 'street' ? -1 : goal }
    this.say(goal === 'street' ? 'Driving down to the street. Press any drive key to take over.' : `Driving to ${STACK[goal].floor.code}. Press any drive key to take over.`, 4)
  }

  private plan(goal: number | 'street'): PathPoint[] | null {
    const c = this.car
    const here = insideTower(c.x, c.z)
    const path: PathPoint[] = []
    const add = (pts: PathPoint[]) => path.push(...pts)
    let index = here ? levelIndexAt(c.y, 0.9) : STREET_INDEX
    // The way out leaves from the level its ramp starts on.
    const goalIndex = goal === 'street' ? ENTRY_LEVEL[ENTRY_FLOW.out] : goal
    let from = { x: c.x, z: c.z }

    const join = (run: PathPoint[]) => {
      if (run.length === 0) return
      add(run)
      from = run[run.length - 1]
    }
    const entry = here ? entryRampAt(c.x, c.y, c.z) : null
    if (entry) {
      // Part way along an entrance ramp: finish it, in or out.
      const inward = goal !== 'street'
      join(entryRun(entry.id, inward).filter((p) => (inward ? p.z < c.z : p.z > c.z)))
      index = entry.level
      if (!inward) {
        const out = route(from, STREET_EXIT, STREET_INDEX, true)
        return out && [...path, ...out]
      }
    } else if (!here) {
      const run = entryRun(ENTRY_FLOW.in, true)
      const lead = route(from, run[0], STREET_INDEX, true)
      if (!lead) return null
      add(lead)
      join(run)
      index = ENTRY_LEVEL[ENTRY_FLOW.in]
    }

    // Already on the ramp: carry on along it in the direction asked for.
    const onRamp = here && !entry && sheetX(c.x) < RAMP.hole.x1 && sheetZ(c.z) < RAMP.hole.z1 && Math.abs(c.y - STACK[index].y) > 0.05
    if (onRamp) {
      let base = 0
      let best = Infinity
      let t0 = 0
      for (let i = 0; i < RAMP.topIndex; i += 1) {
        for (let k = 0; k <= 60; k += 1) {
          const p = rampPoint(k / 60)
          const d = Math.hypot(wx(p.fx) - c.x, wz(p.fz) - c.z) + Math.abs(STACK[i].y + (k / 60) * STACK[i].h - c.y) * 3
          if (d < best) {
            best = d
            base = i
            t0 = k / 60
          }
        }
      }
      if (goalIndex > base) {
        add(rampRun(base, 1).filter((_, k, all) => k / (all.length - 1) >= t0))
        index = base + 1
        from = mouth('rear')
      } else {
        add(rampRun(base, -1).filter((_, k, all) => 1 - k / (all.length - 1) <= t0))
        index = base
        from = mouth('front')
      }
    }

    while (index !== goalIndex) {
      const up = goalIndex > index
      const gate = mouth(up ? 'front' : 'rear')
      const lead = route(from, gate, index, false)
      if (!lead) return null
      add(lead)
      add(rampRun(up ? index : index - 1, up ? 1 : -1))
      index += up ? 1 : -1
      from = mouth(up ? 'rear' : 'front')
    }
    if (goal === 'street') {
      const run = entryRun(ENTRY_FLOW.out, false)
      const lead = route(from, run[0], goalIndex, false)
      if (!lead) return null
      add(lead)
      join(run)
      const out = route(from, STREET_EXIT, STREET_INDEX, true)
      if (!out) return null
      add(out)
    } else {
      const out = route(from, goalIndex <= STREET_INDEX ? { x: wx(47), z: wz(150) } : { x: wx(66), z: wz(100) }, goalIndex, false)
      if (!out) return null
      add(out)
    }
    return path
  }

  /* ---- Stepping ------------------------------------------------------ */

  step(dt: number, input: PlayInput): void {
    if (this.noticeLeft > 0) {
      this.noticeLeft -= dt
      if (this.noticeLeft <= 0) this.notice = ''
    }
    const p = this.person
    tickLifts(dt, this.mode === 'walk' ? p : null)
    if (this.mode === 'fly') {
      const one = (v: number) => Math.max(-1, Math.min(1, v))
      heli.step(dt, {
        ahead: input.ahead || (input.forward ? 1 : 0) - (input.back ? 1 : 0),
        turn: one(input.turn ?? (input.left ? 1 : 0) - (input.right ? 1 : 0)),
        climb: (input.brake ? 1 : 0) - (input.run ? 1 : 0),
        top: useSettings.getState().topSpeed / 3.6,
      })
      if (heli.note) this.say(heli.note, 5)
      heli.note = null
      return
    }
    heli.idle(dt)
    if (this.mode === 'walk') this.stepWalk(dt, input)
    else {
      this.stepCar(dt, input)
      if (useSettings.getState().people) crowd.guard({ ...this.car, car: true })
    }
  }

  private stepCar(dt: number, input: PlayInput): void {
    const car = this.car
    this.wants = input.brake ? 0 : input.forward ? 1 : input.back ? -1 : 0
    if (this.auto) {
      if (input.forward || input.back || input.left || input.right || input.brake) {
        this.auto = null
        this.say('You have the wheel.')
      } else {
        this.followPath(dt)
        return
      }
    }

    // Throttle: S brakes first, then reverses. Space is the hand brake.
    if (input.brake) car.speed = toward(car.speed, 0, BRAKE * 1.2 * dt)
    else if (input.forward) car.speed += (car.speed < 0 ? BRAKE : ACCEL * (useSettings.getState().topSpeed / 120 + 0.35)) * dt
    else if (input.back) car.speed -= (car.speed > 0 ? BRAKE : ACCEL * 0.7) * dt
    else car.speed = toward(car.speed, 0, (ROLL + DRAG * Math.abs(car.speed)) * dt)
    const top = insideTower(car.x, car.z) ? MAX_INSIDE : useSettings.getState().topSpeed / 3.6
    if (car.speed > top) car.speed = Math.max(top, car.speed - 16 * dt)
    car.speed = Math.max(MAX_REVERSE, car.speed)

    this.giveWay()

    const want = input.turn ? input.turn : (input.left ? 1 : 0) - (input.right ? 1 : 0)
    const limit = 0.72 / (1 + Math.abs(car.speed) * 0.075 + car.speed * car.speed * 0.006)
    car.steer = toward(car.steer, want * limit, (want === 0 ? 3.4 : 2.4) * dt)

    // Small sub-steps so a fast car cannot pass through a thin wall.
    const travel = car.speed * dt
    const n = Math.max(1, Math.ceil(Math.abs(travel) / 0.2))
    let went = 0
    for (let i = 0; i < n; i += 1) {
      const ds = travel / n
      const heading = car.heading + (ds / WHEELBASE) * Math.tan(car.steer)
      const mid = (heading + car.heading) / 2
      const next = moveBody(car, car.x + Math.sin(mid) * ds, car.z + Math.cos(mid) * ds, heading, CAR_PROBES)
      went += Math.hypot(next.x - car.x, next.z - car.z)
      car.x = next.x
      car.y = next.y
      car.z = next.z
      car.heading = heading
    }
    if (Math.abs(travel) > 1e-4) {
      // Lose the speed that the wall took, but keep enough to scrape along it.
      const kept = went / Math.abs(travel)
      if (kept < 0.9) car.speed *= Math.max(0.55, kept)
      // Nose against a wall with the wheel turned: shuffle the car round on the
      // spot, as a driver would with a few short moves, so it always gets out.
      if (kept < 0.35 && Math.abs(car.steer) > 0.12) {
        const heading = car.heading + Math.sign(car.steer) * Math.sign(travel) * 0.85 * dt
        const next = moveBody(car, car.x, car.z, heading, CAR_PROBES)
        if (overlapAt(next.x, next.y, next.z, heading, CAR_PROBES) < 0.12) {
          car.x = next.x
          car.y = next.y
          car.z = next.z
          car.heading = heading
        }
      }
    }
    this.levelCar(dt)

    if (Math.hypot(car.x - this.wedge.x, car.z - this.wedge.z) > 1.5) this.wedge = { x: car.x, z: car.z, time: 0 }
    else if (input.forward || input.back) this.wedge.time += dt
    if (this.wedge.time > 4.5) this.unwedge()

    this.safeClock += dt
    if (this.safeClock > 1.2) {
      this.safeClock = 0
      if (overlapAt(car.x, car.y, car.z, car.heading, CAR_PROBES) < 0.01) {
        this.safe.push({ x: car.x, y: car.y, z: car.z, heading: car.heading })
        if (this.safe.length > 12) this.safe.shift()
      }
    }
  }

  /** R: back to a clear pose a few seconds ago; again, back to the road. */
  recover(): void {
    if (this.mode !== 'drive') return
    this.auto = null
    const car = this.car
    while (this.safe.length > 0) {
      const last = this.safe.pop()!
      if (Math.hypot(last.x - car.x, last.z - car.z) > 3) {
        Object.assign(car, last, { speed: 0, steer: 0 })
        this.say('Car moved back to a clear spot.')
        return
      }
    }
    this.resetCar()
    this.say('Car returned to Main Boulevard.')
  }

  /**
   * The driver has pushed for seconds without getting anywhere: set the car
   * straight at the nearest pose on this floor that has a clear run ahead or
   * behind. A car that can still move never gets here.
   */
  private unwedge(): void {
    const car = this.car
    this.wedge = { x: car.x, z: car.z, time: 0 }
    const clear = (x: number, z: number, heading: number): boolean => {
      const y = surfaceAt(x, z, car.y)
      return y !== null && Math.abs(y - car.y) < 0.4 && overlapAt(x, y, z, heading, CAR_PROBES) < 0.01
    }
    const runs = (x: number, z: number, heading: number, way: number): boolean =>
      [1, 2, 3, 4].every((d) => clear(x + Math.sin(heading) * d * way, z + Math.cos(heading) * d * way, heading))
    for (let r = 0; r <= 7; r += 0.5) {
      for (let k = 0; k < (r === 0 ? 1 : 12); k += 1) {
        const x = car.x + Math.sin((k * Math.PI) / 6) * r
        const z = car.z + Math.cos((k * Math.PI) / 6) * r
        for (let h = 0; h < 12; h += 1) {
          // Smallest turn first: 0, +30, -30, +60 …
          const heading = car.heading + (h % 2 ? 1 : -1) * Math.ceil(h / 2) * (Math.PI / 6)
          if (!clear(x, z, heading) || !(runs(x, z, heading, 1) || runs(x, z, heading, -1))) continue
          Object.assign(car, { x, z, y: surfaceAt(x, z, car.y) ?? car.y, heading, speed: 0, steer: 0 })
          this.say('Car straightened up. Drive on.')
          return
        }
      }
    }
    this.recover()
  }

  private levelCar(dt: number): void {
    const car = this.car
    const fx = Math.sin(car.heading) * 1.35
    const fz = Math.cos(car.heading) * 1.35
    const front = surfaceAt(car.x + fx, car.z + fz, car.y, 0.7, 0.9) ?? car.y
    const back = surfaceAt(car.x - fx, car.z - fz, car.y, 0.7, 0.9) ?? car.y
    const goal = Math.max(-0.3, Math.min(0.3, Math.atan2(front - back, 2.7)))
    car.pitch += (goal - car.pitch) * Math.min(1, dt * 9)
  }

  private followPath(dt: number): void {
    const auto = this.auto!
    const car = this.car
    const inside = insideTower(car.x, car.z)
    car.speed = toward(car.speed, inside ? 10 * useSettings.getState().rideSpeed : 17, 6 * dt)
    this.giveWay()
    let left = car.speed * dt
    while (left > 0 && auto.i < auto.path.length) {
      const next = auto.path[auto.i]
      const d = Math.hypot(next.x - car.x, next.z - car.z)
      if (d <= left) {
        car.x = next.x
        car.y = next.y
        car.z = next.z
        left -= d
        auto.i += 1
      } else {
        car.x += ((next.x - car.x) / d) * left
        car.z += ((next.z - car.z) / d) * left
        car.y += (next.y - car.y) * (left / d)
        left = 0
      }
    }
    // Aim at a point a car's length ahead, so corners read as steering.
    let ahead = auto.i
    let reach = 0
    while (ahead < auto.path.length - 1 && reach < 2.2) {
      reach += Math.hypot(auto.path[ahead + 1].x - auto.path[ahead].x, auto.path[ahead + 1].z - auto.path[ahead].z)
      ahead += 1
    }
    const aim = auto.path[Math.min(ahead, auto.path.length - 1)]
    if (Math.hypot(aim.x - car.x, aim.z - car.z) > 0.5) {
      const turn = wrap(Math.atan2(aim.x - car.x, aim.z - car.z) - car.heading)
      const step = turn * Math.min(1, dt * 5)
      car.heading += step
      car.steer = toward(car.steer, Math.max(-0.6, Math.min(0.6, turn * 1.4)), 3 * dt)
    }
    this.levelCar(dt)
    if (auto.i >= auto.path.length) {
      car.speed = 0
      this.auto = null
      const fits = moveBody(car, car.x, car.z, car.heading, CAR_PROBES)
      car.x = fits.x
      car.y = fits.y
      car.z = fits.z
      this.say(auto.goal < 0 ? 'You are back at the street.' : `${auto.goal === 0 ? 'Lower ground' : STACK[auto.goal].floor.code} parking. Pick a bay, stop, and press F to get out.`, 6)
    }
  }

  /** Slow for people in front of the bumper, and stop short of them. */
  private giveWay(): void {
    if (!useSettings.getState().people) return
    const { car } = this
    const most = crowd.limit({ ...car, car: true })
    if (Math.abs(car.speed) > most) car.speed = Math.sign(car.speed) * most
  }

  /**
   * The strip of ground the car is about to take, for people to clear: the way
   * ahead when it drives itself, or the curve the wheels are set to. Undefined
   * when nobody is asking it to move, so people may pass a waiting car.
   */
  route(): RoutePoint[] | undefined {
    if (this.mode !== 'drive') return undefined
    const { car, auto } = this
    const out: RoutePoint[] = [{ x: car.x, y: car.y, z: car.z, d: 0 }]
    const reach = Math.min(26, Math.max(13, 5 + Math.abs(car.speed) * 3))
    if (auto) {
      let d = 0
      let last = out[0]
      for (let i = auto.i; i < auto.path.length && d < reach; i += 1) {
        const next = auto.path[i]
        const leg = Math.hypot(next.x - last.x, next.z - last.z)
        const from = last
        for (let u = 0.6; u < leg; u += 0.6) out.push({ x: from.x + ((next.x - from.x) * u) / leg, y: from.y + ((next.y - from.y) * u) / leg, z: from.z + ((next.z - from.z) * u) / leg, d: d + u })
        d += leg
        last = { ...next, d }
        out.push(last)
      }
      return out
    }
    const dir = this.wants || (Math.abs(car.speed) > 0.3 ? Math.sign(car.speed) : 0)
    if (dir === 0 || (this.wants === 0 && Math.abs(car.speed) < 1)) return undefined
    let { x, z, heading } = car
    let turned = 0
    for (let d = 0.6; d <= (dir > 0 ? reach : 7) && Math.abs(turned) < 1.7; d += 0.6) {
      const bend = ((0.6 * dir) / WHEELBASE) * Math.tan(car.steer)
      heading += bend
      turned += bend
      x += Math.sin(heading) * 0.6 * dir
      z += Math.cos(heading) * 0.6 * dir
      out.push({ x, y: car.y, z, d })
    }
    return out
  }

  private stepWalk(dt: number, input: PlayInput): void {
    const p = this.person
    const lift = this.ridingLift()
    if (lift) p.y = lift.y
    const along = (input.forward ? 1 : 0) - (input.back ? 1 : 0)
    const across = (input.left ? 1 : 0) - (input.right ? 1 : 0)
    const len = Math.hypot(along, across)
    p.moving = toward(p.moving, len > 0 ? (input.run ? 1 : 0.5) : 0, dt * 5)
    if (len === 0) return
    const speed = input.run ? 5 : 2.3
    const sin = Math.sin(p.yaw)
    const cos = Math.cos(p.yaw)
    const dx = ((sin * along + cos * across) / len) * speed * dt
    const dz = ((cos * along - sin * across) / len) * speed * dt
    const n = Math.max(1, Math.ceil((speed * dt) / 0.12))
    for (let i = 0; i < n; i += 1) {
      let tx = p.x + dx / n
      let tz = p.z + dz / n
      // Your own parked car is solid too.
      if (Math.abs(p.y - this.car.y) < 1.4) {
        for (const probe of CAR_PROBES) {
          const cx = this.car.x + Math.sin(this.car.heading) * probe.along
          const cz = this.car.z + Math.cos(this.car.heading) * probe.along
          const d = Math.hypot(tx - cx, tz - cz)
          const min = probe.r + 0.26
          if (d < min && d > 1e-4) {
            tx = cx + ((tx - cx) / d) * min
            tz = cz + ((tz - cz) / d) * min
          }
        }
      }
      // Walk round people, not through them.
      if (useSettings.getState().people) {
        const met = crowd.near(tx, p.y, tz, 0.55)
        if (met && Math.hypot(met.x - tx, met.z - tz) < Math.hypot(met.x - p.x, met.z - p.z)) {
          const d = Math.hypot(tx - met.x, tz - met.z) || 1
          tx = met.x + ((tx - met.x) / d) * 0.55
          tz = met.z + ((tz - met.z) / d) * 0.55
        }
      }
      const next = moveBody(p, tx, tz, 0, WALK_PROBES)
      p.x = next.x
      p.y = next.y
      p.z = next.z
    }
  }
}

/* ------------------------------------------------------------------ */
/* Paths                                                                */
/* ------------------------------------------------------------------ */

const toward = (value: number, goal: number, step: number): number =>
  value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step)

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

function mouth(which: 'front' | 'rear'): { x: number; z: number } {
  const p = rampPoint(which === 'front' ? 0 : 1)
  // Just outside the ramp, on the flat.
  return { x: wx(p.fx + 8.5), z: wz(p.fz) }
}

function rampRun(base: number, dir: 1 | -1): PathPoint[] {
  const item = STACK[base]
  const n = Math.ceil((RAMP_LENGTH_FT * FT) / 0.7)
  const out: PathPoint[] = []
  for (let k = 0; k <= n; k += 1) {
    const t = dir === 1 ? k / n : 1 - k / n
    const p = rampPoint(t)
    out.push({ x: wx(p.fx), y: item.y + t * item.h, z: wz(p.fz) })
  }
  return out
}

const GRID = 0.5
const CLEAR: Array<{ along: number; r: number }> = [{ along: 0, r: 1.22 }]

/** Shortest clear way across one level (and the ground outside it), smoothed. */
function route(from: { x: number; z: number }, to: { x: number; z: number }, index: number, outdoors: boolean): PathPoint[] | null {
  const floorY = STACK[index].y
  const ox = to.x
  const oz = to.z
  const heightAt = (x: number, z: number): number | null => {
    const inside = insideTower(x, z)
    if (!inside && !outdoors) return null
    const y = surfaceAt(x, z, inside ? floorY : 0.3, 0.62, 0.62)
    if (y === null || (inside && Math.abs(y - floorY) > 0.05)) return null
    return overlapAt(x, y, z, 0, CLEAR) > 0.02 ? null : y
  }
  const si = Math.round((from.x - ox) / GRID)
  const sj = Math.round((from.z - oz) / GRID)
  const key = (i: number, j: number) => i * 100003 + j
  const cost = new Map<number, number>([[key(si, sj), 0]])
  const parent = new Map<number, number>()
  const ij = new Map<number, [number, number]>([[key(si, sj), [si, sj]]])
  const free = new Map<number, boolean>()
  const heap: Array<[number, number]> = [[0, key(si, sj)]]
  const push = (f: number, k: number) => {
    heap.push([f, k])
    let c = heap.length - 1
    while (c > 0) {
      const q = (c - 1) >> 1
      if (heap[q][0] <= heap[c][0]) break
      ;[heap[q], heap[c]] = [heap[c], heap[q]]
      c = q
    }
  }
  const pop = (): [number, number] => {
    const top = heap[0]
    const last = heap.pop()!
    if (heap.length > 0) {
      heap[0] = last
      let c = 0
      for (;;) {
        let m = c
        for (const q of [c * 2 + 1, c * 2 + 2]) if (q < heap.length && heap[q][0] < heap[m][0]) m = q
        if (m === c) break
        ;[heap[m], heap[c]] = [heap[c], heap[m]]
        c = m
      }
    }
    return top
  }
  const done = new Set<number>()
  let found = false
  for (let guard = 0; heap.length > 0 && guard < 60000; guard += 1) {
    const [, k] = pop()
    if (done.has(k)) continue
    done.add(k)
    const [i, j] = ij.get(k)!
    if (i === 0 && j === 0) {
      found = true
      break
    }
    for (let di = -1; di <= 1; di += 1) {
      for (let dj = -1; dj <= 1; dj += 1) {
        if (di === 0 && dj === 0) continue
        const ni = i + di
        const nj = j + dj
        const nk = key(ni, nj)
        if (done.has(nk)) continue
        let ok = free.get(nk)
        if (ok === undefined) {
          // Let a car that starts tight against something find its way out.
          const nearStart = Math.hypot(ni - si, nj - sj) < 4
          ok = heightAt(ox + ni * GRID, oz + nj * GRID) !== null || (nearStart && surfaceAt(ox + ni * GRID, oz + nj * GRID, insideTower(ox + ni * GRID, oz + nj * GRID) ? floorY : 0) !== null)
          free.set(nk, ok)
        }
        if (!ok) continue
        const c = cost.get(k)! + Math.hypot(di, dj)
        if (c < (cost.get(nk) ?? Infinity)) {
          cost.set(nk, c)
          parent.set(nk, k)
          ij.set(nk, [ni, nj])
          push(c + Math.hypot(ni, nj), nk)
        }
      }
    }
  }
  if (!found) return null
  let pts: Array<{ x: number; z: number }> = []
  for (let k: number | undefined = key(0, 0); k !== undefined; k = parent.get(k)) {
    const [i, j] = ij.get(k)!
    pts.push({ x: ox + i * GRID, z: oz + j * GRID })
  }
  pts.reverse()
  // Relax the grid path into something a car would drive, keeping it clear.
  for (let pass = 0; pass < 60; pass += 1) {
    pts = pts.map((p, i) => {
      if (i === 0 || i === pts.length - 1) return p
      const x = p.x * 0.4 + (pts[i - 1].x + pts[i + 1].x) * 0.3
      const z = p.z * 0.4 + (pts[i - 1].z + pts[i + 1].z) * 0.3
      return heightAt(x, z) === null ? p : { x, z }
    })
  }
  return pts.map((p) => ({ ...p, y: heightAt(p.x, p.z) ?? (insideTower(p.x, p.z) ? floorY : 0) }))
}

export const play = new PlaySim()

/** `keepCar` leaves a car that is parked in the building where it is. */
export function resetPlay(keepCar = false): void {
  resetLifts()
  if (keepCar && insideTower(play.car.x, play.car.z)) {
    play.auto = null
    play.car.speed = 0
  } else play.resetCar()
  play.notice = ''
}
