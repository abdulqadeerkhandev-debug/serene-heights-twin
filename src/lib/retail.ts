/**
 * Retail dressing data — shopfront brands, shop types and the display cars
 * parked along the forecourt.
 *
 * This is the "dummy shops" layer the developer's walkthrough render shows:
 * named shopfronts, mannequins and café counters behind the glass, and cars
 * sitting at the shop doors. Everything here is illustrative demo dressing,
 * not a tenancy schedule — the real tenant list lives with the developer.
 *
 * Kept free of three.js so the drive/physics checks and the tower layout can
 * use the same arithmetic without a GPU.
 */

export type ShopKind = 'fashion' | 'cafe' | 'jewellery' | 'lifestyle' | 'showroom'

export interface ShopBrand {
  /** Stable slug used as a texture/cache key. */
  key: string
  /** Fascia name painted over the glass. */
  name: string
  /** Interior fit-out family. */
  kind: ShopKind
}

/**
 * Shop names taken from the developer's launch film (Cross Stitch, Coffee
 * Abode, Sapphire, Hot, Moon) plus generic demo labels for the remaining
 * bays. They are dressing, not claimed tenants.
 */
export const SHOP_BRANDS: ShopBrand[] = [
  { key: 'cross-stitch', name: 'CROSS STITCH', kind: 'fashion' },
  { key: 'coffee-abode', name: 'COFFEE ABODE', kind: 'cafe' },
  { key: 'sapphire', name: 'SAPPHIRE', kind: 'fashion' },
  { key: 'hot', name: 'HOT', kind: 'cafe' },
  { key: 'moon', name: 'MOON', kind: 'fashion' },
  { key: 'nishat', name: 'NISHAT', kind: 'fashion' },
  { key: 'elan', name: 'ÉLAN', kind: 'fashion' },
  { key: 'khaadi', name: 'KHAADI', kind: 'lifestyle' },
  { key: 'gul-ahmed', name: 'GUL AHMED', kind: 'fashion' },
  { key: 'lumiere', name: 'LUMIÈRE', kind: 'jewellery' },
  { key: 'atelier-noir', name: 'ATELIER NOIR', kind: 'jewellery' },
  { key: 'serene-cafe', name: 'SERENE CAFÉ', kind: 'cafe' },
  { key: 'verve', name: 'VERVE', kind: 'lifestyle' },
  { key: 'ivory', name: 'IVORY', kind: 'fashion' },
]

/** The showroom fit-out (a car on a plinth behind glass), used on anchor units. */
export const SHOWROOM_BRAND: ShopBrand = {
  key: 'motor-atelier',
  name: 'MOTOR ATELIER',
  kind: 'showroom',
}

/**
 * Level 01's boulevard frontage left → right (west → east), matching the order
 * `layoutBays` lays the seven front bays out. Cross Stitch and Coffee Abode
 * sit either side of the entrance axis, as they do in the film's corner shot.
 */
const L01_FRONT_ORDER = [
  'nishat',
  'elan',
  'sapphire',
  'cross-stitch',
  'coffee-abode',
  'hot',
  'moon',
] as const

/**
 * Anchor / large units dressed as car showrooms. Ids follow the project data
 * (`l{level}-{code}`): L01's big rear unit, L02/L03 corner units, L06's corner
 * anchor and L07's 4,772 sq ft anchor.
 */
export const SHOWROOM_UNITS: ReadonlySet<string> = new Set([
  'l01-14',
  'l02-36',
  'l03-67',
  'l06-151',
  'l07-176',
])

const BRAND_BY_KEY = new Map(SHOP_BRANDS.map((brand) => [brand.key, brand]))

/**
 * Pick the shopfront dressing for a bay. Deterministic, so the same unit keeps
 * the same shop name on every reload and matches between the far window
 * texture and the close-up 3D fit-out.
 */
export function shopForBay(input: {
  floorIndex: number
  level: string
  side: 1 | -1
  unitId: string
  /** Zero-based position within this bank, west → east. */
  rank: number
}): ShopBrand {
  const { floorIndex, side, unitId, rank } = input
  if (SHOWROOM_UNITS.has(unitId)) return SHOWROOM_BRAND
  if (floorIndex === 0 && side === 1) {
    const hit = BRAND_BY_KEY.get(L01_FRONT_ORDER[Math.max(0, rank) % L01_FRONT_ORDER.length])
    if (hit) return hit
  }
  const count = SHOP_BRANDS.length
  const index =
    side === 1
      ? (3 + floorIndex * 5 + Math.max(0, rank) * 3) % count
      : (8 + floorIndex * 4 + Math.max(0, rank) * 5) % count
  return SHOP_BRANDS[index]
}

/** Fit-out family shown in the far window texture for a unit. */
export function shopKindFor(kind: ShopKind): ShopKind {
  return kind
}

/* ------------------------------------------------------------------ */
/* Forecourt display cars                                               */
/* ------------------------------------------------------------------ */

export interface DisplayCarSpec {
  x: number
  z: number
  /** Yaw in radians; π/2 parks the car parallel to the frontage facing east. */
  rotation: number
  color: string
  /** Paint finish: metallic dark cars plus one or two pale ones, as in the film. */
  model: 'sedan' | 'suv'
}

/**
 * Cars parked at the shop doors.
 *
 * They sit in the 3.2 m furniture strip between the tower face (z = +14.33)
 * and the north limit of the drivable forecourt (z = 17.5, less half a car
 * width), outside the entrance axis and clear of the canopy columns, bollards,
 * palms, planters and trees. That keeps the drive walkthrough's ground union
 * untouched while the shopfront reads like the developer's render.
 */
export const FORECOURT_CARS: ReadonlyArray<DisplayCarSpec> = [
  { x: -35.2, z: 16.15, rotation: Math.PI / 2, color: '#11151a', model: 'sedan' },
  { x: -29.6, z: 16.15, rotation: Math.PI / 2, color: '#3a4046', model: 'suv' },
  { x: -24.0, z: 16.15, rotation: -Math.PI / 2, color: '#0c0f12', model: 'sedan' },
  { x: -18.4, z: 16.15, rotation: Math.PI / 2, color: '#b9bdc1', model: 'sedan' },
  { x: -12.8, z: 16.15, rotation: Math.PI / 2, color: '#1a2836', model: 'suv' },
  { x: 11.4, z: 16.15, rotation: -Math.PI / 2, color: '#2c3237', model: 'sedan' },
  { x: 17.0, z: 16.15, rotation: -Math.PI / 2, color: '#d3d4d2', model: 'suv' },
  { x: 22.6, z: 16.15, rotation: Math.PI / 2, color: '#0f1317', model: 'sedan' },
  { x: 28.2, z: 16.15, rotation: -Math.PI / 2, color: '#474f55', model: 'sedan' },
]

/** Overall display-car envelope in metres (width, height, length). */
export const DISPLAY_CAR_SIZE = {
  width: 1.9,
  height: 1.44,
  length: 4.62,
} as const
