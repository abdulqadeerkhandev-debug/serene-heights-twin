/**
 * The street the building actually sits on.
 *
 * One file owns the cross-section so the massing, the traffic, the drive
 * walkthrough and the film route can never disagree about where the kerb is.
 * Everything is metres in the site frame: `x` runs along Main Boulevard
 * (+x towards Kalma Chowk), `z` runs away from the plot, `y` is up.
 *
 * The section, near to far (this is what the launch film shows when the camera
 * tracks the frontage):
 *
 *   plot ─ 94′ tower slab ─ forecourt ─ KERB ─ near service road ─ verge ─
 *   near carriageway ─ planted median ─ far carriageway ─ verge ─
 *   far service road ─ far footpath ─ the next block
 *
 * Both service roads are real: the near one is where the drop-off traffic and
 * the valet loop sit, the far one serves the opposite frontage. The two
 * carriageways are separated by a planted median, which is what makes the
 * boulevard read as Main Boulevard rather than a wide street.
 */

export const FT = 0.3048

/** Half of the 256′ frontage, and the 94′ depth of the slab on the drawings. */
export const TOWER_HALF_WIDTH = (256 * FT) / 2 // 39.01
export const TOWER_HALF_DEPTH = (94 * FT) / 2 // 14.33

export const PLOT = {
  halfWidth: 47,
  /** Kerb line of the near service road. */
  front: 24,
  back: -24,
}

/* ------------------------------------------------------------------ */
/* Cross-section                                                        */
/* ------------------------------------------------------------------ */

export interface Band {
  from: number
  to: number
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

/** How far the carriageways run either side of the plot, in metres. */
export const ROAD_EXTENT = 260

/** Lane centres. Left-hand traffic: the near carriageway runs +x (east). */
export const LANES = {
  /** Westbound service road in front of the site — where the car starts. */
  nearServiceOuter: 26.1,
  nearServiceInner: 29.7,
  nearCarriageOuter: 35.3,
  nearCarriageInner: 39.1,
  farCarriageInner: 45.7,
  farCarriageOuter: 49.5,
  farServiceInner: 55.0,
  farServiceOuter: 58.9,
}

/* ------------------------------------------------------------------ */
/* Plot access                                                          */
/* ------------------------------------------------------------------ */

/**
 * The 46′ entrance from the film: a 14 m kerb cut in the middle of the
 * frontage and the illuminated canopy over the drop-off. The switchback car
 * ramp stands at the west end of the forecourt (see `src/lib/rampLayout.ts`).
 */
export const ENTRANCE = {
  halfWidth: 7.0,
  canopyFrom: 15.4,
  canopyTo: 22.4,
  /** The canopy slab sits at this height. */
  canopyY: 3.6,
}

/**
 * The dark entrance portal on the frontage, just proud of the tower face. It is
 * both the valet drop-off point and the wall a driven car stops in front of:
 * the public entrance is a doorway, not a drive-through, and the way up is the
 * ramp at the west end of the forecourt.
 */
export const ENTRANCE_PORTAL_Z = ENTRANCE.canopyFrom - 0.2

/* ------------------------------------------------------------------ */
/* Forecourt furniture                                                  */
/*                                                                      */
/* Shared with the drive walkthrough so the car is stopped by the things */
/* the scene actually draws, instead of driving through them.            */
/* ------------------------------------------------------------------ */

/** Bronze columns that carry the entrance canopy; the drive lane threads between them. */
export const CANOPY_COLUMNS: ReadonlyArray<{ x: number; z: number }> = [-1, 1].flatMap((side) => [
  { x: side * (ENTRANCE.halfWidth * 0.5 + 1.9), z: ENTRANCE.canopyFrom + 1.2 },
  { x: side * (ENTRANCE.halfWidth * 0.5 + 1.9), z: ENTRANCE.canopyTo - 1.2 },
])

/**
 * Brass bollards flanking the entrance driveway: one pair at the kerb cut and
 * one pair at the porte-cochère. Only the two ends are marked — a row down the
 * whole 14 m edge would fence the forecourt off from the driveway, because a
 * car passing the line of a bollard needs more than a metre of clearance.
 */
export const ENTRANCE_BOLLARDS: ReadonlyArray<{ x: number; z: number }> = [-1, 1].flatMap((side) =>
  [TOWER_HALF_DEPTH + 1.4, PLOT.front - 0.5].map((z) => ({
    x: side * (ENTRANCE.halfWidth - 0.55),
    z,
  })),
)

/** Date palms along the frontage, at `FRONTAGE_PALM_Z`. */
export const FRONTAGE_PALM_XS = [-35, -24, -14, 16, 26, 36, 44] as const

/** Depth of the frontage palm line, inside the kerb. */
export const FRONTAGE_PALM_Z = 22.8

/** Landscaped planters on the forecourt: 4.6 m × 1.5 m. */
export const FORECOURT_PLANTERS: ReadonlyArray<{ x: number; z: number; halfWidth: number; halfDepth: number }> = [
  -33, 33, 40,
].map((x) => ({ x, z: 21.6, halfWidth: 2.3, halfDepth: 0.75 }))

/** Courtyard trees inside the plot, in front of the east wing. */
export const FORECOURT_TREES: ReadonlyArray<{ x: number; z: number; scale: number }> = [
  { x: 40, z: 17.0, scale: 1.05 },
  { x: 31, z: 19.4, scale: 0.9 },
]

/**
 * Grade forecourt band in front of the slab, between tower face and kerb.
 *
 * The switchback car ramp stands at the west end of this band (see
 * `src/lib/rampLayout.ts`), so the forecourt is a single level surface with the
 * ramp sitting on it — there is no undercroft or lower-ground floor claimed,
 * because the sanctioned drawing set starts at Level 01.
 */
export const FORECOURT: Band = { from: TOWER_HALF_DEPTH, to: KERB_NEAR }

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

export function inBand(value: number, band: Band): boolean {
  return value >= band.from && value <= band.to
}

export function bandWidth(band: Band): number {
  return band.to - band.from
}

/** True while (x, z) is on the near service road, in front of the plot. */
export function onNearService(z: number): boolean {
  return inBand(z, NEAR_SERVICE)
}

/** True while (x, z) is anywhere on the boulevard carriageways, verge or median. */
export function onBoulevard(z: number): boolean {
  return z > NEAR_SERVICE.to && z < FAR_SERVICE.to
}

/** True while (x, z) is on the plot's grade forecourt. */
export function onForecourt(x: number, z: number): boolean {
  if (!inBand(z, FORECOURT)) return false
  return Math.abs(x) <= PLOT.halfWidth
}
