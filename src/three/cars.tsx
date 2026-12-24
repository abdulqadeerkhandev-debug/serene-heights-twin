import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { asset } from '../lib/assets'
import type { CarName } from '../lib/carModels'
import { onNight } from './dayNight'

/**
 * Cars. Each `.car` file holds one model twice: detailed for close up and light
 * for a distance, sorted by material. Nose at +z, wheels standing on y = 0,
 * metres. Sources and licences: `public/assets/cars/CREDITS.md`.
 */

type Role = 'paint' | 'glass' | 'dark' | 'metal' | 'head' | 'tail'
type RoleSet = Partial<Record<Role, THREE.BufferGeometry>>

export interface CarAsset {
  name: CarName
  length: number
  height: number
  /** Wheel radius, and each wheel's x and z: front pair first. */
  radius: number
  wheels: Array<[number, number]>
  body: RoleSet
  wheel: RoleSet
  /** Whole car, wheels on: detailed and light. */
  near: RoleSet
  far: RoleSet
}

interface Head {
  length: number
  height: number
  radius: number
  wheels: Array<[number, number]>
  parts: Array<{ part: 'body' | 'wheel' | 'bodyLo' | 'wheelLo'; role: Role; nv: number; ni: number; wide: boolean }>
}

function decode(name: CarName, buffer: ArrayBuffer): CarAsset {
  const size = new Uint32Array(buffer, 0, 1)[0]
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))) as Head
  const sets: Record<string, RoleSet> = { body: {}, wheel: {}, bodyLo: {}, wheelLo: {} }
  let at = 4 + size
  const take = (bytes: number) => {
    const from = at
    at += Math.ceil(bytes / 4) * 4
    return from
  }
  for (const { part, role, nv, ni, wide } of head.parts) {
    const packed = new Int16Array(buffer, take(nv * 8), nv * 4)
    const pos = new Float32Array(nv * 3)
    for (let i = 0; i < nv; i += 1) for (let k = 0; k < 3; k += 1) pos[i * 3 + k] = (packed[i * 4 + k] / 32767) * 3
    const bytes = new Int8Array(buffer, take(nv * 4), nv * 4)
    const nor = new Float32Array(nv * 3)
    for (let i = 0; i < nv; i += 1) for (let k = 0; k < 3; k += 1) nor[i * 3 + k] = bytes[i * 4 + k] / 127
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    if (role === 'dark' || role === 'metal') g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buffer, take(nv * 4), nv * 4), 4, true))
    g.setIndex(new THREE.BufferAttribute(wide ? new Uint32Array(buffer, take(ni * 4), ni) : new Uint16Array(buffer, take(ni * 2), ni), 1))
    sets[part][role] = g
  }
  const { radius, wheels } = head
  const whole = (body: RoleSet, wheel: RoleSet): RoleSet => {
    const out: RoleSet = { ...body }
    for (const role of Object.keys(wheel) as Role[]) {
      const four = wheels.map(([x, z]) => wheel[role]!.clone().rotateY(x < 0 ? Math.PI : 0).translate(x, radius, z))
      out[role] = mergeGeometries(body[role] ? [body[role]!, ...four] : four)!
    }
    return out
  }
  return { ...head, name, body: sets.body, wheel: sets.wheel, near: whole(sets.body, sets.wheel), far: whole(sets.bodyLo, sets.wheelLo) }
}

const loaded = new Map<CarName, CarAsset>()
const waiting = new Map<CarName, Promise<CarAsset>>()

function loadCar(name: CarName): Promise<CarAsset> {
  let job = waiting.get(name)
  if (!job) {
    job = fetch(asset(`/assets/cars/${name}.car`))
      .then((response) => {
        if (!response.ok) throw new Error(`Car model ${name}: ${response.status}`)
        return response.arrayBuffer()
      })
      .then((buffer) => {
        const car = decode(name, buffer)
        loaded.set(name, car)
        return car
      })
    // Let a later car of this kind try again after a dropped connection.
    job.catch(() => waiting.delete(name))
    waiting.set(name, job)
  }
  return job
}

export function useCar(name: CarName): CarAsset | null {
  const [, refresh] = useState(0)
  useEffect(() => {
    if (loaded.has(name)) return undefined
    let live = true
    loadCar(name).then(
      () => live && refresh((n) => n + 1),
      (error: unknown) => console.warn(error),
    )
    return () => {
      live = false
    }
  }, [name])
  return loaded.get(name) ?? null
}

/* ------------------------------------------------------------------ */
/* Materials                                                            */
/* ------------------------------------------------------------------ */

const paintWith = (color: string) => new THREE.MeshPhysicalMaterial({ color, metalness: 0.35, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.25, side: THREE.DoubleSide })
const glassy = new THREE.MeshStandardMaterial({ color: '#0a0e11', roughness: 0.04, metalness: 0.25, envMapIntensity: 1.5, side: THREE.DoubleSide })
/** The Ferrari is open, so its screen is clear. */
const clearGlass = new THREE.MeshStandardMaterial({ color: '#11181c', roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })
const lampGlass = () => new THREE.MeshStandardMaterial({ color: '#d5dce0', roughness: 0.12, metalness: 0.65, envMapIntensity: 1.3, emissive: '#fff1d2', emissiveIntensity: 0, side: THREE.DoubleSide })
const redGlass = () => new THREE.MeshStandardMaterial({ color: '#7d0d0a', roughness: 0.15, metalness: 0.1, emissive: '#ff1a0c', emissiveIntensity: 0, side: THREE.DoubleSide })

const base: Record<Role, THREE.Material> = {
  paint: paintWith('#ffffff'),
  glass: glassy,
  dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.9, envMapIntensity: 1.3, side: THREE.DoubleSide }),
  head: lampGlass(),
  tail: redGlass(),
}

// Moving cars have their lamps on after dark; parked ones do not.
const trafficHead = lampGlass()
const trafficTail = redGlass()
onNight((night) => {
  trafficHead.emissiveIntensity = night * 3
  trafficTail.emissiveIntensity = night * 1.5
})

/** Lamps of the visitor's own car, set every frame by `Player`. */
export const myLamps = { head: lampGlass(), tail: redGlass() }

const paints = new Map<string, THREE.Material>()
function paintOf(color: string): THREE.Material {
  let hit = paints.get(color)
  if (!hit) {
    hit = paintWith(color)
    paints.set(color, hit)
  }
  return hit
}

const materialFor = (role: Role, name: CarName): THREE.Material => (role === 'glass' && name === 'ferrari' ? clearGlass : base[role])

/* ------------------------------------------------------------------ */
/* The light on the road                                                */
/* ------------------------------------------------------------------ */

const beamMaterial = (() => {
  let made: THREE.MeshBasicMaterial | null = null
  return () => {
    if (made) return made
    const el = document.createElement('canvas')
    el.width = 64
    el.height = 128
    const ctx = el.getContext('2d')
    if (ctx) {
      for (const x of [22, 42]) {
        const g = ctx.createRadialGradient(x, 112, 2, x, 84, 78)
        g.addColorStop(0, 'rgba(255,240,205,0.7)')
        g.addColorStop(0.5, 'rgba(255,232,190,0.2)')
        g.addColorStop(1, 'rgba(255,232,190,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, 64, 128)
      }
    }
    const m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(el), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
    onNight((night) => {
      m.opacity = night * 0.75
      m.visible = night > 0.02
    })
    made = m
    return m
  }
})()
const beamShape = new THREE.PlaneGeometry(5, 12).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.12, 8.2)

/** The light a car throws on the road ahead of it, seen only after dark. */
export function Beam() {
  return <mesh geometry={beamShape} material={beamMaterial()} renderOrder={3} raycast={() => null} />
}

/* ------------------------------------------------------------------ */
/* Drawing                                                              */
/* ------------------------------------------------------------------ */

const entries = (set: RoleSet) => Object.entries(set) as Array<[Role, THREE.BufferGeometry]>

/** One moving car. */
export function CarModel({ name, color, near = true }: { name: CarName; color: string; near?: boolean }) {
  const car = useCar(name)
  if (!car) return null
  const moving: Partial<Record<Role, THREE.Material>> = { paint: paintOf(color), head: trafficHead, tail: trafficTail }
  return (
    <group>
      {entries(near ? car.near : car.far).map(([role, geometry]) => (
        <mesh key={role} geometry={geometry} material={moving[role] ?? materialFor(role, name)} castShadow={role === 'paint'} raycast={() => null} />
      ))}
    </group>
  )
}

/** The visitor's car without its wheels, and one wheel, so that they can turn. */
export function MyCarBody({ car, color }: { car: CarAsset; color: string }) {
  const own: Partial<Record<Role, THREE.Material>> = { paint: paintOf(color), ...myLamps }
  return (
    <>
      {entries(car.body).map(([role, geometry]) => (
        <mesh key={role} geometry={geometry} material={own[role] ?? materialFor(role, car.name)} castShadow={role !== 'head' && role !== 'tail'} raycast={() => null} />
      ))}
    </>
  )
}

export function MyWheel({ car }: { car: CarAsset }) {
  return (
    <>
      {entries(car.wheel).map(([role, geometry]) => (
        <mesh key={role} geometry={geometry} material={materialFor(role, car.name)} castShadow raycast={() => null} />
      ))}
    </>
  )
}

export interface ParkedCar {
  name: CarName
  color: string
  x: number
  y: number
  z: number
  heading: number
}

/** Many parked cars of one model, one draw call per material. */
export function ParkedCars({ name, cars, near }: { name: CarName; cars: ParkedCar[]; near: boolean }) {
  const car = useCar(name)
  const group = useRef<THREE.Group>(null)
  const matrices = useMemo(() => {
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const one = new THREE.Vector3(1, 1, 1)
    return cars.map((c) => new THREE.Matrix4().compose(new THREE.Vector3(c.x, c.y, c.z), q.setFromAxisAngle(up, c.heading), one))
  }, [cars])
  useLayoutEffect(() => {
    const c = new THREE.Color()
    for (const child of group.current?.children ?? []) {
      const mesh = child as THREE.InstancedMesh
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m)
        if (mesh.name === 'paint') mesh.setColorAt(i, c.set(cars[i].color))
      })
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [car, cars, matrices, near])
  if (!car || cars.length === 0) return null
  return (
    <group ref={group} key={`${cars.length}-${near}`}>
      {entries(near ? car.near : car.far).map(([role, geometry]) => (
        <instancedMesh key={role} name={role} args={[geometry, materialFor(role, name), cars.length]} raycast={() => null} />
      ))}
    </group>
  )
}
