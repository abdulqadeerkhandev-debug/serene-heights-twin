import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { FLOORS } from '../data/project'
import { driveInput, playRequest, releaseDriveInput, resetDriveHud, setDriveCommandHandler, setDriveHud, type DriveCommand } from '../lib/drive'
import { clearLine, insideTower } from '../lib/ground'
import { liftStates } from '../lib/lifts'
import { heli, inBuilding } from '../lib/heli'
import { play, resetPlay } from '../lib/playSim'
import { ROOF_INDEX, STACK, levelIndexAt } from '../lib/towerLayout'
import { useDaylight } from '../lib/daylight'
import { unitNear } from '../lib/wayfinding'
import { useProjectStore } from '../store/useProjectStore'
import { MY_CAR, MY_COLOR } from '../lib/carModels'
import { MyCarBody, MyWheel, myLamps, useCar } from './cars'
import { onNight } from './dayNight'
import { useSettings } from '../lib/settings'
import { horn, setSoundScene, soundState } from '../lib/sound'
import { lightsNear } from '../lib/roomLights'
import { tvAt, tvOff, tvOn, useTv } from '../lib/tv'
import { announce, hush } from '../lib/voice'
import { Tv } from './Tv'

/**
 * Draws the drive and the walk that `playSim` works out, and owns the camera
 * while either is on.
 */

const EYE = 1.64
const KEYS: Record<string, 'forward' | 'back' | 'left' | 'right' | 'brake' | 'run'> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  KeyD: 'right',
  Space: 'brake',
  ShiftLeft: 'run',
  ShiftRight: 'run',
}

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

/** Let a check script read and step the live simulation in development. */
if (import.meta.env.DEV) Object.assign(window, { __play: play, __heli: heli, __lifts: liftStates, __store: useProjectStore, __set: useSettings, __sound: soundState })

export function Player() {
  const { camera, gl } = useThree()
  const car = useRef<THREE.Group>(null)
  const tilt = useRef<THREE.Group>(null)
  const wheels = useRef<Array<THREE.Group | null>>([])
  const lamp = useRef<THREE.PointLight>(null)
  const rig = useRef<THREE.Group>(null)
  const chase = useRef<'chase' | 'bonnet'>('chase')
  const spin = useRef(0)
  const hudClock = useRef(1)
  const eyeY = useRef(0)
  const step = useRef(0)
  const camPos = useMemo(() => new THREE.Vector3(), [])
  const camAt = useMemo(() => new THREE.Vector3(), [])
  const fresh = useRef(true)
  const follow = useRef({ heading: 0, dist: 7 })
  const model = useCar(MY_CAR)
  /** Where the mouse has turned the view, and the wheel's zoom. */
  const flight = useRef({ heading: 0, dist: 16 })
  const glance = useRef({ yaw: 0, pitch: 0, zoom: 1, held: false })
  const roomLamps = useRef<Array<THREE.PointLight | null>>([])
  const beams = useRef<Array<THREE.SpotLight | null>>([])
  const aims = useMemo(() => [-1, 1].map((side) => {
    const o = new THREE.Object3D()
    o.position.set(side * 1.5, 0, 15)
    return o
  }), [])
  /** Headlights follow the daylight until the driver switches them. */
  const lights = useRef<{ night: number; by: boolean | null }>({ night: 0, by: null })
  useEffect(() => onNight((night) => {
    lights.current.night = night
  }), [])
  const stopDrive = useProjectStore((state) => state.stopDrive)
  const setDriveLevel = useProjectStore((state) => state.setDriveLevel)

  useEffect(() => {
    const perspective = camera as THREE.PerspectiveCamera
    const old = { fov: perspective.fov, near: perspective.near }
    const begin = () => {
      if (playRequest.mode !== 'resume') resetPlay(playRequest.mode !== 'drive')
      if (playRequest.mode !== 'fly' && !heli.landed) heli.reset()
      // Otherwise Space would press the toolbar button that started this.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      if (playRequest.mode === 'walk') play.startWalk(playRequest.levelIndex, playRequest.unitId)
      if (playRequest.mode === 'resume') play.resume()
      if (playRequest.mode === 'fly') play.startFly()
      Object.assign(glance.current, { yaw: 0, pitch: 0, zoom: 1 })
      fresh.current = true
    }
    begin()

    const run = (command: DriveCommand) => {
      if (typeof command === 'object') play.rideTo(command.ride)
      else if (command === 'seat') {
        play.toggleSeat()
        fresh.current = true
      } else if (command === 'lift') {
        if (play.mode === 'walk') play.callLift()
        else if (play.mode === 'drive') play.driveTo(1)
      } else if (command === 'liftDown') {
        if (play.mode === 'drive') play.driveTo(-1)
      }
      else if (command === 'camera') chase.current = chase.current === 'chase' ? 'bonnet' : 'chase'
      else if (command === 'reset') {
        if (play.mode === 'fly') heli.goHome()
        else play.recover()
      }
      else if (command === 'restart') begin()
      else if (command === 'resume') {
        if (play.mode === 'walk') play.resume()
        fresh.current = true
      }
      else if (command === 'toLifts') {
        play.goToLifts()
        fresh.current = true
      } else if (command === 'toWindow') {
        if (play.goToWindow()) fresh.current = true
      } else if (command === 'tv') {
        const { index, x, z } = play.place()
        const tv = play.mode === 'walk' ? tvAt(index, x, z) : null
        if (!tv) return
        if (useTv.getState().home) tvOff()
        else {
          if (play.faceTv(tv)) fresh.current = true
          tvOn(tv.unitId)
        }
      } else if (command === 'lights') {
        const now = lights.current.by ?? lights.current.night > 0.25
        lights.current.by = !now
      } else if (command === 'exit') {
        if (play.stepOut()) fresh.current = true
        else stopDrive()
      }
      if (command === 'camera') fresh.current = true
    }
    setDriveCommandHandler(run)

    const onKey = (event: KeyboardEvent, down: boolean) => {
      if (typing(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      const walking = play.mode === 'walk'
      // In the air E and Q climb and sink, like Space and Shift.
      if (event.code === 'KeyE' || event.code === 'KeyQ') {
        const control = event.code === 'KeyE' ? 'brake' : 'run'
        if (play.mode === 'fly' || !down) driveInput[control] = down
        if (play.mode === 'fly') return
      }
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        event.preventDefault()
        const left = event.code === 'ArrowLeft'
        // Release both meanings on key-up, in case the mode changed in between.
        if (!down || walking) driveInput[left ? 'turnLeft' : 'turnRight'] = down
        if (!down || !walking) driveInput[left ? 'left' : 'right'] = down
        return
      }
      if (event.code === 'KeyB') {
        horn(down && play.mode === 'drive')
        return
      }
      const input = KEYS[event.code]
      if (input) {
        event.preventDefault()
        driveInput[input] = down
        return
      }
      if (!down || event.repeat) return
      if (event.code === 'KeyE') run('lift')
      else if (event.code === 'KeyQ') run('liftDown')
      else if (event.code === 'KeyC') run('camera')
      else if (event.code === 'KeyR') run('reset')
      else if (event.code === 'KeyF') run('seat')
      else if (event.code === 'KeyV') run('resume')
      else if (event.code === 'KeyL') run('lights')
      else if (event.code === 'KeyT') run('tv')
      else if (event.code === 'Escape') {
        // The first Esc only puts the time panel away.
        if (useDaylight.getState().open) useDaylight.setState({ open: false })
        else run('exit')
      }
      else if (/^Digit\d$/.test(event.code) && play.ridingLift()) {
        const n = Number(event.code.slice(5))
        if (n >= 1) run({ ride: n - 1 })
      }
    }
    const keyDown = (event: KeyboardEvent) => onKey(event, true)
    const keyUp = (event: KeyboardEvent) => onKey(event, false)
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', keyUp)
    window.addEventListener('blur', releaseDriveInput)

    // Drag to look round on foot
    const el = gl.domElement
    let dragging: number | null = null
    let lx = 0
    let ly = 0
    const pointerDown = (event: PointerEvent) => {
      dragging = event.pointerId
      glance.current.held = true
      lx = event.clientX
      ly = event.clientY
    }
    const pointerMove = (event: PointerEvent) => {
      if (dragging !== event.pointerId) return
      if (play.mode !== 'walk') {
        const eye = glance.current
        eye.yaw += (event.clientX - lx) * -0.006
        eye.pitch = Math.max(play.mode === 'fly' ? -0.45 : -0.12, Math.min(0.9, eye.pitch + (event.clientY - ly) * 0.004))
        lx = event.clientX
        ly = event.clientY
        return
      }
      play.person.yaw += (event.clientX - lx) * 0.0052
      play.person.look = Math.max(-1.1, Math.min(1.1, play.person.look + (event.clientY - ly) * 0.0042))
      lx = event.clientX
      ly = event.clientY
    }
    const pointerUp = () => {
      dragging = null
      glance.current.held = false
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const eye = glance.current
      eye.zoom = Math.max(play.mode === 'walk' ? 0.35 : 0.6, Math.min(play.mode === 'walk' ? 1.15 : 2.4, eye.zoom * Math.exp(event.deltaY * 0.0012)))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('pointerdown', pointerDown)
    window.addEventListener('pointermove', pointerMove)
    window.addEventListener('pointerup', pointerUp)
    window.addEventListener('pointercancel', pointerUp)

    return () => {
      setDriveCommandHandler(null)
      releaseDriveInput()
      resetDriveHud()
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('blur', releaseDriveInput)
      el.removeEventListener('pointerdown', pointerDown)
      el.removeEventListener('wheel', wheel)
      horn(false)
      hush()
      if (!heli.landed) heli.reset()
      setSoundScene({ mode: 'view', indoor: false, height: 30, speed: 0, rotor: 0 })
      window.removeEventListener('pointermove', pointerMove)
      window.removeEventListener('pointerup', pointerUp)
      window.removeEventListener('pointercancel', pointerUp)
      perspective.fov = old.fov
      perspective.near = old.near
      perspective.updateProjectionMatrix()
    }
  }, [camera, gl, stopDrive])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const walking = play.mode === 'walk'
    const flying = play.mode === 'fly'
    if (walking) play.person.yaw += ((driveInput.turnLeft ? 1 : 0) - (driveInput.turnRight ? 1 : 0)) * 1.9 * dt
    const { stickX: sx, stickY: sy } = driveInput
    if (walking) play.person.yaw -= sx * 1.7 * dt
    play.step(dt, {
      ...driveInput,
      forward: driveInput.forward || sy > 0.2,
      back: driveInput.back || sy < -0.2,
      left: driveInput.left || (!walking && sx < -0.2),
      right: driveInput.right || (!walking && sx > 0.2),
      run: driveInput.run || (!flying && sy > 0.94),
      turn: walking || sx === 0 ? undefined : -sx,
      ahead: flying && sy !== 0 ? sy : undefined,
    })

    const c = play.car
    car.current?.position.set(c.x, c.y + 0.02, c.z)
    if (car.current) car.current.rotation.y = c.heading
    if (tilt.current) tilt.current.rotation.x = -c.pitch
    spin.current += (c.speed * dt) / (model?.radius ?? 0.33)
    wheels.current.forEach((w, i) => {
      if (!w) return
      w.rotation.set(0, i < 2 ? c.steer : 0, 0)
      w.children[0].rotation.x = spin.current
    })

    // Look round from the car with the mouse; it swings back once under way
    const eye = glance.current
    if (!eye.held && Math.abs(flying ? heli.speed : c.speed) > 1.5) {
      eye.yaw *= Math.exp(-2.2 * dt)
      eye.pitch *= Math.exp(-2.2 * dt)
    }

    // Headlights, tail lamps and brake lights
    const on = !walking && (lights.current.by ?? lights.current.night > 0.25)
    myLamps.head.emissiveIntensity = on && !flying ? 3.2 : 0
    const braking = !walking && !flying && Math.abs(c.speed) > 0.3 && (driveInput.brake || (driveInput.back && c.speed > 0))
    myLamps.tail.emissiveIntensity = braking ? 3.4 : on && !flying ? 1.1 : 0
    for (const beam of beams.current) if (beam) beam.intensity = on ? (flying ? 9000 : 1500) : 0
    // The same two lamps serve the car and the helicopter, so no material recompiles.
    if (rig.current) {
      if (flying) {
        rig.current.position.set(heli.x, heli.y, heli.z)
        rig.current.rotation.set(heli.pitch + 0.42, heli.heading, 0, 'YXZ')
      } else {
        rig.current.position.set(c.x, c.y + 0.02, c.z)
        rig.current.rotation.set(-c.pitch, c.heading, 0, 'YXZ')
      }
    }
    for (const beam of beams.current) if (beam) beam.distance = flying ? 150 : 60

    const perspective = camera as THREE.PerspectiveCamera
    const fov = walking ? 66 * eye.zoom : flying ? 58 + Math.min(8, heli.speed * 0.16) : (chase.current === 'bonnet' ? 64 : 56) + Math.min(12, Math.abs(c.speed) * 0.25)
    if (Math.abs(perspective.fov - fov) > 0.1 || perspective.near !== 0.08) {
      perspective.fov = fov
      perspective.near = 0.08
      perspective.updateProjectionMatrix()
    }

    const cut = fresh.current
    fresh.current = false
    if (walking) {
      const p = play.person
      const riding = play.ridingLift()
      // Ease over stair treads; stay locked to a moving lift floor.
      eyeY.current = cut || riding || Math.abs(p.y - eyeY.current) > 1 ? p.y : eyeY.current + (p.y - eyeY.current) * Math.min(1, dt * 14)
      step.current += p.moving * dt * 13
      const bob = Math.sin(step.current) * 0.022 * p.moving
      camPos.set(p.x, eyeY.current + EYE + bob, p.z)
      camera.position.copy(camPos)
      const flat = Math.cos(p.look)
      camAt.set(p.x + Math.sin(p.yaw) * flat, camPos.y + Math.sin(p.look), p.z + Math.cos(p.yaw) * flat)
      camera.lookAt(camAt)
    } else if (flying && chase.current === 'bonnet') {
      const a = heli.heading + eye.yaw
      camera.position.set(heli.x + Math.sin(heli.heading) * 4.7, heli.y + 1.25 - Math.sin(heli.pitch) * 4.7, heli.z + Math.cos(heli.heading) * 4.7)
      camera.lookAt(camera.position.x + Math.sin(a) * 9, camera.position.y - 1.5 - Math.tan(heli.pitch) * 5 - eye.pitch * 9, camera.position.z + Math.cos(a) * 9)
      camera.rotateZ(-heli.roll * 0.7)
    } else if (flying) {
      const f = flight.current
      if (cut) f.heading = heli.heading
      f.heading += Math.atan2(Math.sin(heli.heading - f.heading), Math.cos(heli.heading - f.heading)) * (1 - Math.exp(-2.4 * dt))
      const a = f.heading + eye.yaw
      const want = (15 + Math.min(5, heli.speed * 0.1)) * eye.zoom
      const slope = 0.36 + eye.pitch
      // Come closer rather than end up inside a building
      let free = want
      for (let d = 4; d <= want; d += 1) {
        if (!inBuilding(heli.x - Math.sin(a) * d, heli.y + 1.8 + slope * d, heli.z - Math.cos(a) * d)) continue
        free = Math.max(4, d - 1)
        break
      }
      f.dist = cut ? free : f.dist + (free - f.dist) * Math.min(1, dt * (free < f.dist ? 12 : 2))
      camera.position.set(heli.x - Math.sin(a) * f.dist, heli.y + 1.8 + slope * f.dist, heli.z - Math.cos(a) * f.dist)
      camera.lookAt(heli.x + Math.sin(a) * 7, heli.y + 2.6, heli.z + Math.cos(a) * 7)
    } else if (chase.current === 'bonnet') {
      const sin = Math.sin(c.heading)
      const cos = Math.cos(c.heading)
      camera.position.set(c.x + sin * 0.9, c.y + 1.5, c.z + cos * 0.9)
      const a = c.heading + eye.yaw
      camera.lookAt(c.x + sin * 0.9 + Math.sin(a) * 9, c.y + 1.3 + Math.tan(c.pitch) * 8 - eye.pitch * 6, c.z + cos * 0.9 + Math.cos(a) * 9)
    } else {
      const inside = insideTower(c.x, c.z)
      const f = follow.current
      if (cut) f.heading = c.heading
      const behind = c.speed < -0.6 ? 0.8 : 1
      f.heading += Math.atan2(Math.sin(c.heading - f.heading), Math.cos(c.heading - f.heading)) * (1 - Math.exp(-(inside ? 4.2 : 3) * behind * dt))
      const want = (inside ? 7 : 8.8 + Math.min(3, Math.abs(c.speed) * 0.07)) * (inside ? Math.min(1, eye.zoom) : eye.zoom)
      const dx = -Math.sin(f.heading + eye.yaw)
      const dz = -Math.cos(f.heading + eye.yaw)
      const free = clearLine(c, dx, dz, want)
      const goal = Math.max(2.9, free)
      f.dist = cut ? goal : goal < f.dist ? f.dist + (goal - f.dist) * Math.min(1, dt * 14) : f.dist + (goal - f.dist) * Math.min(1, dt * 2.4)
      const up = (inside ? 2.15 : 3.1) + eye.pitch * f.dist
      const lift = up + Math.tan(c.pitch) * -f.dist * 0.55
      camPos.set(c.x + dx * f.dist, c.y + lift, c.z + dz * f.dist)
      if (inside) {
        const level = STACK[levelIndexAt(camPos.y - 1.2, 0.2)]
        if (level) camPos.y = Math.min(camPos.y, c.y + 2.5)
      }
      if (cut) camera.position.copy(camPos)
      else {
        camera.position.x = camPos.x
        camera.position.z = camPos.z
        camera.position.y += (camPos.y - camera.position.y) * Math.min(1, dt * 9)
      }
      camera.lookAt(c.x - dx * 3.4, c.y + 1.15, c.z - dz * 3.4)
    }

    const place = play.place()
    const lit = useSettings.getState().roomLights
    if (lamp.current) {
      lamp.current.position.set(place.x, place.y + 2.5, place.z)
      lamp.current.intensity = place.index === null || !lit ? 0 : 6
    }
    // The three ceiling lights nearest the visitor are real ones
    const spots = place.index === null ? [] : lightsNear(place.index, place.x, place.z)
    roomLamps.current.forEach((l, i) => {
      if (!l) return
      const s = spots[i]
      // Open floors are bigger and their concrete drinks the light
      const hall = place.index !== null && STACK[place.index].floor.zone !== 'residence'
      l.distance = hall ? 20 : 11
      l.intensity = s && lit ? (hall ? 34 : 9) : 0
      if (s) l.position.set(s.x, s.y, s.z)
    })
    setSoundScene({
      mode: play.mode,
      speed: flying ? heli.speed : c.speed,
      rotor: heli.rotor * (flying ? 1 : 1 / (1 + Math.hypot(place.x - heli.x, place.y - heli.y, place.z - heli.z) * 0.12)),
      throttle: play.mode === 'drive' && (play.auto !== null || driveInput.forward || Math.abs(sy) > 0.2),
      indoor: place.index !== null && place.index !== ROOF_INDEX,
      height: Math.max(0, place.y),
      moving: walking ? play.person.moving : 0,
      night: lights.current.night,
    })

    announce(dt)

    hudClock.current += dt
    if (hudClock.current < 0.12) return
    hudClock.current = 0
    const levelId = place.index === null ? null : FLOORS[place.index].id
    const riding = play.ridingLift()
    const ahead = riding ? null : play.liftAhead()
    const lift = riding ?? ahead
    const near = walking && play.nearCar()
    const carAt = play.carAt()
    let prompt: string | null = play.notice || null
    if (!prompt && walking) {
      if (riding) prompt = riding.target !== null ? `Going to ${STACK[riding.target].floor.code}` : 'Choose a floor below. The doors open when you arrive.'
      else if (ahead) prompt = ahead.level === place.index && ahead.target === null ? `${ahead.def.name}: walk in` : `Press E to call ${ahead.def.name.toLowerCase()}`
      else if (play.nearHeli()) prompt = 'Press F to get into the helicopter and fly'
      else if (near) prompt = 'Press F to get into your car'
    }
    if (!prompt && flying) {
      if (heli.landed) prompt = heli.rotor < 1 ? 'Starting the engine…' : 'Hold Space, or Up, to take off'
      else if (heli.auto) prompt = 'Flying back to the helipad'
      else if (heli.y < 26 && Math.hypot(heli.x, heli.z) < 90) prompt = 'Serene Heights is right beside you. Climb, or let it fly you back'
    }
    if (!prompt && play.mode === 'drive' && !play.auto) {
      if (Math.abs(c.speed) < 0.5 && place.index !== null) prompt = 'Press F to get out and walk'
      else if (place.index === null && Math.abs(c.x) < 40 && c.z < 33) prompt = 'Take the right-hand ramp in. E drives you up to parking, Q to the lower ground'
    }
    setDriveHud({
      mode: play.mode,
      speed: (flying ? heli.speed : Math.abs(c.speed)) * 3.6,
      height: flying ? Math.round(heli.y) : 0,
      landed: heli.landed,
      nearHeli: walking && play.nearHeli(),
      levelId,
      prompt,
      camera: chase.current,
      auto: flying ? heli.auto !== null : play.auto !== null,
      lights: on,
      nearCar: near,
      unitId: place.index === null || play.ridingLift() ? null : (unitNear(place.index, place.x, place.z)?.unit.id ?? null),
      tv: walking && tvAt(place.index, place.x, place.z) !== null,
      carAt: typeof carAt === 'number' ? FLOORS[carAt].id : carAt,
      lift: lift
        ? { name: lift.def.name, inside: Boolean(riding), moving: lift.target !== null, stops: lift.def.stops, level: levelIndexAt(lift.y, 0.4) }
        : null,
    })
    if (useProjectStore.getState().driveLevelId !== levelId) setDriveLevel(levelId)
  })

  return (
    <group>
      <group ref={car}>
        <group ref={tilt}>
          {model && <MyCarBody car={model} color={MY_COLOR} />}
          {model?.wheels.map(([x, z], i) => (
            <group
              key={i}
              position={[x, model.radius, z]}
              ref={(node) => {
                wheels.current[i] = node
              }}
            >
              <group>
                <group rotation={[0, x < 0 ? Math.PI : 0, 0]}>
                  <MyWheel car={model} />
                </group>
              </group>
            </group>
          ))}
        </group>
      </group>
      <group ref={rig}>
          {[-1, 1].map((side, i) => (
            <group key={side}>
              <primitive object={aims[i]} />
              <spotLight
                ref={(node) => {
                  beams.current[i] = node
                }}
                target={aims[i]}
                position={[side * 0.72, 0.68, 2.5]}
                color="#fff0d6"
                angle={0.5}
                penumbra={0.75}
                distance={60}
                decay={1.7}
                intensity={0}
              />
            </group>
          ))}
      </group>
      {[0, 1, 2].map((i) => (
        <pointLight
          key={i}
          ref={(node) => {
            roomLamps.current[i] = node
          }}
          color="#ffe0b4"
          distance={11}
          decay={1.7}
          intensity={0}
        />
      ))}
      <Tv />
      <pointLight ref={lamp} color="#ffe2b8" distance={16} decay={1.6} intensity={0} />
    </group>
  )
}
