import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Layers,
  Maximize,
  Minimize,
  Pause,
  Play,
  X,
} from 'lucide-react'
import { asset } from '../lib/assets'
import { supportsWebGL } from '../three/GpuFallback'
import { ViewSwitch } from './ExplorerPanels'
import { useTenant } from '../lib/tenant'
import { useProjectStore } from '../store/useProjectStore'
import {
  TVC_CHAPTERS,
  TVC_FRAME_DIR,
  TVC_POSTER,
  TVC_SHOTS,
  TVC_SUBTITLE,
  TVC_SUPPLEMENTARY_NOTE,
  TVC_TITLE,
  chapterForFrame,
  framesInChapter,
  type TvcChapterId,
  type TvcShot,
} from '../data/tvc'

/**
 * TVC tour.
 *
 * A third stage view: the developer's launch film, one baked still per shot,
 * laid over the live stage. The 3D canvas is not replaced — it keeps rendering
 * underneath, so "3D behind" can turn the still into a translucent plate and
 * let the real tower show through while the camera is posed from the shot list.
 *
 * Keys: ←/→ step a shot, Space plays the sequence, J/K scrub, F fullscreen,
 * 3 toggles the 3D plate, Esc closes the tour. Dragging the frame pans the
 * still slightly for a parallax read; a longer swipe steps the film.
 */

const PLATE_SECONDS = 4.2
const SWIPE_LIMIT = 90
const PARALLAX_LIMIT = 22

/** Frames that failed to load, so a missing bake shows a plate instead of a broken image. */
const brokenFrames = new Set<string>()

function frameUrl(shot: TvcShot): string {
  return asset(`${TVC_FRAME_DIR}/${shot.frame}`)
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function ChapterRail({
  active,
  onJump,
}: {
  active: TvcChapterId
  onJump: (id: TvcChapterId) => void
}) {
  return (
    <div className="tvc-chapters" role="tablist" aria-label="Film chapters">
      {TVC_CHAPTERS.map((chapter) => {
        const frames = framesInChapter(chapter.id)
        const isActive = chapter.id === active
        return (
          <button
            key={chapter.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`tvc-chapter${isActive ? ' is-active' : ''}`}
            onClick={() => onJump(chapter.id)}
            title={`${chapter.label} · ${frames.length} frame${frames.length === 1 ? '' : 's'}`}
          >
            <span className="tvc-chapter-dot" aria-hidden="true" />
            <span className="tvc-chapter-label">{chapter.label}</span>
          </button>
        )
      })}
    </div>
  )
}

function FilmPlate({ shot }: { shot: TvcShot }) {
  if (brokenFrames.has(shot.frame)) {
    return (
      <div className="tvc-missing">
        <Clapperboard size={26} />
        <strong>{shot.label}</strong>
        <span>
          Frame {shot.frame} is not in this build yet. Add it to
          <code> public/assets/tvc/frames/ </code>and push — the tour picks it up without a code change.
        </span>
      </div>
    )
  }
  return (
    <img
      className="tvc-plate"
      src={frameUrl(shot)}
      alt={`${shot.label} — still from the launch film at ${shot.timecode}`}
      draggable={false}
      onError={() => {
        brokenFrames.add(shot.frame)
        // Nudge React: the frame list is tiny, a single re-render is enough.
        window.dispatchEvent(new Event('serene-tvc-frame-missing'))
      }}
    />
  )
}

export function TvcTour() {
  const features = useTenant().features
  const stageView = useProjectStore((state) => state.stageView)
  const setStageView = useProjectStore((state) => state.setStageView)
  const tour3d = useProjectStore((state) => state.tour3d)
  const setTour3d = useProjectStore((state) => state.setTour3d)
  const applyTourCamera = useProjectStore((state) => state.applyTourCamera)
  // "3D behind" only means something where a tower can actually be drawn.
  const canRender3d = supportsWebGL()

  const [index, setIndex] = useState(0)
  /** The tour opens on the chaptered poster; the first play / step / chapter jump leaves it. */
  const [started, setStarted] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [drag, setDrag] = useState({ x: 0, y: 0 })
  const [, forceRepaint] = useState(0)

  const rootRef = useRef<HTMLDivElement>(null)
  const dragStart = useRef<{ x: number; y: number } | null>(null)

  const total = TVC_SHOTS.length
  const shot = TVC_SHOTS[index] ?? TVC_SHOTS[0]
  const chapter = chapterForFrame(index)

  const begin = useCallback(() => setStarted(true), [])

  /** Jump to an absolute frame (chapter jumps, swipe). */
  const goTo = useCallback(
    (frame: number) => {
      if (total === 0) return
      setIndex(((frame % total) + total) % total)
    },
    [total],
  )

  /**
   * Step relative to the *current* frame. Functional so a burst of clicks or
   * key repeats advances once per press instead of all reading a stale index.
   */
  const stepBy = useCallback(
    (delta: number) => {
      if (total === 0) return
      setIndex((current) => ((current + delta) % total + total) % total)
    },
    [total],
  )

  // If the tenant switches the tour off while it is open, fall back to the tower.
  useEffect(() => {
    if (!features.tvc && stageView === 'tour') setStageView('3d')
  }, [features.tvc, stageView, setStageView])

  // Pose the 3D model behind the plate whenever the shot changes and the plate
  // is on. Without the plate the tower is not visible, so leave the camera be.
  useEffect(() => {
    if (!tour3d) return
    const link = TVC_SHOTS[index]?.camera
    if (link) applyTourCamera(link)
  }, [index, tour3d, applyTourCamera])

  // Autoplay through the sequence, stopping on the last frame.
  useEffect(() => {
    if (!playing || !started) return
    const timer = window.setTimeout(() => {
      if (index >= total - 1) {
        setPlaying(false)
      } else {
        setIndex((current) => current + 1)
      }
    }, PLATE_SECONDS * 1000)
    return () => window.clearTimeout(timer)
  }, [playing, started, index, total])

  useEffect(() => {
    const onMissing = () => forceRepaint((value) => value + 1)
    window.addEventListener('serene-tvc-frame-missing', onMissing)
    return () => window.removeEventListener('serene-tvc-frame-missing', onMissing)
  }, [])

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const requestFullscreen = useCallback(async () => {
    const node = rootRef.current
    if (!node) return
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await node.requestFullscreen()
    } catch {
      // Fullscreen can be refused (iOS Safari, embedded frames) — the tour still works.
    }
  }, [])

  const togglePlate = useCallback(() => {
    if (!canRender3d) return
    const next = !tour3d
    setTour3d(next)
    // Switching the plate on poses the model immediately, so the tower behind
    // the film is already on the shot's view rather than the last one left.
    const link = TVC_SHOTS[index]?.camera
    if (next && link) applyTourCamera(link)
  }, [canRender3d, tour3d, index, setTour3d, applyTourCamera])

  const close = useCallback(() => {
    setPlaying(false)
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    setStageView('3d')
  }, [setStageView])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return

      switch (event.key) {
        case 'ArrowRight':
          event.preventDefault()
          begin()
          setPlaying(false)
          stepBy(1)
          break
        case 'ArrowLeft':
          event.preventDefault()
          begin()
          setPlaying(false)
          stepBy(-1)
          break
        case ' ':
          event.preventDefault()
          begin()
          setPlaying((value) => !value)
          break
        case 'j':
        case 'J':
          event.preventDefault()
          begin()
          setPlaying(false)
          stepBy(-1)
          break
        case 'k':
        case 'K':
          event.preventDefault()
          begin()
          setPlaying(false)
          stepBy(1)
          break
        case 'f':
        case 'F':
          event.preventDefault()
          void requestFullscreen()
          break
        case '3':
          if (!canRender3d) return
          event.preventDefault()
          togglePlate()
          break
        case 'Escape':
          if (document.fullscreenElement) return
          event.preventDefault()
          close()
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canRender3d, stepBy, goTo, requestFullscreen, close, togglePlate, begin])

  const jumpToChapter = (id: TvcChapterId) => {
    const frames = framesInChapter(id)
    if (frames.length === 0) return
    begin()
    setPlaying(false)
    goTo(frames[0])
  }

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !started) return
    dragStart.current = { x: event.clientX, y: event.clientY }
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return
    const dx = event.clientX - dragStart.current.x
    const dy = event.clientY - dragStart.current.y
    setDrag({
      x: Math.max(-PARALLAX_LIMIT, Math.min(PARALLAX_LIMIT, dx * 0.06)),
      y: Math.max(-PARALLAX_LIMIT, Math.min(PARALLAX_LIMIT, dy * 0.06)),
    })
  }

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStart.current) return
    const dx = event.clientX - dragStart.current.x
    dragStart.current = null
    setDragging(false)
    setDrag({ x: 0, y: 0 })
    // A deliberate swipe steps the film; a small drag is just a look-around.
    if (Math.abs(dx) > SWIPE_LIMIT && started) {
      setPlaying(false)
      stepBy(dx < 0 ? 1 : -1)
    }
  }

  const progress = useMemo(() => ((index + 1) / total) * 100, [index, total])

  if (!features.tvc) return null

  return (
    <div
      ref={rootRef}
      className={`tvc-tour${fullscreen ? ' is-fullscreen' : ''}${tour3d ? ' is-behind' : ''}`}
      role="region"
      aria-label="Launch film tour"
    >
      <div
        className={`tvc-frame${dragging ? ' is-dragging' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {started ? (
          <div
            className="tvc-plate-wrap"
            style={{ transform: `translate3d(${drag.x}px, ${drag.y}px, 0) scale(1.06)` }}
          >
            <FilmPlate key={shot.id} shot={shot} />
          </div>
        ) : (
          <div className="tvc-poster-wrap">
            <img
              className="tvc-plate tvc-poster"
              src={asset(TVC_POSTER)}
              alt="Serene Heights tower, low-angle daytime view from the launch film"
              draggable={false}
            />
            <div className="tvc-poster-card">
              <p className="eyebrow eyebrow--gold">
                <Clapperboard size={12} /> 48 shots · 8 chapters
              </p>
              <h2>Watch the launch film, shot by shot</h2>
              <p>
                Step through the developer’s film on the live stage. Every frame is a still from the
                cut, paired with a note and a camera link to the 3D model.
              </p>
              <div className="tvc-poster-actions">
                <button
                  type="button"
                  className="tvc-start"
                  onClick={() => {
                    begin()
                    setPlaying(true)
                  }}
                >
                  <Play size={15} />
                  Play the film
                </button>
                <button
                  type="button"
                  className="tvc-poster-link"
                  onClick={() => {
                    begin()
                    setPlaying(false)
                    goTo(0)
                  }}
                >
                  Start from shot 01
                </button>
              </div>
              <div className="tvc-poster-chapters">
                {TVC_CHAPTERS.map((chapter) => (
                  <button
                    key={chapter.id}
                    type="button"
                    className="tvc-poster-chapter"
                    onClick={() => jumpToChapter(chapter.id)}
                  >
                    {chapter.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="tvc-frame-shade" aria-hidden="true" />
        <div className="tvc-frame-vignette" aria-hidden="true" />

        <div className="tvc-top">
          {started && (
            <div className="tvc-title-card">
              <p className="eyebrow eyebrow--gold">
                <Clapperboard size={12} /> TVC tour
              </p>
              <h2>{TVC_TITLE}</h2>
              <p>{TVC_SUBTITLE}</p>
            </div>
          )}
          <div className="tvc-frame-tools">
            {canRender3d && (
              <button
                type="button"
                className={`tvc-chip${tour3d ? ' is-active' : ''}`}
                onClick={togglePlate}
                aria-pressed={tour3d}
                title="Show the live 3D tower behind the film plate (3)"
              >
                <Layers size={13} />
                3D behind
              </button>
            )}
            <button
              type="button"
              className="tvc-chip tvc-chip--icon"
              onClick={() => void requestFullscreen()}
              title="Fullscreen (F)"
              aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {fullscreen ? <Minimize size={14} /> : <Maximize size={14} />}
            </button>
            <button
              type="button"
              className="tvc-chip tvc-chip--icon"
              onClick={close}
              title="Back to the 3D tower (Esc)"
              aria-label="Close the tour"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="tvc-progress" aria-hidden="true">
          <span style={{ width: started ? `${progress}%` : '0%' }} />
        </div>

        {/* Caption card (not on the poster) */}
        {started && (
        <div className="tvc-caption">
          <div className="tvc-caption-head">
            <span className="tvc-step">
              {pad(index + 1)} / {pad(total)}
            </span>
            <span className="tvc-chapter-tag">{chapter.label}</span>
            <span className="tvc-timecode">{shot.timecode}</span>
          </div>
          <h3>{shot.label}</h3>
          <p>{shot.note}</p>
          <div className="tvc-caption-foot">
            <button
              type="button"
              className="tvc-control"
              onClick={() => {
                begin()
                setPlaying(false)
                stepBy(-1)
              }}
              aria-label="Previous shot"
              title="Previous shot (← or J)"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="tvc-control tvc-control--play"
              onClick={() => {
                begin()
                setPlaying(!playing)
              }}
              aria-label={playing ? 'Pause the tour' : 'Play the tour'}
              title="Play / pause (Space)"
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <button
              type="button"
              className="tvc-control"
              onClick={() => {
                begin()
                setPlaying(false)
                stepBy(1)
              }}
              aria-label="Next shot"
              title="Next shot (→ or K)"
            >
              <ChevronRight size={16} />
            </button>
            <span className="tvc-keys">
              ← → step · Space play · J K scrub · F fullscreen
              {canRender3d ? ' · 3 3D behind' : ''} · drag to look
            </span>
          </div>
        </div>
        )}
      </div>

      <div className="tvc-bottom">
        <div className="tvc-bottom-row">
          <ViewSwitch compact />
          {started && <ChapterRail active={chapter.id} onJump={jumpToChapter} />}
        </div>
        <p className="tvc-note">{TVC_SUPPLEMENTARY_NOTE}</p>
      </div>
    </div>
  )
}
