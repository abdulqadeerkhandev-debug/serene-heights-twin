import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MousePointerClick } from 'lucide-react'
import { STATUS_META, ZONES, getFloor } from '../data/project'
import { FLOOR_STATUS_LABEL, floorFacilityNote, summarizeFloor } from '../lib/units'
import { formatArea, formatPkr, useProjectStore } from '../store/useProjectStore'

const CARD_WIDTH = 296
const OFFSET = 18

interface PointerPos {
  x: number
  y: number
}

/**
 * Pointer-following identification card for the 3D tower: tells the visitor
 * which floor is under the cursor and which apartments / offices sit on it.
 * Public mode keeps hidden units masked as "On request".
 */
export function HoverCard() {
  const hoveredFloorId = useProjectStore((state) => state.hoveredFloorId)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const setHoveredFloor = useProjectStore((state) => state.setHoveredFloor)

  const [pos, setPos] = useState<PointerPos | null>(null)
  const [placed, setPlaced] = useState({ left: 0, top: 0 })
  const cardRef = useRef<HTMLDivElement>(null)

  const floor = getFloor(hoveredFloorId)
  const visible = Boolean(floor && hoveredFloorId !== selectedFloorId)

  // Track the pointer while a level is hovered; clear the hover if the pointer
  // leaves the canvas or the visitor starts dragging to orbit.
  useEffect(() => {
    if (!hoveredFloorId) return
    const onMove = (event: PointerEvent) => {
      const target = event.target instanceof Element ? event.target : null
      if (!(target instanceof HTMLCanvasElement)) {
        if (target?.closest('.hover-card')) return
        setHoveredFloor(null)
        return
      }
      if (event.pointerType === 'touch' || event.buttons !== 0) {
        setHoveredFloor(null)
        return
      }
      setPos({ x: event.clientX, y: event.clientY })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [hoveredFloorId, setHoveredFloor])

  // Keep the card inside the viewport and let it flip around the cursor.
  useLayoutEffect(() => {
    if (!visible || !pos) return
    const card = cardRef.current
    const width = card?.offsetWidth ?? CARD_WIDTH
    const height = card?.offsetHeight ?? 220
    const vw = window.innerWidth
    const vh = window.innerHeight
    let left = pos.x + OFFSET
    let top = pos.y + OFFSET
    if (left + width > vw - 12) left = pos.x - width - OFFSET
    if (top + height > vh - 12) top = pos.y - height - OFFSET
    left = Math.max(12, Math.min(left, vw - width - 12))
    top = Math.max(78, Math.min(top, vh - height - 12))
    setPlaced({ left, top })
  }, [pos, visible, hoveredFloorId, units, teamMode])

  if (!visible || !floor || !pos) return null

  const zone = ZONES[floor.zone]
  const summary = summarizeFloor(floor, units, teamMode)
  const floorUnits = floor.unitIds.map((id) => units[id]).filter(Boolean)
  const compact = floorUnits.length > 4

  return (
    <div
      ref={cardRef}
      className="hover-card"
      role="tooltip"
      style={{ left: placed.left, top: placed.top, width: CARD_WIDTH }}
      data-floor={floor.code}
    >
      <div className="hover-card__head">
        <span className="hover-card__code">{floor.code}</span>
        <div className="hover-card__title">
          <strong>{floor.name}</strong>
          <small>
            <span style={{ color: zone.color }}>{zone.label}</span> · {FLOOR_STATUS_LABEL[floor.status]}
          </small>
        </div>
      </div>

      {floorUnits.length > 0 ? (
        <>
          <div className={`hover-card__units${compact ? ' is-compact' : ''}`}>
            {floorUnits.map((unit) => {
              const hidden = !teamMode && !unit.publicVisible
              const meta = hidden
                ? { label: 'On request', color: '#93a8b5' }
                : STATUS_META[unit.status]
              return (
                <div className="hover-unit" key={unit.id}>
                  <div className="hover-unit__top">
                    <span className="hover-unit__code">{unit.code}</span>
                    <span className="hover-unit__status" style={{ color: meta.color }}>
                      <span className="status-dot" style={{ background: meta.color }} />
                      {meta.label}
                    </span>
                  </div>
                  <span className="hover-unit__meta">
                    {compact ? formatArea(unit.areaSqft) : `${unit.type} · ${formatArea(unit.areaSqft)}`}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="hover-card__foot">
            <span>
              <strong>{summary.available}</strong> of {summary.total} available
              {summary.fromPricePkr ? ` · from ${formatPkr(summary.fromPricePkr)}` : ''}
            </span>
            <MousePointerClick size={11} />
          </div>
        </>
      ) : (
        <>
          <p className="hover-card__facility">{floorFacilityNote(floor)}</p>
          <div className="hover-card__foot">
            <span>{floor.status === 'completed' ? 'Grey structure complete' : 'No saleable units listed'}</span>
            <MousePointerClick size={11} />
          </div>
        </>
      )}
    </div>
  )
}
