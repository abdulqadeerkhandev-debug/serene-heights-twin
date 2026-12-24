import { useSettings } from './settings'

/**
 * Sound, made in the browser as it plays: no recordings, so nothing to load or
 * license. A breeze that gusts, the boulevard behind it with a horn now and
 * then, birds by day, and the visitor's own engine, horn and footsteps.
 * Browsers only allow sound after the first click or key.
 */

interface Scene {
  mode: 'view' | 'drive' | 'walk' | 'fly'
  /** m/s */
  speed: number
  throttle: boolean
  indoor: boolean
  /** Metres above the road. */
  height: number
  moving: number
  night: number
  /** Helicopter rotor, 0..1, as loud as it is near. */
  rotor: number
}

const scene: Scene = { mode: 'view', speed: 0, throttle: false, indoor: false, height: 30, moving: 0, night: 0, rotor: 0 }
export const setSoundScene = (patch: Partial<Scene>): void => void Object.assign(scene, patch)

interface Rig {
  ctx: AudioContext
  master: GainNode
  /** Everything, as it goes to the speakers. */
  out: AudioNode
  breeze: GainNode
  breezeTone: BiquadFilterNode
  road: GainNode
  engine: GainNode
  engineTone: BiquadFilterNode
  pistons: OscillatorNode[]
  tyres: GainNode
  /** The beat of the helicopter's blades, and the air under them. */
  rotor: GainNode
  beat: OscillatorNode
  noise: AudioBuffer
}
let rig: Rig | null = null

function build(): Rig {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = 0
  const limit = ctx.createDynamicsCompressor()
  master.connect(limit).connect(ctx.destination)
  // Pink-ish noise, long enough that the loop is not heard
  const noise = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate)
  const data = noise.getChannelData(0)
  let a = 0
  let b = 0
  for (let i = 0; i < data.length; i += 1) {
    const w = Math.random() * 2 - 1
    a = 0.985 * a + 0.12 * w
    b = 0.86 * b + 0.2 * w
    data[i] = (a + b) * 0.5
  }
  const layer = (type: BiquadFilterType, freq: number, q = 0.6): [GainNode, BiquadFilterNode] => {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    const tone = ctx.createBiquadFilter()
    tone.type = type
    tone.frequency.value = freq
    tone.Q.value = q
    const gain = ctx.createGain()
    gain.gain.value = 0
    src.connect(tone).connect(gain).connect(master)
    src.start(0, Math.random() * 6)
    return [gain, tone]
  }
  const [breeze, breezeTone] = layer('bandpass', 420)
  const [road] = layer('lowpass', 170)
  const [tyres] = layer('bandpass', 900, 0.5)
  const engine = ctx.createGain()
  engine.gain.value = 0
  const engineTone = ctx.createBiquadFilter()
  engineTone.type = 'lowpass'
  engineTone.frequency.value = 300
  engineTone.connect(engine).connect(master)
  const pistons = [1, 1.5, 2.01].map((k, i) => {
    const osc = ctx.createOscillator()
    osc.type = i === 2 ? 'triangle' : 'sawtooth'
    osc.frequency.value = 40 * k
    const g = ctx.createGain()
    g.gain.value = [0.5, 0.22, 0.3][i]
    osc.connect(g).connect(engineTone)
    osc.start()
    return osc
  })
  const [blades] = layer('lowpass', 240, 0.8)
  const rotor = ctx.createGain()
  rotor.gain.value = 0
  blades.disconnect()
  blades.gain.value = 0.55
  blades.connect(rotor).connect(master)
  // The blades pass overhead: the noise swells and falls with each one
  const beat = ctx.createOscillator()
  beat.frequency.value = 4
  const depth = ctx.createGain()
  depth.gain.value = 0.45
  beat.connect(depth).connect(blades.gain)
  beat.start()
  return { ctx, master, out: limit, breeze, breezeTone, road, engine, engineTone, pistons, tyres, rotor, beat, noise }
}

/** Two notes together, as a car horn is. */
function toot(r: Rig, from: number, seconds: number, level: number, pitch: number, pan: number, far: boolean): GainNode {
  const { ctx } = r
  const out = ctx.createGain()
  const side = ctx.createStereoPanner()
  side.pan.value = pan
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = far ? 900 : 2600
  out.gain.setValueAtTime(0, from)
  out.gain.linearRampToValueAtTime(level, from + 0.02)
  if (seconds > 0) {
    out.gain.setValueAtTime(level, from + seconds)
    out.gain.linearRampToValueAtTime(0, from + seconds + (far ? 0.25 : 0.06))
  }
  for (const f of [415, 522]) {
    const osc = ctx.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = f * pitch
    osc.connect(tone)
    osc.start(from)
    osc.stop(from + (seconds > 0 ? seconds + 0.4 : 8))
  }
  tone.connect(out).connect(side).connect(r.master)
  return out
}

function chirp(r: Rig): void {
  const { ctx } = r
  const n = 2 + Math.floor(Math.random() * 4)
  const base = 2600 + Math.random() * 1700
  const side = ctx.createStereoPanner()
  side.pan.value = Math.random() * 1.6 - 0.8
  side.connect(r.master)
  for (let i = 0; i < n; i += 1) {
    const t = ctx.currentTime + i * 0.13
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.frequency.setValueAtTime(base, t)
    osc.frequency.exponentialRampToValueAtTime(base * (1.15 + Math.random() * 0.3), t + 0.05)
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.1)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.02, t + 0.02)
    g.gain.linearRampToValueAtTime(0, t + 0.1)
    osc.connect(g).connect(side)
    osc.start(t)
    osc.stop(t + 0.12)
  }
}

function footstep(r: Rig): void {
  const { ctx } = r
  const src = ctx.createBufferSource()
  src.buffer = r.noise
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 520 + Math.random() * 260
  const g = ctx.createGain()
  g.gain.setValueAtTime(0.16, ctx.currentTime)
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11)
  src.connect(tone).connect(g).connect(r.master)
  src.start(ctx.currentTime, Math.random() * 6, 0.12)
}

/** The lift's two soft notes: rising when it goes up. */
export function chime(up = true): void {
  const r = rig
  if (!r || !useSettings.getState().sound) return
  for (const [i, f] of (up ? [660, 880] : [880, 660]).entries()) {
    const at = r.ctx.currentTime + i * 0.28
    const o = r.ctx.createOscillator()
    const g = r.ctx.createGain()
    o.frequency.value = f
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.16, at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9)
    o.connect(g).connect(r.master)
    o.start(at)
    o.stop(at + 1)
  }
}

let held: GainNode | null = null
export function horn(down: boolean): void {
  if (down && !held && rig && useSettings.getState().sound) {
    held = toot(rig, rig.ctx.currentTime, 0, 0.17, 1, 0, false)
  } else if (!down && held && rig) {
    held.gain.cancelScheduledValues(rig.ctx.currentTime)
    held.gain.setTargetAtTime(0, rig.ctx.currentTime, 0.03)
    held = null
  }
}

let nextHorn = 30
let nextBird = 2
let stride = 0
const TICK = 0.1

function tick(): void {
  const r = rig
  if (!r) return
  const { sound, volume } = useSettings.getState()
  const t = r.ctx.currentTime
  const ease = (p: AudioParam, v: number, slow = 0.25) => p.setTargetAtTime(v, t, slow)
  const quiet = !sound || document.hidden
  ease(r.master.gain, quiet ? 0 : volume, 0.15)
  if (quiet) return
  // Gusts: three slow waves that never line up
  const gust = 0.55 + 0.25 * Math.sin(t * 0.31) + 0.2 * Math.sin(t * 0.83 + 1) + 0.12 * Math.sin(t * 1.9)
  const high = Math.min(1, scene.height / 60)
  const outside = scene.indoor ? 0.3 : 1
  ease(r.breeze.gain, gust * outside * (0.13 + high * 0.12), 0.6)
  ease(r.breezeTone.frequency, (scene.indoor ? 230 : 380) + gust * 320 + high * 120, 0.8)
  ease(r.road.gain, (scene.indoor ? 0.05 : 0.17) * (1 - high * 0.5) * (1 - scene.night * 0.35), 0.8)

  const driving = scene.mode === 'drive'
  const v = Math.abs(scene.speed)
  const gear = v < 6 ? 6 : v < 13 ? 13 : v < 22 ? 22 : v < 34 ? 34 : 52
  const rpm = 38 + (v / gear) * 72 + (scene.throttle ? 10 : 0)
  r.pistons.forEach((osc, i) => ease(osc.frequency, rpm * [1, 1.5, 2.01][i], 0.09))
  ease(r.engineTone.frequency, 190 + rpm * 3 + (scene.throttle ? 330 : 0), 0.1)
  ease(r.engine.gain, driving ? 0.035 + (scene.throttle ? 0.045 : 0) + v * 0.0008 : 0, 0.12)
  ease(r.tyres.gain, driving ? Math.min(0.2, v * 0.006) : 0, 0.15)

  ease(r.rotor.gain, scene.rotor * (scene.mode === 'fly' ? 0.4 : 0.28), 0.3)
  ease(r.beat.frequency, 3 + scene.rotor * 10 + (scene.mode === 'fly' ? v * 0.03 : 0), 0.4)

  if (scene.mode === 'walk' && scene.moving > 0.2) {
    stride += TICK * (2 + scene.moving)
    if (stride > 1) {
      stride = 0
      footstep(r)
    }
  } else stride = 0.8

  nextHorn -= TICK
  if (nextHorn < 0) {
    nextHorn = 45 + Math.random() * 60
    const pan = Math.random() * 1.8 - 0.9
    const pitch = 0.82 + Math.random() * 0.4
    const level = (scene.indoor ? 0.004 : 0.012) * (1 - high * 0.45)
    toot(r, t, 0.12 + Math.random() * 0.25, level, pitch, pan, true)
    if (Math.random() > 0.5) toot(r, t + 0.42, 0.2 + Math.random() * 0.4, level, pitch, pan, true)
  }
  nextBird -= TICK
  if (nextBird < 0) {
    nextBird = 6 + Math.random() * 12
    if (!scene.indoor && scene.night < 0.3 && v < 6) chirp(r)
  }
}

function wakeRig(): Rig {
  if (!rig) {
    rig = build()
    window.setInterval(tick, TICK * 1000)
  }
  if (rig.ctx.state === 'suspended') void rig.ctx.resume()
  return rig
}

/** The gallery's sound, for a recording. Silent while the sound is off. Call it from a click or key. */
export function soundTap(): { ctx: AudioContext; node: AudioNode } {
  const { ctx, out } = wakeRig()
  return { ctx, node: out }
}

/** Start on the first click or key, which is when browsers allow it. */
export function armSound(): () => void {
  const wake = () => {
    if (!useSettings.getState().sound) return
    wakeRig()
  }
  const events = ['pointerdown', 'keydown'] as const
  for (const name of events) window.addEventListener(name, wake)
  return () => {
    for (const name of events) window.removeEventListener(name, wake)
  }
}

export const soundState = (): string => rig?.ctx.state ?? 'off'
