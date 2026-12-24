import { useEffect, useRef } from 'react'
import { Moon, Pause, Play, Sun, Sunrise, Sunset } from 'lucide-react'
import { clock, compass, dayOfYear, sunAt, sunTimes, useDaylight, type Season } from '../lib/daylight'

/**
 * Day and night for the 3D view: a quick day/night switch, and a panel with the
 * hour, the season and where the sun rises and sets for this plot.
 */

const SEASONS: Array<{ id: Season; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'summer', label: '21 June' },
  { id: 'winter', label: '21 Dec' },
]

/** Which way that is, for somebody facing the tower from the boulevard. */
const side = ([x, , z]: [number, number, number]): string =>
  Math.abs(x) > Math.abs(z) ? (x > 0 ? 'towards Kalma Chowk and CBD' : 'towards Liberty') : z > 0 ? 'across the boulevard' : 'behind the tower'

const setOpen = (open: boolean) => useDaylight.setState({ open })

export function TimeOfDay() {
  const { hour, season, playing, open, setHour, setSeason, setPlaying, toggleOpen } = useDaylight()
  const box = useRef<HTMLDivElement>(null)
  const timer = useRef(0)
  const over = useRef(false)

  // The panel goes when the pointer leaves it, a moment later so that crossing
  // the gap does not shut it, and never while the slider is being dragged.
  const closeSoon = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      if (!over.current) setOpen(false)
    }, 320)
  }
  useEffect(() => {
    if (!open) return undefined
    const down = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    const up = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && !over.current) closeSoon()
    }
    window.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
    }
  }, [open])
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      setOpen(false)
    },
    [],
  )
  const day = dayOfYear(season)
  const { rise, set } = sunTimes(day)
  const dark = hour < rise || hour > set + 0.25
  const sun = sunAt(hour, day)

  return (
    <div
      className="daytime"
      ref={box}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') over.current = true
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'mouse') return
        over.current = false
        if (event.buttons === 0) closeSoon()
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) closeSoon()
      }}
    >
      <button
        type="button"
        className={`tool-btn${dark ? ' is-active' : ''}`}
        onClick={() => setHour(dark ? 15.25 : 20.5)}
        aria-pressed={dark}
        title="Switch the scene between day and night"
      >
        {dark ? <Sun size={14} /> : <Moon size={14} />}
        {dark ? 'Day' : 'Night'}
      </button>
      <button type="button" className={`tool-btn${open ? ' is-active' : ''}`} aria-expanded={open}
        aria-label={`Time of day, ${clock(hour)}`}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') setOpen(true)
        }}
        onClick={(event) => {
          // A mouse has already opened it by hovering; touch and keyboard toggle.
          if (over.current && event.detail > 0) setOpen(true)
          else toggleOpen()
        }}
      >
        <Sunrise size={14} />
        {clock(hour)}
      </button>
      {open && (
        <section className="daytime__panel glass-panel" aria-label="Time of day">
          <div className="daytime__row">
            <button type="button" className="icon-btn" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause the day' : 'Play a whole day'}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <input
              type="range"
              min={0}
              max={23.95}
              step={0.05}
              value={hour}
              onChange={(event) => setHour(Number(event.target.value))}
              onPointerUp={(event) => event.currentTarget.blur()}
              aria-label="Hour of the day"
              aria-valuetext={clock(hour)}
            />
            <strong>{clock(hour)}</strong>
          </div>
          <div className="daytime__chips">
            <button type="button" onClick={() => setHour(rise + 0.3)}>
              <Sunrise size={13} /> Sunrise {clock(rise)}
            </button>
            <button type="button" onClick={() => setHour(12.2)}>
              <Sun size={13} /> Noon
            </button>
            <button type="button" onClick={() => setHour(set - 0.2)}>
              <Sunset size={13} /> Sunset {clock(set)}
            </button>
            <button type="button" onClick={() => setHour(20.5)}>
              <Moon size={13} /> Night
            </button>
          </div>
          <div className="daytime__chips" role="group" aria-label="Season">
            {SEASONS.map((s) => (
              <button key={s.id} type="button" className={season === s.id ? 'is-active' : ''} aria-pressed={season === s.id} onClick={() => setSeason(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
          <p>
            Sunrise is in the {compass(sunAt(rise, day).azimuth)}, {side(sunAt(rise, day).dir)}. Sunset is in the {compass(sunAt(set, day).azimuth)}, {side(sunAt(set, day).dir)}. {sun.altitude > 0 ? `The sun is ${Math.round(sun.altitude)}° up in the ${compass(sun.azimuth)} now.` : 'The sun is down.'} Worked out for this plot; clouds, haze and moon are illustrative.
          </p>
        </section>
      )}
    </div>
  )
}
