import { INITIAL_UNITS } from '../data/project'
import type { Camera } from './cctv'
import { levelParts } from './levelParts'
import { FT, PLATE_D, PLATE_W, ROOF_INDEX, STACK, STREET_INDEX, layoutBays, sheetX, sheetZ, slabHoles, wx, wz } from './towerLayout'

/**
 * What the security cameras can and cannot see.
 *
 * Each area is cut into two-foot squares. A square is seen when a straight line
 * from the camera reaches somebody standing there without meeting a wall or a
 * column, inside the lens angle and beyond the blind patch below the housing.
 * How well it is seen follows the pixel densities of IEC 62676-4 (DORI). Lens
 * angles come from the sensor width, so a maker's datasheet will differ a little.
 *
 * Only shared space is planned: homes and shops are private, and are left out.
 */

/* ---- Cameras you can buy, by type rather than by brand ----------------- */

export interface Spec {
  kind: 'turret' | 'bullet' | 'fisheye'
  /** Focal length, mm. */
  lens: number
  mp: 2 | 4 | 8
  fps: number
  codec: 'H.264' | 'H.265'
  /** Reach of the camera's own infra-red light, m. */
  ir: number
}
export const MODELS: Array<{ id: string; label: string; use: string; spec: Spec }> = [
  { id: 'wide', label: 'Turret 2.8 mm · 4 MP', use: 'Lobbies, halls and rooms', spec: { kind: 'turret', lens: 2.8, mp: 4, fps: 15, codec: 'H.265', ir: 30 } },
  { id: 'mid', label: 'Turret 4 mm · 4 MP', use: 'Aisles and parking rows', spec: { kind: 'turret', lens: 4, mp: 4, fps: 15, codec: 'H.265', ir: 30 } },
  { id: 'long', label: 'Bullet 6 mm · 8 MP', use: 'Long corridors and outer walls', spec: { kind: 'bullet', lens: 6, mp: 8, fps: 15, codec: 'H.265', ir: 50 } },
  { id: 'plate', label: 'Bullet 12 mm · 4 MP', use: 'Number plates from 10 m or more', spec: { kind: 'bullet', lens: 12, mp: 4, fps: 25, codec: 'H.265', ir: 60 } },
  { id: 'round', label: 'Fisheye 360° · 8 MP', use: 'Middle of an open floor', spec: { kind: 'fisheye', lens: 1.4, mp: 8, fps: 15, codec: 'H.265', ir: 12 } },
  { id: 'basic', label: 'Turret 2.8 mm · 2 MP', use: 'Low cost', spec: { kind: 'turret', lens: 2.8, mp: 2, fps: 15, codec: 'H.264', ir: 20 } },
]
export const modelById = (id: string) => MODELS.find((m) => m.id === id) ?? MODELS[0]
export const sameSpec = (a: Spec, b: Spec): boolean => JSON.stringify(a) === JSON.stringify(b)

const PIXELS = { 2: [1920, 1080], 4: [2560, 1440], 8: [3840, 2160] } as const
/** Typical sensor widths, mm: 1/2.8", 1/2.7" and 1/1.8". */
const SENSOR = { 2: 5.4, 4: 5.6, 8: 7.2 } as const

export const hfov = (s: Spec): number => (s.kind === 'fisheye' ? Math.PI * 2 : 2 * Math.atan(SENSOR[s.mp] / (2 * s.lens)))
export const vfov = (s: Spec): number => (s.kind === 'fisheye' ? Math.PI : 2 * Math.atan((SENSOR[s.mp] * 9) / 16 / (2 * s.lens)))

/** Distance at which a target still gets this many pixels per metre. */
export function reachAt(s: Spec, pxPerM: number): number {
  const w = PIXELS[s.mp][0]
  return s.kind === 'fisheye' ? (w * 0.8) / (2 * Math.PI * pxPerM) * 2 : w / (2 * pxPerM * Math.tan(hfov(s) / 2))
}
/** Best first. */
export const LEVELS = [
  { id: 'identify', label: 'Identify a face', px: 250, color: '#22c55e' },
  { id: 'recognise', label: 'Recognise someone known', px: 125, color: '#a3d936' },
  { id: 'observe', label: 'See what they are doing', px: 62.5, color: '#f5c542' },
  { id: 'detect', label: 'Only see that someone is there', px: 25, color: '#f08a3c' },
] as const
export const BLIND = '#ef3b3b'

/** Mbit/s, from a usual number of bits per pixel for each codec. */
export function bitrate(s: Spec): number {
  const [w, h] = PIXELS[s.mp]
  return (w * h * s.fps * (s.codec === 'H.265' ? 0.05 : 0.1)) / 1e6
}
export const watts = (s: Spec): number => (s.kind === 'turret' ? 6.5 : s.kind === 'bullet' ? 9.5 : 11)
/** Terabytes to keep this much video. */
export const storage = (mbps: number, days: number): number => (mbps * 86400 * days) / 8 / 1e6

/* ---- Areas ------------------------------------------------------------- */

/** A floor by index, or the ground round the building. */
export type Area = number | 'outside'

export interface PlanCamera {
  id: string
  name: string
  /** Sheet feet. */
  fx: number
  fz: number
  /** Height above the floor, m. */
  h: number
  /** World heading, 0 towards the boulevard. */
  yaw: number
  /** Down from level, rad. */
  tilt: number
  spec: Spec
}

export interface Grid {
  x0: number
  z0: number
  nx: number
  nz: number
  /** 1 where the area has to be watched. */
  watch: Uint8Array
  /** 1 where a wall or a column stands. */
  wall: Uint8Array
  total: number
}
export const CELL = 2
/** Height at which somebody has to be seen: chest to head. */
const TARGET = 1.5

const grids = new Map<Area, Grid>()
export function gridOf(area: Area): Grid {
  const hit = grids.get(area)
  if (hit) return hit
  const out = area === 'outside'
  const [x0, x1, z0, z1] = out ? [-36, PLATE_W + 36, -30, PLATE_D + 42] : [0, PLATE_W, 0, PLATE_D]
  const nx = Math.ceil((x1 - x0) / CELL)
  const nz = Math.ceil((z1 - z0) / CELL)
  const watch = new Uint8Array(nx * nz).fill(1)
  const wall = new Uint8Array(nx * nz)
  const mark = (into: Uint8Array, r: { x0: number; x1: number; z0: number; z1: number }, v: number) => {
    for (let j = Math.max(0, Math.floor((r.z0 - z0) / CELL + 0.25)); j < Math.min(nz, Math.ceil((r.z1 - z0) / CELL - 0.25)); j += 1) {
      for (let i = Math.max(0, Math.floor((r.x0 - x0) / CELL + 0.25)); i < Math.min(nx, Math.ceil((r.x1 - x0) / CELL - 0.25)); i += 1) into[j * nx + i] = v
    }
  }
  if (out) {
    mark(wall, { x0: 0, x1: PLATE_W, z0: 0, z1: PLATE_D }, 1)
    mark(watch, { x0: 0, x1: PLATE_W, z0: 0, z1: PLATE_D }, 0)
  } else {
    const { floor } = STACK[area]
    for (const p of levelParts(area).parts) {
      if (p.solid && !p.hidden && p.y0 < 1.2 && p.y1 > 2.1 && !p.mat.startsWith('glass')) {
        // A wall thinner than a square still blocks the square it runs through
        const thin = { x0: p.x0, x1: Math.max(p.x1, p.x0 + 1.1), z0: p.z0, z1: Math.max(p.z1, p.z0 + 1.1) }
        mark(wall, thin, 1)
      }
    }
    if (floor.zone === 'shop' || floor.zone === 'residence') {
      for (const { rect } of layoutBays(floor, INITIAL_UNITS)) {
        mark(watch, rect, 0)
        mark(wall, { ...rect, x0: rect.x0 + 0.6, x1: rect.x1 - 0.6 }, 1)
      }
    }
    for (const hole of slabHoles(area)) mark(watch, hole, 0)
    if (area === ROOF_INDEX) wall.fill(0)
  }
  let total = 0
  for (let k = 0; k < watch.length; k += 1) {
    if (wall[k]) watch[k] = 0
    total += watch[k]
  }
  const grid = { x0, z0, nx, nz, watch, wall, total }
  grids.set(area, grid)
  return grid
}

const cellX = (g: Grid, i: number) => g.x0 + (i + 0.5) * CELL
const cellZ = (g: Grid, j: number) => g.z0 + (j + 0.5) * CELL

/** Nothing solid on the straight line between two points on plan. */
function clearSight(g: Grid, ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az)
  const n = Math.ceil(d / 1)
  for (let k = 1; k < n; k += 1) {
    const i = Math.floor((ax + ((bx - ax) * k) / n - g.x0) / CELL)
    const j = Math.floor((az + ((bz - az) * k) / n - g.z0) / CELL)
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue
    // The wall the camera itself hangs on does not count
    if (g.wall[j * g.nx + i] && d * (k / n) > 1.6) return false
  }
  return true
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Nearest distance at which a standing person is in the frame, m. */
export function blindBelow(cam: Pick<PlanCamera, 'h' | 'tilt' | 'spec'>): number {
  if (cam.spec.kind === 'fisheye') return 0
  const down = cam.tilt + vfov(cam.spec) / 2
  return down >= Math.PI / 2 ? 0 : Math.max(0, (cam.h - TARGET) / Math.tan(down))
}
/** Furthest: beyond it a head is above the frame. */
function farLimit(cam: Pick<PlanCamera, 'h' | 'tilt' | 'spec'>): number {
  if (cam.spec.kind === 'fisheye') return Infinity
  const up = cam.tilt - vfov(cam.spec) / 2
  return up <= 0 ? Infinity : (cam.h - TARGET) / Math.tan(up)
}

/** 0 not seen, 1 detect … 4 identify, for one camera over the area. */
export function seenBy(area: Area, cam: PlanCamera, night: boolean): Uint8Array {
  const g = gridOf(area)
  const out = new Uint8Array(g.watch.length)
  const near = blindBelow(cam)
  const far = Math.min(farLimit(cam), reachAt(cam.spec, 25), night ? cam.spec.ir : Infinity)
  const half = hfov(cam.spec) / 2
  const reach = LEVELS.map((l) => reachAt(cam.spec, l.px))
  for (let j = 0; j < g.nz; j += 1) {
    for (let i = 0; i < g.nx; i += 1) {
      const k = j * g.nx + i
      if (!g.watch[k]) continue
      const dx = cellX(g, i) - cam.fx
      const dz = cellZ(g, j) - cam.fz
      const d = Math.hypot(dx, dz) * FT
      if (d < near || d > far || (d > 0.4 && half < Math.PI && Math.abs(wrap(Math.atan2(dx, dz) - cam.yaw)) > half)) continue
      if (!clearSight(g, cam.fx, cam.fz, cellX(g, i), cellZ(g, j))) continue
      const slant = Math.hypot(d, cam.h - TARGET)
      out[k] = slant <= reach[0] ? 4 : slant <= reach[1] ? 3 : slant <= reach[2] ? 2 : 1
    }
  }
  return out
}

export interface Spot {
  fx: number
  fz: number
  /** Square metres. */
  size: number
  where: string
}
export interface Coverage {
  best: Uint8Array
  /** Shares of the area, 0..1: identify, recognise, observe, detect, blind. */
  share: [number, number, number, number, number]
  blind: Spot[]
}

/** Rough name of a place on plan, from what stands there. */
export function placeName(area: Area, fx: number, fz: number): string {
  if (area === 'outside') {
    if (fz > PLATE_D) return fx < 30 ? 'front, way out side' : fx > 64 ? 'front, way in side' : 'front entrance'
    if (fz < 0) return 'behind the building'
    return fx < 0 ? 'left-hand side' : 'right-hand side'
  }
  if (fz > 168 && fz < 212 && fx < 40) return 'lift lobby'
  if (fz < 92 && fx < 40) return 'ramp side'
  const across = fx < 32 ? 'left' : fx > 62 ? 'right' : 'middle'
  return `${fz > 200 ? 'front' : fz > 92 ? 'centre' : 'rear'}, ${across}`
}

export function analyse(area: Area, cams: PlanCamera[], night: boolean): Coverage {
  const g = gridOf(area)
  const best = new Uint8Array(g.watch.length)
  for (const cam of cams) {
    const one = seenBy(area, cam, night)
    for (let k = 0; k < best.length; k += 1) if (one[k] > best[k]) best[k] = one[k]
  }
  const count = [0, 0, 0, 0, 0]
  for (let k = 0; k < best.length; k += 1) if (g.watch[k]) count[best[k]] += 1
  // Blind patches: neighbouring unseen squares, biggest first
  const done = new Uint8Array(best.length)
  const blind: Spot[] = []
  for (let k = 0; k < best.length; k += 1) {
    if (done[k] || !g.watch[k] || best[k]) continue
    const patch: number[] = []
    const todo = [k]
    done[k] = 1
    while (todo.length) {
      const c = todo.pop()!
      patch.push(c)
      const i = c % g.nx
      for (const n of [i > 0 ? c - 1 : -1, i < g.nx - 1 ? c + 1 : -1, c - g.nx, c + g.nx]) {
        if (n < 0 || n >= best.length || done[n] || !g.watch[n] || best[n]) continue
        done[n] = 1
        todo.push(n)
      }
    }
    const size = patch.length * (CELL * FT) ** 2
    if (size < 2) continue
    // The square nearest the middle of the patch, so the pin is inside it
    const mx = patch.reduce((s, c) => s + (c % g.nx), 0) / patch.length
    const mz = patch.reduce((s, c) => s + Math.floor(c / g.nx), 0) / patch.length
    const mid = patch.reduce((a, c) => (Math.hypot((c % g.nx) - mx, Math.floor(c / g.nx) - mz) < Math.hypot((a % g.nx) - mx, Math.floor(a / g.nx) - mz) ? c : a))
    const fx = cellX(g, mid % g.nx)
    const fz = cellZ(g, Math.floor(mid / g.nx))
    blind.push({ fx, fz, size, where: placeName(area, fx, fz) })
  }
  blind.sort((a, b) => b.size - a.size)
  const t = g.total || 1
  return { best, share: [count[4] / t, count[3] / t, count[2] / t, count[1] / t, count[0] / t], blind }
}

/* ---- Best positions ----------------------------------------------------- */

/** Mounting height: under the ceiling inside, first-floor level outside. */
export const mountHeight = (area: Area): number => (area === 'outside' ? 4.2 : area === ROOF_INDEX ? 2.9 : Math.min(3, STACK[area].h - 0.5))
/** Look down just enough that people close by are in the frame. */
export const tiltFor = (spec: Spec): number => (spec.kind === 'fisheye' ? Math.PI / 2 : Math.max(0.12, vfov(spec) / 2 - 0.04))

/** Free squares beside a wall or column, where a camera can be fixed. */
function mounts(area: Area, close?: Spot): Array<[number, number]> {
  const g = gridOf(area)
  const out: Array<[number, number, number]> = []
  for (let j = 0; j < g.nz; j += 1) {
    for (let i = 0; i < g.nx; i += 1) {
      const k = j * g.nx + i
      if (!g.watch[k]) continue
      let walls = 0
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di
        const b = j + dj
        const edge = a < 0 || b < 0 || a >= g.nx || b >= g.nz
        if (edge ? area !== 'outside' : g.wall[b * g.nx + a]) walls += 1
      }
      if (walls) out.push([cellX(g, i), cellZ(g, j), walls])
    }
  }
  // Corners first, then thin the rest out: neighbours see almost the same
  out.sort((a, b) => b[2] - a[2])
  const kept: Array<[number, number]> = []
  // Beside a blind spot every place is worth trying, or a small nook is missed
  if (close) return out.filter(([x, z]) => Math.hypot(x - close.fx, z - close.fz) < 60).map(([x, z]) => [x, z])
  const gap = area === 'outside' ? 11 : 7
  for (const [x, z] of out) if (kept.every(([a, b]) => Math.hypot(a - x, b - z) > gap)) kept.push([x, z])
  return kept
}

/**
 * Greedy placement: each step adds the one camera that brings the most unseen
 * or poorly seen floor into view, until the next would add little.
 */
export function bestPositions(area: Area, start: PlanCamera[], opts: { max?: number; specs?: Spec[]; goal?: number } = {}): PlanCamera[] {
  const g = gridOf(area)
  const { max = 14, goal = 0.985 } = opts
  const specs = opts.specs ?? (area === 'outside' ? [modelById('mid').spec, modelById('long').spec] : [modelById('wide').spec, modelById('mid').spec])
  const h = mountHeight(area)
  const cams = [...start]
  // Being recognisable matters most; merely noticed counts for little.
  const worth = [0, 0.35, 0.8, 1, 1.05]
  const have = new Float32Array(g.watch.length)
  const add = (one: Uint8Array) => {
    for (let k = 0; k < have.length; k += 1) have[k] = Math.max(have[k], worth[one[k]])
  }
  for (const cam of cams) add(seenBy(area, cam, false))
  const turns = 12
  const options: Array<{ cam: PlanCamera; seen: Uint8Array }> = []
  for (const [fx, fz] of mounts(area)) {
    for (const spec of specs) {
      for (let k = 0; k < turns; k += 1) {
        const cam: PlanCamera = { id: '', name: '', fx, fz, h, yaw: (k / turns) * Math.PI * 2 - Math.PI, tilt: tiltFor(spec), spec }
        options.push({ cam, seen: seenBy(area, cam, false) })
      }
    }
  }
  while (cams.length < max) {
    let top = 0
    let pick: (typeof options)[number] | null = null
    for (const o of options) {
      let gain = 0
      for (let k = 0; k < have.length; k += 1) {
        const w = worth[o.seen[k]]
        if (w > have[k]) gain += w - have[k]
      }
      if (gain > top) {
        top = gain
        pick = o
      }
    }
    const covered = have.reduce((n, v, k) => n + (g.watch[k] && v >= 0.8 ? 1 : 0), 0) / (g.total || 1)
    if (!pick || covered >= goal || top < g.total * 0.006) break
    add(pick.seen)
    const name = placeName(area, pick.cam.fx, pick.cam.fz)
    cams.push({ ...pick.cam, id: nextId(area, cams), name: name[0].toUpperCase() + name.slice(1) })
  }
  return cams
}

/** One camera aimed at a blind patch, from the wall that sees most of it. */
export function coverSpot(area: Area, cams: PlanCamera[], spot: Spot): PlanCamera[] {
  const g = gridOf(area)
  const { best } = analyse(area, cams, false)
  let top = 0
  let pick: PlanCamera | null = null
  for (const [fx, fz] of mounts(area, spot)) {
    if (!clearSight(g, fx, fz, spot.fx, spot.fz)) continue
    for (const spec of [modelById('wide').spec, modelById('mid').spec]) {
      const cam: PlanCamera = { id: '', name: `For ${spot.where}`, fx, fz, h: mountHeight(area), yaw: Math.atan2(spot.fx - fx, spot.fz - fz), tilt: tiltFor(spec), spec }
      const seen = seenBy(area, cam, false)
      let gain = 0
      for (let k = 0; k < seen.length; k += 1) if (!best[k] && seen[k]) gain += 1
      if (gain > top) {
        top = gain
        pick = cam
      }
    }
  }
  return pick ? [...cams, { ...pick, id: nextId(area, cams) }] : cams
}

export function nextId(area: Area, cams: PlanCamera[]): string {
  const code = area === 'outside' ? 'EXT' : STACK[area].floor.code
  for (let n = 1; ; n += 1) {
    const id = `${code}-C${String(n).padStart(2, '0')}`
    if (!cams.some((c) => c.id === id)) return id
  }
}

/* ---- To and from the 3D model ------------------------------------------- */

const floorY = (area: Area): number => (area === 'outside' ? 0 : STACK[area].y)

export function toModel(area: Area, c: PlanCamera): Camera {
  const flat = Math.cos(c.tilt)
  return {
    id: c.id,
    index: area === 'outside' ? STREET_INDEX : area,
    place: area === 'outside' ? 'street' : 'inside',
    name: c.name,
    watches: `${c.spec.kind} ${c.spec.kind === 'fisheye' ? '360°' : `${c.spec.lens} mm`} · ${c.spec.mp} MP`,
    x: wx(c.fx),
    y: floorY(area) + c.h,
    z: wz(c.fz),
    dir: c.spec.kind === 'fisheye' ? [0, -1, 0.001] : [Math.sin(c.yaw) * flat, -Math.sin(c.tilt), Math.cos(c.yaw) * flat],
    spec: c.spec,
  }
}
export const sheetOf = (x: number, z: number): [number, number] => [sheetX(x), sheetZ(z)]
