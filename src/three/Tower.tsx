import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Edges, Html } from '@react-three/drei'
import * as THREE from 'three'
import { ZONES, type FloorStatus } from '../data/project'
import { ENTRY_FLOW, ENTRY_GUARDS, ENTRY_RAMPS, ENTRY_STEPS, entryRampY, entryRun } from '../lib/entrance'
import { levelParts, type Part } from '../lib/levelParts'
import { liftStates } from '../lib/lifts'
import {
  FRONT_FACE,
  FT,
  HALF_W,
  LIFTS,
  PLATE_D,
  PLATE_W,
  RAMP,
  ROOF_INDEX,
  STACK,
  STREET_FLOOR_Y,
  STREET_INDEX,
  TOWER_DEPTH,
  TOWER_WIDTH,
  TOWER_Z,
  rampPoint,
  wx,
  wz,
  type StackItem,
} from '../lib/towerLayout'
import { useProjectStore } from '../store/useProjectStore'
import { useDriveHud } from '../lib/drive'
import { Builder, materials } from './kit'
import { Ghost, Merged, type GhostLook, type MergedGeometry } from './Merged'
import { Network } from './Network'
import { STEPS } from '../lib/network'
import { focusNetworkFloor } from '../components/ViewControls'
import { cloudPine, treeMaterials } from './trees'
import { FacadeLogo, ShopSigns } from './Signs'
import { DoorPlates, Wayfinding } from './Wayfinding'
import { carFor, type CarName } from '../lib/carModels'
import { ParkedCars, type ParkedCar } from './cars'
import { OpenFloor } from './Xray'
import { Cctv } from './Cctv'
import { useShow } from '../lib/showcase'
import { Helicopter } from './Helicopter'
import { Furniture } from './Furniture'
import { useSettings } from '../lib/settings'
import { cameraById, useCctv } from '../lib/cctv'

/**
 * Serene Heights in 3D: 24 levels built from `levelParts`, the ramp, the lift
 * cars, and the picking that turns a click on any part of the building into
 * that floor's or that unit's card.
 *
 * Opening a floor (X-ray) takes the walls off that one floor and raises what
 * stands above it, so the units can be read from above while the rest of the
 * building stays solid.
 */

export { BUILDING_HEIGHT, STACK, stackItemFor } from '../lib/towerLayout'

/** How far the levels above an opened floor are raised. */
export const OPEN_GAP = 32

type Layered = { shell: MergedGeometry; core: MergedGeometry }

const solidCache = new Map<number, Layered>()
const insideCache = new Map<number, MergedGeometry>()

function solidOf(index: number): Layered {
  const hit = solidCache.get(index)
  if (hit) return hit
  const shell = new Builder(index)
  const core = new Builder()
  for (const part of levelParts(index).parts) {
    if (part.layer === 'shell') {
      // Marks on the ground that only the walk rules need
      if (part.solid && part.y1 <= 0.03) continue
      shell.part(part)
    } else if (part.layer === 'core') core.part(part)
  }
  if (index < RAMP.topIndex) addRamp(core, index)
  if (index <= STREET_INDEX) addEntrance(core, index)
  const out = { shell: shell.build(), core: core.build() }
  solidCache.set(index, out)
  return out
}

function insideOf(index: number): MergedGeometry {
  const hit = insideCache.get(index)
  if (hit) return hit
  const b = new Builder()
  for (const part of levelParts(index).parts) if (part.layer === 'inside' && !part.hidden) b.part(part)
  const out = b.build()
  insideCache.set(index, out)
  return out
}

/** Within the thickness of the outer walls. */
const atEdge = (p: Part): boolean => p.y1 > 0.15 && (p.x1 <= 0.45 || p.x0 >= PLATE_W - 0.45 || p.z0 >= PLATE_D - 1.2 || (p.layer === 'shell' && p.z0 >= PLATE_D - 5.2 && p.mat !== 'slab' && p.mat !== 'plaster'))

const viewCache = new Map<number, { shell: MergedGeometry; inside: MergedGeometry }>()
/**
 * The visitor's floor with the facade stone taken away and plain glass in its
 * place. A way to see the view, not a design option.
 */
function openViewOf(index: number) {
  const hit = viewCache.get(index)
  if (hit) return hit
  const shell = new Builder(index)
  const inside = new Builder()
  for (const part of levelParts(index).parts) {
    if (part.hidden || (part.solid && part.y1 <= 0.03) || atEdge(part)) continue
    if (part.layer === 'shell') shell.part(part)
    else if (part.layer === 'inside') inside.part(part)
  }
  const h = STACK[index].h - 0.26
  const [x0, x1, z1] = [wx(0), wx(PLATE_W), wz(PLATE_D)]
  const z0 = index <= RAMP.topIndex ? wz(RAMP.hole.z1) : wz(0)
  shell.box(x0 - 0.02, x0, 0.02, h, z0, z1, 'glass').box(x1, x1 + 0.02, 0.02, h, wz(0), z1, 'glass').box(x0, x1, 0.02, h, z1, z1 + 0.02, 'glass')
  for (let z = wz(0); z <= z1; z += 5) {
    if (z >= z0) shell.box(x0 - 0.04, x0 + 0.02, 0, h, z - 0.03, z + 0.03, 'dark')
    shell.box(x1 - 0.02, x1 + 0.04, 0, h, z - 0.03, z + 0.03, 'dark')
  }
  for (let x = x0; x <= x1; x += 4.77) shell.box(x - 0.03, x + 0.03, 0, h, z1 - 0.02, z1 + 0.04, 'dark')
  const out = { shell: shell.build(), inside: inside.build() }
  viewCache.set(index, out)
  return out
}

/** One turn of the ramp, from this level's front mouth to the next one's rear. */
function addRamp(b: Builder, index: number) {
  const h = STACK[index].h
  const n = 48
  const at = (t: number, r: number, lift = 0): number[] => {
    const p = rampPoint(t, r)
    return [wx(p.fx), t * h + lift, wz(p.fz)]
  }
  for (let i = 0; i < n; i += 1) {
    const t0 = i / n
    const t1 = (i + 1) / n
    const { inner, outer, mid } = RAMP
    // Running surface, soffit, and the edges of the slab
    b.quad(at(t0, outer), at(t0, inner), at(t1, inner), at(t1, outer), 'asphalt')
    b.quad(at(t0, inner, -0.26), at(t0, outer, -0.26), at(t1, outer, -0.26), at(t1, inner, -0.26), 'concrete')
    b.quad(at(t0, outer, -0.26), at(t0, outer), at(t1, outer), at(t1, outer, -0.26), 'concrete')
    // Kerb and guard wall round the outside
    b.quad(at(t0, outer - 0.5, 0.95), at(t1, outer - 0.5, 0.95), at(t1, outer - 0.5), at(t0, outer - 0.5), 'slab')
    b.quad(at(t0, outer, 0.95), at(t0, outer - 0.5, 0.95), at(t1, outer - 0.5, 0.95), at(t1, outer, 0.95), 'slab')
    b.quad(at(t0, outer, 0), at(t0, outer, 0.95), at(t1, outer, 0.95), at(t1, outer, 0), 'slab')
    const stripe = i % 2 === 0 ? '#e3b93c' : '#1d1d1b'
    b.quad(at(t0, outer - 0.55, 0.3), at(t1, outer - 0.55, 0.3), at(t1, outer - 0.55, 0.02), at(t0, outer - 0.55, 0.02), 'paint', stripe)
    b.quad(at(t0, inner + 0.05, 0.02), at(t1, inner + 0.05, 0.02), at(t1, inner + 0.05, 0.26), at(t0, inner + 0.05, 0.26), 'paint', stripe)
    // Dashed centre line
    if (i % 4 < 2) b.quad(at(t0, mid + 0.22, 0.015), at(t0, mid - 0.22, 0.015), at(t1, mid - 0.22, 0.015), at(t1, mid + 0.22, 0.015), 'paint', '#f0ead8')
    // Light line overhead
    if (i % 6 < 3) b.quad(at(t0, mid - 0.5, h - 0.34), at(t0, mid + 0.5, h - 0.34), at(t1, mid + 0.5, h - 0.34), at(t1, mid - 0.5, h - 0.34), 'glow')
  }
}

/** The boulevard ramps and steps, each drawn with the level it lands on. */
function addEntrance(b: Builder, index: number) {
  const base = STACK[index].y
  for (const ramp of Object.values(ENTRY_RAMPS)) {
    if (ramp.level !== index) continue
    const n = 24
    const zAt = (u: number) => wz(PLATE_D - u * (PLATE_D - ramp.inner))
    const p = (u: number, x: number, lift = 0): number[] => [wx(x), entryRampY(ramp, u) - base + lift, zAt(u)]
    const T = 0.3
    for (let i = 0; i < n; i += 1) {
      const u0 = i / n
      const u1 = (i + 1) / n
      const [a0, b0] = ramp.edges(u0)
      const [a1, b1] = ramp.edges(u1)
      // Running surface with grip ribs, and the soffit
      b.quad(p(u0, a0, 0.012), p(u0, b0, 0.012), p(u1, b1, 0.012), p(u1, a1, 0.012), 'concrete')
      b.quad(p(u0, b0, -0.28), p(u0, a0, -0.28), p(u1, a1, -0.28), p(u1, b1, -0.28), 'concrete')
      const m = (u0 + u1) / 2
      const [am, bm] = ramp.edges(m)
      b.quad(p(u0, a0 + 0.8, 0.02), p(u0, b0 - 0.8, 0.02), p(m, bm - 0.8, 0.02), p(m, am + 0.8, 0.02), 'asphalt')
      // Upstand walls with a dark capping; the basement ramp's go down to the floor
      const drop = (u: number) => (index === 0 ? base - entryRampY(ramp, u) : -0.45)
      for (const [x0, x1] of [[a0, a1], [b0, b1]]) {
        b.quad(p(u0, x0 + T, drop(u0)), p(u1, x1 + T, drop(u1)), p(u1, x1 + T, 0.95), p(u0, x0 + T, 0.95), 'slab')
        b.quad(p(u1, x1 - T, drop(u1)), p(u0, x0 - T, drop(u0)), p(u0, x0 - T, 0.95), p(u1, x1 - T, 0.95), 'slab')
        b.quad(p(u0, x0 - T, 0.95), p(u0, x0 + T, 0.95), p(u1, x1 + T, 0.95), p(u1, x1 - T, 0.95), 'dark')
        if (i === 0) b.quad(p(0, x0 - T, drop(0)), p(0, x0 + T, drop(0)), p(0, x0 + T, 0.95), p(0, x0 - T, 0.95), 'slab')
        if (i === n - 1) b.quad(p(1, x1 + T, drop(1)), p(1, x1 - T, drop(1)), p(1, x1 - T, 0.95), p(1, x1 + T, 0.95), 'slab')
      }
    }
    // Direction arrows on the slope
    const s = ENTRY_FLOW.in === ramp.id ? 1 : -1
    const mid = (v: number) => (ramp.edges(v)[0] + ramp.edges(v)[1]) / 2
    for (const u of [0.25, 0.62]) {
      const at = (du: number, off: number) => p(u + s * du, mid(u + s * du) + s * off, 0.035)
      b.quad(at(-0.1, -0.3), at(-0.1, 0.3), at(0.02, 0.3), at(0.02, -0.3), 'paint', '#f0ead8')
      b.quad(at(0.02, -1.2), at(0.02, 1.2), at(0.1, 0), at(0.1, 0), 'paint', '#f0ead8')
    }
  }
  if (index !== STREET_INDEX) return
  // The beam that carries the head of the ramp up
  b.box(wx(45.4), wx(58.4), -0.6, -0.24, wz(226), wz(228), 'concrete')
  // Steps either side
  const { foot, head, count } = ENTRY_STEPS
  const tread = (foot - head) / count
  for (const [x0, x1] of ENTRY_STEPS.sides) {
    b.box(wx(x0), wx(x1), -base - 0.24, -base + 0.015, wz(foot), wz(PLATE_D), 'tile')
    b.box(wx(x0), wx(x1), -0.24, 0, wz(228), wz(head), 'tile')
    for (let i = 0; i < count; i += 1) {
      const y = -base + (STREET_FLOOR_Y * (i + 1)) / count
      b.box(wx(x0), wx(x1), y - 0.3, y, wz(foot - tread * (i + 1)), wz(foot - tread * i), 'tile')
    }
  }
  for (const g of ENTRY_GUARDS) {
    if (g.kind !== 'glass') continue
    b.box(wx(g.x0), wx(g.x1), g.y0 - base, g.y1 - base, wz(g.z0), wz(g.z1), 'glass')
    b.box(wx(g.x0), wx(g.x1), g.y1 - base, g.y1 - base + 0.05, wz(g.z0), wz(g.z1), 'bronze')
  }
}

const STATUS_LABEL: Record<FloorStatus, string> = {
  completed: 'Grey structure complete',
  construction: 'Under construction',
  planned: 'Planned',
}

function LevelModel({ item, open, shown, inside, here, near, raise, ghost }: { near: boolean; item: StackItem; open: boolean; shown: boolean; inside: boolean; here: boolean; raise: number; ghost: 'off' | GhostLook }) {
  const plates = useProjectStore((state) => state.doorStock)
  const watched = useCctv((state) => state.on && state.looking && cameraById(state.id)?.index === item.index)
  const { floor, h, index } = item
  const selected = useProjectStore((state) => state.selectedFloorId === floor.id)
  const hovered = useProjectStore((state) => state.hoveredFloorId === floor.id)
  const inReveal = useProjectStore((state) => Boolean(state.reveal?.floorIds.includes(floor.id)))
  const playing = useProjectStore((state) => state.driveMode)
  const setHoveredFloor = useProjectStore((state) => state.setHoveredFloor)
  const group = useRef<THREE.Group>(null)
  const solid = useMemo(() => solidOf(index), [index])
  const bare = useSettings((state) => state.fullView) && here && index > 0

  useFrame((_, dt) => {
    const g = group.current
    if (!g) return
    const goal = item.y + raise
    if (Math.abs(g.position.y - goal) < 0.01) g.position.y = goal
    else g.position.y += (goal - g.position.y) * (1 - Math.exp(-6 * Math.min(dt, 0.05)))
  })

  useEffect(() => {
    if (!hovered || playing) return undefined
    document.body.style.cursor = 'pointer'
    return () => {
      document.body.style.cursor = ''
    }
  }, [hovered, playing])

  const pickH = index === ROOF_INDEX ? 3.4 : h
  const outline = selected ? '#ffd27d' : hovered ? '#ffffff' : inReveal ? '#e8bb63' : null

  return (
    <group ref={group} position={[0, item.y, 0]}>
      {ghost !== 'off' && <Ghost items={solid.core} look={ghost} />}
      {ghost !== 'off' && <Ghost items={solid.shell} look={ghost === 'strong' ? 'faint' : ghost} />}
      {ghost === 'off' && !open && <Merged items={bare ? openViewOf(index).shell : solid.shell} clear={here} />}
      {ghost === 'off' && <Merged items={solid.core} />}
      {inside && ghost === 'off' && <Merged items={bare ? openViewOf(index).inside : insideOf(index)} shadows={false} />}
      {ghost === 'off' && (here || open || watched || shown || (index >= STREET_INDEX && index <= STREET_INDEX + 1)) && <Furniture index={index} following={here} front={!here && !open && !watched && !shown} />}
      {inside && ghost === 'off' && !open && floor.zone === 'shop' && <ShopSigns index={index} />}
      {inside && ghost === 'off' && (playing || open || index > STREET_INDEX + 1) && <Wayfinding index={index} boards={!open} />}
      {near && playing && plates && <DoorPlates index={index} />}
      {open && <OpenFloor item={item} />}

      {!playing && !open && (
        <mesh
          position={[0, pickH / 2, TOWER_Z]}
          onPointerOver={(event) => {
            event.stopPropagation()
            if (ghost === 'off') setHoveredFloor(floor.id)
          }}
          onPointerOut={() => {
            if (useProjectStore.getState().hoveredFloorId === floor.id) setHoveredFloor(null)
          }}
          onClick={(event) => {
            // A drag to orbit is not a click on the building.
            if (event.delta > 6) return
            // A storey still lifting off the opened floor lets the click through.
            if (group.current && Math.abs(group.current.position.y - item.y - raise) > 0.5) return
            event.stopPropagation()
            if (ghost !== 'off') {
              focusNetworkFloor(index)
              return
            }
            // First the floor itself; its units and cards are one more click away.
            useProjectStore.getState().viewFloor(floor.id)
          }}
        >
          <boxGeometry args={[TOWER_WIDTH + 1, pickH, TOWER_DEPTH + 1]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          {outline && <Edges threshold={15} color={outline} lineWidth={selected ? 2.4 : 1.6} transparent opacity={0.95} />}
        </mesh>
      )}

      {selected && !playing && !open && (
        <Html position={[-HALF_W - 1, h / 2, FRONT_FACE + 1]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`floor-tag${floor.zone === 'roof' ? ' floor-tag--roof' : ''}`}>
            <span className="floor-tag__code">{floor.code}</span>
            <span className="floor-tag__name">{floor.name}</span>
            <span className="floor-tag__meta">
              {STATUS_LABEL[floor.status]} · {ZONES[floor.zone].label}
            </span>
          </div>
        </Html>
      )}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Lift cars and doors                                                  */
/* ------------------------------------------------------------------ */

const DOORS = liftStates.flatMap((lift) => lift.def.stops.flatMap((stop) => [-1, 1].map((leaf) => ({ lift, stop, leaf }))))

function Lifts({ raiseFrom }: { raiseFrom: number | null }) {
  const doors = useRef<THREE.InstancedMesh>(null)
  const cabs = useRef<Array<THREE.Group | null>>([])
  const cabins = useMemo(
    () =>
      LIFTS.map((lift) => {
        const s = lift.shaft
        const b = new Builder()
        const x0 = wx(s.x0) + 0.04
        const x1 = wx(s.x1) - 0.04
        const z0 = wz(s.z0) + 0.04
        const z1 = wz(s.z1) - 0.04
        const wall = lift.shop ? 'glass' : 'wood'
        b.box(x0, x1, -0.08, 0, z0, z1, 'floorWood')
        b.box(x0, x1, 2.5, 2.58, z0, z1, 'dark')
        b.box(x0 + 0.25, x1 - 0.25, 2.47, 2.5, z0 + 0.25, z1 - 0.25, 'glow')
        if (lift.door !== '+x') b.box(x1 - 0.04, x1, 0, 2.5, z0, z1, wall)
        if (lift.door !== '-x') b.box(x0, x0 + 0.04, 0, 2.5, z0, z1, wall)
        b.box(x0, x1, 0, 2.5, z0, z0 + 0.04, wall)
        if (lift.door !== '+z') b.box(x0, x1, 0, 2.5, z1 - 0.04, z1, wall)
        // Handrail and a panel of buttons
        b.box(x0 + 0.1, x1 - 0.1, 0.95, 0.99, z0 + 0.06, z0 + 0.1, 'bronze')
        const px = lift.door === '+x' ? x0 + 0.06 : x1 - 0.1
        b.box(px, px + 0.03, 1.0, 1.6, z1 - 0.55, z1 - 0.3, 'bronze')
        return b.build()
      }),
    [],
  )
  const m = useMemo(() => new THREE.Matrix4(), [])
  useFrame(() => {
    liftStates.forEach((lift, i) => {
      const cab = cabs.current[i]
      if (cab) cab.position.y = lift.y + (raiseFrom !== null && lift.level > raiseFrom ? OPEN_GAP : 0)
    })
    const mesh = doors.current
    if (!mesh) return
    DOORS.forEach(({ lift, stop, leaf }, i) => {
      const s = lift.def.shaft
      const open = lift.target === null || lift.door > 0 ? (lift.level === stop ? lift.door : 0) : 0
      const y = STACK[stop].y + 1.1 + (raiseFrom !== null && stop > raiseFrom ? OPEN_GAP : 0)
      const w = lift.def.door === '+z' ? 1.8 * FT : 1.7 * FT
      const slide = leaf * (w / 2 + open * w * 0.94)
      if (lift.def.door === '+z') m.makeScale(w, 2.2, 0.05).setPosition(wx((s.x0 + s.x1) / 2) + slide, y, wz(s.z1) + 0.05)
      else m.makeScale(0.05, 2.2, w).setPosition(wx(lift.def.door === '+x' ? s.x1 : s.x0) + (lift.def.door === '+x' ? 0.05 : -0.05), y, wz((s.z0 + s.z1) / 2) + slide)
      mesh.setMatrixAt(i, m)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <group>
      {cabins.map((items, i) => (
        <group
          key={LIFTS[i].id}
          ref={(node) => {
            cabs.current[i] = node
          }}
        >
          <Merged items={items} shadows={false} />
        </group>
      ))}
      <instancedMesh ref={doors} args={[undefined, undefined, DOORS.length]} frustumCulled={false} raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#b9bdc0" roughness={0.28} metalness={0.85} />
      </instancedMesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */

export function Tower() {
  const xray = useProjectStore((state) => state.xray)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const playing = useProjectStore((state) => state.driveMode)
  const hud = useDriveHud()
  const openIndex = xray !== 'off' && !playing ? STACK.findIndex((item) => item.floor.id === selectedFloorId) : -1
  const opened = openIndex >= 0 ? openIndex : null

  // Furniture is drawn where somebody can see it: behind the shop glass on the
  // boulevard, on the opened floor, and round the person walking or driving.
  const here = playing ? STACK.findIndex((item) => item.floor.id === hud.levelId) : -1
  const cctv = useCctv((state) => state.on)
  const ghost = useCctv((state) => state.on && state.view !== 'cameras') && !playing
  const netIndex = useCctv((state) => (state.view === 'tour' ? (STEPS[state.step].index ?? null) : state.view === 'network' ? state.floor : null))
  const lookIndex = useCctv((state) => (state.on && state.looking ? (cameraById(state.id)?.index ?? null) : null))
  // The self-moving view looks at one floor's rooms, and at the terrace from above.
  const showIndex = useShow((state) => state.index)
  const showing = useShow((state) => state.leg !== null)
  const terrace = showing || (playing && hud.mode === 'fly')
  const insideSet = useMemo(() => {
    const set = new Set<number>([0, STREET_INDEX, STREET_INDEX + 1])
    if (opened !== null) set.add(opened)
    if (lookIndex !== null) set.add(lookIndex)
    if (showIndex !== null) set.add(showIndex)
    if (here >= 0) for (const i of [here - 1, here, here + 1]) if (i >= 0 && i < STACK.length) set.add(i)
    return set
  }, [opened, here, lookIndex, showIndex])

  // Building all 24 levels at once would freeze the page; feed them in.
  const [ready, setReady] = useState(5)
  useEffect(() => {
    if (ready >= STACK.length) return undefined
    const id = window.setTimeout(() => setReady((n) => Math.min(STACK.length, n + 4)), 0)
    return () => window.clearTimeout(id)
  }, [ready])

  // Cars on the visitor's floor and the ones either side are drawn in full detail.
  const close = opened ?? (playing ? Math.max(here, STREET_INDEX) : (showIndex ?? lookIndex))
  const parked = useMemo(() => {
    const sets = new Map<string, { name: CarName; near: boolean; cars: ParkedCar[] }>()
    for (const item of STACK) {
      const lift = opened !== null && item.index > opened ? OPEN_GAP : 0
      const near = close !== null && Math.abs(item.index - close) <= (opened !== null ? 0 : 1)
      for (const car of levelParts(item.index).cars) {
        const { name, color } = carFor(car.tone, car.suv)
        const key = `${name}-${near}`
        if (!sets.has(key)) sets.set(key, { name, near, cars: [] })
        sets.get(key)!.cars.push({ name, color, x: wx(car.fx), y: item.y + lift + 0.02, z: wz(car.fz), heading: car.heading })
      }
    }
    return [...sets]
  }, [opened, close])

  materials()
  return (
    <group>
      {STACK.slice(0, ready).map((item) => (
        <LevelModel
          key={item.floor.id}
          item={item}
          open={item.index === opened}
          shown={item.index === showIndex || (terrace && item.index === ROOF_INDEX)}
          inside={insideSet.has(item.index)}
          ghost={!ghost ? 'off' : netIndex === item.index ? 'strong' : netIndex === null ? 'faint' : 'dim'}
          here={item.index === here}
          near={here >= 0 && Math.abs(item.index - here) <= 1}
          raise={opened !== null && item.index > opened ? OPEN_GAP : 0}
        />
      ))}
      {!ghost && parked.map(([key, set]) => <ParkedCars key={key} name={set.name} near={set.near} cars={set.cars} />)}
      {!ghost && <Lifts raiseFrom={opened} />}
      {!ghost && opened !== 9 && ready > 9 && <FacadePine raise={opened !== null && opened < 9 ? OPEN_GAP : 0} />}
      {!ghost && ready >= STACK.length && <Helicopter raise={opened !== null && opened < ROOF_INDEX ? OPEN_GAP : 0} />}
      {opened === null && !ghost && <RampSigns />}
      {!ghost && opened !== 3 && opened !== 4 && <FacadeLogo raise={opened !== null && opened < 3 ? OPEN_GAP : 0} />}
      {ghost && <Network />}
      {cctv && !ghost && !playing && <Cctv opened={opened} gap={OPEN_GAP} />}
      {!ghost && <CrownSign raised={opened !== null && opened < 22} />}
    </group>
  )
}

/** The shaped pine in the middle slot of the facade, standing in its planter on L10. */
function FacadePine({ raise }: { raise: number }) {
  const shape = useMemo(cloudPine, [])
  const lib = treeMaterials()
  return (
    <group position={[wx(47), STACK[9].y - 2.3 + raise, wz(248)]}>
      <mesh geometry={shape.wood} material={lib.bark} castShadow raycast={() => null} />
      <mesh geometry={shape.leaves} material={lib.leaf.needles} castShadow raycast={() => null} />
    </group>
  )
}

/** A small lit board over the mouth of each ramp, saying which way it runs. */
function RampSigns() {
  const boards = useMemo(
    () =>
      Object.values(ENTRY_RAMPS).map((ramp) => {
        const el = document.createElement('canvas')
        el.width = 512
        el.height = 128
        const ctx = el.getContext('2d')
        if (ctx) {
          ctx.fillStyle = '#17191b'
          ctx.fillRect(0, 0, 512, 128)
          ctx.fillStyle = '#f6e3b8'
          ctx.font = '700 72px Arial, sans-serif'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(ENTRY_FLOW.in === ramp.id ? 'IN' : 'OUT', 256, 68)
        }
        const map = new THREE.CanvasTexture(el)
        map.colorSpace = THREE.SRGBColorSpace
        return { id: ramp.id, map, x: entryRun(ramp.id, true)[0].x }
      }),
    [],
  )
  const y = STACK[STREET_INDEX].y + STACK[STREET_INDEX].h - 1.05
  return (
    <>
      {boards.map(({ id, map, x }) => (
        <mesh key={id} position={[x, y, FRONT_FACE + 0.3]} raycast={() => null}>
          <planeGeometry args={[1.8, 0.45]} />
          <meshBasicMaterial map={map} toneMapped={false} />
        </mesh>
      ))}
    </>
  )
}

function CrownSign({ raised }: { raised: boolean }) {
  const texture = useMemo(() => {
    const el = document.createElement('canvas')
    el.width = 1024
    el.height = 128
    const ctx = el.getContext('2d')
    if (ctx) {
      ctx.fillStyle = '#f6e3b8'
      ctx.font = '600 84px Georgia, serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.letterSpacing = '14px'
      ctx.fillText('SERENE HEIGHTS', 512, 68)
    }
    const t = new THREE.CanvasTexture(el)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [])
  const y = STACK[ROOF_INDEX].y + (raised ? OPEN_GAP : 0)
  return (
    <>
      <mesh position={[0, y + 1.4, FRONT_FACE + 6 * FT + 0.04]} raycast={() => null}>
        <planeGeometry args={[14, 1.75]} />
        <meshBasicMaterial map={texture} transparent toneMapped={false} />
      </mesh>
    </>
  )
}
