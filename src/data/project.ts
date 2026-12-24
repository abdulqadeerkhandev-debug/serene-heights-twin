import { asset } from '../lib/assets'
import { PLAN_LEVELS, type PlanLevel, type PlanZone } from './plans'

/**
 * Project data.
 *
 * ── What is official ─────────────────────────────────────────────────────────
 * The building programme and unit inventory come from the supplied sanctioned
 * floor-plan package (`SH Lahore Floor Plan.pdf`, 15 sheets, levels 01–24):
 * 78 shops/showrooms on levels 01–07, an open hall on level 08, five parking
 * decks on levels 09–13, open halls on levels 14–17, and 68 units shown as
 * residences on levels 18–23, with the roof plant, tanks and 70′ × 70′ helipad
 * on level 24. Unit codes, areas and dimensions are transcribed from
 * the drawings, not invented.
 *
 * ── What is demo ─────────────────────────────────────────────────────────────
 * Availability, buyers, visibility and every price. The drawings carry no
 * prices, so each unit is benchmarked at an indicative rate and flagged
 * `indicative` in the UI. The June 2026 catalogue's 21-level programme
 * (LG+6 commercial, 5 parking, 5 office, 2 hotel, 2 penthouse) conflicts with
 * the 24-level drawing set — both are disclosed side by side rather than
 * silently reconciled.
 */

export type ZoneId = PlanZone

export type UnitStatus = 'available' | 'reserved' | 'sold'

export interface Unit {
  id: string
  code: string
  floorId: string
  floorLabel: string
  type: string
  areaSqft: number
  /** Indicative benchmark rate — the drawings carry no price. */
  rate?: number
  pricePkr?: number
  priceBasis: 'indicative' | 'on-request'
  status: UnitStatus
  publicVisible: boolean
  buyer?: string
  note?: string
  /** Set when a lower role asks an approver to publish a hidden unit status. */
  publishRequestedAt?: number
  publishRequestedBy?: string
  /** Drawing dimension text, e.g. `43′ × 28′-3″`. */
  dim?: string
  /** Hotspot on the rendered sheet, percentage of width/height. */
  px?: number
  py?: number
}

export type FloorStatus = 'completed' | 'construction' | 'planned'

export interface Floor {
  id: string
  /** Level number printed on the drawing. */
  level: string
  code: string
  name: string
  zone: ZoneId
  height: number
  status: FloorStatus
  description: string
  features: string[]
  unitIds: string[]
  /** Grayscale sheet rendered from the supplied PDF. */
  sheet?: string
}

export interface ZoneMeta {
  label: string
  short: string
  color: string
  blurb: string
}

export const ZONES: Record<ZoneId, ZoneMeta> = {
  shop: {
    label: 'Shops & showrooms',
    short: 'Levels 01–07',
    color: '#d9b36c',
    blurb:
      'Seven commercial levels — 78 sanctioned shops and showrooms from 464 to 4,772 sq ft, with a drive-in ground floor on Level 02, glass bridges and the lower ground on Level 01.',
  },
  parking: {
    label: 'Parking decks',
    short: 'Levels 09–13',
    color: '#7e9aad',
    blurb:
      'Five parking decks on the 94′ × 256′ plate, with 18′ driveways, motorcycle bays, three lifts and a two-lane ramp from the street.',
  },
  hall: {
    label: 'Open halls',
    short: 'Levels 08 · 14–17',
    color: '#9ab58a',
    blurb:
      'Five clear floors of 19,780 sq ft with no units or parking bays drawn on them. The developer has not confirmed their use to us.',
  },
  residence: {
    label: 'Residences',
    short: 'Levels 18–23',
    color: '#6fb6d6',
    blurb:
      'Six residence floors: four plates of fourteen apartments (713–2,298 sq ft) and two plates of six large residences (2,251–3,737.5 sq ft).',
  },
  roof: {
    label: 'Roof & helipad',
    short: 'Level 24',
    color: '#c7b9e8',
    blurb:
      'Roof plant and amenity deck: 70′ × 70′ helipad, four generators totalling 3,500 kW, two 15,000-gallon tanks and the open-to-sky voids carried up from the floors below.',
  },
}

export const STATUS_META: Record<
  UnitStatus,
  { label: string; color: string; soft: string }
> = {
  available: { label: 'Available', color: '#5fd3a0', soft: 'rgba(95, 211, 160, 0.14)' },
  reserved: { label: 'Reserved', color: '#e7b45b', soft: 'rgba(231, 180, 91, 0.14)' },
  sold: { label: 'Sold', color: '#e08181', soft: 'rgba(224, 129, 129, 0.14)' },
}

export const PROJECT = {
  name: 'Serene Heights',
  city: 'Lahore',
  kicker: 'Gulberg Main Boulevard · Lahore',
  tagline: 'Work. Live. Stay. Rise Above.',
  summary:
    'A mixed-use high-rise on Gulberg Main Boulevard, a short walk from Lahore’s Central Business District. The supplied sanctioned drawing set runs to 24 levels: seven commercial levels of shops and showrooms, five parking decks (Levels 09–13), five open halls, six residence floors and a roof with a helipad. The June 2026 marketing catalogue still describes a 21-level LG+6 programme with office and hotel-apartment floors, so both configurations are shown side by side until the developer confirms one in writing.',
  source: 'https://www.sereneheightslahore.com/lahore',
  deliveryTimeline:
    '48 months (official catalogue) · 36 months (website & partner listings) — to be confirmed in the sale agreement',
  snapshot: [
    { value: '24', label: 'Levels on the drawings' },
    { value: '146', label: 'Units on the drawings' },
    { value: '05', label: 'Parking decks' },
    { value: 'LG', label: 'Grey structure complete' },
  ],
  programme: [
    { label: 'Shops & showrooms', value: 'Levels 01–07 · 78 units' },
    { label: 'Open hall', value: 'Level 08 · HALL-801' },
    { label: 'Parking decks', value: 'Levels 09–13 · 5 decks' },
    { label: 'Open halls', value: 'Levels 14–17 · use to be confirmed' },
    { label: 'Residences', value: 'Levels 18–23 · 68 apartments' },
    { label: 'Roof', value: 'Level 24 · helipad, plant & tanks' },
    { label: 'Catalogue alternative', value: 'LG+6 · 5 parking · 5 office · 2 hotel · 2 penthouse' },
    { label: 'Structure', value: '94′ × 256′ hall · 43′ residence module' },
  ],
  contact: {
    corporate: '042-111-111-744',
    sales: '0304-1111106',
    apartments: '0321-4979447',
    email: 'info@sereneheightslahore.com',
    address: '5, Block E-III, Main Boulevard, Gulberg III, Lahore',
    website: 'sereneheightslahore.com',
  },
  dataNotice:
    'Unit codes, areas, dimensions and the 24-level stack are transcribed from the supplied sanctioned floor-plan package. Availability, buyers, prices and progress are demo data — the drawings carry no price list and the developer has not shared a status sheet yet. The June 2026 catalogue’s 21-level programme (LG+6 commercial, 5 parking, 5 office floors, 2 hotel-apartment floors, 2 duplex penthouses) is disclosed alongside the drawing set, and no attempt is made to hide the difference.',
}

/** Indicative benchmark rates — nothing here is a developer price. */
const RATE_SHOP = 62000
const RATE_RESIDENCE = 48000
const RATE_LARGE = 52000

function unitType(level: PlanLevel, area: number): string {
  if (level.zone === 'shop') {
    if (area >= 3000) return 'Anchor showroom'
    if (area >= 1400) return 'Showroom'
    return 'Shop'
  }
  if (area >= 3000) return 'Sky residence'
  if (area >= 2000) return 'Large residence'
  if (area >= 1200) return '3-bed residence'
  return '2-bed residence'
}

const unitMap: Record<string, Unit> = {}
const floors: Floor[] = []

/**
 * Deterministic demo availability pattern. Real statuses are unknown, so each
 * unit gets a stable pseudo-status from its own code — refreshing the page never
 * reshuffles the board, and the team can override anything from the workspace.
 */
function demoStatus(seed: string): UnitStatus {
  let hash = 7
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 9973
  const roll = hash % 100
  if (roll < 54) return 'available'
  if (roll < 78) return 'reserved'
  return 'sold'
}

for (const level of PLAN_LEVELS) {
  const id = `l${level.level}`
  const unitIds: string[] = []

  for (const planUnit of level.units) {
    const unitId = `${id}-${planUnit.code}`
    const rate =
      level.zone === 'residence'
        ? planUnit.area >= 2000
          ? RATE_LARGE
          : RATE_RESIDENCE
        : RATE_SHOP
    const status = demoStatus(unitId)
    unitMap[unitId] = {
      id: unitId,
      code: planUnit.code,
      floorId: id,
      floorLabel: `L${level.level}`,
      type: unitType(level, planUnit.area),
      areaSqft: planUnit.area,
      rate,
      pricePkr: Math.round(planUnit.area * rate),
      priceBasis: 'indicative',
      status,
      // One hidden status seeds the approval workflow (Director+ can publish).
      publicVisible: !(unitId === 'l20-1904'),
      buyer: status === 'sold' ? 'Demo owner' : status === 'reserved' ? 'Demo hold' : undefined,
      note:
        unitId === 'l20-1904'
          ? 'Status hidden from public view — awaiting Director approval to publish.'
          : undefined,
      dim: planUnit.dim,
      px: planUnit.px,
      py: planUnit.py,
    }
    unitIds.push(unitId)
  }

  floors.push({
    id,
    level: level.level,
    code: `L${level.level}`,
    name: level.name,
    zone: level.zone,
    height: level.height,
    status: level.status,
    description: level.description,
    features: level.features,
    unitIds,
    sheet: level.sheet,
  })
}

export const FLOORS: Floor[] = floors

export const INITIAL_UNITS: Record<string, Unit> = unitMap

export function getFloor(floorId: string | null): Floor | undefined {
  if (!floorId) return undefined
  return FLOORS.find((floor) => floor.id === floorId)
}

export function getUnitLabel(floor: Floor): string {
  return floor.zone === 'shop' ? `Shop ${floor.level}` : floor.zone === 'residence' ? `Residence ${floor.level}` : floor.code
}

export const PAYMENT_PLANS = [
  {
    unit: '520 sq ft · 1 Bedroom boutique apartment',
    total: 'PKR 2.86 crore (proposal sheet) · PKR 2.75 crore (artwork) — figures differ between documents',
    down: '25% down payment (PKR 85.8 lakh on 2.86 crore / PKR 68.75 lakh on 2.75 crore)',
    monthly: '48 monthly installments (PKR 4.17 lakh / PKR 4.30 lakh per month)',
    perk: 'Marketing artwork advertises 21 free nights, 60% profit share and 12–14% claimed returns — not guaranteed; verify in the sale agreement.',
  },
]

/** Evidence recorded in the broker proposal from the site-board photograph (not independently verified). */
export const APPROVAL_FACTS = [
  { label: 'LDA approval (site board photo)', value: 'LDA/TP/32 · dated 28 April 2026' },
  { label: 'LDA approval (partner listing)', value: 'LDA/DTP-III/3173 · dated 28 April 2026' },
  { label: 'EPA', value: 'SOPs complied (site-board photograph)' },
  { label: 'Architect', value: 'Architects House — Mr Ashraf Mughal' },
  { label: 'Structural engineer', value: 'Niazi Design Systems — Mr Amjad Niazi' },
  { label: 'Developer / JV partners', value: 'Fatir Developers (Pvt) Ltd · DM Consortium · Falah Developers' },
  { label: 'Delivery timeline', value: '48 months (catalogue) · 36 months (website & partners)' },
]

export interface Amenity {
  title: string
  icon: string
  items: string[]
}

export const AMENITIES: Amenity[] = [
  {
    title: 'Safety & Security',
    icon: asset('/assets/amenities/safety.png'),
    items: [
      '24/7 security with comprehensive CCTV surveillance',
      'Manned reception and lobby concierge',
      'Fire detection systems with clearly marked emergency exits',
    ],
  },
  {
    title: 'Access, Mobility & Parking',
    icon: asset('/assets/amenities/access.png'),
    items: [
      'High-speed elevators with destination control',
      'In-house driveway access up to 8 floors',
      'Ample multi-level parking across 5 dedicated floors',
      'Wheelchair accessibility with dedicated ramps',
    ],
  },
  {
    title: 'Infrastructure & Utilities',
    icon: asset('/assets/amenities/infra.png'),
    items: [
      'Uninterrupted power supply',
      'Energy-efficient lighting systems',
      'High-speed internet and fiber-optic connectivity',
      'Electric vehicle (EV) charging stations',
    ],
  },
  {
    title: 'Business & Corporate Facilities',
    icon: asset('/assets/amenities/business.png'),
    items: [
      'Business center and co-working spaces',
      'Meeting and conference halls for corporate offices',
      'Luxury lounge for professionals and guests',
    ],
  },
  {
    title: 'Lifestyle & Convenience',
    icon: asset('/assets/amenities/lifestyle.png'),
    items: ['Coffee shops and food courts', 'Fitness center / Gym', 'Roof-top helipad'],
  },
  {
    title: 'Operations & Management',
    icon: asset('/assets/amenities/operations.png'),
    items: ['Dedicated in-house maintenance support', 'Centralized facility helpdesk'],
  },
]

export const INVESTMENT_POINTS = [
  {
    title: 'High Rental Demand',
    icon: asset('/assets/invest/rental.png'),
    text: 'On Gulberg Main Boulevard and within walking distance of the CBD, with consistent demand from corporates, professionals and hospitality users.',
  },
  {
    title: 'Capital Appreciation Potential',
    icon: asset('/assets/invest/capital.png'),
    text: 'Early entry on a prime commercial artery as construction progresses and the district matures.',
  },
  {
    title: 'Professional In-House Management',
    icon: asset('/assets/invest/professional.png'),
    text: 'Operations, maintenance and facilities managed in-house for consistent service standards and long-term value preservation.',
  },
  {
    title: 'Assured Delivery Timeline',
    icon: asset('/assets/invest/assured.png'),
    text: 'The official catalogue states a 48-month delivery timeline with structured milestones (the website and some partners say 36 months — confirm in the sale agreement).',
  },
  {
    title: 'Dedicated Above-Ground Parking',
    icon: asset('/assets/invest/dedicated.png'),
    text: 'Five dedicated above-ground parking floors with drive-through ramps for tenant convenience and footfall.',
  },
  {
    title: 'Low-Entry Smart Property Investment',
    icon: asset('/assets/invest/low-entry.png'),
    text: 'Invest with as little as PKR 2 million through smart property units for part-ownership of a prime commercial asset.',
  },
  {
    title: 'Flexible Payment Plans',
    icon: asset('/assets/invest/flexible.png'),
    text: 'The partner payment guide shows 25% down with 48 monthly installments on the 520 sq ft boutique apartment, letting capital be deployed gradually during construction.',
  },
]

export const SPACES = [
  {
    id: 'commercial',
    eyebrow: 'Levels 01–07 · 78 shops',
    title: 'Shops & showrooms',
    image: asset('/assets/project/commercial.jpg'),
    interior: asset('/assets/project/commercial-interior.jpg'),
    text: 'Seven commercial levels drawn as 78 shops and showrooms from 464 to 4,772 sq ft. Level 02 is the ground floor, with its own ramp up from Main Boulevard; Level 01 is the lower ground, with a ramp down; and the levels above keep shops down both sides of a central passage.',
    highlights: ['78 sanctioned shops & showrooms', 'Glazed corner shops on the boulevard', 'LG grey structure complete'],
  },
  {
    id: 'parking',
    eyebrow: 'Levels 09–13 · 5 decks',
    title: 'Parking decks',
    image: asset('/assets/project/office.jpg'),
    interior: asset('/assets/project/office-interior.jpg'),
    text: 'Five full-floor parking decks on the 94′ × 256′ plate, with a two-lane ramp, 18′ driveways, motorcycle bays and three lifts. The catalogue also lists five parking levels, so the two sources agree on the count.',
    highlights: ['5 full-floor decks', '25′ ramp · 18′ driveways', 'Three lifts serving the stack'],
  },
  {
    id: 'residence',
    eyebrow: 'Levels 18–23 · 68 residences',
    title: 'Residences',
    image: asset('/assets/project/apartment.jpg'),
    interior: asset('/assets/project/apartment-interior.jpg'),
    text: 'Six residence plates: four floors of fourteen apartments (713–2,298 sq ft) around an 8′ central passage, plus two floors of six larger residences (2,251–3,737.5 sq ft). Units are named 1801–1814, 1901–1914 and 2001–2006 exactly as the drawings number them.',
    highlights: ['68 apartments on six plates', '713–3,737.5 sq ft', '43′ structural module'],
  },
  {
    id: 'roof',
    eyebrow: 'Level 24 · roof plant',
    title: 'Roof, plant & helipad',
    image: asset('/assets/project/coworking.jpg'),
    interior: asset('/assets/project/coworking-interior.jpg'),
    text: 'The roof is a working deck: a 70′ × 70′ helipad, four generators totalling 3,500 kW, two 15,000-gallon water tanks, and the open-to-sky voids carried up from the residence plates. The catalogue’s roof garden and pavilion are not drawn on this sheet.',
    highlights: ['70′ × 70′ helipad', '3,500 kW generation', '2 × 15,000-gallon tanks'],
  },
]

/**
 * The June 2026 marketing catalogue describes a different programme from the
 * drawing set. It is kept as its own block so the app can show both rather than
 * quietly pick one.
 */
export const CATALOGUE_PROGRAMME = {
  eyebrow: 'June 2026 catalogue · 21 levels',
  title: 'The catalogue’s configuration',
  text: 'The developer’s printed catalogue describes LG + 6 commercial floors, five parking levels, five corporate office floors, two boutique hotel-apartment floors and two duplex penthouses at the top — 21 storeys in total, with a 48-month delivery timeline. The supplied drawings run to 24 levels and contain no office or hotel floors. Both are shown until the developer confirms one in writing.',
  rows: [
    { label: 'Commercial', value: 'LG + 6 floors' },
    { label: 'Parking', value: '5 levels' },
    { label: 'Offices', value: '5 floors (11F–15F)' },
    { label: 'Hotel apartments', value: '2 floors (16F–17F)' },
    { label: 'Penthouses', value: '2 duplex (18F–19F)' },
    { label: 'Total', value: '21 storeys · 48 months' },
  ],
}

export const DATA_SOURCES = [
  {
    label: 'OpenStreetMap — Gulberg context',
    detail:
      'Building footprints, the road network and the landmark positions around the plot are extracted from OpenStreetMap and baked into the build. Heights use OSM tags plus published storey counts for Pace, Askari Corporate Tower, Hafeez Centre and the other named towers.',
    href: 'https://www.openstreetmap.org/#map=15/31.5073/74.3383',
  },
  {
    label: 'Serene Heights Lahore — official website',
    detail: 'Project overview, building configuration, amenities and investment content.',
    href: 'https://www.sereneheightslahore.com/lahore',
  },
  {
    label: 'Project page',
    detail: 'Commercial, office, hotel apartment and penthouse descriptions plus renders.',
    href: 'https://www.sereneheightslahore.com/lahore/the-project',
  },
  {
    label: 'Design & amenities',
    detail: 'Architecture narrative and services list.',
    href: 'https://www.sereneheightslahore.com/lahore/amenities',
  },
  {
    label: 'Invest',
    detail: 'Investment rationale and delivery timeline statements.',
    href: 'https://www.sereneheightslahore.com/lahore/invest',
  },
  {
    label: 'Invenza Group — authorised partner page',
    detail: 'Public sales partner page: unit mix, 24-storey catalogue, hotel apartment schedule and price guidance.',
    href: 'https://invenzagroup.com/projects/serene-heights-lahore/',
  },
  {
    label: 'Friends Property Network — project profile',
    detail: 'Partner profile: developer background, LDA approval reference, office/retail price sheets and construction updates.',
    href: 'http://www.friendspropertynetwork.com/serene-heights-gulberg-lahore',
  },
  {
    label: 'Serene Heights Lahore — official catalogue, June 2026 (PDF)',
    detail:
      '28-page developer catalogue: building configuration (LG+6 commercial, 5 parking, 2 hotel-apartment floors, 5 office floors, top 2 duplex penthouses), services & amenities, helipad, 48-month delivery timeline and contact numbers.',
    href: asset('/assets/docs/SH-LHR-Catalogue.pdf'),
  },
  {
    label: 'Partner investment proposal — 520 sq ft boutique apartment (private client copy, not hosted)',
    detail:
      'Broker proposal summarising the 520 sq ft 1-bedroom payment plan (PKR 2.75–2.86 crore, 25% down, 48 monthly installments), site-board approval evidence (LDA/TP/32, EPA SOPs) and architect / structural engineer details.',
    href: 'https://www.sereneheightslahore.com/lahore',
  },
  {
    label: 'Supplied floor plan package — levels 01–24 (PDF, 15 sheets)',
    detail:
      'Shop and office levels with unit numbers and areas, parking levels, roof with 70′×70′ helipad, four generators (3,500 kW total) and 15,000-gallon fire-fighting and domestic tanks.',
    href: asset('/assets/docs/SH-Lahore-Floor-Plan.pdf'),
  },
  {
    label: 'Milkiyat — project listing',
    detail: 'Public listing summarising the supplied plan package and floor-by-floor offering sizes.',
    href: 'https://milkiyat.com/projects/lahore/serene-heights-lahore-413',
  },
]
