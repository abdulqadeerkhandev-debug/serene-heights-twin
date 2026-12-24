import { useEffect } from 'react'
import { Play } from 'lucide-react'
import { LEGS, startShow, stopShow, useShow } from '../lib/showcase'

/** How far the mouse must go, in pixels, to count as somebody taking over. */
const NUDGE = 14

/** The caption and the fades of the self-moving view, and what stops it. */
export function Showcase() {
  const leg = useShow((state) => state.leg)
  const veil = useShow((state) => state.veil)
  const running = leg !== null

  useEffect(() => {
    if (!running) return undefined
    const began = performance.now()
    let last = { x: 0, y: 0, at: 0 }
    let went = 0
    let armed = false
    const press = (event: Event) => {
      // Taking a photo or a video of it is not taking over.
      if (event.target instanceof Element && event.target.closest('.recorder')) return
      stopShow()
      // The touch that stops it does nothing else to the building.
      if (!(event.target instanceof HTMLCanvasElement)) return
      const swallow = (click: Event) => {
        if (click.target instanceof HTMLCanvasElement) click.stopPropagation()
      }
      window.addEventListener('click', swallow, { capture: true, once: true })
      window.setTimeout(() => window.removeEventListener('click', swallow, true), 1500)
    }
    const key = (event: KeyboardEvent) => {
      if (!event.repeat && event.code !== 'KeyP' && event.code !== 'KeyO') stopShow()
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const now = performance.now()
      const rested = now - Math.max(last.at, began) > 500
      // The hand still leaving the button does not count.
      if (rested && now - began > 900) armed = true
      const step = last.at === 0 || rested ? 0 : Math.hypot(event.clientX - last.x, event.clientY - last.y)
      went = rested ? 0 : went + step
      last = { x: event.clientX, y: event.clientY, at: now }
      if (armed && went > NUDGE) stopShow()
    }
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('wheel', stopShow, { capture: true, passive: true })
    window.addEventListener('keydown', key, true)
    window.addEventListener('pointermove', move, true)
    return () => {
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('wheel', stopShow, true)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('pointermove', move, true)
    }
  }, [running])
  useEffect(() => stopShow, [])

  const now = running ? LEGS[leg] : null
  return (
    <>
      <div className={`show-veil${veil ? ' is-dark' : ''}`} aria-hidden="true" />
      {now && (
        <p className="show-caption">
          <strong>{now.title}</strong>
          {now.note && <span>{now.note}</span>}
        </p>
      )}
    </>
  )
}

/** Sets it moving again, from the front. */
export function ShowButton() {
  const running = useShow((state) => state.leg !== null)
  if (running) return null
  return (
    <button type="button" className="tool-btn" onClick={startShow} title="Start again from the front and move by itself. Any key or mouse movement stops it.">
      <Play size={14} />
      Move by itself
    </button>
  )
}
