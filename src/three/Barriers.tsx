import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { ENTRY_FLOW, ENTRY_RAMPS } from '../lib/entrance'
import { BOOTH } from '../lib/ground'
import { play } from '../lib/playSim'
import { useSettings } from '../lib/settings'
import { FRONT_FACE, wx } from '../lib/towerLayout'
import { useProjectStore } from '../store/useProjectStore'
import { onNight } from './dayNight'

/**
 * A lifting barrier at the head of each entrance ramp, the only two ways a car
 * can reach the building. A suggestion: no security drawing was supplied. The
 * arm rises for the visitor's car; people walk in by the steps.
 */

const Z = FRONT_FACE + 1.9

function stripes(): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = 256
  el.height = 16
  const ctx = el.getContext('2d')!
  for (let i = 0; i < 8; i += 1) {
    ctx.fillStyle = i % 2 ? '#c8201c' : '#f5f3ee'
    ctx.fillRect(i * 32, 0, 32, 16)
  }
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

function Gate({ x0, x1, way, map }: { x0: number; x1: number; way: 'in' | 'out'; map: THREE.Texture }) {
  const arm = useRef<THREE.Group>(null)
  const lamp = useRef<THREE.MeshBasicMaterial>(null)
  const open = useRef(0)
  const driving = useProjectStore((state) => state.driveMode)
  // The post stands on the outer side, clear of the middle steps
  const post = way === 'in' ? x1 + 0.35 : x0 - 0.35
  const dir = way === 'in' ? -1 : 1
  const length = x1 - x0 + 0.3
  useFrame((_, dt) => {
    const c = play.car
    const near = driving && Math.abs(c.y) < 2.6 && Math.hypot(c.x - (x0 + x1) / 2, c.z - Z) < 11
    const goal = near ? 1 : 0
    open.current += Math.sign(goal - open.current) * Math.min(Math.abs(goal - open.current), Math.min(dt, 0.05) * 1.5)
    const k = open.current
    if (arm.current) arm.current.rotation.z = dir * k * k * (3 - 2 * k) * 1.42
    lamp.current?.color.set(k > 0.6 ? '#35d07f' : '#ff4a3d')
  })
  return (
    <group position={[post, 0, Z]}>
      <mesh position={[0, 0.55, 0]} castShadow raycast={() => null}>
        <boxGeometry args={[0.34, 1.1, 0.34]} />
        <meshStandardMaterial color="#e0a92e" roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={[0, 1.17, 0]} raycast={() => null}>
        <sphereGeometry args={[0.08, 12, 8]} />
        <meshBasicMaterial ref={lamp} toneMapped={false} />
      </mesh>
      <group ref={arm} position={[0, 0.96, 0.22]}>
        <mesh position={[(dir * length) / 2, 0, 0]} castShadow raycast={() => null}>
          <boxGeometry args={[length, 0.1, 0.05]} />
          <meshStandardMaterial map={map} roughness={0.5} />
        </mesh>
      </group>
      {/* Ticket and card reader, on the driver's side */}
      <mesh position={[0, 0.6, way === 'in' ? 2.2 : -1.2]} castShadow raycast={() => null}>
        <boxGeometry args={[0.26, 1.2, 0.26]} />
        <meshStandardMaterial color="#23282c" roughness={0.4} metalness={0.4} />
      </mesh>
    </group>
  )
}

/** A small glazed booth beside the way in, with the desk facing the gate. */
function Booth() {
  const { x, z, w, d, h } = BOOTH
  const lamp = useRef<THREE.MeshStandardMaterial>(null)
  useEffect(() => onNight((night) => {
    if (lamp.current) lamp.current.emissiveIntensity = 0.3 + night * 2.2
  }), [])
  const posts = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.06, 0]} receiveShadow raycast={() => null}>
        <boxGeometry args={[w + 0.3, 0.12, d + 0.3]} />
        <meshStandardMaterial color="#8d8a83" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.58, 0]} castShadow raycast={() => null}>
        <boxGeometry args={[w, 0.94, d]} />
        <meshStandardMaterial color="#2a2d30" roughness={0.55} metalness={0.25} />
      </mesh>
      <mesh position={[0, 1.66, 0]} raycast={() => null}>
        <boxGeometry args={[w - 0.05, 1.2, d - 0.05]} />
        <meshStandardMaterial color="#9fb6c0" roughness={0.05} metalness={0.2} transparent opacity={0.28} />
      </mesh>
      {posts.map(([a, b]) => (
        <mesh key={`${a}${b}`} position={[(a * (w - 0.07)) / 2, 1.66, (b * (d - 0.07)) / 2]} castShadow raycast={() => null}>
          <boxGeometry args={[0.08, 1.24, 0.08]} />
          <meshStandardMaterial color="#1d2022" roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, h - 0.13, 0]} castShadow raycast={() => null}>
        <boxGeometry args={[w + 0.5, 0.16, d + 0.5]} />
        <meshStandardMaterial color="#1d2022" roughness={0.5} metalness={0.4} />
      </mesh>
      <mesh position={[0, h - 0.225, 0]} raycast={() => null}>
        <boxGeometry args={[w * 0.6, 0.03, 0.2]} />
        <meshStandardMaterial ref={lamp} color="#fff4dc" emissive="#ffe6b8" emissiveIntensity={0.3} />
      </mesh>
      <mesh position={[0, 1.08, 0]} raycast={() => null}>
        <boxGeometry args={[w - 0.2, 0.05, d - 0.3]} />
        <meshStandardMaterial color="#6b5138" roughness={0.6} />
      </mesh>
    </group>
  )
}

export function Barriers() {
  const on = useSettings((state) => state.barriers)
  const map = useMemo(stripes, [])
  if (!on) return null
  return (
    <group>
      <Booth />
      {Object.values(ENTRY_RAMPS).map((ramp) => {
        const [a, b] = ramp.edges(0)
        return <Gate key={ramp.id} x0={wx(a)} x1={wx(b)} way={ENTRY_FLOW.in === ramp.id ? 'in' : 'out'} map={map} />
      })}
    </group>
  )
}
