import { INITIAL_UNITS } from '../data/project'
import { unitDoor } from './levelParts'
import { FRONT_FACE, RAMP, STACK, STREET_INDEX, layoutBays, sheetX, sheetZ, wx, wz, type UnitBay } from './towerLayout'

/**
 * Signs that lead a visitor round each level: hanging boards for the lifts, the
 * ramp up and the ramp down, arrows and level numbers on the floor, and a
 * status plate at every unit's door. Three-free; `Wayfinding.tsx` draws it.
 *
 * The style follows the developer's launch film. Positions are suggested: no
 * signage drawing was supplied. Arrows keep left, as traffic does in Pakistan.
 */

export type SignTone = 'lift' | 'up' | 'down' | 'level'

export interface SignFace {
  text: string
  tone: SignTone
}

export interface HangingSign {
  key: string
  /** Sheet position in feet. */
  fx: number
  fz: number
  /** Which way the front face looks: 0 = boulevard (+z), π/2 = +x. */
  turn: number
  /** Metres. */
  w: number
  /** Boards are stacked when a face has two lines. */
  front: SignFace[]
  back: SignFace[]
}

export interface FloorMark {
  key: string
  fx: number
  fz: number
  /** Direction the arrow points, or the reader faces. */
  heading: number
  /** An arrow when there is no text. */
  text?: string
  size: number
}

export interface LevelSigns {
  hanging: HangingSign[]
  marks: FloorMark[]
}

const kindOf = (index: number): string => {
  const { zone } = STACK[index].floor
  if (index === 0) return 'LOWER GROUND'
  if (index === STREET_INDEX) return 'GROUND'
  return zone === 'parking' ? 'PARKING' : zone === 'residence' ? 'HOMES' : zone === 'hall' ? 'HALL' : zone === 'roof' ? 'ROOF' : 'SHOPS'
}
const code = (index: number): string => STACK[index].floor.code

export const goesUp = (index: number): boolean => index < RAMP.topIndex
export const goesDown = (index: number): boolean => index >= 1 && index <= RAMP.topIndex

/** Middle of the ramp's two mouths on every level it serves, in feet. */
export const RAMP_MOUTH = { up: RAMP.front.z + RAMP.mid, down: RAMP.rear.z - RAMP.mid, x: 38 }

const cache = new Map<number, LevelSigns>()

export function levelSigns(index: number): LevelSigns {
  const hit = cache.get(index)
  if (hit) return hit
  const built = build(index)
  cache.set(index, built)
  return built
}

function build(index: number): LevelSigns {
  const { floor } = STACK[index]
  const hanging: HangingSign[] = []
  const marks: FloorMark[] = []
  if (floor.zone === 'roof') return { hanging, marks }

  const here: SignFace = { text: `${code(index)}  ${kindOf(index)}`, tone: 'level' }
  const up: SignFace | null = goesUp(index) ? { text: `UP  ${code(index + 1)} ${kindOf(index + 1)}`, tone: 'up' } : null
  const down: SignFace | null = goesDown(index) ? { text: `DOWN  ${code(index - 1)} ${kindOf(index - 1)}`, tone: 'down' } : null
  const arrow = (mark: string, face: SignFace | null): SignFace[] => (face ? [{ ...face, text: `${mark}  ${face.text}` }] : [])

  // Where people and cars pass: two aisles on the open decks, one hall between
  // 24′ shops, two narrow passages where the shops are 36′ wide.
  const open = floor.zone === 'parking' || floor.zone === 'hall'
  const bays = layoutBays(floor, INITIAL_UNITS)
  const inner = open ? 0 : Math.max(24, ...bays.filter((bay) => bay.side === -1 && bay.rect.z0 > 80).map((bay) => bay.rect.x1))
  const wide = !open && inner < 25
  const lanes = open ? [28, 66] : wide ? [47] : inner < 40 ? [38.6, 55.4] : [47]
  const w = open || wide ? 2.7 : inner < 40 ? 1.45 : 1.9

  for (const fx of lanes) {
    // Heading for the rear, the lifts are on the left; heading for the front, on the right.
    hanging.push({ key: `front-${fx}`, fx, fz: 221, turn: 0, w, front: [{ text: '←  LIFTS & STAIRS', tone: 'lift' }], back: [index === 0 ? { text: '↑  WAY OUT', tone: 'lift' } : here] })
    hanging.push({ key: `mid-${fx}`, fx, fz: 152, turn: 0, w, front: goesUp(index) || goesDown(index) ? [{ text: '↑  RAMP', tone: 'up' }] : [here], back: [{ text: 'LIFTS & STAIRS  →', tone: 'lift' }] })
    if (up || down) {
      hanging.push({ key: `rear-${fx}`, fx: open && fx < 40 ? 44 : fx, fz: 97, turn: 0, w, front: [...arrow('←', up), ...arrow('←', down)], back: [{ text: '↑  LIFTS', tone: 'lift' }] })
    }
  }
  if (up) hanging.push({ key: 'up', fx: RAMP_MOUTH.x + 1, fz: RAMP_MOUTH.up, turn: Math.PI / 2, w: 3.3, front: arrow('↑', up), back: [here] })
  if (down) hanging.push({ key: 'down', fx: RAMP_MOUTH.x + 1, fz: RAMP_MOUTH.down, turn: Math.PI / 2, w: 3.3, front: arrow('↓', down), back: [here] })
  hanging.push({ key: 'lobby', fx: Math.max(24.4, inner + 0.4), fz: 195.2, turn: Math.PI / 2, w: 2.1, front: [{ text: 'LIFTS & STAIRS', tone: 'lift' }], back: [here] })

  /* ---- Paint --------------------------------------------------------- */
  if (up) marks.push({ key: 'in-up', fx: 42.5, fz: RAMP_MOUTH.up + 4.6, heading: -Math.PI / 2, size: 2.6 })
  if (down) marks.push({ key: 'in-down', fx: 42.5, fz: RAMP_MOUTH.down + 4.6, heading: -Math.PI / 2, size: 2.6 })
  if (up) marks.push({ key: 'out-up', fx: 42.5, fz: RAMP_MOUTH.up - 5, heading: Math.PI / 2, size: 2.6 })
  if (down) marks.push({ key: 'out-down', fx: 42.5, fz: RAMP_MOUTH.down - 5, heading: Math.PI / 2, size: 2.6 })
  if (open && index <= RAMP.topIndex) {
    for (const fz of [110, 160, 218]) {
      marks.push({ key: `a${fz}`, fx: 70, fz, heading: 0, size: 2.6 })
      marks.push({ key: `b${fz}`, fx: 24, fz: fz + 6, heading: Math.PI, size: 2.6 })
    }
  } else if (wide) {
    for (const fz of [108, 164, 211]) {
      marks.push({ key: `a${fz}`, fx: 51, fz, heading: 0, size: 2.4 })
      marks.push({ key: `b${fz}`, fx: 43, fz: fz + 4, heading: Math.PI, size: 2.4 })
    }
  }
  if (index <= RAMP.topIndex) marks.push({ key: 'code', fx: 52, fz: 47, heading: Math.PI, text: code(index), size: 4.6 })
  return { hanging, marks }
}

/* ------------------------------------------------------------------ */
/* Doors                                                                */
/* ------------------------------------------------------------------ */

export interface DoorPlate {
  unitId: string
  code: string
  areaSqft: number
  /** Flat above the door. */
  at: [number, number]
  turn: number
  /** Standing out into the passage, to be read while passing. */
  blade: [number, number]
  bladeW: number
}

const plates = new Map<number, DoorPlate[]>()

/** One plate per unit, by its own door. */
export function doorPlates(index: number): DoorPlate[] {
  const hit = plates.get(index)
  if (hit) return hit
  const bays = layoutBays(STACK[index].floor, INITIAL_UNITS)
  const inner = Math.max(24, ...bays.filter((bay) => bay.side === -1 && bay.rect.z0 > 80).map((bay) => bay.rect.x1))
  const bladeW = inner < 25 ? 1.25 : 0.72
  const out = bays.map((bay): DoorPlate => {
    const { unit, rect, side } = bay
    const base = { unitId: unit.id, code: unit.code, areaSqft: unit.areaSqft, bladeW }
    const [a, b] = unitDoor(bay, index)
    const mid = (a + b) / 2
    if (rect.x1 - rect.x0 > 90) return { ...base, at: [wx(47), wz(rect.z0 - 0.5)], turn: Math.PI, blade: [wx(b + 2), wz(rect.z0 - 1.6)] }
    if (index === 0 && side === -1 && rect.x1 > 50) return { ...base, at: [wx(47), wz(rect.z1 + 0.5)], turn: 0, blade: [wx(52), wz(rect.z1 + 1.6)] }
    const face = side === -1 ? rect.x1 : rect.x0
    return {
      ...base,
      at: [wx(face - side * 0.55), wz(mid)],
      turn: (-side * Math.PI) / 2,
      blade: [wx(face - side * 0.5) - side * (bladeW / 2), wz(b + 0.8)],
    }
  })
  plates.set(index, out)
  return out
}

/** The unit somebody is in, or whose door they are passing. */
export function unitNear(index: number, x: number, z: number): UnitBay | null {
  const fx = sheetX(x)
  const fz = sheetZ(z)
  let best: UnitBay | null = null
  let bestD = 11
  for (const bay of layoutBays(STACK[index].floor, INITIAL_UNITS)) {
    const r = bay.rect
    const d = Math.hypot(Math.max(r.x0 - fx, 0, fx - r.x1), Math.max(r.z0 - fz, 0, fz - r.z1))
    if (d < bestD) {
      best = bay
      bestD = d
    }
  }
  return best
}

/** Tags for a floor opened from outside: where to find the lifts and the ramp. */
export function floorPoints(index: number): Array<{ key: string; label: string; note?: string; x: number; z: number }> {
  const out: Array<{ key: string; label: string; note?: string; x: number; z: number }> = [
    { key: 'lifts', label: 'Lifts & stairs', x: wx(12), z: wz(195) },
    { key: 'stair', label: 'Stairs', x: wx(82), z: wz(79) },
  ]
  if (goesUp(index)) out.push({ key: 'up', label: '↑ Ramp up', note: `to ${code(index + 1)}`, x: wx(RAMP_MOUTH.x), z: wz(RAMP_MOUTH.up) })
  if (goesDown(index)) out.push({ key: 'down', label: '↓ Ramp down', note: `to ${code(index - 1)}`, x: wx(RAMP_MOUTH.x), z: wz(RAMP_MOUTH.down) })
  if (index === STREET_INDEX) out.push({ key: 'in', label: 'Cars in', note: 'from Main Boulevard', x: wx(63), z: FRONT_FACE })
  if (index === 0) out.push({ key: 'out', label: 'Cars out', note: 'to Main Boulevard', x: wx(31), z: FRONT_FACE })
  return out
}
