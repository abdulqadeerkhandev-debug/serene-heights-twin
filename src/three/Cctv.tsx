import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Html, Line } from '@react-three/drei'
import * as THREE from 'three'
import { CONTROL_ROOM, RISER, cablesOf, cameraById, planOf, useCameras, useCctv, type Camera } from '../lib/cctv'
import { BLIND, CELL, LEVELS, analyse, gridOf, hfov, reachAt, vfov, type Area } from '../lib/cameraPlan'
import { useDaylight } from '../lib/daylight'
import { usePieces } from './Furniture'
import { STACK, wx, wz } from '../lib/towerLayout'
import { useProjectStore } from '../store/useProjectStore'

/** The security layer: cameras, what each one covers, and the cable runs. */

const COLORS: Record<Camera['place'], string> = { outside: '#ffcf6b', inside: '#6cc7ff', street: '#7dffb0' }
const FORWARD = new THREE.Vector3(0, 0, 1)

function bodyGeometry(): THREE.BufferGeometry {
  // Housing, hood and lens in one, pointing along +z
  const parts = [
    new THREE.BoxGeometry(0.34, 0.3, 0.8),
    new THREE.BoxGeometry(0.42, 0.05, 1).translate(0, 0.18, 0.08),
    new THREE.CylinderGeometry(0.12, 0.12, 0.12, 14).rotateX(Math.PI / 2).translate(0, 0, 0.44),
  ]
  const pos: number[] = []
  const nor: number[] = []
  for (const g of parts) {
    const flat = g.toNonIndexed()
    pos.push(...flat.getAttribute('position').array)
    nor.push(...flat.getAttribute('normal').array)
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  return out
}

/** The four-sided cone a lens really takes in, as far as people can be made out. */
function Coverage({ camera, y, strong }: { camera: Camera; y: number; strong: boolean }) {
  const { spec } = camera
  const turn = useMemo(() => {
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(...camera.dir), new THREE.Vector3(), new THREE.Vector3(0, 1, 0))
    return new THREE.Quaternion().setFromRotationMatrix(m)
  }, [camera])
  const cone = useMemo(() => {
    const reach = Math.min(spec.kind === 'fisheye' ? 6 : 22, reachAt(spec, 62.5))
    const w = Math.tan(Math.min(1.25, hfov(spec) / 2)) * reach
    const h = Math.tan(Math.min(1.25, vfov(spec) / 2)) * reach
    const [a, b, c, d] = [[-w, -h, reach], [w, -h, reach], [w, h, reach], [-w, h, reach]]
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([[a, b], [b, c], [c, d], [d, a]].flatMap(([p, q]) => [0, 0, 0, ...p, ...q]), 3))
    return g
  }, [spec])
  return (
    <mesh geometry={cone} position={[camera.x, y, camera.z]} quaternion={turn} renderOrder={6} raycast={() => null}>
      <meshBasicMaterial color={COLORS[camera.place]} transparent opacity={strong ? 0.2 : 0.05} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

/** The ground painted by how well it is watched; red is a blind spot. */
function Heat({ area, y }: { area: Area; y: number }) {
  const edits = useCctv((state) => state.edits)
  const night = useDaylight((state) => state.hour < 6 || state.hour > 18.5)
  const geometry = useMemo(() => {
    const grid = gridOf(area)
    const { best } = analyse(area, planOf(area, edits), night)
    const tones = [BLIND, ...[...LEVELS].reverse().map((l) => l.color)].map((c) => new THREE.Color(c))
    const pos: number[] = []
    const col: number[] = []
    for (let j = 0; j < grid.nz; j += 1) {
      for (let i = 0; i < grid.nx; i += 1) {
        const k = j * grid.nx + i
        if (!grid.watch[k]) continue
        const [x0, x1] = [wx(grid.x0 + i * CELL), wx(grid.x0 + (i + 1) * CELL)]
        const [z0, z1] = [wz(grid.z0 + j * CELL), wz(grid.z0 + (j + 1) * CELL)]
        pos.push(x0, 0, z0, x0, 0, z1, x1, 0, z1, x0, 0, z0, x1, 0, z1, x1, 0, z0)
        const c = tones[best[k]]
        for (let n = 0; n < 6; n += 1) col.push(c.r, c.g, c.b)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    return g
  }, [area, edits, night])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} position={[0, y, 0]} renderOrder={4} raycast={() => null}>
      <meshBasicMaterial vertexColors transparent opacity={0.42} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

export function Cctv({ opened, gap }: { opened: number | null; gap: number }) {
  const { wires, id, looking, heat } = useCctv()
  const cameras = useCameras()
  const scanned = usePieces()?.get('camera')
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const bodies = useRef<Array<THREE.InstancedMesh | null>>([])
  const dots = useRef<THREE.InstancedMesh>(null)
  const [over, setOver] = useState<string | null>(null)
  const plain = useMemo(() => [{ geometry: bodyGeometry(), material: new THREE.MeshStandardMaterial({ color: '#f4f4f1', roughness: 0.45, metalness: 0.2 }) as THREE.Material }], [])
  const layers = scanned?.layers ?? plain
  const size = scanned ? 1.9 : 1
  const raise = (index: number) => (opened !== null && index > opened ? gap : 0)
  const picked = cameraById(id)

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const v = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    const big = new THREE.Vector3(size, size, size)
    const c = new THREE.Color()
    cameras.forEach((cam, i) => {
      const y = cam.y + (opened !== null && cam.index > opened ? gap : 0)
      q.setFromUnitVectors(FORWARD, v.set(...cam.dir))
      m.compose(new THREE.Vector3(cam.x, y, cam.z), q, big)
      for (const mesh of bodies.current) mesh?.setMatrixAt(i, m)
      dots.current?.setMatrixAt(i, m.compose(new THREE.Vector3(cam.x, y, cam.z), q.identity(), one))
      dots.current?.setColorAt(i, c.set(COLORS[cam.place]))
    })
    for (const mesh of [...bodies.current, dots.current]) {
      if (!mesh) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [opened, gap, cameras, layers, size, looking])

  const cables = useMemo(
    () =>
      cablesOf(cameras).map((run) => {
        const up = opened !== null && run.index > opened ? gap : 0
        return { index: run.index, points: run.points.map(([x, y, z]): [number, number, number] => [x, y + up, z]) }
      }),
    [opened, gap, cameras],
  )
  const floorIndex = STACK.findIndex((item) => item.floor.id === selectedFloorId)
  const focus = picked?.index ?? floorIndex
  const roofY = STACK[STACK.length - 1].y + (opened !== null ? gap : 0) + 1
  const named = cameraById(over) ?? picked

  if (looking) return null
  return (
    <group>
      {layers.map((layer, i) => (
        <instancedMesh
          key={`${i}-${cameras.length}-${size}`}
          ref={(node) => {
            bodies.current[i] = node
          }}
          args={[layer.geometry, layer.material, cameras.length]}
          raycast={() => null}
        />
      ))}
      {heat && focus >= 0 && opened === focus && <Heat area={focus} y={STACK[focus].y + 0.06} />}
      {heat && focus < 0 && <Heat area="outside" y={0.16} />}
      {/* A halo big enough to see and to tap from across the road */}
      <instancedMesh
        key={cameras.length}
        ref={dots}
        args={[undefined, undefined, cameras.length]}
        renderOrder={7}
        onPointerMove={(event) => {
          event.stopPropagation()
          setOver(event.instanceId === undefined ? null : cameras[event.instanceId].id)
          document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          setOver(null)
          document.body.style.cursor = ''
        }}
        onClick={(event) => {
          if (event.delta > 6 || event.instanceId === undefined) return
          event.stopPropagation()
          useCctv.setState({ id: cameras[event.instanceId].id })
        }}
      >
        <sphereGeometry args={[0.6, 14, 10]} />
        <meshBasicMaterial transparent opacity={0.42} depthWrite={false} toneMapped={false} />
      </instancedMesh>

      {cameras.filter((cam) => cam.id === id || (focus >= 0 && cam.index === focus)).map((cam) => (
        <Coverage key={cam.id} camera={cam} y={cam.y + raise(cam.index)} strong={cam.id === id} />
      ))}

      {wires && (
        <group>
          {cables.map((run, i) => (
            <Line
              key={i}
              points={run.points}
              color={run.index === focus ? '#ffffff' : '#ff9d4d'}
              lineWidth={run.index === focus ? 2.6 : 1.3}
              transparent
              opacity={run.index === focus ? 1 : 0.55}
              depthTest={false}
              renderOrder={5}
              toneMapped={false}
              raycast={() => null}
            />
          ))}
          <Line
            points={[[RISER.x, roofY, RISER.z], [RISER.x, CONTROL_ROOM.y, RISER.z], [CONTROL_ROOM.x, CONTROL_ROOM.y, CONTROL_ROOM.z]]}
            color="#ff5d5d"
            lineWidth={3.2}
            depthTest={false}
            transparent
            renderOrder={5}
            toneMapped={false}
            raycast={() => null}
          />
          <Html position={[CONTROL_ROOM.x, CONTROL_ROOM.y, CONTROL_ROOM.z]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
            <div className="xray-tag xray-tag--plain is-active">
              <strong>Control room</strong>
              <span>assumed position · L01</span>
            </div>
          </Html>
        </group>
      )}

      {named && (
        <Html position={[named.x, named.y + raise(named.index) + 1.6, named.z]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}>
          <div className="xray-tag is-active">
            <strong>{named.id}</strong>
            <span>{named.name}</span>
          </div>
        </Html>
      )}
    </group>
  )
}
