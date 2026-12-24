import { SoundButton } from './PlayPads'
import { useEffect, useRef, useState } from 'react'
import { Helicopter, ArrowUpRight, Box, Building, Building2, Camera, Car, Check, ChevronRight, Clapperboard, Ellipsis, Eye, EyeOff, Footprints, Home, Info, Layers, Lock, Mail, MessageSquareText, PanelLeft, Phone, Play, RotateCcw, Ruler, ScanEye, Store, TreePine, X } from 'lucide-react'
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
import { startShow } from '../lib/showcase'
import {
  formatArea,
  formatPkr,
  useProjectStore,
} from '../store/useProjectStore'
import { TourButton } from './GuidedTour'
import { TimeOfDay } from './TimeOfDay'
import { CamerasButton, CleanViewButton } from './ViewControls'
import { useDriveHud } from '../lib/drive'
import { roleCan } from '../data/roles'
import { useTenant } from '../lib/tenant'
import { supportsWebGL } from '../three/GpuFallback'
import { floorUnitSummary, summarizeFloor } from '../lib/units'
import { floorAvailability } from '../lib/availability'
import { PlanViewer } from './PlanViewer'
import { MassingIllustration } from './MassingIllustration'
import { pairForUnit } from '../lib/towerLayout'

const ZONE_ORDER: ZoneId[] = ['roof', 'residence', 'hall', 'parking', 'shop']

function ZoneIcon({ zone, size = 15 }: { zone: ZoneId; size?: number }) {
  if (zone === 'shop') return <Store size={size} />
  if (zone === 'parking') return <Car size={size} />
  if (zone === 'residence') return <Home size={size} />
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
        <small>{FLOORS.length} levels</small>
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
          Unit inventory, areas and the 24-level stack come from the supplied sanctioned drawings.
          <strong> Level 01</strong> (LG) grey structure is complete and the ground-floor slab is next; availability and prices stay demo data. Shop names come from the developer’s renders and are not confirmed tenants.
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

/**
 * The 3D tower / 2D plan / TVC tour switch. Shared by the stage toolbar and the
 * tour's bottom bar so the three views stay one control wherever you are.
 */
export function ViewSwitch({ compact = false }: { compact?: boolean }) {
  const stageView = useProjectStore((state) => state.stageView)
  const setStageView = useProjectStore((state) => state.setStageView)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const driveMode = useProjectStore((state) => state.driveMode)
  const features = useTenant().features

  return (
    <div
      className={`view-switch${compact ? ' view-switch--compact' : ''}`}
      role="group"
      aria-label="3D tower, 2D plan or TVC tour"
    >
      <button
        type="button"
        className={`view-switch-btn${stageView === '3d' && !driveMode ? ' is-active' : ''}`}
        onClick={() => setStageView('3d')}
        aria-pressed={stageView === '3d' && !driveMode}
      >
        <Box size={13} />
        {compact ? '3D' : '3D tower'}
      </button>
      <button
        type="button"
        className={`view-switch-btn${stageView === '2d' ? ' is-active' : ''}`}
        onClick={() => {
          if (!selectedFloorId) selectFloor(FLOORS[0].id)
          setStageView('2d')
        }}
        aria-pressed={stageView === '2d'}
      >
        <Ruler size={13} />
        {compact ? '2D' : '2D plan'}
      </button>
      {features.tvc && (
        <button
          type="button"
          className={`view-switch-btn${stageView === 'tour' ? ' is-active' : ''}`}
          onClick={() => setStageView('tour')}
          aria-pressed={stageView === 'tour'}
          title="The developer’s launch film, shot by shot"
        >
          <Clapperboard size={13} />
          {compact ? 'TVC' : 'TVC tour'}
        </button>
      )}
    </div>
  )
}

const carPlace = (at: string | null): string => {
  const floor = FLOORS.find((entry) => entry.id === at)
  return floor ? ` · ${floor.code}` : ''
}

export function StageToolbar() {
  const focusFront = useProjectStore((state) => state.focusFront)
  const resetView = useProjectStore((state) => state.resetView)
  const panelsOpen = useProjectStore((state) => state.panelsOpen)
  const toggleRails = useProjectStore((state) => state.toggleRails)
  const surroundings = useProjectStore((state) => state.surroundings)
  const toggleSurroundings = useProjectStore((state) => state.toggleSurroundings)
  const [more, setMore] = useState(false)
  const stageView = useProjectStore((state) => state.stageView)
  const xray = useProjectStore((state) => state.xray)
  const cycleXray = useProjectStore((state) => state.cycleXray)
  const driveMode = useProjectStore((state) => state.driveMode)
  const startDrive = useProjectStore((state) => state.startDrive)
  const startWalk = useProjectStore((state) => state.startWalk)
  const startFly = useProjectStore((state) => state.startFly)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const selectedFloor = FLOORS.find((floor) => floor.id === selectedFloorId)
  const leaveDrive = useProjectStore((state) => state.leaveDrive)
  const continueDrive = useProjectStore((state) => state.continueDrive)
  const pausedDrive = useProjectStore((state) => state.pausedDrive)
  const hud = useDriveHud()
  const availabilityOpen = useProjectStore((state) => state.availabilityOpen)
  const reveal = useProjectStore((state) => state.reveal)
  const clearReveal = useProjectStore((state) => state.clearReveal)
  const openAvailability = useProjectStore((state) => state.openAvailability)
  const xrayOn = xray !== 'off' || reveal !== null
  const features = useTenant().features
  const canRender3d = supportsWebGL()

  const toggleStock = () => {
    if (availabilityOpen || reveal) {
      clearReveal()
      useProjectStore.setState({ availabilityOpen: false, revealOpen: false })
      return
    }
    openAvailability()
  }

  return (
    <div className="stage-toolbar">
      <ViewSwitch />
      {stageView === 'tour' ? (
        <span className="orbit-hint">
          ← → step a shot · Space plays · J K scrub · F fullscreen · “3D behind” poses the live tower
          behind the frame
        </span>
      ) : stageView === '3d' ? (
        <>
          {features.xray && (
          <button
            type="button"
            className={`tool-btn tool-btn--xray${xrayOn ? ' is-active' : ''}`}
            onClick={() => {
              cycleXray()
              useProjectStore.setState({ reveal: null, availabilityOpen: false, revealOpen: false })
            }}
            aria-pressed={xray !== 'off'}
            title="Opens one floor at a time and shows which units on it are available. Click another floor to open that one instead."
          >
            <ScanEye size={14} />
            X-ray {xray === 'off' ? 'off' : 'on'}
          </button>
          )}
          {features.xray && (
          <button
            type="button"
            className={`tool-btn tool-btn--stock${availabilityOpen || reveal ? ' is-active' : ''}`}
            onClick={toggleStock}
            aria-pressed={availabilityOpen || Boolean(reveal)}
            title="Which floor has how many shops left"
          >
            <Store size={14} />
            Stock by floor
          </button>
          )}
          {features.drive && canRender3d && (
          <button
            type="button"
            className={`tool-btn tool-btn--drive${driveMode ? ' is-active' : ''}`}
            onClick={() => (driveMode ? leaveDrive() : startDrive())}
            aria-pressed={driveMode}
            title="Drive from Main Boulevard into the building and up the ramp to the parking decks"
          >
            <Car size={14} />
            {!driveMode ? 'Drive the tower' : hud.mode === 'walk' ? 'Exit walk' : hud.mode === 'fly' ? (hud.landed ? 'Get out here' : 'End flight') : hud.levelId ? 'Exit car here' : 'Exit drive'}
          </button>
          )}
          {features.drive && canRender3d && (driveMode ? hud.mode === 'walk' && hud.carAt : pausedDrive) && (
          <button type="button" className="tool-btn tool-btn--resume" onClick={continueDrive} title="Get back into your car where you left it">
            <Play size={14} />
            Continue drive{carPlace(driveMode ? hud.carAt : pausedDrive)}
          </button>
          )}
          {features.drive && canRender3d && !driveMode && (
          <button
            type="button"
            className="tool-btn tool-btn--walk"
            onClick={() => startWalk(selectedFloorId)}
            title="Walk round the building yourself. Starts on the floor you have selected, or outside the entrance."
          >
            <Footprints size={14} />
            {selectedFloor ? `Walk ${selectedFloor.code}` : 'Walk'}
          </button>
          )}
          {features.drive && canRender3d && !driveMode && (
          <button type="button" className="tool-btn tool-btn--fly" onClick={startFly} title="Take off from the rooftop helipad and fly round the tower yourself">
            <Helicopter size={14} />
            Fly
          </button>
          )}
          {features.drive && canRender3d && !driveMode && <TourButton />}
          {canRender3d && <TimeOfDay />}
          {!driveMode && (
            <button type="button" className="tool-btn tool-btn--rails" aria-pressed={panelsOpen} onClick={toggleRails} title="Project facts and the list of levels">
              <PanelLeft size={14} />
              {panelsOpen ? 'Hide info' : 'Show info'}
            </button>
          )}
          {!driveMode && (
            <>
              <button type="button" className="tool-btn" onClick={resetView}>
                <RotateCcw size={14} />
                Reset view
              </button>
            </>
          )}
          {driveMode && canRender3d && <CleanViewButton />}
          {!driveMode && (
            <button type="button" className="tool-btn" aria-expanded={more} onClick={() => setMore(!more)} title="Other views, sound, cameras and surroundings">
              <Ellipsis size={14} />
              {more ? 'Less' : 'More'}
            </button>
          )}
          {more && !driveMode && (
            <>
              <button type="button" className="tool-btn" onClick={startShow} title="From the front, then round the building and through its floors by itself. Any key or mouse movement stops it.">
                <Building size={14} />
                Whole building
              </button>
              <button type="button" className="tool-btn" onClick={focusFront}>
                <Camera size={14} />
                Front elevation
              </button>
          {canRender3d && (
            <button type="button" className={`tool-btn${surroundings ? ' is-active' : ''}`} aria-pressed={surroundings} onClick={toggleSurroundings} title="Neighbouring buildings and their names. They always show while you drive or walk.">
              <Building2 size={14} />
              Surroundings {surroundings ? 'on' : 'off'}
            </button>
          )}
          {canRender3d && <SoundButton />}
          {canRender3d && <CleanViewButton />}
          {features.cameras && canRender3d && <CamerasButton />}
            </>
          )}
          <span className="orbit-hint">
            {driveMode && hud.mode === 'fly'
              ? 'Space up · Shift down · W S forward and back · A D turn · R flies you back to the helipad · Esc exits'
              : driveMode
              ? 'W A S D to move · E drives you up a deck, or calls the lift on foot · F gets in and out of the car · Esc exits'
              : xray !== 'off'
                ? 'One floor is open · gold = available · click a unit for its details, or another floor to open that one'
                : 'Drag to orbit · scroll to zoom · click a floor to open it · click it again for its details · H for a clean view'}
          </span>
        </>
      ) : (
        <span className="orbit-hint">
          Sanctioned drawing in black &amp; white · click any unit to read its area, dimensions and status
        </span>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Right rail: floor + unit detail                                      */
/* ------------------------------------------------------------------ */

/**
 * A compact list of saleable floors with their live counts, used by the drive
 * HUD rail ("pick a shop floor while you are in the car") and by the parking
 * decks to point at the shops below. Counts come from the same availability
 * arithmetic as the stock board and the X-ray tags, so public statuses stay masked.
 */
function FloorPicker({ zone, activeId }: { zone: ZoneId; activeId?: string | null }) {
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const floors = FLOORS.filter((floor) => floor.zone === zone && floor.unitIds.length > 0)
  if (floors.length === 0) return null
  return (
    <div className="floor-picker" role="list" aria-label={zone === 'shop' ? 'Shop floors' : 'Residence floors'}>
      {floors.map((floor) => {
        const row = floorAvailability(floor, units, teamMode)
        const active = activeId === floor.id
        return (
          <button
            key={floor.id}
            type="button"
            role="listitem"
            className={`floor-row floor-picker__row${active ? ' is-active' : ''}${row.available === 0 ? ' is-empty' : ''}`}
            onClick={() => selectFloor(floor.id)}
            aria-pressed={active}
          >
            <span className="floor-code">{floor.code}</span>
            <span className="floor-row-copy">
              <strong>{floor.name}</strong>
              <small>
                {row.available} of {row.total} available
                {!teamMode && row.hidden > 0 ? ` · ${row.hidden} on request` : ''}
              </small>
            </span>
            <ChevronRight size={15} className="floor-chevron" />
          </button>
        )
      })}
    </div>
  )
}

function EmptyRightPanel() {
  const openLead = useProjectStore((state) => state.openLead)
  const driveMode = useProjectStore((state) => state.driveMode)
  if (driveMode) {
    return (
      <div className="detail-empty detail-empty--drive">
        <div className="detail-empty-icon">
          <Car size={22} />
        </div>
        <p className="eyebrow eyebrow--gold">Drive mode · inspect from the car</p>
        <h2>Pick a floor to see its shops</h2>
        <p className="detail-lead">
          Drive in up the right-hand ramp to the ground floor, and out by the left-hand ramp from the lower ground.
          The inner ramp at the rear climbs to the parking decks on L09–L13. Choose a
          floor here to read its shops, availability and prices while the car stays where it is. Park, press F and
          take a lift to see the floors on foot.
        </p>
        <div className="floor-picker-group">
          <p className="eyebrow eyebrow--gold">
            <Store size={12} /> Shops &amp; showrooms · L01–L07
          </p>
          <FloorPicker zone="shop" />
        </div>
        <div className="floor-picker-group">
          <p className="eyebrow eyebrow--gold">
            <Home size={12} /> Residences · L18–L23
          </p>
          <FloorPicker zone="residence" />
        </div>
      </div>
    )
  }
  return (
    <div className="detail-empty">
      <div className="detail-empty-icon">
        <Building2 size={22} />
      </div>
      <p className="eyebrow eyebrow--gold">Start exploring</p>
      <h2>Hover to identify. Click to inspect.</h2>
      <p className="detail-lead">
        The building is modelled as an interactive stack. Hover any level to see its shops, parking decks, open halls or
        residences, then click to zoom in, isolate it and check availability.
      </p>
      <MassingIllustration compact interactive={false} />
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
          <strong>Official + demo data.</strong> Unit codes, areas, dimensions and the 24-level stack come from the
          supplied sanctioned drawings; amenities from the official June 2026 catalogue. Prices are indicative
          benchmarks and unit statuses are demo data until the developer shares a price and inventory sheet.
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
  const approvePublish = useProjectStore((state) => state.approvePublish)
  const rejectPublish = useProjectStore((state) => state.rejectPublish)
  const role = useProjectStore((state) => state.role)
  const setBuyer = useProjectStore((state) => state.setBuyer)
  const setNote = useProjectStore((state) => state.setNote)
  const openLead = useProjectStore((state) => state.openLead)
  const startWalk = useProjectStore((state) => state.startWalk)
  const pair = pairForUnit(unit.id)

  const hidden = !teamMode && !unit.publicVisible
  const canApprove = roleCan(role, 'publish.approve')
  const pendingPublish = !unit.publicVisible && Boolean(unit.publishRequestedAt)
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

      <div className="unit-dims">
        <span>
          <Footprints size={12} /> See it from inside
        </span>
        <button type="button" className="btn btn--gold btn--small" onClick={() => startWalk(floor.id, unit.id)}>
          Walk into {unit.code}
        </button>
      </div>

      {pair && (
        <div className="unit-dims">
          <span>
            <Store size={12} /> Two-storey shop (sample)
          </span>
          <strong>
            {pair.lowerCode} on L02 + {pair.upperCode} on L03, with its own stairs and lift. Which shops are sold as pairs is to be
            confirmed.
          </strong>
        </div>
      )}

      {unit.dim && (
        <div className="unit-dims">
          <span>
            <Ruler size={12} /> Dimensions on the drawing
          </span>
          <strong>{unit.dim}</strong>
        </div>
      )}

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
          href={`tel:${floor.zone === 'residence' ? PROJECT.contact.apartments : PROJECT.contact.corporate}`}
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
            className={`visibility-toggle${unit.publicVisible ? ' is-public' : ''}${pendingPublish ? ' is-pending' : ''}`}
            onClick={() => togglePublicVisible(unit.id)}
            aria-pressed={unit.publicVisible}
          >
            {unit.publicVisible ? <Eye size={15} /> : <EyeOff size={15} />}
            <span>
              <strong>
                {unit.publicVisible
                  ? 'Status visible to public'
                  : pendingPublish
                    ? 'Publish approval pending'
                    : 'Status hidden from public'}
              </strong>
              <small>
                {unit.publicVisible
                  ? 'Visitors see the current status.'
                  : pendingPublish
                    ? `Requested by ${unit.publishRequestedBy ?? 'team'} · awaiting HOD, Director or CEO.`
                    : canApprove
                      ? 'Visitors see “Status on request”. Switch on to publish.'
                      : 'Visitors see “Status on request”. Switch on to request approval.'}
              </small>
            </span>
            <span className="switch" aria-hidden="true" />
          </button>
          {pendingPublish && (
            <div className="publish-actions publish-actions--editor">
              {canApprove ? (
                <>
                  <button type="button" className="btn btn--gold btn--small approve-publish" onClick={() => approvePublish(unit.id)}>
                    <Check size={13} /> Approve publish
                  </button>
                  <button type="button" className="btn btn--ghost btn--small decline-publish" onClick={() => rejectPublish(unit.id)}>
                    Decline
                  </button>
                </>
              ) : (
                <small className="publish-wait">Waiting for HOD, Director or CEO approval — you can switch it off again to cancel.</small>
              )}
            </div>
          )}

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
  const zoomToUnit = useProjectStore((state) => state.zoomToUnit)
  const setPanelsOpen = useProjectStore((state) => state.setPanelsOpen)
  const clearFloor = useProjectStore((state) => state.clearFloor)
  const openLead = useProjectStore((state) => state.openLead)
  const stageView = useProjectStore((state) => state.stageView)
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
    floor.status === 'completed' ? 'Grey structure complete' : floor.status === 'construction' ? 'Under construction' : 'Planned'

  return (
    <aside className="right-rail glass-panel" aria-label="Floor and unit details">
      <div className="detail-scroll" ref={scrollRef}>
        <div className="detail-head">
          <div className="detail-head-top">
            <span className="zone-chip" style={{ color: zone.color, borderColor: `${zone.color}44`, background: `${zone.color}14` }}>
              <ZoneIcon zone={floor.zone} size={13} />
              {zone.label}
            </span>
            {stageView === '3d' && (
              <button type="button" className="detail-hide" onClick={() => setPanelsOpen(false)}>
                Hide info
              </button>
            )}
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

        {floor.status === 'completed' && (
          <div className="completed-card">
            <span className="completed-icon">
              <Check size={16} />
            </span>
            <div>
              <strong>Grey structure complete</strong>
              <p>
                The lower ground’s concrete structure is finished and the ground-floor slab is next. Finishes, shop fit-out and handover are still to come
                from the developer.
              </p>
            </div>
          </div>
        )}

        {floorUnits.length > 0 ? (
          <>
            <div className="section-head">
              <div>
                <p className="eyebrow">Sanctioned plan · level {floor.level}</p>
                <h3>Units on this level</h3>
              </div>
              <span className="sample-chip">Status: demo</span>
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

            {stageView === '3d' && <PlanViewer floorId={floor.id} compact />}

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
                    onClick={() => zoomToUnit(unit.id)}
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
              <span className="sample-chip sample-chip--muted">No saleable units</span>
            </div>
            <div className="notice-card">
              <Info size={15} />
              <p>
                {floor.zone === 'roof'
                  ? 'Helipad, four generators (3,500 kW), two 15,000-gallon tanks and roof plant. No saleable inventory is assigned to this level. The terrace restaurant in the 3D model is a sample, not on the drawings.'
                  : floor.zone === 'hall'
                    ? 'The drawings show this level as one open hall with no units on it. Its use has not been confirmed by the developer.'
                    : 'Parking is operated as a shared building facility with a ramp loop and three lifts. Bays are allocated on request rather than sold as units.'}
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
              <a className="btn btn--ghost" href={`tel:${floor.zone === 'residence' ? PROJECT.contact.apartments : PROJECT.contact.corporate}`}>
                <Phone size={15} />
                Call sales
              </a>
            </div>
            {floor.zone === 'parking' && (
              <div className="shop-jump">
                <p className="eyebrow eyebrow--gold">
                  <Store size={12} /> Shops inside the building · L01–L07
                </p>
                <p className="shop-jump__lead">
                  This level is parking only. The shops and showrooms are on Levels 01–07 — open one
                  to see its shops, availability and prices, and tap a bay in the 3D view to zoom into it.
                </p>
                <FloorPicker zone="shop" />
              </div>
            )}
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
