import { create } from 'zustand'
import { useProjectStore } from '../store/useProjectStore'
import { useCctv } from './cctv'
import { FRONT_FACE, STACK, TOWER_Z, wx, wz } from './towerLayout'

/**
 * The building shown by a camera that moves by itself: from the straight front
 * view, once round the outside, then the parking, shops, offices and
 * restaurants, and round again. Any touch of the mouse or keyboard stops it
 * where it is. `CameraRig` in `Scene.tsx` moves the camera.
 */

export type P3 = [number, number, number]

export interface Leg {
  title: string
  note?: string
  /** The floor whose rooms are on show. */
  index: number | null
  seconds: number
  fov: number
  /** The city is drawn round it. */
  city: boolean
  /** Reached through a short fade, not by flying there. */
  cut: boolean
  /** Right among the furniture, not looking on from outside. */
  close: boolean
  /** Eye and aim at `t`, 0..1; `from` is where the camera stood when the leg began. */
  pose: (t: number, from: P3) => { eye: P3; at: P3 }
}

/** A smooth line through points. */
function along(points: P3[], t: number): P3 {
  const last = points.length - 1
  const s = Math.min(last - 1e-6, Math.max(0, t * last))
  const i = Math.floor(s)
  const u = s - i
  const p = (k: number) => points[Math.max(0, Math.min(last, k))]
  const [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)]
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)) as P3
}
const ease = (t: number): number => t * t * (3 - 2 * t)
const mix = (a: P3, b: P3, k: number): P3 => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as P3

const code = (index: number): string => STACK[index].floor.code

/** Inside a floor: points in feet on the sheet, and metres above that floor. */
function inside(index: number, title: string, seconds: number, eye: P3[], at: P3[], o: { note?: string; fov?: number; close?: boolean } = {}): Leg {
  const place = ([fx, up, fz]: P3): P3 => [wx(fx), STACK[index].y + up, wz(fz)]
  const [eyes, aims] = [eye.map(place), at.map(place)]
  return {
    title: `${title} · ${code(index)}`, note: o.note, index, seconds, fov: o.fov ?? 62, city: true, cut: true, close: o.close ?? true,
    pose: (t) => ({ eye: along(eyes, t), at: along(aims, t) }),
  }
}

const DECK = 9
const SAMPLE = 'Sample furniture'
/** What the front view looks at; the same height as `FRONT_TARGET` in `Scene.tsx`. */
let aimY = 40
export const setFrontAim = (y: number): void => void (aimY = y)

export const LEGS: Leg[] = [
  // The front view itself: the camera rig glides there, then this holds it.
  { title: 'The front', index: null, seconds: 1.4, fov: 38, city: false, cut: true, close: false, pose: (_, from) => ({ eye: from, at: [0, aimY, FRONT_FACE] }) },
  {
    title: 'Around the building', index: null, seconds: 30, fov: 38, city: false, cut: false, close: false,
    pose: (t, from) => {
      // Slow at both ends, steady in between
      const turn = (t - Math.sin(2 * Math.PI * t) / (2 * Math.PI) * 0.75) * Math.PI * 2
      const r = (from[2] - TOWER_Z) * (1 - 0.16 * Math.sin(Math.PI * t) ** 2)
      const centre = FRONT_FACE + (TOWER_Z - FRONT_FACE) * Math.sin(Math.PI * t) ** 2
      return { eye: [Math.sin(turn) * r, from[1] + 62 * Math.sin(Math.PI * t) ** 2, TOWER_Z + Math.cos(turn) * r], at: [0, aimY, centre] }
    },
  },
  {
    title: 'Five parking decks', index: null, seconds: 6, fov: 38, city: false, cut: false, close: false,
    pose: (t, from) => ({ eye: mix(from, [0, STACK[DECK].y + 3, FRONT_FACE + 26], ease(t)), at: mix([0, aimY, FRONT_FACE], [0, STACK[DECK].y + 1.4, 0], ease(t)) }),
  },
  inside(DECK, 'Parking', 11, [[66, 1.75, 224], [66, 1.75, 172], [65, 1.75, 116]], [[60, 1.2, 176], [57, 1.1, 126], [50, 1.1, 70]]),
  {
    title: 'Shops on the boulevard', index: null, seconds: 9, fov: 56, city: true, cut: true, close: false,
    pose: (t) => ({ eye: along([[-13, 2.9, 30], [0, 2.9, 28.5], [13, 2.9, 30]], t), at: along([[-9, 2.6, 13], [0, 2.6, 13], [8, 2.6, 13]], t) }),
  },
  inside(1, 'A corner shop', 10, [[80, 1.7, 202.5], [79, 1.7, 214], [78.6, 1.7, 225]], [[82, 1.2, 230], [82, 1.2, 243], [83, 1.2, 251]], { note: SAMPLE }),
  inside(4, 'Shopping floor', 10, [[38.6, 1.75, 194], [38.6, 1.75, 160], [38.6, 1.75, 122]], [[50, 1.4, 158], [52, 1.4, 124], [52, 1.4, 88]], { note: SAMPLE }),
  inside(14, 'Offices', 11, [[43.6, 1.7, 220], [43.6, 1.7, 180], [43.6, 1.7, 128]], [[55, 0.9, 186], [54, 0.9, 146], [50, 0.9, 90]], { note: 'Sample layout. The use of this floor is not confirmed' }),
  inside(1, 'Café', 10, [[12, 1.75, 211], [10, 1.75, 222], [9.4, 1.75, 233]], [[17, 1.2, 226], [18, 1.1, 238], [15, 1.2, 250]], { note: SAMPLE }),
  inside(23, 'Roof terrace restaurant', 12, [[40, 1.8, 192], [40, 1.75, 210], [40, 1.75, 224]], [[43, 1.3, 226], [56, 1.05, 230], [80, 1.25, 224]], { note: 'Sample restaurant, not on the drawings' }),
  inside(23, 'Roof terrace restaurant', 12, [[-26, 15, 268], [30, 13, 292], [96, 12, 276]], [[44, 0.5, 216], [46, 0.5, 208], [48, 0.5, 204]], { note: 'Sample restaurant, not on the drawings', fov: 50, close: false }),
]

interface ShowState {
  /** The leg being played; null once it is stopped. */
  leg: number | null
  /** What stays drawn, after a stop too, until the camera goes somewhere else. */
  index: number | null
  city: boolean
  close: boolean
  /** The picture is dark between two places. */
  veil: boolean
}
const QUIET: ShowState = { leg: null, index: null, city: false, close: false, veil: false }
export const useShow = create<ShowState>(() => QUIET)

/** Where the camera is, for the people round it. Metres. */
export const showEye = { x: 0, y: 0, z: 40 }

const FADE = 0.5
let at = 0
let from: P3 = [0, 40, 160]
/** Cut to the front view when it comes round again. */
let again = false
export const cutToFront = (): boolean => again

function enter(leg: number, eye: P3): void {
  at = 0
  from = eye
  const { index, city, close, cut } = LEGS[leg]
  useShow.setState({ leg, index, city, close, veil: cut && leg > 0 })
}

/** Straight to the front, then off by itself. Not while driving, walking or flying. */
export function startShow(): void {
  const state = useProjectStore.getState()
  if (state.driveMode || state.stageView !== '3d' || useCctv.getState().on) return
  // From inside a room, cut to the front instead of flying through the walls.
  again = useShow.getState().close
  // Otherwise Space would press the button that started this.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  state.clearReveal()
  useProjectStore.setState({ availabilityOpen: false, revealOpen: false })
  state.resetView()
  enter(0, from)
  state.focusFront()
}

/** Stop here and hand the camera over. */
export function stopShow(): void {
  if (useShow.getState().leg !== null) useShow.setState({ leg: null, veil: false })
}

/** The camera is wanted elsewhere: nothing of the show stays. */
export function clearShow(): void {
  if (useShow.getState() !== QUIET) useShow.setState(QUIET)
}

/** One frame: the camera's pose, or null while the rig is still gliding to the front. */
export function stepShow(dt: number, eye: P3, arrived: boolean): { eye: P3; at: P3; fov: number; near: number } | null {
  const { leg, veil } = useShow.getState()
  if (leg === null) return null
  if (leg === 0 && !arrived) {
    at = 0
    return null
  }
  if (at === 0 && leg <= 1) from = eye
  at += dt
  const now = LEGS[leg]
  const next = (leg + 1) % LEGS.length
  if (at >= now.seconds) {
    if (next === 0) {
      again = true
      enter(0, eye)
      useProjectStore.getState().focusFront()
      return null
    }
    enter(next, eye)
    return stepShow(1e-3, eye, true)
  }
  const dark = (now.cut && leg > 0 && at < 0.3) || (LEGS[next].cut && at > now.seconds - FADE)
  if (dark !== veil) useShow.setState({ veil: dark })
  const pose = now.pose(at / now.seconds, from)
  Object.assign(showEye, { x: pose.eye[0], y: now.index === null ? 0 : STACK[now.index].y, z: pose.eye[2] })
  return { ...pose, fov: now.fov, near: now.close ? 0.1 : 0.8 }
}
