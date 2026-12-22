import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { driveInput, setDriveCommandHandler, setDriveHud, type DriveCommand } from '../lib/drive'
import { useProjectStore } from '../store/useProjectStore'
import { FLOORS } from '../data/project'
import { ENTRANCE, LANES, NEAR_SERVICE, TOWER_HALF_DEPTH } from '../lib/street'
import {
  DECK_LANDING,
  LAPS_TO_FIRST,
  RAMP,
  RAMP_BASE_Y,
  RAMP_GRADE,
  climbPath,
  deckTopY,
  inRampApron,
} from '../lib/ramp'

/**
 * Vehicle walkthrough.
 *
 * The visitor drives a car along the near service road in front of the site,
 * turns through the 46′ kerb cut, and rolls across the forecourt to the ramp
 * at the west end. Pressing E drives the car up the switchback into the
 * parking stack — one run from the forecourt to L08, then deck by deck to
 * L17 — and Q brings it back down. The climb samples the same loop the ramp
 * geometry is swept from, so the car is always on the surface you can see.
 *
 * Physics is a small kinematic bicycle model — enough for believable steering
 * and braking without a physics engine.
 *
 * Heading convention: `heading = 0` faces +z, `rotation.y = heading`, and
 * increasing heading turns left. Forward is (sin h, 0, cos h).
 */

/* Site constants, all taken from the shared street section in `lib/street.ts` */
const ROAD_Z = LANES.nearServiceOuter
const ROAD_LOW = NEAR_SERVICE.from + 0.5
const ROAD_HIGH = NEAR_SERVICE.to - 0.5
/** The 46′ entrance from the film: the kerb cut the car turns through. */
const DRIVEWAY_HALF = ENTRANCE.halfWidth - 0.6

/** Parking-deck drive aisle: mid-depth of the open frontage, clear of the parked rows. */
const DECK_AISLE_Z = 8.4
const DECK_AISLE_HALF = 3.6
/** Where the car leaves the ramp onto a deck. */
const DECK_BAY_X = DECK_LANDING.x
const DECK_X_MIN = -36.6
const DECK_X_MAX = 36.2

const ACCEL = 7.4
const BRAKE = 14
const REVERSE_ACCEL = 4.4
const MAX_FORWARD = 18 // ≈ 65 km/h
const DECK_MAX = 10
const MAX_REVERSE = 4.5
const WHEELBASE = 2.65
const MAX_STEER = 0.58
const DECK_MAX_STEER = 0.82

/** Ramp climbing speed: the first run to L08 is the long one. */
const CLIMB_RISE_RATE = 4.2

type RampPhase = 'idle' | 'climbing'

interface DriveState {
  x: number
  y: number
  z: number
  heading: number
  speed: number
  steer: number
  levelId: string | null
  phase: RampPhase
  phaseT: number
  /** The active climb or descent curve. */
  climb: THREE.CatmullRomCurve3 | null
  climbDuration: number
  targetLevel: string | null
  cameraMode: 'chase' | 'bonnet'
  camPos: THREE.Vector3
  camLook: THREE.Vector3
  prompt: string | null
  promptUntil: number
  lastHudAt: number
}

const PARKING_LEVELS = FLOORS.filter((floor) => floor.zone === 'parking').map((floor) => floor.id)

export function deckTop(levelId: string | null): number {
  // ParkingDeck draws its structural slab from y=0 to y=0.26, so the tyres sit
  // on top of it. At ground level the forecourt paving sits at y = 0.06.
  return levelId ? deckTopY(levelId) : RAMP_BASE_Y
}

export function nextParking(levelId: string | null, dir: 1 | -1): string | null {
  if (PARKING_LEVELS.length === 0) return null
  if (!levelId) return dir === 1 ? PARKING_LEVELS[0] : PARKING_LEVELS[PARKING_LEVELS.length - 1]
  const index = PARKING_LEVELS.indexOf(levelId)
  if (index === -1) return PARKING_LEVELS[0]
  return PARKING_LEVELS[index + dir] ?? null
}

export function levelLabel(levelId: string | null): string {
  if (!levelId) return 'the forecourt'
  const floor = FLOORS.find((item) => item.id === levelId)
  return floor ? `${floor.code} · ${floor.name}` : levelId
}

/**
 * Left-hand traffic: the near service road runs +x, so the car starts to the
 * west and drives east past the frontage. The ramp is behind it at the west
 * end of the forecourt, in the west service strip.
 */
const START = { x: -78, z: ROAD_Z, heading: Math.PI / 2 }
/** Forecourt driving envelope, between the slab face and the kerb. */
const FORECOURT_Z_MIN = TOWER_HALF_DEPTH + 1.2
const FORECOURT_Z_MAX = 23.6
/** The forecourt's western limit: the ramp strip starts here. */
const FORECOURT_X_MIN = RAMP.laneB + RAMP.laneHalf + 0.3
/** East limit of the forecourt, inside the kerb. */
const FORECOURT_X_MAX = ENTRANCE.halfWidth + 12

/** Shortest signed angle from `a` to `b`. */
function angleDelta(a: number, b: number): number {
  let diff = b - a
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

/** True when the car is on the west service strip's ramp apron. */
function inApron(x: number, z: number): boolean {
  return x > RAMP.laneA - 1.2 && x < FORECOURT_X_MIN + 0.6 && z > RAMP.zFront - 0.4 && z < 23.6
}

/** True while the car is on the forecourt or the ramp apron. */
function inDriveway(x: number, z: number): boolean {
  if (z < RAMP.zFront - 0.4 || z > ROAD_HIGH + 0.4) return false
  return x > RAMP.laneA - 1.2 && x < FORECOURT_X_MAX
}

/** True while the car is within the kerb cut in the near service road's pavement edge. */
function inKerbCut(x: number, z: number): boolean {
  return Math.abs(x) < DRIVEWAY_HALF && z <= NEAR_SERVICE.from + 1.6
}

/** True when the car is on a deck and in the bay where the ramp meets it. */
function atDeckBay(s: DriveState): boolean {
  return Boolean(s.levelId) && s.x < DECK_BAY_X && Math.abs(s.z - DECK_AISLE_Z) < DECK_AISLE_HALF + 0.4
}

/** True when the car is at the foot of the ramp, ready to climb. */
function inLiftBay(s: DriveState): boolean {
  return !s.levelId && inRampApron(s.x, s.z)
}


/**
 * Keep the car inside the drivable region it is in. The forecourt and the
 * apron are separate rectangles that overlap a little at the corner, so the
 * clamp is a union: a position inside either is kept, and only a position
 * outside both is pulled back to the nearest one.
 */
function clampToForecourt(s: DriveState) {
  const onApron = inApron(s.x, s.z)
  const onCourt = s.z <= FORECOURT_Z_MAX && s.z >= FORECOURT_Z_MIN && s.x >= FORECOURT_X_MIN && s.x <= FORECOURT_X_MAX
  if (onApron && !onCourt) {
    s.x = Math.max(RAMP.laneA - 1.0, Math.min(FORECOURT_X_MIN + 0.5, s.x))
    s.z = Math.max(RAMP.zFront - 0.2, Math.min(23.4, s.z))
    return
  }
  if (onCourt && !onApron) {
    s.x = Math.max(FORECOURT_X_MIN, Math.min(FORECOURT_X_MAX, s.x))
    s.z = Math.max(FORECOURT_Z_MIN, Math.min(FORECOURT_Z_MAX, s.z))
    return
  }
  if (onApron && onCourt) return
  // Neither: the nearest of the two.
  const dApron = Math.hypot(s.x - (FORECOURT_X_MIN - 2), s.z - (RAMP.zFront + 1.5))
  const dCourt = Math.hypot(s.x - FORECOURT_X_MIN, s.z - FORECOURT_Z_MIN)
  if (dApron < dCourt) {
    s.x = Math.max(RAMP.laneA - 1.0, Math.min(FORECOURT_X_MIN + 0.5, s.x))
    s.z = Math.max(RAMP.zFront - 0.2, Math.min(23.4, s.z))
  } else {
    s.x = Math.max(FORECOURT_X_MIN, Math.min(FORECOURT_X_MAX, s.x))
    s.z = Math.max(FORECOURT_Z_MIN, Math.min(FORECOURT_Z_MAX, s.z))
  }
}

/** Keep the car on the drivable surface for wherever it currently is. */
function clampToSurface(s: DriveState): boolean {
  const beforeX = s.x
  const beforeZ = s.z

  if (!s.levelId) {
    if (inKerbCut(s.x, s.z) && !inDriveway(s.x, s.z)) {
      s.x = Math.max(-DRIVEWAY_HALF + 0.15, Math.min(DRIVEWAY_HALF - 0.15, s.x))
      s.z = Math.max(NEAR_SERVICE.from - 0.6, Math.min(NEAR_SERVICE.from + 2.4, s.z))
    } else if (inApron(s.x, s.z) || inDriveway(s.x, s.z)) {
      clampToForecourt(s)
    } else {
      // The near service road is the drivable lane; the carriageways beyond the
      // verge carry the through traffic and are not part of this walkthrough.
      s.x = Math.max(-150, Math.min(150, s.x))
      s.z = Math.max(ROAD_LOW, Math.min(ROAD_HIGH, s.z))
    }
    s.y = RAMP_BASE_Y
  } else {
    // The aisle runs the length of the deck between the end walls.
    s.x = Math.max(DECK_X_MIN, Math.min(DECK_X_MAX, s.x))
    s.z = Math.max(DECK_AISLE_Z - DECK_AISLE_HALF, Math.min(DECK_AISLE_Z + DECK_AISLE_HALF, s.z))
    s.y = deckTop(s.levelId)
  }

  return Math.abs(beforeX - s.x) > 0.0005 || Math.abs(beforeZ - s.z) > 0.0005
}

/* ------------------------------------------------------------------ */
/* Car                                                                   */
/* ------------------------------------------------------------------ */

function CarBody({ steer }: { steer: number }) {
  const width = 1.9
  const length = 4.6
  const wheelZ = 1.46
  const wheelX = width / 2 - 0.05
  const bodyH = 0.56
  const bodyY = 0.6
  const cabinH = 0.44

  return (
    <group>
      <RoundedBox args={[width, bodyH, length]} radius={0.17} smoothness={4} position={[0, bodyY, 0]} castShadow>
        <meshStandardMaterial color="#c39a5d" roughness={0.22} metalness={0.82} envMapIntensity={1.25} />
      </RoundedBox>

      <RoundedBox
        args={[width * 0.87, cabinH, 2.5]}
        radius={0.15}
        smoothness={4}
        position={[0, bodyY + bodyH / 2 + cabinH / 2 - 0.05, -0.22]}
      >
        <meshStandardMaterial color="#0e1a23" roughness={0.06} metalness={0.9} envMapIntensity={1.4} />
      </RoundedBox>

      <RoundedBox
        args={[width * 0.8, 0.075, 1.7]}
        radius={0.035}
        smoothness={2}
        position={[0, bodyY + bodyH / 2 + cabinH - 0.03, -0.3]}
      >
        <meshStandardMaterial color="#c39a5d" roughness={0.24} metalness={0.82} />
      </RoundedBox>

      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <Wheel x={side * wheelX} z={-wheelZ} steer={0} />
          <Wheel x={side * wheelX} z={wheelZ} steer={steer} />
        </group>
      ))}

      {([-1, 1] as const).map((side) => (
        <group key={`lamp-${side}`}>
          <mesh position={[side * (width / 2 - 0.36), bodyY + 0.1, length / 2 + 0.012]}>
            <boxGeometry args={[0.4, 0.11, 0.05]} />
            <meshBasicMaterial color="#fff3d6" toneMapped={false} />
          </mesh>
          <mesh position={[side * (width / 2 - 0.36), bodyY + 0.12, -length / 2 - 0.012]}>
            <boxGeometry args={[0.42, 0.1, 0.05]} />
            <meshBasicMaterial color="#ff4a3d" toneMapped={false} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, bodyY - 0.06, length / 2 + 0.016]}>
        <boxGeometry args={[width * 0.44, 0.15, 0.04]} />
        <meshStandardMaterial color="#0a1014" roughness={0.5} metalness={0.5} />
      </mesh>

      {/* Headlight pool on the road surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.075, length / 2 + 2.6]}>
        <planeGeometry args={[width + 2.2, 5.2]} />
        <meshBasicMaterial color="#ffe0aa" transparent opacity={0.13} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  )
}

function Wheel({ x, z, steer }: { x: number; z: number; steer: number }) {
  return (
    <group position={[x, 0.35, z]} rotation={[0, steer, 0]}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.35, 0.35, 0.25, 16]} />
        <meshStandardMaterial color="#0a0d10" roughness={0.9} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[x > 0 ? 0.03 : -0.03, 0, 0]}>
        <cylinderGeometry args={[0.19, 0.19, 0.27, 12]} />
        <meshStandardMaterial color="#b7c1c7" roughness={0.3} metalness={0.85} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Vehicle walkthrough component                                        */
/* ------------------------------------------------------------------ */

export function VehicleDrive() {
  const { camera } = useThree()
  const setDriveLevel = useProjectStore((state) => state.setDriveLevel)

  const carRef = useRef<THREE.Group>(null)
  const state = useRef<DriveState>({
    x: START.x,
    y: RAMP_BASE_Y,
    z: START.z,
    heading: START.heading,
    speed: 0,
    steer: 0,
    levelId: null,
    phase: 'idle',
    phaseT: 0,
    climb: null,
    climbDuration: 0,
    targetLevel: null,
    cameraMode: 'chase',
    camPos: new THREE.Vector3(START.x + 9, 3.6, START.z),
    camLook: new THREE.Vector3(START.x, 1.2, START.z),
    prompt: 'Drive east along the service road, turn right through the 46′ entrance, then head for the ramp at the west end of the forecourt.',
    promptUntil: 0,
    lastHudAt: 0,
  })

  const keys = useRef(new Set<string>())
  const tmp = useMemo(
    () => ({
      desiredPos: new THREE.Vector3(),
      desiredLook: new THREE.Vector3(),
      point: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
    }),
    [],
  )

  /* ---------------- Commands from keyboard and HUD ---------------- */
  useEffect(() => {
    const say = (message: string, ms = 3600) => {
      const s = state.current
      s.prompt = message
      s.promptUntil = performance.now() + ms
    }

    /** Begin a climb or descent: build the curve and hand it to the frame loop. */
    const beginClimb = (targetLevel: string | null, returning: boolean) => {
      const s = state.current
      const fromY = s.y
      const toY = targetLevel ? deckTopY(targetLevel) : RAMP_BASE_Y
      const curve = climbPath({ x: s.x, z: s.z }, fromY, toY)
      const rise = Math.abs(toY - fromY)
      s.climb = curve
      // Time scales with the height gained: a deck-to-deck hop takes ~1.8 s and
      // the first run from the forecourt to L08 takes ~8 s, enough to read the ramp.
      s.climbDuration = Math.max(2.2, rise / CLIMB_RISE_RATE + 2.0)
      s.phase = 'climbing'
      s.phaseT = 0
      s.targetLevel = targetLevel
      s.speed = 0
      s.steer = 0
      s.prompt = returning
        ? targetLevel
          ? `Ramp down to ${levelLabel(targetLevel)}…`
          : 'Ramp down to the forecourt…'
        : `Climbing the ramp to ${levelLabel(targetLevel)}…`
      s.promptUntil = performance.now() + 4200
    }

    const run = (command: DriveCommand) => {
      const s = state.current

      if (command === 'camera') {
        s.cameraMode = s.cameraMode === 'chase' ? 'bonnet' : 'chase'
        return
      }

      if (command === 'reset') {
        Object.assign(s, {
          x: START.x,
          y: RAMP_BASE_Y,
          z: START.z,
          heading: START.heading,
          speed: 0,
          steer: 0,
          levelId: null,
          phase: 'idle' as RampPhase,
          phaseT: 0,
          climb: null,
          targetLevel: null,
          cameraMode: s.cameraMode,
        })
        setDriveLevel(null)
        say('Car reset to the service road.')
        return
      }

      if (s.phase !== 'idle') return

      if (command === 'lift') {
        if (s.levelId) {
          if (!atDeckBay(s)) {
            say('Drive back to the ramp landing at the west end of the deck, then press E for the next deck up.')
            return
          }
          const next = nextParking(s.levelId, 1)
          if (!next) {
            say('L17 is the top parking deck — the residences start above it.')
            return
          }
          beginClimb(next, false)
          return
        }
        if (!inLiftBay(s)) {
          say('Roll onto the ramp apron at the west end of the forecourt, stop, then press E.')
          return
        }
        const first = nextParking(null, 1)
        if (!first) return
        beginClimb(first, false)
        return
      }

      // liftDown / Q
      if (s.levelId) {
        if (!atDeckBay(s)) {
          say('Drive back to the ramp landing at the west end of the deck, then press Q to go down.')
          return
        }
        const prev = nextParking(s.levelId, -1)
        beginClimb(prev, prev === null)
      } else if (inLiftBay(s)) {
        say('You are at the foot of the ramp — press E to climb to L08.')
      } else {
        say('The ramp is at the west end of the forecourt — drive onto the apron and press E.')
      }
    }

    setDriveCommandHandler(run)

    const onDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault()
      keys.current.add(key)
      if (event.repeat) return
      if (key === 'e') run('lift')
      if (key === 'q') run('liftDown')
      if (key === 'c') run('camera')
      if (key === 'r') run('reset')
    }
    const onUp = (event: KeyboardEvent) => {
      keys.current.delete(event.key.toLowerCase())
    }
    const onBlur = () => keys.current.clear()

    window.addEventListener('keydown', onDown)
    window.addEventListener('keyup', onUp)
    window.addEventListener('blur', onBlur)
    return () => {
      setDriveCommandHandler(null)
      window.removeEventListener('keydown', onDown)
      window.removeEventListener('keyup', onUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [setDriveLevel])

  /* ---------------- Frame loop ---------------- */
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const s = state.current
    const down = keys.current

    if (s.phase === 'climbing' && s.climb) {
      // Follow the ramp curve. `phaseT` runs 0..1 over the climb duration.
      s.phaseT = Math.min(1, s.phaseT + dt / s.climbDuration)
      const e = s.phaseT * s.phaseT * (3 - 2 * s.phaseT)
      s.climb.getPointAt(e, tmp.point)
      s.climb.getTangentAt(e, tmp.tangent)
      s.x = tmp.point.x
      s.y = tmp.point.y
      s.z = tmp.point.z
      const targetHeading = Math.atan2(tmp.tangent.x, tmp.tangent.z)
      s.heading += angleDelta(s.heading, targetHeading) * Math.min(1, dt * 8)
      s.speed = 0
      s.steer = 0.08 * Math.sin(e * Math.PI * 10)

      if (s.phaseT >= 1) {
        s.phase = 'idle'
        s.phaseT = 0
        s.climb = null
        const arrived = s.targetLevel
        s.targetLevel = null
        if (arrived) {
          s.levelId = arrived
          s.y = deckTop(arrived)
          setDriveLevel(arrived)
          s.prompt = `${levelLabel(arrived)} — drive along the deck. Come back to the ramp landing for E (up) or Q (down).`
        } else {
          s.levelId = null
          s.y = RAMP_BASE_Y
          setDriveLevel(null)
          s.prompt = 'Back on the forecourt. Drive out through the entrance and out onto the service road.'
        }
        s.promptUntil = performance.now() + 4200
      }
    } else {
      /* --- Driving --- */
      const throttle =
        (down.has('w') || down.has('arrowup') || driveInput.forward ? 1 : 0) -
        (down.has('s') || down.has('arrowdown') || driveInput.back ? 1 : 0)
      const steerInput =
        (down.has('a') || down.has('arrowleft') || driveInput.left ? 1 : 0) -
        (down.has('d') || down.has('arrowright') || driveInput.right ? 1 : 0)
      const handbrake = down.has(' ') || driveInput.brake
      const maxSpeed = s.levelId ? DECK_MAX : MAX_FORWARD

      if (handbrake) {
        s.speed = THREE.MathUtils.damp(s.speed, 0, 8, dt)
      } else if (throttle > 0) {
        s.speed = s.speed < 0 ? Math.min(0, s.speed + BRAKE * dt) : Math.min(maxSpeed, s.speed + ACCEL * dt)
      } else if (throttle < 0) {
        s.speed = s.speed > 0.4 ? Math.max(0, s.speed - BRAKE * dt) : Math.max(-MAX_REVERSE, s.speed - REVERSE_ACCEL * dt)
      } else {
        s.speed = THREE.MathUtils.damp(s.speed, 0, 1.4, dt)
      }

      const maxSteer = s.levelId ? DECK_MAX_STEER : MAX_STEER
      const speedFactor = 1 / (1 + Math.abs(s.speed) * 0.05)
      s.steer = THREE.MathUtils.damp(s.steer, steerInput * maxSteer * speedFactor, 8, dt)

      if (Math.abs(s.speed) > 0.02) {
        s.heading += (s.speed / WHEELBASE) * Math.tan(s.steer) * dt
      }
      s.x += Math.sin(s.heading) * s.speed * dt
      s.z += Math.cos(s.heading) * s.speed * dt

      if (clampToSurface(s)) s.speed *= 0.7

      /* Contextual prompt */
      if (performance.now() > s.promptUntil) {
        const up = nextParking(s.levelId, 1)
        const dn = nextParking(s.levelId, -1)
        if (s.levelId) {
          if (atDeckBay(s)) {
            const upText = up ? `E · climb to ${levelLabel(up)}` : 'L17 is the top deck'
            s.prompt = `At the ramp landing · ${upText}   |   ${dn ? `Q · descend to ${levelLabel(dn)}` : 'Q · descend to the forecourt'}`
          } else {
            s.prompt = `${levelLabel(s.levelId)} · drive along the deck — the ramp landing is at the west end`
          }
        } else if (inLiftBay(s)) {
          s.prompt = `At the ramp · press E to climb ${LAPS_TO_FIRST === 1 ? 'to' : `to ${levelLabel(nextParking(null, 1))} in ${LAPS_TO_FIRST} laps,`} ${RAMP_GRADE.toFixed(1)}% grade`
        } else if (inDriveway(s.x, s.z)) {
          s.prompt = 'Cross the forecourt to the ramp apron at the west end, stop, then press E'
        } else if (Math.abs(s.x) < 24) {
          s.prompt = s.x < 0
            ? 'Turn right through the 46′ entrance ahead, then head west along the forecourt to the ramp'
            : 'The entrance is behind you on the left — turn back to approach it from the west'
        } else {
          s.prompt = s.x < 0
            ? 'Service road · the entrance is ahead on your right'
            : 'Service road · turn around to approach the entrance from the west'
        }
        s.promptUntil = Number.POSITIVE_INFINITY
      }
    }

    /* --- Car transform --- */
    if (carRef.current) {
      carRef.current.position.set(s.x, s.y, s.z)
      carRef.current.rotation.set(0, s.heading, -s.steer * Math.min(1, Math.abs(s.speed) / 16) * 0.045)
    }

    /* --- Camera --- */
    const fx = Math.sin(s.heading)
    const fz = Math.cos(s.heading)
    const climbing = s.phase === 'climbing'

    if (s.cameraMode === 'bonnet') {
      tmp.desiredPos.set(s.x + fx * 1.0, s.y + 1.38, s.z + fz * 1.0)
      tmp.desiredLook.set(s.x + fx * 26, s.y + 1.1, s.z + fz * 26)
    } else if (climbing) {
      // Tighter and a little higher on the ramp: the walls are close.
      const dist = 6.4
      tmp.desiredPos.set(s.x - fx * dist, s.y + 2.7, s.z - fz * dist)
      tmp.desiredLook.set(s.x + fx * 8, s.y + 1.3, s.z + fz * 8)
    } else {
      const dist = (s.levelId ? 7.4 : 9) + Math.min(3.2, Math.abs(s.speed) * 0.16)
      const height = (s.levelId ? 2.8 : 3.6) + Math.min(0.6, Math.abs(s.speed) * 0.03)
      tmp.desiredPos.set(s.x - fx * dist, s.y + height, s.z - fz * dist)
      tmp.desiredLook.set(s.x + fx * 6, s.y + 1.2, s.z + fz * 6)
    }

    const ease = 1 - Math.exp(-(climbing ? 4.8 : 4.4) * dt)
    s.camPos.lerp(tmp.desiredPos, ease)
    s.camLook.lerp(tmp.desiredLook, ease)
    camera.position.copy(s.camPos)
    camera.lookAt(s.camLook)

    /* --- HUD, ~12 Hz --- */
    const now = performance.now()
    if (now - s.lastHudAt > 80) {
      s.lastHudAt = now
      const atRamp = inLiftBay(s) || atDeckBay(s)
      setDriveHud({
        speed: Math.abs(s.speed) * 3.6,
        levelId: s.levelId ?? (s.phase === 'climbing' && s.targetLevel && s.y > s.climbDuration ? s.targetLevel : s.levelId),
        prompt: s.prompt,
        camera: s.cameraMode,
        lifting: s.phase !== 'idle',
        inLift: atRamp,
        heading: ((-s.heading * 180) / Math.PI + 360) % 360,
      })
    }
  })

  return (
    <group>
      <group ref={carRef} position={[START.x, RAMP_BASE_Y, START.z]} rotation={[0, START.heading, 0]}>
        <CarBody steer={0} />
      </group>
    </group>
  )
}

/** Kept for the HUD: the grade the first climb runs at. */
export const RAMP_FIRST_GRADE = RAMP_GRADE
