import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { FLOORS, ZONES, type ZoneId } from '../data/project'
import { useProjectStore } from '../store/useProjectStore'
import {
  FAR_CARRIAGE,
  KERB_NEAR,
  MEDIAN,
  NEAR_CARRIAGE,
  NEAR_SERVICE,
  NEAR_VERGE,
  PLOT,
  TOWER_HALF_DEPTH,
  TOWER_HALF_WIDTH,
} from '../lib/street'
import { LAP, LAPS_TOTAL, RAMP, rampYAt } from '../lib/rampLayout'

/**
 * Axonometric massing illustration.
 *
 * The explorer used to describe the building in two flat ways: a stack of
 * per-level drawing sheets and a sentence about "the 24-level stack". This
 * draws it as an object instead — a true-proportioned axonometric of the
 * sanctioned 94′ × 256′ hall, every one of the 24 levels at its drawn height,
 * the boulevard cross-section in front of it, and the car ramp climbing the
 * west flank.
 *
 * Nothing here is decorative invention. Every number is read from the same
 * modules the 3D stage uses:
 *
 *   - level heights and zones: `data/project.ts` (`FLOORS`);
 *   - footprint and street bands: `lib/street.ts`;
 *   - the ramp: `lib/rampLayout.ts`, sampled along the exact loop the car is
 *     driven up, so the ramp drawn here is the surface the walkthrough uses.
 *
 * It is plain SVG with a hand-rolled orthographic projection, so it needs no
 * GPU, no canvas and no new dependency — it renders on the locked-down browsers
 * where the WebGL stage falls back, and it prints. The elevation treatment
 * follows the launch film rather than a generic box: pale stone panels, tall
 * lit slots between bronze piers, louvre-screened parking bands, a glazed
 * double-height retail base and a dark crown with the helipad ring.
 *
 * Hovering a level names it; clicking selects that floor everywhere else in the
 * gallery, which is what makes it a working diagram rather than a picture.
 */

/* ------------------------------------------------------------------ */
/* Orthographic projection                                             */
/* ------------------------------------------------------------------ */

/**
 * A front-left axonometric: the eye sits up, to the west and in front of the
 * plot, so the boulevard elevation and the west flank (where the ramp is) are
 * both visible.
 */
const XZ = Math.SQRT1_2 // 0.7071 — horizontal share of each ground axis
const HX = Math.sqrt(1 / 6) // 0.4082 — vertical share of a ground axis
const HY = Math.sqrt(2 / 3) // 0.8165 — vertical share of height

type Point3 = [number, number, number]

/** Project a site-frame point (metres) to SVG user units, y down. */
function project(x: number, y: number, z: number): [number, number] {
  return [XZ * (x + z), HX * (z - x) - HY * y]
}

/** A polygon from site-frame points. */
function polygon(points: Point3[]): string {
  return points
    .map((point) => project(point[0], point[1], point[2]))
    .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
    .join(' ')
}

/**
 * The three faces a front-left axonometric can see: the top, the boulevard
 * elevation (`z = z1`) and the west flank (`x = x0`). Back faces are simply
 * not drawn.
 */
function boxFaces(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number) {
  return {
    top: polygon([
      [x0, y1, z0],
      [x1, y1, z0],
      [x1, y1, z1],
      [x0, y1, z1],
    ]),
    front: polygon([
      [x0, y0, z1],
      [x1, y0, z1],
      [x1, y1, z1],
      [x0, y1, z1],
    ]),
    west: polygon([
      [x0, y0, z0],
      [x0, y0, z1],
      [x0, y1, z1],
      [x0, y1, z0],
    ]),
  }
}

/** A rectangle lying on the boulevard elevation, projected. */
function frontRect(x0: number, x1: number, y0: number, y1: number, z = TOWER_HALF_DEPTH) {
  return polygon([
    [x0, y0, z],
    [x1, y0, z],
    [x1, y1, z],
    [x0, y1, z],
  ])
}

/** A rectangle lying on the west flank, projected. */
function westRect(z0: number, z1: number, y0: number, y1: number) {
  return polygon([
    [-TOWER_HALF_WIDTH, y0, z0],
    [-TOWER_HALF_WIDTH, y0, z1],
    [-TOWER_HALF_WIDTH, y1, z1],
    [-TOWER_HALF_WIDTH, y1, z0],
  ])
}

/** A deterministic 0..1 value, so the slots never re-shuffle between renders. */function hash(n: number): number {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

interface LevelBox {
  id: string
  code: string
  name: string
  zone: ZoneId
  height: number
  y0: number
  y1: number
}

const LEVELS: LevelBox[] = (() => {
  let cursor = 0
  return FLOORS.map((floor) => {
    const box: LevelBox = {
      id: floor.id,
      code: floor.code,
      name: floor.name,
      zone: floor.zone,
      height: floor.height,
      y0: cursor,
      y1: cursor + floor.height,
    }
    cursor += floor.height
    return box
  })
})()

const BUILDING_HEIGHT = LEVELS[LEVELS.length - 1].y1
const ROOF_Y = BUILDING_HEIGHT

/** Three tones per zone: lit top, boulevard elevation, shaded west flank. */
const TONE: Record<ZoneId, { top: string; front: string; west: string; line: string }> = {
  shop: { top: '#f2e3c6', front: '#d6b98d', west: '#b39669', line: '#6d5638' },
  parking: { top: '#d3dce1', front: '#a6b3bd', west: '#93a2ad', line: '#4b5b66' },
  residence: { top: '#ecf3f8', front: '#c2d5e2', west: '#9fb4c3', line: '#5b7080' },
  roof: { top: '#39454b', front: '#232e33', west: '#161f24', line: '#0d1316' },
}

/** Ground bands drawn in front of the plot, using the real street section. */
const GROUND: Array<{ from: number; to: number; fill: string }> = [
  { from: TOWER_HALF_DEPTH, to: KERB_NEAR, fill: '#b8b2a5' },
  { from: NEAR_SERVICE.from, to: NEAR_SERVICE.to, fill: '#48565f' },
  { from: NEAR_VERGE.from, to: NEAR_VERGE.to, fill: '#4a654e' },
  { from: NEAR_CARRIAGE.from, to: NEAR_CARRIAGE.to, fill: '#3f4b54' },
  { from: MEDIAN.from, to: MEDIAN.to, fill: '#4d6b4c' },
  { from: FAR_CARRIAGE.from, to: FAR_CARRIAGE.to, fill: '#39454e' },
]

/** The road drawn in front of the site runs the plot's own width. */
const STREET_HALF = PLOT.halfWidth

/** The 43′ bay written on every plan sheet — the elevation's pier rhythm. */
const MODULE = 43 * 0.3048

const PIERS: number[] = (() => {
  const out: number[] = []
  for (let x = -TOWER_HALF_WIDTH + MODULE / 2; x < TOWER_HALF_WIDTH - 0.4; x += MODULE) out.push(x)
  return out
})()

/** The 14 bays between the piers carry one tall slot each, as in the film. */
const SLOTS = (() => {
  const step = (TOWER_HALF_WIDTH * 2) / 14
  return Array.from({ length: 14 }, (_, index) => {
    const centre = -TOWER_HALF_WIDTH + step * (index + 0.5)
    return {
      x: centre - 0.62,
      w: 1.25,
      seed: index,
    }
  })
})()

/**
 * The ramp drawn on the west flank: the glazed bay the switchback occupies,
 * from grade to the last parking deck.
 *
 * A massing drawing shows the volume a thing occupies, not every lap of it.
 * Nineteen treads across an 8 m strip turned into a mesh, so this draws the
 * bay the way the tower draws it — a lit shaft with a line per deck — plus one
 * gold line showing the way up.
 */
const RAMP_VOLUME = (() => {
  const x0 = RAMP.laneA - RAMP.laneHalf
  const x1 = RAMP.laneB + RAMP.laneHalf
  const z0 = RAMP.zBack - RAMP.headRadius
  const z1 = RAMP.zFront + RAMP.headRadius
  const topY = rampYAt(LAPS_TOTAL * LAP) + RAMP.wallHeight
  return {
    ...boxFaces(x0, x1, z0, z1, 0.05, topY),
    topY,
    /** One horizontal joint where each parking deck's slab meets the bay. */
    decks: Array.from({ length: LAPS_TOTAL + 1 }, (_, index) => {
      const y = rampYAt(index * LAP)
      return {
        front: polygon([
          [x0, y, z1],
          [x1, y, z1],
        ]),
        west: polygon([
          [x0, y, z0],
          [x0, y, z1],
        ]),
      }
    }),
  }
})()

/** The climb line, drawn once up the west face of the ramp bay. */
const RAMP_PATH = (() => {
  const total = LAPS_TOTAL * LAP
  const steps = Math.max(120, Math.round(LAPS_TOTAL * 16))
  const x = RAMP.laneA - RAMP.laneHalf - 0.35
  const z = RAMP.zFront + RAMP.headRadius - 1.0
  const points: Array<[number, number]> = []
  for (let i = 0; i <= steps; i += 1) {
    points.push(project(x, rampYAt((i / steps) * total) + 0.1, z))
  }
  return points.map(([px, py]) => `${px.toFixed(2)},${py.toFixed(2)}`).join(' ')
})()

const PORTAL_POINT = project(RAMP.laneB, 0.3, RAMP.zFront)
const ROOF_PAD = project(0, ROOF_Y + 0.2, -4)

const HELIPAD = (() => {
  const radius = 10.7
  const points: string[] = []
  for (let i = 0; i < 44; i += 1) {
    const angle = (i / 44) * Math.PI * 2
    const [x, y] = project(Math.cos(angle) * radius, ROOF_Y + 0.22, Math.sin(angle) * radius - 4)
    points.push(`${x.toFixed(2)},${y.toFixed(2)}`)
  }
  return points.join(' ')
})()

/* ------------------------------------------------------------------ */
/* Elevation treatment                                                 */
/* ------------------------------------------------------------------ */

/**
 * The elevation detail for one level, in the film's language:
 *
 *   - shops: pale stone panels with tall lit slots between bronze piers;
 *   - Level 01: the double-height glazed retail base, interior glow showing;
 *   - parking: open decks behind a slim louvre band, with the pale slab edge
 *     reading as a floor line — the tower is mostly this, so it must not go
 *     black;
 *   - residences: curtain glazing with planted ledges on three floors;
 *   - roof: the dark oversailing crown.
 */
function LevelDetail({ level, tone }: { level: LevelBox; tone: (typeof TONE)[ZoneId] }) {
  const h = level.height
  const y0 = level.y0
  const y1 = level.y1
  const inset = Math.min(0.5, h * 0.14)
  const inner = (y1 - y0) - inset * 2

  if (level.zone === 'roof') {
    return (
      <>
        {/* Plant-room bulkhead set back under the crown's overhang */}
        <polygon
          points={frontRect(-TOWER_HALF_WIDTH + 1.2, TOWER_HALF_WIDTH - 1.2, y0 + 0.55, y1 - 1.9)}
          fill="#1b2529"
        />
        {[-24, -10, 10, 24].map((x) => (
          <polygon
            key={x}
            points={frontRect(x - 2.6, x + 2.6, y0 + 0.55, y1 - 2.4)}
            fill="#12191d"
          />
        ))}
        {/* The bright reveal under the crown, as in the film's night shot */}
        <polyline
          points={polygon([
            [-TOWER_HALF_WIDTH + 0.7, y0 + 0.18, TOWER_HALF_DEPTH + 0.76],
            [TOWER_HALF_WIDTH - 0.7, y0 + 0.18, TOWER_HALF_DEPTH + 0.76],
          ])}
          fill="none"
          stroke="#f4c676"
          strokeWidth={0.14}
          strokeOpacity={0.55}
        />
      </>
    )
  }

  if (level.zone === 'parking') {
    const bandTop = y0 + inset + inner * 0.42
    const bandBottom = y0 + inset + inner * 0.94
    return (
      <>
        {/* Pale stone spandrel with one deck opening through it. Ten of these
            stack up, so the drawing keeps each one simple: a light band, a dark
            slot, nothing else — at this scale piers would only add noise. */}
        <polygon
          points={frontRect(-TOWER_HALF_WIDTH, TOWER_HALF_WIDTH, y0 + inset, y1 - inset)}
          fill="#cfd7db"
        />
        <polygon
          points={frontRect(-TOWER_HALF_WIDTH + 0.6, TOWER_HALF_WIDTH - 0.6, bandTop, bandBottom)}
          fill="#5d6c77"
        />
        {/* A warm line where the deck's ceiling catches the light */}
        <polyline
          points={polygon([
            [-TOWER_HALF_WIDTH + 0.6, bandBottom - 0.1, TOWER_HALF_DEPTH + 0.02],
            [TOWER_HALF_WIDTH - 0.6, bandBottom - 0.1, TOWER_HALF_DEPTH + 0.02],
          ])}
          fill="none"
          stroke="#dcb98f"
          strokeWidth={0.1}
          strokeOpacity={0.45}
        />
        {/* The west flank: the same opening, in shade */}
        <polygon
          points={westRect(-TOWER_HALF_DEPTH, TOWER_HALF_DEPTH, y0 + inset, y1 - inset)}
          fill="#9dabb4"
        />
        <polygon
          points={westRect(-TOWER_HALF_DEPTH + 0.6, TOWER_HALF_DEPTH - 0.6, bandTop, bandBottom)}
          fill="#44535d"
        />
      </>
    )
  }

  if (level.zone === 'residence') {
    const planted = level.code === 'L19' || level.code === 'L21' || level.code === 'L23'
    return (
      <>
        <polygon
          points={frontRect(-TOWER_HALF_WIDTH, TOWER_HALF_WIDTH, y0 + inset, y1 - inset)}
          fill="#28414f"
        />
        {/* Curtain-wall panels, some lit — deterministic, so never re-shuffles */}
        {Array.from({ length: 12 }, (_, index) => {
          const step = (TOWER_HALF_WIDTH * 2) / 12
          const centre = -TOWER_HALF_WIDTH + step * (index + 0.5)
          const lit = hash(index * 3.1 + level.code.length) > 0.5
          return (
            <polygon
              key={index}
              points={frontRect(centre - 2.35, centre + 2.35, y0 + inset + 0.08, y1 - inset - 0.08)}
              fill={lit ? '#f3d9ae' : '#2c4a59'}
              opacity={lit ? 0.6 : 0.9}
            />
          )
        })}
        {PIERS.map((x) => (
          <polyline
            key={`pier-${x}`}
            points={polygon([
              [x, y0 + inset, TOWER_HALF_DEPTH + 0.02],
              [x, y1 - inset, TOWER_HALF_DEPTH + 0.02],
            ])}
            fill="none"
            stroke="#9fb4c1"
            strokeWidth={0.18}
            strokeOpacity={0.7}
          />
        ))}
        {planted && (
          <>
            <polygon
              points={frontRect(-TOWER_HALF_WIDTH - 0.55, TOWER_HALF_WIDTH + 0.55, y0 + inset, y0 + inset + 0.5)}
              fill="#3f6349"
            />
            <polyline
              points={polygon([
                [-TOWER_HALF_WIDTH - 0.55, y0 + inset + 0.5, TOWER_HALF_DEPTH + 0.5],
                [TOWER_HALF_WIDTH + 0.55, y0 + inset + 0.5, TOWER_HALF_DEPTH + 0.5],
              ])}
              fill="none"
              stroke="#7fae83"
              strokeWidth={0.1}
              strokeOpacity={0.8}
            />
          </>
        )}
      </>
    )
  }

  // Shops: pale stone with tall lit slots, and a glazed base on Level 01.
  const glazedBase = level.code === 'L01'
  return (
    <>
      <polygon
        points={frontRect(-TOWER_HALF_WIDTH, TOWER_HALF_WIDTH, y0 + inset, y1 - inset)}
        fill={glazedBase ? '#1e3b4a' : '#e0d3ba'}
      />
      {SLOTS.map((slot) => {
        const tall = 0.66 + hash(slot.seed * 2.7 + level.code.length) * 0.26
        const top = y1 - inset - 0.1
        const bottom = Math.max(y0 + inset + 0.1, top - inner * tall)
        const lit = hash(slot.seed + 4) > 0.34
        return (
          <polygon
            key={slot.seed}
            points={frontRect(slot.x, slot.x + slot.w, bottom, top)}
            fill={lit ? '#f9d9a6' : '#4d6b7b'}
            opacity={lit ? 0.92 : 0.9}
          />
        )
      })}
      {/* Bronze piers at the 43′ module */}
      {PIERS.map((x) => (
        <polyline
          key={x}
          points={polygon([
            [x, y0 + inset, TOWER_HALF_DEPTH + 0.03],
            [x, y1 - inset, TOWER_HALF_DEPTH + 0.03],
          ])}
          fill="none"
          stroke="#8a6a3f"
          strokeWidth={0.3}
          strokeOpacity={0.95}
        />
      ))}
      {glazedBase ? (
        <>
          {/* Double-height shopfront: interior glow behind the glass */}
          <polygon points={frontRect(-13, 13, y0 + 0.55, y1 - 1.2)} fill="#f6cf95" opacity={0.34} />
          <polyline
            points={polygon([
              [-TOWER_HALF_WIDTH, y1 - 1.15, TOWER_HALF_DEPTH + 0.03],
              [TOWER_HALF_WIDTH, y1 - 1.15, TOWER_HALF_DEPTH + 0.03],
            ])}
            fill="none"
            stroke="#ffd79e"
            strokeWidth={0.22}
            strokeOpacity={0.8}
          />
        </>
      ) : (
        <polyline
          points={polygon([
            [-TOWER_HALF_WIDTH, y1 - inset, TOWER_HALF_DEPTH + 0.03],
            [TOWER_HALF_WIDTH, y1 - inset, TOWER_HALF_DEPTH + 0.03],
          ])}
          fill="none"
          stroke={tone.line}
          strokeWidth={0.14}
          strokeOpacity={0.6}
        />
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

interface MassingIllustrationProps {
  /** Dimmer, tighter treatment for the right rail. */
  compact?: boolean
  /**
   * Make the levels clickable. Off for the rail and project-page copies: those
   * are illustration, and adding 24 tab stops each would make the surrounding
   * panel a keyboard maze.
   */
  interactive?: boolean
  className?: string
}

export function MassingIllustration({
  compact = false,
  interactive = true,
  className = '',
}: MassingIllustrationProps) {
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const [hovered, setHovered] = useState<string | null>(null)
  // The illustration can be mounted three times at once (stage, rail, project
  // page); a per-instance gradient id keeps the SVGs from sharing a def.
  const skyId = `massing-sky-${useId().replace(/:/g, '')}`

  const view = useMemo(() => {
    // Bounding box over every drawn element — plot, street, crown, ramp strip
    // and the helipad ring — so nothing can be clipped by the viewBox.
    const points: Array<[number, number]> = [
      project(-PLOT.halfWidth, 0, STREET_HALF),
      project(PLOT.halfWidth, 0, STREET_HALF),
      project(-PLOT.halfWidth, 0, -PLOT.back),
      project(PLOT.halfWidth, 0, -PLOT.back),
      project(-PLOT.halfWidth, BUILDING_HEIGHT + 2.6, -PLOT.back),
      project(PLOT.halfWidth, BUILDING_HEIGHT + 2.6, -PLOT.back),
      project(-TOWER_HALF_WIDTH, BUILDING_HEIGHT + 2.6, TOWER_HALF_DEPTH),
      project(TOWER_HALF_WIDTH, BUILDING_HEIGHT + 2.6, TOWER_HALF_DEPTH),
      // The ramp volume, which sits outside the plot's own rectangle.
      project(RAMP.laneA - RAMP.laneHalf - 1.5, 0, RAMP.zFront + RAMP.headRadius + 1.5),
      project(RAMP.laneA - RAMP.laneHalf - 1.5, RAMP_VOLUME.topY + 0.4, RAMP.zBack - RAMP.headRadius),
      // The roof ring and its H.
      project(-12, BUILDING_HEIGHT + 1.6, -16),
      project(12, BUILDING_HEIGHT + 1.6, 8),
    ]
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    const pad = 2.5
    return {
      x: minX - pad,
      y: minY - pad,
      w: maxX - minX + pad * 2,
      h: maxY - minY + pad * 2,
    }
  }, [])

  const shown = hovered ?? selectedFloorId
  const shownLevel = shown ? LEVELS.find((level) => level.id === shown) : undefined

  // Roving tabindex: the stack is one stop in the tab order, then the arrow
  // keys walk up and down it. Twenty-four separate stops inside a diagram that
  // sits beside a 24-row level list would just be a second list to tab through.
  const rovingId =
    selectedFloorId && LEVELS.some((level) => level.id === selectedFloorId)
      ? selectedFloorId
      : LEVELS[0].id

  const moveFocus = (event: KeyboardEvent<SVGGElement>, delta: number) => {
    const index = LEVELS.findIndex((level) => level.id === event.currentTarget.dataset.level)
    if (index < 0) return
    const next = LEVELS[(index + delta + LEVELS.length) % LEVELS.length]
    const svg = event.currentTarget.ownerSVGElement
    svg?.querySelector<SVGGElement>(`[data-level="${next.id}"]`)?.focus()
    selectFloor(next.id)
  }

  const plate = boxFaces(-TOWER_HALF_WIDTH, TOWER_HALF_WIDTH, -TOWER_HALF_DEPTH, TOWER_HALF_DEPTH, -1.1, 0)

  return (
    <div className={`massing${compact ? ' massing--compact' : ''}${interactive ? '' : ' massing--static'} ${className}`.trim()}>
      <svg
        className="massing__svg"
        viewBox={`${view.x.toFixed(1)} ${view.y.toFixed(1)} ${view.w.toFixed(1)} ${view.h.toFixed(1)}`}
        /* A role="img" container hides its whole subtree from assistive tech, so
           the interactive copy has to be a labelled group of buttons instead. */
        role={interactive ? 'group' : 'img'}
        aria-label={
          interactive
            ? 'Axonometric of the 24-level tower, its boulevard frontage and the car ramp. One tab stop; arrow keys walk the levels, Enter opens one.'
            : 'Axonometric of the 24-level tower, its boulevard frontage and the car ramp.'
        }
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#123240" />
            <stop offset="100%" stopColor="#0a1a24" />
          </linearGradient>
        </defs>
        <rect x={view.x} y={view.y} width={view.w} height={view.h} fill={`url(#${skyId})`} opacity="0.5" />

        {/* Boulevards: the real cross-section, drawn to scale in front of the plot */}
        {GROUND.map((band) => (
          <polygon
            key={`${band.from}-${band.to}`}
            points={polygon([
              [-STREET_HALF, 0, band.from],
              [STREET_HALF, 0, band.from],
              [STREET_HALF, 0, band.to],
              [-STREET_HALF, 0, band.to],
            ])}
            fill={band.fill}
            stroke="none"
          />
        ))}
        {/* Kerb line, gold: the plot edge the film tracks along */}
        <polyline
          points={polygon([
            [-STREET_HALF, 0.03, KERB_NEAR],
            [STREET_HALF, 0.03, KERB_NEAR],
          ])}
          fill="none"
          stroke="#e3bd79"
          strokeWidth={0.3}
          opacity={0.6}
        />

        {/* Site plinth */}
        <polygon points={plate.front} fill="#101d24" />
        <polygon points={plate.west} fill="#0c171d" />
        <polygon points={plate.top} fill="#16262e" stroke="#2b414c" strokeWidth={0.12} />

        {/* The stack, bottom to top so each plate sits over the one below */}
        {LEVELS.map((level) => {
          const tone = TONE[level.zone]
          const picked = level.id === shown
          const faces = boxFaces(
            -TOWER_HALF_WIDTH,
            TOWER_HALF_WIDTH,
            -TOWER_HALF_DEPTH,
            TOWER_HALF_DEPTH,
            level.y0,
            level.y1,
          )
          // The slab edge that reads as a floor plate on the elevation.
          const slab = boxFaces(
            -TOWER_HALF_WIDTH - 0.3,
            TOWER_HALF_WIDTH + 0.3,
            -TOWER_HALF_DEPTH - 0.3,
            TOWER_HALF_DEPTH + 0.3,
            level.y0,
            level.y0 + 0.26,
          )
          return (
            <g
              key={level.id}
              className={`massing__level${picked ? ' is-picked' : ''}`}
              {...(interactive
                ? {
                    role: 'button',
                    tabIndex: level.id === rovingId ? 0 : -1,
                    'data-level': level.id,
                    'aria-label': `${level.code} ${level.name}, ${level.height.toFixed(1)} metres high`,
                    'aria-pressed': picked,
                    onPointerEnter: () => setHovered(level.id),
                    onPointerLeave: () =>
                      setHovered((current) => (current === level.id ? null : current)),
                    onFocus: () => setHovered(level.id),
                    onBlur: () =>
                      setHovered((current) => (current === level.id ? null : current)),
                    onClick: () => selectFloor(level.id),
                    onKeyDown: (event: KeyboardEvent<SVGGElement>) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        selectFloor(level.id)
                        return
                      }
                      if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
                        event.preventDefault()
                        moveFocus(event, 1)
                      } else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
                        event.preventDefault()
                        moveFocus(event, -1)
                      } else if (event.key === 'Home') {
                        event.preventDefault()
                        const first = LEVELS[0]
                        event.currentTarget.ownerSVGElement
                          ?.querySelector<SVGGElement>(`[data-level="${first.id}"]`)
                          ?.focus()
                        selectFloor(first.id)
                      } else if (event.key === 'End') {
                        event.preventDefault()
                        const last = LEVELS[LEVELS.length - 1]
                        event.currentTarget.ownerSVGElement
                          ?.querySelector<SVGGElement>(`[data-level="${last.id}"]`)
                          ?.focus()
                        selectFloor(last.id)
                      }
                    },
                  }
                : {})}
            >
              <polygon points={faces.top} fill={tone.top} />
              <polygon
                points={faces.front}
                fill={tone.front}
                stroke={picked ? '#f4c676' : tone.line}
                strokeWidth={picked ? 0.36 : 0.1}
                strokeOpacity={picked ? 1 : 0.45}
              />
              <polygon
                points={faces.west}
                fill={tone.west}
                stroke={picked ? '#f4c676' : tone.line}
                strokeWidth={picked ? 0.36 : 0.1}
                strokeOpacity={picked ? 1 : 0.45}
              />
              <LevelDetail level={level} tone={tone} />
              <polygon points={slab.front} fill={tone.west} opacity={0.9} />
              <polygon points={slab.west} fill={tone.west} opacity={0.62} />
            </g>
          )
        })}

        {/* Helipad ring on the roof, from the sanctioned roof sheet */}
        <g pointerEvents="none">
          <polygon points={HELIPAD} fill="none" stroke="#f4c676" strokeWidth={0.24} opacity={0.7} />
          <circle cx={ROOF_PAD[0]} cy={ROOF_PAD[1]} r={3.4} fill="none" stroke="#f4c676" strokeWidth={0.2} opacity={0.45} />
          <text
            x={ROOF_PAD[0]}
            y={ROOF_PAD[1] + 1.2}
            textAnchor="middle"
            fontSize={3.4}
            fontWeight={800}
            fill="#f4c676"
            opacity={0.7}
          >
            H
          </text>
        </g>

        {/* The picked level, lifted out in gold over the stack */}
        {shownLevel && (
          <g className="massing__picked" pointerEvents="none">
            <polygon
              points={boxFaces(
                -TOWER_HALF_WIDTH,
                TOWER_HALF_WIDTH,
                -TOWER_HALF_DEPTH,
                TOWER_HALF_DEPTH,
                shownLevel.y0,
                shownLevel.y1,
              ).front}
              fill="rgba(244, 198, 118, 0.2)"
              stroke="#f4c676"
              strokeWidth={0.38}
            />
            <polyline
              points={polygon([
                [-TOWER_HALF_WIDTH, shownLevel.y1, TOWER_HALF_DEPTH + 0.3],
                [TOWER_HALF_WIDTH, shownLevel.y1, TOWER_HALF_DEPTH + 0.3],
                [TOWER_HALF_WIDTH, shownLevel.y1, -TOWER_HALF_DEPTH - 0.3],
              ])}
              fill="none"
              stroke="#f4c676"
              strokeWidth={0.3}
              strokeDasharray="1.5 1.1"
              opacity={0.9}
            />
          </g>
        )}

        {/* The car ramp: the glazed bay it occupies on the west flank, a joint
            at every deck, and one gold line showing the way up */}
        <g className="massing__ramp">
          <polygon points={RAMP_VOLUME.front} fill="#4a6a78" opacity={0.96} />
          <polygon points={RAMP_VOLUME.west} fill="#37525e" opacity={0.96} />
          <polygon points={RAMP_VOLUME.top} fill="#6d8894" opacity={0.96} />
          {RAMP_VOLUME.decks.map((deck, index) => (
            <g key={index}>
              <polyline points={deck.front} fill="none" stroke="#8ea8b3" strokeWidth={0.11} strokeOpacity={0.7} />
              <polyline points={deck.west} fill="none" stroke="#7e98a4" strokeWidth={0.1} strokeOpacity={0.55} />
            </g>
          ))}
          <polyline
            points={RAMP_VOLUME.west}
            fill="none"
            stroke="#b9cdd6"
            strokeWidth={0.16}
            strokeOpacity={0.8}
          />
          <polyline
            points={RAMP_PATH}
            fill="none"
            stroke="#f4c676"
            strokeWidth={0.4}
            strokeOpacity={0.95}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </g>
        {/* Portal marker at grade, where the car leaves the forecourt */}
        <circle cx={PORTAL_POINT[0]} cy={PORTAL_POINT[1]} r={0.9} fill="#ffd79e" />
      </svg>

      <div className="massing__readout" aria-live="polite">
        {shownLevel ? (
          <>
            <strong>{shownLevel.code}</strong>
            <span>{shownLevel.name}</span>
            <em>
              {ZONES[shownLevel.zone].short} · {shownLevel.height.toFixed(1)} m
            </em>
          </>
        ) : (
          <>
            <strong>24 levels</strong>
            <span>94′ × 256′ sanctioned hall</span>
            <em>{interactive ? 'Hover a level to name it · click to open it' : 'Levels 01–24 · zone bands to scale'}</em>
          </>
        )}
      </div>

      {!compact && (
        <ul className="massing__legend">
          {(['shop', 'parking', 'residence', 'roof'] as ZoneId[]).map((zone) => (
            <li key={zone}>
              <span className="massing__swatch" style={{ background: TONE[zone].front }} />
              {ZONES[zone].label}
              <small>{ZONES[zone].short}</small>
            </li>
          ))}
          <li>
            <span className="massing__swatch massing__swatch--ramp" />
            Car ramp
            <small>West flank</small>
          </li>
        </ul>
      )}
    </div>
  )
}
