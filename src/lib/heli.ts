import { MAP_BUILDINGS } from '../data/gulbergMap'
import { CITY_FILL } from './cityFill'
import { onPlot, outOfPolygon, parkedHeli } from './ground'
import { CBD_SIGN, LANDMARKS } from './landmarks'
import { FRONT_FACE, FT, HALF_W, REAR_FACE, ROOF_INDEX, STACK, wx, wz } from './towerLayout'

/**
 * The helicopter on the roof, as plain state and arithmetic: no three.js.
 *
 * It flies the easy way: it holds its height and stops by itself when the
 * controls are let go. It cannot hit anything. Buildings push it aside, or lift
 * it over their roofs, and it lands only on the helipad.
 */

export interface FlyInput {
  /** All -1..1: forward, turn (left is positive) and climb. */
  ahead: number
  turn: number
  climb: number
  /** Top speed, m/s. */
  top: number
}

type Pt = [number, number]
interface Obstacle {
  pts: Pt[]
  h: number
}

const ROOF_Y = STACK[ROOF_INDEX].y
/** The middle of the helipad, and where the skids stand. */
export const PAD = { x: wx(47), z: wz(128), y: ROOF_Y + 0.14, heading: 0 }

/** Clear air kept round it: a little more than the rotor. */
const REACH = 6.8
/** Clear air kept under the skids, over buildings and over the street trees. */
const OVER = 3
const LOWEST = 13
const HIGHEST = 320
const EDGE = 900
/** Roof plant stands up to 3.2 m; clear it away from the pad. */
const ROOF_CLEAR = ROOF_Y + 4.5
/** Below this much under an obstacle's clear height it goes round, not over. */
const HOP = 2.5

const CROWN = 5.2 * FT
const TOWER: Obstacle = {
  pts: [[-HALF_W - CROWN, REAR_FACE - CROWN - 0.4], [HALF_W + CROWN, REAR_FACE - CROWN - 0.4], [HALF_W + CROWN, FRONT_FACE + CROWN + 0.4], [-HALF_W - CROWN, FRONT_FACE + CROWN + 0.4]],
  h: ROOF_CLEAR - OVER,
}

const CELL = 60
const grid = (() => {
  const out = new Map<string, Obstacle[]>()
  const sign: Obstacle = { h: CBD_SIGN.h, pts: [[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([x, z]): Pt => [CBD_SIGN.x + x, CBD_SIGN.z + z]) }
  for (const b of [...[...MAP_BUILDINGS, ...CITY_FILL].filter((m) => !onPlot(m.pts)), ...LANDMARKS, sign]) {
    const xs = b.pts.map((p) => p[0])
    const zs = b.pts.map((p) => p[1])
    const cell = (v: number) => Math.floor(v / CELL)
    for (let i = cell(Math.min(...xs) - REACH); i <= cell(Math.max(...xs) + REACH); i += 1) {
      for (let j = cell(Math.min(...zs) - REACH); j <= cell(Math.max(...zs) + REACH); j += 1) {
        const key = `${i}:${j}`
        out.set(key, [...(out.get(key) ?? []), { pts: b.pts, h: b.h }])
      }
    }
  }
  return out
})()

const near = (x: number, z: number): Obstacle[] => grid.get(`${Math.floor(x / CELL)}:${Math.floor(z / CELL)}`) ?? []
const fromPad = (x: number, z: number): number => Math.hypot(x - PAD.x, z - PAD.z)

/** The lowest the skids may be over a point. */
export function floorAt(x: number, z: number): number {
  let floor = LOWEST
  for (const o of near(x, z)) if (o.h + OVER > floor && outOfPolygon(o.pts, x, z, REACH)) floor = o.h + OVER
  if (outOfPolygon(TOWER.pts, x, z, REACH)) {
    // A funnel down to the pad, steep enough to keep the tail off the stair heads
    floor = Math.max(floor, Math.min(ROOF_CLEAR, PAD.y + Math.max(0, fromPad(x, z) - 2.5) * 1.6))
  }
  return floor
}

/** Is a point inside a building? For the camera behind the helicopter. */
export function inBuilding(x: number, y: number, z: number): boolean {
  if (y < 1.5) return true
  if (y < ROOF_Y + 3 && outOfPolygon(TOWER.pts, x, z, 0.8)) return !(y > ROOF_Y + 0.6 && fromPad(x, z) < 11.5)
  return near(x, z).some((o) => y < o.h + 1 && outOfPolygon(o.pts, x, z, 1) !== null)
}

const angle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

export class Heli {
  x = PAD.x
  y = PAD.y
  z = PAD.z
  heading = PAD.heading
  vx = 0
  vy = 0
  vz = 0
  yawRate = 0
  /** Nose down and right side down are positive. */
  pitch = 0
  roll = 0
  /** Rotor speed, 0..1. */
  rotor = 0
  landed = true
  /** Flying itself back to the pad. */
  auto: { phase: 'up' | 'over' | 'down'; cruise: number } | null = null
  /** Something to tell the pilot, taken by the simulation. */
  note: string | null = null
  private noted = 0

  /** Back on the pad with the engine off. */
  reset(): void {
    Object.assign(this, { x: PAD.x, y: PAD.y, z: PAD.z, heading: PAD.heading, vx: 0, vy: 0, vz: 0, yawRate: 0, pitch: 0, roll: 0, rotor: 0, landed: true, auto: null, note: null })
    this.park()
  }

  private park(): void {
    Object.assign(parkedHeli, { x: this.x, z: this.z, heading: this.heading, here: this.landed })
  }

  /** Nobody at the controls: the rotor runs down. */
  idle(dt: number): void {
    this.rotor = Math.max(0, this.rotor - dt / 7)
  }

  get speed(): number {
    return Math.hypot(this.vx, this.vz)
  }

  private tell(text: string): void {
    if (this.noted > 0) return
    this.note = text
    this.noted = 5
  }

  /** Fly back over everything in the way and land on the pad. */
  goHome(): void {
    if (this.landed || this.auto) return
    let cruise = ROOF_CLEAR + 6
    const far = fromPad(this.x, this.z)
    for (let d = 0; d <= far; d += 4) {
      const k = far > 0 ? d / far : 0
      cruise = Math.max(cruise, floorAt(this.x + (PAD.x - this.x) * k, this.z + (PAD.z - this.z) * k) + 6)
    }
    this.auto = { phase: far < 1.5 ? 'down' : 'up', cruise }
    this.note = 'Flying you back to the helipad. Press any flying key to take over.'
    this.noted = 5
  }

  step(dt: number, input: FlyInput): void {
    this.noted = Math.max(0, this.noted - dt)
    const starting = this.rotor < 1
    this.rotor = Math.min(1, this.rotor + dt / 4.5)
    if (starting && this.rotor === 1) this.note = 'Ready. Hold Space, or Up, to take off.'
    if (this.auto && (input.ahead || input.turn || input.climb)) {
      this.auto = null
      this.note = 'You have the controls.'
    }

    if (this.landed) {
      this.pitch *= Math.exp(-4 * dt)
      this.roll *= Math.exp(-4 * dt)
      if (!(input.climb > 0 && this.rotor === 1)) return
      this.landed = false
      this.note = 'You are flying. Let go and it holds still in the air.'
      this.park()
    }

    // What the pilot, or the way home, asks for
    let wantX = 0
    let wantZ = 0
    let wantY = 0
    let wantTurn = 0
    const off = { x: PAD.x - this.x, z: PAD.z - this.z }
    const far = Math.hypot(off.x, off.z)
    const home = this.auto
    if (home) {
      if (home.phase === 'up') {
        wantY = clamp((home.cruise - this.y) * 0.8, -4, 8)
        if (this.y > home.cruise - 1.5) home.phase = 'over'
      }
      if (home.phase === 'over') {
        const v = Math.min(input.top, far * 0.42)
        wantX = (off.x / (far || 1)) * v
        wantZ = (off.z / (far || 1)) * v
        wantY = clamp(home.cruise - this.y, -2, 3)
        if (far < 0.7 && this.speed < 0.6) home.phase = 'down'
      }
      if (home.phase === 'down') {
        wantX = off.x * 0.6
        wantZ = off.z * 0.6
        wantY = -clamp((this.y - PAD.y) * 0.5, 0.7, 5)
      }
      const face = home.phase !== 'down' && far > 14 ? Math.atan2(off.x, off.z) : PAD.heading
      wantTurn = clamp(angle(face - this.heading) * 1.4, -0.8, 0.8)
    } else {
      const v = input.ahead * (input.ahead > 0 ? input.top : Math.min(input.top, 12))
      wantX = Math.sin(this.heading) * v
      wantZ = Math.cos(this.heading) * v
      wantY = input.climb * (input.climb > 0 ? 8 : 7)
      wantTurn = input.turn * 0.95
      if (far < 13 && this.y > PAD.y - 1 && this.y < PAD.y + 6) {
        // Low over the pad: slow, and drawn to the middle when coming down
        const pull = input.climb < 0 && !input.ahead ? 0.7 : 0
        const slow = Math.min(1, 3 / (Math.abs(v) || 1))
        wantX = wantX * slow + off.x * pull
        wantZ = wantZ * slow + off.z * pull
      }
    }

    // Settle gently on to whatever is below
    const floor = floorAt(this.x, this.z)
    if (wantY < 0 && !(home && home.phase !== 'down')) {
      const room = this.y - floor
      wantY = Math.max(wantY, -(0.6 + room * 0.7))
      if (!home && room < 0.1 && floor > PAD.y + 0.05) this.tell(far < 14 ? 'Move over the middle of the helipad to land.' : 'This is as low as you can go here. The helicopter lands on the helipad: press Fly me back.')
      else if (!home && room < 0.1 && floor < PAD.y - 0.05) this.tell('This is as low as you can go here. The helicopter lands on the helipad: press Fly me back.')
    }
    if (this.y > HIGHEST && wantY > 0) {
      wantY = 0
      this.tell('This is as high as it goes.')
    }

    // Speed follows with some weight behind it
    const ease = 1 - Math.exp(-1.15 * dt)
    const grip = 10 * dt
    const ax = clamp((wantX - this.vx) * ease, -grip, grip)
    const az = clamp((wantZ - this.vz) * ease, -grip, grip)
    this.vx += ax
    this.vz += az
    this.vy += clamp((wantY - this.vy) * (1 - Math.exp(-2.4 * dt)), -9 * dt, 9 * dt)
    this.yawRate += (wantTurn - this.yawRate) * (1 - Math.exp(-3 * dt))
    this.heading = angle(this.heading + this.yawRate * dt)

    const n = Math.max(1, Math.ceil((this.speed * dt) / 1))
    for (let i = 0; i < n; i += 1) this.travel(dt / n)

    // It leans the way it is pushed
    const sin = Math.sin(this.heading)
    const cos = Math.cos(this.heading)
    const push = (ax * sin + az * cos) / dt
    const v = this.vx * sin + this.vz * cos
    const lean = clamp(push * 0.03 + v * 0.0032, -0.26, 0.34)
    const bank = clamp(-this.yawRate * (0.05 + Math.max(0, v) * 0.012), -0.45, 0.45)
    this.pitch += (lean - this.pitch) * (1 - Math.exp(-3 * dt))
    this.roll += (bank - this.roll) * (1 - Math.exp(-3 * dt))

    if (this.y <= PAD.y + 0.02 && this.vy <= 0 && fromPad(this.x, this.z) < 2.6) {
      Object.assign(this, { y: PAD.y, vx: 0, vy: 0, vz: 0, yawRate: 0, landed: true, auto: null })
      this.note = 'Landed. Get out on the roof with F, or go up again.'
      this.park()
    }
  }

  private travel(dt: number): void {
    let x = this.x + this.vx * dt
    let z = this.z + this.vz * dt
    let hit = false
    for (let pass = 0; pass < 6; pass += 1) {
      let moved = false
      const over = fromPad(x, z) < 6.5
      for (const o of [...near(x, z), ...(over ? [] : [TOWER])]) {
        if (this.y >= o.h + OVER - HOP) continue
        const p = outOfPolygon(o.pts, x, z, REACH)
        if (!p) continue
        x += p.x
        z += p.z
        if (Math.hypot(p.x, p.z) > 1e-3) moved = true
        // Lose the speed that goes into the wall and keep what runs along it
        const d = Math.hypot(p.x, p.z) || 1
        const into = (this.vx * p.x + this.vz * p.z) / d
        if (into < 0) {
          this.vx -= (into * p.x) / d
          this.vz -= (into * p.z) / d
        }
        hit = true
      }
      if (!moved) break
      if (pass === 5) {
        // Wedged between two buildings: stay put. Climbing always gets out.
        x = this.x
        z = this.z
        this.vx = 0
        this.vz = 0
      }
    }
    if (hit) this.tell('Too close to a building. Turn away or climb.')
    const far = Math.hypot(x, z)
    if (far > EDGE) {
      x *= EDGE / far
      z *= EDGE / far
      this.tell('That is the edge of the map. Turn back towards the tower.')
    }
    this.x = x
    this.z = z
    this.y += this.vy * dt
    const floor = floorAt(x, z)
    if (this.y < floor) {
      this.y = Math.min(floor, this.y + 12 * dt)
      this.vy = Math.max(0, this.vy)
    }
  }
}

export const heli = new Heli()
heli.reset()
