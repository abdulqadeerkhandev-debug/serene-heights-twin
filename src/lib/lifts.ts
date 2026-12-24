import { useSettings } from './settings'
import { FT, LIFTS, STACK, STREET_INDEX, inRect, sheetX, sheetZ, wx, wz, type LiftDef } from './towerLayout'

/**
 * The lifts, simulated: each car has a height, a door and somewhere to be.
 * The 3D view draws this state and the walk rules stand on it.
 */

export interface LiftState {
  def: LiftDef
  y: number
  /** 0 closed, 1 open. */
  door: number
  /** Level it is travelling to, or null when standing at `level`. */
  target: number | null
  level: number
}

export const liftStates: LiftState[] = LIFTS.map((def) => ({
  def,
  y: STACK[STREET_INDEX].y,
  door: 0,
  target: null,
  level: STREET_INDEX,
}))

export function resetLifts(): void {
  for (const lift of liftStates) {
    lift.y = STACK[STREET_INDEX].y
    lift.door = 0
    lift.target = null
    lift.level = STREET_INDEX
  }
}

/** Where a person stands to call a lift: just outside the doors. */
export function liftFront(def: LiftDef): { x: number; z: number } {
  const s = def.shaft
  if (def.door === '+z') return { x: wx((s.x0 + s.x1) / 2), z: wz(s.z1 + 3.4) }
  const mid = wz((s.z0 + s.z1) / 2)
  return def.door === '+x' ? { x: wx(s.x1 + 3.4), z: mid } : { x: wx(s.x0 - 3.4), z: mid }
}

export function isInsideLift(lift: LiftState, x: number, y: number, z: number): boolean {
  return inRect(lift.def.shaft, sheetX(x), sheetZ(z)) && Math.abs(y - lift.y) < 0.7
}

/** The lift a person is standing in front of on level `index`, if any. */
export function liftNear(x: number, z: number, index: number): LiftState | null {
  let best: LiftState | null = null
  let bestD = 2.1
  for (const lift of liftStates) {
    if (!lift.def.stops.includes(index)) continue
    const p = liftFront(lift.def)
    const d = Math.hypot(p.x - x, p.z - z)
    if (d < bestD) {
      best = lift
      bestD = d
    }
  }
  return best
}

export function sendLift(lift: LiftState, index: number): void {
  if (!lift.def.stops.includes(index)) return
  if (lift.target === null && lift.level === index) return
  lift.target = index
}

/** Doors let somebody through only when the car is standing at that level. */
export function liftDoorOpen(lift: LiftState, index: number): boolean {
  return lift.target === null && lift.level === index && lift.door > 0.55
}

const near = (lift: LiftState, p: { x: number; y: number; z: number } | null): boolean => {
  if (!p || Math.abs(p.y - lift.y) > 1) return false
  if (isInsideLift(lift, p.x, p.y, p.z)) return true
  const f = liftFront(lift.def)
  return Math.hypot(f.x - p.x, f.z - p.z) < 2.6
}

export function tickLifts(dt: number, person: { x: number; y: number; z: number } | null): void {
  for (const lift of liftStates) {
    if (lift.target !== null) {
      if (lift.door > 0) {
        lift.door = Math.max(0, lift.door - dt * 1.5)
        continue
      }
      const goal = STACK[lift.target].y
      const gap = goal - lift.y
      const speed = Math.min(7 * useSettings.getState().rideSpeed, Math.max(0.5, Math.abs(gap) * 1.7))
      const move = Math.sign(gap) * speed * dt
      if (Math.abs(gap) <= Math.abs(move) + 0.004) {
        lift.y = goal
        lift.level = lift.target
        lift.target = null
      } else {
        lift.y += move
      }
      continue
    }
    lift.door = near(lift, person) ? Math.min(1, lift.door + dt * 1.4) : Math.max(0, lift.door - dt * 0.9)
  }
}

/** The leaf line of a lift's door, as a world box that blocks while shut. */
export function liftDoorBox(def: LiftDef): { x0: number; x1: number; z0: number; z1: number } {
  const s = def.shaft
  if (def.door === '+z') {
    const mid = (s.x0 + s.x1) / 2
    return { x0: wx(mid - 1.8), x1: wx(mid + 1.8), z0: wz(s.z1), z1: wz(s.z1) + 0.35 * FT }
  }
  const mid = (s.z0 + s.z1) / 2
  const x = def.door === '+x' ? s.x1 : s.x0 - 0.35
  return { x0: wx(x), x1: wx(x + 0.35), z0: wz(mid - 1.7), z1: wz(mid + 1.7) }
}
