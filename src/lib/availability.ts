import { FLOORS, STATUS_META, ZONES, type Floor, type Unit, type ZoneId } from '../data/project'

/**
 * Availability arithmetic shared by the 3D reveal, the availability board and
 * Nexora's answers.
 *
 * "Shops left" has one definition everywhere: a unit is counted only if it is
 * still `available`, and in the public view only if its status is cleared for
 * publication. Hidden units are reported separately as "on request" rather than
 * being silently dropped — that number is what a sales head needs to chase.
 */

export interface FloorAvailability {
  floor: Floor
  /** Saleable units drawn on the level. */
  total: number
  available: number
  reserved: number
  sold: number
  /** Units whose real status is not published (public view only). */
  hidden: number
  /** Planned area of the level's saleable units. */
  area: number
  /** Cheapest available unit on the level, indicative. */
  fromPricePkr?: number
}

export interface AvailabilityTotals {
  floors: FloorAvailability[]
  total: number
  available: number
  reserved: number
  sold: number
  hidden: number
  area: number
  fromPricePkr?: number
}

const EMPTY: Omit<FloorAvailability, 'floor'> = {
  total: 0,
  available: 0,
  reserved: 0,
  sold: 0,
  hidden: 0,
  area: 0,
  fromPricePkr: undefined,
}

/** Availability for one level, honouring the public/team visibility rule. */
export function floorAvailability(
  floor: Floor,
  units: Record<string, Unit>,
  teamMode: boolean,
): FloorAvailability {
  const list = floor.unitIds.map((id) => units[id]).filter(Boolean)
  if (list.length === 0) return { floor, ...EMPTY }

  let available = 0
  let reserved = 0
  let sold = 0
  let hidden = 0
  let area = 0
  let fromPricePkr: number | undefined

  for (const unit of list) {
    const visible = teamMode || unit.publicVisible
    if (!visible) {
      hidden += 1
      continue
    }
    area += unit.areaSqft
    if (unit.status === 'available') {
      available += 1
      if (typeof unit.pricePkr === 'number' && unit.pricePkr > 0) {
        fromPricePkr = fromPricePkr === undefined ? unit.pricePkr : Math.min(fromPricePkr, unit.pricePkr)
      }
    } else if (unit.status === 'reserved') reserved += 1
    else sold += 1
  }

  return { floor, total: list.length, available, reserved, sold, hidden, area, fromPricePkr }
}

/** Availability for a zone (shops, residences, parking) at the current visibility. */
export function zoneAvailability(
  zone: ZoneId,
  units: Record<string, Unit>,
  teamMode: boolean,
): AvailabilityTotals {
  const floors = FLOORS.filter((floor) => floor.zone === zone).map((floor) =>
    floorAvailability(floor, units, teamMode),
  )
  return sumFloors(floors)
}

export function allAvailability(
  units: Record<string, Unit>,
  teamMode: boolean,
): AvailabilityTotals {
  return sumFloors(FLOORS.map((floor) => floorAvailability(floor, units, teamMode)))
}

function sumFloors(floors: FloorAvailability[]): AvailabilityTotals {
  let fromPricePkr: number | undefined
  const totals = floors.reduce(
    (acc, item) => {
      acc.total += item.total
      acc.available += item.available
      acc.reserved += item.reserved
      acc.sold += item.sold
      acc.hidden += item.hidden
      acc.area += item.area
      if (item.fromPricePkr !== undefined) {
        fromPricePkr = fromPricePkr === undefined ? item.fromPricePkr : Math.min(fromPricePkr, item.fromPricePkr)
      }
      return acc
    },
    { total: 0, available: 0, reserved: 0, sold: 0, hidden: 0, area: 0 },
  )
  return { floors, ...totals, fromPricePkr }
}

/** Levels that still have at least one unit available, best-stocked first. */
export function bestFloors(totals: AvailabilityTotals): FloorAvailability[] {
  return totals.floors
    .filter((item) => item.available > 0)
    .sort((a, b) => b.available - a.available || a.floor.id.localeCompare(b.floor.id))
}

export function cheapestAvailable(
  units: Record<string, Unit>,
  teamMode: boolean,
): Unit | undefined {
  return Object.values(units)
    .filter((unit) => unit.status === 'available' && (teamMode || unit.publicVisible))
    .sort((a, b) => a.areaSqft - b.areaSqft || a.code.localeCompare(b.code))[0]
}

function crore(value?: number): string {
  if (!value) return 'on request'
  if (value >= 10000000) return `PKR ${(value / 10000000).toFixed(2)} crore`
  if (value >= 100000) return `PKR ${(value / 100000).toFixed(1)} lakh`
  return `PKR ${value.toLocaleString('en-PK')}`
}

/**
 * Plain-language availability summary used by Nexora's local grounded mode.
 * Deliberately tabular so "how many shops are left and on which floor" is
 * answered with real counts instead of a paragraph of project prose.
 */
export function describeZone(
  zone: ZoneId,
  units: Record<string, Unit>,
  teamMode: boolean,
): string {
  const totals = zoneAvailability(zone, units, teamMode)
  const label = ZONES[zone].label.toLowerCase()
  if (totals.total === 0) {
    return `No saleable ${label} are recorded on the sanctioned drawings for this zone.`
  }
  const coverage = teamMode
    ? `${totals.available} of ${totals.total} drawn units are still available.`
    : `${totals.available} of ${totals.total} drawn units are shown as available.` +
      (totals.hidden > 0
        ? ` ${totals.hidden} more ${totals.hidden === 1 ? 'is' : 'are'} withheld — “status on request”.`
        : '')

  const rows = totals.floors
    .filter((item) => item.total > 0)
    .map(
      (item) =>
        `- ${item.floor.code} · ${item.floor.name}: ${item.available} available${
          teamMode ? ` · ${item.reserved} reserved · ${item.sold} sold` : item.hidden > 0 ? ` · ${item.hidden} on request` : ''
        }`,
    )

  const lead = bestFloors(totals)
    .slice(0, 3)
    .map((item) => `${item.floor.code} (${item.available})`)
    .join(', ')
  const best = lead
    ? `\nMost choice right now: ${lead}.`
    : '\nNothing is marked available — the developer is between releases.'

  const price = totals.fromPricePkr
    ? `\nIndicative entry on these levels: ${crore(totals.fromPricePkr)} (benchmark rate, not a developer price).`
    : ''

  const housing = zone === 'parking' ? '\nParking decks carry no saleable unit inventory; bays are allocated on request.' : ''

  return `${coverage}\n${rows.join('\n')}${best}${price}${housing}`
}

/** Compact one-line summary for the HUD. */
export function availabilityHeadline(zone: ZoneId, units: Record<string, Unit>, teamMode: boolean): string {
  const totals = zoneAvailability(zone, units, teamMode)
  const noun = zone === 'shop' ? 'shops' : zone === 'residence' ? 'residences' : ZONES[zone].label.toLowerCase()
  const hidden = !teamMode && totals.hidden > 0 ? ` · ${totals.hidden} on request` : ''
  return `${totals.available} of ${totals.total} ${noun} available${hidden}`
}

export function statusBreakdown(totals: AvailabilityTotals): Array<{ label: string; value: number; color: string }> {
  return [
    { label: STATUS_META.available.label, value: totals.available, color: STATUS_META.available.color },
    { label: STATUS_META.reserved.label, value: totals.reserved, color: STATUS_META.reserved.color },
    { label: STATUS_META.sold.label, value: totals.sold, color: STATUS_META.sold.color },
  ]
}

/** Colour and wording for one unit. Hidden units only ever read "On request". */
export const UNIT_TONES = {
  available: { color: '#f2b84b', opacity: 0.3, label: 'Available' },
  reserved: { color: '#5fa8d8', opacity: 0.22, label: 'Reserved' },
  sold: { color: '#8a9299', opacity: 0.2, label: 'Sold' },
  hidden: { color: '#c9d0d4', opacity: 0.12, label: 'On request' },
} as const

export function unitTone(unit: Unit, teamMode: boolean) {
  if (!teamMode && !unit.publicVisible) return UNIT_TONES.hidden
  return UNIT_TONES[unit.status === 'available' ? 'available' : unit.status === 'reserved' ? 'reserved' : 'sold']
}
