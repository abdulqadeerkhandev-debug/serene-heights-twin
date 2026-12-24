import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { asset } from '../lib/assets'
import { heli } from '../lib/heli'
import { useProjectStore } from '../store/useProjectStore'
import { onNight } from './dayNight'

/**
 * The helicopter on the roof pad, parked or flying: `heli.ts` says where it is.
 * Nose at +z, skids on y = 0, mast on the axis, metres. Source and licence:
 * `public/assets/heli/CREDITS.md`.
 */

type Part = Array<{ geometry: THREE.BufferGeometry; material: THREE.Material }>
type Model = Record<'body' | 'main' | 'tail', Part>

const HUB = 3.848
const TAIL: [number, number, number] = [0.326, 2.322, -6.876]

const LOOK: Record<string, () => THREE.Material> = {
  white: () => new THREE.MeshPhysicalMaterial({ color: '#eeece6', roughness: 0.32, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.06, side: THREE.DoubleSide }),
  trim: () => new THREE.MeshPhysicalMaterial({ color: '#1c2025', roughness: 0.34, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
  glass: () => new THREE.MeshStandardMaterial({ color: '#0a0e11', roughness: 0.05, metalness: 0.3, envMapIntensity: 1.5, side: THREE.DoubleSide }),
  grey: () => new THREE.MeshStandardMaterial({ color: '#4c5155', roughness: 0.45, metalness: 0.5, side: THREE.DoubleSide }),
  red: () => new THREE.MeshStandardMaterial({ color: '#a01c18', roughness: 0.45, side: THREE.DoubleSide }),
}

let job: Promise<Model> | null = null
function load(): Promise<Model> {
  job ??= new GLTFLoader().loadAsync(asset('/assets/heli/helicopter.glb')).then(({ scene }) => {
    const looks = new Map<string, THREE.Material>()
    const part = (name: string): Part => {
      const out: Part = []
      scene.getObjectByName(name)?.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        const key = (o.material as THREE.Material).name
        if (!looks.has(key)) looks.set(key, (LOOK[key] ?? LOOK.grey)())
        out.push({ geometry: o.geometry, material: looks.get(key)! })
      })
      return out
    }
    return { body: part('body'), main: part('main'), tail: part('tail') }
  })
  // Let a later visit try again after a dropped connection.
  job.catch(() => {
    job = null
  })
  return job
}

const Meshes = ({ part }: { part: Part }) => part.map(({ geometry, material }, i) => <mesh key={i} geometry={geometry} material={material} castShadow raycast={() => null} />)

/** Red to its left, green to its right, white behind, as aircraft carry. */
const LAMPS: Array<[number, number, number, string]> = [
  [1.55, 1.42, -5.45, '#ff2a1c'],
  [-1.55, 1.42, -5.45, '#25e06a'],
  [0, 2.1, -7.98, '#ffffff'],
]

export function Helicopter({ raise }: { raise: number }) {
  const [model, setModel] = useState<Model | null>(null)
  const group = useRef<THREE.Group>(null)
  const main = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const blur = useRef<THREE.MeshBasicMaterial>(null)
  const beacon = useRef<THREE.Mesh>(null)
  const clock = useRef(0)
  const playing = useProjectStore((state) => state.driveMode)
  const lamps = useMemo(() => LAMPS.map(([, , , color]) => new THREE.MeshBasicMaterial({ color, toneMapped: false })), [])

  useEffect(() => {
    let live = true
    load().then(
      (m) => live && setModel(m),
      (error: unknown) => console.warn('Helicopter model', error),
    )
    return () => {
      live = false
    }
  }, [])
  useEffect(
    () =>
      onNight((night) => {
        lamps.forEach((lamp, i) => lamp.color.set(LAMPS[i][3]).multiplyScalar(0.35 + night * 1.6))
      }),
    [lamps],
  )

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    // With nobody driving, walking or flying, the rotor just runs down.
    if (!playing) heli.idle(dt)
    group.current?.position.set(heli.x, heli.y + raise, heli.z)
    group.current?.rotation.set(heli.pitch, heli.heading, heli.roll, 'YXZ')
    // Slower than life, or the screen would show the blades standing still
    const turn = heli.rotor * heli.rotor * dt
    if (main.current) main.current.rotation.y += turn * 23
    if (tail.current) tail.current.rotation.x += turn * 37
    if (blur.current) blur.current.opacity = heli.rotor * heli.rotor * 0.16
    clock.current += dt
    if (beacon.current) beacon.current.visible = heli.rotor > 0.05 && clock.current % 1.1 < 0.13
  })

  if (!model) return null
  return (
    <group ref={group}>
      <Meshes part={model.body} />
      <group ref={main} position={[0, HUB, 0]}>
        <Meshes part={model.main} />
      </group>
      <group ref={tail} position={TAIL}>
        <Meshes part={model.tail} />
      </group>
      <mesh position={[0, HUB + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.7, 5.45, 48]} />
        <meshBasicMaterial ref={blur} color="#30363a" transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {LAMPS.map(([x, y, z], i) => (
        <mesh key={i} position={[x, y, z]} material={lamps[i]} raycast={() => null}>
          <sphereGeometry args={[0.055, 10, 8]} />
        </mesh>
      ))}
      <mesh ref={beacon} position={[0, 0.42, 0.4]} visible={false} raycast={() => null}>
        <sphereGeometry args={[0.1, 12, 8]} />
        <meshBasicMaterial color="#ff3b2a" toneMapped={false} />
      </mesh>
    </group>
  )
}
