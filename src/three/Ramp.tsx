import { useMemo } from 'react'
import * as THREE from 'three'
import { FLOORS } from '../data/project'
import {
  LAPS_TOTAL,
  LAP,
  PORTAL,
  RAMP,
  RAMP_BASE_Y,
  deckTopY,
  loopPointAt,
  rampYAt,
} from '../lib/ramp'

/**
 * The switchback car ramp, drawn once for the whole parking stack.
 *
 * One continuous ribbon follows `loopPointAt` — the same arithmetic the vehicle
 * physics samples — from grade to the top deck: south down the east lane,
 * round the back hairpin, north up the west lane, round the front hairpin, one
 * deck higher. The visible surface and the driven surface are therefore the
 * same surface.
 *
 * It sits in the west service strip between the building's west wall and the
 * plot boundary, which is where the sanctioned parking sheets put the 25′ ramp
 * and the lifts. From the forecourt it reads as a glazed ramp tower with a
 * portal at its north-east corner.
 */

const PARKING = FLOORS.filter((floor) => floor.zone === 'parking')
const HALF = RAMP.laneHalf

/** Sweep a flat ribbon of width `width` along the loop, at a lateral offset. */
function sweepRibbon(laps: number, offset: number, width: number, steps: number) {
  const positions: number[] = []
  const normals: number[] = []
  const uvs: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= steps; i += 1) {
    const k = i / steps
    const s = k * laps * LAP
    const p = loopPointAt(s)
    // Right-hand normal of the direction of travel.
    const nx = -p.dz
    const nz = p.dx
    const y = rampYAt(s)
    positions.push(p.x + nx * (offset - width / 2), y, p.z + nz * (offset - width / 2))
    positions.push(p.x + nx * (offset + width / 2), y, p.z + nz * (offset + width / 2))
    normals.push(0, 1, 0, 0, 1, 0)
    uvs.push(k * laps * 16, 0, k * laps * 16, 1)
    if (i < steps) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  return geometry
}

/** Sweep a vertical wall along the loop at a lateral offset, facing the lane. */
function sweepWall(laps: number, offset: number, height: number, steps: number, lift = 0) {
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []

  for (let i = 0; i <= steps; i += 1) {
    const k = i / steps
    const s = k * laps * LAP
    const p = loopPointAt(s)
    const nx = -p.dz
    const nz = p.dx
    const x = p.x + nx * offset
    const z = p.z + nz * offset
    const y = rampYAt(s) + lift
    positions.push(x, y, z, x, y + height, z)
    // Face inward, toward the lane centre line.
    const dir = offset > 0 ? -1 : 1
    normals.push(nx * dir, 0, nz * dir, nx * dir, 0, nz * dir)
    if (i < steps) {
      const a = i * 2
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
  geometry.setIndex(indices)
  return geometry
}

export function CarRamp() {
  const laps = LAPS_TOTAL
  const steps = Math.max(220, laps * 56)

  const meshes = useMemo(() => {
    const lane = sweepRibbon(laps, 0, HALF * 2, steps)
    const outerWall = sweepWall(laps, HALF, RAMP.wallHeight, steps)
    const innerWall = sweepWall(laps, -HALF, RAMP.wallHeight, steps)
    const rail = sweepWall(laps, -HALF, 0.07, steps, RAMP.wallHeight)
    const edgeA = sweepRibbon(laps, HALF - 0.2, 0.1, steps)
    const edgeB = sweepRibbon(laps, -HALF + 0.2, 0.1, steps)
    return { lane, outerWall, innerWall, rail, edgeA, edgeB }
  }, [laps, steps])

  const landings = useMemo(
    () => PARKING.map((floor) => ({ id: floor.id, y: deckTopY(floor.id) })),
    [],
  )

  const start = loopPointAt(0)

  return (
    <group>
      {/* The lane surface */}
      <mesh geometry={meshes.lane} receiveShadow>
        <meshStandardMaterial color="#131e25" roughness={0.86} metalness={0.12} side={THREE.DoubleSide} />
      </mesh>
      {/* Yellow edge lines, the way a real car-park ramp is marked */}
      {[meshes.edgeA, meshes.edgeB].map((geometry, i) => (
        <mesh key={i} geometry={geometry} position={[0, 0.03, 0]}>
          <meshBasicMaterial color="#d8b26a" transparent opacity={0.55} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* Outer parapet (towards the plot boundary) */}
      <mesh geometry={meshes.outerWall}>
        <meshStandardMaterial color="#6f787c" roughness={0.8} metalness={0.08} side={THREE.DoubleSide} />
      </mesh>
      {/* Inner parapet (towards the building wall) */}
      <mesh geometry={meshes.innerWall}>
        <meshStandardMaterial color="#9a9d9c" roughness={0.72} metalness={0.1} side={THREE.DoubleSide} />
      </mesh>
      {/* Bronze handrail along the top of the inner wall */}
      <mesh geometry={meshes.rail}>
        <meshStandardMaterial color="#b8935c" roughness={0.32} metalness={0.74} side={THREE.DoubleSide} />
      </mesh>
      {/* One warm marker per deck on the west lane, so the deck count reads */}
      {landings.map((landing) => (
        <mesh
          key={landing.id}
          position={[RAMP.laneA + HALF - 0.02, landing.y + 0.42, RAMP.zFront - 2.2]}
        >
          <boxGeometry args={[0.05, 0.08, 2.2]} />
          <meshBasicMaterial color="#ffd79e" toneMapped={false} />
        </mesh>
      ))}
      {/* Portal frame at grade: two piers and a lintel, so the way in is legible */}
      {[PORTAL.x - 2.1, PORTAL.x + 2.1].map((x) => (
        <mesh key={x} position={[x, 1.7, PORTAL.z + 0.4]}>
          <boxGeometry args={[0.42, 3.4, 0.42]} />
          <meshStandardMaterial color="#2a353b" roughness={0.6} metalness={0.3} />
        </mesh>
      ))}
      <mesh position={[PORTAL.x, 3.55, PORTAL.z + 0.4]}>
        <boxGeometry args={[5.0, 0.4, 0.5]} />
        <meshStandardMaterial color="#2a353b" roughness={0.5} metalness={0.35} />
      </mesh>
      <mesh position={[PORTAL.x, 3.32, PORTAL.z + 0.55]}>
        <boxGeometry args={[3.6, 0.06, 0.06]} />
        <meshBasicMaterial color="#ffd79e" toneMapped={false} />
      </mesh>
      {/* A soft warm line at the foot of the lane, marking where the car joins */}
      <mesh position={[start.x, RAMP_BASE_Y + 0.02, start.z]}>
        <boxGeometry args={[HALF * 2, 0.02, 0.16]} />
        <meshBasicMaterial color="#ffd79e" toneMapped={false} />
      </mesh>
    </group>
  )
}

/** Whether the ramp is worth drawing at all (it needs a parking stack). */
export const HAS_RAMP = PARKING.length > 0
