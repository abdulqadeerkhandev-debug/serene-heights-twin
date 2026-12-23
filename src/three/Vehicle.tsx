import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { driveInput, resetDriveHud, setDriveCommandHandler, setDriveHud, type DriveCommand } from '../lib/drive'
import { useProjectStore } from '../store/useProjectStore'
import { FLOORS } from '../data/project'
import {
  clampGround,
  DRIVE_START,
  inApron,
  inCourt,
  inEntrance,
} from '../lib/driveGround'
import {
  DECK_LANDING,
  LAPS_TO_FIRST,
  RAMP_BASE_Y,
  RAMP_GRADE,
  climbPath,
  deckTopY,
} from '../lib/ramp'

/**
 * Vehicle walkthrough.
 *
 * The visitor drives a car east along the near service road in front of the
 * site (the building is on the left), turns left through the 46′ kerb cut,
 * passes under the canopy between the bronze columns, and rolls west across
 * the forecourt to the ramp apron in the west strip. Pressing E drives the car
 * up the switchback into the parking stack — one run from the forecourt to
 * L08, then deck by deck to L17 — and Q brings it back down. The climb samples
 * the same loop the ramp geometry is swept from, so the car is always on the
 * surface you can see.
 *
 * Physics is a small kinematic bicycle model — enough for believable steering
 * and braking without a physics engine. Where the car may be at street level
 * (road, kerb cut, forecourt, apron) and what stops it (kerb stones, canopy
 * columns, bollards, palms, the west planter) lives in `lib/driveGround.ts`.
 *
 * Heading convention: `heading = 0` faces +z, `rotation.y = heading`, and
 * increasing heading turns left. Forward is (sin h, 0, cos h).
 */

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
  /** While `performance.now() < promptUntil` the prompt is a transient message. */
  promptUntil: number
  /** Which zone the contextual prompt was written for, so it is rewritten on change. */
  promptKey: string | null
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
 * west and drives east past the frontage — the building is on its left. The
 * ramp is in the west service strip, at the far end of the forecourt.
 */
const START = DRIVE_START

const INITIAL_PROMPT =
  'Service road · the 46′ entrance is ahead on your left — turn in, follow the forecourt west, and press E on the ramp apron.'

/** Shortest signed angle from `a` to `b`. */
function angleDelta(a: number, b: number): number {
  let diff = b - a
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return diff
}

/** True when the car is on a deck and in the bay where the ramp meets it. */
function atDeckBay(s: DriveState): boolean {
  return Boolean(s.levelId) && s.x < DECK_BAY_X && Math.abs(s.z - DECK_AISLE_Z) < DECK_AISLE_HALF + 0.4
}

/** True when the car is at the foot of the ramp, ready to climb. */
function inLiftBay(s: DriveState): boolean {
  return !s.levelId && inApron(s.x, s.z)
}

/**
 * Speed retained after the clamp took part of the intended move away.
 *
 * A kerb met at a shallow angle only takes the sideways component, so the car
 * keeps rolling and slides along it; a head-on hit takes almost everything and
 * the car stops. (Scaling the speed by a constant on every contacting frame is
 * frame-rate dependent and, at 60 fps, stops a car that merely brushes a kerb —
 * which reads as being stuck.)
 */
function scrubSpeed(speed: number, intended: number, actual: number, dt: number): number {
  if (intended < 1e-6) return speed
  const lost = Math.max(0, 1 - actual / intended)
  if (lost <= 0) return speed
  return speed * Math.max(0.2, 1 - lost * 6 * dt)
}

/** Keep the car inside the deck's drive aisle. Returns true when it was moved. */
function clampToDeck(s: DriveState): boolean {
  const x = Math.max(DECK_X_MIN, Math.min(DECK_X_MAX, s.x))
  const z = Math.max(DECK_AISLE_Z - DECK_AISLE_HALF, Math.min(DECK_AISLE_Z + DECK_AISLE_HALF, s.z))
  const hit = Math.abs(x - s.x) > 0.0005 || Math.abs(z - s.z) > 0.0005
  s.x = x
  s.z = z
  s.y = deckTop(s.levelId)
  return hit
}

/**
 * The zone the car is in, as a short key. The contextual prompt is rewritten
 * whenever this key changes, so it always describes where the car actually is.
 */
function promptZone(s: DriveState): string {
  if (s.levelId) return atDeckBay(s) ? `bay:${s.levelId}` : `deck:${s.levelId}`
  // The apron overlaps the west end of the forecourt, so the forecourt is
  // tested first: "at the ramp apron" is for the strip in front of the portal.
  if (inCourt(s.x, s.z)) return s.x > 9 ? 'court:east' : 'court:west'
  if (inApron(s.x, s.z)) return 'apron'
  if (inEntrance(s.x, s.z)) return Math.cos(s.heading) < 0.2 ? 'gate:in' : 'gate:out'
  const east = Math.sin(s.heading) >= 0
  if (s.x < -24) return east ? 'road:approach-west' : 'road:west-facing-west'
  if (s.x > 24) return east ? 'road:past-entrance' : 'road:approach-east'
  return east ? 'road:at-gate-east' : 'road:at-gate-west'
}

/** What to tell the driver in the zone they are in. */
function zonePrompt(s: DriveState): string {
  if (s.levelId) {
    const up = nextParking(s.levelId, 1)
    const dn = nextParking(s.levelId, -1)
    if (atDeckBay(s)) {
      const upText = up ? `E · climb to ${levelLabel(up)}` : 'L17 is the top deck'
      const downText = dn ? `Q · descend to ${levelLabel(dn)}` : 'Q · descend to the forecourt'
      return `At the ramp landing · ${upText}   |   ${downText}`
    }
    return `${levelLabel(s.levelId)} · drive along the deck — ramp landing at the west end · click the tower or pick a shop floor on the right to see shops`
  }
  if (inCourt(s.x, s.z)) {
    // A car facing the road is on its way out: point it at the kerb cut
    // instead of telling it to go back to the ramp.
    if (Math.cos(s.heading) > 0.5) {
      return Math.abs(s.x) < 9
        ? 'Forecourt · straight out through the 46′ entrance, then left onto the eastbound lane'
        : 'Forecourt · the 46′ entrance is in the middle of the frontage — drive to it to leave'
    }
    return s.x > 9
      ? 'Forecourt · the ramp apron is at the west end — follow the frontage west, stop, then press E'
      : 'Forecourt · roll onto the ramp apron at the west end, stop, then press E'
  }
  if (inApron(s.x, s.z)) {
    return `At the ramp apron · press E to climb to ${levelLabel(nextParking(null, 1))} — ${LAPS_TO_FIRST} laps, ${RAMP_GRADE.toFixed(1)}% grade`
  }
  if (inEntrance(s.x, s.z)) {
    return Math.cos(s.heading) < 0.2
      ? 'Under the 46′ entrance canopy · turn left and follow the forecourt west to the ramp apron'
      : 'Out through the 46′ entrance · turn left for the eastbound service lane'
  }
  const east = Math.sin(s.heading) >= 0
  if (s.x < -24) {
    return east
      ? INITIAL_PROMPT
      : 'Service road · turn around to approach the 46′ entrance from the west'
  }
  if (s.x > 24) {
    return east
      ? 'Service road · the 46′ entrance is behind you — turn around to come back to it'
      : 'Service road · the 46′ entrance is ahead on your right'
  }
  return east
    ? 'Turn left through the 46′ entrance, then follow the forecourt west to the ramp'
    : 'Turn right through the 46′ entrance, then follow the forecourt west to the ramp'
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
    prompt: INITIAL_PROMPT,
    promptUntil: 0,
    promptKey: null,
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
      // Let the contextual prompt be rewritten once the message expires.
      s.promptKey = null
    }

    // A fresh HUD each time drive mode is entered, so nothing from a previous
    // run (level, speed, a stale prompt) is shown before the first frame.
    resetDriveHud()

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
      s.promptKey = null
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
      resetDriveHud()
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
          s.prompt = 'Back on the forecourt · drive east to the 46′ entrance and out onto the service road.'
        }
        s.promptUntil = performance.now() + 4200
        s.promptKey = null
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

      // Integrate the move, then resolve it against the ground it is allowed on.
      // On a deck that is the drive aisle; at street level it is the union of
      // road, kerb cut, forecourt and ramp apron, with the furniture solid.
      const fromX = s.x
      const fromZ = s.z
      const nextX = s.x + Math.sin(s.heading) * s.speed * dt
      const nextZ = s.z + Math.cos(s.heading) * s.speed * dt

      const intended = Math.hypot(nextX - fromX, nextZ - fromZ)

      if (s.levelId) {
        s.x = nextX
        s.z = nextZ
        if (clampToDeck(s)) {
          s.speed = scrubSpeed(s.speed, intended, Math.hypot(s.x - fromX, s.z - fromZ), dt)
        }
      } else {
        const resolved = clampGround({ x: fromX, z: fromZ }, { x: nextX, z: nextZ, heading: s.heading })
        if (resolved.hit) {
          s.speed = scrubSpeed(s.speed, intended, Math.hypot(resolved.x - fromX, resolved.z - fromZ), dt)
        }
        s.x = resolved.x
        s.z = resolved.z
        s.y = RAMP_BASE_Y
      }

      /* Contextual prompt: rewritten whenever the car enters a new zone */
      const now = performance.now()
      if (now > s.promptUntil) {
        const key = promptZone(s)
        if (key !== s.promptKey) {
          s.promptKey = key
          s.prompt = zonePrompt(s)
        }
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
        levelId: s.levelId,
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
