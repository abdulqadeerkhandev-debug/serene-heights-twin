import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { sendDriveCommand } from '../lib/drive'
import { play } from '../lib/playSim'
import { useSettings } from '../lib/settings'
import { tvAt, tvOff, tvVideo, useTv, type TvSpot } from '../lib/tv'

/** The picture on the television of the home the visitor is in. */
export function Tv() {
  const [spot, setSpot] = useState<TvSpot | null>(null)
  const home = useTv((state) => state.home)
  const glow = useRef<THREE.PointLight>(null)
  const clock = useRef(1)
  const on = spot !== null && home === spot.unitId
  const map = useMemo(() => {
    if (!on) return null
    const t = new THREE.VideoTexture(tvVideo())
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [on])
  useEffect(() => () => map?.dispose(), [map])
  useEffect(() => tvOff, [])

  useFrame((_, dt) => {
    if (glow.current) {
      glow.current.intensity = on ? 2.6 + Math.sin(performance.now() * 0.004) * 0.35 : 0
      if (spot) glow.current.position.set(spot.x, spot.y, spot.z + 0.7)
    }
    clock.current += dt
    if (clock.current < 0.15) return
    clock.current = 0
    const { index, x, z } = play.place()
    const next = play.mode === 'walk' ? tvAt(index, x, z) : null
    if (next?.unitId !== spot?.unitId) setSpot(next)
    const tv = useTv.getState()
    if (!tv.home) return
    if (next?.unitId !== tv.home) {
      tvOff()
      return
    }
    // Quieter from the next room; the visitor's own sound switch rules it.
    const { sound, volume } = useSettings.getState()
    const d = Math.hypot(x - next.x, z - next.z)
    tvVideo().volume = !sound ? 0 : volume * (tv.full ? 1 : Math.max(0.12, Math.min(1, 1.25 - d / 11)))
  })

  const tap = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta > 6 || event.distance > 9) return
    event.stopPropagation()
    sendDriveCommand('tv')
  }
  return (
    <group>
      <pointLight ref={glow} color="#bcd2ff" distance={7} decay={1.6} intensity={0} />
      {spot && (
        <mesh position={[spot.x, spot.y, spot.z]} onClick={tap}>
          <planeGeometry args={[spot.w, spot.h]} />
          {map ? <meshBasicMaterial key="on" map={map} toneMapped={false} /> : <meshStandardMaterial key="off" color="#07090b" roughness={0.12} metalness={0.3} />}
        </mesh>
      )}
    </group>
  )
}
