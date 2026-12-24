import { useEffect } from 'react'
import { ChevronLeft, ChevronRight, Maximize2, MessageCircle, Pause, Play, X } from 'lucide-react'
import { TOUR, endTour, goTo, startTour, tickTour, useTour } from '../lib/tour'
import { useTv } from '../lib/tv'
import { useTenant } from '../lib/tenant'
import { useProjectStore } from '../store/useProjectStore'

export function TourButton() {
  return (
    <button type="button" className="tool-btn tool-btn--guide" onClick={startTour} title="Sit back: the gallery shows you round by itself">
      <Play size={14} />
      Show me round
    </button>
  )
}

/** What is on show, how long is left, and the way on, back or out. */
export function GuidedTour() {
  const { step, at, paused } = useTour()
  const running = step !== null
  const tv = useTv((state) => state.home !== null)
  const openLead = useProjectStore((state) => state.openLead)
  const leads = useTenant().features.leads

  useEffect(() => {
    if (!running) return undefined
    let last = performance.now()
    let frame = 0
    const loop = (now: number) => {
      tickTour(Math.min(0.1, (now - last) / 1000))
      last = now
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [running])
  useEffect(() => endTour, [])

  if (step === null) return null
  const s = TOUR[step]
  const last = step === TOUR.length - 1
  // Keep the keyboard for walking.
  const free = (act: () => void) => (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur()
    act()
  }
  return (
    <section className="guide glass-panel" aria-label="Guided tour">
      <div className="guide__bar" aria-hidden="true">
        {TOUR.map((entry, i) => (
          <i key={entry.title}>
            <b style={{ width: `${i < step ? 100 : i > step ? 0 : (at / s.seconds) * 100}%` }} />
          </i>
        ))}
      </div>
      <div className="guide__text" aria-live="polite">
        <strong>{s.title}</strong>
        <p>{typeof s.text === 'function' ? s.text() : s.text}</p>
      </div>
      <div className="guide__keys">
        <button type="button" className="icon-btn" aria-label="Previous stop" disabled={step === 0} onClick={free(() => goTo(step - 1))}>
          <ChevronLeft size={16} />
        </button>
        <button type="button" className="icon-btn" aria-label={paused ? 'Continue the tour' : 'Pause the tour'} onClick={free(() => useTour.setState({ paused: !paused }))}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
        <button type="button" className="icon-btn" aria-label="Next stop" disabled={last} onClick={free(() => goTo(step + 1))}>
          <ChevronRight size={16} />
        </button>
        {tv && (
          <button type="button" className="btn btn--gold btn--small" onClick={free(() => useTv.setState({ full: true }))}>
            <Maximize2 size={13} /> Full screen
          </button>
        )}
        {last && leads && (
          <button
            type="button"
            className="btn btn--gold btn--small"
            onClick={() => {
              endTour()
              openLead()
            }}
          >
            <MessageCircle size={13} /> Enquire
          </button>
        )}
        <button type="button" className="btn btn--ghost btn--small" onClick={free(endTour)}>
          <X size={13} /> End tour
        </button>
      </div>
    </section>
  )
}
