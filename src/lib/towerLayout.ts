import type { Floor, Unit } from '../data/project'
import { FLOORS } from '../data/project'

/**
 * The tower's plate arithmetic — everything about where a level and a unit sit
 * in world space, free of three.js.
 *
 * The 3D tower, the X-ray line view, the massing note and the camera's
 * zoom-to-unit all lay units out with the same function, so a tap on a bay in
 * any view lands on the same shop the right rail describes.
 *
 * Units are metres in the site frame: x along the boulevard, z into the plot,
 * y up.
 */

export const FT = 0.3048
/**
 * The sanctioned hall is 94′ deep and 256′ along the boulevard, so the long
 * frontage faces Main Boulevard. Units sit in two 43′ banks either side of the
 * 8′ central passage (43 + 8 + 43 = 94), stacked along the 256′ frontage.
 */
export const TOWER_WIDTH = 256 * FT // 78.03 m along the boulevard
export const TOWER_DEPTH = 94 * FT // 28.65 m into the plot
export const HALF_W = TOWER_WIDTH / 2
export const HALF_D = TOWER_DEPTH / 2
export const PASSAGE_W = 8 * FT
export const BANK_DEPTH = (TOWER_DEPTH - PASSAGE_W) / 2
/** Boulevard face of the envelope: the plane every front elevation detail sits on. */
export const FRONT_FACE = HALF_D

export interface StackItem {
  floor: Floor
  index: number
  y: number
  centerY: number
  h: number
}

export const STACK: StackItem[] = (() => {
  let cursor = 0
  return FLOORS.map((floor, index) => {
    const item: StackItem = {
      floor,
      index,
      y: cursor,
      centerY: cursor + floor.height / 2,
      h: floor.height,
    }
    cursor += floor.height
    return item
  })
})()

export const BUILDING_HEIGHT = STACK[STACK.length - 1].y + STACK[STACK.length - 1].h

export function stackItemFor(floorId: string | null): StackItem | undefined {
  if (!floorId) return undefined
  return STACK.find((item) => item.floor.id === floorId)
}

/** Centre of a level in world space, used by the right-rail focus and the label. */
export function levelCenterY(floorId: string | null): number | null {
  const item = stackItemFor(floorId)
  return item ? item.centerY : null
}

/* ------------------------------------------------------------------ */
/* Unit bays: true-scale layout of the drawings                         */
/* ------------------------------------------------------------------ */

export interface UnitBay {
  unit: Unit
  /** +1 = boulevard bank, -1 = rear bank. */
  side: 1 | -1
  /** Position and size in world metres, relative to the level's base. */
  x: number
  z: number
  width: number
  depth: number
  /** Fraction along the frontage, used for lighting variety. */
  t: number
}

/**
 * Lay the transcribed units onto the 94′ × 256′ plate. Units are split into the
 * boulevard and rear banks, sorted by the position their label occupies on the
 * sheet, then spread along the 256′ frontage in proportion to the width written
 * on the drawing (43′ modules on residence floors, 24′/36′ shop bays).
 */
export function layoutBays(floor: Floor, units: Record<string, Unit>): UnitBay[] {
  const list = floor.unitIds.map((id) => units[id]).filter(Boolean)
  if (list.length === 0) return []

  const banks: Record<'1' | '-1', Unit[]> = { '1': [], '-1': [] }
  for (const unit of list) {
    // Level 01 shops wrap the plot, so split by the label's vertical position;
    // every other level splits by the label's left/right half of the sheet.
    const key = floor.level === '01' ? ((unit.py ?? 50) > 50 ? '1' : '-1') : (unit.px ?? 50) > 50 ? '1' : '-1'
    banks[key].push(unit)
  }

  const bays: UnitBay[] = []
  for (const key of ['1', '-1'] as const) {
    const side = Number(key) as 1 | -1
    const bank = banks[key].slice().sort((a, b) => (b.px ?? 0) - (a.px ?? 0))
    const totalWidth = bank.reduce((sum, unit) => sum + bayWidthFt(unit), 0) || 1
    const scale = (TOWER_WIDTH / FT) / totalWidth
    let cursor = -HALF_W
    for (const unit of bank) {
      const width = bayWidthFt(unit) * scale * FT
      bays.push({
        unit,
        side,
        x: cursor + width / 2,
        z: side * (PASSAGE_W / 2 + BANK_DEPTH / 2),
        width: width - 0.12,
        depth: BANK_DEPTH - 0.12,
        t: (cursor + width / 2 + HALF_W) / TOWER_WIDTH,
      })
      cursor += width
    }
  }
  return bays
}

/** Frontage in feet from the drawing, falling back to area ÷ depth. */
function bayWidthFt(unit: Unit): number {
  const match = /^(\d+(?:\.\d+)?)/.exec((unit.dim ?? '').trim())
  if (match) {
    const value = Number(match[1])
    if (Number.isFinite(value) && value > 4) return value
  }
  return Math.max(18, unit.areaSqft / 30)
}

/** World-space centre of a unit's bay, for the camera's zoom-to-unit goal. */
export function unitWorldCenter(
  unitId: string,
  units: Record<string, Unit>,
): { x: number; y: number; z: number; floorId: string; width: number; depth: number; height: number } | null {
  const unit = units[unitId]
  if (!unit) return null
  const item = stackItemFor(unit.floorId)
  if (!item) return null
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
  }
}
