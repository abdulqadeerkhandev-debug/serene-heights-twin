import { asset } from '../lib/assets'
export type ZoneId =
  | 'commercial'
  | 'parking'
  | 'office'
  | 'coworking'
  | 'hotel'
  | 'roof'

export type UnitStatus = 'available' | 'reserved' | 'sold'

export interface Unit {
  id: string
  code: string
  floorId: string
  floorLabel: string
  type: string
  areaSqft: number
  rate?: number
  pricePkr?: number
  status: UnitStatus
  publicVisible: boolean
  buyer?: string
  note?: string
  /** Position and size on the schematic floor plate (0–100 coordinate space). */
  x: number
  y: number
  w: number
  h: number
}

export type FloorStatus = 'completed' | 'construction' | 'planned'

export interface Floor {
  id: string
  code: string
  name: string
  zone: ZoneId
  height: number
  status: FloorStatus
  description: string
  features: string[]
  unitIds: string[]
}

export interface ZoneMeta {
  label: string
  short: string
  color: string
  blurb: string
}

export const ZONES: Record<ZoneId, ZoneMeta> = {
  commercial: {
    label: 'Commercial',
    short: 'Retail & F&B',
    color: '#d9b36c',
    blurb:
      'Lower Ground + six commercial floors with direct ramp access, flagship retail frontage and food & beverage outlets.',
  },
  parking: {
    label: 'Parking',
    short: '5 levels',
    color: '#7e9aad',
    blurb:
      'Five dedicated above-ground parking floors with drive-through ramps and direct vehicular access.',
  },
  office: {
    label: 'Office',
    short: 'Corporate floors',
    color: '#6fb6d6',
    blurb:
      'Seven corporate office floors in the heart of Gulberg, designed for visibility, accessibility and efficiency.',
  },
  coworking: {
    label: 'Co-working',
    short: 'Flex spaces',
    color: '#7fc7a3',
    blurb:
      'Two flexible co-working floors with shared amenities, collaborative zones and private suites.',
  },
  hotel: {
    label: 'Hotel Apartments',
    short: 'Serviced suites',
    color: '#e0a07f',
    blurb:
      'Two floors of fully furnished serviced apartments under a professional hospitality model.',
  },
  roof: {
    label: 'Roof Garden',
    short: 'Helipad & retreat',
    color: '#c7b9e8',
    blurb:
      'Rooftop garden, fitness and dining retreat crowned by a helipad with panoramic city views.',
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
    'A landmark mixed-use commercial development on Gulberg Main Boulevard, within walking distance of Lahore’s Central Business District. The official website brands it 21-storey, while authorised partner catalogues describe 24 storeys — the final count is to be confirmed from sanctioned drawings.',
  source: 'https://www.sereneheightslahore.com/lahore',
  snapshot: [
    { value: '24', label: 'Levels modelled' },
    { value: '05', label: 'Parking floors' },
    { value: '02', label: 'Hotel floors' },
    { value: 'LG', label: 'Completed' },
  ],
  programme: [
    { label: 'Commercial', value: 'Lower Ground + 6 floors' },
    { label: 'Parking', value: '5 dedicated floors' },
    { label: 'Offices', value: '7 corporate floors' },
    { label: 'Co-working', value: '2 flexible floors' },
    { label: 'Hotel apartments', value: '2 serviced floors' },
  ],
  contact: {
    corporate: '0304-1111106',
    apartments: '0321-4979446',
    email: 'info@sereneheightslahore.com',
    address: 'Gulberg Main Boulevard, Lahore',
    website: 'sereneheightslahore.com',
  },
  dataNotice:
    'Public website content is loaded. Floor-by-floor unit inventory and sanctioned plans are provisional until the developer shares the drawings and inventory sheet. The official site brands the tower “21-storey”, while authorised partner catalogues describe 24 storeys — this demo currently stacks 23 levels + roof and flags the conflict on every output until the sanctioned drawings confirm the final count.',
}

const HOTEL_LAYOUT = [
  { suffix: '01', type: 'Studio', area: 428, x: 2, y: 2, w: 44, h: 25 },
  { suffix: '02', type: '1 Bedroom', area: 532, x: 54, y: 2, w: 44, h: 25 },
  { suffix: '03', type: '1 Bedroom', area: 612, x: 2, y: 33, w: 44, h: 25 },
  { suffix: '04', type: '1 Bedroom', area: 659, x: 54, y: 33, w: 44, h: 25 },
]

/**
 * Sample office stack built around the size range quoted in public partner
 * price sheets (534 – 2,528 sq ft at PKR 45,000/sq ft, from PKR 2.40 crore).
 * Which size sits on which floor, and the exact unit mix, is provisional until
 * the developer shares the sanctioned office plan and inventory sheet.
 */
const OFFICE_RATE_PKR = 45000

const OFFICE_LAYOUT = [
  { suffix: '01', area: 534, x: 2, y: 2, w: 43, h: 13 },
  { suffix: '02', area: 760, x: 2, y: 16.5, w: 43, h: 13 },
  { suffix: '03', area: 1040, x: 2, y: 31, w: 43, h: 13 },
  { suffix: '04', area: 1420, x: 2, y: 45.5, w: 43, h: 13 },
  { suffix: '05', area: 1265, x: 55, y: 2, w: 43, h: 13 },
  { suffix: '06', area: 1680, x: 55, y: 16.5, w: 43, h: 13 },
  { suffix: '07', area: 2140, x: 55, y: 31, w: 43, h: 13 },
  { suffix: '08', area: 2528, x: 55, y: 45.5, w: 43, h: 13 },
]

const unitMap: Record<string, Unit> = {}

interface FloorSeed {
  id: string
  code: string
  name: string
  zone: ZoneId
  height: number
  status: FloorStatus
  description: string
  features: string[]
}

function addHotelUnits(floor: FloorSeed, floorNumber: number, pattern: UnitStatus[]) {
  const ids: string[] = []
  HOTEL_LAYOUT.forEach((layout, index) => {
    const id = `${floor.id}-${layout.suffix}`
    const status = pattern[index] ?? 'available'
    unitMap[id] = {
      id,
      code: `${floorNumber}${layout.suffix}`,
      floorId: floor.id,
      floorLabel: floor.code,
      type: layout.type,
      areaSqft: layout.area,
      rate: 55000,
      pricePkr: layout.area * 55000,
      status,
      publicVisible: !(floor.id === 'f21' && layout.suffix === '04'),
      buyer: status === 'sold' ? 'Demo owner' : status === 'reserved' ? 'Demo hold' : undefined,
      note:
        floor.id === 'f21' && layout.suffix === '04'
          ? 'Status hidden from public view — CEO approval pending.'
          : undefined,
      x: layout.x,
      y: layout.y,
      w: layout.w,
      h: layout.h,
    }
    ids.push(id)
  })
  return ids
}

function addOfficeUnits(floor: FloorSeed, floorNumber: number) {
  const ids: string[] = []
  const statusCycle: UnitStatus[] = ['sold', 'available', 'available', 'reserved', 'available', 'sold', 'available', 'reserved']
  OFFICE_LAYOUT.forEach((layout, index) => {
    const id = `${floor.id}-${layout.suffix}`
    const status = statusCycle[(index + floorNumber) % statusCycle.length]
    unitMap[id] = {
      id,
      code: `${floorNumber}${layout.suffix}`,
      floorId: floor.id,
      floorLabel: floor.code,
      type: layout.area < 900 ? 'Office suite' : 'Corporate office',
      areaSqft: layout.area,
      rate: OFFICE_RATE_PKR,
      pricePkr: layout.area * OFFICE_RATE_PKR,
      status,
      publicVisible: true,
      buyer: status === 'sold' ? 'Demo owner' : status === 'reserved' ? 'Demo hold' : undefined,
      x: layout.x,
      y: layout.y,
      w: layout.w,
      h: layout.h,
    }
    ids.push(id)
  })
  return ids
}

function createFloors(): Floor[] {
  const seeds: FloorSeed[] = []

  seeds.push({
    id: 'lg',
    code: 'LG',
    name: 'Lower Ground',
    zone: 'commercial',
    height: 2.9,
    status: 'completed',
    description:
      'Completed lower-ground commercial level. Positioned for retail and F&B frontage with direct ramp access from Main Boulevard.',
    features: ['Completed — confirmed by client', 'Retail / F&B frontage', 'Direct ramp access', 'Inventory sheet pending'],
  })

  seeds.push({
    id: 'gf',
    code: 'G',
    name: 'Ground Floor',
    zone: 'commercial',
    height: 2.9,
    status: 'construction',
    description:
      'Arrival level with a double-height lobby feel, flagship retail frontage and café spill-out facing Gulberg Main Boulevard.',
    features: ['Flagship retail frontage', 'Lobby & concierge', 'Drive-through arrival', 'Inventory sheet pending'],
  })

  for (let n = 1; n <= 5; n += 1) {
    seeds.push({
      id: `f${n}`,
      code: `${n}F`,
      name: `Commercial ${n}`,
      zone: 'commercial',
      height: 2.9,
      status: 'construction',
      description:
        'Upper commercial level with a stone-and-glass screen façade, vertical light slots and access from the parking ramp.',
      features: ['Retail / showroom floor', 'Direct vehicular access', 'High-speed lift core', 'Inventory sheet pending'],
    })
  }

  for (let n = 6; n <= 10; n += 1) {
    seeds.push({
      id: `f${n}`,
      code: `${n}F`,
      name: `Parking ${n - 5}`,
      zone: 'parking',
      height: 2.4,
      status: 'construction',
      description:
        'Above-ground parking deck with open sides, drive-through ramps and a lit central lift core.',
      features: ['Dedicated parking deck', 'Drive-through ramp', 'EV charging provision', '24/7 security'],
    })
  }

  for (let n = 11; n <= 17; n += 1) {
    const seed: FloorSeed = {
      id: `f${n}`,
      code: `${n}F`,
      name: `Office ${n}`,
      zone: 'office',
      height: 3,
      status: 'construction',
      description:
        'Corporate office floor with twin glazed wings, a recessed central atrium and a vertical bronze fin screen.',
      features: ['Corporate office floor', 'Central atrium', 'High-speed destination lifts', 'Fiber connectivity'],
    }
    seeds.push(seed)
    seed.features.push('Sample unit sizes — awaiting developer plan')
  }

  for (let n = 18; n <= 19; n += 1) {
    seeds.push({
      id: `f${n}`,
      code: `${n}F`,
      name: `Co-working ${n - 17}`,
      zone: 'coworking',
      height: 3.2,
      status: 'construction',
      description:
        'Flexible co-working floor with glazed wings, a planted sky terrace and shared collaborative lounges.',
      features: ['Flexible desks & suites', 'Sky garden', 'Meeting rooms', 'Membership inventory on request'],
    })
  }

  for (let n = 20; n <= 21; n += 1) {
    seeds.push({
      id: `f${n}`,
      code: `${n}F`,
      name: `Hotel Apartments ${n - 19}`,
      zone: 'hotel',
      height: 3.2,
      status: 'construction',
      description:
        'Fully furnished serviced apartment floor with private balconies, planted terraces and hotel-style management.',
      features: ['Studio & 1-bedroom suites', 'Private balconies', 'In-house hospitality management', 'Sample inventory'],
    })
  }

  seeds.push({
    id: 'roof',
    code: 'RF',
    name: 'Roof Garden & Helipad',
    zone: 'roof',
    height: 3.8,
    status: 'planned',
    description:
      'Crowning rooftop retreat with landscaped garden, fitness and dining pavilion, and a helipad above the city.',
    features: ['Rooftop helipad', 'Sky garden', 'Fitness & dining', 'Panoramic views'],
  })

  const floors: Floor[] = seeds.map((seed) => ({ ...seed, unitIds: [] }))

  const f20 = floors.find((floor) => floor.id === 'f20')
  const f21 = floors.find((floor) => floor.id === 'f21')
  if (f20) f20.unitIds = addHotelUnits(f20, 20, ['sold', 'available', 'reserved', 'available'])
  if (f21) f21.unitIds = addHotelUnits(f21, 21, ['available', 'sold', 'available', 'reserved'])

  for (const floor of floors) {
    if (floor.zone !== 'office') continue
    const number = Number(floor.id.slice(1))
    floor.unitIds = addOfficeUnits(floor, number)
  }

  return floors
}

export const FLOORS: Floor[] = createFloors()

export const INITIAL_UNITS: Record<string, Unit> = unitMap

export function getFloor(floorId: string | null): Floor | undefined {
  return FLOORS.find((floor) => floor.id === floorId)
}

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
      'Private driveway access up to 5 floors',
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
      'Lounge for professionals and guests',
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
    text: 'A clearly defined delivery timeline with structured milestones and progress transparency.',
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
    text: 'Investor-friendly plans that let capital be deployed gradually while value builds during construction.',
  },
]

export const SPACES = [
  {
    id: 'commercial',
    eyebrow: 'Lower Ground + 6 floors',
    title: 'Commercial floors',
    image: asset('/assets/project/commercial.jpg'),
    interior: asset('/assets/project/commercial-interior.jpg'),
    text: 'One of Gulberg’s most persistent commercial challenges is parking accessibility. The project pairs its retail podium with multiple parking levels and drive-through ramps, allowing vehicular access to almost all floors.',
    highlights: ['Retail & F&B frontage', 'Ramp access to upper floors', 'Lower Ground completed'],
  },
  {
    id: 'office',
    eyebrow: '7 corporate floors',
    title: 'Office floors',
    image: asset('/assets/project/office.jpg'),
    interior: asset('/assets/project/office-interior.jpg'),
    text: 'Located in the heart of Lahore’s most active commercial district, the office floors place businesses within immediate reach of clients, partners and decision-makers.',
    highlights: ['Gulberg Main Boulevard address', 'Central atrium & bronze fins', 'Destination-control lifts'],
  },
  {
    id: 'coworking',
    eyebrow: '2 flexible floors',
    title: 'Co-working floors',
    image: asset('/assets/project/coworking.jpg'),
    interior: asset('/assets/project/coworking-interior.jpg'),
    text: 'Flexible, fully equipped workspaces with shared amenities, collaborative zones and private suites for startups, freelancers and established teams.',
    highlights: ['Hot desks & private suites', 'Meeting and conference rooms', 'Planted sky terrace'],
  },
  {
    id: 'hotel',
    eyebrow: '2 serviced floors',
    title: 'Hotel apartments',
    image: asset('/assets/project/apartment.jpg'),
    interior: asset('/assets/project/apartment-interior.jpg'),
    text: 'Fully furnished studio and one-bedroom serviced apartments that combine personal stays with hospitality-managed rental potential.',
    highlights: ['Studio & 1-bedroom layouts', '428 – 659 sq ft', 'In-house hospitality model'],
  },
]

export const DATA_SOURCES = [
  {
    label: 'Serene Heights Lahore — official website',
    detail: 'Project overview, building configuration, amenities and investment content.',
    href: 'https://www.sereneheightslahore.com/lahore',
  },
  {
    label: 'Project page',
    detail: 'Commercial, office, co-working and hotel apartment descriptions plus renders.',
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
    label: 'Milkiyat — project listing',
    detail: 'Public listing summarising the supplied plan package and floor-by-floor offering sizes.',
    href: 'https://milkiyat.com/projects/lahore/serene-heights-lahore-413',
  },
]
