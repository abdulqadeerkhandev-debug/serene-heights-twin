import { STATUS_META, type Floor, type Unit } from '../data/project'

interface FloorPlateProps {
  floor: Floor
  units: Unit[]
  selectedUnitId: string | null
  teamMode: boolean
  onSelect: (unitId: string) => void
}

export function FloorPlate({ floor, units, selectedUnitId, teamMode, onSelect }: FloorPlateProps) {
  const compact = units.length > 4
  return (
    <div className="plate-wrap">
      <div className="plate-head">
        <span>Level {floor.code} · schematic plan</span>
        <span className="plate-north">MAIN BOULEVARD ↑</span>
      </div>
      <svg
        className="floor-plate"
        viewBox="0 0 100 60"
        role="group"
        aria-label={`Schematic unit plan for ${floor.name}`}
      >
        <defs>
          <pattern id="plate-grid" width="4" height="4" patternUnits="userSpaceOnUse">
            <path d="M 4 0 L 0 0 0 4" fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="0.22" />
          </pattern>
        </defs>
        <rect x="0.6" y="0.6" width="98.8" height="58.8" rx="2.4" fill="#0b1b25" stroke="rgba(210,226,236,0.2)" strokeWidth="0.45" />
        <rect x="1.2" y="1.2" width="97.6" height="57.6" rx="2" fill="url(#plate-grid)" />
        {/* Central corridor */}
        <rect x="46" y="2" width="8" height="56" rx="1" fill="rgba(255,255,255,0.035)" />
        <line x1="50" y1="2" x2="50" y2="58" stroke="rgba(255,255,255,0.09)" strokeWidth="0.25" strokeDasharray="1.2 1.4" />
        <text x="50" y="30.6" textAnchor="middle" className="plate-corridor-label" transform="rotate(-90 50 30)">
          {compact ? 'CENTRAL CORRIDOR' : 'CORRIDOR'}
        </text>

        {units.map((unit) => {
          const hiddenPublic = !teamMode && !unit.publicVisible
          const meta = hiddenPublic
            ? { color: '#93a8b5', soft: 'rgba(147,168,181,0.12)' }
            : STATUS_META[unit.status]
          const selected = unit.id === selectedUnitId
          const cx = unit.x + unit.w / 2
          const contentH = unit.h
          const codeY = unit.y + contentH * 0.3
          const typeY = unit.y + contentH * 0.52
          const areaY = unit.y + contentH * 0.69
          const statusY = unit.y + contentH * 0.87

          return (
            <g
              key={unit.id}
              className={`plate-unit${selected ? ' is-selected' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={`Unit ${unit.code}, ${unit.type}, ${unit.areaSqft} square feet, ${hiddenPublic ? 'status on request' : STATUS_META[unit.status].label}`}
              onClick={() => onSelect(unit.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(unit.id)
                }
              }}
            >
              <rect
                x={unit.x}
                y={unit.y}
                width={unit.w}
                height={unit.h}
                rx="1.5"
                fill={meta.soft}
                stroke={selected ? '#f4c676' : meta.color}
                strokeOpacity={selected ? 1 : 0.65}
                strokeWidth={selected ? 0.75 : 0.38}
              />
              {selected && (
                <rect
                  x={unit.x + 0.8}
                  y={unit.y + 0.8}
                  width={unit.w - 1.6}
                  height={unit.h - 1.6}
                  rx="1"
                  fill="none"
                  stroke="#f4c676"
                  strokeOpacity="0.35"
                  strokeWidth="0.25"
                />
              )}
              <text x={cx} y={codeY} textAnchor="middle" className="plate-unit-code">
                {unit.code}
              </text>
              <text x={cx} y={typeY} textAnchor="middle" className="plate-unit-type">
                {compact ? `${unit.type === 'Corporate office' ? 'Office' : unit.type} · ${unit.areaSqft.toLocaleString('en-US')} sf` : unit.type}
              </text>
              {!compact && (
                <text x={cx} y={areaY} textAnchor="middle" className="plate-unit-area">
                  {unit.areaSqft.toLocaleString('en-US')} sq ft
                </text>
              )}
              <text x={cx} y={statusY} textAnchor="middle" className="plate-unit-status" fill={hiddenPublic ? '#b7c7d1' : meta.color}>
                {hiddenPublic ? 'Status on request' : STATUS_META[unit.status].label}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="plate-foot">
        Schematic only — unit boundaries, areas and availability are demo data until the developer inventory sheet is loaded.
      </p>
    </div>
  )
}
