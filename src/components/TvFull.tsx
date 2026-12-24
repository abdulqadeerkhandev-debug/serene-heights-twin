import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Minimize2, X } from 'lucide-react'
import { parkTv, playTv, tvOff, tvVideo, useTv } from '../lib/tv'

type AppleVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void }

/** The television's film over the whole screen, in step with the set. */
function Overlay() {
  const box = useRef<HTMLDivElement>(null)
  const slot = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = box.current!
    const video = tvVideo() as AppleVideo
    video.className = ''
    slot.current!.append(video)
    playTv()
    const close = () => useTv.setState({ full: false })
    if (el.requestFullscreen) el.requestFullscreen().catch(() => undefined)
    else video.webkitEnterFullscreen?.()
    const changed = () => {
      if (!document.fullscreenElement) close()
    }
    // Ahead of the walk's own keys, so Esc closes the film and not the walk.
    const key = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.code === 'Tab' || event.code === 'Enter') return
      event.stopImmediatePropagation()
      if (event.type !== 'keydown' || event.repeat) return
      if (event.code === 'Escape' || event.code === 'KeyT') close()
      if (event.code === 'Space') {
        event.preventDefault()
        if (video.paused) playTv()
        else video.pause()
      }
    }
    document.addEventListener('fullscreenchange', changed)
    video.addEventListener('webkitendfullscreen', close)
    window.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('fullscreenchange', changed)
      video.removeEventListener('webkitendfullscreen', close)
      window.removeEventListener('keydown', key, true)
      if (document.fullscreenElement === el) void document.exitFullscreen().catch(() => undefined)
      parkTv()
      // The set on the wall carries on.
      if (useTv.getState().home) playTv()
    }
  }, [])

  const toggle = () => {
    const v = tvVideo()
    if (v.paused) playTv()
    else v.pause()
  }
  return (
    <div ref={box} className="tv-full" role="dialog" aria-label="Highlight film, full screen">
      <div ref={slot} className="tv-full__film" onClick={toggle} />
      <div className="tv-full__bar">
        <button type="button" className="btn btn--ghost btn--small" onClick={() => useTv.setState({ full: false })}>
          <Minimize2 size={14} /> Back to the room
        </button>
        <button type="button" className="btn btn--ghost btn--small" onClick={tvOff}>
          <X size={14} /> Turn off TV
        </button>
      </div>
    </div>
  )
}

export function TvFull() {
  const full = useTv((state) => state.full && state.home !== null)
  return full ? createPortal(<Overlay />, document.body) : null
}
