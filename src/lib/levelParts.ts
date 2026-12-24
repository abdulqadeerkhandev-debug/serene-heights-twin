import { FLOORS, INITIAL_UNITS } from '../data/project'
import {
  CENTRAL_VOIDS,
  ENTRY_VOID,
  FRONT_VOID,
  LEFT_CORE,
  LIFTS,
  PLATE_D,
  PLATE_W,
  RAMP,
  RAMP_LINE,
  RIGHT_CORE,
  ROOF_INDEX,
  SHOP_PAIRS,
  STACK,
  STAIRS,
  STAIR_LANDING,
  STAIR_TOP_INDEX,
  STREET_INDEX,
  hasCentralVoid,
  hasFrontVoid,
  layoutBays,
  slabHoles,
  subtractRects,
  unitParts,
  type Rect,
  type UnitBay,
} from './towerLayout'
import { ENTRY_RAMPS } from './entrance'
import { furnishTerrace } from './terrace'
import { furnishOffice, furnishResidence, furnishShop, type Put } from './interiors'

/**
 * Every level described as plain boxes, in sheet feet for plan and metres for
 * height. The renderer turns the boxes into merged meshes and the walk/drive
 * rules read the same list for collisions, so nothing can look solid and not
 * be, or the other way round.
 */

export type Mat =
  | 'stone'
  | 'stoneDark'
  | 'concrete'
  | 'slab'
  | 'tile'
  | 'asphalt'
  | 'brick'
  | 'plaster'
  | 'wood'
  | 'floorWood'
  | 'marble'
  | 'dark'
  | 'bronze'
  | 'glass'
  | 'glassFront'
  | 'glassTint'
  | 'glassLit'
  | 'glow'
  | 'paint'
  | 'green'

/**
 * `shell` is the outer envelope and comes off when a floor is opened;
 * `core` is structure and party walls; `inside` is furniture and finishes,
 * drawn only when somebody can see it.
 */
export type Layer = 'shell' | 'core' | 'inside'

export interface Part extends Rect {
  /** Metres above the level's own floor. */
  y0: number
  y1: number
  mat: Mat
  layer: Layer
  /** Blocks people and cars. */
  solid: boolean
  color?: string
  /** Round things are inscribed in the same rectangle. */
  shape?: 'cyl' | 'ball' | 'cone'
  /** Only stops people; a piece of furniture is drawn there instead. */
  hidden?: boolean
}

export type ItemName =
  | 'sofa' | 'bed' | 'diningTable' | 'curtain' | 'rug' | 'officeDesk' | 'officeChair' | 'armchair' | 'lounger' | 'coffeeTable'
  | 'plant' | 'plantTall' | 'diningChair' | 'tvUnit' | 'nightstand' | 'pendant' | 'shelf' | 'camera'
  | 'horse' | 'bust' | 'chandelier' | 'vase' | 'vaseTall' | 'brassVase' | 'dummyA' | 'dummyB' | 'dummyC' | 'dummyD'

/** A piece of furniture: feet on plan, metres up, turned so that it faces `yaw`. */
export interface Item {
  name: ItemName
  fx: number
  fz: number
  y: number
  yaw: number
  sx: number
  sy: number
  sz: number
}
export type Place = (item: Item) => void

export interface CarSpot {
  fx: number
  fz: number
  /** World heading. */
  heading: number
  tone: number
  suv: boolean
}

export interface LevelParts {
  parts: Part[]
  cars: CarSpot[]
  items: Item[]
  /** Free marked bays the visitor can park in. */
  bays: Rect[]
}

const hash = (n: number): number => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

const SLAB_T = 0.24

const cache = new Map<number, LevelParts>()

export function levelParts(index: number): LevelParts {
  const hit = cache.get(index)
  if (hit) return hit
  const built = build(index)
  cache.set(index, built)
  return built
}

function build(index: number): LevelParts {
  const { floor, h } = STACK[index]
  const parts: Part[] = []
  const cars: CarSpot[] = []
  const items: Item[] = []
  const freeBays: Rect[] = []
  const top = h - SLAB_T
  const zone = floor.zone

  const put: Put = (rect, y0, y1, mat, opts = {}) => {
    if (rect.x1 - rect.x0 < 1e-3 || rect.z1 - rect.z0 < 1e-3 || y1 - y0 < 1e-3) return
    parts.push({ ...rect, y0, y1, mat, layer: opts.layer ?? 'core', solid: opts.solid ?? false, color: opts.color, shape: opts.shape, hidden: opts.hidden })
  }
  const box = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0, x1, z0, z1 })

  /* ---- Floor plate and the ceiling above it ------------------------- */
  const holes = slabHoles(index)
  const deckMat: Mat = zone === 'parking' || zone === 'hall' ? 'concrete' : zone === 'roof' ? 'concrete' : 'tile'
  for (const piece of subtractRects(box(0, PLATE_W, 0, PLATE_D), holes)) put(piece, -SLAB_T, 0, deckMat)

  if (zone === 'roof') {
    buildRoof(put, box)
    furnishTerrace({ put, place: (item) => items.push(item) })
    addCores(index, put, box, 2.9)
    return finish()
  }

  /* ---- Envelope ------------------------------------------------------ */
  buildFront(index, h, put, box)
  buildSides(index, h, put, box)

  /* ---- Cores, voids, ramp guards ------------------------------------- */
  addCores(index, put, box, top)
  addVoidRails(index, put, box)

  /* ---- Columns: about every 28′ as drawn, standing on the bay lines -- */
  const units = layoutBays(floor, INITIAL_UNITS)
  const colW = 0.8
  for (let i = 0; i < 10; i += 1) {
    const cz = 3 + i * 27
    const xs = zone === 'parking' || zone === 'hall' ? [1.2, 20.5, 73.5, 92.8] : [1.2, 92.8]
    for (const cx of xs) {
      const inRamp = index <= RAMP.topIndex && cx < 39 && cz < RAMP_LINE
      if (inRamp && cx > 2) continue
      const r = box(cx - colW, cx + colW, cz - colW, cz + colW)
      if (STAIRS.some((s) => overlaps(s.rect, r)) || LIFTS.some((l) => l.stops.includes(index) && overlaps(l.shaft, r))) continue
      put(r, 0, top, 'concrete', { solid: cx > 2 && cx < 92, layer: 'core' })
    }
  }

  // The heavy inner columns that stand between the shop fronts on the first two
  // levels, as drawn and as cast on site.
  if (index <= STREET_INDEX) {
    for (const cz of [114.3, 142.5, 170.7, 198.9, 227.2, 252.3]) {
      put(box(19.7, 24.4, cz - 1.25, cz + 1.25), 0, top, 'concrete', { solid: true })
    }
    for (const cz of HALL_COLUMNS) {
      put(box(69.6, 74.3, cz - 1.25, cz + 1.25), 0, top, 'concrete', { solid: true })
    }
  }
  if (index === 0) {
    // Planting in the light wells either side of the ramps.
    for (const [x0, x1, z0, z1] of [[31, 34.4, 221, 235], [60.2, 63.4, 229.5, 239.5]]) {
      put(box(x0, x1, z0, z1), 0, 0.5, 'slab', { solid: true })
      for (let z = z0 + 1.6; z < z1 - 1; z += 2.6) {
        const r = 1.3 + hash(z) * 0.4
        const mid = (x0 + x1) / 2
        put(box(mid - r, mid + r, z - r, z + r), 0.4, 1.3 + hash(z * 3) * 0.9, 'green', { shape: 'ball' })
      }
    }
  }

  if (zone === 'shop' || zone === 'residence') {
    for (const piece of subtractRects(box(0, PLATE_W, 0, PLATE_D), slabHoles(index + 1))) put(piece, top - 0.015, top, 'plaster', { layer: 'shell' })
  }

  if (zone === 'shop') {
    for (const bay of units) buildShop(index, bay, top, put, box, (item) => items.push(item))
    buildAisle(index, units, put, box)
  } else if (zone === 'residence') {
    for (const bay of units) buildResidence(index, bay, top, put, box, (item) => items.push(item))
    // Passage ceiling line and skirting
    put(box(46.7, 47.3, 4, 226), top - 0.05, top - 0.02, 'glow', { layer: 'inside' })
  } else {
    buildDeck(index, put, box)
    // Sample offices on the upper halls; L08 stays open.
    if (zone === 'hall' && index >= 13) {
      const standing = parts.filter((p) => p.solid && p.y1 > 0.5)
      furnishOffice({ put, place: (item) => items.push(item.name === 'pendant' ? { ...item, y: top - 1.17 } : item), top, blocked: (r) => [...holes, ...standing].some((s) => overlaps(s, r)) })
    }
  }

  return finish()

  /* ------------------------------------------------------------------ */

  function buildAisle(i: number, shops: UnitBay[], putPart: Put, b: typeof box) {
    const inner = Math.max(24, ...shops.filter((s) => s.side === -1 && s.rect.z0 > 80).map((s) => s.rect.x1))
    // Ceiling light lines down the central aisle.
    for (const fx of [inner + 3, PLATE_W - inner - 3]) {
      if (inner < 47) putPart(b(fx - 0.25, fx + 0.25, 92, 228), top - 0.06, top - 0.02, 'glow', { layer: 'inside' })
    }
    // On the 24′ levels the 46′ aisle is a 20′ driveway between two rows of
    // nose-in bays, placed as the cars are drawn on the sheets.
    if (inner <= 24.5) {
      for (const piece of subtractRects(b(25.5, 68.5, 0, i <= STREET_INDEX ? 256 : 229), [...holes])) {
        putPart(piece, 0, 0.012, 'asphalt')
      }
      const drawn = i === 0 ? BAYS_L01 : BAYS_L02
      for (const side of [-1, 1] as const) {
        drawn[side === -1 ? 'left' : 'right'].forEach((cz, k) => {
          const [x0, x1] = side === -1 ? [24.8, 39] : [55, 69.2]
          for (const z of [cz - 3.9, cz + 3.9]) putPart(b(x0, x1, z - 0.1, z + 0.1), 0.012, 0.022, 'paint', { color: '#e9e4d4' })
          const roll = hash(i * 41 + k * 7 + side * 19)
          if (roll < 0.62) freeBays.push(b(x0, x1, cz - 3.9, cz + 3.9))
          else cars.push({ fx: (x0 + x1) / 2, fz: cz, heading: (side * Math.PI) / 2, tone: Math.floor(roll * 97), suv: roll > 0.82 })
        })
      }
      // Yellow edge lines, as in the launch film, and a zebra to the lift lobby
      for (const x of [39.4, 54.6]) for (const [z0, z1] of [[92, 195.6], [201.4, 226]]) putPart(b(x - 0.15, x + 0.15, z0, z1), 0.012, 0.022, 'paint', { color: '#e0bd3c' })
      for (let x = 25.5; x < 68; x += 3) putPart(b(x, x + 1.5, 196.4, 200.8), 0.012, 0.024, 'paint', { color: '#f4f1e6' })
      // Centre line of the driveway
      for (let cz = 100; cz < 212; cz += 14) if (cz + 7 < 196 || cz > 201) putPart(b(46.8, 47.2, cz, cz + 7), 0.012, 0.02, 'paint', { color: '#d8cfae' })
    }
  }

  function buildDeck(i: number, putPart: Put, b: typeof box) {
    const parking = zone === 'parking'
    // Ceiling lights
    for (const fx of [28, 47, 66]) {
      for (let z = 96; z < 226; z += 18) putPart(b(fx - 0.4, fx + 0.4, z, z + 8), top - 0.08, top - 0.02, 'glow', { layer: 'inside' })
    }
    for (let z = 8; z < 90; z += 18) putPart(b(47.6, 48.4, z, z + 8), top - 0.08, top - 0.02, 'glow', { layer: 'inside' })
    if (!parking) return
    putPart(b(38.4, 74, 6, 90), 0, 0.012, 'asphalt')
    for (const piece of subtractRects(b(18, 76, 90, 228), [])) putPart(piece, 0, 0.012, 'asphalt')
    const line = (r: Rect, color = '#e6c653') => putPart(r, 0.012, 0.024, 'paint', { color, layer: 'core' })
    const bay = (r: Rect, heading: number, seed: number) => {
      const roll = hash(i * 61 + seed * 3.7)
      if (roll < 0.6) freeBays.push(r)
      else
        cars.push({
          fx: (r.x0 + r.x1) / 2,
          fz: (r.z0 + r.z1) / 2,
          heading,
          tone: Math.floor(roll * 131),
          suv: roll > 0.82,
        })
    }
    let seed = 0
    // Right wall: bays the full length, clear of the stair.
    for (let z = 3; z + BAY_W <= 252; z += BAY_W) {
      seed += 1
      if (z + BAY_W > RIGHT_CORE[0] - 1 && z < RIGHT_CORE[1] + 1) continue
      line(b(77, 93, z - 0.12, z + 0.12))
      bay(b(77, 93, z, z + BAY_W), -Math.PI / 2, seed)
    }
    // Left wall: between the ramp and the stair core, and in front of the lobby.
    for (const [from, to] of [[93, LEFT_CORE[0] - 1], [211, 252]] as const) {
      for (let z = from; z + BAY_W <= to; z += BAY_W) {
        seed += 1
        line(b(1, 17, z - 0.12, z + 0.12))
        bay(b(1, 17, z, z + BAY_W), Math.PI / 2, seed)
      }
    }
    // Two short islands in the middle, with open floor between and either side.
    for (const from of [112, 206]) {
      for (let k = 0; k < 2; k += 1) {
        seed += 1
        const z = from + k * BAY_W
        bay(b(39, 55, z, z + BAY_W), k ? Math.PI / 2 : -Math.PI / 2, seed)
      }
      for (let k = 0; k <= 2; k += 1) line(b(39, 55, from + k * BAY_W - 0.12, from + k * BAY_W + 0.12))
    }
    // Zebra walkway from the aisles to the lift lobby.
    for (let x = 24.5; x < 72; x += 3) line(b(x, x + 1.5, 192, 199), '#f4f1e6')
    // Motorcycle strip beside the ramp core, as drawn on sheets 10–13.
    if (i >= 9) for (let z = 33; z < 62; z += 3) line(b(39, 44, z - 0.08, z + 0.08))
  }

  function finish(): LevelParts {
    return { parts, cars, items, bays: freeBays }
  }
}

/**
 * Bay width on the decks, in feet. The sheets draw 8 to 9 ft bays and a fuller
 * centre row; the model opens them up so the deck is easy to drive and walk.
 */
const BAY_W = 10.5

/** Centres of the parking bays along the hall, in feet, read off sheets 01 and 02. */
const BAYS_L01 = {
  left: [93.7, 106.4, 114.4, 122.4, 134.5, 142.5, 150.5, 162.4, 170.4, 184.2, 192.2],
  right: [36.3, 44.3, 52.3, 60.3, 76.2, 88, 105.9, 113.9, 122, 134.2, 142.2, 150.2, 162.9, 170.9, 178.9, 190.7, 198.7, 207.7],
}
/** Sheets 04 and 06 repeat this arrangement. */
const BAYS_L02 = {
  left: [93.2, 105.5, 113.5, 121.5, 133.3, 141.3, 149.3, 162, 170, 182.3, 208.1, 216.3],
  right: [95.3, 106.1, 114.1, 122.1, 133.7, 141.7, 149.7, 161.1, 169.1, 177.1, 189.7, 197.1, 208.1, 216.3],
}

const overlaps = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0

type BoxFn = (x0: number, x1: number, z0: number, z1: number) => Rect

/* ------------------------------------------------------------------ */
/* Envelope, after the developer's front, corner and perspective renders */
/* ------------------------------------------------------------------ */

/** 1–2 glazed shops · 3–4 stone band · 5–7 wood fins · 8–12 open decks · 13–20 fins · 21–22 stone. */
type Band = 'under' | 'glazed' | 'stone' | 'fins' | 'open' | 'cap'
export function bandFor(index: number): Band {
  if (index === 0) return 'under'
  if (index <= 2) return 'glazed'
  if (index <= 4) return 'stone'
  if (index <= 7) return 'fins'
  if (index <= 12) return 'open'
  if (index <= 21) return 'fins'
  return 'cap'
}

function buildFront(index: number, h: number, put: Put, box: BoxFn) {
  const band = bandFor(index)
  const S = { layer: 'shell' as const }
  const F = PLATE_D
  const seg = (x0: number, x1: number, y0: number, y1: number, mat: Mat, z0 = F - 0.9, z1 = F, solid = true) =>
    put(box(x0, x1, z0, z1), y0, y1, mat, { ...S, solid })

  if (band === 'under') {
    // Beside the entrance the lower ground shows above the pavement as a
    // black plinth with a strip of high windows; between, it stops at the road.
    for (const [a, b] of [[0, ENTRY_VOID.x0], [ENTRY_VOID.x1, PLATE_W]]) {
      seg(a, b, -0.24, 2.75, 'dark', F, F + 1)
      seg(a, b, 2.75, h - 0.6, 'glassLit', F + 0.3, F + 0.5)
      for (const x of [a, (a + b) / 2 - 0.6, b - 1.2]) seg(x, x + 1.2, 2.75, h - 0.6, 'dark', F, F + 1)
      seg(a, b, h - 0.6, h, 'dark', F, F + 1)
    }
    // Open where the basement ramp comes through.
    const [r0, r1] = ENTRY_RAMPS.lg.edges(0)
    for (const [a, b] of [[ENTRY_VOID.x0, r0 - 0.3], [r1 + 0.3, ENTRY_VOID.x1]]) seg(a, b, -0.24, -STACK[0].y - 0.02, 'concrete', F, F + 1)
    return
  }

  if (band === 'glazed') {
    const street = index === STREET_INDEX
    for (const side of [0, 1]) {
      const x0 = side === 0 ? 0 : 60
      const x1 = side === 0 ? 34 : 94
      // The ground floor stands above the pavement, so its corner shops are
      // entered from the hall, as on sheet 02, not from the street.
      const solidRuns: Array<[number, number]> = street ? (side === 0 ? [[0, 24]] : [[70, 94]]) : [[x0, x1]]
      for (const [a, b] of solidRuns) {
        // One sheet of glass from post to post, on a black sill
        seg(a, b, 0.1, h - 0.34, 'glassFront', F - 0.5, F - 0.36)
        seg(a, b, -0.24, 0.1, 'dark', F - 0.9, F)
        for (const x of [a, b - 0.3]) seg(x, x + 0.3, 0, h, 'dark', F - 0.8, F - 0.1, false)
      }
    }
    if (!street) {
      // First-floor atrium: glass set back behind the void, balustrade in front.
      put(box(34, 60, 229.4, 229.6), 0, h - 0.3, 'glassFront', { ...S, solid: false })
      for (let i = 0; i <= 5; i += 1) put(box(34 + i * 5.13, 34.35 + i * 5.13, 229.2, 229.8), 0, h - 0.3, 'dark', { ...S, solid: false })
      put(box(34, 60, 229.2, 229.8), h * 0.62, h * 0.62 + 0.2, 'dark', { ...S, solid: false })
      // The corner boxes turn back into the atrium in the same big sheets
      for (const [x, t] of [[34, 0], [59.7, 0]]) put(box(x + t, x + t + 0.3, 255.2, 255.9), 0, h, 'dark', { ...S, solid: false })
      put(box(34, 60, 255.4, 255.7), 0, 1.05, 'glass', { ...S, solid: false })
    }
    // Pale slab edge between the two storeys; stone soffit and a thin black
    // canopy line over them
    if (street) {
      seg(0, PLATE_W, h - 0.34, h - 0.04, 'slab', F - 1.2, F + 0.3, false)
    } else {
      seg(0, PLATE_W, h - 0.34, h - 0.12, 'slab', F - 1.6, F + 1, false)
      seg(-1.6, PLATE_W + 1.6, h - 0.12, h, 'dark', F - 1.2, F + 1.7, false)
    }
    return
  }

  if (band === 'stone' || band === 'cap') {
    // Flush grey panels with thin vertical light lines running the full height.
    const strips = band === 'stone' ? [3, 8, 22, 24.5, 28.5, 45, 61, 73.5, 76, 88, 89.4] : [6, 12, 31, 47, 63, 70, 85]
    seg(0, PLATE_W, -0.24, h - 0.02, 'stone', F - 0.4, F + 0.9)
    for (const x of strips) seg(x - 0.16, x + 0.16, -0.24, h - 0.02, 'glow', F + 0.86, F + 0.96, false)
    if (index === 4) seg(-0.5, PLATE_W + 0.5, h - 0.24, h, 'slab', F - 0.4, F + 1.6, false)
    return
  }

  if (band === 'fins') {
    // Recessed glass, projecting slab edges and wood fins at irregular angles.
    seg(-0.6, PLATE_W + 0.6, h - 0.34, h + 0.02, 'slab', F - 2.4, F + 1.6, false)
    const voided = hasFrontVoid(index)
    seg(0, 34, 0, h - 0.34, 'glassTint', F - 2.2, F - 2)
    seg(60, 94, 0, h - 0.34, 'glassTint', F - 2.2, F - 2)
    if (voided) put(box(34, 60, 229.4, 229.7), 0, h - 0.3, 'glassLit', { ...S, solid: true })
    else seg(34, 60, 0, h - 0.34, 'glassTint', F - 2.2, F - 2)
    // A warm cove line inside, seen through the glass
    seg(3, 31, h - 0.62, h - 0.5, 'glow', F - 5, F - 4.6, false)
    seg(63, 91, h - 0.62, h - 0.5, 'glow', F - 5, F - 4.6, false)
    for (let i = 0; i < 17; i += 1) {
      const x = 2.4 + i * 5.55 + (hash(index * 17 + i) - 0.5) * 2.6
      const wide = hash(index * 31 + i * 5) > 0.72
      const w = wide ? 1.5 : 0.32
      const depth = wide ? 0.5 : 2.6
      seg(x - w, x + w, 0, h - 0.34, 'wood', F + 0.9 - depth, F + 0.9, false)
    }
    return
  }

  // Open decks: deep stone parapets, planted, with the tree in the middle slot.
  const voided = hasFrontVoid(index)
  const spans: Array<[number, number]> = voided ? [[-0.8, 34], [60, 94.8]] : [[-0.8, 94.8]]
  for (const [a, b] of spans) {
    seg(a, b, -0.34, 1.0, 'slab', F - 0.4, F + 2)
    if (index >= 10) seg(a + 1, b - 1, 1.0, h - 0.4, 'glass', F - 0.3, F - 0.1, false)
  }
  if (voided) put(box(34, 60, 229.2, 229.8), 0, 1.0, 'glass', { ...S, solid: true })
  if (index === 9) {
    // The big shaped tree that stands in the middle slot in the renders.
    const L = { layer: 'shell' as const }
    put(box(40, 54, 243, 253), -3.2, -2.3, 'slab', L)
    // The tree itself is drawn by `FacadePine` in Tower.tsx.
  }
  if (index === 8 || index === 11) {
    for (let i = 0; i < 9; i += 1) {
      const x = 4 + i * 11 + hash(index + i) * 4
      if (voided && x > 32 && x < 62) continue
      seg(x, x + 2.4, 0.9, 1.35 + hash(i * 3 + index) * 0.5, 'green', F - 0.2, F + 1.6, false)
    }
  }
}

function buildSides(index: number, h: number, put: Put, box: BoxFn) {
  const band = bandFor(index)
  const S = { layer: 'shell' as const }
  for (const side of [-1, 1] as const) {
    // `face` runs outward: thickness `a`..`b` feet beyond the plate edge.
    const wall = (z0: number, z1: number, y0: number, y1: number, mat: Mat, a = -0.9, b = 0, solid = false) =>
      put(side === -1 ? box(-b, -a, z0, z1) : box(PLATE_W + a, PLATE_W + b, z0, z1), y0, y1, mat, { ...S, solid })

    // One solid run per side: nobody walks out through a facade.
    put(side === -1 ? box(-0.5, 0.3, 0, PLATE_D) : box(PLATE_W - 0.3, PLATE_W + 0.5, 0, PLATE_D), 0, 0.02, 'dark', {
      ...S,
      solid: true,
    })

    if (band === 'under') {
      wall(0, PLATE_D, -0.24, h, 'dark', 0, 1)
      continue
    }

    // The tall black core line at the lifts, full height.
    const core = side === -1 ? LEFT_CORE : RIGHT_CORE
    wall(core[0] + (side === -1 ? 8 : 0), core[1] - (side === -1 ? 6 : 0), -0.24, h, 'dark', -0.6, 1.3)

    const rampSide = side === -1 && index >= 1 && index <= RAMP.topIndex
    const runs: Array<[number, number]> = []
    const cut0 = core[0] + (side === -1 ? 8 : 0)
    const cut1 = core[1] - (side === -1 ? 6 : 0)
    const from = rampSide && index <= 12 ? RAMP_LINE : 0
    if (from < cut0) runs.push([from, cut0])
    runs.push([cut1, PLATE_D])

    if (rampSide && index <= 12) {
      // The ramp shows through an open frame at the rear left.
      wall(0, RAMP_LINE, -0.34, 0.95, 'slab', -0.6, 0.6)
      for (let i = 0; i < 4; i += 1) wall(2 + i * 28, 4.4 + i * 28, 0.95, h, 'concrete', -1, 0.3)
    }

    for (const [z0, z1] of runs) {
      if (band === 'glazed') {
        // The first 34′ are the frameless corner shop; behind it, black piers
        // with a light line down each, and big panes between.
        const corner = z1 === PLATE_D ? PLATE_D - 34 : z1
        wall(z0, z1, 0.1, h - 0.34, 'glassFront', -0.5, -0.36)
        wall(z0, z1, -0.24, 0.1, 'dark')
        if (index === STREET_INDEX) wall(z0, z1, h - 0.34, h - 0.04, z1 === PLATE_D ? 'slab' : 'dark', -1.2, 0.3)
        else wall(z0, z1, h - 0.34, h, 'dark', -1.2, 1.6)
        if (z1 === PLATE_D) {
          wall(PLATE_D - 0.3, PLATE_D, 0, h, 'dark', -0.8, -0.1)
          wall(corner - 0.3, corner, 0, h, 'dark', -0.8, -0.1)
        }
        const n = Math.max(1, Math.round((corner - z0) / 15))
        for (let i = 0; i <= n; i += 1) {
          const z = z0 + ((corner - z0) * i) / n
          wall(Math.max(z0, z - 1.5), Math.min(corner, z + 1.5), -0.24, h, 'dark', -0.8, 0.75)
          if (i > 0) wall(z - 1.75, z - 1.6, -0.24, h - 0.34, 'glow', 0.3, 0.6)
        }
        continue
      }
      if (band === 'open') {
        wall(z0, z1, -0.34, 1.0, 'slab', -0.6, 0.7)
        const n = Math.max(1, Math.round((z1 - z0) / 28.3))
        for (let i = 0; i <= n; i += 1) {
          const z = z0 + ((z1 - z0) * i) / n
          wall(Math.max(z0, z - 1.2), Math.min(z1, z + 1.2), 1.0, h - 0.34, 'concrete', -1.2, 0.2)
        }
        if (index === 8 || index >= 11) wall(z0, z1, 1.0, h - 0.34, 'glass', -0.4, -0.2)
        // Lit soffit: brightest on the deck that meets the stone below
        if (index === 8 || index === 12) {
          for (let i = 0; i < n; i += 1) {
            const a = z0 + ((z1 - z0) * i) / n
            const b = z0 + ((z1 - z0) * (i + 1)) / n
            wall(a + 2, b - 2, h - 0.42, h - 0.3, 'glow', -4.2, -2.2)
          }
        }
        if (index === 9 || index === 12) {
          const z = z0 + (z1 - z0) * (0.55 + 0.2 * hash(index + side))
          wall(z, Math.min(z1, z + 13), -0.6, 1.25, 'green', 0.6, 1.4)
        }
        continue
      }
      // Stone panels with tall slot windows and light lines that carry over
      // two storeys, staggered from bay to bay. Behind each slot the ceiling
      // of every storey shows as a warm band, as in the side render.
      const module = 5.6
      const n = Math.max(1, Math.round((z1 - z0) / module))
      const step = (z1 - z0) / n
      const pairRow = Math.floor((index - 3) / 2)
      for (let i = 0; i < n; i += 1) {
        const a = z0 + i * step
        const b = a + step
        const key = i + Math.round(z0) * 3 + (side + 2) * 211
        const roll = hash(key * 1.7 + (pairRow + (i % 3)) * 13.1)
        if (index < 21 ? roll > (index >= 17 ? 0.6 : 0.74) : roll > 0.66) {
          // Slots differ in width: narrow, middling, or nearly the whole bay
          const size = hash(key * 5.9)
          const left = size > 0.66 ? 0.1 : size > 0.33 ? 0.26 : 0.42
          const right = size > 0.66 ? 0.08 : 0.2
          wall(a, a + step * left, -0.24, h - 0.02, 'stone', -0.3, 0.7)
          wall(b - step * right, b, -0.24, h - 0.02, 'stone', -0.3, 0.7)
          // Plastered reveals inside, so no bare stone shows in a room
          for (const [p, q] of [[a, a + step * left], [b - step * right, b]]) {
            put(side === -1 ? box(0.3, 0.42, p, q) : box(PLATE_W - 0.42, PLATE_W - 0.3, p, q), 0, h - 0.26, 'plaster', { layer: 'inside' })
          }
          const lit = hash(key * 3.3 + index) > 0.4
          wall(a + step * left, b - step * right, -0.24, h - 0.9, 'glassTint', -0.2, 0)
          wall(a + step * left, b - step * right, h - 0.9, h - 0.34, lit ? 'glow' : 'glassLit', -0.25, -0.05)
          wall(a + step * left, b - step * right, h - 0.34, h - 0.02, 'dark', -0.2, 0.05)
          if (size > 0.5) wall(b - step * right - 0.16, b - step * right, -0.24, h - 0.02, 'glow', 0.1, 0.5)
        } else {
          const out = 0.7 + (roll > 0.4 ? 0.25 : 0)
          wall(a, b, -0.24, h - 0.02, 'stone', -0.3, out)
          put(side === -1 ? box(0.3, 0.42, a, b) : box(PLATE_W - 0.42, PLATE_W - 0.3, a, b), 0, h - 0.26, 'plaster', { layer: 'inside' })
          if (roll < 0.1) wall(a + step * 0.44, a + step * 0.52, -0.24, h - 0.02, 'glow', out - 0.05, out + 0.06)
          else if (roll < 0.24) wall(a + step * 0.42, a + step * 0.54, -0.24, h - 0.02, 'dark', out - 0.05, out + 0.03)
        }
      }
    }
  }

  // Rear elevation: plain stone with a service grid.
  const rearY0 = band === 'under' ? -0.24 : -0.24
  put(box(0, PLATE_W, -1, 0), rearY0, band === 'open' ? 1 : h, band === 'under' ? 'concrete' : 'stone', { ...S, solid: true })
  if (band !== 'under' && band !== 'open') {
    for (let i = 0; i < 8; i += 1) {
      put(box(8 + i * 11, 11 + i * 11, -1.1, -0.9), 0.8, h - 0.7, hash(index * 9 + i) > 0.6 ? 'glassLit' : 'glassTint', S)
    }
  }
}

/* ------------------------------------------------------------------ */
/* Cores                                                                */
/* ------------------------------------------------------------------ */

function addCores(index: number, put: Put, box: BoxFn, top: number) {
  // Passenger lifts: shaft walls, with a door opening for each car. The door
  // leaves themselves move, so they belong to the lift simulation.
  const lifts = LIFTS.filter((lift) => lift.stops.includes(index))
  for (const lift of lifts) {
    const s = lift.shaft
    const shop = Boolean(lift.shop)
    const mat: Mat = shop ? 'glass' : 'plaster'
    const t = 0.35
    const wall = (r: Rect, y1 = top) => put(r, 0, y1, mat, { solid: true })
    if (lift.door === '+z') {
      const mid = (s.x0 + s.x1) / 2
      wall(box(s.x0 - t, s.x0, s.z0, s.z1))
      wall(box(s.x1, s.x1 + t, s.z0, s.z1))
      wall(box(s.x0 - t, s.x1 + t, s.z0 - t, s.z0))
      put(box(s.x0 - t, mid - 1.8, s.z1, s.z1 + t), 0, top, 'dark', { solid: true })
      put(box(mid + 1.8, s.x1 + t, s.z1, s.z1 + t), 0, top, 'dark', { solid: true })
      put(box(mid - 1.8, mid + 1.8, s.z1, s.z1 + t), 2.2, top, 'dark')
      put(box(mid - 1.95, mid - 1.74, s.z1 - 0.06, s.z1 + t + 0.12), 0, 2.3, 'bronze')
      put(box(mid + 1.74, mid + 1.95, s.z1 - 0.06, s.z1 + t + 0.12), 0, 2.3, 'bronze')
      put(box(mid - 1.97, mid + 1.97, s.z1 - 0.08, s.z1 + t + 0.14), 2.18, 2.34, 'bronze')
      put(box(mid + 2.3, mid + 2.6, s.z1 + t, s.z1 + t + 0.08), 1, 1.25, 'glow')
    } else {
      const mid = (s.z0 + s.z1) / 2
      const doorX = lift.door === '+x' ? s.x1 : s.x0
      const backX = lift.door === '+x' ? s.x0 : s.x1
      const at = (x: number) => (x === s.x0 ? [x - t, x] : [x, x + t])
      const [d0, d1] = at(doorX)
      const [b0, b1] = at(backX)
      wall(box(b0, b1, s.z0 - t, s.z1 + t))
      wall(box(s.x0, s.x1, s.z0 - t, s.z0))
      wall(box(s.x0, s.x1, s.z1, s.z1 + t))
      wall(box(d0, d1, s.z0 - t, mid - 1.7))
      wall(box(d0, d1, mid + 1.7, s.z1 + t))
      put(box(d0, d1, mid - 1.7, mid + 1.7), 2.2, top, 'glass')
      for (const z of [s.z0 - t, s.z1, mid - 1.8, mid + 1.6]) put(box(d0 - 0.05, d1 + 0.05, z, z + 0.2), 0, top, 'bronze')
    }
  }
  if (index >= 1 && index < ROOF_INDEX) {
    // Lift lobby finish
    put(box(0.8, 23.4, 191.6, 199.2), 0, 0.014, 'floorWood', { layer: 'inside' })
    put(box(2, 22, 195.2, 195.6), top - 0.06, top - 0.02, 'glow', { layer: 'inside' })
  }

  // Dog-leg stairs
  for (const stair of STAIRS) {
    const { rect } = stair
    const openX = stair.open === 1 ? rect.x1 : rect.x0
    const farX = stair.open === 1 ? rect.x0 : rect.x1
    const back = stair.open === 1 ? box(farX - 0.4, farX, rect.z0, rect.z1) : box(farX, farX + 0.4, rect.z0, rect.z1)
    put(back, 0, top, 'plaster', { solid: true })
    put(box(rect.x0, rect.x1, rect.z0 - 0.4, rect.z0), 0, top, 'plaster', { solid: true })
    put(box(rect.x0, rect.x1, rect.z1, rect.z1 + 0.4), 0, top, 'plaster', { solid: true })
    const laneX: [number, number] = stair.open === 1 ? [farX + STAIR_LANDING, openX] : [openX, farX - STAIR_LANDING]
    put(box(laneX[0], laneX[1], stair.laneA[0] - 0.12, stair.laneA[0] + 0.12), 0, index === ROOF_INDEX ? 1.1 : top, 'plaster', { solid: true })
    if (index <= STAIR_TOP_INDEX) {
      const h = STACK[index].h
      const run = rect.x1 - rect.x0 - STAIR_LANDING - 1.6
      const n = 11
      for (let k = 0; k < n; k += 1) {
        const a = 1.6 + (run * k) / n
        const b = 1.6 + (run * (k + 1)) / n
        const xs: [number, number] = stair.open === 1 ? [rect.x1 - b, rect.x1 - a] : [rect.x0 + a, rect.x0 + b]
        const up = (h / 2) * ((k + 1) / n)
        put(box(xs[0], xs[1], stair.laneA[0], stair.laneA[1]), Math.max(0, up - 0.34), up, 'slab')
        put(box(xs[0], xs[1], stair.laneB[0], stair.laneB[1]), h - up - 0.18, h - up + 0.16, 'slab')
      }
      put(stair.open === 1 ? box(rect.x0, rect.x0 + STAIR_LANDING, rect.z0, rect.z1) : box(rect.x1 - STAIR_LANDING, rect.x1, rect.z0, rect.z1), h / 2 - 0.2, h / 2, 'slab')
      const lip = stair.open === 1 ? box(rect.x1 - 1.6, rect.x1, rect.z0, stair.laneB[1]) : box(rect.x0, rect.x0 + 1.6, rect.z0, stair.laneB[1])
      put(lip, h - 0.2, h, 'slab')
      if (index > 0) put(stair.open === 1 ? box(rect.x1 - 1.6, rect.x1, stair.laneA[0], stair.laneA[1]) : box(rect.x0, rect.x0 + 1.6, stair.laneA[0], stair.laneA[1]), -0.2, 0, 'slab')
      put(box(rect.x0 + 6, rect.x0 + 9, rect.z1 - 0.12, rect.z1), top - 0.5, top - 0.35, 'glow', { layer: 'inside' })
    }
    if (index === 0) {
      // Nobody walks in underneath the lowest flight.
      const foot = stair.open === 1 ? box(openX - 0.3, openX, stair.laneB[0], stair.laneB[1]) : box(openX, openX + 0.3, stair.laneB[0], stair.laneB[1])
      put(foot, 0, 1.6, 'plaster', { solid: true })
    }
  }

  // Ramp core, guards and the wall that closes the ramp off from the units
  if (index <= RAMP.topIndex) {
    const c = RAMP.core
    put(c, 0, top, 'concrete', { solid: true })
    for (const z of [35, 41, 47, 53]) {
      put(box(c.x1, c.x1 + 0.15, z, z + 3.6), 0, 2.2, 'bronze')
    }
    put(box(0, 38, RAMP.hole.z1, RAMP.hole.z1 + 0.6), 0, top, 'plaster', { solid: true })
    // Kerbed posts at the two mouths
    for (const z of [RAMP.hole.z1 - 0.7, c.z1, c.z0 - 0.7]) {
      put(box(37.4, 38.1, z, z + 0.7), 0, top, 'dark', { solid: true })
    }
    put(box(37.4, 38.1, RAMP.hole.z0 - 0.7, RAMP.hole.z0), 0, top, 'dark', { solid: true })
    // Behind the outer curve
    put(box(0, 38, RAMP.hole.z0 - 0.7, RAMP.hole.z0), 0, index === 0 ? 0.02 : 1.05, 'slab', { solid: index !== 0 })
    if (index === RAMP.topIndex) put(box(37.4, 38, 63, 88), 0, 1.1, 'glass', { solid: true })
    // Overhead signs
    if (index < RAMP.topIndex) put(box(37.2, 37.5, 68, 84), top - 0.62, top - 0.2, 'glow', { layer: 'inside' })
  }
}

function addVoidRails(index: number, put: Put, box: BoxFn) {
  const rail = (r: Rect) => put(r, 0, 1.08, 'glass', { solid: true })
  if (hasFrontVoid(index)) {
    const v = FRONT_VOID
    rail(box(v.x0 - 0.2, v.x0, v.z0, v.z1))
    rail(box(v.x1, v.x1 + 0.2, v.z0, v.z1))
    rail(box(v.x0, v.x1, v.z0 - 0.2, v.z0))
  }
  if (hasCentralVoid(index)) {
    for (const v of CENTRAL_VOIDS) {
      rail(box(v.x0 - 0.2, v.x0, v.z0, v.z1))
      rail(box(v.x1, v.x1 + 0.2, v.z0, v.z1))
      rail(box(v.x0, v.x1, v.z0 - 0.2, v.z0))
      rail(box(v.x0, v.x1, v.z1, v.z1 + 0.2))
    }
  }
  for (const pair of SHOP_PAIRS) {
    const s = pair.stair
    const inner = pair.side === -1 ? box(s.x1, s.x1 + 0.2, s.z0, s.z1) : box(s.x0 - 0.2, s.x0, s.z0, s.z1)
    if (index === pair.lowerIndex) {
      const h = STACK[index].h
      const n = 20
      const len = s.z1 - s.z0
      for (let k = 0; k < n; k += 1) {
        const z1 = s.z1 - (len * k) / n
        const z0 = s.z1 - (len * (k + 1)) / n
        const up = (h * (k + 1)) / n
        put(box(s.x0, s.x1, z0, z1), up - 0.1, up, 'floorWood')
        // Stepped glass balustrade and its bronze rail follow the flight.
        put({ ...inner, z0, z1 }, Math.max(0, up - 0.25), up + 0.92, 'glass')
        put({ ...inner, z0, z1 }, up + 0.92, up + 0.98, 'bronze')
      }
      // Sides stay open at the foot (z1); the head end is closed underneath.
      const low = { ...inner, z1: s.z1 - 3.4 }
      put(low, 0, 1.0, 'glass', { solid: true })
      put(box(s.x0, s.x1, s.z0 - 0.2, s.z0), 0, 0.02, 'dark', { solid: true })
    }
    if (index === pair.lowerIndex + 1) {
      rail(inner)
      rail(box(s.x0, s.x1, s.z1, s.z1 + 0.2))
    }
  }
}

/* ------------------------------------------------------------------ */
/* Shops and residences: party walls, fronts, then the furniture         */
/* ------------------------------------------------------------------ */

const DOOR_FT = 5
/** Centres of the heavy inner columns on L01 and L02, along the hall. */
const HALL_COLUMNS = [30, 58, 86, 114.3, 142.5, 170.7, 198.9, 227.2, 252.3]

/** Where a unit's door onto the passage is, along z. */
export function unitDoor(bay: UnitBay, index: number): [number, number] {
  const r = bay.rect
  const wide = r.x1 - r.x0 > 90
  const front = hasFrontVoid(index) && r.z1 > FRONT_VOID.z0 ? FRONT_VOID.z0 : r.z1
  // On the ground floor the hall ends where the entrance steps begin.
  const last = index === STREET_INDEX ? Math.min(front, ENTRY_VOID.z0) : front
  const half = Math.min(DOOR_FT / 2, (front - r.z0) / 2 - 1)
  let mid = wide ? 47 : (r.z0 + front) / 2
  // On the first two levels a heavy column stands on this line every 28 feet:
  // where one is in the way, the door moves along to the nearest clear stretch.
  if (index <= STREET_INDEX && !wide) {
    const free = (m: number) => m - half > r.z0 + 0.5 && m + half < last - 0.5 && HALL_COLUMNS.every((c) => Math.abs(m - c) > half + 1.25 + 0.3)
    for (let step = 0; step < 14 && !free(mid); step += 0.25) {
      const near = [mid - step, mid + step].find(free)
      if (near !== undefined) mid = near
    }
  }
  return [mid - half, mid + half]
}

function partyWalls(index: number, bay: UnitBay, top: number, put: Put, box: BoxFn, front: Mat) {
  const r = bay.rect
  const wide = r.x1 - r.x0 > 90
  const door = unitDoor(bay, index)
  const T = 0.25
  const notch = hasFrontVoid(index) && r.z1 > FRONT_VOID.z0 && !wide

  if (wide) {
    put(box(r.x0, door[0], r.z0 - T, r.z0 + T), 0, top, front, { solid: true })
    put(box(door[1], r.x1, r.z0 - T, r.z0 + T), 0, top, front, { solid: true })
    return
  }
  if (index === 0 && r.x0 === 0 && r.x1 > 50) {
    // Rear unit on Level 01: front along its long side, low enough to clear
    // the ramp passing over it.
    put(box(r.x0, 44, r.z1 - T, r.z1 + T), 0, 2.1, front, { solid: true })
    put(box(50, r.x1, r.z1 - T, r.z1 + T), 0, 2.1, front, { solid: true })
    put(box(r.x1 - T, r.x1 + T, r.z0, r.z1), 0, top, 'plaster', { solid: true })
    return
  }
  // Rear party wall (the front one belongs to the neighbour, or is glass).
  put(box(r.x0, r.x1, r.z0 - T, r.z0 + T), 0, top, 'plaster', { solid: true })
  if (r.z1 < PLATE_D - 1) put(box(r.x0, r.x1, r.z1 - T, r.z1 + T), 0, top, 'plaster', { solid: true })
  // Inner front onto the passage
  const ix = bay.side === -1 ? r.x1 : r.x0
  const zEnd = notch ? FRONT_VOID.z0 : r.z1
  put(box(ix - T, ix + T, r.z0, door[0]), 0, top, front, { solid: true })
  put(box(ix - T, ix + T, door[1], zEnd), 0, top, front, { solid: true })
  put(box(ix - T, ix + T, door[0], door[1]), 2.4, top, front === 'glass' ? 'glass' : 'plaster')
  // The door posts stand a little proud of the wall ends, so the two never share a face.
  for (const z of [r.z0, door[0] - 0.14, door[1] - 0.06, zEnd - 0.2]) {
    put(box(ix - T - 0.08, ix + T + 0.08, z, z + 0.2), 0, front === 'glass' ? top : 2.4, front === 'glass' ? 'dark' : 'bronze')
  }
  if (notch) {
    const vx = bay.side === -1 ? FRONT_VOID.x0 : FRONT_VOID.x1
    put(box(vx - T, vx + T, FRONT_VOID.z0, r.z1), 0, top, 'glass', { solid: true })
    if (Math.abs(ix - vx) > 0.6) {
      put(box(Math.min(ix, vx), Math.max(ix, vx), FRONT_VOID.z0 - T, FRONT_VOID.z0 + T), 0, top, 'glass', { solid: true })
    }
  }
}

function buildShop(index: number, bay: UnitBay, top: number, put: Put, box: BoxFn, place: Place) {
  partyWalls(index, bay, top, put, box, 'glass')
  const r = bay.rect
  const rear = index === 0 && r.x1 > 50 && r.x0 === 0
  if (!rear) {
    // Fascia over the shopfront
    const ix = bay.side === -1 ? r.x1 : r.x0
    const zEnd = hasFrontVoid(index) && r.z1 > FRONT_VOID.z0 ? FRONT_VOID.z0 : r.z1
    if (r.x1 - r.x0 < 90) {
      const out = bay.side === -1 ? box(ix, ix + 0.5, r.z0 + 0.4, zEnd - 0.4) : box(ix - 0.5, ix, r.z0 + 0.4, zEnd - 0.4)
      put(out, 2.62, 3.12, 'dark')
      const strip = bay.side === -1 ? box(ix + 0.5, ix + 0.56, r.z0 + 1, zEnd - 1) : box(ix - 0.56, ix - 0.5, r.z0 + 1, zEnd - 1)
      put(strip, 2.6, 2.64, 'glow')
    }
  }
  const pair = SHOP_PAIRS.find((p) => p.lower === bay.unit.id || p.upper === bay.unit.id)
  if (pair) {
    // A brass portal round the doorway, its two glass leaves standing open
    const [a, b] = unitDoor(bay, index)
    const s = bay.side
    const ix = s === -1 ? r.x1 : r.x0
    const across = (from: number, to: number, z0: number, z1: number) => (s === -1 ? box(ix - to, ix - from, z0, z1) : box(ix + from, ix + to, z0, z1))
    for (const z of [a - 0.42, b]) put(across(-0.42, 0.4, z, z + 0.42), 0, 2.62, 'bronze')
    put(across(-0.42, 0.4, a - 0.42, b + 0.42), 2.4, 2.62, 'bronze')
    for (const [z, h] of [[a + 0.06, a + 0.24], [b - 0.14, b - 0.32]]) {
      put(across(0.4, 2.7, z, z + 0.08), 0.03, 2.36, 'glass')
      put(across(2.3, 2.42, Math.min(z, h), Math.max(z, h)), 0.8, 1.5, 'bronze')
    }
    put(across(-3.6, -0.6, a + 0.2, b - 0.2), 0.024, 0.034, 'paint', { color: '#5a1f22', layer: 'inside' })
  }
  furnishShop({ index, bay, top, put, pair, place, door: unitDoor(bay, index), parts: unitParts(r, index) })
}

function buildResidence(index: number, bay: UnitBay, top: number, put: Put, box: BoxFn, place: Place) {
  partyWalls(index, bay, top, put, box, 'plaster')
  furnishResidence({ index, bay, top, put, place, parts: unitParts(bay.rect, index) })
}

/* ------------------------------------------------------------------ */
/* Roof                                                                 */
/* ------------------------------------------------------------------ */

function buildRoof(put: Put, box: BoxFn) {
  const S = { layer: 'shell' as const }
  // Deep charcoal crown that oversails the top floor on all four sides.
  put(box(-5, PLATE_W + 5, PLATE_D, PLATE_D + 6), 0.2, 2.6, 'dark', { ...S, solid: true })
  put(box(-5, PLATE_W + 5, -6, 0), 0.2, 2.6, 'dark', { ...S, solid: true })
  put(box(-5, 0, 0, PLATE_D), 0.2, 2.6, 'dark', { ...S, solid: true })
  put(box(PLATE_W, PLATE_W + 5, 0, PLATE_D), 0.2, 2.6, 'dark', { ...S, solid: true })
  put(box(-4.6, PLATE_W + 4.6, PLATE_D + 5.4, PLATE_D + 5.6), 0.12, 0.2, 'glow', S)
  // Lift and stair heads
  put(box(0.2, 25, 171, 191.5), 2.9, 3.15, 'dark')
  put(box(69.5, 94, 73.6, 84.4), 2.9, 3.15, 'dark')
  // The 70′ × 70′ helipad in the middle of the plate.
  const disc = (r: number, y0: number, y1: number, color: string) =>
    put(box(47 - r, 47 + r, 128 - r, 128 + r), y0, y1, 'paint', { color, shape: 'cyl' })
  disc(34, 0, 0.1, '#e9e4d6')
  disc(33.2, 0.1, 0.11, '#4a5358')
  disc(24, 0.11, 0.12, '#e8c884')
  disc(23, 0.12, 0.13, '#4a5358')
  const white = { color: '#f4f0e4' }
  put(box(39, 42, 117, 139), 0.13, 0.14, 'paint', white)
  put(box(52, 55, 117, 139), 0.13, 0.14, 'paint', white)
  put(box(42, 52, 126.5, 129.5), 0.13, 0.14, 'paint', white)
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2
    const x = 47 + Math.cos(a) * 35.6
    const z = 128 + Math.sin(a) * 35.6
    put(box(x - 0.5, x + 0.5, z - 0.5, z + 0.5), 0, 0.22, 'glow', { shape: 'cyl' })
  }
  // Roof garden towards the boulevard
  for (const [x0, x1] of [[4, 34], [60, 90]]) {
    put(box(x0, x1, 246, 251), 0, 0.55, 'slab', { solid: true })
    for (let x = x0 + 1; x < x1 - 2; x += 3.4) put(box(x, x + 3.6, 246.2, 250.8), 0.4, 1.3 + hash(x) * 0.7, 'green', { shape: 'ball' })
  }
  // Four generators at the rear: three 1,000 kW and one 500 kW.
  for (let i = 0; i < 4; i += 1) {
    const x = 8 + i * 12
    put(box(x, x + 8, 10, i === 3 ? 22 : 28), 0, 2.3, 'paint', { solid: true, color: '#59656c' })
    put(box(x + 2.6, x + 5.4, 11, 14), 2.3, 3.1, 'paint', { color: '#2d3438' })
  }
  // Two 15,000-gallon tanks, rear right.
  for (const z of [6, 24]) put(box(66, 86, z, z + 14), 0, 2.4, 'paint', { solid: true, color: '#8d9aa1' })
}

export const TOTAL_LEVELS = FLOORS.length
