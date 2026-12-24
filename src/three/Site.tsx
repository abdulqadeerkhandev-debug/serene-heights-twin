import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  BOUNDARY,
  FAR_CARRIAGE,
  FAR_SERVICE,
  FAR_VERGE,
  FAR_WALK,
  KERB_NEAR,
  MEDIAN,
  NEAR_CARRIAGE,
  NEAR_SERVICE,
  NEAR_VERGE,
  PALMS,
  PLOT,
  ROAD_EAST,
  ROAD_WEST,
  type Band,
} from '../lib/street'
import { ENTRY_FLOW, ENTRY_RAMPS, entryRun } from '../lib/entrance'
import { CITY_TREES } from '../lib/cityFill'
import { LAMP_POSTS, TREES } from '../lib/ground'
import { CUTS, JUNCTIONS, atJunction } from '../lib/landmarks'
import { FRONT_FACE, HALF_W, REAR_FACE } from '../lib/towerLayout'
import { useCctv } from '../lib/cctv'
import { onNight } from './dayNight'
import { Builder } from './kit'
import { Merged } from './Merged'

/**
 * The plot and the boulevard in front of it, drawn from `street.ts`: a level
 * forecourt, brick-paved passages down both sides, walls with wash lights, palms, a planted median and the
 * yellow-and-black kerbs that Main Boulevard has.
 */

function buildSite() {
  const b = new Builder()
  const [W, E] = [ROAD_WEST, ROAD_EAST]
  const strip = (band: Band, y0: number, y1: number, mat: Parameters<Builder['box']>[6]) => b.box(W, E, y0, y1, band.from, band.to, mat)
  // Runs of verge and footpath between the side roads, and of the far service
  // road either side of the underpass ramp.
  const between: Array<[number, number]> = []
  let from = W
  for (const j of JUNCTIONS) {
    between.push([from, j.from])
    from = j.to
  }
  between.push([from, E])
  const farService: Array<[number, number]> = [[W, CUTS.north.x0], [CUTS.north.x1, E]]

  // Brick passages either side of the tower and behind it
  for (const s of [-1, 1]) {
    const a = s < 0 ? -PLOT.halfWidth : HALF_W + 0.3
    const c = s < 0 ? -HALF_W - 0.3 : PLOT.halfWidth
    b.box(a, c, -0.1, 0.015, PLOT.back, KERB_NEAR, 'brick')
  }
  b.box(-HALF_W - 0.3, HALF_W + 0.3, -0.1, 0.015, PLOT.back, REAR_FACE - 0.3, 'brick')
  // Level forecourt up to the ramps and steps (`entrance.ts`)
  b.box(-HALF_W - 0.3, HALF_W + 0.3, -0.1, 0.015, FRONT_FACE + 0.3, KERB_NEAR, 'tile')

  // One-way arrows: round the passages, and in and out at the two ramps
  const arrow = (x: number, z: number, dx: number, dz: number) => {
    const p = (along: number, across: number): number[] => [x + dx * along - dz * across, 0.03, z + dz * along + dx * across]
    b.quad(p(-1.1, 0.09), p(0.2, 0.09), p(0.2, -0.09), p(-1.1, -0.09), 'paint', '#f0ead8')
    b.quad(p(0.2, 0.36), p(1.1, 0), p(1.1, 0), p(0.2, -0.36), 'paint', '#f0ead8')
  }
  const lane = (HALF_W + PLOT.halfWidth) / 2 + 0.2
  const way = ENTRY_FLOW.passageIn
  for (let z = 10; z > PLOT.back + 6; z -= 14) {
    arrow(way * lane, z, 0, -1)
    arrow(-way * lane, z, 0, 1)
  }
  for (const x of [-9, 0, 9]) arrow(x, (PLOT.back + REAR_FACE) / 2, -way, 0)
  for (const id of ['lg', 'g'] as const) {
    const foot = entryRun(ENTRY_RAMPS[id].id, true)[0]
    arrow(foot.x, foot.z + 2.6, 0, ENTRY_FLOW.in === id ? -1 : 1)
  }

  // Boundary walls with wash lights
  const w = BOUNDARY
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -w.x - w.thickness : w.x
    b.box(x0, x0 + w.thickness, 0, w.height, w.z0, w.z1, 'brick')
    b.box(x0 - 0.05, x0 + w.thickness + 0.05, w.height, w.height + 0.08, w.z0, w.z1, 'dark')
    for (let z = w.z0 + 3; z < w.z1; z += 7) {
      const inner = s < 0 ? x0 + w.thickness : x0 - 0.04
      b.box(inner, inner + 0.04, 1.3, 1.6, z, z + 0.12, 'glow')
    }
  }
  b.box(-w.x, w.x, 0, w.height, w.z0 - w.thickness, w.z0, 'brick')

  // Street section
  b.box(W, E, -0.08, 0.01, KERB_NEAR, NEAR_SERVICE.from, 'slab')
  strip(NEAR_SERVICE, -0.08, 0.005, 'asphalt')
  for (const [a, c] of between) b.box(a, c, -0.08, 0.1, NEAR_VERGE.from, NEAR_VERGE.to, 'green')
  for (const j of JUNCTIONS) b.box(j.from, j.to, -0.08, 0.005, NEAR_VERGE.from, NEAR_VERGE.to, 'asphalt')
  strip(NEAR_CARRIAGE, -0.08, 0.005, 'asphalt')
  strip(MEDIAN, -0.08, 0.14, 'green')
  strip(FAR_CARRIAGE, -0.08, 0.005, 'asphalt')
  strip(FAR_VERGE, -0.08, 0.1, 'green')
  for (const [a, c] of farService) b.box(a, c, -0.08, 0.005, FAR_SERVICE.from, FAR_SERVICE.to, 'asphalt')
  strip(FAR_WALK, -0.08, 0.1, 'slab')
  // Footpath outside the plot, dropped at the driveway
  for (const [a, c] of between) {
    const runs = a < 0 && c > 0 ? [[a, -PLOT.halfWidth - 0.5], [PLOT.halfWidth + 0.5, c]] : a >= 303 ? [[a, CUTS.south.x0], [CUTS.south.x1, c]] : [[a, c]]
    for (const [p, q] of runs) b.box(p, q, -0.08, 0.1, 21.6, KERB_NEAR, 'slab')
  }
  if (CUTS.south.x0 > 303) b.box(CUTS.south.x0, CUTS.south.x1, -0.08, 0.1, 21.9, KERB_NEAR, 'slab')
  // Mouths of the side roads: both arms of Ali Zaib Road, and Route 47 to CBD
  const mouth = (...p: number[][]) => b.quad(p[0], p[1], p[2], p[3], 'asphalt')
  mouth([138, 0.02, 24.4], [174, 0.02, 24.4], [171, 0.02, 6], [157, 0.02, 6])
  mouth([236, 0.02, 24.4], [264, 0.02, 24.4], [222, 0.02, 9.5], [213, 0.02, 17])
  mouth([286, 0.02, 24.4], [303, 0.02, 24.4], [298.5, 0.02, 4], [288, 0.02, 4])

  // Yellow-and-black kerbs
  for (const z of [NEAR_VERGE.from, NEAR_VERGE.to, MEDIAN.from, MEDIAN.to, FAR_VERGE.from, FAR_VERGE.to]) {
    for (let x = W, i = 0; x < E; x += 1.5, i += 1) if (z > NEAR_VERGE.to + 0.1 || !atJunction(x + 0.75)) b.box(x, x + 1.5, 0, 0.17, z - 0.11, z + 0.11, 'paint', i % 2 ? '#25262a' : '#e0b838')
  }
  // Lane dashes and edge lines
  for (const band of [NEAR_SERVICE, NEAR_CARRIAGE, FAR_CARRIAGE, FAR_SERVICE]) {
    const mid = (band.from + band.to) / 2
    for (const [a, c] of band === FAR_SERVICE ? farService : [[W, E]]) {
      for (let x = a + 2; x < c - 2.8; x += 7) b.box(x, x + 2.8, 0.006, 0.014, mid - 0.07, mid + 0.07, 'paint', '#ece8dc')
      for (const z of [band.from + 0.35, band.to - 0.35]) b.box(a, c, 0.006, 0.012, z - 0.05, z + 0.05, 'paint', '#d9d4c4')
    }
  }
  // Median hedge
  for (let x = W; x < E - 5; x += 5) b.box(x + 0.4, x + 4.4, 0.14, 0.62, 42.0, 42.8, 'green')

  // Lamp columns
  for (const l of LAMP_POSTS) {
    b.round('cyl', l.x - 0.08, l.x + 0.08, 0, 7.4, l.z - 0.08, l.z + 0.08, 'dark')
    const z0 = Math.min(l.z, l.z + l.arm * 2)
    b.box(l.x - 0.05, l.x + 0.05, 7.34, 7.44, z0, z0 + 2, 'dark')
    b.box(l.x - 0.14, l.x + 0.14, 7.26, 7.34, l.z + l.arm * 1.7 - 0.35, l.z + l.arm * 1.7 + 0.35, 'glow')
  }
  // Tree trunks
  for (const t of TREES) b.round('cyl', t.x - 0.13 * t.s, t.x + 0.13 * t.s, 0, 2.8 * t.s, t.z - 0.13 * t.s, t.z + 0.13 * t.s, 'paint', '#6a523b')
  for (const p of PALMS) b.round('cone', p.x - 0.24, p.x + 0.24, 0, 7.4 * p.s, p.z - 0.24, p.z + 0.24, 'paint', '#7a624a')
  return b.build()
}

function canopyGeometry(): THREE.BufferGeometry {
  // Overlapping lumps, pushed about a little so no two sides look the same.
  const pos: number[] = []
  for (const [x, y, z, r] of [[0, 3.6, 0, 1.6], [1.1, 3.1, 0.4, 1.1], [-1, 3.2, -0.5, 1.15], [0.2, 3.0, -1.1, 1.05], [-0.3, 3.05, 1.1, 1.1], [0.3, 4.5, 0.1, 1.05]]) {
    const g = new THREE.IcosahedronGeometry(r, 2)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i += 1) {
      const k = 1 + Math.sin(p.getX(i) * 9 + p.getY(i) * 7) * 0.06 + Math.cos(p.getZ(i) * 11) * 0.06
      pos.push(x + p.getX(i) * k, y + p.getY(i) * k * 0.86, z + p.getZ(i) * k)
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.computeVertexNormals()
  return out
}

function frondGeometry(): THREE.BufferGeometry {
  const pos: number[] = []
  const n = 15
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + (i % 2) * 0.2
    const rise = 0.9 - (i % 3) * 0.45
    const len = 2.7 + (i % 2) * 0.5
    const cx = Math.cos(a)
    const cz = Math.sin(a)
    const at = (t: number, side: number, drop: number): [number, number, number] => {
      const w = side * (0.34 * Math.sin(Math.PI * Math.min(1, t + 0.12)) + 0.02)
      return [cx * len * t - cz * w, rise * t * 1.3 - t * t * 2.1 + drop, cz * len * t + cx * w]
    }
    for (let s = 0; s < 5; s += 1) {
      const t0 = s / 5
      const t1 = (s + 1) / 5
      // Two leaves hinged on the rib
      for (const side of [-1, 1]) pos.push(...at(t0, 0, 0.05), ...at(t1, 0, 0.05), ...at(t1, side, -0.12), ...at(t0, 0, 0.05), ...at(t1, side, -0.12), ...at(t0, side, -0.12))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

function Scatter({ at, geometry, color, y = 0 }: { at: ReadonlyArray<{ x: number; z: number; s: number }>; geometry: THREE.BufferGeometry; color: string; y?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const c = new THREE.Color()
    at.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, y * p.s, p.z), q.setFromAxisAngle(up, p.x * 1.7), new THREE.Vector3(p.s, p.s, p.s))
      mesh.setMatrixAt(i, m)
      mesh.setColorAt(i, c.set(color).multiplyScalar(0.85 + 0.35 * Math.abs(Math.sin(p.x * 3.1 + p.z))))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [at, color, y])
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, at.length]} castShadow frustumCulled={false} raycast={() => null}>
      <meshStandardMaterial roughness={0.95} side={THREE.DoubleSide} />
    </instancedMesh>
  )
}

/** The pool of light each lamp column throws on the road after dark. */
function LampPools() {
  const ref = useRef<THREE.InstancedMesh>(null)
  const material = useMemo(() => {
    const el = document.createElement('canvas')
    el.width = 128
    el.height = 128
    const ctx = el.getContext('2d')
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
      g.addColorStop(0, 'rgba(255,214,150,0.85)')
      g.addColorStop(0.4, 'rgba(255,190,110,0.35)')
      g.addColorStop(1, 'rgba(255,180,100,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 128, 128)
    }
    return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(el), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  }, [])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
    LAMP_POSTS.forEach((l, i) => ref.current?.setMatrixAt(i, m.setPosition(l.x, 0.2, l.z + l.arm * 3)))
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  }, [])
  useEffect(
    () =>
      onNight((night) => {
        material.opacity = night * 0.95
        if (ref.current) ref.current.visible = night > 0.02
      }),
    [material],
  )
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, LAMP_POSTS.length]} material={material} frustumCulled={false} renderOrder={3} raycast={() => null}>
      <planeGeometry args={[24, 15]} />
    </instancedMesh>
  )
}

export function Site() {
  const plain = useCctv((state) => state.on && state.view !== 'cameras')
  const items = useMemo(buildSite, [])
  const canopy = useMemo(canopyGeometry, [])
  const frond = useMemo(frondGeometry, [])
  // Open ground, with the tower's footprint cut out so Level 01 can be seen.
  const ground = useMemo(() => {
    const shape = new THREE.Shape([new THREE.Vector2(-1700, -1700), new THREE.Vector2(1700, -1700), new THREE.Vector2(1700, 1700), new THREE.Vector2(-1700, 1700)])
    const x = HALF_W + 0.25
    shape.holes.push(new THREE.Path([new THREE.Vector2(-x, -FRONT_FACE), new THREE.Vector2(-x, -REAR_FACE + 0.3), new THREE.Vector2(x, -REAR_FACE + 0.3), new THREE.Vector2(x, -FRONT_FACE)]))
    // and the two open cuts of the CBD underpass
    for (const c of Object.values(CUTS)) {
      shape.holes.push(new THREE.Path([new THREE.Vector2(c.x0, -c.z0), new THREE.Vector2(c.x1, -c.z0), new THREE.Vector2(c.x1, -c.z1), new THREE.Vector2(c.x0, -c.z1)]))
    }
    return new THREE.ShapeGeometry(shape)
  }, [])
  return (
    <group>
      <mesh geometry={ground} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.09, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial color="#a39d8d" roughness={1} />
      </mesh>
      <Merged items={items} />
      <LampPools />
      <Scatter at={TREES} geometry={canopy} color="#557a42" />
      {!plain && <Scatter at={CITY_TREES} geometry={canopy} color="#4f7340" />}
      <Scatter at={PALMS} geometry={frond} color="#5e7f43" y={7.35} />
    </group>
  )
}
