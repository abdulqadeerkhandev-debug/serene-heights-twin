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

const MID_HEIGHT = BUILDING_HEIGHT / 2
const OVERVIEW_TARGET = new THREE.Vector3(0, MID_HEIGHT * 0.86, 0)
const OVERVIEW_OFFSET = new THREE.Vector3(96, 52, 152)
const FRONT_TARGET = new THREE.Vector3(0, MID_HEIGHT * 0.82, 0)
const FRONT_OFFSET = new THREE.Vector3(6, 14, 186)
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
  }, [cameraGoal, cameraNonce, selectedFloorId, size.width, size.height, reveal, driveMode])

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

/* ------------------------------------------------------------------ */
/* Main Boulevard, piazza, porte-cochère                               */
/* ------------------------------------------------------------------ */

const ROAD_Z = 29
const NEAR_KERB_Z = 23.2
const DRIVEWAY_HALF = 3.3

/* Site geometry, derived from the sanctioned plan: 94′ × 256′ hall, long side on the boulevard. */
const PLOT_HALF_W = 47
const PLOT_FRONT = 22.6
const PLOT_BACK = -24
const FORECOURT_Z = 25.2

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
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, glowZ]}>
        <circleGeometry args={[3.3, 26]} />
        <meshBasicMaterial
          color="#ffb870"
          transparent
          opacity={0.13}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, glowZ]}>
        <circleGeometry args={[1.25, 20]} />
        <meshBasicMaterial
          color="#ffd9a4"
          transparent
          opacity={0.16}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  )
}

function SiteContext() {
  const nearLamps = [-84, -60, -36, -12, 12, 36, 60, 84]
  const farLamps = [-72, -48, -24, 24, 48, 72]

  const trees: Array<{ x: number; z: number; s: number }> = [
    // Inside the plot, flanking the forecourt and the entrance
    { x: -44, z: 15.6, s: 1.1 },
    { x: 44, z: 15.6, s: 1.1 },
    { x: -36, z: 18.4, s: 0.95 },
    { x: 36, z: 18.4, s: 0.95 },
    { x: -30, z: -14, s: 0.9 },
    { x: 30, z: -14, s: 0.9 },
    // Boulevard sidewalks
    { x: -52, z: 19.4, s: 1.0 },
    { x: -68, z: 19.6, s: 1.08 },
    { x: -92, z: 19.4, s: 0.95 },
    { x: 52, z: 19.4, s: 1.0 },
    { x: 68, z: 19.6, s: 1.08 },
    { x: 92, z: 19.4, s: 0.95 },
    // Far sidewalk
    { x: -76, z: 37.2, s: 1.0 },
    { x: -48, z: 37.3, s: 0.95 },
    { x: 48, z: 37.3, s: 0.95 },
    { x: 76, z: 37.2, s: 1.0 },
  ]

  const crosswalks = [-30, 30]
  const dashPositions = Array.from({ length: 44 }, (_, i) => -172 + i * 8)

  return (
    <group>
      {/* Ground */}
      {/* Ground reaches past the far edge of the real Gulberg footprints (~1.4 km). */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
        <planeGeometry args={[3400, 3400]} />
        <meshStandardMaterial color="#0b202b" roughness={0.96} metalness={0.05} />
      </mesh>

      {/* Site plinth following the 256′ frontage */}
      <mesh position={[0, -0.16, (PLOT_FRONT + PLOT_BACK) / 2]}>
        <boxGeometry args={[PLOT_HALF_W * 2 + 8, 0.3, PLOT_FRONT - PLOT_BACK + 6]} />
        <meshStandardMaterial color="#0b1c26" roughness={0.88} metalness={0.12} />
      </mesh>
      {/* Gold inlay tracing the plot edge */}
      {[
        { pos: [0, 0.005, PLOT_FRONT + 2.4] as [number, number, number], size: [PLOT_HALF_W * 2 + 8, 0.02, 0.28] as [number, number, number] },
        { pos: [0, 0.005, PLOT_BACK - 1.6] as [number, number, number], size: [PLOT_HALF_W * 2 + 8, 0.02, 0.28] as [number, number, number] },
        { pos: [-(PLOT_HALF_W + 3.6), 0.005, (PLOT_FRONT + PLOT_BACK) / 2] as [number, number, number], size: [0.28, 0.02, PLOT_FRONT - PLOT_BACK] as [number, number, number] },
        { pos: [PLOT_HALF_W + 3.6, 0.005, (PLOT_FRONT + PLOT_BACK) / 2] as [number, number, number], size: [0.28, 0.02, PLOT_FRONT - PLOT_BACK] as [number, number, number] },
      ].map((edge, i) => (
        <mesh key={`plot-edge-${i}`} position={edge.pos}>
          <boxGeometry args={edge.size} />
          <meshBasicMaterial color="#b79356" transparent opacity={0.45} toneMapped={false} />
        </mesh>
      ))}

      {/* Forecourt piazza in front of the entrance */}
      <mesh position={[0, -0.02, FORECOURT_Z]}>
        <boxGeometry args={[54, 0.08, 6.2]} />
        <meshStandardMaterial color="#0e202a" roughness={0.84} metalness={0.16} />
      </mesh>
      {[-24, -18, -12, 12, 18, 24].map((x) => (
        <mesh key={`pave-${x}`} position={[x, 0.025, FORECOURT_Z]}>
          <boxGeometry args={[0.07, 0.01, 5.4]} />
          <meshBasicMaterial color="#33505f" transparent opacity={0.4} toneMapped={false} />
        </mesh>
      ))}

      {/* Driveway from the boulevard to the porte-cochère */}
      <mesh position={[0, 0.0, FORECOURT_Z + 2.6]}>
        <boxGeometry args={[DRIVEWAY_HALF * 2, 0.1, 8.4]} />
        <meshStandardMaterial color="#101c24" roughness={0.78} metalness={0.14} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`drive-edge-${side}`} position={[side * 3.08, 0.062, FORECOURT_Z + 2.6]}>
          <boxGeometry args={[0.1, 0.02, 8.1]} />
          <meshBasicMaterial color="#d8b26a" transparent opacity={0.55} toneMapped={false} />
        </mesh>
      ))}

      {/* Main Boulevard carriageway */}
      <mesh position={[0, -0.01, ROAD_Z]}>
        <boxGeometry args={[420, 0.06, 11.4]} />
        <meshStandardMaterial color="#0a1116" roughness={0.9} metalness={0.08} />
      </mesh>

      {/* Near sidewalk, split around the site frontage */}
      {[-1, 1].map((side) => (
        <mesh key={`near-walk-${side}`} position={[side * 119, 0, 20.4]}>
          <boxGeometry args={[150, 0.12, 5.7]} />
          <meshStandardMaterial color="#13232d" roughness={0.9} />
        </mesh>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={`near-kerb-${side}`} position={[side * 112.4, 0.03, NEAR_KERB_Z]}>
          <boxGeometry args={[196, 0.2, 0.34]} />
          <meshStandardMaterial color="#33434d" roughness={0.82} metalness={0.12} />
        </mesh>
      ))}
      {/* Far sidewalk + far kerb */}
      <mesh position={[0, 0, 36.4]}>
        <boxGeometry args={[420, 0.2, 3.6]} />
        <meshStandardMaterial color="#122029" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.02, 34.56]}>
        <boxGeometry args={[420, 0.2, 0.32]} />
        <meshStandardMaterial color="#33434d" roughness={0.82} metalness={0.12} />
      </mesh>

      {/* Double gold centre line */}
      {[28.86, 29.14].map((z) => (
        <mesh key={`centre-${z}`} position={[0, 0.025, z]}>
          <boxGeometry args={[420, 0.02, 0.11]} />
          <meshBasicMaterial color="#d9b46e" transparent opacity={0.62} toneMapped={false} />
        </mesh>
      ))}
      {/* Lane dividers */}
      {[26.7, 31.45].map((z) =>
        dashPositions.map((x) => (
          <mesh key={`dash-${z}-${x}`} position={[x, 0.025, z]}>
            <boxGeometry args={[2.8, 0.02, 0.1]} />
            <meshBasicMaterial color="#c3ccd1" transparent opacity={0.3} toneMapped={false} />
          </mesh>
        )),
      )}
      {/* Zebra crossings flanking the entrance */}
      {crosswalks.map((cx) =>
        Array.from({ length: 8 }, (_, i) => cx - 3.85 + i * 1.1).map((x) => (
          <mesh key={`zebra-${cx}-${x}`} position={[x, 0.025, ROAD_Z]}>
            <boxGeometry args={[0.56, 0.02, 10.2]} />
            <meshBasicMaterial color="#cfd6d8" transparent opacity={0.3} toneMapped={false} />
          </mesh>
        )),
      )}
      {[-34.6, 34.6].map((x) => (
        <mesh key={`stop-${x}`} position={[x, 0.025, 28.95]}>
          <boxGeometry args={[0.22, 0.02, 5.4]} />
          <meshBasicMaterial color="#c3ccd1" transparent opacity={0.3} toneMapped={false} />
        </mesh>
      ))}

      {/* Porte-cochère at the middle of the 256′ frontage */}
      <mesh position={[0, 1.34, 22.4]}>
        <boxGeometry args={[7.2, 2.64, 0.14]} />
        <meshStandardMaterial color="#03080c" roughness={0.35} metalness={0.4} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`portal-post-${side}`} position={[side * 3.72, 1.42, 22.44]}>
          <boxGeometry args={[0.18, 2.82, 0.22]} />
          <meshStandardMaterial color="#b08a52" roughness={0.34} metalness={0.72} />
        </mesh>
      ))}
      <mesh position={[0, 2.86, 22.44]}>
        <boxGeometry args={[7.7, 0.22, 0.26]} />
        <meshStandardMaterial color="#c39a5d" roughness={0.34} metalness={0.72} />
      </mesh>

      {/* Canopy slab */}
      <mesh position={[0, 3.6, 25.4]}>
        <boxGeometry args={[10.4, 0.3, 6.6]} />
        <meshStandardMaterial color="#152932" roughness={0.5} metalness={0.45} />
      </mesh>
      <mesh position={[0, 3.6, 28.68]}>
        <boxGeometry args={[10.46, 0.07, 0.08]} />
        <meshBasicMaterial color="#f0c983" toneMapped={false} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={`fascia-${side}`} position={[side * 5.22, 3.6, 25.4]}>
          <boxGeometry args={[0.08, 0.07, 6.64]} />
          <meshBasicMaterial color="#f0c983" toneMapped={false} />
        </mesh>
      ))}
      {[-2.6, 0, 2.6].map((x) => (
        <mesh key={`strip-${x}`} position={[x, 3.43, 25.4]}>
          <boxGeometry args={[0.12, 0.03, 5.8]} />
          <meshBasicMaterial color="#ffdca4" toneMapped={false} />
        </mesh>
      ))}

      {/* Illuminated fascia sign across the canopy, as on the developer's render */}
      <mesh position={[0, 3.6, 28.72]}>
        <boxGeometry args={[10.2, 0.34, 0.05]} />
        <meshStandardMaterial color="#0b161c" roughness={0.5} metalness={0.4} />
      </mesh>
      <Html position={[0, 3.6, 28.78]} center zIndexRange={[4, 2]} style={{ pointerEvents: 'none' }}>
        <div className="tower-sign tower-sign--canopy">
          <span className="tower-sign__mark" aria-hidden="true" />
          <strong>SERENE HEIGHTS</strong>
        </div>
      </Html>
      <pointLight position={[0, 3.2, 27.4]} intensity={10} distance={10} decay={2} color="#ffd9a0" />
      {/* Bronze columns */}
      {[-4.6, 4.6].map((x) =>
        [23.0, 28.0].map((z) => (
          <group key={`col-${x}-${z}`} position={[x, 0, z]}>
            <mesh position={[0, 0.1, 0]}>
              <cylinderGeometry args={[0.32, 0.36, 0.2, 12]} />
              <meshStandardMaterial color="#3d3427" roughness={0.5} metalness={0.5} />
            </mesh>
            <mesh position={[0, 1.82, 0]}>
              <cylinderGeometry args={[0.2, 0.23, 3.24, 12]} />
              <meshStandardMaterial color="#b48d55" roughness={0.3} metalness={0.78} />
            </mesh>
            <mesh position={[0, 3.34, 0]}>
              <cylinderGeometry args={[0.3, 0.24, 0.14, 12]} />
              <meshStandardMaterial color="#8f6f42" roughness={0.35} metalness={0.7} />
            </mesh>
          </group>
        )),
      )}
      {/* Brass bollards edging the driveway */}
      {[-1, 1].map((side) =>
        [24.2, 26.1, 28.0, 29.9].map((z) => (
          <group key={`bollard-${side}-${z}`} position={[side * 3.62, 0.05, z]}>
            <mesh position={[0, 0.35, 0]}>
              <cylinderGeometry args={[0.085, 0.11, 0.7, 10]} />
              <meshStandardMaterial color="#a9854f" roughness={0.34} metalness={0.75} />
            </mesh>
            <mesh position={[0, 0.71, 0]}>
              <sphereGeometry args={[0.09, 10, 8]} />
              <meshBasicMaterial color="#f0c983" toneMapped={false} />
            </mesh>
          </group>
        )),
      )}

      {/* Landscaped edges along the frontage */}
      {[-38, -32, 32, 38].map((x) => (
        <group key={`edge-planter-${x}`} position={[x, 0.05, 20.4]}>
          <mesh position={[0, 0.3, 0]}>
            <boxGeometry args={[4.2, 0.6, 1.5]} />
            <meshStandardMaterial color="#1b2b24" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Entrance lighting */}
      <pointLight position={[0, 3.05, 25.2]} intensity={34} distance={18} decay={2} color="#ffcb8a" />
      <pointLight position={[0, 4.6, 30.2]} intensity={22} distance={16} decay={2} color="#ffbf7a" />

      {/* Street trees */}
      {trees.map((tree, index) => (
        <SimpleTree key={index} position={[tree.x, 0, tree.z]} scale={tree.s} />
      ))}

      {/* Street lamps along both kerbs */}
      {nearLamps.map((x) => (
        <StreetLamp key={`near-lamp-${x}`} x={x} z={22.32} arm={1} glowZ={2.1} />
      ))}
      {farLamps.map((x) => (
        <StreetLamp key={`far-lamp-${x}`} x={x} z={35.86} arm={-1} glowZ={-2.0} />
      ))}
    </group>
  )
}

function SceneContent() {
  const driveMode = useProjectStore((state) => state.driveMode)
  const xray = useProjectStore((state) => state.xray)
  const reveal = useProjectStore((state) => state.reveal)
  const xrayOn = xray !== 'off' || reveal !== null
  return (
    <>
      <color attach="background" args={['#071219']} />
      {/* Fog fades distant buildings into the horizon haze; the sky dome ignores fog. */}
      <fog attach="fog" args={['#132a3a', 260, 1900]} />

      <SkyDome />
      <ProceduralEnvironment />

      <ambientLight intensity={xrayOn ? 0.42 : 0.24} color="#a9c4d6" />
      <hemisphereLight args={['#8fb6d6', '#0b141a', xrayOn ? 0.6 : 0.44]} />
      <directionalLight position={[48, 40, 60]} intensity={2.7} color="#ffd2a1" />
      <directionalLight position={[-40, 30, -20]} intensity={xrayOn ? 1.15 : 0.75} color="#6f9fd0" />
      <pointLight position={[14, 46, 18]} intensity={40} distance={42} color="#ffd79e" />

      <SiteContext />
      <GulbergContext />
      <Traffic />

      <group position={[0, 0, 0]}>
        <Tower />
      </group>

      {driveMode && <VehicleDrive />}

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
