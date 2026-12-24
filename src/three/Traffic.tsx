import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { FAR_CARRIAGE, LANES, NEAR_CARRIAGE, NEAR_SERVICE, ROAD_EAST } from '../lib/street'
import { APPROACH, U_TURNS, WEST_END, uTurnPoint } from '../lib/liberty'
import { UNDERPASS_LENGTH, underpassPoint } from '../lib/landmarks'
import { serviceRoad } from '../lib/crowd'
import { play } from '../lib/playSim'
import { useProjectStore } from '../store/useProjectStore'
import type { CarName } from '../lib/carModels'
import { Beam, CarModel } from './cars'

/**
 * Through traffic on Main Boulevard, on the carriageways' own lanes. Cars slow
 * down and wait behind the visitor's car, or a person, in the same lane.
 */

const WEST = WEST_END + 14
const PERIOD = ROAD_EAST - WEST
const TURN = U_TURNS[1]
const TURN_LENGTH = 30
/** Which curve a lane follows west of the straight section. */
const LINES = [
  { band: NEAR_SERVICE, line: APPROACH.service },
  { band: NEAR_CARRIAGE, line: APPROACH.near },
  { band: FAR_CARRIAGE, line: APPROACH.far },
]
function laneZ(z: number, x: number): number {
  const hit = LINES.find(({ band }) => z >= band.from && z <= band.to)
  return hit ? hit.line.z(x) + z - (hit.band.from + hit.band.to) / 2 : z
}
const LANE_SET: Array<{ z: number; dir: 1 | -1; speed: number; cars: Array<{ color: string; name: CarName; uturn?: boolean }> }> = [
  { z: LANES.nearServiceInner, dir: 1, speed: 6.5, cars: [{ color: '#c9ccce', name: 'mercedes' }, { color: '#3a3d42', name: 'landcruiser' }] },
  { z: LANES.nearCarriageOuter, dir: 1, speed: 10.5, cars: [{ color: '#eceae4', name: 'bmw' }, { color: '#2b2d31', name: 'range' }, { color: '#8d1f1f', name: 'mercedes' }, { color: '#d7dadd', name: 'bmw' }, { color: '#6d7378', name: 'landcruiser' }] },
  { z: LANES.nearCarriageInner, dir: 1, speed: 13, cars: [{ color: '#b9bec2', name: 'ferrari' }, { color: '#f4f3ee', name: 'landcruiser' }, { color: '#1c1f23', name: 'mercedes' }, { color: '#20344f', name: 'mercedes' }] },
  { z: LANES.farCarriageInner, dir: -1, speed: 12.6, cars: [{ color: '#20344f', name: 'range' }, { color: '#d7dadd', name: 'bmw', uturn: true }, { color: '#2b2d31', name: 'mercedes' }, { color: '#8d1f1f', name: 'landcruiser', uturn: true }] },
  { z: LANES.farCarriageOuter, dir: -1, speed: 9.8, cars: [{ color: '#3f4a42', name: 'bmw' }, { color: '#eceae4', name: 'landcruiser' }, { color: '#6d7378', name: 'ferrari' }, { color: '#f4f3ee', name: 'mercedes' }] },
]

interface Mover {
  z: number
  dir: 1 | -1
  cruise: number
  speed: number
  x: number
  color: string
  name: CarName
  /** Comes from Kalma Chowk and turns back at the U-turn, again and again. */
  uturn?: boolean
  /** 0 to 1 while it is in the turn. */
  turning?: number
}

const MOVERS: Mover[] = LANE_SET.flatMap((lane, l) =>
  lane.cars.map((car, i) => ({
    ...car,
    z: lane.z,
    dir: lane.dir,
    cruise: lane.speed,
    speed: lane.speed,
    x: WEST + ((i + 0.3 * l) / lane.cars.length) * PERIOD,
  })),
)

serviceRoad.push(...MOVERS.filter((m) => m.z === LANES.nearServiceInner))

/** Cars going down through the CBD underpass, waiting for a visitor ahead. */
const UNDER: Array<{ s: number; speed: number; color: string; name: CarName }> = [
  { s: 10, speed: 9, color: '#eceae4', name: 'range' },
  { s: 100, speed: 9, color: '#20344f', name: 'mercedes' },
]

export function Traffic() {
  // Full detail only for somebody down on the road.
  const near = useProjectStore((state) => state.driveMode && state.driveLevelId === null)
  const under = useRef<Array<THREE.Group | null>>([])
  const refs = useRef<Array<THREE.Group | null>>([])
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const playing = useProjectStore.getState().driveMode
    UNDER.forEach((u, i) => {
      const body = play.mode === 'walk' ? play.person : play.car
      const ahead = underpassPoint(Math.min(UNDERPASS_LENGTH, u.s + 9))
      const stopped = playing && Math.hypot(body.x - ahead.x, body.y - ahead.y, body.z - ahead.z) < 8
      u.speed += Math.max(-12 * dt, Math.min(4 * dt, (stopped ? 0 : 9) - u.speed))
      u.s = (u.s + u.speed * dt) % UNDERPASS_LENGTH
      const p = underpassPoint(u.s)
      const q = underpassPoint(Math.min(UNDERPASS_LENGTH, u.s + 1))
      const g = under.current[i]
      if (!g) return
      g.position.set(p.x, p.y + 0.01, p.z)
      g.rotation.set(-Math.atan2(q.y - p.y, 1), p.heading, 0, 'YXZ')
    })
    MOVERS.forEach((m, i) => {
      let room = Infinity
      const watch = (x: number, z: number, reach: number) => {
        const ahead = (x - m.x) * m.dir
        if (Math.abs(z - laneZ(m.z, x)) < reach && ahead > 0) room = Math.min(room, ahead)
      }
      if (playing) {
        watch(play.car.x, play.car.z, 2.4)
        if (play.mode === 'walk') watch(play.person.x, play.person.z, 1.8)
      }
      for (const other of MOVERS) if (other !== m && other.z === m.z) watch(other.x, laneZ(other.z, other.x), 1)
      const slow = m.uturn && m.dir === -1 && m.x - TURN.x < 26 ? 5 : m.cruise
      const goal = room < 7 ? 0 : room < 22 ? (slow * (room - 7)) / 15 : slow
      m.speed += Math.max(-11 * dt, Math.min(4 * dt, goal - m.speed))
      const g = refs.current[i]
      if (m.turning !== undefined) {
        // Round the U-turn, stopping for a visitor in the way
        const body = play.mode === 'walk' ? play.person : play.car
        const ahead = uTurnPoint(TURN, Math.min(1, m.turning + 0.25))
        if (!(playing && Math.hypot(body.x - ahead.x, body.z - ahead.z) < 6)) m.turning += (5 * dt) / TURN_LENGTH
        if (m.turning >= 1) {
          m.turning = undefined
          m.dir = 1
          m.z = LANES.nearCarriageInner
          m.x = TURN.x
          m.speed = 5
        } else {
          const p = uTurnPoint(TURN, m.turning)
          const q = uTurnPoint(TURN, m.turning + 0.01)
          m.x = p.x
          g?.position.set(p.x, 0.07, p.z)
          g?.rotation.set(0, Math.atan2(q.x - p.x, q.z - p.z), 0)
          return
        }
      }
      m.x += m.dir * m.speed * dt
      if (m.uturn && m.dir === -1 && m.x < TURN.x) {
        m.turning = 0
        return
      }
      if (m.x > ROAD_EAST) {
        if (m.uturn) {
          m.dir = -1
          m.z = LANES.farCarriageInner
          m.x = ROAD_EAST
        } else m.x -= PERIOD
      }
      if (m.x < WEST) m.x += PERIOD
      const z = laneZ(m.z, m.x)
      g?.position.set(m.x, 0.05, z)
      g?.rotation.set(0, Math.atan2(m.dir, laneZ(m.z, m.x + m.dir) - z), 0)
    })
  })
  return (
    <group>
      {MOVERS.map((m, i) => (
        <group
          key={i}
          rotation={[0, (m.dir * Math.PI) / 2, 0]}
          ref={(node) => {
            refs.current[i] = node
          }}
        >
          <CarModel name={m.name} color={m.name === 'ferrari' ? '#b3121d' : m.color} near={near} />
          <Beam />
        </group>
      ))}
      {UNDER.map((u, i) => (
        <group
          key={`u${i}`}
          ref={(node) => {
            under.current[i] = node
          }}
        >
          <CarModel name={u.name} color={u.color} near={near} />
          <Beam />
        </group>
      ))}
    </group>
  )
}
