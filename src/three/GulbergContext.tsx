import { useMemo } from 'react'
import * as THREE from 'three'
import { Html } from '@react-three/drei'
import {
  MAP_BUILDINGS,
  MAP_LANDMARKS,
  MAP_RINGS,
  MAP_ROADS,
  MAP_ROAD_LABELS,
  type MapBuilding,
} from '../data/gulbergMap'

/**
 * Real Gulberg massing.
 *
 * Every footprint in `src/data/gulbergMap.ts` is transcribed from OpenStreetMap
 * (© OpenStreetMap contributors, ODbL) and drawn here as an extruded prism at
 * the height recorded on OSM — or the published storey count for the towers on
 * the boulevard. Nothing in this file is invented: the point of the backdrop is
 * that a buyer standing on the plot recognises Pace, Hafeez Centre, Askari
 * Corporate Tower and the Liberty / Kalma Chowk ends of the boulevard.
 *
 * Geometry is merged into a handful of draw calls (facades, roofs, one ribbon
 * per road class) so the real city costs about the same as the old fake one.
 */

/* ------------------------------------------------------------------ */
/* Facade texture: a window grid that reads at any distance            */
/* ------------------------------------------------------------------ */

function makeFacadeTexture(): THREE.CanvasTexture {
  const size = 128
  const cell = 32
  const canvas = document.createElement('canvas')
  canvas.width = size * 2
  canvas.height = size * 2
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)
  const w = canvas.width
  const h = canvas.height

  ctx.fillStyle = '#1b323f'
  ctx.fillRect(0, 0, w, h)

  let seed = 7331
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const roll = random()
      // Night city: roughly a third of the windows are lit warm or cool.
      const color =
        roll > 0.78 ? '#ffd79c' : roll > 0.62 ? '#dceefb' : roll > 0.34 ? '#2c4a5b' : '#20394a'
      ctx.fillStyle = color
      ctx.fillRect(x + 7, y + 8, 18, 13)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
      ctx.fillRect(x + 7, y + 8, 18, 3)
    }
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.anisotropy = 4
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/* ------------------------------------------------------------------ */
/* Merged prism / ribbon builders                                      */
/* ------------------------------------------------------------------ */

interface MeshBuffers {
  position: number[]
  uv: number[]
}

const newBuffers = (): MeshBuffers => ({ position: [], uv: [] })

function finishGeometry(buffers: MeshBuffers): THREE.BufferGeometry | null {
  if (buffers.position.length === 0) return null
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(buffers.position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(buffers.uv, 2))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return geometry
}

function pushQuad(
  buffers: MeshBuffers,
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  d: [number, number, number],
  uvs: [[number, number], [number, number], [number, number], [number, number]],
) {
  const tris: Array<[number, number, number]> = [a, b, c, a, c, d]
  const triUvs = [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]]
  for (let i = 0; i < 6; i += 1) {
    const p = tris[i]
    buffers.position.push(p[0], p[1], p[2])
    buffers.uv.push(triUvs[i][0], triUvs[i][1])
  }
}

/** Extruded footprint: vertical facades plus a flat roof. */
function buildMassing(buildings: MapBuilding[]) {
  const sides = newBuffers()
  const roofs = newBuffers()

  for (const b of buildings) {
    const pts = b.pts
    const n = pts.length
    if (n < 3 || b.h < 4) continue

    const height = b.h

    // Facades, walking the perimeter so the texture is continuous.
    let run = 0
    for (let i = 0; i < n; i += 1) {
      const [x1, z1] = pts[i]
      const [x2, z2] = pts[(i + 1) % n]
      const len = Math.hypot(x2 - x1, z2 - z1)
      if (len < 0.6) continue
      const u0 = run / 7.4
      const u1 = (run + len) / 7.4
      run += len
      pushQuad(
        sides,
        [x1, 0, z1],
        [x2, 0, z2],
        [x2, height, z2],
        [x1, height, z1],
        [
          [u0, 0],
          [u1, 0],
          [u1, height / 3.35],
          [u0, height / 3.35],
        ],
      )
    }

    // Roof cap, fanned from the centroid (footprints are near-convex).
    const cx = pts.reduce((sum, p) => sum + p[0], 0) / n
    const cz = pts.reduce((sum, p) => sum + p[1], 0) / n
    for (let i = 0; i < n; i += 1) {
      const [x1, z1] = pts[i]
      const [x2, z2] = pts[(i + 1) % n]
      roofs.position.push(cx, height, cz, x1, height, z1, x2, height, z2)
      roofs.uv.push(0.5, 0.5, x1 / 26, z1 / 26, x2 / 26, z2 / 26)
    }
  }

  return { sides: finishGeometry(sides), roofs: finishGeometry(roofs) }
}

const ROAD_WIDTH: Record<number, number> = { 1: 15, 2: 12, 3: 9.5, 4: 6.5 }
const ROAD_LIFT: Record<number, number> = { 1: 0.012, 2: 0.018, 3: 0.024, 4: 0.03 }
/** The hand-built boulevard around the plot wins; OSM fills in the rest. */
const KEEP_OUT_RADIUS = 150

function buildRoads() {
  const perClass: Record<number, MeshBuffers> = { 1: newBuffers(), 2: newBuffers(), 3: newBuffers(), 4: newBuffers() }

  const addPolyline = (points: Array<[number, number]>, cls: number, closed: boolean) => {
    const buffers = perClass[cls]
    const half = (ROAD_WIDTH[cls] ?? 7) / 2
    const y = ROAD_LIFT[cls] ?? 0.03
    const count = points.length
    const segments = closed ? count : count - 1
    for (let i = 0; i < segments; i += 1) {
      const [x1, z1] = points[i]
      const [x2, z2] = points[(i + 1) % count]
      const mx = (x1 + x2) / 2
      const mz = (z1 + z2) / 2
      if (!closed && Math.hypot(mx, mz) < KEEP_OUT_RADIUS) continue
      const dx = x2 - x1
      const dz = z2 - z1
      const len = Math.hypot(dx, dz)
      if (len < 1) continue
      const nx = (-dz / len) * half
      const nz = (dx / len) * half
      pushQuad(
        buffers,
        [x1 - nx, y, z1 - nz],
        [x2 - nx, y, z2 - nz],
        [x2 + nx, y, z2 + nz],
        [x1 + nx, y, z1 + nz],
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      )
    }
  }

  for (const road of MAP_ROADS) addPolyline(road.p, road.c, false)
  for (const ring of MAP_RINGS) addPolyline(ring.p, 1, true)

  return {
    primary: finishGeometry(perClass[1]),
    secondary: finishGeometry(perClass[2]),
    tertiary: finishGeometry(perClass[3]),
    local: finishGeometry(perClass[4]),
  }
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

const ROAD_COLORS: Record<number, string> = {
  1: '#2a3d49',
  2: '#24343f',
  3: '#1f2e38',
  4: '#1b2932',
}

export function GulbergContext() {
  const facade = useMemo(() => makeFacadeTexture(), [])
  const massing = useMemo(() => buildMassing(MAP_BUILDINGS), [])
  const roads = useMemo(() => buildRoads(), [])

  const labels = useMemo(
    () =>
      MAP_LANDMARKS.filter((landmark) => Math.hypot(landmark.x, landmark.z) < 1500).map((landmark) => ({
        ...landmark,
        // Keep the label above the parapet and clear of the tower silhouette.
        y: landmark.h + 9,
      })),
    [],
  )

  // Only the roads a buyer would name when describing the address: the
  // boulevard itself, the Liberty and Kalma Chowk ends of it, and the cross
  // streets that link them. Unnamed service lanes and route numbers would
  // just clutter the frame.
  const roadLabels = useMemo(() => {
    const WANTED = [
      'Main Boulevard Gulberg',
      'Liberty Roundabout',
      'Kalma Chowk',
      'Kalma Chowk Flyover',
      'Gaddafi Stadium Roundabout',
      'MM Alam Road',
      'Hussain Chowk',
      'Shahrah-e-Hazrat Imam Hussain',
      'Hali Road',
      'فیروزپور روڈ',
    ]
    const byName = new Map(MAP_ROAD_LABELS.map((label) => [label.n, label]))
    return WANTED.map((name) => byName.get(name)).filter(
      (label): label is (typeof MAP_ROAD_LABELS)[number] =>
        Boolean(label) && Math.hypot(label!.x, label!.z) < 1400,
    )
  }, [])

  return (
    <group>
      {massing.sides && (
        <mesh geometry={massing.sides} frustumCulled={false}>
          <meshStandardMaterial
            map={facade}
            emissiveMap={facade}
            emissive="#ffd9a4"
            emissiveIntensity={0.78}
            color="#aebfcb"
            roughness={0.78}
            metalness={0.16}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      {massing.roofs && (
        <mesh geometry={massing.roofs} frustumCulled={false}>
          <meshStandardMaterial color="#22343f" roughness={0.9} metalness={0.12} side={THREE.DoubleSide} />
        </mesh>
      )}

      {([1, 2, 3, 4] as const).map((cls) => {
        const geometry = roads[cls === 1 ? 'primary' : cls === 2 ? 'secondary' : cls === 3 ? 'tertiary' : 'local']
        if (!geometry) return null
        return (
          <mesh key={cls} geometry={geometry} frustumCulled={false} renderOrder={1}>
            <meshStandardMaterial
              color={ROAD_COLORS[cls]}
              roughness={0.88}
              metalness={0.06}
              polygonOffset
              polygonOffsetFactor={-0.5 * cls}
              polygonOffsetUnits={-1}
            />
          </mesh>
        )
      })}

      {labels.map((landmark) => (
        <Html
          key={landmark.n}
          position={[landmark.x, landmark.y, landmark.z]}
          center
          zIndexRange={[3, 0]}
          style={{ pointerEvents: 'none', transition: 'none' }}
        >
          <div className="map-label">
            <span className="map-label__name">{landmark.n}</span>
            <span className="map-label__note">{landmark.note}</span>
          </div>
        </Html>
      ))}

      {roadLabels.map((label) => (
        <Html
          key={label.n}
          position={[label.x, 2.2, label.z]}
          center
          zIndexRange={[2, 0]}
          style={{ pointerEvents: 'none', transition: 'none' }}
        >
          <div className="map-road-label">{label.n}</div>
        </Html>
      ))}
    </group>
  )
}
