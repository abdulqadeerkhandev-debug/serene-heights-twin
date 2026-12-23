import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Html, OrbitControls } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { Tower, stackItemFor, BUILDING_HEIGHT } from './Tower'
import { Traffic } from './Traffic'
import { useProjectStore } from '../store/useProjectStore'
import { GulbergContext } from './GulbergContext'
import { VehicleDrive } from './Vehicle'
import { CarRamp } from './Ramp'
import {
  CANOPY_COLUMNS,
  ENTRANCE,
  ENTRANCE_BOLLARDS,
  ENTRANCE_PORTAL_Z,
  FAR_CARRIAGE,
  FAR_SERVICE,
  FAR_VERGE,
  FAR_WALK,
  FORECOURT_PLANTERS,
  FORECOURT_TREES,
  FRONTAGE_PALM_XS,
  FRONTAGE_PALM_Z,
  LANES,
  MEDIAN,
  NEAR_CARRIAGE,
  NEAR_SERVICE,
  NEAR_VERGE,
  PLOT,
  ROAD_EXTENT,
  TOWER_HALF_DEPTH,
  bandWidth,
} from '../lib/street'

const MID_HEIGHT = BUILDING_HEIGHT / 2
const OVERVIEW_TARGET = new THREE.Vector3(0, MID_HEIGHT * 0.86, 0)
/**
 * The camera now stands over the far service road, past the median and both
 * carriageways, so the same framing that used to sit on the old roadway has
 * moved out by the width of the new section (~28 m deeper).
 */
const OVERVIEW_OFFSET = new THREE.Vector3(98, 54, 176)
const FRONT_TARGET = new THREE.Vector3(0, MID_HEIGHT * 0.82, 0)
const FRONT_OFFSET = new THREE.Vector3(5, 15, 208)
const FLOOR_OFFSET = new THREE.Vector3(4.6, 6.6, 38)
const FLOOR_OFFSET_NARROW = new THREE.Vector3(2.8, 5.6, 33)
const FLOOR_LIFT_NARROW = 3.2
/** Level 08 sits 28 m up; for a stock reveal the camera pulls back to frame the opened stack. */
const REVEAL_OFFSET = new THREE.Vector3(34, 18, 178)
const REVEAL_OFFSET_SHALLOW = new THREE.Vector3(28, 14, 148)

const SUN_DIRECTION = new THREE.Vector3(0.52, 0.13, 0.84).normalize()
const SKY_RADIUS = 2400

function aspectMultiplier(aspect: number): number {
  if (aspect < 0.8) return 1.28
  if (aspect < 1.15) return 1.18
  if (aspect < 1.45) return 1.08
  return 1
}

function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null)
  const { camera, size } = useThree()
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const cameraGoal = useProjectStore((state) => state.cameraGoal)
  const cameraNonce = useProjectStore((state) => state.cameraNonce)
  const cameraFocus = useProjectStore((state) => state.cameraFocus)
  const reveal = useProjectStore((state) => state.reveal)
  const driveMode = useProjectStore((state) => state.driveMode)

  const desiredPos = useRef(new THREE.Vector3())
  const desiredTarget = useRef(new THREE.Vector3())
  const animating = useRef(false)
  const lastNonce = useRef(-1)
  const initialised = useRef(false)

  // The vehicle owns the camera while driving, and hands it back to the orbit
  // rig afterwards: pause the controls and re-arm the last camera goal.
  const rearm = useRef(false)
  useEffect(() => {
    const ctrl = controls.current
    if (!ctrl) return
    if (driveMode) {
      ctrl.enabled = false
      animating.current = false
      return
    }
    if (rearm.current) {
      rearm.current = false
      lastNonce.current = -1
    }
    rearm.current = true
  }, [driveMode])

  useEffect(() => {
    const ctrl = controls.current
    if (!ctrl) return
    if (driveMode) {
      ctrl.enabled = false
      return
    }
    const aspect = size.width / size.height
    const aspectScale = aspectMultiplier(aspect)

    if (lastNonce.current === cameraNonce && initialised.current) return
    lastNonce.current = cameraNonce
    initialised.current = true

    // Tap-to-zoom: frame the bay or spot that was tapped from the side the
    // visitor is already looking from, so a click in a side or rear view zooms
    // in from that side instead of snapping to a fixed front pose. OrbitControls
    // then orbits around the tapped point, because the target is moved there.
    if ((cameraGoal === 'unit' || cameraGoal === 'spot') && cameraFocus) {
      const direction = camera.position.clone().sub(ctrl.target)
      if (direction.lengthSq() < 1e-4) direction.set(0.25, 0.35, 1)
      direction.normalize()
      if (direction.y < 0.08) {
        direction.y = 0.08
        direction.normalize()
      }
      const distance = cameraFocus.distance * Math.max(1, aspectScale)
      desiredTarget.current.set(cameraFocus.x, cameraFocus.y, cameraFocus.z)
      desiredPos.current.copy(desiredTarget.current).addScaledVector(direction, distance)
      animating.current = true
      ctrl.enabled = false
      return
    }

    const item = stackItemFor(selectedFloorId)

    // A stock reveal frames the levels that hold the stock; picking one of
    // those levels (a row in the stock board) zooms to it instead.
    const revealFocus = reveal && cameraGoal === 'floor' && !(selectedFloorId && reveal.floorIds.includes(selectedFloorId))

    if (revealFocus) {
      const opened = reveal.floorIds.map((id) => stackItemFor(id)).filter(Boolean) as NonNullable<ReturnType<typeof stackItemFor>>[]
      const sorted = opened.slice().sort((a, b) => a.y - b.y)
      const lowest = sorted[0]
      const highest = sorted[sorted.length - 1]
      const span = highest.y + highest.h - lowest.y
      const midY = lowest.y + span / 2
      const shallow = sorted.length > 0 && sorted.every((entry) => entry.floor.zone !== 'residence')
      const offset = shallow ? REVEAL_OFFSET_SHALLOW : REVEAL_OFFSET
      const pull = 1 + Math.max(0, span - 12) / 48
      desiredTarget.current.set(0, midY, 0)
      desiredPos.current.copy(desiredTarget.current).addScaledVector(offset, Math.max(1, aspectScale) * Math.min(1.75, pull))
      animating.current = true
      ctrl.enabled = false
      return
    }

    if (cameraGoal === 'floor' && item) {
      const roofLift = item.floor.zone === 'roof' ? 1.3 : 0
      const targetY = item.centerY + roofLift
      if (aspect < 0.9) {
        // Portrait screens: keep the view frontal and lift the focused floor above the bottom sheet.
        desiredTarget.current.set(0, targetY - FLOOR_LIFT_NARROW, 0)
        desiredPos.current.copy(desiredTarget.current).add(FLOOR_OFFSET_NARROW)
        if (item.index === 0) desiredPos.current.y = Math.max(desiredPos.current.y, 12)
      } else {
        desiredTarget.current.set(0, targetY, 0)
        const localScale = Math.min(aspectScale, 1.25)
        desiredPos.current
          .copy(desiredTarget.current)
          .addScaledVector(FLOOR_OFFSET, localScale)
        if (item.index === 0) {
          desiredPos.current.y = Math.max(desiredPos.current.y, 11)
        }
      }
    } else if (cameraGoal === 'front') {
      desiredTarget.current.copy(FRONT_TARGET)
      desiredPos.current
        .copy(FRONT_TARGET)
        .addScaledVector(FRONT_OFFSET, Math.max(1, aspectScale))
    } else {
      desiredTarget.current.copy(OVERVIEW_TARGET)
      desiredPos.current
        .copy(OVERVIEW_TARGET)
        .addScaledVector(OVERVIEW_OFFSET, Math.max(1, aspectScale))
    }

    animating.current = true
    ctrl.enabled = false
  }, [cameraGoal, cameraNonce, cameraFocus, selectedFloorId, size.width, size.height, reveal, driveMode])

  useFrame((_, delta) => {
    const ctrl = controls.current
    if (!ctrl) return
    if (driveMode) return
    if (!initialised.current) {
      const aspectScale = aspectMultiplier(size.width / size.height)
      desiredTarget.current.copy(OVERVIEW_TARGET)
      desiredPos.current.copy(OVERVIEW_TARGET).addScaledVector(OVERVIEW_OFFSET, aspectScale)
      camera.position.copy(desiredPos.current)
      ctrl.target.copy(desiredTarget.current)
      ctrl.update()
      initialised.current = true
      lastNonce.current = cameraNonce
      return
    }
    if (!animating.current) return
    const ease = 1 - Math.exp(-3.4 * Math.min(delta, 0.05))
    camera.position.lerp(desiredPos.current, ease)
    ctrl.target.lerp(desiredTarget.current, ease)
    const positionDone = camera.position.distanceTo(desiredPos.current) < 0.15
    const targetDone = ctrl.target.distanceTo(desiredTarget.current) < 0.08
    if (positionDone && targetDone) {
      camera.position.copy(desiredPos.current)
      ctrl.target.copy(desiredTarget.current)
      animating.current = false
      ctrl.enabled = true
    }
    ctrl.update()
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={false}
      rotateSpeed={0.55}
      zoomSpeed={0.75}
      minDistance={7}
      maxDistance={320}
      minPolarAngle={0.3}
      maxPolarAngle={Math.PI / 2 - 0.015}
      target={[0, 38, 0]}
    />
  )
}

/* ------------------------------------------------------------------ */
/* Sky: shader dome that follows the camera                            */
/* ------------------------------------------------------------------ */

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uGlow;
  uniform vec3 uSunDir;
  varying vec3 vDir;

  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.62, h));
    col = mix(uBottom, col, smoothstep(-0.14, 0.015, h));
    float sun = max(dot(d, normalize(uSunDir)), 0.0);
    col += uGlow * (pow(sun, 240.0) * 1.2 + pow(sun, 10.0) * 0.36 + pow(sun, 2.0) * 0.06);
    vec3 azimuth = normalize(vec3(d.x, 0.0, d.z));
    vec3 sunAzimuth = normalize(vec3(uSunDir.x, 0.0, uSunDir.z));
    float haze = pow(max(dot(azimuth, sunAzimuth), 0.0), 3.0);
    col += uGlow * haze * smoothstep(0.34, 0.0, abs(h)) * 0.18;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function SkyDome() {
  const ref = useRef<THREE.Mesh>(null)
  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color('#06121e') },
      uHorizon: { value: new THREE.Color('#213e55') },
      uBottom: { value: new THREE.Color('#071219') },
      uGlow: { value: new THREE.Color('#ffb26b') },
      uSunDir: { value: SUN_DIRECTION.clone() },
    }),
    [],
  )

  useFrame(({ camera }) => {
    // Keep the dome centred on the camera so it never clips the far plane.
    ref.current?.position.copy(camera.position)
  })

  return (
    <mesh ref={ref} renderOrder={-100} frustumCulled={false}>
      <sphereGeometry args={[SKY_RADIUS, 32, 20]} />
      <shaderMaterial
        vertexShader={SKY_VERTEX}
        fragmentShader={SKY_FRAGMENT}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthTest={false}
        depthWrite={false}
        fog={false}
      />
    </mesh>
  )
}

/* ------------------------------------------------------------------ */
/* Image-based lighting generated locally (no CDN / network)           */
/* ------------------------------------------------------------------ */

function ProceduralEnvironment() {
  const { gl, scene } = useThree()

  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 128
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Vertical gradient: deep blue zenith → hazy horizon → dark ground bounce.
    const sky = ctx.createLinearGradient(0, 0, 0, canvas.height)
    sky.addColorStop(0, '#0b1d30')
    sky.addColorStop(0.34, '#23465f')
    sky.addColorStop(0.5, '#8a7767')
    sky.addColorStop(0.53, '#3a352f')
    sky.addColorStop(0.7, '#121820')
    sky.addColorStop(1, '#060d13')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Warm low-sun bloom on the horizon.
    const sun = ctx.createRadialGradient(174, 58, 2, 174, 58, 66)
    sun.addColorStop(0, 'rgba(255, 226, 178, 1)')
    sun.addColorStop(0.16, 'rgba(255, 184, 112, 0.8)')
    sun.addColorStop(0.5, 'rgba(240, 150, 95, 0.28)')
    sun.addColorStop(1, 'rgba(240, 150, 95, 0)')
    ctx.fillStyle = sun
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // Cool sky fill on the opposite side.
    const cool = ctx.createRadialGradient(40, 32, 2, 40, 32, 74)
    cool.addColorStop(0, 'rgba(140, 190, 235, 0.55)')
    cool.addColorStop(1, 'rgba(140, 190, 235, 0)')
    ctx.fillStyle = cool
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const texture = new THREE.CanvasTexture(canvas)
    texture.mapping = THREE.EquirectangularReflectionMapping
    texture.colorSpace = THREE.SRGBColorSpace
    texture.needsUpdate = true

    const pmrem = new THREE.PMREMGenerator(gl)
    const target = pmrem.fromEquirectangular(texture)
    scene.environment = target.texture
    scene.environmentIntensity = 0.55

    return () => {
      scene.environment = null
      scene.environmentIntensity = 1
      target.dispose()
      texture.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])

  return null
}

function SimpleTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 1.3, 0]}>
        <cylinderGeometry args={[0.12, 0.18, 2.6, 7]} />
        <meshStandardMaterial color="#5f4b38" roughness={0.95} />
      </mesh>
      <mesh position={[0, 3.2, 0]}>
        <icosahedronGeometry args={[1.05, 1]} />
        <meshStandardMaterial color="#2e503d" roughness={0.95} />
      </mesh>
      <mesh position={[0.55, 2.7, 0.25]}>
        <icosahedronGeometry args={[0.72, 1]} />
        <meshStandardMaterial color="#3f654d" roughness={0.95} />
      </mesh>
    </group>
  )
}

/**
 * Date palm: the tree the film uses to line the whole frontage. A single trunk
 * and one merged crown of drooping fronds, so eight of them along the kerb
 * cost very little.
 */
function Palm({ x, z, scale = 1 }: { x: number; z: number; scale?: number }) {
  const { crown, trunk } = useMemo(() => {
    const fronds = 9
    const positions: number[] = []
    const normals: number[] = []
    for (let i = 0; i < fronds; i += 1) {
      const angle = (i / fronds) * Math.PI * 2
      const lift = 0.25 + (i % 3) * 0.16
      const len = 2.5 + (i % 2) * 0.35
      // A frond is a bent ribbon: three segments from the crown, arcing outward.
      let px = 0
      let py = 0
      let pz = 0
      for (let s = 0; s < 3; s += 1) {
        const t = (s + 1) / 3
        const nx = Math.cos(angle) * len * t
        const nz = Math.sin(angle) * len * t
        const ny = (lift * t - t * t * 0.9) * len * 0.62
        const w = 0.3 * (1 - t * 0.65)
        const sx = -Math.sin(angle) * w
        const sz = Math.cos(angle) * w
        positions.push(px + sx, py, pz + sz, nx, ny, nz, px - sx, py, pz - sz)
        positions.push(nx, ny, nz, nx - sx, ny + 0.02, nz - sz, px - sx, py, pz - sz)
        normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0)
        px = nx
        py = ny
        pz = nz
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    return { crown: geometry, trunk: new THREE.CylinderGeometry(0.16, 0.24, 7.2, 7) }
  }, [])
  return (
    <group position={[x, 0, z]} scale={scale}>
      <mesh geometry={trunk} position={[0, 3.6, 0]}>
        <meshStandardMaterial color="#5c4a37" roughness={0.95} />
      </mesh>
      <mesh geometry={crown} position={[0, 7.1, 0]}>
        <meshStandardMaterial color="#2b4a36" roughness={0.92} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

/* ------------------------------------------------------------------ */
/* Main Boulevard, the two service roads, the plot access               */
/* ------------------------------------------------------------------ */

/**
 * The section is drawn from `src/lib/street.ts`, which is the single source of
 * truth for every band: plot, forecourt, near service road, verge, near
 * carriageway, planted median, far carriageway, verge, far service road, far
 * footpath. The film's tracking shots run along the near service road, so that
 * is the surface a car actually drives on — the carriageways beyond it carry
 * through traffic.
 */
const ASPHALT = '#0a1116'
const ASPHALT_LIGHT = '#101c24'
const PAVING = '#13232d'
const PAVING_WARM = '#1a2a2e'
const KERB = '#3b4448'
const VERGE = '#152a22'

/**
 * Boulevard lamp column: a tapered mast, a single arm reaching over the
 * carriageway, and a warm pool on the tarmac. `arm` is the direction the arm
 * reaches along z, so the same component serves the near footpath (arm +1), the
 * centre median (arm +1, longer glow) and the far footpath (arm −1).
 */
function StreetLamp({
  x,
  z,
  arm,
  glowZ,
}: {
  x: number
  z: number
  /** Direction the arm reaches over the road along z (+1 towards +z). */
  arm: 1 | -1
  glowZ: number
}) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.14, 0.18, 0.4, 8]} />
        <meshStandardMaterial color="#1c2a33" roughness={0.6} metalness={0.5} />
      </mesh>
      <mesh position={[0, 2.5, 0]}>
        <cylinderGeometry args={[0.055, 0.085, 4.6, 8]} />
        <meshStandardMaterial color="#33434e" roughness={0.45} metalness={0.55} />
      </mesh>
      <mesh position={[0, 4.78, arm * 0.42]}>
        <boxGeometry args={[0.09, 0.09, 0.95]} />
        <meshStandardMaterial color="#33434e" roughness={0.45} metalness={0.55} />
      </mesh>
      <mesh position={[0, 4.7, arm * 0.82]}>
        <boxGeometry args={[0.34, 0.1, 0.24]} />
        <meshStandardMaterial color="#2a3943" roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[0, 4.63, arm * 0.82]}>
        <boxGeometry args={[0.26, 0.05, 0.18]} />
        <meshBasicMaterial color="#ffe2ae" toneMapped={false} />
      </mesh>
      {/* Warm pool of light on the tarmac */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, arm * 0.9 + glowZ * 0.5]}>
        <circleGeometry args={[Math.abs(glowZ) + 1.6, 24]} />
        <meshBasicMaterial color="#ffd9a0" transparent opacity={0.07} depthWrite={false} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 4.5, arm * 0.8]} intensity={7} distance={13} decay={2} color="#ffd8a4" />
    </group>
  )
}

/** Lane dashes along a band, skipping the entrance cut. */
function laneDashes(z: number, opacity = 0.3) {
  const out: Array<{ x: number; key: string }> = []
  for (let x = -ROAD_EXTENT + 6; x < ROAD_EXTENT; x += 8) {
    if (Math.abs(x) < ENTRANCE.halfWidth + 2.5) continue
    out.push({ x, key: `d-${z}-${x}` })
  }
  return out.map(({ x, key }) => (
    <mesh key={key} position={[x, 0.03, z]}>
      <boxGeometry args={[3.1, 0.02, 0.1]} />
      <meshBasicMaterial color="#c3ccd1" transparent opacity={opacity} toneMapped={false} />
    </mesh>
  ))
}

function SiteContext() {
  /** Lamps along the near footpath and the median. */
  const nearLamps = [-132, -104, -76, -48, 34, 62, 90, 118]
  const farLamps = [-120, -92, -64, 46, 74, 102]
  const trees: Array<{ x: number; z: number; s: number }> = [
    // Inside the plot, flanking the forecourt and the entrance (shared with the
    // drive walkthrough, which stops the car at them)
    ...FORECOURT_TREES.map((tree) => ({ x: tree.x, z: tree.z, s: tree.scale })),
    { x: -30, z: -14, s: 0.9 },
    { x: 30, z: -14, s: 0.9 },
    // Near verge between the service road and the carriageway
    { x: -96, z: 32.4, s: 0.95 },
    { x: -66, z: 32.4, s: 0.95 },
    { x: 60, z: 32.4, s: 0.95 },
    { x: 92, z: 32.4, s: 0.95 },
    // Median planting
    { x: -84, z: 42.4, s: 0.8 },
    { x: -52, z: 42.4, s: 0.8 },
    { x: 52, z: 42.4, s: 0.8 },
    { x: 84, z: 42.4, s: 0.8 },
    // Far footpath
    { x: -78, z: 62.6, s: 1.0 },
    { x: -46, z: 62.6, s: 0.95 },
    { x: 48, z: 62.6, s: 0.95 },
    { x: 78, z: 62.6, s: 1.0 },
  ]

  const crosswalks = [-ENTRANCE.halfWidth - 7, ENTRANCE.halfWidth + 7]

  return (
    <group>
      {/* Ground reaches past the far edge of the real Gulberg footprints (~1.4 km). */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
        <planeGeometry args={[3400, 3400]} />
        <meshStandardMaterial color="#0b202b" roughness={0.96} metalness={0.05} />
      </mesh>

      {/* Site plinth following the 256′ frontage */}
      <mesh position={[0, -0.16, (PLOT.front + PLOT.back) / 2]}>
        <boxGeometry args={[PLOT.halfWidth * 2 + 8, 0.3, PLOT.front - PLOT.back + 6]} />
        <meshStandardMaterial color="#0b1c26" roughness={0.88} metalness={0.12} />
      </mesh>
      {/* Gold inlay tracing the plot edge */}
      {[
        { pos: [0, 0.005, PLOT.front + 1.2], size: [PLOT.halfWidth * 2 + 8, 0.02, 0.26] },
        { pos: [0, 0.005, PLOT.back - 1.6], size: [PLOT.halfWidth * 2 + 8, 0.02, 0.28] },
        { pos: [-(PLOT.halfWidth + 3.6), 0.005, (PLOT.front + PLOT.back) / 2], size: [0.28, 0.02, PLOT.front - PLOT.back] },
        { pos: [PLOT.halfWidth + 3.6, 0.005, (PLOT.front + PLOT.back) / 2], size: [0.28, 0.02, PLOT.front - PLOT.back] },
      ].map((edge, i) => (
        <mesh key={`plot-edge-${i}`} position={edge.pos as [number, number, number]}>
          <boxGeometry args={edge.size as [number, number, number]} />
          <meshBasicMaterial color="#b79356" transparent opacity={0.45} toneMapped={false} />
        </mesh>
      ))}

      {/* Grade forecourt between the slab face and the kerb, with the entrance
          cut through it so the driveway reads as a way in rather than paving. */}
      {[-1, 1].map((side) => {
        const inner = ENTRANCE.halfWidth
        const outer = PLOT.halfWidth
        const width = outer - inner
        return (
          <mesh key={`forecourt-${side}`} position={[side * (inner + width / 2), -0.01, (TOWER_HALF_DEPTH + PLOT.front) / 2]}>
            <boxGeometry args={[width, 0.08, PLOT.front - TOWER_HALF_DEPTH]} />
            <meshStandardMaterial color={PAVING_WARM} roughness={0.86} metalness={0.14} />
          </mesh>
        )
      })}
      {/* Pavement joints across the forecourt */}
      {[-36, -30, -24, -18, 18, 24, 30, 36].map((x) => (
        <mesh key={`pave-${x}`} position={[x, 0.032, (TOWER_HALF_DEPTH + PLOT.front) / 2]}>
          <boxGeometry args={[0.07, 0.01, PLOT.front - TOWER_HALF_DEPTH - 1.2]} />
          <meshBasicMaterial color="#3a5563" transparent opacity={0.35} toneMapped={false} />
        </mesh>
      ))}

      {/* The 46′ entrance: driveway from the kerb cut to the canopy */}
      <mesh position={[0, 0.005, (TOWER_HALF_DEPTH + PLOT.front) / 2]}>
        <boxGeometry args={[ENTRANCE.halfWidth * 2, 0.1, PLOT.front - TOWER_HALF_DEPTH]} />
        <meshStandardMaterial color="#0e1a21" roughness={0.8} metalness={0.16} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`entrance-edge-${side}`} position={[side * (ENTRANCE.halfWidth - 0.1), 0.06, (TOWER_HALF_DEPTH + PLOT.front) / 2]}>
          <boxGeometry args={[0.12, 0.02, PLOT.front - TOWER_HALF_DEPTH - 0.4]} />
          <meshBasicMaterial color="#d8b26a" transparent opacity={0.6} toneMapped={false} />
        </mesh>
      ))}

      {/* ── Near service road ─────────────────────────────────────────── */}
      <mesh position={[0, -0.01, (NEAR_SERVICE.from + NEAR_SERVICE.to) / 2]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.06, bandWidth(NEAR_SERVICE)]} />
        <meshStandardMaterial color={ASPHALT} roughness={0.9} metalness={0.08} />
      </mesh>
      {/* Broad paved drop-off apron in front of the entrance, as in the film */}
      <mesh position={[0, 0.004, NEAR_SERVICE.from + 2.2]}>
        <boxGeometry args={[ENTRANCE.halfWidth * 2 + 10, 0.02, 4.2]} />
        <meshStandardMaterial color={ASPHALT_LIGHT} roughness={0.84} metalness={0.14} />
      </mesh>

      {/* Near footpath: the paving a visitor walks on between kerb and shopfront */}
      <mesh position={[0, 0.005, PLOT.front - 0.1]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.11, 1.4]} />
        <meshStandardMaterial color={PAVING} roughness={0.9} />
      </mesh>
      {/* Kerb, broken at the entrance cut */}
      {[-1, 1].map((side) => {
        const inner = ENTRANCE.halfWidth
        return (
          <mesh key={`near-kerb-${side}`} position={[side * (inner + (ROAD_EXTENT - inner) / 2), 0.04, PLOT.front]}>
            <boxGeometry args={[ROAD_EXTENT - inner, 0.22, 0.34]} />
            <meshStandardMaterial color={KERB} roughness={0.82} metalness={0.12} />
          </mesh>
        )
      })}
      {/* Kerb nosing catches the sun along the whole frontage */}
      {[-1, 1].map((side) => (
        <mesh key={`kerb-lip-${side}`} position={[side * (ENTRANCE.halfWidth + (ROAD_EXTENT - ENTRANCE.halfWidth) / 2), 0.16, PLOT.front]}>
          <boxGeometry args={[ROAD_EXTENT - ENTRANCE.halfWidth, 0.03, 0.36]} />
          <meshBasicMaterial color="#7d878c" transparent opacity={0.5} toneMapped={false} />
        </mesh>
      ))}

      {/* Lane markings on the near service road, gap at the entrance */}
      {laneDashes(NEAR_SERVICE.from + bandWidth(NEAR_SERVICE) / 2, 0.24)}

      {/* ── Verge, near carriageway, median ──────────────────────────── */}
      <mesh position={[0, -0.005, (NEAR_VERGE.from + NEAR_VERGE.to) / 2]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.09, bandWidth(NEAR_VERGE)]} />
        <meshStandardMaterial color={VERGE} roughness={0.94} />
      </mesh>
      <mesh position={[0, -0.01, (NEAR_CARRIAGE.from + NEAR_CARRIAGE.to) / 2]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.06, bandWidth(NEAR_CARRIAGE)]} />
        <meshStandardMaterial color={ASPHALT} roughness={0.9} metalness={0.08} />
      </mesh>
      {laneDashes(LANES.nearCarriageOuter + 1.9, 0.3)}

      {/* Planted median, raised with a kerb both sides */}
      <mesh position={[0, 0.07, (MEDIAN.from + MEDIAN.to) / 2]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.22, bandWidth(MEDIAN)]} />
        <meshStandardMaterial color={VERGE} roughness={0.92} />
      </mesh>
      {[MEDIAN.from, MEDIAN.to].map((z) => (
        <mesh key={`median-kerb-${z}`} position={[0, 0.11, z]}>
          <boxGeometry args={[ROAD_EXTENT * 2, 0.26, 0.24]} />
          <meshStandardMaterial color={KERB} roughness={0.82} metalness={0.1} />
        </mesh>
      ))}

      {/* ── Far carriageway, verge, far service road, far footpath ───── */}
      <mesh position={[0, -0.01, (FAR_CARRIAGE.from + FAR_CARRIAGE.to) / 2]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.06, bandWidth(FAR_CARRIAGE)]} />
        <meshStandardMaterial color={ASPHALT} roughness={0.9} metalness={0.08} />
      </mesh>
      {laneDashes(LANES.farCarriageInner + 1.9, 0.3)}

      <mesh position={[0, -0.005, (FAR_VERGE.from + FAR_VERGE.to) / 2]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.1, bandWidth(FAR_VERGE)]} />
        <meshStandardMaterial color={KERB} roughness={0.9} />
      </mesh>
      <mesh position={[0, -0.01, (FAR_SERVICE.from + FAR_SERVICE.to) / 2]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.06, bandWidth(FAR_SERVICE)]} />
        <meshStandardMaterial color={ASPHALT} roughness={0.9} metalness={0.08} />
      </mesh>
      {laneDashes(LANES.farServiceInner + 1.95, 0.22)}
      <mesh position={[0, 0.005, (FAR_WALK.from + FAR_WALK.to) / 2]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.12, bandWidth(FAR_WALK)]} />
        <meshStandardMaterial color={PAVING} roughness={0.9} />
      </mesh>
      {/* Far kerb */}
      <mesh position={[0, 0.04, FAR_WALK.from]}>
        <boxGeometry args={[ROAD_EXTENT * 2, 0.22, 0.32]} />
        <meshStandardMaterial color={KERB} roughness={0.82} metalness={0.12} />
      </mesh>

      {/* Zebra crossings either side of the entrance, across all four lanes */}
      {crosswalks.map((cx) =>
        Array.from({ length: 8 }, (_, i) => cx - 3.85 + i * 1.1).map((x) => (
          <mesh key={`zebra-${cx}-${x}`} position={[x, 0.032, (NEAR_CARRIAGE.from + FAR_CARRIAGE.to) / 2]}>
            <boxGeometry args={[0.56, 0.02, FAR_CARRIAGE.to - NEAR_CARRIAGE.from - 1.2]} />
            <meshBasicMaterial color="#cfd6d8" transparent opacity={0.26} toneMapped={false} />
          </mesh>
        )),
      )}
      {/* Stop bars on the approach to each crossing */}
      {crosswalks.map((cx) => (
        <mesh key={`stop-${cx}`} position={[cx + 4.4, 0.032, (NEAR_CARRIAGE.from + NEAR_CARRIAGE.to) / 2]}>
          <boxGeometry args={[0.2, 0.02, bandWidth(NEAR_CARRIAGE) - 0.8]} />
          <meshBasicMaterial color="#c3ccd1" transparent opacity={0.28} toneMapped={false} />
        </mesh>
      ))}

      {/* ── Porte-cochère and the 46′ entrance canopy ─────────────────── */}
      <mesh position={[0, 1.34, ENTRANCE_PORTAL_Z]}>
        <boxGeometry args={[ENTRANCE.halfWidth * 2 - 4, 2.64, 0.14]} />
        <meshStandardMaterial color="#03080c" roughness={0.35} metalness={0.4} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`portal-post-${side}`} position={[side * 3.72, 1.42, ENTRANCE.canopyFrom - 0.16]}>
          <boxGeometry args={[0.18, 2.82, 0.22]} />
          <meshStandardMaterial color="#a9834f" roughness={0.34} metalness={0.72} />
        </mesh>
      ))}
      <mesh position={[0, 2.86, ENTRANCE.canopyFrom - 0.16]}>
        <boxGeometry args={[8.1, 0.22, 0.26]} />
        <meshStandardMaterial color="#bd9356" roughness={0.34} metalness={0.72} />
      </mesh>

      {/* Canopy slab over the drop-off, deeper than before so it reads at street level */}
      <mesh position={[0, ENTRANCE.canopyY, (ENTRANCE.canopyFrom + ENTRANCE.canopyTo) / 2]}>
        <boxGeometry args={[ENTRANCE.halfWidth * 2 + 2.4, 0.3, ENTRANCE.canopyTo - ENTRANCE.canopyFrom]} />
        <meshStandardMaterial color="#152932" roughness={0.5} metalness={0.45} />
      </mesh>
      {/* Lit fascia round the canopy edge */}
      {[
        { pos: [0, ENTRANCE.canopyY, ENTRANCE.canopyTo] as [number, number, number], size: [ENTRANCE.halfWidth * 2 + 2.5, 0.07, 0.08] as [number, number, number] },
        { pos: [0, ENTRANCE.canopyY, ENTRANCE.canopyFrom] as [number, number, number], size: [ENTRANCE.halfWidth * 2 + 2.5, 0.07, 0.08] as [number, number, number] },
        { pos: [-(ENTRANCE.halfWidth + 1.15), ENTRANCE.canopyY, (ENTRANCE.canopyFrom + ENTRANCE.canopyTo) / 2] as [number, number, number], size: [0.08, 0.07, ENTRANCE.canopyTo - ENTRANCE.canopyFrom] as [number, number, number] },
        { pos: [ENTRANCE.halfWidth + 1.15, ENTRANCE.canopyY, (ENTRANCE.canopyFrom + ENTRANCE.canopyTo) / 2] as [number, number, number], size: [0.08, 0.07, ENTRANCE.canopyTo - ENTRANCE.canopyFrom] as [number, number, number] },
      ].map((edge, i) => (
        <mesh key={`canopy-lit-${i}`} position={edge.pos}>
          <boxGeometry args={edge.size} />
          <meshBasicMaterial color="#f0c983" toneMapped={false} />
        </mesh>
      ))}
      {/* Soffit lines under the canopy */}
      {[-4.4, 0, 4.4].map((x) => (
        <mesh key={`soffit-${x}`} position={[x, ENTRANCE.canopyY - 0.17, (ENTRANCE.canopyFrom + ENTRANCE.canopyTo) / 2]}>
          <boxGeometry args={[0.12, 0.03, ENTRANCE.canopyTo - ENTRANCE.canopyFrom - 0.8]} />
          <meshBasicMaterial color="#ffdca4" toneMapped={false} />
        </mesh>
      ))}

      {/* Illuminated fascia sign on the canopy face */}
      <mesh position={[0, ENTRANCE.canopyY, ENTRANCE.canopyTo + 0.04]}>
        <boxGeometry args={[11.4, 0.4, 0.06]} />
        <meshStandardMaterial color="#0b161c" roughness={0.5} metalness={0.4} />
      </mesh>
      <Html position={[0, ENTRANCE.canopyY, ENTRANCE.canopyTo + 0.09]} center zIndexRange={[4, 2]} style={{ pointerEvents: 'none' }}>
        <div className="tower-sign tower-sign--canopy">
          <span className="tower-sign__mark" aria-hidden="true" />
          <strong>SERENE HEIGHTS</strong>
        </div>
      </Html>
      <pointLight position={[0, ENTRANCE.canopyY - 0.6, (ENTRANCE.canopyFrom + ENTRANCE.canopyTo) / 2]} intensity={16} distance={14} decay={2} color="#ffd9a0" />

      {/* Bronze columns carrying the canopy (positions shared with the drive rules:
          the car threads the 8 m lane between them) */}
      {CANOPY_COLUMNS.map(({ x, z }, index) => (
        <group key={`col-${index}`} position={[x, 0, z]}>
          <mesh position={[0, 0.1, 0]}>
            <cylinderGeometry args={[0.3, 0.34, 0.2, 12]} />
            <meshStandardMaterial color="#3d3427" roughness={0.5} metalness={0.5} />
          </mesh>
          <mesh position={[0, ENTRANCE.canopyY / 2, 0]}>
            <cylinderGeometry args={[0.19, 0.22, ENTRANCE.canopyY - 0.3, 12]} />
            <meshStandardMaterial color="#ab854f" roughness={0.3} metalness={0.78} />
          </mesh>
          <mesh position={[0, ENTRANCE.canopyY - 0.24, 0]}>
            <cylinderGeometry args={[0.28, 0.23, 0.14, 12]} />
            <meshStandardMaterial color="#8a6a42" roughness={0.35} metalness={0.7} />
          </mesh>
        </group>
      ))}

      {/* Brass bollards edging the entrance driveway */}
      {ENTRANCE_BOLLARDS.map(({ x, z }, index) => (
        <group key={`bollard-${index}`} position={[x, 0.05, z]}>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.085, 0.11, 0.7, 10]} />
            <meshStandardMaterial color="#a9854f" roughness={0.34} metalness={0.75} />
          </mesh>
          <mesh position={[0, 0.71, 0]}>
            <sphereGeometry args={[0.09, 10, 8]} />
            <meshBasicMaterial color="#f0c983" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Landscaped edges and the palm line along the frontage */}
      {FORECOURT_PLANTERS.map((planter) => (
        <group key={`edge-planter-${planter.x}`} position={[planter.x, 0.05, planter.z]}>
          <mesh position={[0, 0.3, 0]}>
            <boxGeometry args={[planter.halfWidth * 2, 0.6, planter.halfDepth * 2]} />
            <meshStandardMaterial color="#1b2b24" roughness={0.9} />
          </mesh>
        </group>
      ))}
      {FRONTAGE_PALM_XS.map((x) => (
        <Palm key={`palm-${x}`} x={x} z={FRONTAGE_PALM_Z} scale={x % 8 === 0 ? 1.08 : 0.94} />
      ))}

      {/* Entrance and forecourt lighting */}
      <pointLight position={[0, 3.05, 14]} intensity={26} distance={18} decay={2} color="#ffcb8a" />
      <pointLight position={[0, 4.4, PLOT.front - 1]} intensity={18} distance={16} decay={2} color="#ffbf7a" />

      {/* Street trees */}
      {trees.map((tree, index) => (
        <SimpleTree key={index} position={[tree.x, 0, tree.z]} scale={tree.s} />
      ))}

      {/* Street lamps along the near footpath and the median */}
      {nearLamps.map((x) => (
        <StreetLamp key={`near-lamp-${x}`} x={x} z={PLOT.front - 0.9} arm={1} glowZ={1.9} />
      ))}
      {farLamps.map((x) => (
        <StreetLamp key={`far-lamp-${x}`} x={x} z={FAR_WALK.from - 0.7} arm={-1} glowZ={-1.9} />
      ))}
      {/* Median lamp columns, shorter, lighting both carriageways */}
      {[-62, 20, 70].map((x) => (
        <StreetLamp key={`median-lamp-${x}`} x={x} z={(MEDIAN.from + MEDIAN.to) / 2} arm={1} glowZ={-4.2} />
      ))}
    </group>
  )
}

function SceneContent() {
  const driveMode = useProjectStore((state) => state.driveMode)
  const xray = useProjectStore((state) => state.xray)
  const reveal = useProjectStore((state) => state.reveal)
  const xrayOn = xray !== 'off' || reveal !== null
  // X-ray (outside the car) is a blueprint: the street drops away and the
  // tower is drawn as a black-and-white line model you can orbit and tap.
  // Inside the car the street stays, so the tower lines float over the drive.
  const blueprint = xray !== 'off' && !driveMode

  return (
    <>
      <color attach="background" args={[blueprint ? '#02070b' : '#071219']} />
      {/* Fog fades distant buildings into the horizon haze; the sky dome ignores fog. */}
      {!blueprint && <fog attach="fog" args={['#132a3a', 260, 1900]} />}

      {!blueprint && <SkyDome />}
      {!blueprint && <ProceduralEnvironment />}

      <ambientLight intensity={blueprint ? 0.1 : xrayOn ? 0.42 : 0.24} color="#a9c4d6" />
      <hemisphereLight args={['#8fb6d6', '#0b141a', blueprint ? 0.12 : xrayOn ? 0.6 : 0.44]} />
      <directionalLight position={[48, 40, 60]} intensity={blueprint ? 0.2 : 2.7} color="#ffd2a1" />
      <directionalLight position={[-40, 30, -20]} intensity={blueprint ? 0.1 : xrayOn ? 1.15 : 0.75} color="#6f9fd0" />
      {!blueprint && <pointLight position={[14, 46, 18]} intensity={40} distance={42} color="#ffd79e" />}

      {blueprint ? (
        <gridHelper args={[420, 42, '#16303f', '#0b1c26']} position={[0, 0.01, 0]} />
      ) : (
        <>
          <SiteContext />
          <GulbergContext />
          <Traffic />
        </>
      )}

      <group position={[0, 0, 0]}>
        <Tower />
      </group>

      {!blueprint && <CarRamp />}

      {driveMode && <VehicleDrive />}

      {!blueprint && (
        <ContactShadows
          position={[0, 0.035, 0]}
          opacity={0.62}
          scale={110}
          blur={2.6}
          far={96}
          resolution={512}
          color="#020609"
          frames={1}
        />
      )}

      <CameraRig />
    </>
  )
}

export function TowerScene() {
  const clearFloor = useProjectStore((state) => state.clearFloor)
  return (
    <Canvas
      className="tower-canvas"
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
      camera={{ position: [96, 96, 186], fov: 38, near: 0.8, far: 2600 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.08
        gl.outputColorSpace = THREE.SRGBColorSpace
      }}
      onPointerMissed={() => {
        const state = useProjectStore.getState()
        if (!state.driveMode) clearFloor()
      }}
      aria-label="Interactive 3D model of Serene Heights Lahore"
    >
      <SceneContent />
    </Canvas>
  )
}
