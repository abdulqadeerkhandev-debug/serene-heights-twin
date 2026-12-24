import { useMemo, useState, type KeyboardEvent } from 'react'
import { FLOORS, ZONES, type ZoneId } from '../data/project'
import { useProjectStore } from '../store/useProjectStore'
import { FAR_CARRIAGE, MEDIAN, NEAR_CARRIAGE, NEAR_SERVICE, NEAR_VERGE, PLOT } from '../lib/street'
import { FRONT_FACE, HALF_W, REAR_FACE, ROOF_INDEX, STACK, STREET_INDEX, rampPoint, wx, wz } from '../lib/towerLayout'

/**
 * Axonometric massing illustration: the 94′ × 256′ hall with its narrow side to
 * the boulevard, all 24 levels at their modelled heights (Level 01 below the
 * street), the road in front, and the car ramp inside the rear left corner.
 *
 * Every number comes from the modules the 3D stage uses. It is plain SVG, so it
 * needs no GPU, and it prints. Hovering a level names it; clicking selects it.
 */

interface MassingIllustrationProps {
  compact?: boolean
  interactive?: boolean
  className?: string
}

const TONE: Record<ZoneId, { front: string; side: string; top: string; line: string }> = {
  shop: { front: '#e6cf9f', side: '#c5a870', top: '#f3e6c8', line: '#6d5630' },
  hall: { front: '#c3cfb6', side: '#9cab8d', top: '#dde5d4', line: '#55634a' },
  parking: { front: '#a6b3bd', side: '#84939f', top: '#d3dce1', line: '#4b5b66' },
  residence: { front: '#dcd9d2', side: '#b9b4a9', top: '#f0eee9', line: '#66615a' },
  roof: { front: '#4a4f53', side: '#35393c', top: '#6c7276', line: '#1d2022' },
}

/** Seen from in front and to the right: x runs right, z runs down-left. */
const project = (x: number, y: number, z: number): [number, number] => [x * 0.94 - z * 0.46, x * 0.16 + z * 0.3 - y]

const points = (list: Array<[number, number, number]>): string =>
  list.map(([x, y, z]) => project(x, y, z).map((n) => n.toFixed(2)).join(',')).join(' ')

const LEVELS = STACK.map((item) => {
  const over = item.index === ROOF_INDEX ? 1.4 : 0
  const y0 = item.y
  const y1 = item.index === ROOF_INDEX ? item.y + 1.6 : item.y + item.h
  const x = HALF_W + over
  const f = FRONT_FACE + over
  const r = REAR_FACE - over
  return {
    item,
    front: points([[-x, y0, f], [x, y0, f], [x, y1, f], [-x, y1, f]]),
    side: points([[x, y0, f], [x, y0, r], [x, y1, r], [x, y1, f]]),
    top: points([[-x, y1, f], [x, y1, f], [x, y1, r], [-x, y1, r]]),
  }
})

const RAMP_PATH = (() => {
  const out: string[] = []
  for (let i = STREET_INDEX; i < 12; i += 1) {
    for (let k = 0; k <= 16; k += 1) {
      const p = rampPoint(k / 16)
      out.push(project(wx(p.fx), STACK[i].y + (k / 16) * STACK[i].h, wz(p.fz)).map((n) => n.toFixed(2)).join(','))
    }
  }
  return `M${out.join(' L')}`
})()

const ground = (z0: number, z1: number): string => points([[-46, 0, z0], [46, 0, z0], [46, 0, z1], [-46, 0, z1]])

export function MassingIllustration({ compact = false, interactive = true, className = '' }: MassingIllustrationProps) {
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const [hovered, setHovered] = useState<string | null>(null)
  const shown = FLOORS.find((floor) => floor.id === (hovered ?? selectedFloorId)) ?? null
  const rovingId = selectedFloorId ?? FLOORS[0].id

  const viewBox = useMemo(() => {
    const corners = [
      project(-46, 0, FAR_CARRIAGE.to),
      project(46, 0, FAR_CARRIAGE.to),
      project(46, 0, NEAR_SERVICE.from),
      project(-HALF_W, STACK[ROOF_INDEX].y + 6, REAR_FACE),
      project(HALF_W, STACK[ROOF_INDEX].y + 6, REAR_FACE),
    ]
    const xs = corners.map((c) => c[0])
    const ys = corners.map((c) => c[1])
    const x = Math.min(...xs) - 3
    const y = Math.min(...ys) - 3
    return `${x} ${y} ${Math.max(...xs) - x + 3} ${Math.max(...ys) - y + 3}`
  }, [])

  const focusLevel = (event: KeyboardEvent<SVGGElement>, index: number) => {
    const next = STACK[Math.max(0, Math.min(STACK.length - 1, index))]
    event.preventDefault()
    event.currentTarget.ownerSVGElement?.querySelector<SVGGElement>(`[data-level="${next.floor.id}"]`)?.focus()
    selectFloor(next.floor.id)
  }

  return (
    <div className={`massing${compact ? ' massing--compact' : ''}${interactive ? '' : ' massing--static'} ${className}`.trim()}>
      <svg
        className="massing__svg"
        viewBox={viewBox}
        role={interactive ? 'group' : 'img'}
        aria-label="Serene Heights massing: 24 levels, the narrow 94 foot side facing Main Boulevard, parking on levels 09 to 13"
      >
        <polygon points={points([[-PLOT.halfWidth, 0, PLOT.front], [PLOT.halfWidth, 0, PLOT.front], [PLOT.halfWidth, 0, PLOT.back], [-PLOT.halfWidth, 0, PLOT.back]])} fill="#d9d2c1" opacity={0.9} />
        <polygon points={ground(NEAR_SERVICE.from, NEAR_SERVICE.to)} fill="#5a5d60" />
        <polygon points={ground(NEAR_VERGE.from, NEAR_VERGE.to)} fill="#71875f" />
        <polygon points={ground(NEAR_CARRIAGE.from, NEAR_CARRIAGE.to)} fill="#5a5d60" />
        <polygon points={ground(MEDIAN.from, MEDIAN.to)} fill="#71875f" />
        <polygon points={ground(FAR_CARRIAGE.from, FAR_CARRIAGE.to)} fill="#5a5d60" />

        {LEVELS.map(({ item, front, side, top }) => {
          const { floor } = item
          const tone = TONE[floor.zone]
          const picked = selectedFloorId === floor.id
          const below = item.index < STREET_INDEX
          return (
            <g
              key={floor.id}
              className={`massing__level${picked ? ' is-picked' : ''}`}
              opacity={below ? 0.45 : 1}
              {...(interactive
                ? {
                    role: 'button',
                    tabIndex: floor.id === rovingId ? 0 : -1,
                    'data-level': floor.id,
                    'aria-label': `${floor.code} ${floor.name}, ${floor.height.toFixed(1)} metres high`,
                    'aria-pressed': picked,
                    onPointerEnter: () => setHovered(floor.id),
                    onPointerLeave: () => setHovered((id) => (id === floor.id ? null : id)),
                    onFocus: () => setHovered(floor.id),
                    onBlur: () => setHovered((id) => (id === floor.id ? null : id)),
                    onClick: () => selectFloor(floor.id),
                    onKeyDown: (event: KeyboardEvent<SVGGElement>) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        selectFloor(floor.id)
                      } else if (event.key === 'ArrowUp' || event.key === 'ArrowRight') focusLevel(event, item.index + 1)
                      else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') focusLevel(event, item.index - 1)
                      else if (event.key === 'Home') focusLevel(event, 0)
                      else if (event.key === 'End') focusLevel(event, STACK.length - 1)
                    },
                  }
                : {})}
            >
              <polygon points={side} fill={tone.side} stroke={picked ? '#f4c676' : tone.line} strokeWidth={picked ? 0.5 : 0.14} />
              <polygon points={front} fill={tone.front} stroke={picked ? '#f4c676' : tone.line} strokeWidth={picked ? 0.5 : 0.14} />
              <polygon points={top} fill={tone.top} />
            </g>
          )
        })}

        <polygon
          points={points([[wx(24), STACK[STREET_INDEX].y, FRONT_FACE], [wx(70), STACK[STREET_INDEX].y, FRONT_FACE], [wx(70), STACK[STREET_INDEX].y + 3.3, FRONT_FACE], [wx(24), STACK[STREET_INDEX].y + 3.3, FRONT_FACE]])}
          fill="#2c2a26"
          pointerEvents="none"
        />
        <g className="massing__ramp" pointerEvents="none">
          <path d={RAMP_PATH} fill="none" stroke="#c8792b" strokeWidth={0.5} strokeDasharray="1.2 0.8" opacity={0.85} />
        </g>
      </svg>

      <div className="massing__readout" aria-live="polite">
        {shown ? (
          <>
            <strong>{shown.code}</strong>
            <span>{shown.name}</span>
            <em>
              {ZONES[shown.zone].short} · {shown.height.toFixed(1)} m
            </em>
          </>
        ) : (
          <>
            <strong>24 levels</strong>
            <span>94′ × 256′ sanctioned hall</span>
            <em>{interactive ? 'Hover a level to name it · click to open it' : 'Narrow side to Main Boulevard · storey heights are assumed'}</em>
          </>
        )}
      </div>

      {!compact && (
        <ul className="massing__legend">
          {(['shop', 'hall', 'parking', 'residence', 'roof'] as ZoneId[]).map((zone) => (
            <li key={zone}>
              <span className="massing__swatch" style={{ background: TONE[zone].front }} />
              {ZONES[zone].label}
              <small>{ZONES[zone].short}</small>
            </li>
          ))}
          <li>
            <span className="massing__swatch massing__swatch--ramp" />
            Car ramp
            <small>Inside, rear left</small>
          </li>
        </ul>
      )}
    </div>
  )
}
