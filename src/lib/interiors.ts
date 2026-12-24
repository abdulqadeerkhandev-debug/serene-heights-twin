import { TV_SET } from './tvSet'
import type { ItemName, Layer, Mat, Part, Place } from './levelParts'
import type { Rect, ShopPair, UnitBay } from './towerLayout'

/**
 * Furniture, laid out by rule.
 *
 * None of this is on the sanctioned drawings: the sheets show empty units. The
 * layouts are illustrative, and the residence palette follows the interiors
 * printed in the developer's June 2026 catalogue (herringbone oak floor, green
 * velvet seating, lit arched niches, slatted timber wall, warm cove lighting).
 *
 * Each unit is furnished in its own frame, in feet: `u` runs along the passage,
 * `v` runs from the unit's front door to the outside wall. Heights are metres.
 */

export type Put = (
  rect: Rect,
  y0: number,
  y1: number,
  mat: Mat,
  opts?: { layer?: Layer; solid?: boolean; color?: string; shape?: Part['shape']; hidden?: boolean },
) => void

type Local = (
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  y0: number,
  y1: number,
  mat: Mat,
  opts?: { solid?: boolean; color?: string; shape?: Part['shape']; hidden?: boolean },
) => void

const hash = (n: number): number => {
  const x = Math.sin(n * 91.345 + 47.853) * 43758.5453
  return x - Math.floor(x)
}

const seedOf = (code: string): number => {
  let n = 7
  for (let i = 0; i < code.length; i += 1) n = (n * 31 + code.charCodeAt(i)) % 9973
  return n
}

function localFrame(bay: UnitBay, put: Put): Local {
  const r = bay.rect
  return (u0, u1, v0, v1, y0, y1, mat, opts = {}) => {
    const rect: Rect =
      bay.side === -1
        ? { x0: r.x1 - v1, x1: r.x1 - v0, z0: r.z0 + u0, z1: r.z0 + u1 }
        : { x0: r.x0 + v0, x1: r.x0 + v1, z0: r.z0 + u0, z1: r.z0 + u1 }
    put(rect, y0, y1, mat, { layer: 'inside', ...opts })
  }
}

type Way = 'u-' | 'u+' | 'v-' | 'v+'
type Stand = (name: ItemName, u: number, v: number, faces: Way, o?: { y?: number; s?: number; sx?: number; sy?: number; sz?: number; block?: [number, number] }) => void

/** Real furniture in the unit's own frame. `block` is the half size, in feet, that people walk round. */
function localItems(bay: UnitBay, L: Local, place: Place): Stand {
  const r = bay.rect
  return (name, u, v, faces, { y = 0.02, s = 1, sx = s, sy = s, sz = s, block } = {}) => {
    const out = bay.side === -1 ? -Math.PI / 2 : Math.PI / 2
    const yaw = faces === 'u+' ? 0 : faces === 'u-' ? Math.PI : faces === 'v+' ? out : -out
    place({ name, fx: bay.side === -1 ? r.x1 - v : r.x0 + v, fz: r.z0 + u, y, yaw, sx, sy, sz })
    if (block) L(u - block[0], u + block[0], v - block[1], v + block[1], 0, 0.6, 'paint', { solid: true, hidden: true })
  }
}

const paint = (color: string, solid = false, shape?: Part['shape']) => ({ color, solid, shape })

/* ------------------------------------------------------------------ */
/* Pieces                                                               */
/* ------------------------------------------------------------------ */

function chair(L: Local, u: number, v: number, color: string, back: 'u-' | 'u+' | 'v-' | 'v+') {
  L(u - 0.75, u + 0.75, v - 0.75, v + 0.75, 0.42, 0.5, 'paint', paint(color))
  for (const [a, b] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) {
    L(u + a - 0.07, u + a + 0.07, v + b - 0.07, v + b + 0.07, 0, 0.42, 'paint', paint('#2a2622'))
  }
  const t = 0.14
  if (back === 'u-') L(u - 0.75, u - 0.75 + t, v - 0.7, v + 0.7, 0.5, 0.88, 'paint', paint(color))
  if (back === 'u+') L(u + 0.75 - t, u + 0.75, v - 0.7, v + 0.7, 0.5, 0.88, 'paint', paint(color))
  if (back === 'v-') L(u - 0.7, u + 0.7, v - 0.75, v - 0.75 + t, 0.5, 0.88, 'paint', paint(color))
  if (back === 'v+') L(u - 0.7, u + 0.7, v + 0.75 - t, v + 0.75, 0.5, 0.88, 'paint', paint(color))
}

function plant(L: Local, u: number, v: number, tall = 1.5) {
  L(u - 0.6, u + 0.6, v - 0.6, v + 0.6, 0, 0.42, 'paint', paint('#d9d4c8', false, 'cyl'))
  L(u - 0.1, u + 0.1, v - 0.1, v + 0.1, 0.4, tall * 0.7, 'wood', { shape: 'cyl' })
  for (const [a, b, y, r] of [[0, 0, 0.86, 1.2], [0.7, 0.4, 0.66, 0.8], [-0.7, -0.3, 0.72, 0.85], [0.1, -0.7, 0.6, 0.7]]) {
    L(u + a - r, u + a + r, v + b - r, v + b + r, tall * y - r * 0.2, tall * y + r * 0.26, 'green', { shape: 'ball' })
  }
}

function cafeTable(L: Local, u: number, v: number, color: string) {
  L(u - 1.15, u + 1.15, v - 1.15, v + 1.15, 0.72, 0.76, 'paint', paint('#e6e0d4', false, 'cyl'))
  L(u - 0.2, u + 0.2, v - 0.2, v + 0.2, 0, 0.72, 'paint', paint('#2a2622', false, 'cyl'))
  chair(L, u - 2, v, color, 'u-')
  chair(L, u + 2, v, color, 'u+')
}

function mannequin(L: Local, u: number, v: number, dress: string) {
  L(u - 0.6, u + 0.6, v - 0.6, v + 0.6, 0, 0.06, 'paint', paint('#1c1c1c', false, 'cyl'))
  L(u - 0.32, u + 0.32, v - 0.3, v + 0.3, 0.06, 0.95, 'paint', paint(dress, false, 'cone'))
  L(u - 0.55, u + 0.55, v - 0.5, v + 0.5, 0.5, 1.02, 'paint', paint(dress, false, 'cone'))
  L(u - 0.48, u + 0.48, v - 0.32, v + 0.32, 0.95, 1.5, 'paint', paint(dress, false, 'ball'))
  L(u - 0.12, u + 0.12, v - 0.12, v + 0.12, 1.42, 1.6, 'paint', paint('#efe6d8', false, 'cyl'))
  L(u - 0.27, u + 0.27, v - 0.3, v + 0.3, 1.55, 1.82, 'paint', paint('#efe6d8', false, 'ball'))
}

/** A white display figure standing at height `y`. */
function figure(L: Local, u: number, v: number, y: number) {
  const white = '#f7f5f0'
  for (const s of [-0.16, 0.16]) L(u - 0.13, u + 0.13, v + s - 0.13, v + s + 0.13, y, y + 0.86, 'paint', paint(white, false, 'cyl'))
  L(u - 0.32, u + 0.32, v - 0.42, v + 0.42, y + 0.78, y + 1.12, 'paint', paint(white, false, 'ball'))
  L(u - 0.26, u + 0.26, v - 0.34, v + 0.34, y + 0.98, y + 1.5, 'paint', paint(white, false, 'ball'))
  for (const s of [-0.52, 0.52]) L(u - 0.09, u + 0.09, v + s - 0.09, v + s + 0.09, y + 0.8, y + 1.42, 'paint', paint(white, false, 'cyl'))
  L(u - 0.09, u + 0.09, v - 0.09, v + 0.09, y + 1.42, y + 1.6, 'paint', paint(white, false, 'cyl'))
  L(u - 0.24, u + 0.24, v - 0.22, v + 0.22, y + 1.55, y + 1.84, 'paint', paint(white, false, 'ball'))
}

function rail(L: Local, u0: number, u1: number, v: number, seed: number) {
  L(u0, u1, v - 0.05, v + 0.05, 1.5, 1.54, 'bronze')
  L(u0, u0 + 0.1, v - 0.05, v + 0.05, 0, 1.54, 'bronze')
  L(u1 - 0.1, u1, v - 0.05, v + 0.05, 0, 1.54, 'bronze')
  const tones = ['#e8e1d3', '#3d4a45', '#8a6a4a', '#20262c', '#b7a489', '#6d2f2f']
  for (let u = u0 + 0.4, i = 0; u < u1 - 0.4; u += 0.42, i += 1) {
    L(u, u + 0.26, v - 0.65, v + 0.65, 0.55, 1.46, 'paint', paint(tones[Math.floor(hash(seed + i) * tones.length)]))
  }
}

function sofa(L: Local, u0: number, u1: number, v0: number, v1: number, back: 'u-' | 'u+' | 'v-' | 'v+', color: string) {
  L(u0, u1, v0, v1, 0.1, 0.42, 'paint', paint(color, true))
  const t = 0.7
  if (back === 'u-') L(u0, u0 + t, v0, v1, 0.42, 0.82, 'paint', paint(color))
  if (back === 'u+') L(u1 - t, u1, v0, v1, 0.42, 0.82, 'paint', paint(color))
  if (back === 'v-') L(u0, u1, v0, v0 + t, 0.42, 0.82, 'paint', paint(color))
  if (back === 'v+') L(u0, u1, v1 - t, v1, 0.42, 0.82, 'paint', paint(color))
  const alongU = back === 'v-' || back === 'v+'
  if (alongU) {
    L(u0, u0 + 0.5, v0, v1, 0.42, 0.62, 'paint', paint(color))
    L(u1 - 0.5, u1, v0, v1, 0.42, 0.62, 'paint', paint(color))
  } else {
    L(u0, u1, v0, v0 + 0.5, 0.42, 0.62, 'paint', paint(color))
    L(u0, u1, v1 - 0.5, v1, 0.42, 0.62, 'paint', paint(color))
  }
  const pillow = '#e8dcc4'
  const pu = back === 'u+' ? u1 - 1.4 : u0 + 0.8
  const pv = back === 'v+' ? v1 - 1.4 : v0 + 0.8
  L(pu, pu + 0.7, pv, pv + 0.7, 0.44, 0.74, 'paint', paint(pillow, false, 'ball'))
}

function lamp(L: Local, u: number, v: number, y: number) {
  L(u - 0.12, u + 0.12, v - 0.12, v + 0.12, y, y + 0.28, 'bronze', { shape: 'cyl' })
  L(u - 0.42, u + 0.42, v - 0.42, v + 0.42, y + 0.26, y + 0.5, 'glow', { shape: 'cyl' })
}

/* ------------------------------------------------------------------ */
/* Shops                                                                */
/* ------------------------------------------------------------------ */

const SHOP_KINDS = ['Fashion', 'Café', 'Jewellery', 'Electronics', 'Home'] as const
export type ShopKind = (typeof SHOP_KINDS)[number]

export function shopKind(code: string, pair?: ShopPair): ShopKind {
  if (pair) return pair.side === -1 ? 'Café' : 'Fashion'
  return SHOP_KINDS[seedOf(code) % SHOP_KINDS.length]
}

export function furnishShop({
  index,
  bay,
  top,
  put,
  pair,
  parts,
}: {
  index: number
  bay: UnitBay
  top: number
  put: Put
  pair?: ShopPair
  parts: Rect[]
}) {
  const seed = seedOf(bay.unit.id)
  const r = bay.rect
  const wide = r.x1 - r.x0 > 90
  const rear = index === 0 && r.x1 > 50 && r.x0 === 0
  const kind = shopKind(bay.unit.code, pair)
  const floorTone: Record<ShopKind, string> = {
    Fashion: '#cfc6b6',
    Café: '#8a5a3c',
    Jewellery: '#d9d5cc',
    Electronics: '#b9bec2',
    Home: '#b99a72',
  }
  for (const part of parts) {
    // Leave the private stair and lift openings of a pair clear.
    const holes = pair && index === pair.lowerIndex + 1 ? [pair.stair, pair.lift.shaft] : []
    for (const piece of holes.length ? cut(part, holes) : [part]) {
      if (kind === 'Café' || kind === 'Home' || pair) put(piece, 0.004, 0.02, 'floorWood', { layer: 'inside' })
      else put(piece, 0.004, 0.02, 'paint', { layer: 'inside', color: floorTone[kind] })
    }
  }
  if (rear) return

  const L = localFrame(bay, put)
  const D = r.z1 - r.z0
  // The full-width anchor is entered from the rear; treat it as two halves.
  const W = wide ? 44 : r.x1 - r.x0
  const inset = 3
  if (pair) {
    // Hung black track with small spots, as in the showroom render
    const y = top - 0.62
    const [u0, u1, v0, v1] = [D * 0.42, D - inset, inset, W - inset]
    for (const v of [v0, v1]) L(u0, u1, v - 0.07, v + 0.07, y, y + 0.06, 'dark')
    for (const u of [u0, u1]) L(u - 0.07, u + 0.07, v0, v1, y, y + 0.06, 'dark')
    const spot = (u: number, v: number) => {
      L(u - 0.02, u + 0.02, v - 0.02, v + 0.02, y, top, 'dark')
      L(u - 0.13, u + 0.13, v - 0.13, v + 0.13, y - 0.17, y, 'dark', { shape: 'cyl' })
      L(u - 0.1, u + 0.1, v - 0.1, v + 0.1, y - 0.19, y - 0.17, 'glow', { shape: 'cyl' })
    }
    for (let u = u0 + 1; u < u1; u += 2.6) for (const v of [v0, v1]) spot(u, v)
    for (let v = v0 + 2.4; v < v1 - 1; v += 2.6) spot(u1, v)
    // A cove of light over the back half, seen through the glass
    L(2, D * 0.36, 2, W - 2, top - 0.07, top - 0.02, 'glow')
  } else {
    // Ceiling: warm rectangle of light with a dark centre
    L(inset, D - inset, inset, inset + 0.4, top - 0.07, top - 0.02, 'glow')
    L(inset, D - inset, W - inset - 0.4, W - inset, top - 0.07, top - 0.02, 'glow')
  }

  const clear = (u: number, v: number): boolean => {
    if (!pair) return true
    const z = r.z0 + u
    return !(v > W - 10 && z > 203 && z < 245)
  }

  // Back wall: panelling, and a lit logo panel (no real brand is claimed).
  if (!pair) {
    L(0.6, D - 0.6, W - 0.7, W - 0.4, 0, top - 0.3, kind === 'Fashion' ? 'wood' : 'plaster')
    L(D / 2 - 3, D / 2 + 3, W - 0.85, W - 0.7, 1.9, 2.02, 'glow')
  }

  if (kind === 'Café') {
    const green = '#6f8a6c'
    // Counter along the rear party wall
    L(1, 3, 4, Math.min(W - 11, 16), 0, 1.05, 'wood', { solid: true })
    L(0.9, 3.1, 3.9, Math.min(W - 11, 16) + 0.1, 1.05, 1.1, 'paint', paint('#e8e2d6'))
    L(0.3, 0.6, 4, Math.min(W - 11, 16), 1.3, 2.3, 'glow')
    L(1.3, 2.6, 5, 7, 1.1, 1.5, 'paint', paint('#2b2f33'))
    for (let u = 8; u < D - 3; u += 7.5) {
      for (let v = 5; v < W - 3; v += 6.5) if (clear(u, v) && clear(u, v + 2)) cafeTable(L, u, v, green)
    }
    plant(L, D - 2, 2.2)
    if (W > 20) plant(L, 5, W - 2.4)
  } else if (pair) {
    // White stepped plinth with a light line round it, and pale figures
    const v = Math.min(8.4, W / 2)
    const disc = (u: number, w: number, r: number, y0: number, y1: number, mat: Mat, o = {}) =>
      L(u - r, u + r, w - r, w + r, y0, y1, mat, { shape: 'cyl', ...o })
    const white = paint('#f3f1ec', true, 'cyl')
    const u = D - 9
    disc(u - 1.6, v + 0.6, 4, 0, 0.2, 'paint', white)
    disc(u + 2, v - 0.8, 3.2, 0, 0.2, 'paint', white)
    disc(u - 1, v + 0.3, 2.95, 0.2, 0.25, 'glow')
    disc(u - 1, v + 0.3, 2.8, 0.25, 0.48, 'paint', white)
    for (const [du, dv, y] of [[-1.8, 0.8, 0.48], [0, -0.6, 0.48], [2.6, -1.2, 0.2], [-3.9, 2, 0.2]]) figure(L, u + du, v + dv, y)
    rail(L, 3, 9, 2.6, seed)
    if (clear(5, 7)) rail(L, 3, 9, 7, seed + 7)
    for (const [pu, pv] of [[D - 2.2, 2.2], [D - 2.2, W - 2.6], [D - 14.5, 2.2]]) if (clear(pu, pv)) plant(L, pu, pv, 1.7)
    // Stone-framed mirror on the hall side
    L(D - 16.5, D - 13.5, 0.7, 0.95, 0, 2.3, 'slab')
    L(D - 15.8, D - 14.2, 0.95, 1, 0.3, 2.05, 'glassTint')
  } else if (kind === 'Fashion') {
    rail(L, 3, Math.min(D / 2 - 3.4, 13), 2.4, seed)
    for (let v = 7; v < W - 4; v += 5.6) {
      if (clear(3.6, v)) rail(L, 1.2, 5.6, v, seed + v)
      if (clear(D - 4, v)) rail(L, D - 6, D - 1.4, v, seed + v * 3)
    }
    // Centre table with folded stock
    const c = D / 2
    if (clear(c, W * 0.45)) {
      L(c - 2.6, c + 2.6, W * 0.42, W * 0.42 + 3, 0, 0.8, 'paint', paint('#ece6da', true))
      for (let i = 0; i < 6; i += 1) {
        L(c - 2.2 + i * 0.78, c - 1.6 + i * 0.78, W * 0.42 + 0.5, W * 0.42 + 2.3, 0.8, 0.95, 'paint', paint(['#36506a', '#c9b48f', '#7c3b3b', '#e9e4da', '#4d5b4e', '#2a2a2e'][i]))
      }
    }
    const dresses = ['#1d3a4a', '#a23b3b', '#e9dfcb', '#2a2a2e', '#7a5c86']
    for (let i = 0; i < 4; i += 1) {
      const u = D - 3 - i * 2.2
      if (u > D / 2 + 3) mannequin(L, u, 2.4, dresses[(seed + i) % dresses.length])
    }
    if (pair) for (let i = 0; i < 4; i += 1) mannequin(L, D - 3, 6 + i * 3.4, dresses[(seed + i + 1) % dresses.length])
    if (clear(D * 0.72, W * 0.66)) L(D * 0.64, D * 0.84, W * 0.66, W * 0.66 + 2.4, 0, 1.0, 'wood', { solid: true })
  } else if (kind === 'Jewellery') {
    for (const u of [2, D - 4.4]) {
      L(u, u + 2.4, 4, W - 5, 0, 0.86, 'dark', { solid: true })
      L(u + 0.1, u + 2.3, 4.1, W - 5.1, 0.86, 1.08, 'glass')
      for (let v = 5; v < W - 6; v += 1.5) L(u + 0.9, u + 1.4, v, v + 0.5, 0.88, 1.0, 'bronze', { shape: 'ball' })
    }
    const c = D / 2
    L(c - 2.4, c + 2.4, W * 0.5, W * 0.5 + 2.4, 0, 0.86, 'wood', { solid: true })
    L(c - 2.3, c + 2.3, W * 0.5 + 0.1, W * 0.5 + 2.3, 0.86, 1.08, 'glass')
    chair(L, c - 1.4, W * 0.5 - 1.8, '#7d6a4b', 'v-')
    chair(L, c + 1.4, W * 0.5 - 1.8, '#7d6a4b', 'v-')
    plant(L, 2.2, 2.2)
  } else if (kind === 'Electronics') {
    for (let v = 6; v < W - 5; v += 7) {
      L(4, D - 4, v, v + 2.6, 0.72, 0.8, 'floorWood', { solid: true })
      for (const u of [4.4, D - 5]) L(u, u + 0.5, v + 0.4, v + 2.2, 0, 0.72, 'paint', paint('#f0efec'))
      for (let u = 5.4; u < D - 5.4; u += 2.2) {
        L(u, u + 1, v + 0.9, v + 1, 0.8, 1.04, 'paint', paint('#101418'))
        L(u + 0.06, u + 0.94, v + 0.84, v + 0.9, 0.83, 1.02, 'paint', paint(['#3c86c9', '#d7e7f3', '#6fc0a6'][Math.floor(hash(seed + u + v) * 3)]))
      }
    }
    for (let v = 5; v < W - 4; v += 5.4) {
      L(0.35, 0.5, v, v + 4.2, 1.2, 2.0, 'paint', paint('#0d1116'))
      L(0.5, 0.54, v + 0.1, v + 4.1, 1.23, 1.97, 'paint', paint('#27506e'))
    }
  } else {
    // Home: room sets
    sofa(L, 1.4, 4.4, 6, 13, 'u-', '#5d7a63')
    L(5.6, 8, 8, 11, 0, 0.38, 'paint', paint('#1f1d1b', false))
    L(0.8, 10, 5, 14, 0.02, 0.035, 'paint', paint('#ece5d6'))
    const c = Math.max(12, D - 9)
    L(c, c + 6.4, 6, 9.2, 0.7, 0.76, 'wood', { solid: true })
    for (const [u, v, b] of [[c + 1.6, 4.9, 'v-'], [c + 4.8, 4.9, 'v-'], [c + 1.6, 10.3, 'v+'], [c + 4.8, 10.3, 'v+']] as const) chair(L, u, v, '#c7b595', b)
    for (let u = 2; u < D - 6; u += 6) {
      L(u, u + 4.6, W - 2.4, W - 0.8, 0, 2.1, 'wood', { solid: true })
      for (const y of [0.5, 1.0, 1.5]) L(u + 0.4, u + 4.2, W - 2.5, W - 2.3, y, y + 0.28, 'paint', paint(['#d8c8a8', '#7c4d3a', '#40545e'][Math.floor(hash(u + y * 9) * 3)]))
    }
    plant(L, D - 2, 2.2)
  }
}

/* ------------------------------------------------------------------ */
/* Residences                                                           */
/* ------------------------------------------------------------------ */

/**
 * `W` is always 43′ (13.1 m) from passage to window; `D` varies from 16′ to
 * 102′. Wet rooms and the kitchen take the passage side, the living room and
 * bedrooms take the windows.
 */
export function furnishResidence({ bay, top, put, place, parts }: { index: number; bay: UnitBay; top: number; put: Put; place: Place; parts: Rect[] }) {
  for (const part of parts) put(part, 0.004, 0.02, 'floorWood', { layer: 'inside' })
  const L = localFrame(bay, put)
  const I = localItems(bay, L, place)
  const r = bay.rect
  const D = r.z1 - r.z0
  const W = r.x1 - r.x0
  const wall = (u0: number, u1: number, v0: number, v1: number) => L(u0, u1, v0, v1, 0, top, 'plaster', { solid: true })
  const T = 0.35
  const door = parts.length > 1 ? (D - 26) / 2 : D / 2
  // Corner units lose a strip to the front void; keep the rooms behind it.
  const notched = parts.length > 1
  const usable = notched ? D - 26 : D
  const seed = seedOf(bay.unit.id)

  const IN = 14 // depth of the passage-side band
  // Wall between the two bands, with a wide opening into the living room.
  const living = Math.min(usable, D <= 20 ? D : Math.max(15, usable * (D > 40 ? 0.38 : 0.56)))

  /* Kitchen on the passage side, open to the living room */
  const kEnd = Math.max(5.5, Math.min(door - 3.2, 11))
  L(0.4, 2.5, 1, IN - 1, 0, 0.9, 'paint', paint('#e9e4da', true))
  L(0.35, 2.6, 0.9, IN - 0.9, 0.9, 0.95, 'paint', paint('#3a3835'))
  L(0.4, 1.6, 1, IN - 1, 1.5, 2.3, 'wood')
  L(0.42, 0.5, 1, IN - 1, 1.0, 1.45, 'glow')
  L(0.8, 2.2, 5, 7, 0.95, 0.97, 'paint', paint('#101214'))
  if (kEnd > 8) {
    L(5.6, 7.8, 4, 11, 0, 0.92, 'wood', { solid: true })
    L(5.4, 8, 3.8, 11.2, 0.92, 0.98, 'paint', paint('#efe9dd'))
    for (const v of [5.4, 7.6, 9.8]) L(8.7, 9.7, v - 0.5, v + 0.5, 0.62, 0.7, 'paint', paint('#5d7a63', false, 'cyl'))
  }

  /* Bathroom on the passage side */
  const b0 = Math.min(D - 6.5, Math.max(door + 3.2, D * 0.62))
  const b1 = Math.min(D - T, b0 + 9)
  if (b1 - b0 > 4.5) {
    wall(b0, b0 + T, 0.3, 9)
    if (b1 < D - 1) wall(b1, b1 + T, 0.3, 9)
    wall(b0, b0 + (b1 - b0) * 0.4, 9, 9 + T)
    wall(b0 + (b1 - b0) * 0.4 + 2.9, b1, 9, 9 + T)
    L(b0 + T, b1, 0.3, 9, 0.02, 0.03, 'paint', paint('#dcdad3'))
    L(b1 - 2.2, b1 - 0.4, 1, 4.4, 0, 0.82, 'wood')
    L(b1 - 2, b1 - 0.6, 1.8, 3.6, 0.82, 0.94, 'paint', paint('#ffffff', false, 'cyl'))
    L(b1 - 0.5, b1 - 0.4, 1, 4.4, 1.1, 1.95, 'glassLit')
    L(b0 + 0.8, b0 + 2.2, 0.8, 2.9, 0, 0.42, 'paint', paint('#ffffff'))
    L(b0 + T, b1 - 3, 5.6, 5.7, 0, 2.0, 'glass')
  }

  /* Living room at the windows */
  const lv0 = IN + 1
  // Slatted timber wall with the television, on the rear party wall
  for (let v = lv0 + 3; v < W - 6; v += 0.62) L(0.3, 0.55, v, v + 0.34, 0, top - 0.3, 'wood')
  L(0.6, TV_SET.face, TV_SET.v0, TV_SET.v1, TV_SET.y0, TV_SET.y1, 'paint', paint('#0c0f12'))
  I('tvUnit', 1.5, lv0 + 10.3, 'u+', { block: [0.8, 4] })
  // Lit arched niche
  L(0.3, 0.6, W - 5.4, W - 3, 0.5, 1.9, 'glow')
  L(0.3, 0.62, W - 5.4, W - 3, 1.5, 2.3, 'glow', { shape: 'ball' })
  if (living > 10) {
    const su = Math.min(living - 3.8, 11)
    const mid = lv0 + 9.9
    I('rug', su - 2.4, mid, 'v+', { s: 1.25 })
    I('sofa', su + 1.6, mid, 'u-', { block: [1.5, 4.1] })
    if (su > 7.4) I('coffeeTable', su - 2.8, mid, 'u-', { s: 0.85, block: [1.6, 1.6] })
    if (W - lv0 > 24 && usable >= living) I(seed % 2 ? 'armchair' : 'lounger', su - 3, W - 7.6, 'v-', { block: [1.2, 1.2] })
    I('plantTall', 2.2, W - 2.6, 'v-', { s: 1.25 })
    // Dining, between kitchen and living
    if (living > 13 && kEnd > 5) {
      const du = living - 5.3
      I('diningTable', du, IN + 1, 'v-', { block: [3.2, 1.5] })
      for (const u of [du - 1.6, du + 1.6]) {
        I('diningChair', u, IN - 1.3, 'v+')
        I('diningChair', u, IN + 3.3, 'v-')
      }
      I('pendant', du, IN + 1, 'v-', { y: top - 1.17 })
    }
  } else {
    I('sofa', D - 2.1, lv0 + 7.4, 'u-', { sx: 0.85, block: [1.5, 3.4] })
    I('bed', D / 2, W - 9.6, 'v+', { sx: 0.85, block: [2.7, 3.4] })
    I('nightstand', D / 2 - 4, W - 12.4, 'v+')
    I('pendant', D / 2, IN + 3, 'v-', { y: top - 1.17 })
  }

  /* Bedrooms share the rest of the window side */
  const rest = usable - living
  if (rest > 9) {
    const rooms = Math.max(1, Math.round(rest / 14))
    const step = rest / rooms
    for (let i = 0; i < rooms; i += 1) {
      const u0 = living + i * step
      const u1 = u0 + step
      wall(u0, u0 + T, IN + 5, W - 0.4)
      wall(u0 + T, u0 + step / 2 - 1.5, IN + 5, IN + 5 + T)
      wall(u0 + step / 2 + 1.5, u1, IN + 5, IN + 5 + T)
      I('rug', u0 + step - 5.4, W - 11, 'v+', { s: 1.1 })
      I('bed', u0 + step - 4.1, W - 11, 'u-', { block: [3.5, 3] })
      for (const v of [W - 15.4, W - 6.6]) {
        I('nightstand', u0 + step - 1.1, v, 'u-', { s: 0.9 })
        lamp(L, u0 + step - 1.1, v, 0.5)
      }
      L(u0 + T, u0 + 2.4, IN + 9, W - 9, 0, 2.25, 'wood', { solid: true })
      L(u0 + step / 2 - 2, u0 + step / 2 + 2, IN + 9, IN + 9.3, top - 0.12, top - 0.05, 'glow')
    }
  }
  if (notched) {
    // The strip beside the void becomes a winter garden on the boulevard.
    I('lounger', D - 6, W - 17, 'u-', { block: [1.6, 1.6] })
    I('armchair', D - 6, W - 11, 'u-', { block: [1.3, 1.3] })
    I('plantTall', D - 3, W - 4, 'u-', { s: 1.35 })
    I('plant', D - 22, W - 4, 'u+', { s: 1.2 })
    I('coffeeTable', D - 11, W - 14, 'u-', { s: 0.7, block: [1.4, 1.4] })
  }
  // Warm cove line round the ceiling and curtains at the glass
  L(1, usable - 1, W - 2, W - 1.7, top - 0.08, top - 0.03, 'glow')
  L(1, 1.3, lv0, W - 1.7, top - 0.08, top - 0.03, 'glow')
  // Curtains are drawn back to the party walls, clear of every window.
  for (const u of [1.1, usable - 1.1]) I('curtain', u, W - 1.3, 'v-', { sx: 0.55, sy: (top - 0.08) / 2.68 })
}

/**
 * A sample office for the upper open halls. The drawings leave these floors
 * empty and their use has not been confirmed, so the app labels it a sample.
 */
export function furnishOffice({ put, place, top, blocked }: { put: Put; place: Place; top: number; blocked: (r: Rect) => boolean }) {
  const box = (fx: number, fz: number, w: number, d: number): Rect => ({ x0: fx - w, x1: fx + w, z0: fz - d, z1: fz + d })
  const add = (name: ItemName, fx: number, fz: number, yaw: number, s = 1, block?: [number, number]) => {
    place({ name, fx, fz, y: 0.02, yaw, sx: s, sy: s, sz: s })
    if (block) put(box(fx, fz, ...block), 0, 0.75, 'paint', { solid: true, hidden: true, layer: 'inside' })
  }
  for (const fx of [31, 56, 83]) {
    for (let fz = 104; fz < 222; fz += 17) {
      if (blocked(box(fx, fz, 6, 8))) continue
      put(box(fx, fz, 6.4, 8), 0.004, 0.016, 'paint', { layer: 'inside', color: '#6d767b' })
      // Four desks, face to face, with a light line over them
      for (const dz of [-2.5, 2.5]) {
        add('officeDesk', fx - 1.26, fz + dz, -Math.PI / 2, 1, [1.25, 2.45])
        add('officeDesk', fx + 1.26, fz + dz, Math.PI / 2, 1, [1.25, 2.45])
        add('officeChair', fx - 3.9, fz + dz, Math.PI / 2)
        add('officeChair', fx + 3.9, fz + dz, -Math.PI / 2)
      }
      put(box(fx, fz, 0.05, 4.9), 0.75, 1.12, 'glass', { layer: 'inside' })
      put(box(fx, fz, 0.35, 5), top - 0.4, top - 0.32, 'glow', { layer: 'inside' })
      put(box(fx, fz, 0.4, 5.05), top - 0.32, top - 0.26, 'dark', { layer: 'inside' })
    }
  }
  // Two glass meeting rooms on the boulevard
  for (const fx of [16, 78]) {
    const [x0, x1, z0, z1] = [fx - 9, fx + 9, 226, 246]
    if (blocked({ x0, x1, z0, z1 })) continue
    put({ x0, x1, z0, z1 }, 0.004, 0.016, 'floorWood', { layer: 'inside' })
    for (const x of [x0, x1]) put({ x0: x - 0.08, x1: x + 0.08, z0, z1 }, 0, 2.6, 'glass', { solid: true, layer: 'inside' })
    put({ x0, x1: x0 + 12, z0: z0 - 0.08, z1: z0 + 0.08 }, 0, 2.6, 'glass', { solid: true, layer: 'inside' })
    put({ x0, x1, z0: z0 - 0.12, z1: z0 + 0.12 }, 2.6, 2.7, 'dark', { layer: 'inside' })
    add('diningTable', fx, 236, Math.PI / 2, 1.35, [2.1, 4.4])
    for (const dz of [-2.8, 0, 2.8]) for (const s of [-1, 1]) add('officeChair', fx + s * 3.3, 236 + dz, (-s * Math.PI) / 2)
    add('pendant', fx, 236, 0)
    add('plantTall', x0 + 2, z1 - 2, 0, 1.3)
    add('shelf', x1 - 1.2, z1 - 5, -Math.PI / 2, 1, [0.8, 1.9])
  }
}

/** Minimal rectangle subtraction, local so this module has no runtime imports. */
function cut(area: Rect, holes: Rect[]): Rect[] {
  let out = [area]
  for (const h of holes) {
    out = out.flatMap((a) => {
      if (h.x1 <= a.x0 || h.x0 >= a.x1 || h.z1 <= a.z0 || h.z0 >= a.z1) return [a]
      const z0 = Math.max(a.z0, h.z0)
      const z1 = Math.min(a.z1, h.z1)
      return [
        { ...a, z1: z0 },
        { ...a, z0: z1 },
        { ...a, z0, z1, x1: Math.max(a.x0, h.x0) },
        { ...a, z0, z1, x0: Math.min(a.x1, h.x1) },
      ].filter((p) => p.x1 - p.x0 > 1e-3 && p.z1 - p.z0 > 1e-3)
    })
  }
  return out
}
