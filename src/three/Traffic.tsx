import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'

type CarKind = 'sedan' | 'suv' | 'hatch'

interface CarDimensions {
  length: number
  width: number
  bodyH: number
  bodyY: number
  cabinH: number
  cabinL: number
  cabinZ: number
  wheelR: number
}

const CAR_DIMS: Record<CarKind, CarDimensions> = {
  sedan: { length: 4.3, width: 1.8, bodyH: 0.46, bodyY: 0.58, cabinH: 0.4, cabinL: 2.15, cabinZ: -0.2, wheelR: 0.3 },
  suv: { length: 4.6, width: 1.92, bodyH: 0.62, bodyY: 0.68, cabinH: 0.52, cabinL: 2.7, cabinZ: -0.28, wheelR: 0.34 },
  hatch: { length: 3.75, width: 1.72, bodyH: 0.44, bodyY: 0.56, cabinH: 0.44, cabinL: 1.95, cabinZ: -0.32, wheelR: 0.29 },
}

/** Low-poly car facing local +z, with headlight and taillight lamps. */
function CarModel({ color, kind, lights }: { color: string; kind: CarKind; lights: boolean }) {
  const d = CAR_DIMS[kind]
  const front = d.length / 2
  const wheelZ = front - (kind === 'hatch' ? 0.82 : 0.98)
  const wheelX = d.width / 2 - 0.03
  const cabinTop = d.bodyY + d.bodyH / 2 + d.cabinH - 0.03

  return (
    <group>
      {/* Soft contact shadow so the car sits on the asphalt */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, 0]}>
        <planeGeometry args={[d.width + 0.55, d.length + 0.5]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.5} depthWrite={false} />
      </mesh>

      {/* Body */}
      <RoundedBox
        args={[d.width, d.bodyH, d.length]}
        radius={0.16}
        smoothness={3}
        position={[0, d.bodyY, 0]}
      >
        <meshStandardMaterial color={color} roughness={0.26} metalness={0.72} envMapIntensity={1.15} />
      </RoundedBox>

      {/* Glasshouse */}
      <RoundedBox
        args={[d.width * 0.86, d.cabinH, d.cabinL]}
        radius={0.15}
        smoothness={3}
        position={[0, cabinTop - d.cabinH / 2 - 0.02, d.cabinZ]}
      >
        <meshStandardMaterial color="#0f1b25" roughness={0.08} metalness={0.85} envMapIntensity={1.3} />
      </RoundedBox>

      {/* Roof panel in body colour */}
      <RoundedBox
        args={[d.width * 0.78, 0.07, d.cabinL * 0.72]}
        radius={0.03}
        smoothness={2}
        position={[0, cabinTop + 0.01, d.cabinZ - 0.04]}
      >
        <meshStandardMaterial color={color} roughness={0.28} metalness={0.72} envMapIntensity={1.15} />
      </RoundedBox>

      {/* Wheels + hubs */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {[-wheelZ, wheelZ].map((z) => (
            <group key={z} position={[side * wheelX, d.wheelR, z]}>
              <mesh rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[d.wheelR, d.wheelR, 0.22, 12]} />
                <meshStandardMaterial color="#0a0d10" roughness={0.9} />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]} position={[side * 0.02, 0, 0]}>
                <cylinderGeometry args={[d.wheelR * 0.46, d.wheelR * 0.46, 0.24, 10]} />
                <meshStandardMaterial color="#9aa6ad" roughness={0.35} metalness={0.8} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* Headlights, grille and taillights */}
      {[-1, 1].map((side) => (
        <group key={`lamp-${side}`}>
          <mesh position={[side * (d.width / 2 - 0.36), d.bodyY + 0.07, front + 0.012]}>
            <boxGeometry args={[0.38, 0.11, 0.05]} />
            <meshBasicMaterial color={lights ? '#fff2d2' : '#c8c2b4'} toneMapped={false} />
          </mesh>
          <mesh position={[side * (d.width / 2 - 0.36), d.bodyY + 0.1, -front - 0.012]}>
            <boxGeometry args={[0.4, 0.1, 0.05]} />
            <meshBasicMaterial color={lights ? '#ff4a3d' : '#7c2a26'} toneMapped={false} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, d.bodyY - 0.04, front + 0.016]}>
        <boxGeometry args={[d.width * 0.42, 0.13, 0.04]} />
        <meshStandardMaterial color="#0a1014" roughness={0.5} metalness={0.5} />
      </mesh>

      {/* Headlight pool on the road */}
      {lights && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, front + 1.9]}>
          <planeGeometry args={[d.width + 1.5, 3.6]} />
          <meshBasicMaterial
            color="#ffe0aa"
            transparent
            opacity={0.11}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Through traffic on Main Boulevard                                    */
/* ------------------------------------------------------------------ */

const PERIOD = 280
const HALF_PERIOD = PERIOD / 2
const FLEET: Array<{ laneZ: number; dir: 1 | -1; speed: number; cars: Array<{ offset: number; color: string; kind: CarKind }> }> = [
  {
    // Near inner lane — travelling left to right (+x)
    laneZ: 27.75,
    dir: 1,
    speed: 12.5,
    cars: [
      { offset: -112, color: '#dfe6ea', kind: 'sedan' },
      { offset: -18, color: '#24303a', kind: 'suv' },
      { offset: 76, color: '#7c2228', kind: 'sedan' },
    ],
  },
  {
    // Far inner lane — travelling right to left (−x)
    laneZ: 30.35,
    dir: -1,
    speed: 12.0,
    cars: [
      { offset: -84, color: '#8f9ba4', kind: 'sedan' },
      { offset: 10, color: '#1f3550', kind: 'suv' },
      { offset: 104, color: '#cfc7b4', kind: 'hatch' },
    ],
  },
  {
    // Far outer lane — slower traffic (−x)
    laneZ: 32.55,
    dir: -1,
    speed: 9.4,
    cars: [
      { offset: -124, color: '#e8e3d8', kind: 'suv' },
      { offset: -36, color: '#3d5a52', kind: 'sedan' },
      { offset: 52, color: '#2a323a', kind: 'hatch' },
    ],
  },
]

/* ------------------------------------------------------------------ */
/* Valet loop: cars turn off the boulevard into the porte-cochère       */
/* and later pull back out onto the slip lane                           */
/* ------------------------------------------------------------------ */

const BEND_Z = 25.5
const ENTER_POINTS: Array<[number, number]> = [
  [-132, BEND_Z],
  [-44, BEND_Z],
  [-15, BEND_Z],
  [-6.4, 25.0],
  [-2.2, 21.8],
  [-0.25, 17.0],
  [0, 11.6],
  [0, 6.4],
]
const EXIT_POINTS: Array<[number, number]> = [
  [0, 6.4],
  [0, 11.6],
  [0.25, 17.0],
  [2.2, 21.8],
  [6.4, 25.0],
  [15, BEND_Z],
  [44, BEND_Z],
  [132, BEND_Z],
]

interface TimedPath {
  curve: THREE.CatmullRomCurve3
  /** Cumulative time (seconds) at evenly spaced u samples. */
  times: number[]
  duration: number
}

function buildTimedPath(points: Array<[number, number]>, speedAt: (u: number) => number): TimedPath {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    'centripetal',
  )
  curve.arcLengthDivisions = 400
  const length = curve.getLength()
  const samples = 240
  const times: number[] = [0]
  let elapsed = 0
  for (let i = 1; i <= samples; i += 1) {
    const u = i / samples
    const ds = length / samples
    elapsed += ds / speedAt(u)
    times.push(elapsed)
  }
  return { curve, times, duration: elapsed }
}

function uAtTime(path: TimedPath, t: number): number {
  const { times } = path
  if (t <= 0) return 0
  if (t >= path.duration) return 1
  let lo = 0
  let hi = times.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t) lo = mid
    else hi = mid
  }
  const span = times[hi] - times[lo] || 1
  return (lo + (t - times[lo]) / span) / (times.length - 1)
}

const ENTER_PATH = buildTimedPath(ENTER_POINTS, (u) =>
  u < 0.3 ? 13.5 : u < 0.78 ? 6.6 : 7.4,
)
const EXIT_PATH = buildTimedPath(EXIT_POINTS, (u) =>
  u < 0.2 ? 7.4 : u < 0.68 ? 6.6 : 13.5,
)
const DWELL = 2.6
const GAP = 9.5
const VALET_CYCLE = ENTER_PATH.duration + DWELL + EXIT_PATH.duration + GAP
const VALET_ACTOR_SEEDS: Array<{ color: string; kind: CarKind; offset: number }> = [
  { color: '#e9e6df', kind: 'suv', offset: VALET_CYCLE - 5.5 },
  { color: '#151a1f', kind: 'sedan', offset: (VALET_CYCLE * 2) / 3 - 5.5 },
  { color: '#9aa5ad', kind: 'sedan', offset: VALET_CYCLE / 3 - 5.5 },
]
const VALET_ACTORS = VALET_ACTOR_SEEDS.map((actor) => ({
  ...actor,
  offset: ((actor.offset % VALET_CYCLE) + VALET_CYCLE) % VALET_CYCLE,
}))

export function Traffic() {
  const laneRefs = useRef<Array<THREE.Group | null>>([])
  const valetRefs = useRef<Array<THREE.Group | null>>([])
  const elapsed = useRef(0)
  const scratch = useMemo(() => ({ point: new THREE.Vector3(), tangent: new THREE.Vector3() }), [])

  useFrame((_, delta) => {
    elapsed.current += Math.min(delta, 0.05)
    const t = elapsed.current

    // Boulevard through traffic
    let laneIndex = 0
    for (const lane of FLEET) {
      for (const car of lane.cars) {
        const group = laneRefs.current[laneIndex]
        laneIndex += 1
        if (!group) continue
        const raw = car.offset + lane.dir * lane.speed * t + HALF_PERIOD
        const wrapped = ((raw % PERIOD) + PERIOD) % PERIOD
        group.position.set(wrapped - HALF_PERIOD, 0.03, lane.laneZ)
        group.rotation.y = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2
      }
    }

    // Valet loop cars
    VALET_ACTORS.forEach((actor, index) => {
      const group = valetRefs.current[index]
      if (!group) return
      const phase = (t + actor.offset) % VALET_CYCLE
      const enterEnd = ENTER_PATH.duration
      const dwellEnd = enterEnd + DWELL
      const exitEnd = dwellEnd + EXIT_PATH.duration
      if (phase < enterEnd) {
        const u = uAtTime(ENTER_PATH, phase)
        ENTER_PATH.curve.getPointAt(u, scratch.point)
        ENTER_PATH.curve.getTangentAt(u, scratch.tangent)
        group.visible = true
        group.position.set(scratch.point.x, 0.035, scratch.point.z)
        group.rotation.y = Math.atan2(scratch.tangent.x, scratch.tangent.z)
      } else if (phase < dwellEnd) {
        // Parked under the canopy, behind the dark portal plane
        group.visible = false
      } else if (phase < exitEnd) {
        const u = uAtTime(EXIT_PATH, phase - dwellEnd)
        EXIT_PATH.curve.getPointAt(u, scratch.point)
        EXIT_PATH.curve.getTangentAt(u, scratch.tangent)
        group.visible = true
        group.position.set(scratch.point.x, 0.035, scratch.point.z)
        group.rotation.y = Math.atan2(scratch.tangent.x, scratch.tangent.z)
      } else {
        group.visible = false
      }
    })
  })

  return (
    <group>
      {FLEET.map((lane, li) =>
        lane.cars.map((car, ci) => {
          const refIndex = FLEET.slice(0, li).reduce((total, item) => total + item.cars.length, 0) + ci
          return (
            <group
              key={`lane-${li}-${ci}`}
              ref={(node) => {
                laneRefs.current[refIndex] = node
              }}
            >
              <CarModel color={car.color} kind={car.kind} lights />
            </group>
          )
        }),
      )}
      {VALET_ACTORS.map((actor, index) => (
        <group
          key={`valet-${index}`}
          ref={(node) => {
            valetRefs.current[index] = node
          }}
        >
          <CarModel color={actor.color} kind={actor.kind} lights />
        </group>
      ))}
    </group>
  )
}
