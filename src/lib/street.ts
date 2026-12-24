import { REAR_FACE } from './towerLayout'

/**
 * The street the building actually sits on.
 *
 * One file owns the cross-section so the model, the traffic and the walk/drive
 * rules can never disagree about where the kerb is. Everything is metres in the
 * site frame: `x` runs along Main Boulevard (+x towards Kalma Chowk and CBD
 * Punjab, −x towards Liberty Roundabout), +z points from the plot to the road.
 *
 *   tower (94′ front) ─ 30′ forecourt ─ KERB ─ near service road ─ verge ─
 *   near carriageway ─ planted median ─ far carriageway ─ verge ─
 *   far service road ─ far footpath ─ the next block
 */

export interface Band {
  from: number
  to: number
}

/** 94′ hall plus the 13′ passage drawn down each side. */
export const PLOT = {
  halfWidth: 18.3,
  front: 24,
  back: REAR_FACE - 4,
}

export const KERB_NEAR = 24.0
export const NEAR_SERVICE: Band = { from: 24.2, to: 31.4 }
export const NEAR_VERGE: Band = { from: 31.4, to: 33.4 }
export const NEAR_CARRIAGE: Band = { from: 33.4, to: 41.0 }
export const MEDIAN: Band = { from: 41.0, to: 43.8 }
export const FAR_CARRIAGE: Band = { from: 43.8, to: 51.4 }
export const FAR_VERGE: Band = { from: 51.4, to: 53.4 }
export const FAR_SERVICE: Band = { from: 53.4, to: 60.6 }
export const FAR_WALK: Band = { from: 60.6, to: 64.4 }

/** How far the hand-built section runs: west towards Liberty, east to CBD. */
export const ROAD_WEST = -205
export const ROAD_EAST = 410

/** Lane centres. Left-hand traffic: the near side runs +x (east). */
export const LANES = {
  nearServiceOuter: 26.1,
  nearServiceInner: 29.7,
  nearCarriageOuter: 35.3,
  nearCarriageInner: 39.1,
  farCarriageInner: 45.7,
  farCarriageOuter: 49.5,
  farServiceInner: 55.0,
  farServiceOuter: 58.9,
}

/** Boundary walls down both sides and across the back of the plot. */
export const BOUNDARY = { x: PLOT.halfWidth + 0.15, z0: PLOT.back, z1: 22.4, height: 2.3, thickness: 0.3 }

export const PALMS: ReadonlyArray<{ x: number; z: number; s: number }> = [
  { x: -21.5, z: 19, s: 1.05 },
  { x: -23.5, z: 8, s: 0.9 },
  { x: -22, z: -6, s: 1.15 },
  { x: -23, z: -24, s: 1 },
  { x: 21.5, z: 19, s: 1 },
  { x: 23.5, z: 9, s: 1.15 },
  { x: 22, z: -7, s: 0.92 },
  { x: 23, z: -26, s: 1.08 },
]

/** Trees on the verges and the planted median. */
export const STREET_TREES: ReadonlyArray<{ x: number; z: number; s: number }> = (() => {
  const out: Array<{ x: number; z: number; s: number }> = []
  for (let x = -196; x <= ROAD_EAST - 8; x += 14) {
    const j = Math.sin(x * 12.7) * 2.4
    if (Math.abs(x) > 26) out.push({ x: x + j, z: 32.4, s: 0.85 + 0.2 * Math.abs(Math.sin(x)) })
    out.push({ x: x + 7 + j, z: 42.4, s: 0.95 + 0.25 * Math.abs(Math.cos(x)) })
    out.push({ x: x + 3 - j, z: 62.7, s: 1 + 0.25 * Math.abs(Math.sin(x * 2)) })
  }
  return out
})()

/** Lamp columns: far-side verge and median. */
export const LAMPS: ReadonlyArray<{ x: number; z: number; arm: 1 | -1 }> = (() => {
  const out: Array<{ x: number; z: number; arm: 1 | -1 }> = []
  for (let x = -198; x <= ROAD_EAST - 22; x += 36) {
    out.push({ x, z: 32.0, arm: 1 })
    out.push({ x: x + 18, z: 52.6, arm: -1 })
  }
  return out
})()

export function inBand(value: number, band: Band): boolean {
  return value >= band.from && value <= band.to
}

export function bandWidth(band: Band): number {
  return band.to - band.from
}
