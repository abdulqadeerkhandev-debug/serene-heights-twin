import type { Floor, FloorStatus, Unit } from '../data/project'

export const FLOOR_STATUS_LABEL: Record<FloorStatus, string> = {
  completed: 'Completed',
  construction: 'Under construction',
  planned: 'Planned',
}

export interface FloorSummary {
  total: number
  available: number
  /** Units whose real status is hidden from public view. */
  hidden: number
  fromPricePkr?: number
}

/**
 * Availability summary for a floor. In public mode only units flagged
 * `publicVisible` contribute to availability and pricing.
 */
export function summarizeFloor(
  floor: Floor,
  units: Record<string, Unit>,
  teamMode: boolean,
): FloorSummary {
  const floorUnits = floor.unitIds.map((id) => units[id]).filter(Boolean)
  const isVisible = (unit: Unit) => teamMode || unit.publicVisible
  const visibleUnits = floorUnits.filter(isVisible)
  const availableUnits = visibleUnits.filter((unit) => unit.status === 'available')
  const prices = availableUnits
    .map((unit) => unit.pricePkr)
    .filter((price): price is number => typeof price === 'number' && price > 0)

  return {
    total: floorUnits.length,
    available: availableUnits.length,
    hidden: floorUnits.length - visibleUnits.length,
    fromPricePkr: prices.length > 0 ? Math.min(...prices) : undefined,
  }
}

export function floorUnitSummary(
  floor: Floor,
  units: Record<string, Unit>,
  teamMode: boolean,
): string {
  const summary = summarizeFloor(floor, units, teamMode)
  if (summary.total === 0) {
    return floor.status === 'completed' ? 'Completed' : 'Inventory pending'
  }
  if (!teamMode) {
    return `${summary.available} available${summary.hidden > 0 ? ` · ${summary.hidden} on request` : ''}`
  }
  return `${summary.available} available · ${summary.total} units`
}

/** One-line description for levels that do not carry saleable unit inventory yet. */
export function floorFacilityNote(floor: Floor): string {
  if (floor.zone === 'roof') {
    return 'Roof garden, fitness & dining pavilion and helipad. No saleable units.'
  }
  if (floor.zone === 'parking') {
    return 'Shared parking deck with drive-through ramp. Allocation on request.'
  }
  if (floor.zone === 'coworking') {
    return 'Co-working memberships and private suites. Inventory on request.'
  }
  if (floor.zone === 'commercial') {
    return floor.id === 'lg'
      ? 'Completed commercial level. Fit-out and inventory sheet pending.'
      : 'Commercial floor. Inventory sheet pending from the developer.'
  }
  return 'Inventory pending from the developer.'
}
