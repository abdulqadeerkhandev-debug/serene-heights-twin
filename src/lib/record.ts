import { create } from 'zustand'
import { LEGS, useShow } from './showcase'
import { useSettings } from './settings'
import { soundTap } from './sound'
import { getTenant } from './tenant'

/**
 * Photos and videos of the 3D view, made in the browser and saved like any
 * download. Nothing is uploaded.
 *
 * Each finished frame is copied to a flat canvas, without the panels, with the
 * name and the "illustrative" line on it, because a shared file leaves the
 * page's own labels behind. The gallery's sound and the visitor's microphone
 * are mixed beside it. The browser's own speaking voices cannot be recorded.
 */

export interface Shot {
  kind: 'photo' | 'video'
  file: File
  url: string
  seconds: number
}

interface RecordState {
  phase: 'idle' | 'starting' | 'recording'
  /** `performance.now()` when the recording began. */
  since: number
  mic: 'off' | 'on' | 'refused'
  last: Shot | null
  error: string | null
}
export const useRecord = create<RecordState>(() => ({ phase: 'idle', since: 0, mic: 'off', last: null, error: null }))

/** A shared clip is a minute or two; this only guards the computer's memory. */
export const LONGEST = 10 * 60
const FPS = 30

interface Source {
  canvas: HTMLCanvasElement
  /** Draw the scene now, at least this sharp, so that it can be copied. */
  render: (sharp: number, copy: () => void) => void
}
let source: Source | null = null
export const setRecordSource = (next: Source | null): void => void (source = next)

const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
export const videoType = (): string | null =>
  typeof MediaRecorder === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype) ? null : (TYPES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null)

/** Copy the 3D picture on to a flat canvas, with the name and the small print. */
function copyTo(ctx: CanvasRenderingContext2D, from: HTMLCanvasElement): void {
  const { width: w, height: h } = ctx.canvas
  // Fill the picture, even if the window changed shape part-way through
  const k = Math.max(w / from.width, h / from.height)
  ctx.drawImage(from, (w - from.width * k) / 2, (h - from.height * k) / 2, from.width * k, from.height * k)
  const u = Math.min(w, h) / 100
  const shade = ctx.createLinearGradient(0, h - u * 15, 0, h)
  shade.addColorStop(0, 'rgba(4,12,18,0)')
  shade.addColorStop(1, 'rgba(4,12,18,0.72)')
  ctx.fillStyle = shade
  ctx.fillRect(0, h - u * 15, w, u * 15)
  const { leg } = useShow.getState()
  const place = leg === null ? null : LEGS[leg]
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = '#f0d49a'
  ctx.font = `500 ${u * 3.7}px "Cormorant Garamond", Georgia, serif`
  ctx.fillText(place ? `${getTenant().brandName}  ·  ${place.title}` : getTenant().brandName, u * 3, h - u * 5.6)
  ctx.fillStyle = 'rgba(240,236,226,0.86)'
  ctx.font = `500 ${u * 1.75}px Manrope, system-ui, sans-serif`
  ctx.fillText(place?.note ? `${place.note}  ·  3D model, illustrative` : '3D model, illustrative  ·  interiors and surroundings are samples', u * 3, h - u * 3)
  ctx.font = `500 ${u * 1.35}px Manrope, system-ui, sans-serif`
  ctx.fillText('Map © OpenStreetMap contributors  ·  model credits on the website', u * 3, h - u * 1.1)
}

const flat = (w: number, h: number): CanvasRenderingContext2D | null => {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas.getContext('2d', { alpha: false })
}

function nameFor(ending: string): string {
  const now = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  const brand = getTenant().brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'building'
  return `${brand}-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}.${ending}`
}

export function save(shot: Shot): void {
  const link = document.createElement('a')
  link.href = shot.url
  link.download = shot.file.name
  document.body.append(link)
  link.click()
  link.remove()
}

function keep(kind: Shot['kind'], blob: Blob, ending: string, seconds: number): void {
  dismiss()
  const file = new File([blob], nameFor(ending), { type: blob.type })
  const last: Shot = { kind, file, url: URL.createObjectURL(file), seconds }
  useRecord.setState({ last, error: null })
  save(last)
}

/** Put the finished photo or video's card away. */
export function dismiss(): void {
  const { last } = useRecord.getState()
  // The download may still be reading it.
  if (last) window.setTimeout(() => URL.revokeObjectURL(last.url), 60_000)
  useRecord.setState({ last: null, error: null })
}

export const canShare = (shot: Shot): boolean => typeof navigator.canShare === 'function' && navigator.canShare({ files: [shot.file] })
export async function share(shot: Shot): Promise<void> {
  try {
    await navigator.share({ files: [shot.file], title: getTenant().brandName })
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) useRecord.setState({ error: 'Sharing did not open. The file is in your Downloads folder: send it from there.' })
  }
}

export function takePhoto(): void {
  const from = source
  if (!from) return
  let ctx: CanvasRenderingContext2D | null = null
  from.render(2, () => {
    ctx = flat(from.canvas.width, from.canvas.height)
    if (ctx) copyTo(ctx, from.canvas)
  })
  const made = ctx as CanvasRenderingContext2D | null
  made?.canvas.toBlob(
    (blob) => {
      if (blob) keep('photo', blob, 'jpg', 0)
      else useRecord.setState({ error: 'The photo could not be made. Please try again.' })
    },
    'image/jpeg',
    0.93,
  )
}

interface Session {
  recorder: MediaRecorder
  ctx: CanvasRenderingContext2D
  voice: GainNode | null
}
let session: Session | null = null
/** Counts attempts, so that a stop while the browser asks about the microphone holds. */
let attempt = 0

/** Called after each frame is drawn. */
export function recordFrame(): void {
  if (!session || !source) return
  copyTo(session.ctx, source.canvas)
  if (performance.now() - useRecord.getState().since > LONGEST * 1000) stopRecording()
}

export async function startRecording(): Promise<void> {
  const type = videoType()
  if (!source || useRecord.getState().phase !== 'idle') return
  if (!type) {
    useRecord.setState({ error: 'This browser cannot record video. Please use Chrome, Edge or Safari.' })
    return
  }
  dismiss()
  useRecord.setState({ phase: 'starting', mic: 'off' })
  attempt += 1
  const mine = attempt
  // Wakes the sound while the click still counts.
  const tap = soundTap()
  let mic: MediaStream | null = null
  let heard: RecordState['mic'] = 'off'
  if (useSettings.getState().recordVoice) {
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      heard = 'on'
    } catch {
      heard = 'refused'
    }
  }
  const letGo = () => mic?.getTracks().forEach((track) => track.stop())
  const from = source
  if (mine !== attempt || !from) {
    letGo()
    if (mine === attempt) useRecord.setState({ phase: 'idle' })
    return
  }
  const { width, height } = from.canvas
  // Full HD at most, and even sides, as video needs
  const k = Math.min(1, 1920 / Math.max(width, height), Math.sqrt((1920 * 1080) / (width * height)))
  const ctx = flat(Math.floor((width * k) / 2) * 2, Math.floor((height * k) / 2) * 2)
  const cleanup: Array<() => void> = [letGo]
  try {
    if (!ctx) throw new Error('No canvas')
    copyTo(ctx, from.canvas)
    const stream = ctx.canvas.captureStream(FPS)
    cleanup.push(() => stream.getTracks().forEach((track) => track.stop()))
    const mix = tap.ctx.createMediaStreamDestination()
    // Holds a loud voice over loud rotors below the point where it crackles
    const soft = tap.ctx.createDynamicsCompressor()
    soft.threshold.value = -14
    soft.ratio.value = 12
    soft.attack.value = 0.003
    const level = tap.ctx.createGain()
    level.gain.value = 0.7
    soft.connect(level).connect(mix)
    tap.node.connect(soft)
    cleanup.push(() => tap.node.disconnect(soft))
    let voice: GainNode | null = null
    if (mic) {
      const input = tap.ctx.createMediaStreamSource(mic)
      voice = tap.ctx.createGain()
      voice.gain.value = useSettings.getState().recordVoice ? 1.25 : 0
      input.connect(voice).connect(soft)
      cleanup.push(() => input.disconnect())
    }
    for (const track of mix.stream.getAudioTracks()) stream.addTrack(track)
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 128_000 })
    const chunks: Blob[] = []
    const end = () => {
      cleanup.forEach((undo) => undo())
      session = null
      const seconds = (performance.now() - useRecord.getState().since) / 1000
      useRecord.setState({ phase: 'idle', mic: 'off' })
      const plain = type.split(';')[0]
      if (chunks.length > 0) keep('video', new Blob(chunks, { type: plain }), plain.endsWith('mp4') ? 'mp4' : 'webm', seconds)
      else useRecord.setState({ error: 'Nothing was recorded. Please try again.' })
    }
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    // After an error the browser stops it too, and what there is gets saved.
    recorder.onstop = end
    recorder.start(1000)
    session = { recorder, ctx, voice }
    useRecord.setState({ phase: 'recording', since: performance.now(), mic: heard })
  } catch (error) {
    console.warn('Recording', error)
    cleanup.forEach((undo) => undo())
    useRecord.setState({ phase: 'idle', mic: 'off', error: 'The recording could not start. Please try again.' })
  }
}

export function stopRecording(): void {
  attempt += 1
  if (session) {
    if (session.recorder.state !== 'inactive') session.recorder.stop()
  } else if (useRecord.getState().phase === 'starting') useRecord.setState({ phase: 'idle' })
}

/** The visitor's voice in the video, on or off, before or during a recording. */
export function setVoice(on: boolean): void {
  useSettings.setState({ recordVoice: on })
  if (session?.voice) session.voice.gain.value = on ? 1.25 : 0
}
export const hasMic = (): boolean => session?.voice != null
