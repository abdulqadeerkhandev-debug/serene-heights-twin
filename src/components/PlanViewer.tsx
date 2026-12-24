import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Maximize2, Minus, Plus, RotateCcw, X } from 'lucide-react'
import { FLOORS, STATUS_META, ZONES, getFloor, type Unit } from '../data/project'
import { formatArea, formatPkr, useProjectStore } from '../store/useProjectStore'

interface PlanViewerProps {
  /** Level to show. Defaults to the level selected on the tower, else Level 01. */
  floorId?: string | null
  compact?: boolean
  onClose?: () => void
}

/**
 * 2D black-and-white plan viewer.
 *
 * Renders the supplied sanctioned drawing for a level and pins a hotspot on
 * every unit at the position its label occupies on the sheet. Works as a
 * full-stage view and as a compact preview in the right rail.
 */
export function PlanViewer({ floorId, compact = false, onClose }: PlanViewerProps) {
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const selectedUnitId = useProjectStore((state) => state.selectedUnitId)
  const selectUnit = useProjectStore((state) => state.selectUnit)
  const zoomToUnit = useProjectStore((state) => state.zoomToUnit)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const openLead = useProjectStore((state) => state.openLead)

  const storeFloorId = useProjectStore((state) => state.selectedFloorId)
  const floor = getFloor(floorId ?? storeFloorId ?? null) ?? FLOORS[0]
  const [zoom, setZoom] = useState(1)
  const [showLabels, setShowLabels] = useState(!compact)
  const [sheetWidth, setSheetWidth] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  const floorUnits = useMemo(
    () => floor.unitIds.map((id) => units[id]).filter(Boolean),
    [floor.unitIds, units],
  )

  const totals = useMemo(() => {
    // Hidden units are never counted in the public view, only named as on request.
    const available = floorUnits.filter((unit) => (teamMode || unit.publicVisible) && unit.status === 'available').length
    const hidden = teamMode ? 0 : floorUnits.filter((unit) => !unit.publicVisible).length
    const area = floorUnits.reduce((sum, unit) => sum + unit.areaSqft, 0)
    return { available, hidden, area, count: floorUnits.length }
  }, [floorUnits, teamMode])

  const index = FLOORS.findIndex((item) => item.id === floor.id)

  const step = (delta: number) => {
    const next = FLOORS[index + delta]
    if (!next) return
    selectFloor(next.id)
    setZoom(1)
  }

  // Reset zoom when the level changes.
  useEffect(() => {
    setZoom(1)
    if (scroller.current) scroller.current.scrollTop = 0
  }, [floor.id])

  // Measure the rendered sheet: below ~520px a label pill would cover more of
  // the drawing than the unit it names, so only the pins are shown.
  useEffect(() => {
    const el = sheetRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      setSheetWidth(entry.contentRect.width)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [floor.id])

  const labelsVisible = showLabels && sheetWidth >= 520

  return (
    <section
      className={`plan-viewer${compact ? ' plan-viewer--compact' : ''}`}
      aria-label={`Level ${floor.level} sanctioned floor plan`}
    >
      <header className="plan-viewer__bar">
        <div className="plan-viewer__title">
          <span className="plan-viewer__level">Level {floor.level}</span>
          <span>{floor.name}</span>
          <span className="plan-viewer__zone" style={{ color: ZONES[floor.zone].color }}>
            {ZONES[floor.zone].label}
          </span>
        </div>
        <div className="plan-viewer__tools">
          {!compact && (
            <>
              <button type="button" className="plan-tool" onClick={() => step(-1)} disabled={index <= 0} title="Previous level">
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="plan-tool"
                onClick={() => step(1)}
                disabled={index >= FLOORS.length - 1}
                title="Next level"
              >
                <ChevronRight size={15} />
              </button>
              <span className="plan-tool-sep" aria-hidden="true" />
              <button
                type="button"
                className={`plan-tool${showLabels ? ' is-on' : ''}`}
                onClick={() => setShowLabels((value) => !value)}
                title="Toggle unit labels"
              >
                <Maximize2 size={14} />
              </button>
              <button type="button" className="plan-tool" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} title="Zoom out">
                <Minus size={14} />
              </button>
              <span className="plan-zoom">{Math.round(zoom * 100)}%</span>
              <button type="button" className="plan-tool" onClick={() => setZoom((z) => Math.min(3, z + 0.25))} title="Zoom in">
                <Plus size={14} />
              </button>
              <button type="button" className="plan-tool" onClick={() => setZoom(1)} title="Reset zoom">
                <RotateCcw size={14} />
              </button>
            </>
          )}
          {onClose && (
            <button type="button" className="plan-tool plan-tool--close" onClick={onClose} aria-label="Close plan view">
              <X size={16} />
            </button>
          )}
        </div>
      </header>

      <div className="plan-viewer__scroll" ref={scroller}>
        <div
          ref={sheetRef}
          className={`plan-viewer__sheet${labelsVisible ? '' : ' is-unlabelled'}`}
          style={{ width: `${zoom * 100}%` }}
          onClick={(event) => {
            if (event.target === event.currentTarget) selectUnit(null)
          }}
        >
          {floor.sheet ? (
            <img src={floor.sheet} alt={`Sanctioned floor plan for level ${floor.level}`} draggable={false} />
          ) : (
            <div className="plan-viewer__missing">Drawing not supplied for this level.</div>
          )}

          {floorUnits.map((unit) => (
            <PlanHotspot
              key={unit.id}
              unit={unit}
              active={unit.id === selectedUnitId}
              teamMode={teamMode}
              showLabel={labelsVisible}
              onSelect={() => zoomToUnit(unit.id)}
            />
          ))}
        </div>
      </div>

      <footer className="plan-viewer__foot">
        <span>
          <strong>{totals.count}</strong> units · <strong>{formatArea(totals.area)}</strong> planned area
        </span>
        <span className="plan-viewer__avail">
          <span className="status-dot" style={{ background: STATUS_META.available.color }} />
          {totals.available} available{totals.hidden > 0 ? ` · ${totals.hidden} on request` : ''}
        </span>
        {!compact && (
          <button type="button" className="plan-enquire" onClick={() => openLead({ floorId: floor.id })}>
            Enquire about level {floor.level}
          </button>
        )}
      </footer>

      {!compact && (
        <p className="plan-viewer__note">
          Drawing reproduced from the supplied sanctioned plan set. Areas are as written on the sheet; availability and
          prices are demo data until the developer issues a status and price list.
        </p>
      )}
    </section>
  )
}

function PlanHotspot({
  unit,
  active,
  teamMode,
  showLabel,
  onSelect,
}: {
  unit: Unit
  active: boolean
  teamMode: boolean
  showLabel: boolean
  onSelect: () => void
}) {
  const hidden = !teamMode && !unit.publicVisible
  const meta = hidden ? { label: 'On request', color: '#5d6f7a' } : STATUS_META[unit.status]
  return (
    <button
      type="button"
      className={`plan-hotspot${active ? ' is-active' : ''}${hidden ? ' is-hidden-status' : ''}`}
      style={{ left: `${unit.px ?? 50}%`, top: `${unit.py ?? 50}%`, ['--spot' as string]: meta.color }}
      onClick={(event) => {
        event.stopPropagation()
        onSelect()
      }}
      aria-label={`Unit ${unit.code}, ${unit.type}, ${unit.areaSqft} square feet, ${meta.label}`}
      title={`${unit.code} · ${unit.type} · ${formatArea(unit.areaSqft)} · ${meta.label}`}
    >
      <span className="plan-hotspot__pin" />
      {showLabel && (
        <span className="plan-hotspot__label">
          <strong>{unit.code}</strong>
          <em>{unit.areaSqft.toLocaleString('en-US')} sf</em>
          <em className="plan-hotspot__status" style={{ color: meta.color }}>{meta.label}</em>
          {active && <small>{formatPkr(unit.pricePkr)} · indicative</small>}
        </span>
      )}
    </button>
  )
}
