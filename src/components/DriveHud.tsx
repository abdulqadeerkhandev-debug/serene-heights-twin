import { useEffect } from 'react'
import { ArrowUpDown, CarFront, Helicopter, House, Eye, Lightbulb, Info, Maximize2, Tv, Play, ChevronDown, ChevronUp, Footprints, Gauge, RotateCcw, Video, X } from 'lucide-react'
import { DRIVE_KEYS, FLY_KEYS, WALK_KEYS, releaseDriveInput, sendDriveCommand, useDriveHud } from '../lib/drive'
import { FLOORS, ZONES, type ZoneId } from '../data/project'
import { useSettings } from '../lib/settings'
import { useTv } from '../lib/tv'
import { PlayPads, PlaySettings } from './PlayPads'
import { clock, dayOfYear, sunTimes, useDaylight } from '../lib/daylight'
import { floorAvailability, unitTone } from '../lib/availability'
import { useProjectStore } from '../store/useProjectStore'

/**
 * Controls for driving and walking.
 *
 * Shows where the visitor is, what they can do there, the lift's floor buttons
 * and the key legend. Every button feeds the same command path as the keyboard,
 * so touch devices can do everything too.
 */

const LIFT_LABEL: Record<ZoneId, string> = { shop: 'Shops', hall: 'Hall', parking: 'Parking', residence: 'Homes', roof: 'Roof' }

/** Shops or homes on this level, and the one being passed. */
function FloorStock({ levelId, unitId }: { levelId: string; unitId: string | null }) {
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const doorStock = useProjectStore((state) => state.doorStock)
  const setDoorStock = useProjectStore((state) => state.setDoorStock)
  const startWalk = useProjectStore((state) => state.startWalk)
  const floor = FLOORS.find((entry) => entry.id === levelId)
  if (!floor || floor.unitIds.length === 0) return null
  const stock = floorAvailability(floor, units, teamMode)
  const near = unitId ? units[unitId] : undefined
  const noun = floor.zone === 'residence' ? 'homes' : 'shops'
  return (
    <div className="drive-stock">
      {near && (
        <div className="drive-stock__near">
          <i style={{ background: unitTone(near, teamMode).color }} />
          <div>
            <strong>
              {floor.zone === 'residence' ? 'Home' : 'Shop'} {near.code} · {unitTone(near, teamMode).label}
            </strong>
            <small>{near.areaSqft.toLocaleString()} sq ft</small>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label={`Details of ${near.code}`}
            title="Open its details"
            onClick={() => useProjectStore.setState({ selectedFloorId: floor.id, selectedUnitId: near.id, panelsOpen: true, pureView: false })}
          >
            <Info size={14} />
          </button>
        </div>
      )}
      <details>
        <summary>
          <strong>
            {stock.available} of {stock.total}
          </strong>{' '}
          {noun} available here{stock.hidden > 0 && !teamMode ? ` · ${stock.hidden} on request` : ''}
        </summary>
        <div className="drive-stock__list">
          {floor.unitIds.map((id) => {
            const unit = units[id]
            if (!unit) return null
            const tone = unitTone(unit, teamMode)
            return (
              <button key={id} type="button" className={id === unitId ? 'is-here' : ''} style={{ borderColor: tone.color }} title={`${tone.label}. Walk into ${unit.code}`} onClick={() => startWalk(floor.id, id)}>
                <strong>{unit.code}</strong>
                <small>{tone.label}</small>
              </button>
            )
          })}
        </div>
        <label className="drive-stock__toggle">
          <input type="checkbox" checked={doorStock} onChange={(event) => setDoorStock(event.target.checked)} /> Show status at every door
        </label>
        <small className="drive-stock__note">Demo availability. Tap a number to walk in.</small>
      </details>
    </div>
  )
}

/** The hour, changed from where the visitor stands. */
function TimeStrip() {
  const { hour, season, setHour } = useDaylight()
  const { rise, set } = sunTimes(dayOfYear(season))
  const times: Array<[string, number]> = [['Sunrise', rise + 0.3], ['Noon', 12.2], ['Sunset', set - 0.2], ['Night', 20.5]]
  return (
    <div className="drive-time" role="group" aria-label="Time outside">
      <div className="drive-time__row">
        <input
          type="range"
          min={0}
          max={23.95}
          step={0.05}
          value={hour}
          aria-label="Time outside the window"
          aria-valuetext={clock(hour)}
          onChange={(event) => setHour(Number(event.target.value))}
          // Hand the keyboard back to walking and driving.
          onPointerUp={(event) => event.currentTarget.blur()}
        />
        <strong>{clock(hour)}</strong>
      </div>
      <div className="drive-time__chips">
        {times.map(([label, at]) => (
          <button key={label} type="button" className={Math.abs(hour - at) < 0.05 ? 'is-active' : ''} onClick={() => setHour(at)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function DriveHud() {
  const hud = useDriveHud()
  const { fullView, roomLights } = useSettings()
  const leaveDrive = useProjectStore((state) => state.leaveDrive)
  const continueDrive = useProjectStore((state) => state.continueDrive)
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const carFloor = FLOORS.find((floor) => floor.id === hud.carAt)
  const liftNote = (stop: number): string => {
    const floor = FLOORS[stop]
    const stock = floorAvailability(floor, units, teamMode)
    return stock.total > 0 ? `${stock.available} free` : LIFT_LABEL[floor.zone]
  }

  // Release any held touch inputs if the HUD unmounts.
  useEffect(() => releaseDriveInput, [])

  const walking = hud.mode === 'walk'
  const flying = hud.mode === 'fly'
  const startFly = useProjectStore((state) => state.startFly)
  const tv = useTv()
  const tvHome = tv.home !== null
  const level = FLOORS.find((floor) => floor.id === hud.levelId) ?? null
  const parking = FLOORS.filter((floor) => floor.zone === 'parking')
  const deck = level ? parking.findIndex((floor) => floor.id === level.id) + 1 : 0
  const street = level?.level === '02'

  return (
    <>
      <section className="drive-hud glass-panel" aria-label={walking ? 'Walking controls' : flying ? 'Helicopter controls' : 'Vehicle walkthrough controls'}>
        <header className="drive-hud__head">
          <span className="drive-hud__badge">
            {walking ? <Footprints size={15} /> : flying ? <Helicopter size={15} /> : <CarFront size={15} />} {walking ? 'On foot' : flying ? 'Flying' : 'Drive mode'}
          </span>
          <button type="button" className="icon-btn" onClick={leaveDrive} aria-label="Exit drive mode" title={flying && hud.landed ? 'Get out on the roof' : !walking && level ? 'Get out here, beside your car' : 'Back to the whole building'}>
            <X size={16} />
          </button>
        </header>

        {!walking && (
          <div className="drive-hud__speed">
            <Gauge size={18} />
            <strong>{Math.round(hud.speed)}</strong>
            <span>km/h</span>
            {flying && (
              <>
                <strong>{hud.height}</strong>
                <span>m up</span>
              </>
            )}
          </div>
        )}

        <div className="drive-hud__level">
          <span className="drive-hud__level-code">{level ? level.code : flying ? 'Air' : 'Road'}</span>
          <div>
            <strong>{level ? level.name : flying ? 'Over Gulberg, Lahore' : 'Main Boulevard, Gulberg'}</strong>
            <small>
              {level
                ? deck > 0
                  ? `Parking deck ${deck} of ${parking.length}`
                  : street
                    ? 'Ground floor · ramp up from Main Boulevard'
                    : ZONES[level.zone].label
                : 'Liberty Roundabout to the west · Kalma Chowk and CBD Punjab to the east'}
            </small>
          </div>
        </div>

        {hud.prompt && (
          <p className="drive-hud__prompt" role="status">
            {hud.prompt}
          </p>
        )}

        {level && !hud.lift?.inside && <FloorStock levelId={level.id} unitId={hud.unitId} />}

        {hud.lift?.inside && (
          <div className="lift-ask" role="group" aria-label={`${hud.lift.name}: choose a floor`}>
            <strong>{hud.lift.moving ? 'Going to your floor…' : 'Which floor would you like?'}</strong>
            <small>
              {hud.lift.name} · {hud.lift.moving ? 'passing' : 'now at'} {FLOORS[hud.lift.level].code} {FLOORS[hud.lift.level].name}
            </small>
            <div className="lift-panel">
            {[...hud.lift.stops].reverse().map((stop) => (
              <button
                key={stop}
                type="button"
                className={`lift-panel__btn${hud.lift?.level === stop ? ' is-here' : ''}`}
                disabled={hud.lift?.moving}
                onClick={() => sendDriveCommand({ ride: stop })}
                title={FLOORS[stop].name}
              >
                {FLOORS[stop].code}
                <small>{liftNote(stop)}</small>
              </button>
            ))}
            </div>
          </div>
        )}

        {(level || flying) && !hud.lift?.inside && <TimeStrip />}

        {flying ? (
          <>
            <div className="drive-hud__actions">
              <button type="button" className="btn btn--gold btn--small drive-hud__lifts" onClick={() => sendDriveCommand('reset')} disabled={hud.landed || hud.auto}>
                <House size={14} /> Fly me back to the helipad <kbd>R</kbd>
              </button>
              <button type="button" className="btn btn--ghost btn--small drive-hud__lifts" onClick={() => sendDriveCommand('seat')} disabled={!hud.landed}>
                <Footprints size={14} /> Get out on the roof <kbd>F</kbd>
              </button>
            </div>
            <div className="drive-hud__row">
              <button type="button" className="drive-mini" onClick={() => sendDriveCommand('camera')}>
                <Video size={13} /> {hud.camera === 'chase' ? 'Outside camera' : 'Nose camera'} <kbd>C</kbd>
              </button>
              <button type="button" className="drive-mini" aria-pressed={hud.lights} onClick={() => sendDriveCommand('lights')}>
                <Lightbulb size={13} /> Landing light {hud.lights ? 'on' : 'off'} <kbd>L</kbd>
              </button>
            </div>
          </>
        ) : walking ? (
          <div className="drive-hud__actions">
            {level?.zone === 'roof' && (
              <button type="button" className="btn btn--gold btn--small drive-hud__lifts" onClick={startFly}>
                <Helicopter size={14} /> Fly the helicopter
              </button>
            )}
            {hud.carAt && (
              <button type="button" className="btn btn--gold btn--small drive-hud__lifts" onClick={continueDrive}>
                <Play size={14} /> Continue drive{carFloor ? ` · car on ${carFloor.code}` : ''} <kbd>V</kbd>
              </button>
            )}
            <button type="button" className={`btn btn--small ${hud.carAt ? 'btn--ghost' : 'btn--gold'}`} onClick={() => sendDriveCommand('lift')} disabled={!hud.lift || hud.lift.inside}>
              <ArrowUpDown size={14} /> Call lift <kbd>E</kbd>
            </button>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => sendDriveCommand('seat')} disabled={!hud.nearCar}>
              <CarFront size={14} /> Get in car <kbd>F</kbd>
            </button>
            {level && !hud.lift && (
              <button type="button" className="btn btn--ghost btn--small drive-hud__lifts" onClick={() => sendDriveCommand('toLifts')}>
                <ArrowUpDown size={14} /> Take me to the lifts
              </button>
            )}
            {level && level.zone !== 'roof' && !hud.lift?.inside && (
              <button type="button" className="btn btn--ghost btn--small drive-hud__lifts" onClick={() => sendDriveCommand('toWindow')}>
                <Eye size={14} /> Look out of a window
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="drive-hud__actions">
              <button type="button" className="btn btn--gold btn--small" onClick={() => sendDriveCommand('lift')} disabled={hud.auto}>
                <ChevronUp size={14} /> Ramp up <kbd>E</kbd>
              </button>
              <button type="button" className="btn btn--ghost btn--small" onClick={() => sendDriveCommand('liftDown')} disabled={hud.auto}>
                <ChevronDown size={14} /> Ramp down <kbd>Q</kbd>
              </button>
            </div>
            <button type="button" className="btn btn--ghost btn--small drive-hud__seat" onClick={() => sendDriveCommand('seat')} disabled={hud.auto}>
              <Footprints size={14} /> Get out and walk <kbd>F</kbd>
            </button>
            <div className="drive-hud__row">
              <button type="button" className="drive-mini" onClick={() => sendDriveCommand('camera')}>
                <Video size={13} /> {hud.camera === 'chase' ? 'Chase camera' : 'Bonnet camera'} <kbd>C</kbd>
              </button>
              <button type="button" className="drive-mini" onClick={() => sendDriveCommand('reset')}>
                <RotateCcw size={13} /> Reset car <kbd>R</kbd>
              </button>
              <button type="button" className="drive-mini" aria-pressed={hud.lights} onClick={() => sendDriveCommand('lights')}>
                <Lightbulb size={13} /> Lights {hud.lights ? 'on' : 'off'} <kbd>L</kbd>
              </button>
            </div>
          </>
        )}

        {level && walking && hud.tv && (
          <div className="drive-hud__actions">
            <button type="button" className={`btn btn--small ${tvHome ? 'btn--ghost' : 'btn--gold'}${tvHome ? '' : ' drive-hud__lifts'}`} aria-pressed={tvHome} onClick={() => sendDriveCommand('tv')}>
              <Tv size={14} /> {tvHome ? 'Turn off TV' : 'Turn on TV'} <kbd>T</kbd>
            </button>
            {tvHome && (
              <button type="button" className="btn btn--gold btn--small" onClick={() => useTv.setState({ full: true })}>
                <Maximize2 size={14} /> Full screen
              </button>
            )}
          </div>
        )}
        {tvHome && tv.muted && <p className="drive-hud__aside">Your browser started the film without sound. Turn the TV off and on for sound.</p>}
        {tv.failed && hud.tv && <p className="drive-hud__aside">The film did not load. Check the connection and press Turn on TV again.</p>}

        {level && walking && !hud.lift?.inside && (
          <div className="drive-hud__row">
            <button type="button" className="drive-mini" aria-pressed={fullView} title="Hides the facade stone on this floor so the whole view shows. This is not the design." onClick={() => useSettings.setState({ fullView: !fullView })}>
              <Eye size={13} /> Full view {fullView ? 'on' : 'off'}
            </button>
            <button type="button" className="drive-mini" aria-pressed={roomLights} onClick={() => useSettings.setState({ roomLights: !roomLights })}>
              <Lightbulb size={13} /> Room lights {roomLights ? 'on' : 'off'}
            </button>
          </div>
        )}
        {level && walking && fullView && <p className="drive-hud__aside">Outer walls hidden to show the view. The real facade has stone between the windows.</p>}
        {level && walking && level.zone === 'hall' && level.level !== '08' && <p className="drive-hud__aside">Sample office layout. The use of this floor is not confirmed.</p>}
        {level?.zone === 'roof' && walking && <p className="drive-hud__aside">Sample restaurant. The drawings show only the helipad and roof plant here.</p>}
        <PlaySettings mode={hud.mode} />

        <details className="drive-hud__keys">
          <summary>Keyboard controls</summary>
          <ul>
            {(walking ? WALK_KEYS : flying ? FLY_KEYS : DRIVE_KEYS).map((row) => (
              <li key={row.label}>
                <span>
                  {row.keys.map((key) => (
                    <kbd key={key}>{key}</kbd>
                  ))}
                </span>
                {row.label}
              </li>
            ))}
          </ul>
        </details>
      </section>

      <PlayPads mode={hud.mode} />
    </>
  )
}
