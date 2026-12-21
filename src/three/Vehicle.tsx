import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { stackItemFor } from './Tower'
import { driveInput, setDriveCommandHandler, setDriveHud, type DriveCommand } from '../lib/drive'
import { useProjectStore } from '../store/useProjectStore'
import { FLOORS } from '../data/project'

/**
 * Vehicle walkthrough.
 *
 * The visitor drives a car along Gulberg Main Boulevard, turns into the
 * driveway, rolls under the illuminated canopy and into the glass car lift at
 * the centre of the frontage. The lift rises up the tower and lets the car out
 * onto each parking deck (L08–L17) in turn.
 *
 * Physics is a small kinematic bicycle model — enough for believable steering
 * and braking without a physics engine. The lift is an animated vertical move
 * between the real modelled heights of the stacked levels, so every landing is
 * exactly on the deck floor.
 *
 * Heading convention: `heading = 0` faces +z, `rotation.y = heading`, and
 * increasing heading turns left. Forward is (sin h, 0, cos h).
 */

/* Site constants shared with Scene.tsx / Tower.tsx */
const ROAD_Z = 29
const ROAD_HALF = 4.2
const DRIVEWAY_HALF = 1.7
/**
 * Car-lift shaft. In this walkthrough it is a glass lift standing in the
 * forecourt at the centre of the frontage, and at every parking deck it serves
 * the drive aisle along the open boulevard face. (Illustrative — the sanctioned
 * drawings show the parking decks and ramp but no car-lift shaft, so the lift is
 * an explicit walkthrough device, not a claim about the built scheme.)
 *
 * World frame: the tower's boulevard face is at z = +14.33, the forecourt and
 * canopy run out to the kerb at z ≈ 23.2, and Main Boulevard is z = 24.8–33.2.
 */
export const SHAFT_Z = 17.6
/**
 * Parking-deck geometry. Parked cars fill the back and middle rows (z ≈ −8.8
 * and 0), leaving the front half of the deck (z from ≈ 2.5 to the slab edge at
 * 14.33) as the drive aisle. The lift lands at the centre of the open frontage,
 * so the car drives straight out into the aisle and can turn either way.
 */
const DECK_AISLE_Z = 9.0
const DECK_AISLE_HALF = 4.0
/** Where the car sits in the lift when the lift is at deck level. */
const DECK_LIFT_Z = 9.0
/** Half-size of the bay the car must be inside before the lift will move. */
const LIFT_BAY_X = 3.0
const LIFT_BAY_Z = 3.1
const DECK_X_MIN = -36.2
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
const LIFT_SECONDS = 2.4
const ENTER_SECONDS = 1.1
const EXIT_SECONDS = 1.5

type LiftPhase = 'idle' | 'entering' | 'lifting' | 'alighting'

interface DriveState {
  x: number
  y: number
  z: number
  heading: number
  speed: number
  steer: number
  levelId: string | null
  phase: LiftPhase
  phaseT: number
  fromX: number
  fromZ: number
  fromY: number
  fromHeading: number
  toX: number
  toZ: number
  toY: number
  toHeading: number
  targetLevel: string | null
  returning: boolean
  cameraMode: 'chase' | 'bonnet'
  camPos: THREE.Vector3
  camLook: THREE.Vector3
  prompt: string | null
  promptUntil: number
  lastHudAt: number
}

const PARKING_LEVELS = FLOORS.filter((floor) => floor.zone === 'parking').map((floor) => floor.id)

export function deckTop(levelId: string | null): number {
  const item = stackItemFor(levelId)
  // ParkingDeck draws its structural slab from y=0 to y=0.26, so the tyres sit on
  // top of it. At ground level the forecourt paving sits at y = 0.06.
  return item ? item.y + 0.26 : 0.06
}

export function nextParking(levelId: string | null, dir: 1 | -1): string | null {
  if (PARKING_LEVELS.length === 0) return null
  if (!levelId) return dir === 1 ? PARKING_LEVELS[0] : PARKING_LEVELS[PARKING_LEVELS.length - 1]
  const index = PARKING_LEVELS.indexOf(levelId)
  if (index === -1) return PARKING_LEVELS[0]
  return PARKING_LEVELS[index + dir] ?? null
}

export function levelLabel(levelId: string | null): string {
  if (!levelId) return 'the entrance lobby'
  const floor = FLOORS.find((item) => item.id === levelId)
  return floor ? `${floor.code} · ${floor.name}` : levelId
}

const START = { x: 58, z: ROAD_Z, heading: -Math.PI / 2 }

/** Shortest signed angle from `a` to `b`. */
function angleDelta(a: number, b: number): number {
  let diff = b - a
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

/** True while the car is on the driveway between the kerb and the forecourt. */
function inDriveway(x: number, z: number): boolean {
  return Math.abs(x) < DRIVEWAY_HALF + 0.9 && z < ROAD_Z - ROAD_HALF + 1.2 && z > SHAFT_Z - 2.6
}

/** True when the car is parked in the lift bay, ready for the lift to move. */
function inLiftBay(s: DriveState): boolean {
  if (!s.levelId) {
    return Math.abs(s.x) < DRIVEWAY_HALF + 0.4 && Math.abs(s.z - SHAFT_Z) < LIFT_BAY_Z
  }
  return Math.abs(s.x) < LIFT_BAY_X && Math.abs(s.z - DECK_LIFT_Z) < LIFT_BAY_Z
}

/** Keep the car on the drivable surface for wherever it currently is. */
function clampToSurface(s: DriveState): boolean {
  const beforeX = s.x
  const beforeZ = s.z

  if (!s.levelId) {
    if (inDriveway(s.x, s.z)) {
      s.x = Math.max(-DRIVEWAY_HALF + 0.12, Math.min(DRIVEWAY_HALF - 0.12, s.x))
      // Stop at the lift landing; the shaft carries the car the rest of the way.
      s.z = Math.max(SHAFT_Z - 1.6, Math.min(ROAD_Z - ROAD_HALF + 1.2, s.z))
    } else {
      s.x = Math.max(-160, Math.min(160, s.x))
      s.z = Math.max(ROAD_Z - ROAD_HALF, Math.min(ROAD_Z + ROAD_HALF, s.z))
    }
    s.y = 0.06
  } else {
    // The aisle runs the length of the deck between the end walls.
    s.x = Math.max(DECK_X_MIN, Math.min(DECK_X_MAX, s.x))
    s.z = Math.max(DECK_AISLE_Z - DECK_AISLE_HALF, Math.min(DECK_AISLE_Z + DECK_AISLE_HALF, s.z))
    s.y = deckTop(s.levelId)
  }

  return Math.abs(beforeX - s.x) > 0.0005 || Math.abs(beforeZ - s.z) > 0.0005
}

/* ------------------------------------------------------------------ */
/* Car and lift                                                         */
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

/** The lift platform the car stands on: a bronze deck with lit edges. */
function LiftPlatform({ active }: { active: boolean }) {
  return (
    <group>
      <mesh position={[0, -0.05, 0]}>
        <boxGeometry args={[4.1, 0.12, 6.5]} />
        <meshStandardMaterial color="#2f2413" roughness={0.45} metalness={0.65} />
      </mesh>
      {([
        [-1.9, 0],
        [1.9, 0],
      ] as const).map(([px]) => (
        <mesh key={px} position={[px, 0.02, 0]}>
          <boxGeometry args={[0.08, 0.03, 6.1]} />
          <meshBasicMaterial color={active ? '#ffe2ac' : '#c39a5d'} toneMapped={false} />
        </mesh>
      ))}
      <pointLight position={[0, 1.9, 0]} intensity={active ? 16 : 7} distance={9} decay={2} color="#ffd49a" />
    </group>
  )
}

/**
 * The glass car-lift shaft: two bronze guide masts and a tinted glass skin that
 * runs the full height of the stack, so a rising car reads as being *in* a lift
 * rather than floating up the façade. Only drawn while driving, to keep the
 * normal gallery view of the elevation clean.
 */
function DriveShaft() {
  const parking = FLOORS.filter((floor) => floor.zone === 'parking')
  const topLanding = parking.length > 0 ? (stackItemFor(parking[parking.length - 1].id)?.y ?? 0) : 0
  const height = topLanding + 5.2
  return (
    <group position={[0, 0, SHAFT_Z]}>
      {([-2.35, 2.35] as const).map((x) => (
        <group key={x}>
          <mesh position={[x, height / 2, 0]}>
            <boxGeometry args={[0.16, height, 0.16]} />
            <meshStandardMaterial color="#c39a5d" roughness={0.28} metalness={0.8} />
          </mesh>
          {/* A lit strip on each mast reads as the lift's position indicator. */}
          <mesh position={[x, height / 2, 0.11]}>
            <boxGeometry args={[0.05, height - 1.2, 0.03]} />
            <meshBasicMaterial color="#8a6a38" toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Tinted glass skin on the outer face, leaving the ends open to drive through. */}
      <mesh position={[0, height / 2, 3.25]}>
        <boxGeometry args={[4.6, height, 0.06]} />
        <meshStandardMaterial
          color="#9fc6d8"
          roughness={0.08}
          metalness={0.5}
          transparent
          opacity={0.14}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, height - 0.2, 0]}>
        <boxGeometry args={[5.1, 0.4, 6.9]} />
        <meshStandardMaterial color="#20313c" roughness={0.5} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.02, 3.28]}>
        <boxGeometry args={[4.4, 0.05, 0.05]} />
        <meshBasicMaterial color="#ffdca4" toneMapped={false} />
      </mesh>

      {/* A flush landing plate from the cage to the slab edge of every deck, so
          the car drives out of the lift straight onto the parking aisle. */}
      {parking.map((floor) => {
        const level = stackItemFor(floor.id)
        if (!level) return null
        return (
          <group key={floor.id} position={[0, level.y + 0.16, -1.5]}>
            <mesh>
              <boxGeometry args={[4.4, 0.2, 3.8]} />
              <meshStandardMaterial color="#22333d" roughness={0.6} metalness={0.35} />
            </mesh>
            {([-2.1, 2.1] as const).map((x) => (
              <mesh key={x} position={[x, 0.42, 0]}>
                <boxGeometry args={[0.06, 0.68, 3.8]} />
                <meshStandardMaterial
                  color="#9fc6d8"
                  roughness={0.1}
                  metalness={0.5}
                  transparent
                  opacity={0.2}
                />
              </mesh>
            ))}
            <mesh position={[0, 0.11, -1.86]}>
              <boxGeometry args={[4.2, 0.02, 0.06]} />
              <meshBasicMaterial color="#ffdca4" toneMapped={false} />
            </mesh>
            <pointLight position={[0, 1.5, 0.6]} intensity={5} distance={8} decay={2} color="#ffd9a6" />
          </group>
        )
      })}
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
  const platformRef = useRef<THREE.Group>(null)
  const state = useRef<DriveState>({
    x: START.x,
    y: 0.06,
    z: START.z,
    heading: START.heading,
    speed: 0,
    steer: 0,
    levelId: null,
    phase: 'idle',
    phaseT: 0,
    fromX: START.x,
    fromZ: START.z,
    fromY: 0.06,
    fromHeading: START.heading,
    toX: START.x,
    toZ: START.z,
    toY: 0.06,
    toHeading: START.heading,
    targetLevel: null,
    returning: false,
    cameraMode: 'chase',
    camPos: new THREE.Vector3(START.x + 9, 3.6, START.z),
    camLook: new THREE.Vector3(START.x, 1.2, START.z),
    prompt: 'Drive along Main Boulevard, then turn right into the driveway and the glass car lift.',
    promptUntil: 0,
    lastHudAt: 0,
  })

  const keys = useRef(new Set<string>())
  const tmp = useMemo(() => ({ desiredPos: new THREE.Vector3(), desiredLook: new THREE.Vector3() }), [])

  /* ---------------- Commands from keyboard and HUD ---------------- */
  useEffect(() => {
    const say = (message: string, ms = 3600) => {
      const s = state.current
      s.prompt = message
      s.promptUntil = performance.now() + ms
    }

    const beginLift = (targetLevel: string | null, returning: boolean) => {
      const s = state.current
      s.phase = 'entering'
      s.phaseT = 0
      s.targetLevel = targetLevel
      s.returning = returning
      s.speed = 0
      s.steer = 0
      s.fromX = s.x
      s.fromZ = s.z
      s.fromY = s.y
      s.fromHeading = s.heading
      // Board the cage: the shaft stands straight against the frontage, so the car
      // simply rolls (or reverses) into it without leaving the slab.
      s.toX = 0
      s.toZ = s.levelId ? DECK_LIFT_Z : SHAFT_Z
      s.toY = s.y
      s.toHeading = Math.PI
      s.prompt = returning
        ? targetLevel
          ? `Car lift descending to ${levelLabel(targetLevel)}…`
          : 'Car lift returning to the lobby…'
        : `Car lift rising to ${levelLabel(targetLevel)}…`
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
          y: 0.06,
          z: START.z,
          heading: START.heading,
          speed: 0,
          steer: 0,
          levelId: null,
          phase: 'idle' as LiftPhase,
          phaseT: 0,
          targetLevel: null,
          returning: false,
          cameraMode: s.cameraMode,
        })
        setDriveLevel(null)
        say('Car reset to Main Boulevard.')
        return
      }

      if (s.phase !== 'idle') return

      if (command === 'lift') {
        if (s.levelId) {
          if (!inLiftBay(s)) {
            say('Drive back to the lift bay at the centre of the frontage, then press E to go up.')
            return
          }
          const next = nextParking(s.levelId, 1)
          if (!next) {
            say('L17 is the top parking deck — the residences start above it.')
            return
          }
          beginLift(next, false)
          return
        }
        if (!inLiftBay(s)) {
          say('Roll through the canopy into the glass lift at the centre of the frontage, then press E.')
          return
        }
        const first = nextParking(null, 1)
        if (!first) return
        beginLift(first, false)
        return
      }

      // liftDown
      if (s.levelId) {
        if (!inLiftBay(s)) {
          say('Drive back to the lift bay at the centre of the frontage, then press Q to go down.')
          return
        }
        const prev = nextParking(s.levelId, -1)
        beginLift(prev, prev === null)
      } else {
        say('The lift is already at the lobby — roll in and press E to go up.')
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

    if (s.phase === 'entering') {
      // Ease the car into the cage.
      s.phaseT = Math.min(1, s.phaseT + dt / ENTER_SECONDS)
      const e = 1 - Math.pow(1 - s.phaseT, 3)
      s.x = s.fromX + (s.toX - s.fromX) * e
      s.z = s.fromZ + (s.toZ - s.fromZ) * e
      s.y = s.fromY
      s.heading = s.fromHeading + angleDelta(s.fromHeading, s.toHeading) * e
      s.speed = 0
      s.steer = 0
      if (s.phaseT >= 1) {
        // Ride: the cage travels inside its shaft, straight up or down.
        s.phase = 'lifting'
        s.phaseT = 0
        s.x = 0
        s.z = SHAFT_Z
        s.fromX = 0
        s.fromZ = SHAFT_Z
        s.fromY = s.y
        s.fromHeading = Math.PI
        s.heading = Math.PI
        s.toY = s.returning ? deckTop(null) : deckTop(s.targetLevel)
      }
    } else if (s.phase === 'lifting') {
      s.phaseT = Math.min(1, s.phaseT + dt / LIFT_SECONDS)
      const e = s.phaseT * s.phaseT * (3 - 2 * s.phaseT)
      s.x = 0
      s.z = SHAFT_Z
      s.y = s.fromY + (s.toY - s.fromY) * e
      s.speed = 0
      if (s.phaseT >= 1) {
        s.phase = 'alighting'
        s.phaseT = 0
        s.fromX = 0
        s.fromZ = SHAFT_Z
        s.fromY = s.toY
        s.fromHeading = Math.PI
        s.heading = Math.PI
        if (s.returning) {
          // Back at the lobby: roll out onto the forecourt, nose to the boulevard.
          s.levelId = null
          s.toY = deckTop(null)
          s.toX = 0
          s.toZ = SHAFT_Z + 4.6
          s.toHeading = 0
          setDriveLevel(null)
        } else if (s.targetLevel) {
          // Nose-first out of the cage onto the aisle; the driver turns along the
          // deck from there.
          s.levelId = s.targetLevel
          s.toY = deckTop(s.targetLevel)
          s.toX = 0
          s.toZ = DECK_LIFT_Z
          s.toHeading = Math.PI
          setDriveLevel(s.targetLevel)
        }
      }
    } else if (s.phase === 'alighting') {
      // Roll out: forward into the deck lane, or back out onto the forecourt.
      s.phaseT = Math.min(1, s.phaseT + dt / EXIT_SECONDS)
      const e = s.phaseT * s.phaseT * (3 - 2 * s.phaseT)
      s.x = s.fromX + (s.toX - s.fromX) * e
      s.z = s.fromZ + (s.toZ - s.fromZ) * e
      s.y = s.fromY + (s.toY - s.fromY) * e
      s.heading = s.fromHeading + angleDelta(s.fromHeading, s.toHeading) * e
      s.speed = 0
      s.steer = 0
      if (s.phaseT >= 1) {
        s.phase = 'idle'
        s.phaseT = 0
        s.promptUntil = 0
        s.targetLevel = null
        if (s.returning) {
          s.returning = false
          s.prompt = 'Back at the entrance. Turn out onto Main Boulevard.'
          s.promptUntil = performance.now() + 3600
        } else if (s.levelId) {
          s.prompt = `${levelLabel(s.levelId)} — drive along the deck. Return to the lift bay for E up / Q down.`
          s.promptUntil = performance.now() + 4200
        }
      }
    } else {
      /* --- Driving --- */
      const throttle = (down.has('w') || down.has('arrowup') || driveInput.forward ? 1 : 0) -
        (down.has('s') || down.has('arrowdown') || driveInput.back ? 1 : 0)
      const steerInput = (down.has('a') || down.has('arrowleft') || driveInput.left ? 1 : 0) -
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
          if (inLiftBay(s)) {
            const upText = up ? `E · lift up to ${levelLabel(up)}` : 'L17 is the top deck'
            s.prompt = `In the lift bay · ${upText}   |   ${dn ? `Q · lift down to ${levelLabel(dn)}` : 'Q · lift down to the lobby'}`
          } else {
            s.prompt = `${levelLabel(s.levelId)} · drive out into the aisle and turn along the deck — the lift bay is at the centre of this frontage`
          }
        } else if (inLiftBay(s)) {
          s.prompt = 'In the glass car lift · press E to rise to the parking decks'
        } else if (inDriveway(s.x, s.z)) {
          s.prompt = 'Roll forward into the glass car lift at the centre of the frontage, then press E'
        } else if (Math.abs(s.x) < 20) {
          s.prompt = 'Turn into the driveway ahead, through the illuminated canopy to the glass lift'
        } else {
          s.prompt = s.x > 0
            ? 'Main Boulevard · the entrance is ahead on your right'
            : 'Main Boulevard · turn around to approach the entrance from the east'
        }
        s.promptUntil = Number.POSITIVE_INFINITY
      }
    }

    /* --- Car and platform transforms --- */
    if (carRef.current) {
      carRef.current.position.set(s.x, s.y, s.z)
      carRef.current.rotation.set(0, s.heading, -s.steer * Math.min(1, Math.abs(s.speed) / 16) * 0.045)
    }
    if (platformRef.current) {
      // While lifting the platform carries the car; otherwise it rests at the
      // landing it last served (lobby or the deck the car is on).
      const riding = s.phase === 'lifting' || s.phase === 'entering'
      const restingY = s.levelId ? deckTop(s.levelId) : 0.06
      platformRef.current.position.set(0, (riding ? s.y : restingY) - 0.06, SHAFT_Z)
    }

    /* --- Camera --- */
    const fx = Math.sin(s.heading)
    const fz = Math.cos(s.heading)
    const riding = s.phase === 'entering' || s.phase === 'lifting'

    if (riding) {
      // Stand off the boulevard corner so the shaft and the rising car are both in frame.
      const camZ = s.levelId || (s.targetLevel && !s.returning) ? 30 : 31
      tmp.desiredPos.set(15, Math.max(3.6, s.y + 3.8), camZ)
      tmp.desiredLook.set(0, s.y + 1.4, s.z)
    } else if (s.cameraMode === 'bonnet') {
      tmp.desiredPos.set(s.x + fx * 1.0, s.y + 1.38, s.z + fz * 1.0)
      tmp.desiredLook.set(s.x + fx * 26, s.y + 1.1, s.z + fz * 26)
    } else {
      const dist = (s.levelId ? 7.4 : 9) + Math.min(3.2, Math.abs(s.speed) * 0.16)
      const height = (s.levelId ? 2.8 : 3.6) + Math.min(0.6, Math.abs(s.speed) * 0.03)
      tmp.desiredPos.set(s.x - fx * dist, s.y + height, s.z - fz * dist)
      tmp.desiredLook.set(s.x + fx * 6, s.y + 1.2, s.z + fz * 6)
    }

    const ease = 1 - Math.exp(-(s.phase !== 'idle' ? 5.5 : 4.4) * dt)
    s.camPos.lerp(tmp.desiredPos, ease)
    s.camLook.lerp(tmp.desiredLook, ease)
    camera.position.copy(s.camPos)
    camera.lookAt(s.camLook)

    /* --- HUD, ~12 Hz --- */
    const now = performance.now()
    if (now - s.lastHudAt > 80) {
      s.lastHudAt = now
      const atLiftGround = inLiftBay(s)
      setDriveHud({
        speed: Math.abs(s.speed) * 3.6,
        levelId: s.levelId ?? (s.phase === 'lifting' && s.targetLevel && !s.returning ? s.targetLevel : s.levelId),
        prompt: s.prompt,
        camera: s.cameraMode,
        lifting: s.phase !== 'idle',
        inLift: atLiftGround,
        heading: ((-s.heading * 180) / Math.PI + 360) % 360,
      })
    }
  })

  return (
    <group>
      <group ref={carRef} position={[START.x, 0.06, START.z]} rotation={[0, START.heading, 0]}>
        <CarBody steer={0} />
      </group>
      <DriveShaft />
      <group ref={platformRef} position={[0, 0, SHAFT_Z]}>
        <LiftPlatform active={false} />
      </group>
    </group>
  )
}
