import { create } from 'zustand'
import { suggested } from '../data/cameraLayout'
import { modelById, toModel, type Area, type PlanCamera, type Spec } from './cameraPlan'
import { PLATE_D, PLATE_W, ROOF_INDEX, STACK, STREET_INDEX, wx, wz } from './towerLayout'

/**
 * An illustrative security-camera layout: the positions worked out for each
 * floor and for the ground outside (`cameraPlan.ts`), four cameras outside every
 * upper storey, and the cable that ties them to one room. No security drawing
 * has been supplied, so positions, count and the control room are proposals.
 */

/** Cameras on the building, or the see-through network views. */
export type CctvView = 'cameras' | 'network' | 'room' | 'tour'

export interface Camera {
  id: string
  index: number
  place: 'outside' | 'inside' | 'street'
  name: string
  watches: string
  x: number
  /** Height above the road. */
  y: number
  z: number
  /** Unit direction of view. */
  dir: [number, number, number]
  spec: Spec
}

export const look = (x: number, y: number, z: number): [number, number, number] => {
  const d = Math.hypot(x, y, z)
  return [x / d, y / d, z / d]
}

const OUT = 0.75
const OUTER = modelById('long').spec
const X = wx(PLATE_W) + OUT
const FRONT = wz(PLATE_D) + OUT
const REAR = wz(0) - OUT

/** Four on the outside of every storey above the street, as the owner asked. */
const UPPER: Camera[] = STACK.filter((item) => item.index > STREET_INDEX).flatMap((item) => {
  const y = item.index === ROOF_INDEX ? item.y + 2.2 : item.y + item.h - 0.75
  const one = (n: number, name: string, watches: string, x: number, z: number, dir: Camera['dir']): Camera => ({ id: `${item.floor.code}-X${n}`, index: item.index, place: 'outside', name, watches, x, y, z, dir, spec: OUTER })
  return [
    one(1, 'Front left corner', 'Along the boulevard front', -X, FRONT, look(1, -0.42, 0.22)),
    one(2, 'Front right corner', 'Down the right-hand side', X, FRONT, look(0.16, -0.36, -1)),
    one(3, 'Rear right corner', 'Along the back wall', X, REAR, look(-1, -0.42, -0.22)),
    one(4, 'Rear left corner', 'Up the left-hand side', -X, REAR, look(-0.16, -0.36, 1)),
  ]
})

export type Edits = Partial<Record<Area, PlanCamera[]>>
export const AREAS: Area[] = ['outside', ...STACK.map((item) => item.index)]

/** The suggested cameras of an area, or the ones the visitor has put there. */
export const planOf = (area: Area, edits: Edits): PlanCamera[] => edits[area] ?? suggested(area)

const lists = new WeakMap<Edits, Camera[]>()
/** Every camera, in the model's own coordinates. */
export function camerasOf(edits: Edits): Camera[] {
  let list = lists.get(edits)
  if (!list) {
    list = [...AREAS.flatMap((area) => planOf(area, edits).map((cam) => toModel(area, cam))), ...UPPER]
    lists.set(edits, list)
  }
  return list
}

export const cameraById = (id: string | null): Camera | undefined => camerasOf(useCctv.getState().edits).find((c) => c.id === id)

/** Where every floor's cable meets the vertical run beside the lifts. */
export const RISER = { x: wx(24.6), z: wz(181) }
/** Assumed: a room beside the lower-ground lift lobby. */
export const CONTROL_ROOM = { x: wx(28), y: STACK[0].y + 1.4, z: wz(181) }

type P3 = [number, number, number]

const cableCache = new WeakMap<Camera[], Array<{ index: number; points: P3[] }>>()
/** Cable runs as separate polylines, each tagged with its floor. */
export function cablesOf(cameras: Camera[]): Array<{ index: number; points: P3[] }> {
  const hit = cableCache.get(cameras)
  if (hit) return hit
  const made = STACK.flatMap((item) => {
    const mine = cameras.filter((c) => c.index === item.index)
    const outside = mine.filter((c) => c.place === 'outside')
    const top = item.index === ROOF_INDEX ? item.y + 1 : item.y + item.h - 0.35
    const out: Array<{ index: number; points: P3[] }> = []
    if (outside.length === 4) {
      const [fl, fr, rr, rl] = outside.map((c): P3 => [c.x - Math.sign(c.x) * 0.3, top, c.z])
      out.push({ index: item.index, points: [fl, fr, rr, rl, fl] })
      // In through the left wall to the riser
      out.push({ index: item.index, points: [[fl[0], top, RISER.z], [RISER.x, top, RISER.z]] })
    }
    for (const c of mine) {
      if (c.place === 'outside') continue
      out.push({ index: item.index, points: [[c.x, c.y, c.z], [c.x, top, c.z], [c.x, top, RISER.z], [RISER.x, top, RISER.z]] })
    }
    return out
  })
  cableCache.set(cameras, made)
  return made
}

const SAVE_KEY = 'serene-heights-cameras-v1'
function savedEdits(): Edits {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}')
    return saved && typeof saved === 'object' && Object.values(saved).every(Array.isArray) ? (saved as Edits) : {}
  } catch {
    return {}
  }
}

interface CctvState {
  on: boolean
  view: CctvView
  /** Network views: the level picked out, the step of the tour, and services switched off. */
  floor: number | null
  step: number
  playing: boolean
  off: string[]
  sample: boolean
  wires: boolean
  /** The camera picked, and whether the view is through it. */
  id: string | null
  looking: boolean
  /** Changes the visitor has made to the suggested layout, kept on this device. */
  edits: Edits
  /** The planner is open on this area. */
  planner: Area | null
  /** Colour the floor by how well it is seen. */
  heat: boolean
}
/** A view setting: not saved, and nothing here is a live feed. */
export const useCctv = create<CctvState>()(() => ({ on: false, view: 'cameras', floor: null, step: 0, playing: true, off: [], sample: false, wires: true, id: null, looking: false, edits: savedEdits(), planner: null, heat: true }))
useCctv.subscribe((now, was) => {
  if (now.edits === was.edits) return
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(now.edits))
  } catch {
    // Private browsing: the changes last until the page closes.
  }
})
export const useCameras = (): Camera[] => camerasOf(useCctv((state) => state.edits))
