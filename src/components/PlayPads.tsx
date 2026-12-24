import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Users, Volume2, VolumeX } from 'lucide-react'
import { driveInput } from '../lib/drive'
import { useTour } from '../lib/tour'
import { TOP_SPEEDS, useSettings } from '../lib/settings'
import { horn } from '../lib/sound'

/** Controls drawn over the view, for a finger or for the cursor. */

function Stick({ label }: { label: string }) {
  const base = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState({ x: 0, y: 0 })
  const move = (event: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect()
    let x = (event.clientX - r.left - r.width / 2) / (r.width * 0.36)
    let y = (event.clientY - r.top - r.height / 2) / (r.height * 0.36)
    const d = Math.hypot(x, y)
    if (d > 1) {
      x /= d
      y /= d
    }
    setAt({ x, y })
    driveInput.stickX = Math.abs(x) < 0.12 ? 0 : x
    driveInput.stickY = Math.abs(y) < 0.18 ? 0 : -y
  }
  const release = () => {
    setAt({ x: 0, y: 0 })
    driveInput.stickX = 0
    driveInput.stickY = 0
  }
  useEffect(() => release, [])
  return (
    <div
      ref={base}
      className="pad-stick"
      role="application"
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        move(event)
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && move(event)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <i>▲</i>
      <i>▶</i>
      <i>▼</i>
      <i>◀</i>
      <b style={{ transform: `translate(${at.x * 34}px, ${at.y * 34}px)` }} />
    </div>
  )
}

function Hold({ label, onHold, children }: { label: string; onHold: (down: boolean) => void; children: React.ReactNode }) {
  const off = () => onHold(false)
  return (
    <button
      type="button"
      className="pad-key"
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        onHold(true)
      }}
      onPointerUp={off}
      onPointerCancel={off}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  )
}

export function PlayPads({ walking }: { walking: boolean }) {
  // The tour drives itself; the stick comes back when it is paused.
  const touring = useTour((state) => state.step !== null && !state.paused)
  const { pads, padOpacity } = useSettings()
  if (!pads || touring) return null
  return (
    <div className="play-pads" style={{ opacity: padOpacity }}>
      <Stick label={walking ? 'Move: push to walk, sideways to turn' : 'Drive: push for speed, sideways to steer'} />
      <div className="pad-keys">
        {walking ? (
          <Hold label="Walk faster" onHold={(down) => void (driveInput.run = down)}>
            Run
          </Hold>
        ) : (
          <>
            <Hold label="Sound the horn" onHold={horn}>
              Horn
            </Hold>
            <Hold label="Brake" onHold={(down) => void (driveInput.brake = down)}>
              Brake
            </Hold>
          </>
        )}
      </div>
    </div>
  )
}

/** Speed, sound and how the on-screen controls look. */
export function PlaySettings({ walking }: { walking: boolean }) {
  const { sound, volume, pads, padOpacity, topSpeed, people } = useSettings()
  const blur = (event: React.PointerEvent<HTMLInputElement>) => event.currentTarget.blur()
  return (
    <div className="play-settings">
      {!walking && (
        <div className="play-settings__row" role="group" aria-label="Top speed">
          <span>Top speed</span>
          {TOP_SPEEDS.map((v) => (
            <button key={v} type="button" aria-pressed={topSpeed === v} className={topSpeed === v ? 'is-active' : ''} onClick={() => useSettings.setState({ topSpeed: v })}>
              {v}
            </button>
          ))}
        </div>
      )}
      <div className="play-settings__row">
        <button type="button" className="is-wide" aria-pressed={sound} onClick={() => useSettings.setState({ sound: !sound })}>
          {sound ? <Volume2 size={13} /> : <VolumeX size={13} />} Sound {sound ? 'on' : 'off'}
        </button>
        <input type="range" min={0.05} max={1} step={0.05} value={volume} disabled={!sound} aria-label="Volume" onChange={(event) => useSettings.setState({ volume: Number(event.target.value) })} onPointerUp={blur} />
      </div>
      <div className="play-settings__row">
        <button type="button" className="is-wide" aria-pressed={pads} onClick={() => useSettings.setState({ pads: !pads })}>
          {pads ? <Eye size={13} /> : <EyeOff size={13} />} Stick {pads ? 'on' : 'off'}
        </button>
        <input type="range" min={0.15} max={1} step={0.05} value={padOpacity} disabled={!pads} aria-label="How solid the on-screen controls look" onChange={(event) => useSettings.setState({ padOpacity: Number(event.target.value) })} onPointerUp={blur} />
      </div>
      <div className="play-settings__row">
        <button type="button" className="is-wide" aria-pressed={people} onClick={() => useSettings.setState({ people: !people })}>
          <Users size={13} /> People {people ? 'on' : 'off'}
        </button>
      </div>
    </div>
  )
}

export function SoundButton() {
  const sound = useSettings((state) => state.sound)
  return (
    <button type="button" className="tool-btn" aria-pressed={sound} onClick={() => useSettings.setState({ sound: !sound })} title="Breeze, street and car sounds">
      {sound ? <Volume2 size={14} /> : <VolumeX size={14} />}
      Sound
    </button>
  )
}
