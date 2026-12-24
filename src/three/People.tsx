import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { asset } from '../lib/assets'
import { GUARD, PEOPLE, crowd, type PersonName } from '../lib/crowd'
import { play } from '../lib/playSim'
import { useSettings } from '../lib/settings'
import { useProjectStore } from '../store/useProjectStore'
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
/** Speed at which each clip's feet stay put on the floor. */
const STRIDE = { m: 1.4, f: 1.29 }

function Figure({ model, name, pose }: { model: Model; name: PersonName | 'guard'; pose: (group: THREE.Group, dt: number) => { walking: boolean; pace: number } | null }) {
  const group = useRef<THREE.Group>(null)
  const blend = useRef(0)
  const rig = useMemo(() => {
    const mixer = new THREE.AnimationMixer(model.scene)
    const act = (clip: string) => {
      const a = mixer.clipAction(model.clips.find((c) => c.name === clip)!)
      a.time = Math.random() * a.getClip().duration
      return a
    }
    return { mixer, walk: act('walk'), idle: act('idle') }
  }, [model])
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
    rig.mixer.update(dt)
  })
  return (
    <group ref={group} visible={false}>
      <primitive object={model.scene} />
      <mesh geometry={spot} material={softShadow()} position={[0, 0.03, 0]} renderOrder={1} raycast={() => null} />
    </group>
  )
}

const CAST = [...PEOPLE.slice(0, 2), 'guard', ...PEOPLE.slice(2)] as const

export function People() {
  const on = useSettings((state) => state.people)
  const barriers = useSettings((state) => state.barriers)
  const driving = useProjectStore((state) => state.driveMode)
  const ready = useModels(CAST, driving && (on || barriers))
  useFrame((_, delta) => {
    if (!driving || !on) return
    const { index, x, y, z } = play.place()
    const walk = play.mode === 'walk'
    const c = play.car
    const car = { x: c.x, y: c.y, z: c.z, heading: c.heading, car: true }
    crowd.step(Math.min(delta, 0.05), index, walk ? { x, y, z, heading: play.person.yaw, car: false } : car, walk ? car : null)
  }, -1)
  if (!driving) return null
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
          pose={(g, dt) => {
            const { x, y, z } = play.place()
            const d = Math.hypot(x - GUARD.x, z - GUARD.z)
            if (d > 90 || Math.abs(y) > 12) return null
            // Watches the road, and turns to whoever comes close.
            const want = d < 12 ? Math.atan2(x - GUARD.x, z - GUARD.z) : -0.35
            const off = Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y))
            g.position.set(GUARD.x, 0, GUARD.z)
            g.rotation.y += off * Math.min(1, dt * 2.2)
            return { walking: false, pace: 1.3 }
          }}
        />
      )}
    </group>
  )
}
