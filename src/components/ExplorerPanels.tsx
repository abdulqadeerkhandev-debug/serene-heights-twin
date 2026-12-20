import { useEffect, useRef } from 'react'
import {
  ArrowUpRight,
  BedDouble,
  Briefcase,
  Building2,
  Camera,
  Car,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Info,
  Layers,
  Lock,
  Mail,
  MessageSquareText,
  Phone,
  RotateCcw,
  TreePine,
  Users,
  X,
} from 'lucide-react'
import {
  FLOORS,
  PROJECT,
  STATUS_META,
  ZONES,
  getFloor,
  type Floor,
  type Unit,
  type UnitStatus,
  type ZoneId,
} from '../data/project'
import {
  formatArea,
  formatPkr,
  useProjectStore,
} from '../store/useProjectStore'
import { floorUnitSummary, summarizeFloor } from '../lib/units'
import { FloorPlate } from './FloorPlate'

const ZONE_ORDER: ZoneId[] = ['hotel', 'coworking', 'office', 'parking', 'commercial', 'roof']

function ZoneIcon({ zone, size = 15 }: { zone: ZoneId; size?: number }) {
  if (zone === 'hotel') return <BedDouble size={size} />
  if (zone === 'office') return <Briefcase size={size} />
  if (zone === 'parking') return <Car size={size} />
  if (zone === 'coworking') return <Users size={size} />
  if (zone === 'roof') return <TreePine size={size} />
  return <Building2 size={size} />
}

/* ------------------------------------------------------------------ */
/* Left rail: project title + level selector                            */
/* ------------------------------------------------------------------ */

export function LeftPanel() {
  const units = useProjectStore((state) => state.units)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const teamMode = useProjectStore((state) => state.teamMode)
  const floorRefs = useRef<Record<string, HTMLButtonElement | null>>({})

  useEffect(() => {
    if (!selectedFloorId) return
    const node = floorRefs.current[selectedFloorId]
    if (node) node.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selectedFloorId])

  return (
    <aside className="left-rail glass-panel" aria-label="Project overview and level selector">
      <div className="rail-head">
        <p className="eyebrow eyebrow--gold">
          <span className="eyebrow-line" />
          {PROJECT.kicker}
        </p>
        <h1 className="project-title">
          Serene Heights
          <span>Lahore</span>
        </h1>
        <p className="project-sub">Interactive development twin</p>
        <div className="stat-grid">
          {PROJECT.snapshot.map((stat) => (
            <div className="stat" key={stat.label}>
              <strong>{stat.value}</strong>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rail-section-head">
        <span>
          <Layers size={14} /> Levels
        </span>
        <small>{FLOORS.length + 1} nodes</small>
      </div>

      <div className="levels-scroll" role="list">
        {ZONE_ORDER.map((zone) => {
          const zoneFloors = FLOORS.filter((floor) => floor.zone === zone).slice().reverse()
          if (zoneFloors.length === 0) return null
          const zoneMeta = ZONES[zone]
          return (
            <div className="level-group" key={zone}>
              <div className="level-group-head">
                <span className="zone-dot" style={{ background: zoneMeta.color }} />
                <span>{zoneMeta.label}</span>
                <small>{zoneFloors.length}</small>
              </div>
              {zoneFloors.map((floor) => {
                const active = selectedFloorId === floor.id
                return (
                  <button
                    key={floor.id}
                    ref={(node) => {
                      floorRefs.current[floor.id] = node
                    }}
                    type="button"
                    role="listitem"
                    className={`floor-row${active ? ' is-active' : ''}`}
                    onClick={() => selectFloor(floor.id)}
                    aria-pressed={active}
                  >
                    <span className="floor-code">{floor.code}</span>
                    <span className="floor-row-copy">
                      <strong>{floor.name}</strong>
                      <small>
                        {floor.status === 'completed' && <span className="done-dot" />}
                        {floorUnitSummary(floor, units, teamMode)}
                      </small>
                    </span>
                    <ChevronRight size={15} className="floor-chevron" />
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>

      <div className="rail-foot">
        <Info size={13} />
        <p>
          Public + partner data loaded. <strong>Lower Ground</strong> is marked complete; inventory and the storey
          count (21 vs 24) stay provisional until drawings arrive.
        </p>
      </div>
    </aside>
  )
}

/* ------------------------------------------------------------------ */
/* Mobile level selector                                                */
/* ------------------------------------------------------------------ */

export function MobileLevelBar() {
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const clearFloor = useProjectStore((state) => state.clearFloor)
  return (
    <div className="mobile-level-bar glass-panel">
      <label htmlFor="mobile-level-select">Level</label>
      <select
        id="mobile-level-select"
        value={selectedFloorId ?? ''}
        onChange={(event) => {
          if (event.target.value) selectFloor(event.target.value)
          else clearFloor()
        }}
      >
        <option value="">Whole building</option>
        {ZONE_ORDER.map((zone) => (
          <optgroup key={zone} label={ZONES[zone].label}>
            {FLOORS.filter((floor) => floor.zone === zone)
              .slice()
              .reverse()
              .map((floor) => (
                <option key={floor.id} value={floor.id}>
                  {floor.code} · {floor.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Stage toolbar                                                        */
/* ------------------------------------------------------------------ */

export function StageToolbar() {
  const focusFront = useProjectStore((state) => state.focusFront)
  const resetView = useProjectStore((state) => state.resetView)
  return (
    <div className="stage-toolbar">
      <button type="button" className="tool-btn" onClick={focusFront}>
        <Camera size={14} />
        Front elevation
      </button>
      <button type="button" className="tool-btn" onClick={resetView}>
        <RotateCcw size={14} />
        Reset view
      </button>
      <span className="orbit-hint">Drag to orbit · scroll to zoom · hover to identify a floor · click to open</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Right rail: floor + unit detail                                      */
/* ------------------------------------------------------------------ */

function EmptyRightPanel() {
  const openLead = useProjectStore((state) => state.openLead)
  return (
    <div className="detail-empty">
      <div className="detail-empty-icon">
        <Building2 size={22} />
      </div>
      <p className="eyebrow eyebrow--gold">Start exploring</p>
      <h2>Hover to identify. Click to inspect.</h2>
      <p className="detail-lead">
        The building is modelled as an interactive stack. Hover any level to see its apartments or offices, then
        click to zoom in, isolate it and check availability.
      </p>
      <button type="button" className="btn btn--gold btn--wide empty-enquire" onClick={() => openLead()}>
        <MessageSquareText size={15} />
        Register your interest
      </button>
      <div className="zone-list">
        {ZONE_ORDER.map((zone) => (
          <div className="zone-list-row" key={zone}>
            <span className="zone-icon" style={{ color: ZONES[zone].color, borderColor: `${ZONES[zone].color}33` }}>
              <ZoneIcon zone={zone} />
            </span>
            <div>
              <strong>{ZONES[zone].label}</strong>
              <small>{ZONES[zone].blurb}</small>
            </div>
          </div>
        ))}
      </div>
      <div className="notice-card">
        <Info size={15} />
        <p>
          <strong>Provisional setup.</strong> Project facts and imagery come from the official Serene Heights
          website. Unit statuses are demo data until the developer shares the inventory sheet and sanctioned plans.
        </p>
      </div>
    </div>
  )
}

function UnitStatusPill({ unit, teamMode }: { unit: Unit; teamMode: boolean }) {
  const hidden = !teamMode && !unit.publicVisible
  if (hidden) {
    return (
      <span className="status-pill status-pill--enquire">
        <span className="status-dot" />
        Status on request
      </span>
    )
  }
  const meta = STATUS_META[unit.status]
  return (
    <span className="status-pill" style={{ color: meta.color, background: meta.soft, borderColor: `${meta.color}44` }}>
      <span className="status-dot" style={{ background: meta.color }} />
      {meta.label}
    </span>
  )
}

function UnitDetail({ floor, unit }: { floor: Floor; unit: Unit }) {
  const teamMode = useProjectStore((state) => state.teamMode)
  const setStatus = useProjectStore((state) => state.setStatus)
  const togglePublicVisible = useProjectStore((state) => state.togglePublicVisible)
  const setBuyer = useProjectStore((state) => state.setBuyer)
  const setNote = useProjectStore((state) => state.setNote)
  const openLead = useProjectStore((state) => state.openLead)

  const hidden = !teamMode && !unit.publicVisible
  const statusCopy: Record<UnitStatus, string> = {
    available: 'Ready to book. Confirm the current price and payment plan with the sales team.',
    reserved: 'Currently on hold. Ask sales about release dates or similar units.',
    sold: 'Sold. Ask sales about similar units on other floors.',
  }
  const enquirySubject = encodeURIComponent(`Serene Heights — Unit ${unit.code} enquiry`)
  const enquiryBody = encodeURIComponent(
    `Assalam-o-Alaikum,\n\nI am interested in unit ${unit.code} (${unit.type}, ${formatArea(unit.areaSqft)}) on ${floor.name} at Serene Heights Lahore. Please share availability, price and the payment plan.\n\nThank you.`,
  )

  return (
    <div className="unit-detail">
      <div className="unit-detail-top">
        <div>
          <p className="eyebrow">Selected unit</p>
          <h3>{unit.code}</h3>
        </div>
        <UnitStatusPill unit={unit} teamMode={teamMode} />
      </div>

      <div className="unit-spec-grid">
        <div>
          <span>Type</span>
          <strong>{unit.type}</strong>
        </div>
        <div>
          <span>Area</span>
          <strong>{formatArea(unit.areaSqft)}</strong>
        </div>
        <div>
          <span>Price</span>
          <strong>{formatPkr(unit.pricePkr)}</strong>
        </div>
        <div>
          <span>Floor</span>
          <strong>{floor.code} · {ZONES[floor.zone].label}</strong>
        </div>
      </div>

      {unit.pricePkr && (
        <p className="price-note">
          Indicative at PKR {unit.rate?.toLocaleString('en-PK')}/sq ft · confirm final price, taxes and payment plan with sales.
        </p>
      )}

      <p className="status-copy">
        {hidden
          ? 'The team has not published this unit’s status. Contact sales for availability.'
          : statusCopy[unit.status]}
      </p>

      <div className="unit-cta-row">
        <button
          type="button"
          className="btn btn--gold"
          onClick={() => openLead({ floorId: floor.id, unitId: unit.id })}
        >
          <MessageSquareText size={15} />
          Enquire about {unit.code}
        </button>
        <a
          className="btn btn--ghost"
          href={`tel:${floor.zone === 'hotel' ? PROJECT.contact.apartments : PROJECT.contact.corporate}`}
        >
          <Phone size={15} />
          Call sales
        </a>
      </div>
      <a
        className="unit-mail-link"
        href={`mailto:${PROJECT.contact.email}?subject=${enquirySubject}&body=${enquiryBody}`}
      >
        <Mail size={12} /> Or email {PROJECT.contact.email}
      </a>

      {teamMode && (
        <div className="team-editor">
          <div className="team-editor-head">
            <span>
              <Lock size={13} /> Team controls
            </span>
            <small>Saved locally in this browser</small>
          </div>

          <div className="field">
            <label>Status</label>
            <div className="segmented">
              {(Object.keys(STATUS_META) as UnitStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  className={unit.status === status ? 'is-active' : ''}
                  style={
                    unit.status === status
                      ? { color: STATUS_META[status].color, borderColor: `${STATUS_META[status].color}66`, background: STATUS_META[status].soft }
                      : undefined
                  }
                  onClick={() => setStatus(unit.id, status)}
                >
                  {STATUS_META[status].label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className={`visibility-toggle${unit.publicVisible ? ' is-public' : ''}`}
            onClick={() => togglePublicVisible(unit.id)}
            aria-pressed={unit.publicVisible}
          >
            {unit.publicVisible ? <Eye size={15} /> : <EyeOff size={15} />}
            <span>
              <strong>{unit.publicVisible ? 'Status visible to public' : 'Status hidden from public'}</strong>
              <small>{unit.publicVisible ? 'Visitors see the current status.' : 'Visitors see “Status on request”.'}</small>
            </span>
            <span className="switch" aria-hidden="true" />
          </button>

          <div className="field">
            <label htmlFor={`buyer-${unit.id}`}>Buyer / hold name</label>
            <input
              id={`buyer-${unit.id}`}
              type="text"
              value={unit.buyer ?? ''}
              placeholder="e.g. Booking ref or client name"
              onChange={(event) => setBuyer(unit.id, event.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor={`note-${unit.id}`}>Internal note</label>
            <textarea
              id={`note-${unit.id}`}
              rows={2}
              value={unit.note ?? ''}
              placeholder="Only the team sees this note."
              onChange={(event) => setNote(unit.id, event.target.value)}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function RightPanel() {
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const selectedUnitId = useProjectStore((state) => state.selectedUnitId)
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const selectUnit = useProjectStore((state) => state.selectUnit)
  const clearFloor = useProjectStore((state) => state.clearFloor)
  const openLead = useProjectStore((state) => state.openLead)
  const scrollRef = useRef<HTMLDivElement>(null)
  const unitRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!selectedUnitId) return
    const timer = window.setTimeout(() => {
      unitRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }, 140)
    return () => window.clearTimeout(timer)
  }, [selectedUnitId])

  const floor = getFloor(selectedFloorId)
  if (!floor) {
    return (
      <aside className="right-rail glass-panel is-empty" aria-label="Floor and unit details">
        <EmptyRightPanel />
      </aside>
    )
  }

  const floorUnits = floor.unitIds.map((id) => units[id]).filter(Boolean)
  const selectedUnit = floorUnits.find((unit) => unit.id === selectedUnitId) ?? null
  const summary = summarizeFloor(floor, units, teamMode)
  const publicHiddenCount = teamMode ? 0 : summary.hidden
  const availableCount = summary.available
  const zone = ZONES[floor.zone]
  const statusLabel =
    floor.status === 'completed' ? 'Completed' : floor.status === 'construction' ? 'Under construction' : 'Planned'

  return (
    <aside className="right-rail glass-panel" aria-label="Floor and unit details">
      <div className="detail-scroll" ref={scrollRef}>
        <div className="detail-head">
          <div className="detail-head-top">
            <span className="zone-chip" style={{ color: zone.color, borderColor: `${zone.color}44`, background: `${zone.color}14` }}>
              <ZoneIcon zone={floor.zone} size={13} />
              {zone.label}
            </span>
            <button type="button" className="icon-btn" onClick={clearFloor} aria-label="Close floor details">
              <X size={17} />
            </button>
          </div>
          <div className="floor-title-row">
            <span className="floor-big-code">{floor.code}</span>
            <div>
              <h2>{floor.name}</h2>
              <span className={`status-tag status-tag--${floor.status}`}>
                {floor.status === 'completed' && <Check size={12} />}
                {statusLabel}
              </span>
            </div>
          </div>
          <p className="detail-lead">{floor.description}</p>
          <ul className="feature-list">
            {floor.features.map((feature) => (
              <li key={feature}>
                <Check size={12} />
                {feature}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="floor-enquire-btn"
            onClick={() => openLead({ floorId: floor.id })}
          >
            <MessageSquareText size={13} />
            Enquire about {floor.code} · {floor.name}
          </button>
        </div>

        {floor.zone === 'commercial' && floor.id === 'lg' && (
          <div className="completed-card">
            <span className="completed-icon">
              <Check size={16} />
            </span>
            <div>
              <strong>Lower Ground is complete</strong>
              <p>
                Marked completed from the client’s update. Fit-out, handover and commercial inventory will be added
                once the developer shares the lower-ground document.
              </p>
            </div>
          </div>
        )}

        {floorUnits.length > 0 ? (
          <>
            <div className="section-head">
              <div>
                <p className="eyebrow">Apartments & offices</p>
                <h3>Units on this floor</h3>
              </div>
              <span className="sample-chip">Demo inventory</span>
            </div>
            <div className="unit-summary-row">
              <span>
                <strong>{availableCount}</strong> available
              </span>
              <span>
                <strong>{floorUnits.length}</strong> units
              </span>
              {publicHiddenCount > 0 && (
                <span>
                  <strong>{publicHiddenCount}</strong> on request
                </span>
              )}
            </div>

            <FloorPlate
              floor={floor}
              units={floorUnits}
              selectedUnitId={selectedUnit?.id ?? null}
              teamMode={teamMode}
              onSelect={(unitId) => selectUnit(unitId)}
            />

            <div className="unit-list">
              {floorUnits.map((unit) => {
                const hidden = !teamMode && !unit.publicVisible
                const meta = hidden
                  ? { label: 'On request', color: '#93a8b5', soft: 'rgba(147,168,181,0.12)' }
                  : STATUS_META[unit.status]
                const active = selectedUnit?.id === unit.id
                return (
                  <button
                    key={unit.id}
                    type="button"
                    className={`unit-card${active ? ' is-active' : ''}`}
                    onClick={() => selectUnit(unit.id)}
                    aria-pressed={active}
                  >
                    <span className="unit-card-code">{unit.code}</span>
                    <span className="unit-card-main">
                      <strong>{unit.type}</strong>
                      <small>{formatArea(unit.areaSqft)}</small>
                    </span>
                    <span className="unit-card-status" style={{ color: meta.color }}>
                      <span className="status-dot" style={{ background: meta.color }} />
                      {meta.label}
                    </span>
                  </button>
                )
              })}
            </div>

            {selectedUnit ? (
              <div ref={unitRef} className="unit-detail-anchor">
                <UnitDetail floor={floor} unit={selectedUnit} />
              </div>
            ) : (
              <div className="pick-unit-hint">
                <Info size={15} />
                <p>Select a unit on the plan or in the list to see its price, status and enquiry options.</p>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="section-head">
              <div>
                <p className="eyebrow">Inventory</p>
                <h3>{floor.zone === 'roof' ? 'Rooftop amenities' : 'Floor inventory'}</h3>
              </div>
              <span className="sample-chip sample-chip--muted">Sheet pending</span>
            </div>
            <div className="notice-card">
              <Info size={15} />
              <p>
                {floor.zone === 'roof'
                  ? 'The helipad, sky garden and rooftop retreat are shown as amenities. No saleable inventory is assigned to this level.'
                  : floor.zone === 'parking'
                    ? 'Parking is operated as a shared building facility. Allocation and pricing will be confirmed from the developer’s sheet.'
                    : floor.zone === 'coworking'
                      ? 'Co-working memberships and private suites are sold on request. The level is ready for a unit layout once the operator’s plan arrives.'
                      : 'This level is set up and ready for the developer’s floor plan and inventory sheet. No saleable units have been published yet.'}
              </p>
            </div>
            <div className="unit-cta-row">
              <button
                type="button"
                className="btn btn--gold"
                onClick={() => openLead({ floorId: floor.id })}
              >
                <MessageSquareText size={15} />
                Ask about this floor
              </button>
              <a className="btn btn--ghost" href={`tel:${floor.zone === 'hotel' ? PROJECT.contact.apartments : PROJECT.contact.corporate}`}>
                <Phone size={15} />
                Call sales
              </a>
            </div>
          </>
        )}

        <p className="detail-disclaimer">
          <Info size={12} /> Prototype data for demonstration. Prices and availability must be verified with the
          developer’s authorised sales team.
        </p>
      </div>
    </aside>
  )
}

export function RightRail() {
  return <RightPanel />
}

export function ExploreFooterNote() {
  return (
    <a className="stage-contact" href={`tel:${PROJECT.contact.corporate}`}>
      <span>
        <small>Corporate sales</small>
        {PROJECT.contact.corporate}
      </span>
      <ArrowUpRight size={15} />
    </a>
  )
}
