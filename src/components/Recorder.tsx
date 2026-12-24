import { useEffect, useState } from 'react'
import { Camera, Download, Mic, MicOff, Share2, Square, Video, X } from 'lucide-react'
import { LONGEST, canShare, dismiss, hasMic, save, setVoice, share, startRecording, stopRecording, takePhoto, useRecord } from '../lib/record'
import { useSettings } from '../lib/settings'

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
const size = (bytes: number): string => (bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.ceil(bytes / 1000)} KB`)

function Timer({ since }: { since: number }) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 500)
    return () => window.clearInterval(id)
  }, [])
  const gone = Math.max(0, (now - since) / 1000)
  return <span className="recorder__time">{clock(gone)}{gone > LONGEST - 60 ? ` of ${clock(LONGEST)}` : ''}</span>
}

/** Photo and video of whatever the 3D view shows, saved to Downloads. */
export function Recorder() {
  const { phase, since, mic, last, error } = useRecord()
  const voice = useSettings((state) => state.recordVoice)
  const busy = phase !== 'idle'

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (typing(event.target) || event.metaKey || event.ctrlKey || event.altKey || event.repeat || document.querySelector('[role="dialog"]')) return
      if (event.code === 'KeyP') takePhoto()
      else if (event.code === 'KeyO') {
        if (useRecord.getState().phase === 'idle') void startRecording()
        else stopRecording()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // Leaving the 3D view ends the recording and saves it.
  useEffect(() => stopRecording, [])
  useEffect(() => {
    if (!busy) return undefined
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [busy])

  // Hand the keyboard back to driving and flying.
  const free = (act: () => void) => (event: React.MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.blur()
    act()
  }
  const deaf = phase === 'recording' && !hasMic()
  return (
    <section className={`recorder${busy ? ' is-recording' : ''}`} aria-label="Photo and video">
      <div className="recorder__keys">
        <button type="button" className="tool-btn" onClick={free(takePhoto)} title="Save a photo of this view to your Downloads folder (P)">
          <Camera size={14} /> Photo
        </button>
        <button
          type="button"
          className={`tool-btn${busy ? ' recorder__stop' : ''}`}
          onClick={free(() => (busy ? stopRecording() : void startRecording()))}
          title={busy ? 'Stop, and save the video to your Downloads folder (O)' : 'Record this view as a video. It goes on while you fly, walk or drive (O)'}
        >
          {busy ? <Square size={12} fill="currentColor" /> : <Video size={14} />}
          {phase === 'recording' ? <>Stop <Timer since={since} /></> : phase === 'starting' ? 'Starting…' : 'Record'}
        </button>
        <button
          type="button"
          className="tool-btn"
          aria-pressed={voice && !deaf}
          disabled={deaf}
          onClick={free(() => setVoice(!voice))}
          title={deaf ? 'The microphone can only be added before a recording starts' : 'Your voice in the video, from the microphone'}
        >
          {voice && !deaf ? <Mic size={14} /> : <MicOff size={14} />} My voice {voice && !deaf ? 'on' : 'off'}
        </button>
      </div>
      {phase === 'starting' && voice && <p className="recorder__note" role="status">Press Allow if the browser asks for the microphone.</p>}
      {mic === 'refused' && <p className="recorder__note" role="status">Recording without your voice: the browser has the microphone blocked.</p>}
      {error && (
        <p className="recorder__note" role="alert">
          {error}
        </p>
      )}
      {last && !busy && (
        <div className="recorder__card glass-panel" role="status">
          {last.kind === 'photo' ? <img src={last.url} alt="The photo just taken" /> : <video src={`${last.url}#t=0.1`} preload="auto" controls playsInline aria-label="The video just recorded" />}
          <strong>{last.kind === 'photo' ? 'Photo' : `Video, ${clock(last.seconds)}`} saved to Downloads</strong>
          <small>
            {last.file.name} · {size(last.file.size)}
          </small>
          <div>
            {canShare(last) && (
              <button type="button" className="btn btn--gold btn--small" onClick={free(() => void share(last))}>
                <Share2 size={13} /> Share
              </button>
            )}
            <button type="button" className="btn btn--ghost btn--small" onClick={free(() => save(last))}>
              <Download size={13} /> Save again
            </button>
            <button type="button" className="icon-btn" onClick={dismiss} aria-label="Close">
              <X size={15} />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
