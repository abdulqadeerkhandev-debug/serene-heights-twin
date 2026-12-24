import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { asset } from '../lib/assets'
import { GUARD, PEOPLE, crowd, serviceRoad, type PersonName } from '../lib/crowd'
import { clearLine } from '../lib/ground'
import { showEye, useShow } from '../lib/showcase'
import { heli } from '../lib/heli'
import { play } from '../lib/playSim'
import { useSettings } from '../lib/settings'
import { useProjectStore } from '../store/useProjectStore'
import { guardGreets, talkTo, talkToGuard, useTalk } from '../lib/voice'
import { softShadow } from './Furniture'

/**
 * People near the visitor, from the Microsoft Rocketbox library (MIT). Loaded
 * one after another once somebody drives or walks, so the first view of the
 * tower never waits for them. Credits: `public/assets/people/CREDITS.md`.
 */

interface Model {
  scene: THREE.Group
  clips: THREE.AnimationClip[]
}
const models = new Map<string, Promise<Model>>()
function load(name: string): Promise<Model> {
  let job = models.get(name)
  if (!job) {
    job = new GLTFLoader().loadAsync(asset(`/assets/people/${name}.glb`)).then(({ scene, animations }) => {
      scene.traverse((o) => {
        const mesh = o as THREE.SkinnedMesh
        if (!mesh.isMesh) return
        mesh.raycast = () => null
        // The bounds are of the pose with arms out; leave room for a stride.
        if (mesh.isSkinnedMesh) {
          mesh.computeBoundingSphere()
          if (mesh.boundingSphere) mesh.boundingSphere.radius *= 1.3
        }
      })
      return { scene, clips: animations }
    })
    job.catch(() => models.delete(name))
    models.set(name, job)
  }
  return job
}

/** Load in order, handing each one over as it arrives. */
function useModels(names: readonly string[], want: boolean): Map<string, Model> {
  const [ready, setReady] = useState<Map<string, Model>>(new Map())
  useEffect(() => {
    if (!want) return undefined
    let live = true
    const next = async () => {
      for (const name of names) {
        if (!live) return
        try {
          const model = await load(name)
          if (live) setReady((old) => (old.has(name) ? old : new Map(old).set(name, model)))
        } catch (error) {
          console.warn(`${name} did not load`, error)
        }
      }
    }
    void next()
    return () => {
      live = false
    }
  }, [names, want])
  return ready
}

const spot = new THREE.PlaneGeometry(0.85, 0.85).rotateX(-Math.PI / 2)
/** Nobody answers through a wall. */
function inSight(p: THREE.Vector3): boolean {
  const from = play.place()
  if (Math.abs(p.y - from.y) > 2.5) return false
  const d = Math.hypot(p.x - from.x, p.z - from.z)
  // From the car, start past its own bodywork.
  return d < 1.5 || clearLine(from, (p.x - from.x) / d, (p.z - from.z) / d, d - 0.6, 0.02) >= d - 0.9
}

const touch = new THREE.CapsuleGeometry(0.36, 1.15, 2, 8)
const unseen = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
/** Speed at which each clip's feet stay put on the floor. */
const STRIDE = { m: 1.4, f: 1.29 }

function Figure({ model, name, pose, onTalk }: { model: Model; name: PersonName | 'guard'; onTalk: () => void; pose: (group: THREE.Group, dt: number) => { walking: boolean; pace: number; salute?: boolean } | null }) {
  const group = useRef<THREE.Group>(null)
  const blend = useRef(0)
  const said = useTalk((state) => (state.who === name ? state.text : null))
  const tap = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 6 || !group.current?.visible) return
    const driving = useProjectStore.getState().driveMode
    if (event.distance > (driving ? 18 : 70) || (driving && !inSight(group.current.position))) return
    event.stopPropagation()
    onTalk()
  }
  const raised = useRef(0)
  const rig = useMemo(() => {
    const mixer = new THREE.AnimationMixer(model.scene)
    const act = (clip: string) => {
      const a = mixer.clipAction(model.clips.find((c) => c.name === clip)!)
      a.time = Math.random() * a.getClip().duration
      return a
    }
    return { mixer, walk: act('walk'), idle: act('idle'), arm: name === 'guard' ? saluteArm(model.scene) : null }
  }, [model, name])
  useEffect(() => {
    rig.walk.play()
    rig.idle.play()
    return () => void rig.mixer.stopAllAction()
  }, [rig])
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    const dt = Math.min(delta, 0.05)
    const now = pose(g, dt)
    g.visible = now !== null
    if (!now) return
    blend.current += ((now.walking ? 1 : 0) - blend.current) * Math.min(1, dt * 6)
    rig.walk.setEffectiveWeight(blend.current)
    rig.idle.setEffectiveWeight(1 - blend.current)
    const women = name === 'hijab' || name === 'cardigan' || name === 'jacket'
    rig.walk.setEffectiveTimeScale(now.pace / (women ? STRIDE.f : STRIDE.m))
    rig.arm?.rest()
    rig.mixer.update(dt)
    raised.current += ((now.salute ? 1 : 0) - raised.current) * Math.min(1, dt * 7)
    rig.arm?.raise(raised.current)
  })
  return (
    <group ref={group} visible={false}>
      <primitive object={model.scene} />
      <mesh geometry={spot} material={softShadow()} position={[0, 0.03, 0]} renderOrder={1} raycast={() => null} />
      <mesh
        geometry={touch}
        material={unseen}
        position={[0, 0.92, 0]}
        onClick={tap}
        onPointerOver={(event) => {
          if (group.current?.visible && event.distance < 70) document.body.style.cursor = 'pointer'
        }}
        onPointerOut={() => {
          document.body.style.cursor = ''
        }}
      />
      {said && (
        <Html position={[0, 2.02, 0]} center zIndexRange={[6, 0]} style={{ pointerEvents: 'none' }}>
          <p className="speech">{said}</p>
        </Html>
      )}
    </group>
  )
}

/**
 * A salute with the right arm, laid over whatever the body is doing: upper arm
 * out at shoulder height, forearm and hand back to the peak of the cap.
 */
function saluteArm(scene: THREE.Group) {
  const find = (bone: string) => scene.getObjectByName(`Bip01_${bone}`)!
  const [upper, fore, hand, head] = ['R_UpperArm', 'R_Forearm', 'R_Hand', 'Head'].map(find)
  const finger = hand.children.find((c) => /Finger2/.test(c.name)) ?? hand.children[0]
  const bones = [upper, fore, hand]
  const kept = bones.map((b) => b.quaternion.clone())
  let moved = false
  const [a, b, want] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  const [body, turn, world, parent] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]
  const still = new THREE.Quaternion()
  /** Turn `bone` so that `child` lies along `want`, by the share `k`. */
  const aim = (bone: THREE.Object3D, child: THREE.Object3D, k: number) => {
    bone.updateWorldMatrix(true, true)
    bone.getWorldPosition(a)
    child.getWorldPosition(b)
    turn.setFromUnitVectors(b.sub(a).normalize(), want.normalize())
    turn.slerpQuaternions(still, turn.clone(), k)
    bone.getWorldQuaternion(world)
    bone.parent!.getWorldQuaternion(parent)
    bone.quaternion.copy(parent.invert().multiply(turn.multiply(world)))
  }
  return {
    /** Put the bones back before the clip plays on: it only writes what changes. */
    rest() {
      if (moved) bones.forEach((bone, i) => bone.quaternion.copy(kept[i]))
      moved = false
    },
    raise(k: number) {
      if (k < 0.01) return
      bones.forEach((bone, i) => kept[i].copy(bone.quaternion))
      moved = true
      scene.getWorldQuaternion(body)
      aim(upper, fore, (want.set(-0.88, 0.06, 0.42).applyQuaternion(body), k))
      const temple = () => {
        head.updateWorldMatrix(true, false)
        head.getWorldPosition(want)
        return want.add(b.set(-0.1, 0.13, 0.13).applyQuaternion(body))
      }
      fore.updateWorldMatrix(true, false)
      temple().sub(fore.getWorldPosition(a))
      aim(fore, hand, k)
      hand.updateWorldMatrix(true, false)
      temple().sub(hand.getWorldPosition(a))
      if (want.length() < 0.05) want.set(0.6, 0.5, 0).applyQuaternion(body)
      if (finger) aim(hand, finger, k)
    },
  }
}

/** Where the visitor counts as standing while they look from outside. */
const WATCHING = { x: 1, y: 0, z: 40, heading: Math.PI, car: false }

const CAST = [...PEOPLE.slice(0, 2), 'guard', ...PEOPLE.slice(2)] as const

export function People() {
  const on = useSettings((state) => state.people)
  const barriers = useSettings((state) => state.barriers)
  const driving = useProjectStore((state) => state.driveMode)
  const front = useProjectStore((state) => state.stageView === '3d')
  const [settled, setSettled] = useState(false)
  useEffect(() => {
    // Let the building appear first.
    const id = window.setTimeout(() => setSettled(true), 900)
    return () => window.clearTimeout(id)
  }, [])
  const active = driving || (front && settled)
  const post = useRef({ met: false, hold: 0 })
  const ready = useModels(CAST, active && (on || barriers))
  useFrame((_, delta) => {
    if (!active || !on) return
    if (!driving) {
      const { index } = useShow.getState()
      crowd.step(Math.min(delta, 0.05), index, index === null ? WATCHING : { ...showEye, heading: 0, car: false }, null)
      return
    }
    const { index, x, y, z } = play.place()
    const walk = play.mode !== 'drive'
    const c = play.car
    const car = { x: c.x, y: c.y, z: c.z, heading: c.heading, car: true, speed: walk ? 0 : c.speed, route: play.route() }
    crowd.step(Math.min(delta, 0.05), index, walk ? { x, y, z, heading: play.mode === 'fly' ? heli.heading : play.person.yaw, car: false } : car, walk ? car : null)
  }, -1)
  if (!active) return null
  const guard = ready.get('guard')
  return (
    <group>
      {on &&
        crowd.walkers.map((w) => {
          const model = ready.get(w.name)
          return (
            model && (
              <Figure
                key={w.name}
                name={w.name}
                model={model}
                onTalk={() => talkTo(w, !driving)}
                pose={(g) => {
                  if (!w.show) return null
                  g.position.set(w.x, w.y, w.z)
                  g.rotation.y = w.yaw
                  return w
                }}
              />
            )
          )
        })}
      {barriers && guard && (
        <Figure
          name="guard"
          model={guard}
          onTalk={talkToGuard}
          pose={(g, dt) => {
            const { x, y, z } = driving ? play.place() : WATCHING
            const d = Math.hypot(x - GUARD.x, z - GUARD.z)
            if (d > 90 || Math.abs(y) > 12) return null
            const duty = post.current
            const inCar = driving && play.mode === 'drive'
            if (driving && d < (inCar ? 13 : 7) && !duty.met) {
              duty.met = true
              guardGreets(inCar)
            } else if (!driving || d > 28) duty.met = false
            // Salutes the visitor's car, and the ones that go by on the service road
            const passing = (inCar && d < 13 && Math.abs(play.car.speed) > 0.3) || serviceRoad.some((car) => Math.abs(car.x - GUARD.x) < 8)
            duty.hold = passing ? 1.1 : Math.max(0, duty.hold - dt)
            // Watches the road, and turns to whoever comes close.
            const want = d < 12 ? Math.atan2(x - GUARD.x, z - GUARD.z) : -0.35
            const off = Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y))
            g.position.set(GUARD.x, 0, GUARD.z)
            g.rotation.y += off * Math.min(1, dt * 2.2)
            return { walking: false, pace: 1.3, salute: duty.hold > 0 }
          }}
        />
      )}
    </group>
  )
}
