import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { Tower, stackItemFor } from './Tower'
import { useProjectStore } from '../store/useProjectStore'

const OVERVIEW_TARGET = new THREE.Vector3(0, 38, 0)
const OVERVIEW_OFFSET = new THREE.Vector3(66, 40, 124)
const FRONT_TARGET = new THREE.Vector3(0, 38, 0)
const FRONT_OFFSET = new THREE.Vector3(9, 5, 138)
const FLOOR_OFFSET = new THREE.Vector3(9.5, 6, 27)
const FLOOR_OFFSET_NARROW = new THREE.Vector3(4.2, 6.2, 30)
const FLOOR_LIFT_NARROW = 3.2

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

  const desiredPos = useRef(new THREE.Vector3())
  const desiredTarget = useRef(new THREE.Vector3())
  const animating = useRef(false)
  const lastNonce = useRef(-1)
  const initialised = useRef(false)

  useEffect(() => {
    const ctrl = controls.current
    if (!ctrl) return
    const aspect = size.width / size.height
    const aspectScale = aspectMultiplier(aspect)

    if (lastNonce.current === cameraNonce && initialised.current) return
    lastNonce.current = cameraNonce
    initialised.current = true

    const item = stackItemFor(selectedFloorId)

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
  }, [cameraGoal, cameraNonce, selectedFloorId, size.width, size.height])

  useFrame((_, delta) => {
    const ctrl = controls.current
    if (!ctrl) return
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
      minDistance={12}
      maxDistance={260}
      minPolarAngle={0.3}
      maxPolarAngle={Math.PI / 2 - 0.015}
      target={[0, 38, 0]}
    />
  )
}

interface ContextBox {
  x: number
  z: number
  w: number
  h: number
  d: number
  color: string
  accent: boolean
}

function makeContextBoxes(): ContextBox[] {
  let seed = 9041
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  const colors = ['#0c1c26', '#102430', '#0d1e29', '#132a36', '#0b1922']
  const boxes: ContextBox[] = []

  // Behind the tower
  for (let i = 0; i < 12; i += 1) {
    const x = -66 + i * 12 + (random() - 0.5) * 4
    const z = -25 - random() * 26
    boxes.push({
      x,
      z,
      w: 7 + random() * 5,
      h: 8 + random() * 22,
      d: 7 + random() * 6,
      color: colors[Math.floor(random() * colors.length)],
      accent: random() > 0.5,
    })
  }
  // Left side cluster
  for (let i = 0; i < 6; i += 1) {
    boxes.push({
      x: -32 - random() * 26,
      z: -12 + i * 8 + random() * 3,
      w: 8 + random() * 6,
      h: 7 + random() * 16,
      d: 8 + random() * 6,
      color: colors[Math.floor(random() * colors.length)],
      accent: random() > 0.55,
    })
  }
  // Far right cluster, behind the camera's initial sightline
  for (let i = 0; i < 5; i += 1) {
    boxes.push({
      x: 50 + random() * 20,
      z: -28 + i * 8 + random() * 3,
      w: 8 + random() * 5,
      h: 9 + random() * 18,
      d: 8 + random() * 5,
      color: colors[Math.floor(random() * colors.length)],
      accent: random() > 0.6,
    })
  }
  return boxes
}

function CityContext() {
  const boxes = useMemo(() => makeContextBoxes(), [])
  return (
    <group>
      {boxes.map((box, index) => (
        <group key={index} position={[box.x, 0, box.z]}>
          <mesh position={[0, box.h / 2, 0]}>
            <boxGeometry args={[box.w, box.h, box.d]} />
            <meshStandardMaterial color={box.color} roughness={0.86} metalness={0.1} />
          </mesh>
          <mesh position={[0, box.h + 0.1, 0]}>
            <boxGeometry args={[box.w * 0.72, 0.3, box.d * 0.72]} />
            <meshStandardMaterial color="#162d3a" roughness={0.8} />
          </mesh>
          {box.accent && (
            <mesh position={[box.w * 0.26, box.h * 0.58, box.d / 2 + 0.01]}>
              <boxGeometry args={[box.w * 0.36, 0.12, 0.06]} />
              <meshBasicMaterial color="#e6b26e" transparent opacity={0.55} toneMapped={false} />
            </mesh>
          )}
          {box.accent && (
            <mesh position={[-box.w * 0.12, box.h * 0.76, box.d / 2 + 0.01]}>
              <boxGeometry args={[box.w * 0.22, 0.1, 0.06]} />
              <meshBasicMaterial color="#ffd79b" transparent opacity={0.45} toneMapped={false} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  )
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

function SiteContext() {
  const trees: Array<{ x: number; z: number; s: number }> = [
    { x: -20, z: 17.2, s: 1.15 },
    { x: -26, z: 17.4, s: 0.95 },
    { x: 20, z: 17.2, s: 1.15 },
    { x: 26, z: 17.4, s: 0.95 },
    { x: -24, z: 6, s: 1.05 },
    { x: 24, z: 5.5, s: 1.0 },
    { x: -23, z: -7, s: 0.9 },
    { x: 23.5, z: -8, s: 0.9 },
  ]
  return (
    <group>
      {/* Ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
        <planeGeometry args={[520, 520]} />
        <meshStandardMaterial color="#07131a" roughness={0.96} metalness={0.05} />
      </mesh>

      {/* Plinth / site apron */}
      <mesh position={[0, -0.16, 2.5]}>
        <cylinderGeometry args={[36, 37, 0.3, 72]} />
        <meshStandardMaterial color="#0b1c26" roughness={0.88} metalness={0.12} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 2.5]}>
        <ringGeometry args={[34.2, 34.5, 96]} />
        <meshBasicMaterial color="#b79356" transparent opacity={0.4} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, -0.02, 14.5]}>
        <boxGeometry args={[42, 0.08, 18]} />
        <meshStandardMaterial color="#0e202a" roughness={0.86} metalness={0.14} />
      </mesh>

      {/* Main Boulevard */}
      <mesh position={[0, -0.01, 29]}>
        <boxGeometry args={[280, 0.06, 10.5]} />
        <meshStandardMaterial color="#080f14" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.02, 23.25]}>
        <boxGeometry args={[280, 0.08, 1.6]} />
        <meshStandardMaterial color="#15232c" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.02, 34.75]}>
        <boxGeometry args={[280, 0.08, 1.6]} />
        <meshStandardMaterial color="#15232c" roughness={0.9} />
      </mesh>
      {Array.from({ length: 29 }, (_, i) => -112 + i * 8).map((x) => (
        <mesh key={x} position={[x, 0.03, 29]}>
          <boxGeometry args={[3.4, 0.04, 0.12]} />
          <meshBasicMaterial color="#a88d58" transparent opacity={0.55} toneMapped={false} />
        </mesh>
      ))}
      {Array.from({ length: 29 }, (_, i) => -112 + i * 8).map((x) => (
        <mesh key={`side-${x}`} position={[x, 0.03, 23.8]}>
          <boxGeometry args={[3.4, 0.04, 0.07]} />
          <meshBasicMaterial color="#8ba2ae" transparent opacity={0.28} toneMapped={false} />
        </mesh>
      ))}

      {/* Street trees */}
      {trees.map((tree, index) => (
        <SimpleTree key={index} position={[tree.x, 0, tree.z]} scale={tree.s} />
      ))}

      {/* Street lamps along the boulevard */}
      {[-34, -17, 17, 34].map((x) => (
        <group key={x} position={[x, 0, 22.6]}>
          <mesh position={[0, 2.3, 0]}>
            <cylinderGeometry args={[0.055, 0.075, 4.6, 8]} />
            <meshStandardMaterial color="#33424c" roughness={0.5} metalness={0.5} />
          </mesh>
          <mesh position={[0.35, 4.55, 0]}>
            <boxGeometry args={[0.8, 0.08, 0.16]} />
            <meshStandardMaterial color="#33424c" roughness={0.5} metalness={0.5} />
          </mesh>
          <mesh position={[0.65, 4.49, 0]}>
            <boxGeometry args={[0.28, 0.04, 0.12]} />
            <meshBasicMaterial color="#ffe0a8" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

function SceneContent() {
  return (
    <>
      <color attach="background" args={['#06121a']} />
      <fog attach="fog" args={['#06121a', 140, 470]} />

      <ambientLight intensity={0.55} color="#bcd4e3" />
      <hemisphereLight args={['#b8d4e8', '#0a1218', 0.55]} />
      <directionalLight position={[36, 58, 46]} intensity={2.5} color="#ffe1bd" />
      <directionalLight position={[-34, 22, -26]} intensity={1.15} color="#76a8d6" />
      <pointLight position={[0, 18, 24]} intensity={60} distance={50} color="#ffc379" />
      <pointLight position={[14, 48, 18]} intensity={45} distance={40} color="#ffd79e" />

      <SiteContext />
      <CityContext />

      <group position={[0, 0, 0]}>
        <Tower />
      </group>

      <ContactShadows
        position={[0, 0.035, 0]}
        opacity={0.62}
        scale={82}
        blur={2.4}
        far={78}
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
      camera={{ position: [66, 78, 124], fov: 36, near: 0.5, far: 520 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.08
        gl.outputColorSpace = THREE.SRGBColorSpace
      }}
      onPointerMissed={() => clearFloor()}
      aria-label="Interactive 3D model of Serene Heights Lahore"
    >
      <SceneContent />
    </Canvas>
  )
}
