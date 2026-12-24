import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import { CONTROL_ROOM, RISER, camerasOf, useCameras, useCctv } from '../lib/cctv'
import { FIBRE, useNetwork, type Net, SERVICES, SERVICE_IDS, STEPS, type P3, type Run, type Service } from '../lib/network'
import { FRONT_FACE, HALF_W, REAR_FACE, STACK } from '../lib/towerLayout'

/**
 * The network inside the see-through tower: every cable from its device to the
 * cabinet on its floor, the fibre down to the control room, and dots that move
 * the way the data does. Laid out in `network.ts`.
 */

/** Which services and which level the current view picks out. */
function useFocus(): { shown: Service[]; index: number | null; room: boolean } {
  const { view, step, floor, off } = useCctv()
  return useMemo(() => {
    if (view === 'tour') {
      const s = STEPS[step]
      return { shown: s.services, index: s.index ?? null, room: Boolean(s.room) }
    }
    return { shown: SERVICE_IDS.filter((id) => !off.includes(id)), index: floor, room: view === 'room' }
  }, [view, step, floor, off])
}

interface Trail {
  run: Run
  points: P3[]
  /** Distance along the trail at each point. */
  at: number[]
  length: number
}

const SPEED = 8
const GAP = 26
interface Dot {
  trail: Trail
  start: number
}
const dotCache = new WeakMap<Net, Dot[]>()
/** Each cable carried on down the fibre to the control room, for the dots. */
function dotsOf(net: Net): Dot[] {
  const hit = dotCache.get(net)
  if (hit) return hit
  const made = net.runs.flatMap((run, t) => {
    const points: P3[] = [...run.points, [RISER.x, CONTROL_ROOM.y, RISER.z], [CONTROL_ROOM.x, CONTROL_ROOM.y, CONTROL_ROOM.z]]
    // Shops and homes mostly receive, so their dots travel outwards.
    if (run.service === 'data') points.reverse()
    const at = [0]
    for (let i = 1; i < points.length; i += 1) at.push(at[i - 1] + Math.hypot(...points[i].map((v, k) => v - points[i - 1][k])))
    const trail: Trail = { run, points, at, length: at[at.length - 1] }
    return Array.from({ length: Math.max(1, Math.round(trail.length / GAP)) }, (_, k) => ({ trail, start: k * GAP + ((t * 7.3) % GAP) }))
  })
  dotCache.set(net, made)
  return made
}

function Dots({ shown, index, room }: { shown: Service[]; index: number | null; room: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const clock = useRef(0)
  const all = dotsOf(useNetwork())
  const live = useMemo(() => all.filter((d) => shown.includes(d.trail.run.service) && (index === null || d.trail.run.index === index)), [all, shown, index])
  const m = useMemo(() => new THREE.Matrix4(), [])
  const p = useMemo(() => new THREE.Vector3(), [])
  useLayoutEffect(() => {
    const c = new THREE.Color()
    live.forEach((d, i) => ref.current?.setColorAt(i, c.set(SERVICES[d.trail.run.service].color)))
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true
  }, [live])
  useFrame(({ camera }, dt) => {
    const mesh = ref.current
    if (!mesh) return
    clock.current += Math.min(dt, 0.1) * SPEED
    live.forEach((d, i) => {
      const s = (d.start + clock.current) % d.trail.length
      let k = 1
      while (k < d.trail.at.length - 1 && d.trail.at[k] < s) k += 1
      const a = d.trail.points[k - 1]
      const b = d.trail.points[k]
      const t = (s - d.trail.at[k - 1]) / (d.trail.at[k] - d.trail.at[k - 1] || 1)
      p.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)
      // About the same size on screen from the street and from inside a room
      const r = Math.max(0.035, Math.min(0.55, camera.position.distanceTo(p) * (room ? 0.0035 : 0.0036)))
      mesh.setMatrixAt(i, m.makeScale(r, r, r).setPosition(p))
    })
    mesh.count = live.length
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh key={all.length} ref={ref} args={[undefined, undefined, all.length]} frustumCulled={false} renderOrder={9} raycast={() => null}>
      <sphereGeometry args={[1, 10, 8]} />
      <meshBasicMaterial toneMapped={false} fog={false} />
    </instancedMesh>
  )
}

/** Pairs of points, one pair per straight piece, shared pieces drawn once. */
function pieces(runs: Run[]): P3[] {
  const seen = new Set<string>()
  const out: P3[] = []
  for (const run of runs) {
    for (let i = 1; i < run.points.length; i += 1) {
      const key = [run.points[i - 1], run.points[i]].map((q) => q.map((v) => v.toFixed(2)).join()).sort().join('|')
      if (seen.has(key)) continue
      seen.add(key)
      out.push(run.points[i - 1], run.points[i])
    }
  }
  return out
}

function Cables({ service, index }: { service: Service; index: number | null }) {
  const { color } = SERVICES[service]
  const net = useNetwork()
  const [near, rest] = useMemo(() => {
    const mine = net.runs.filter((run) => run.service === service)
    return [pieces(mine.filter((run) => index === null || run.index === index)), index === null ? [] : pieces(mine.filter((run) => run.index !== index))]
  }, [net, service, index])
  return (
    <>
      {near.length > 0 && <Line key={`n${near.length}-${index}`} segments points={near} color={color} lineWidth={index === null ? 1.7 : 3} transparent opacity={index === null ? 0.9 : 1} depthWrite={false} toneMapped={false} fog={false} renderOrder={7} raycast={() => null} />}
      {rest.length > 0 && <Line key={`r${rest.length}-${index}`} segments points={rest} color={color} lineWidth={0.8} transparent opacity={0.16} depthWrite={false} toneMapped={false} fog={false} renderOrder={6} raycast={() => null} />}
    </>
  )
}

/** Cameras, sockets, access points, card readers and the floor cabinets. */
function Devices({ shown, index }: { shown: Service[]; index: number | null }) {
  const on = (service: Service, i: number) => shown.includes(service) && (index === null || index === i)
  const sockets = useNetwork().devices.filter((d) => on(d.service, d.index))
  const cams = useCameras().filter((c) => on('cctv', c.index))
  return (
    <group>
      <Many
        items={cams.map((c) => ({ at: [c.x, c.y, c.z], dir: c.dir }))}
        color="#f8fafc"
        geometry={useMemo(() => new THREE.BoxGeometry(0.36, 0.3, 0.85), [])}
      />
      <Many items={cams.map((c) => ({ at: [c.x + c.dir[0] * 0.45, c.y + c.dir[1] * 0.45, c.z + c.dir[2] * 0.45], dir: c.dir }))} color="#0f172a" geometry={useMemo(() => new THREE.CylinderGeometry(0.13, 0.13, 0.12, 14).rotateX(Math.PI / 2), [])} />
      <Many items={sockets.filter((d) => d.kind === 'socket').map((d) => ({ at: d.at }))} color="#a78bfa" geometry={useMemo(() => new THREE.BoxGeometry(0.55, 0.4, 0.18), [])} />
      <Many items={sockets.filter((d) => d.kind === 'ap').map((d) => ({ at: d.at }))} color="#ecfdf5" geometry={useMemo(() => new THREE.CylinderGeometry(0.42, 0.36, 0.12, 24), [])} />
      <Many items={sockets.filter((d) => d.kind === 'reader').map((d) => ({ at: d.at }))} color="#f87171" geometry={useMemo(() => new THREE.BoxGeometry(0.16, 0.3, 0.2), [])} />
      <Many
        items={STACK.filter((s) => index === null || s.index === index).map((s) => ({ at: [RISER.x, s.y + 1.05, RISER.z] }))}
        color="#1e293b"
        geometry={useMemo(() => new THREE.BoxGeometry(0.75, 2, 0.75), [])}
      />
    </group>
  )
}

function Many({ items, geometry, color }: { items: Array<{ at: number[]; dir?: number[] }>; geometry: THREE.BufferGeometry; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const z = new THREE.Vector3(0, 0, 1)
    items.forEach((it, i) => {
      if (it.dir) q.setFromUnitVectors(z, new THREE.Vector3(...it.dir))
      ref.current?.setMatrixAt(i, m.compose(new THREE.Vector3(...it.at), q, new THREE.Vector3(1, 1, 1)))
    })
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  return items.length === 0 ? null : (
    <instancedMesh key={items.length} ref={ref} args={[geometry, undefined, items.length]} frustumCulled={false} raycast={() => null}>
      <meshStandardMaterial color={color} roughness={0.5} metalness={0.15} emissive={color} emissiveIntensity={0.18} />
    </instancedMesh>
  )
}

/* ------------------------------------------------------------------ */
/* The control room                                                     */
/* ------------------------------------------------------------------ */

function canvas(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')
  if (ctx) draw(ctx)
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** A wall of camera pictures, drawn as simple views of the kind each camera has. */
function drawScreens(ctx: CanvasRenderingContext2D, cols: number, rows: number, first: number) {
  const cameras = camerasOf(useCctv.getState().edits)
  const { width, height } = ctx.canvas
  const w = width / cols
  const h = height / rows
  ctx.fillStyle = '#05080d'
  ctx.fillRect(0, 0, width, height)
  for (let i = 0; i < cols * rows; i += 1) {
    const cam = cameras[(first + i * 7) % cameras.length]
    ctx.save()
    ctx.translate((i % cols) * w + 3, Math.floor(i / cols) * h + 3)
    ctx.beginPath()
    ctx.rect(0, 0, w - 6, h - 6)
    ctx.clip()
    const outside = cam.place !== 'inside'
    const sky = ctx.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, outside ? '#9fb7c6' : '#59636b')
    sky.addColorStop(1, outside ? '#5e6a6c' : '#20272c')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, w, h)
    // Floor or road running to a vanishing point
    ctx.fillStyle = outside ? '#3d4346' : '#7b7264'
    ctx.beginPath()
    ctx.moveTo(w * 0.42, h * 0.4)
    ctx.lineTo(w * 0.58, h * 0.4)
    ctx.lineTo(w * 1.1, h)
    ctx.lineTo(-w * 0.1, h)
    ctx.fill()
    ctx.fillStyle = outside ? '#4c6b3c' : '#c8b48a'
    for (const s of [0.12, 0.26, 0.74, 0.88]) ctx.fillRect(w * s - 5, h * (0.32 + Math.abs(s - 0.5) * 0.2), 11, h * (0.18 + Math.abs(s - 0.5) * 0.5))
    if (i % 3 === 0) {
      ctx.fillStyle = '#d9dde0'
      ctx.fillRect(w * 0.44, h * 0.6, w * 0.18, h * 0.13)
      ctx.fillStyle = '#1a1e22'
      ctx.fillRect(w * 0.47, h * 0.57, w * 0.12, h * 0.06)
    }
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(0, 0, w, 17)
    ctx.fillStyle = '#e8f3f8'
    ctx.font = '600 12px Arial, sans-serif'
    ctx.fillText(cam.id, 6, 13)
    ctx.restore()
  }
}

/** The face of the rack: patch panels, switches with port lights, recorders. */
function drawRack(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#0b0f14'
  ctx.fillRect(0, 0, 320, 900)
  const row = (y: number, h: number, body: string, name: string, lights: string[], ports: number) => {
    ctx.fillStyle = body
    ctx.fillRect(14, y, 292, h - 6)
    ctx.fillStyle = '#dbe5ec'
    ctx.font = '700 13px Arial, sans-serif'
    ctx.fillText(name, 22, y + 16)
    for (let i = 0; i < ports; i += 1) {
      const x = 22 + (i % 24) * 11.6
      const py = y + 24 + Math.floor(i / 24) * 14
      ctx.fillStyle = '#05070a'
      ctx.fillRect(x, py, 9, 9)
      ctx.fillStyle = lights[i % lights.length]
      ctx.fillRect(x + 1, py - 4, 4, 3)
    }
  }
  row(18, 62, '#334155', 'ODF-01  FIBRE', ['#fbbf24'], 24)
  row(84, 62, '#7f1d1d', 'FW-01  FIREWALL', ['#fbbf24', '#34d399'], 8)
  row(150, 74, '#1e3a5f', 'SW-CORE-01', ['#a78bfa', '#34d399'], 48)
  row(228, 74, '#1e3a5f', 'SW-POE-01', ['#38bdf8', '#34d399'], 48)
  for (const [i, y] of [306, 388].entries()) {
    row(y, 78, '#1f2937', `NVR-0${i + 1}  RECORDER`, [], 0)
    for (let d = 0; d < 8; d += 1) {
      ctx.fillStyle = '#0a0e13'
      ctx.fillRect(22 + d * 35, y + 26, 31, 38)
      ctx.fillStyle = '#38bdf8'
      ctx.fillRect(25 + d * 35, y + 30, 5, 5)
    }
  }
  row(470, 62, '#334155', 'PBX-01  PHONES', ['#34d399'], 24)
  row(536, 62, '#334155', 'ACS-01  DOORS', ['#f87171'], 16)
  row(602, 40, '#0f172a', '', [], 0)
  row(650, 110, '#111827', 'UPS-01', [], 0)
  row(764, 110, '#111827', 'UPS-02', [], 0)
  for (const y of [700, 814]) {
    ctx.fillStyle = '#34d399'
    ctx.fillRect(210, y, 70, 22)
  }
}

function Room({ open }: { open: boolean }) {
  const art = useMemo(
    () => ({
      wall: canvas(1024, 576, (ctx) => drawScreens(ctx, 5, 4, 3)),
      wall2: canvas(1024, 576, (ctx) => drawScreens(ctx, 5, 4, 60)),
      desk: canvas(640, 360, (ctx) => drawScreens(ctx, 3, 2, 21)),
      rack: canvas(320, 900, drawRack),
    }),
    [],
  )
  const y = STACK[0].y
  // Rack at the foot of the riser; video wall behind the desk
  return (
    <group position={[CONTROL_ROOM.x, y, CONTROL_ROOM.z]}>
      <Slab at={[2.4, 0.02, -0.2]} size={[7, 0.04, 5.4]} color="#cbd5db" />
      <Slab at={[2.4, 1.3, -2.9]} size={[7, 2.6, 0.1]} color="#e5e7eb" />
      <Slab at={[-1.1, 1.3, -0.2]} size={[0.1, 2.6, 5.4]} color="#e5e7eb" />
      <mesh position={[5.9, 1.1, -0.2]} raycast={() => null}>
        <boxGeometry args={[0.06, 2.2, 5.4]} />
        <meshStandardMaterial color="#bfe3f2" transparent opacity={0.22} depthWrite={false} />
      </mesh>
      {/* Rack */}
      <Slab at={[-0.3, 1.05, -2]} size={[0.8, 2.1, 1]} color="#111418" />
      <mesh position={[-0.3, 1.05, -1.49]} raycast={() => null}>
        <planeGeometry args={[0.72, 2]} />
        <meshBasicMaterial map={art.rack} toneMapped={false} />
      </mesh>
      {/* Video wall */}
      {[1.9, 4.2].map((x, i) => (
        <group key={x} position={[x, 1.72, -2.8]}>
          <Slab at={[0, 0, 0]} size={[2.24, 1.3, 0.08]} color="#0b0f14" />
          <mesh position={[0, 0, 0.05]} raycast={() => null}>
            <planeGeometry args={[2.16, 1.22]} />
            <meshBasicMaterial map={i ? art.wall2 : art.wall} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Desk, monitors, chairs */}
      <Slab at={[3.05, 0.74, -0.9]} size={[3.6, 0.06, 0.85]} color="#f1f5f9" />
      <Slab at={[1.35, 0.36, -0.9]} size={[0.06, 0.72, 0.8]} color="#475569" />
      <Slab at={[4.75, 0.36, -0.9]} size={[0.06, 0.72, 0.8]} color="#475569" />
      {[1.95, 2.75, 3.6, 4.4].map((x, i) => (
        <group key={x} position={[x, 1.06, -1.05]} rotation={[-0.06, (3.15 - x) * -0.12, 0]}>
          <Slab at={[0, 0, 0]} size={[0.72, 0.43, 0.04]} color="#0b0f14" />
          <mesh position={[0, 0, 0.025]} raycast={() => null}>
            <planeGeometry args={[0.68, 0.39]} />
            <meshBasicMaterial map={i % 2 ? art.wall2 : art.desk} toneMapped={false} />
          </mesh>
          <Slab at={[0, -0.27, -0.02]} size={[0.06, 0.14, 0.06]} color="#1f2937" />
        </group>
      ))}
      {[2.35, 4].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <Slab at={[0, 0.5, 0]} size={[0.52, 0.09, 0.5]} color="#1e293b" />
          <Slab at={[0, 0.88, 0.25]} size={[0.5, 0.64, 0.07]} color="#1e293b" />
          <Slab at={[0, 0.25, 0]} size={[0.07, 0.44, 0.07]} color="#64748b" />
          <Slab at={[0, 0.05, 0]} size={[0.5, 0.05, 0.5]} color="#334155" />
        </group>
      ))}
      <pointLight position={[2.4, 2.5, 0.4]} intensity={open ? 14 : 0} distance={9} color="#eef6ff" />
      <Html position={[2.4, open ? 2.95 : 4, open ? -2.8 : 0]} center zIndexRange={[4, 0]}>
        <div className="xray-tag xray-tag--plain is-active">
          <strong>Control room</strong>
          <span>all cables end here · position assumed</span>
        </div>
      </Html>
    </group>
  )
}

function Slab({ at, size, color }: { at: P3; size: P3; color: string }) {
  return (
    <mesh position={at} raycast={() => null}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.6} metalness={0.1} />
    </mesh>
  )
}

/** Pale ground under the roads, open where the lower ground is. */
function Ground() {
  const shape = useMemo(() => {
    const s = new THREE.Shape([[-1700, -1700], [1700, -1700], [1700, 1700], [-1700, 1700]].map(([x, y]) => new THREE.Vector2(x, y)))
    const x = HALF_W + 0.25
    s.holes.push(new THREE.Path([[-x, -FRONT_FACE], [-x, -REAR_FACE], [x, -REAR_FACE], [x, -FRONT_FACE]].map(([a, b]) => new THREE.Vector2(a, b))))
    return new THREE.ShapeGeometry(s)
  }, [])
  return (
    <mesh geometry={shape} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.082, 0]} raycast={() => null}>
      <meshStandardMaterial color="#e3e8ea" roughness={1} />
    </mesh>
  )
}

export function Network() {
  const { shown, index, room } = useFocus()
  return (
    <group>
      <Ground />
      {!room && shown.map((service) => <Cables key={service} service={service} index={index} />)}
      <Line points={FIBRE} color="#ffffff" lineWidth={5} transparent opacity={0.9} depthWrite={false} toneMapped={false} fog={false} renderOrder={6} raycast={() => null} />
      <Line points={FIBRE} color="#0ea5e9" lineWidth={2.2} transparent depthWrite={false} toneMapped={false} fog={false} renderOrder={7} raycast={() => null} />
      <Dots shown={shown} index={index} room={room} />
      {!room && <Devices shown={shown} index={index} />}
      <Room open={room} />
      {index !== null && (
        <Html position={[RISER.x, STACK[index].y + 3.4, RISER.z]} center zIndexRange={[5, 0]}>
          <div className="xray-tag is-active">
            <strong>{STACK[index].floor.code}</strong>
            <span>floor cabinet</span>
          </div>
        </Html>
      )}
    </group>
  )
}
