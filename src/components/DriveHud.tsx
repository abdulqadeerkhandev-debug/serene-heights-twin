import { useEffect } from 'react'
import { CarFront, ChevronDown, ChevronUp, Gauge, KeyRound, RotateCcw, Video, X } from 'lucide-react'
import { DRIVE_KEYS, driveInput, sendDriveCommand, useDriveHud } from '../lib/drive'
import { FLOORS, ZONES } from '../data/project'
import { useProjectStore } from '../store/useProjectStore'
import { stackItemFor } from '../three/Tower'

/**
 * Vehicle walkthrough HUD.
 *
 * Shows speed, the level the car is on, a contextual prompt (drive into the
 * lift, press E to rise), the lift buttons and the key legend. All inputs feed
 * the same command path as the keyboard, so touch devices can drive too.
 */

function HoldButton({
  label,
  input,
  icon,
}: {
  label: string
  input: keyof typeof driveInput
  icon: React.ReactNode
}) {
  return (
    <button
      type="button"
      className="drive-hold"
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault()
        driveInput[input] = true
      }}
      onPointerUp={() => {
        driveInput[input] = false
      }}
      onPointerLeave={() => {
        driveInput[input] = false
      }}
      onPointerCancel={() => {
        driveInput[input] = false
      }}
    >
      {icon}
    </button>
  )
}

export function DriveHud() {
  const hud = useDriveHud()
  const stopDrive = useProjectStore((state) => state.stopDrive)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const selectFloor = useProjectStore((state) => state.selectFloor)

  // Release any held touch inputs if the HUD unmounts.
  useEffect(
    () => () => {
      driveInput.forward = false
      driveInput.back = false
      driveInput.left = false
      driveInput.right = false
      driveInput.brake = false
    },
    [],
  )

  const level = FLOORS.find((floor) => floor.id === hud.levelId) ?? null
  const item = stackItemFor(hud.levelId)
  const parking = FLOORS.filter((floor) => floor.zone === 'parking')
  const deckIndex = level ? parking.findIndex((floor) => floor.id === level.id) + 1 : 0

  return (
    <>
      <section className="drive-hud glass-panel" aria-label="Vehicle walkthrough controls">
        <header className="drive-hud__head">
          <span className="drive-hud__badge">
            <CarFront size={15} /> Drive mode
          </span>
          <button type="button" className="icon-btn" onClick={stopDrive} aria-label="Exit drive mode">
            <X size={16} />
          </button>
        </header>

        <div className="drive-hud__speed">
          <Gauge size={18} />
          <strong>{Math.round(hud.speed)}</strong>
          <span>km/h</span>
        </div>

        <div className="drive-hud__level">
          <span className="drive-hud__level-code">{level ? level.code : 'L01'}</span>
          <div>
            <strong>{level ? level.name : 'Main Boulevard · entrance lobby'}</strong>
            <small>
              {level
                ? `Parking deck ${deckIndex} of ${parking.length} · ${ZONES[level.zone].label}`
                : 'Gulberg Main Boulevard · under the canopy to the ramp up at the west end'}
            </small>
          </div>
        </div>

        {hud.prompt && (
          <p className={`drive-hud__prompt${hud.inLift ? ' is-ready' : ''}`} role="status">
            {hud.inLift ? <KeyRound size={13} /> : null}
            {hud.prompt}
          </p>
        )}

        <div className="drive-hud__actions">
          <button
            type="button"
            className="btn btn--gold btn--small"
            onClick={() => sendDriveCommand('lift')}
            disabled={hud.lifting}
          >
            <ChevronUp size={14} /> Ramp up <kbd>E</kbd>
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--small"
            onClick={() => sendDriveCommand('liftDown')}
            disabled={hud.lifting}
          >
            <ChevronDown size={14} /> Ramp down <kbd>Q</kbd>
          </button>
        </div>

        <div className="drive-hud__row">
          <button type="button" className="drive-mini" onClick={() => sendDriveCommand('camera')}>
            <Video size={13} /> {hud.camera === 'chase' ? 'Chase camera' : 'Bonnet camera'} <kbd>C</kbd>
          </button>
          <button type="button" className="drive-mini" onClick={() => sendDriveCommand('reset')}>
            <RotateCcw size={13} /> Reset car <kbd>R</kbd>
          </button>
        </div>

        <details className="drive-hud__keys">
          <summary>Keyboard controls</summary>
          <ul>
            {DRIVE_KEYS.map((row) => (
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

      {/* Touch controls for phones and tablets */}
      <div className="drive-touch" aria-label="Touch driving controls">
        <div className="drive-touch__steer">
          <HoldButton label="Steer left" input="left" icon={<span aria-hidden="true">◀</span>} />
          <HoldButton label="Steer right" input="right" icon={<span aria-hidden="true">▶</span>} />
        </div>
        <div className="drive-touch__pedals">
          <HoldButton label="Brake" input="brake" icon={<span aria-hidden="true">■</span>} />
          <HoldButton label="Accelerate" input="forward" icon={<span aria-hidden="true">▲</span>} />
          <HoldButton label="Reverse" input="back" icon={<span aria-hidden="true">▼</span>} />
        </div>
      </div>

      {/* Read-out of the deck the car is on, and a jump to that level in 3D. */}
      {hud.levelId && item && (
        <button
          type="button"
          className="drive-jump"
          onClick={() => {
            if (hud.levelId && hud.levelId !== selectedFloorId) selectFloor(hud.levelId)
          }}
        >
          <CarFront size={13} /> {level?.code} · deck {deckIndex} of {parking.length}
        </button>
      )}
    </>
  )
}
