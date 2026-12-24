import type { Floor, Unit } from '../data/project'
import { FLOORS } from '../data/project'

/**
 * The tower's plate arithmetic: where every level, unit, void, stair, lift and
 * ramp sits. Free of three.js, and the one source the 3D model, the X-ray, the
 * camera, the massing drawing and the walk/drive rules all read.
 *
 * ── Which way round the building stands ─────────────────────────────────────
 * The sanctioned hall is 94′ × 256′. The Level 02 sheet writes "FRONT SET BACK
 * 30′-0″" under the 94′ edge and draws 13′ passages down both long sides, and
 * the developer's renders show the same thing: the NARROW 94′ side faces Main
 * Boulevard and the hall runs 256′ back into the plot.
 *
 * ── Which level is the street ───────────────────────────────────────────────
 * Sheet 02 carries the front setback, the entry steps and the way in from the
 * road; sheet 01 is enclosed by perimeter walls and reached by a ramp. The
 * catalogue also calls the stack "LG + 6". Site photos of 24 December 2026 show
 * the same: a lower ground reached by a ramp down, and a ground floor standing
 * well above the pavement, reached by a ramp up. So sheet Level 01 is the lower
 * ground and sheet Level 02 the ground floor. Level numbers are always the
 * sheet's own.
 *
 * Two frames are used. SHEET frame, in feet: `fx` 0–94 from the left edge of
 * the drawing, `fz` 0–256 from its top (the rear of the plot) down to the
 * boulevard. WORLD frame, in metres: x along the boulevard, +z towards the
 * road, y up, y = 0 at the road.
 */

export const FT = 0.3048
export const PLATE_W = 94
export const PLATE_D = 256

export const TOWER_WIDTH = PLATE_W * FT // 28.65 m along the boulevard
export const TOWER_DEPTH = PLATE_D * FT // 78.03 m into the plot
export const HALF_W = TOWER_WIDTH / 2
export const HALF_D = TOWER_DEPTH / 2
/** Boulevard face of the tower. */
export const FRONT_FACE = 14.33
export const REAR_FACE = FRONT_FACE - TOWER_DEPTH
/** Centre of the plate in world z; the plate is not centred on the origin. */
export const TOWER_Z = (FRONT_FACE + REAR_FACE) / 2

export const wx = (fx: number): number => (fx - PLATE_W / 2) * FT
export const wz = (fz: number): number => FRONT_FACE - (PLATE_D - fz) * FT
export const sheetX = (x: number): number => x / FT + PLATE_W / 2
export const sheetZ = (z: number): number => (z - FRONT_FACE) / FT + PLATE_D

/** A rectangle on the sheet, in feet. */
export interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}

export const inRect = (r: Rect, fx: number, fz: number): boolean =>
  fx >= r.x0 && fx <= r.x1 && fz >= r.z0 && fz <= r.z1

/* ------------------------------------------------------------------ */
/* Stack                                                                */
/* ------------------------------------------------------------------ */

export interface StackItem {
  floor: Floor
  index: number
  y: number
  centerY: number
  h: number
}

/** Index of the level that meets the street (sheet Level 02). */
export const STREET_INDEX = 1
/**
 * The ground floor stands this far above the road. Sheet 01 writes 1:5 on the
 * basement ramp, which runs about 39′ (so its floor is 2.4 m down); the ramp up
 * on sheet 02 runs 28′, which at the same slope is 1.7 m. To be checked on site.
 */
export const STREET_FLOOR_Y = 1.7

export const STACK: StackItem[] = (() => {
  const below = FLOORS.slice(0, STREET_INDEX).reduce((sum, floor) => sum + floor.height, 0)
  let cursor = STREET_FLOOR_Y - below
  return FLOORS.map((floor, index) => {
    const item: StackItem = { floor, index, y: cursor, centerY: cursor + floor.height / 2, h: floor.height }
    cursor += floor.height
    return item
  })
})()

export const ROOF_INDEX = STACK.length - 1
/** Height of the roof slab above the road. */
export const ROOF_Y = STACK[ROOF_INDEX].y
export const BUILDING_HEIGHT = ROOF_Y + STACK[ROOF_INDEX].h

export function stackItemFor(floorId: string | null): StackItem | undefined {
  if (!floorId) return undefined
  return STACK.find((item) => item.floor.id === floorId)
}

export function levelCenterY(floorId: string | null): number | null {
  return stackItemFor(floorId)?.centerY ?? null
}

/** The level whose floor is at or just below `y`. */
export function levelIndexAt(y: number, tolerance = 0.6): number {
  let found = 0
  for (const item of STACK) if (item.y <= y + tolerance) found = item.index
  return found
}

/* ------------------------------------------------------------------ */
/* Cores: lifts, stairs, ramp                                            */
/* ------------------------------------------------------------------ */

export interface LiftDef {
  id: string
  name: string
  shaft: Rect
  /** Which side the doors are on: towards the boulevard, or towards ±x. */
  door: '+z' | '+x' | '-x'
  /** Level indices served. */
  stops: number[]
  /** Set for a lift that belongs to one two-storey shop. */
  shop?: string
}

const ALL_STOPS = STACK.map((item) => item.index)

/** Three passenger lifts on the left side, opening onto the lift lobby. */
const PASSENGER_LIFTS: LiftDef[] = [0, 1, 2].map((i) => ({
  id: `lift-${i + 1}`,
  name: `Passenger lift ${i + 1}`,
  shaft: { x0: 0.8 + i * 7.6, x1: 8 + i * 7.6, z0: 182, z1: 190.9 },
  door: '+z',
  stops: ALL_STOPS,
}))

/**
 * Two-storey shops. The renders show the two boulevard corners glazed over two
 * floors with a stair inside, and the drawings put a unit of matching depth
 * above each corner. The pairing itself is illustrative until the developer
 * confirms which shops are sold together.
 */
export interface ShopPair {
  id: string
  side: 1 | -1
  lowerIndex: number
  lower: string
  upper: string
  lowerCode: string
  upperCode: string
  /** Straight stair along the outer glass; climbs from z1 towards z0. */
  stair: Rect
  lift: LiftDef
}

const mirror = (r: Rect, side: 1 | -1): Rect =>
  side === -1 ? r : { x0: PLATE_W - r.x1, x1: PLATE_W - r.x0, z0: r.z0, z1: r.z1 }

export const SHOP_PAIRS: ShopPair[] = (
  [
    { side: -1, lowerCode: '57', upperCode: '88' },
    { side: 1, lowerCode: '36', upperCode: '67' },
  ] as const
).map(({ side, lowerCode, upperCode }) => ({
  id: `pair-${lowerCode}`,
  side,
  lowerIndex: STREET_INDEX,
  lower: `l02-${lowerCode}`,
  upper: `l03-${upperCode}`,
  lowerCode,
  upperCode,
  stair: mirror({ x0: 1.4, x1: 6, z0: 219, z1: 241 }, side),
  lift: {
    id: `shop-lift-${lowerCode}`,
    name: `Private lift · shops ${lowerCode} + ${upperCode}`,
    shaft: mirror({ x0: 1.4, x1: 7.4, z0: 205.5, z1: 212.5 }, side),
    door: side === -1 ? '+x' : '-x',
    stops: [STREET_INDEX, STREET_INDEX + 1],
    shop: `l02-${lowerCode}`,
  },
}))

export const LIFTS: LiftDef[] = [...PASSENGER_LIFTS, ...SHOP_PAIRS.map((pair) => pair.lift)]

export function pairForUnit(unitId: string | null | undefined): ShopPair | undefined {
  if (!unitId) return undefined
  return SHOP_PAIRS.find((pair) => pair.lower === unitId || pair.upper === unitId)
}

/** Dog-leg stairs: up along lane A to a half landing, back along lane B. */
export interface StairDef {
  rect: Rect
  /** +1 when the open (floor) end is at x1, −1 when it is at x0. */
  open: 1 | -1
  laneA: [number, number]
  laneB: [number, number]
}

export const STAIR_LANDING = 4.6
export const STAIRS: StairDef[] = [
  { rect: { x0: 0.8, x1: 23.4, z0: 171.8, z1: 180.8 }, open: 1, laneA: [176.3, 180.8], laneB: [171.8, 176.3] },
  { rect: { x0: 70.6, x1: 93.2, z0: 74.4, z1: 83.6 }, open: -1, laneA: [79, 83.6], laneB: [74.4, 79] },
]
/** Levels a main stair rises from. */
export const STAIR_TOP_INDEX = ROOF_INDEX - 1

/** Height gained above level `h` storey at a point in a dog-leg stair. */
export function dogLegRise(stair: StairDef, fx: number, fz: number, h: number): number {
  const { rect } = stair
  const run = rect.x1 - rect.x0 - STAIR_LANDING - 1.6
  const fromOpen = stair.open === 1 ? rect.x1 - 1.6 - fx : fx - rect.x0 - 1.6
  const p = Math.max(0, Math.min(1, fromOpen / run))
  const laneA = fz >= stair.laneA[0] && fz <= stair.laneA[1]
  return laneA ? (h / 2) * p : h - (h / 2) * p
}

/**
 * The car ramp, read off the sheets: a 25′ wide two-lane U on the rear left,
 * outer radius about 31.5′. A car enters at the front mouth marked RAMP UP,
 * runs round the U and comes out of the rear mouth one level higher.
 */
export const RAMP = {
  /** Plan rectangle left open through the slabs. */
  hole: { x0: 0.4, x1: 38, z0: 6.3, z1: 88.6 } as Rect,
  core: { x0: 25.6, x1: 38, z0: 31.7, z1: 63 } as Rect,
  front: { x: 32, z: 57 },
  rear: { x: 32, z: 37.8 },
  inner: 6.5,
  outer: 31.5,
  mid: 18.9,
  lead: 6,
  /** Last level a car can climb to (sheets 14–17 still draw RAMP DN). */
  topIndex: 16,
} as const

const ARC = (Math.PI / 2) * RAMP.mid
const STRAIGHT = RAMP.front.z - RAMP.rear.z
export const RAMP_LENGTH_FT = RAMP.lead * 2 + ARC * 2 + STRAIGHT

/** Position along the ramp (0 at the front mouth, 1 at the rear) and radius. */
export function rampParam(fx: number, fz: number): { t: number; r: number } | null {
  if (!inRect(RAMP.hole, fx, fz)) return null
  let s: number
  let r: number
  if (fz >= RAMP.front.z) {
    if (fx >= RAMP.front.x) {
      s = RAMP.lead - (fx - RAMP.front.x)
      r = fz - RAMP.front.z
    } else {
      const dx = RAMP.front.x - fx
      const dz = fz - RAMP.front.z
      s = RAMP.lead + Math.atan2(dx, dz) * RAMP.mid
      r = Math.hypot(dx, dz)
    }
  } else if (fz > RAMP.rear.z) {
    s = RAMP.lead + ARC + (RAMP.front.z - fz)
    r = RAMP.front.x - fx
  } else if (fx < RAMP.rear.x) {
    const dx = RAMP.rear.x - fx
    const dz = RAMP.rear.z - fz
    s = RAMP.lead + ARC + STRAIGHT + Math.atan2(dz, dx) * RAMP.mid
    r = Math.hypot(dx, dz)
  } else {
    s = RAMP.lead + ARC * 2 + STRAIGHT + (fx - RAMP.rear.x)
    r = RAMP.rear.z - fz
  }
  return { t: Math.max(0, Math.min(1, s / RAMP_LENGTH_FT)), r }
}

/** The inverse: a sheet point at arc fraction `t` and radius `r`. */
export function rampPoint(t: number, r: number = RAMP.mid): { fx: number; fz: number } {
  let s = t * RAMP_LENGTH_FT
  if (s <= RAMP.lead) return { fx: RAMP.front.x + RAMP.lead - s, fz: RAMP.front.z + r }
  s -= RAMP.lead
  if (s <= ARC) {
    const a = s / RAMP.mid
    return { fx: RAMP.front.x - Math.sin(a) * r, fz: RAMP.front.z + Math.cos(a) * r }
  }
  s -= ARC
  if (s <= STRAIGHT) return { fx: RAMP.front.x - r, fz: RAMP.front.z - s }
  s -= STRAIGHT
  if (s <= ARC) {
    const a = s / RAMP.mid
    return { fx: RAMP.rear.x - Math.cos(a) * r, fz: RAMP.rear.z - Math.sin(a) * r }
  }
  s -= ARC
  return { fx: RAMP.rear.x + s, fz: RAMP.rear.z - r }
}

/** Average ramp grade for a storey of height `h`, in percent. */
export const rampGrade = (h: number): number => (h / (RAMP_LENGTH_FT * FT)) * 100

/* ------------------------------------------------------------------ */
/* Voids                                                                */
/* ------------------------------------------------------------------ */

/** The entrance well in the ground floor: ramps and steps stand in it (`entrance.ts`). */
export const ENTRY_VOID: Rect = { x0: 24, x1: 70, z0: 228, z1: 256 }

/** Open-to-sky slot behind the middle of the boulevard front. */
export const FRONT_VOID: Rect = { x0: 34, x1: 60, z0: 230, z1: 256 }
export const hasFrontVoid = (index: number): boolean => (index >= 2 && index <= 5) || (index >= 9 && index <= 22)

/** 12′ voids between the two 5′ passages on Levels 03 and 05, with glass bridges. */
export const hasCentralVoid = (index: number): boolean => index === 2 || index === 4
export const CENTRAL_VOIDS: Rect[] = [104, 133, 162, 191].map((z0) => ({ x0: 41, x1: 53, z0, z1: z0 + 24 }))

/** Everything cut through the slab of a level. */
export function slabHoles(index: number): Rect[] {
  const holes: Rect[] = []
  if (index === 0) return holes
  if (index <= RAMP.topIndex) holes.push(RAMP.hole)
  for (const lift of PASSENGER_LIFTS) holes.push(lift.shaft)
  if (index <= ROOF_INDEX) for (const stair of STAIRS) holes.push(stair.rect)
  if (index === STREET_INDEX) holes.push(ENTRY_VOID)
  if (hasFrontVoid(index)) holes.push(FRONT_VOID)
  if (hasCentralVoid(index)) holes.push(...CENTRAL_VOIDS)
  if (index === STREET_INDEX + 1) for (const pair of SHOP_PAIRS) holes.push(pair.stair, pair.lift.shaft)
  return holes
}

/** Split a rectangle into the pieces left after cutting holes out of it. */
export function subtractRects(area: Rect, holes: Rect[]): Rect[] {
  const live = holes.filter((h) => h.x1 > area.x0 && h.x0 < area.x1 && h.z1 > area.z0 && h.z0 < area.z1)
  if (live.length === 0) return [area]
  const cuts = [area.z0, area.z1]
  for (const h of live) cuts.push(Math.max(area.z0, h.z0), Math.min(area.z1, h.z1))
  const zs = [...new Set(cuts)].sort((a, b) => a - b)
  const out: Rect[] = []
  for (let i = 0; i < zs.length - 1; i += 1) {
    const z0 = zs[i]
    const z1 = zs[i + 1]
    if (z1 - z0 < 1e-3) continue
    const mid = (z0 + z1) / 2
    let cursor = area.x0
    for (const h of live.filter((c) => c.z0 <= mid && c.z1 >= mid).sort((a, b) => a.x0 - b.x0)) {
      if (h.x0 > cursor + 1e-3) out.push({ x0: cursor, x1: h.x0, z0, z1 })
      cursor = Math.max(cursor, h.x1)
    }
    if (cursor < area.x1 - 1e-3) out.push({ x0: cursor, x1: area.x1, z0, z1 })
  }
  return out
}

/* ------------------------------------------------------------------ */
/* Unit bays                                                            */
/* ------------------------------------------------------------------ */

export interface UnitBay {
  unit: Unit
  /** −1 = left side of the sheet (−x), +1 = right side. */
  side: 1 | -1
  /** World centre and size: `width` along x, `depth` along z. */
  x: number
  z: number
  width: number
  depth: number
  /** The same unit on the sheet, in feet. */
  rect: Rect
}

/** Lobby, lifts and stair take the left side between these lines. */
export const LEFT_CORE: [number, number] = [171, 199.3]
/** The second stair takes the right side between these lines. */
export const RIGHT_CORE: [number, number] = [73.7, 84.3]
/** On ramp levels nothing on the left runs behind this line. */
export const RAMP_LINE = 89.4

/** `43′-0″ × 28′-3″` → [43, 28.25]. */
export function parseDim(dim: string | undefined): [number, number] | null {
  const parts = (dim ?? '').split('×')
  if (parts.length !== 2) return null
  const read = (text: string): number => {
    const m = /(\d+(?:\.\d+)?)′(?:-(\d+(?:\.\d+)?)″)?/.exec(text)
    return m ? Number(m[1]) + Number(m[2] ?? 0) / 12 : NaN
  }
  const w = read(parts[0])
  const d = read(parts[1])
  return Number.isFinite(w) && Number.isFinite(d) ? [w, d] : null
}

const layoutCache = new Map<string, Array<{ id: string; side: 1 | -1; rect: Rect }>>()

/**
 * Lay the transcribed units onto the plate: each side of the central passage is
 * stacked from the boulevard backwards in the order of the labels on the sheet,
 * at the frontage and depth written on the drawing, stepping over the lift and
 * stair cores.
 */
function layoutRects(floor: Floor, units: Record<string, Unit>) {
  const hit = layoutCache.get(floor.id)
  if (hit) return hit
  const index = FLOORS.indexOf(floor)
  const out: Array<{ id: string; side: 1 | -1; rect: Rect }> = []
  const list = floor.unitIds.map((id) => units[id]).filter(Boolean)

  // A unit as wide as the hall takes the whole boulevard front.
  let start = PLATE_D
  const full = list.find((unit) => (parseDim(unit.dim)?.[0] ?? 0) >= PLATE_W - 1)
  if (full) {
    const depth = parseDim(full.dim)![1]
    out.push({ id: full.id, side: 1, rect: { x0: 0, x1: PLATE_W, z0: PLATE_D - depth, z1: PLATE_D } })
    start = PLATE_D - depth
  }

  for (const side of [-1, 1] as const) {
    const core = side === -1 ? LEFT_CORE : RIGHT_CORE
    const floorLine = side === -1 && index >= 1 && index <= RAMP.topIndex ? RAMP_LINE : 0
    let cursor = start
    const bank = list
      .filter((unit) => unit !== full && ((unit.px ?? 50) > 50 ? 1 : -1) === side)
      .sort((a, b) => (b.py ?? 0) - (a.py ?? 0))
    for (const unit of bank) {
      const [w, d] = parseDim(unit.dim) ?? [30, unit.areaSqft / 30]
      // Step over the core once the stack has reached it.
      if (cursor > core[0] && cursor - core[1] < 6) cursor = core[0]
      if (index === 0 && side === -1 && w > 50) {
        // Level 01 unit 14 spans the rear, under the upper half of the ramp.
        out.push({ id: unit.id, side, rect: { x0: 0, x1: w, z0: 0, z1: 31 } })
        continue
      }
      const limit = cursor > core[1] ? core[1] : floorLine
      const z1 = cursor
      const z0 = Math.max(index === 0 && side === -1 ? Math.max(limit, RAMP_LINE) : limit, cursor - d)
      out.push({
        id: unit.id,
        side,
        rect: side === -1 ? { x0: 0, x1: w, z0, z1 } : { x0: PLATE_W - w, x1: PLATE_W, z0, z1 },
      })
      cursor = z0
    }
  }
  layoutCache.set(floor.id, out)
  return out
}

export function layoutBays(floor: Floor, units: Record<string, Unit>): UnitBay[] {
  return layoutRects(floor, units)
    .filter((entry) => units[entry.id])
    .map(({ id, side, rect }) => ({
      unit: units[id],
      side,
      rect,
      x: wx((rect.x0 + rect.x1) / 2),
      z: wz((rect.z0 + rect.z1) / 2),
      width: (rect.x1 - rect.x0) * FT,
      depth: (rect.z1 - rect.z0) * FT,
    }))
}

/** A unit's floor with the front void cut out of it (the corner units are L-shaped). */
export function unitParts(rect: Rect, index: number): Rect[] {
  return subtractRects(rect, hasFrontVoid(index) ? [FRONT_VOID] : [])
}

/** World-space centre of a unit's bay, for the camera's zoom-to-unit goal. */
export function unitWorldCenter(
  unitId: string,
  units: Record<string, Unit>,
): { x: number; y: number; z: number; floorId: string; width: number; depth: number; height: number; side: 1 | -1 } | null {
  const unit = units[unitId]
  const item = unit ? stackItemFor(unit.floorId) : undefined
  if (!unit || !item) return null
  const bay = layoutBays(item.floor, units).find((entry) => entry.unit.id === unitId)
  if (!bay) return null
  return {
    x: bay.x,
    y: item.centerY,
    z: bay.z,
    floorId: item.floor.id,
    width: bay.width,
    depth: bay.depth,
    height: item.h,
    side: bay.side,
  }
}
