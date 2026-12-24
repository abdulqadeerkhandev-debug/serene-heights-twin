import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { OPEN_GAP, Tower } from './Tower'
import { Traffic } from './Traffic'
import { useProjectStore } from '../store/useProjectStore'
import { cameraById, useCctv } from '../lib/cctv'
import { hfov, vfov } from '../lib/cameraPlan'
import { Barriers } from './Barriers'
import { Daylight } from './Daylight'
import { District } from './District'
import { Liberty } from './Liberty'
import { GulbergContext } from './GulbergContext'
import { People } from './People'
import { Player } from './Player'
import { RecordSource } from './RecordSource'
import { Site } from './Site'
import { clearShow, cutToFront, setFrontAim, stepShow, useShow } from '../lib/showcase'
import { BUILDING_HEIGHT, FRONT_FACE, TOWER_Z, stackItemFor } from '../lib/towerLayout'

/**
 * Camera poses. The narrow 94′ front faces +z, so the standard view is the
 * three-quarter one from across the boulevard, which shows the front and the
 * long right-hand side together, as the developer's perspective render does.
 */
const OVERVIEW_TARGET = new THREE.Vector3(0, BUILDING_HEIGHT * 0.5, -12)
const OVERVIEW_OFFSET = new THREE.Vector3(94, 16, 146)
const FRONT_TARGET = new THREE.Vector3(0, BUILDING_HEIGHT * 0.52, FRONT_FACE)
setFrontAim(FRONT_TARGET.y)
// Just above level: the controls never look up from below, so a lower eye would not arrive.
const FRONT_OFFSET = new THREE.Vector3(0, 2.6, 146)
const FLOOR_OFFSET = new THREE.Vector3(38, 9, 62)
/** An opened floor is read from above, through the gap over it. */
const OPEN_OFFSET = new THREE.Vector3(56, 44, 56)

/** The opening view: the front door at eye level, with the shops, the people and the guard. */
const DOOR_FOV = 52
function doorPose(aspect: number, target: THREE.Vector3, position: THREE.Vector3): void {
  const tall = aspect < 0.9
  target.set(tall ? 1 : 0, tall ? 10.5 : 6.3, FRONT_FACE)
  position.set(tall ? 3 : 2.5, 3.4, FRONT_FACE + 27)
}

function aspectMultiplier(aspect: number): number {
  if (aspect < 0.8) return 1.28
  if (aspect < 1.15) return 1.18
  if (aspect < 1.45) return 1.08
  return 1
}

const HOME_FOV = 38

function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null)
  const { camera, size } = useThree()
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const cameraGoal = useProjectStore((state) => state.cameraGoal)
  const cameraNonce = useProjectStore((state) => state.cameraNonce)
  const cameraFocus = useProjectStore((state) => state.cameraFocus)
  const driveMode = useProjectStore((state) => state.driveMode)
  const xrayOn = useProjectStore((state) => state.xray !== 'off')

  const desiredPos = useRef(new THREE.Vector3())
  const desiredTarget = useRef(new THREE.Vector3())
  const animating = useRef(false)
  const desiredFov = useRef(HOME_FOV)
  const lastNonce = useRef(-1)
  const initialised = useRef(false)

  // Stopped by a touch: the visitor has the camera, from exactly where it is.
  useEffect(
    () =>
      useShow.subscribe((now, was) => {
        const ctrl = controls.current
        if (!ctrl || now.leg !== null || was.leg === null || useProjectStore.getState().driveMode) return
        animating.current = false
        if (now.close) {
          // In a room, look round from the spot instead of swinging through walls.
          const ahead = ctrl.target.clone().sub(camera.position).setLength(1.2)
          ctrl.minDistance = 0.6
          ctrl.maxDistance = 1.8
          ctrl.target.copy(camera.position).add(ahead)
        }
        desiredFov.current = (camera as THREE.PerspectiveCamera).fov
        ctrl.enabled = true
      }),
    [camera],
  )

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

    // Through a security camera, the picture is as wide as its lens makes it.
    const eye = cameraGoal === 'cctv' ? cameraById(useCctv.getState().id) : undefined
    const lens = camera as THREE.PerspectiveCamera
    let fov = cameraGoal === 'entrance' ? (aspect < 0.9 ? 66 : DOOR_FOV) : HOME_FOV
    if (eye) {
      const up = eye.spec.kind === 'fisheye' ? 1.75 : vfov(eye.spec)
      const across = eye.spec.kind === 'fisheye' ? 2.2 : hfov(eye.spec)
      fov = THREE.MathUtils.radToDeg(aspect >= 16 / 9 ? up : 2 * Math.atan(Math.tan(across / 2) / aspect))
    }
    const near = eye ? 0.1 : 0.8
    // The lens changes as the camera glides, except through a security camera.
    const cut = eye !== undefined || lens.near !== near || !initialised.current
    desiredFov.current = fov
    if (cut) {
      lens.fov = fov
      lens.near = near
      lens.updateProjectionMatrix()
    }

    if (lastNonce.current === cameraNonce && initialised.current) return
    ctrl.minDistance = 7
    ctrl.maxDistance = 320
    if (useShow.getState().leg === null || cameraGoal !== 'front') clearShow()
    const first = !initialised.current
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
      // Into an opened floor, stay under the levels raised above it.
      const low = xrayOn ? 0.42 : 0.08
      if (direction.y < low || (xrayOn && direction.y > 0.6)) {
        direction.y = 0
        direction.normalize()
        direction.y = xrayOn ? 0.55 : low
        direction.normalize()
      }
      const distance = Math.min(cameraFocus.distance * Math.max(1, aspectScale), xrayOn ? OPEN_GAP * 1.5 : Infinity)
      desiredTarget.current.set(cameraFocus.x, cameraFocus.y, cameraFocus.z)
      desiredPos.current.copy(desiredTarget.current).addScaledVector(direction, distance)
      animating.current = true
      ctrl.enabled = false
      return
    }

    if (cameraGoal === 'network' && cameraFocus?.from) {
      const target = desiredTarget.current.set(cameraFocus.x, cameraFocus.y, cameraFocus.z)
      desiredPos.current.set(...cameraFocus.from).sub(target).multiplyScalar(Math.max(1, aspectScale)).add(target)
      animating.current = true
      ctrl.enabled = false
      return
    }
    if (cameraGoal === 'cctv' && cameraFocus?.from) {
      desiredTarget.current.set(cameraFocus.x, cameraFocus.y, cameraFocus.z)
      desiredPos.current.set(...cameraFocus.from)
      // Cut straight to it: gliding there would pass through the walls.
      camera.position.copy(desiredPos.current)
      ctrl.target.copy(desiredTarget.current)
      animating.current = false
      ctrl.update()
      camera.lookAt(desiredTarget.current)
      ctrl.enabled = false
      return
    }

    const item = stackItemFor(selectedFloorId)
    if (cameraGoal === 'floor' && item) {
      desiredTarget.current.set(0, item.centerY, xrayOn ? TOWER_Z : -4)
      // On a phone the detail sheet covers the lower part, so aim a little low.
      if (aspect < 0.9) desiredTarget.current.y -= xrayOn ? 14 : 5
      desiredPos.current.copy(desiredTarget.current).addScaledVector(xrayOn ? OPEN_OFFSET : FLOOR_OFFSET, aspect < 0.9 ? 1.5 : Math.min(aspectScale, 1.25))
      desiredPos.current.y = Math.max(desiredPos.current.y, 5)
    } else if (cameraGoal === 'entrance') {
      doorPose(aspect, desiredTarget.current, desiredPos.current)
      if (first) {
        // Start a few steps back and walk up to it.
        camera.position.copy(desiredPos.current).add(new THREE.Vector3(3, 2.5, 13))
        ctrl.target.copy(desiredTarget.current)
      }
    } else if (cameraGoal === 'front') {
      desiredTarget.current.copy(FRONT_TARGET)
      desiredPos.current
        .copy(FRONT_TARGET)
        .addScaledVector(FRONT_OFFSET, Math.max(1, aspectScale))
      if (useShow.getState().leg !== null && cutToFront()) {
        camera.position.copy(desiredPos.current)
        ctrl.target.copy(desiredTarget.current)
        lens.fov = fov
        lens.updateProjectionMatrix()
      }
    } else {
      desiredTarget.current.copy(OVERVIEW_TARGET)
      desiredPos.current
        .copy(OVERVIEW_TARGET)
        .addScaledVector(OVERVIEW_OFFSET, Math.max(1, aspectScale))
    }

    animating.current = true
    ctrl.enabled = false
  }, [camera, cameraGoal, cameraNonce, cameraFocus, selectedFloorId, size.width, size.height, driveMode, xrayOn])

  useFrame((_, delta) => {
    const ctrl = controls.current
    if (!ctrl) return
    if (driveMode) return
    if (!initialised.current) {
      const aspectScale = aspectMultiplier(size.width / size.height)
      if (useProjectStore.getState().cameraGoal === 'entrance') doorPose(size.width / size.height, desiredTarget.current, desiredPos.current)
      else {
        desiredTarget.current.copy(OVERVIEW_TARGET)
        desiredPos.current.copy(OVERVIEW_TARGET).addScaledVector(OVERVIEW_OFFSET, aspectScale)
      }
      camera.position.copy(desiredPos.current)
      ctrl.target.copy(desiredTarget.current)
      ctrl.update()
      initialised.current = true
      lastNonce.current = cameraNonce
      return
    }
    const lens = camera as THREE.PerspectiveCamera
    const eye = camera.position
    const show = stepShow(Math.min(delta, 0.05), [eye.x, eye.y, eye.z], !animating.current)
    if (show) {
      ctrl.enabled = false
      camera.position.set(...show.eye)
      ctrl.target.set(...show.at)
      camera.lookAt(ctrl.target)
      // Upright screens see less to the sides, so open the lens in rooms.
      const fov = show.fov > 40 && size.width < size.height ? show.fov * 1.2 : show.fov
      desiredFov.current = fov
      if (lens.fov !== fov || lens.near !== show.near) {
        lens.fov = fov
        lens.near = show.near
        lens.updateProjectionMatrix()
      }
      return
    }
    if (Math.abs(lens.fov - desiredFov.current) > 0.02) {
      lens.fov += (desiredFov.current - lens.fov) * (1 - Math.exp(-3.4 * Math.min(delta, 0.05)))
      lens.updateProjectionMatrix()
    }
    if (!animating.current) return
    if (useCctv.getState().looking) return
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
      target={[0, 36, -12]}
    />
  )
}

function SceneContent() {
  // The network views stand the glass tower on clean ground, without the city.
  const plain = useCctv((state) => state.on && state.view !== 'cameras')
  const driveMode = useProjectStore((state) => state.driveMode)
  return (
    <>
      <Daylight />
      <Site />
      <group visible={!plain || driveMode}>
        <District />
        <Liberty />
        <GulbergContext />
        <Traffic />
        <Barriers />
        <People />
      </group>
      <Tower />
      {driveMode && <Player />}
      <CameraRig />
      <RecordSource />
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
      shadows
      camera={{ position: [96, 96, 186], fov: 38, near: 0.8, far: 5200 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 0.92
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
