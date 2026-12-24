import { useEffect } from 'react'
import { asset } from '../lib/assets'
import { Cable, Cctv as CctvIcon, ChevronDown, ChevronUp, Expand, Footprints, ExternalLink, Info, Map, PanelLeftOpen, Pause, Play, ScanEye, X } from 'lucide-react'
import { FLOORS, ZONES, getFloor } from '../data/project'
import { CONTROL_ROOM, cameraById, planOf, useCameras, useCctv, type CctvView } from '../lib/cctv'
import type { Area } from '../lib/cameraPlan'
import { bitrate, tiltFor } from '../lib/cameraPlan'
import { useDaylight } from '../lib/daylight'
import { CameraPlanner, SpecEditor } from './CameraPlanner'
import { RACK, SERVICES, SERVICE_IDS, STEPS, countOf, useNetwork, type P3, type Service } from '../lib/network'
import { STACK } from '../lib/towerLayout'
import { floorAvailability } from '../lib/availability'
import { useProjectStore } from '../store/useProjectStore'
import { startShow } from '../lib/showcase'
import { ShowButton } from './Showcase'
import { TimeOfDay } from './TimeOfDay'

/** What stays on screen when the rails are away: the clean view's own bar, the
 *  name of the floor being looked at, and the security-camera card. */

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

/** H shows or hides everything around the building. */
export function useCleanViewKey(): void {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (typing(event.target) || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      const state = useProjectStore.getState()
      if (state.stageView !== '3d' || document.querySelector('[role="dialog"]')) return
      if (event.code === 'KeyH') {
        state.setPureView(!state.pureView)
        if (!state.pureView) startShow()
      }
      else if (event.code === 'Escape' && state.pureView && !state.driveMode) state.setPureView(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

export function CleanViewButton() {
  const setPureView = useProjectStore((state) => state.setPureView)
  const open = () => {
    setPureView(true)
    startShow()
  }
  return (
    <button type="button" className="tool-btn tool-btn--clean" onClick={open} title="Only the building, starting from the front and moving by itself until you touch the mouse or a key (H)">
      <Expand size={14} />
      Clean view
    </button>
  )
}

export function PureBar() {
  const playing = useProjectStore((state) => state.driveMode)
  const setPureView = useProjectStore((state) => state.setPureView)
  return (
    <div className="pure-bar">
      {!playing && <ShowButton />}
      <TimeOfDay />
      <button type="button" className="tool-btn" onClick={() => setPureView(false)} title="Bring the panels and buttons back (H)">
        <PanelLeftOpen size={14} />
        Show panels
      </button>
    </div>
  )
}

/** The floor that was tapped: its name, and a way to the details. */
export function FloorFocusBar() {
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const viewFloor = useProjectStore((state) => state.viewFloor)
  const clearFloor = useProjectStore((state) => state.clearFloor)
  const setPanelsOpen = useProjectStore((state) => state.setPanelsOpen)
  const startWalk = useProjectStore((state) => state.startWalk)
  const floor = getFloor(selectedFloorId)
  if (!floor) return null
  const at = FLOORS.findIndex((entry) => entry.id === floor.id)
  const stock = floorAvailability(floor, units, teamMode)
  return (
    <section className="focus-bar glass-panel" aria-label="Floor on show">
      <span className="focus-bar__code">{floor.code}</span>
      <div className="focus-bar__name">
        <strong>{floor.name}</strong>
        <small>{stock.total > 0 ? `${stock.available} of ${stock.total} available${stock.hidden > 0 && !teamMode ? ` · ${stock.hidden} on request` : ''}` : ZONES[floor.zone].label}</small>
      </div>
      <button type="button" className="icon-btn" onClick={() => viewFloor(FLOORS[at + 1].id)} disabled={at >= FLOORS.length - 1} aria-label="One floor up">
        <ChevronUp size={16} />
      </button>
      <button type="button" className="icon-btn" onClick={() => viewFloor(FLOORS[at - 1].id)} disabled={at <= 0} aria-label="One floor down">
        <ChevronDown size={16} />
      </button>
      <button type="button" className="btn btn--gold btn--small" onClick={() => setPanelsOpen(true)}>
        <Info size={14} /> Details
      </button>
      <button type="button" className="btn btn--ghost btn--small" onClick={() => startWalk(floor.id)}>
        <Footprints size={14} /> Walk here
      </button>
      <button type="button" className="icon-btn" onClick={clearFloor} aria-label="Back to the whole building">
        <X size={16} />
      </button>
    </section>
  )
}

export function CamerasButton() {
  const on = useCctv((state) => state.on)
  return (
    <button
      type="button"
      className={`tool-btn${on ? ' is-active' : ''}`}
      aria-pressed={on}
      onClick={() => {
        if (on) closeCameras()
        else {
          useCctv.setState({ on: true, wires: true, id: null, looking: false, off: [] })
          useProjectStore.getState().setPanelsOpen(false)
          openView('network')
        }
      }}
      title="Every camera and cable, the control room, and a guided tour of how the network works. Suggested layout."
    >
      <CctvIcon size={14} />
      CCTV &amp; network
    </button>
  )
}

function stopLooking(): void {
  if (!useCctv.getState().looking) return
  useCctv.setState({ looking: false })
  const state = useProjectStore.getState()
  useProjectStore.setState({ cameraGoal: state.selectedFloorId ? 'floor' : 'overview', cameraFocus: null, cameraNonce: state.cameraNonce + 1 })
}

function flyTo(from: P3, at: P3): void {
  const state = useProjectStore.getState()
  useProjectStore.setState({
    xray: 'off',
    reveal: null,
    availabilityOpen: false,
    revealOpen: false,
    selectedFloorId: null,
    selectedUnitId: null,
    hoveredFloorId: null,
    cameraGoal: 'network',
    cameraFocus: { x: at[0], y: at[1], z: at[2], distance: 1, from },
    cameraNonce: state.cameraNonce + 1,
  })
}

function openStep(step: number): void {
  useCctv.setState({ step })
  flyTo(STEPS[step].from, STEPS[step].at)
}

export function openView(view: CctvView): void {
  const was = useCctv.getState().view
  if (view === 'cameras') {
    useCctv.setState({ view, id: null })
    if (was !== 'cameras') useProjectStore.getState().showWhole()
    useProjectStore.getState().setPanelsOpen(false)
    return
  }
  useCctv.setState({ view, id: null, looking: false, floor: null, playing: true })
  if (view === 'tour') openStep(0)
  else if (view === 'room') flyTo(ROOM_STEP.from, ROOM_STEP.at)
  else flyTo(STEPS[0].from, STEPS[0].at)
}
const ROOM_STEP = STEPS.find((step) => step.room) ?? { from: [0, 6, 6] as P3, at: [CONTROL_ROOM.x, CONTROL_ROOM.y, CONTROL_ROOM.z] as P3 }

/** Pick one level out of the see-through tower; null shows them all. */
export function focusNetworkFloor(index: number | null): void {
  useCctv.setState({ view: 'network', floor: index })
  if (index === null) flyTo(STEPS[0].from, STEPS[0].at)
  else {
    const y = STACK[index].y + STACK[index].h / 2
    flyTo([40, y + 24, 30], [0, y, -16])
  }
}

export function closeCameras(): void {
  stopLooking()
  if (useCctv.getState().view !== 'cameras') useProjectStore.getState().showWhole()
  useCctv.setState({ on: false, id: null, view: 'cameras', sample: false })
  const state = useProjectStore.getState()
  if (!state.selectedFloorId) state.setPanelsOpen(!state.pureView && state.panelsWanted)
}

export function lookThrough(id: string): void {
  const cam = cameraById(id)
  if (!cam) return
  const reach = 12
  useCctv.setState({ id, looking: true, view: 'cameras' })
  const state = useProjectStore.getState()
  useProjectStore.setState({
    // Walls back on: a camera sees the finished floor, not the opened one.
    xray: 'off',
    reveal: null,
    selectedFloorId: null,
    selectedUnitId: null,
    cameraGoal: 'cctv',
    cameraFocus: { x: cam.x + cam.dir[0] * reach, y: cam.y + cam.dir[1] * reach, z: cam.z + cam.dir[2] * reach, distance: reach, from: [cam.x, cam.y, cam.z] },
    cameraNonce: state.cameraNonce + 1,
  })
}

const TABS: Array<{ id: CctvView; label: string }> = [
  { id: 'network', label: 'Whole network' },
  { id: 'cameras', label: 'Cameras' },
  { id: 'room', label: 'Control room' },
  { id: 'tour', label: 'Network tour' },
]

function NetworkCard() {
  const net = useNetwork()
  const { floor, off } = useCctv()
  const total = net.runs.filter((run) => floor === null || run.index === floor).length
  const toggle = (service: Service) => useCctv.setState({ off: off.includes(service) ? off.filter((x) => x !== service) : [...off, service] })
  return (
    <>
      <div className="net-legend">
        {SERVICE_IDS.map((service) => (
          <button key={service} type="button" aria-pressed={!off.includes(service)} className={off.includes(service) ? 'is-off' : ''} onClick={() => toggle(service)}>
            <i style={{ background: SERVICES[service].color }} />
            <span>
              {SERVICES[service].label}
              <small>{SERVICES[service].note}</small>
            </span>
            <strong>{floor === null ? countOf(net, service) : net.runs.filter((run) => run.index === floor && run.service === service).length}</strong>
          </button>
        ))}
      </div>
      <label>
        Floor
        <select value={floor ?? ''} onChange={(event) => focusNetworkFloor(event.target.value === '' ? null : Number(event.target.value))}>
          <option value="">Whole building</option>
          {[...FLOORS.keys()].reverse().map((i) => (
            <option key={i} value={i}>
              {FLOORS[i].code} · {FLOORS[i].name}
            </option>
          ))}
        </select>
      </label>
      <p className="cctv-panel__note">{total} cables shown. Tap a floor to follow its cables to the cabinet by the lifts, or a colour to hide it.</p>
    </>
  )
}

function RoomCard() {
  return (
    <>
      <ul className="net-rack">
        {RACK.map((unit) => (
          <li key={unit.id}>
            <i style={{ background: unit.service ? SERVICES[unit.service].color : '#94a3b8' }} />
            <strong>{unit.id}</strong>
            <span>{unit.label}</span>
          </li>
        ))}
      </ul>
      <p className="cctv-panel__note">Two operator positions and a video wall. The room’s place on L01 is assumed. Pictures on the screens are drawn, not recorded.</p>
    </>
  )
}

const STEP_SECONDS = 11

function TourCard() {
  const { step, playing } = useCctv()
  const now = STEPS[step]
  const last = step === STEPS.length - 1
  useEffect(() => {
    if (!playing || last) return undefined
    const timer = window.setTimeout(() => openStep(step + 1), STEP_SECONDS * 1000)
    return () => window.clearTimeout(timer)
  }, [playing, step, last])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (typing(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      const at = useCctv.getState()
      if (event.code === 'ArrowRight') openStep(Math.min(STEPS.length - 1, at.step + 1))
      else if (event.code === 'ArrowLeft') openStep(Math.max(0, at.step - 1))
      else if (event.code === 'Space') useCctv.setState({ playing: !at.playing })
      else return
      event.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div className="net-tour" aria-live="polite">
      <small>
        Step {step + 1} of {STEPS.length}
      </small>
      <h3>{now.title}</h3>
      <ul>
        {now.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
      <p className="cctv-panel__count">
        {now.services.map((service) => (
          <span key={service}>
            <i className="dot" style={{ background: SERVICES[service].color }} /> {SERVICES[service].label}
          </span>
        ))}
      </p>
      <div className="net-tour__bar" aria-hidden="true">
        <i key={`${step}-${playing}`} className={playing && !last ? 'is-running' : ''} style={{ animationDuration: `${STEP_SECONDS}s` }} />
      </div>
      <div className="net-tour__actions">
        <button type="button" className="btn btn--ghost btn--small" disabled={step === 0} onClick={() => openStep(step - 1)}>
          Back
        </button>
        <button type="button" className="btn btn--ghost btn--small" onClick={() => (last ? openStep(0) : useCctv.setState({ playing: !playing }))}>
          {playing && !last ? <Pause size={13} /> : <Play size={13} />} {last ? 'Start again' : playing ? 'Pause' : 'Play'}
        </button>
        <button type="button" className="btn btn--gold btn--small" disabled={last} onClick={() => openStep(step + 1)}>
          Next
        </button>
      </div>
    </div>
  )
}

/** The owner's finished office project, exactly as built. */
function SampleViewer() {
  const close = () => useCctv.setState({ sample: false })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div className="net-sample" role="dialog" aria-modal="true" aria-label="Sample CCTV and network project">
      <header>
        <strong>Sample project: two-storey office</strong>
        <span>A finished example of the same system. This is not Serene Heights.</span>
        <button type="button" className="btn btn--gold btn--small" onClick={close} autoFocus>
          <X size={14} /> Back to the tower
        </button>
      </header>
      <iframe src={asset('/assets/cctv/office-sample.html')} title="CCTV and network 3D view of a two-storey office" />
    </div>
  )
}

export function CctvPanel() {
  const { on, view, sample, wires, id, looking, heat, planner, edits } = useCctv()
  const cameras = useCameras()
  const dark = useDaylight((state) => state.hour < 6 || state.hour > 18.5)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const viewFloor = useProjectStore((state) => state.viewFloor)
  if (!on) return null
  const cam = cameraById(id)
  const floor = cam?.place === 'street' ? undefined : cam ? FLOORS[cam.index] : getFloor(selectedFloorId)
  const here = floor ? cameras.filter((entry) => FLOORS[entry.index].id === floor.id) : cameras.filter((entry) => entry.place === 'street')
  const COUNT = (place: string) => cameras.filter((entry) => entry.place === place).length
  // Only planned cameras can be changed; the four on each upper storey are fixed.
  const area: Area | null = cam ? (cam.place === 'street' ? 'outside' : cam.place === 'inside' ? cam.index : null) : null
  return (
    <>
      <section className="cctv-panel glass-panel" aria-label="Security cameras">
        <header>
          <strong>
            <CctvIcon size={15} /> CCTV &amp; network
          </strong>
          <button type="button" className="icon-btn" onClick={closeCameras} aria-label="Close security cameras">
            <X size={16} />
          </button>
        </header>
        <div className="net-tabs" role="group" aria-label="Network views">
          {TABS.map((tab) => (
            <button key={tab.id} type="button" className={view === tab.id ? 'is-active' : ''} aria-pressed={view === tab.id} onClick={() => openView(tab.id)}>
              {tab.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--gold btn--small" onClick={() => {
          stopLooking()
          useCctv.setState({ planner: floor && cam?.place !== 'street' ? FLOORS.findIndex((entry) => entry.id === floor.id) : 'outside' })
        }}>
          <Map size={14} /> Blind spots and camera planner
        </button>
        {view === 'network' && <NetworkCard />}
        {view === 'room' && <RoomCard />}
        {view === 'tour' && <TourCard />}
        {view === 'cameras' && (
          <>
        <p className="cctv-panel__count">
          <span><i className="dot dot--out" /> {COUNT('outside')} outside</span>
          <span><i className="dot dot--in" /> {COUNT('inside')} inside</span>
          <span><i className="dot dot--street" /> {COUNT('street')} at the street</span>
        </p>
        <div className="cctv-panel__pair">
        <button type="button" className={`tool-btn${wires ? ' is-active' : ''}`} aria-pressed={wires} onClick={() => useCctv.setState({ wires: !wires })}>
          <Cable size={14} /> Wiring {wires ? 'on' : 'off'}
        </button>
        <button type="button" className={`tool-btn${heat ? ' is-active' : ''}`} aria-pressed={heat} onClick={() => useCctv.setState({ heat: !heat })} title="Green: faces are clear. Amber: seen from afar. Red: blind spot.">
          <ScanEye size={14} /> Coverage {heat ? 'on' : 'off'}
        </button>
        </div>
        <label>
          Floor
          <select
            value={floor?.id ?? ''}
            onChange={(event) => {
              stopLooking()
              useCctv.setState({ id: null })
              if (event.target.value) viewFloor(event.target.value)
              else {
                useProjectStore.getState().showWhole()
                useProjectStore.getState().setPanelsOpen(false)
              }
            }}
          >
            <option value="">Outside, ground level</option>
            {[...FLOORS].reverse().map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.code} · {entry.name}
              </option>
            ))}
          </select>
        </label>
        {cam && (
          <div className="cctv-panel__cam">
            <strong>{cam.name}</strong>
            <small>{cam.watches}</small>
            <button type="button" className="btn btn--gold btn--small" onClick={() => (looking ? stopLooking() : lookThrough(cam.id))}>
              <ScanEye size={14} /> {looking ? 'Back to the building' : 'Look through this camera'}
            </button>
            {looking && area !== null && (
              <SpecEditor
                spec={cam.spec}
                onChange={(spec) => {
                  useCctv.setState({ edits: { ...edits, [area]: planOf(area, edits).map((entry) => (entry.id === cam.id ? { ...entry, spec, tilt: tiltFor(spec) } : entry)) } })
                  lookThrough(cam.id)
                }}
              />
            )}
          </div>
        )}
        {here.length > 0 && (
          <div className="cctv-panel__list">
            {here.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={entry.id === id ? 'is-active' : ''}
                aria-pressed={entry.id === id}
                onClick={() => (looking ? lookThrough(entry.id) : useCctv.setState({ id: entry.id }))}
              >
                <strong>{entry.id}</strong>
                <span>{entry.name}</span>
              </button>
            ))}
          </div>
        )}
        {here.length === 0 && <p className="cctv-panel__note">Tap a camera, or choose a floor.</p>}
          </>
        )}
        <button type="button" className="net-sample-link" onClick={() => useCctv.setState({ sample: true, playing: false })}>
          <ExternalLink size={13} /> Open the finished office sample
        </button>
        <p className="cctv-panel__note">Suggested layout for presentation, not a security drawing. No live feed is connected.</p>
      </section>
      {sample && <SampleViewer />}
      {planner !== null && <CameraPlanner />}
      {looking && cam && (
        <div className={`cctv-frame${dark ? ' cctv-frame--night' : ''}`} aria-hidden="true">
          <span>{cam.id} · {cam.name}</span>
          <span>{cam.spec.kind === 'fisheye' ? 'Part of the 360° picture' : `${cam.spec.lens} mm`} · {cam.spec.mp} MP · {bitrate(cam.spec).toFixed(1)} Mbit/s{dark ? ' · infra-red' : ''}</span>
          <span>3D preview · not live</span>
        </div>
      )}
    </>
  )
}
