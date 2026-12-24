import { useMemo } from 'react'
import * as THREE from 'three'
import { unitTone } from '../lib/availability'
import { STACK, wx, wz } from '../lib/towerLayout'
import { doorPlates, levelSigns, type FloorMark, type HangingSign, type SignFace, type SignTone } from '../lib/wayfinding'
import { useProjectStore } from '../store/useProjectStore'

/** Draws `wayfinding.ts`: hanging boards, floor paint and the plates by the doors. */

function sheet(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')
  if (ctx) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    draw(ctx)
  }
  const t = new THREE.CanvasTexture(el)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

const materials = new Map<string, THREE.MeshBasicMaterial>()
function cached(key: string, make: () => THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
  const hit = materials.get(key)
  if (hit) return hit
  const made = make()
  materials.set(key, made)
  return made
}

const TONE: Record<SignTone, { back: string; ink: string }> = {
  lift: { back: '#0b6b3f', ink: '#ffffff' },
  up: { back: '#17191b', ink: '#ffd45e' },
  down: { back: '#17191b', ink: '#ffffff' },
  level: { back: '#12405c', ink: '#ffffff' },
}

const signMaterial = ({ text, tone }: SignFace) =>
  cached(`sign:${tone}:${text}`, () => {
    const { back, ink } = TONE[tone]
    return new THREE.MeshBasicMaterial({
      toneMapped: false,
      map: sheet(832, 128, (ctx) => {
        ctx.fillStyle = back
        ctx.fillRect(0, 0, 832, 128)
        ctx.strokeStyle = ink
        ctx.lineWidth = 4
        ctx.strokeRect(9, 9, 814, 110)
        ctx.fillStyle = ink
        ctx.font = '700 66px Arial, sans-serif'
        ctx.fillText(text, 416, 68, 780)
      }),
    })
  })

const plane = new THREE.PlaneGeometry(1, 1)
const cube = new THREE.BoxGeometry(1, 1, 1)
const casing = new THREE.MeshStandardMaterial({ color: '#24282b', roughness: 0.5, metalness: 0.4 })

function Hanging({ sign, top }: { sign: HangingSign; top: number }) {
  const rows = Math.max(sign.front.length, sign.back.length)
  const row = sign.w * (128 / 832)
  const h = row * rows
  // Clear of a tall car and of the driver's view from behind it.
  const low = Math.min(2.34, top - h - 0.06)
  const y = low + h / 2
  const rod = top - low - h
  const face = (faces: SignFace[], back: boolean) =>
    faces.map((entry, i) => (
      <mesh
        key={`${back}${entry.text}`}
        geometry={plane}
        material={signMaterial(entry)}
        position={[0, faces.length === 1 ? 0 : h / 2 - row * (i + 0.5), back ? -0.035 : 0.035]}
        rotation={[0, back ? Math.PI : 0, 0]}
        scale={[sign.w, row, 1]}
        raycast={() => null}
      />
    ))
  return (
    <group position={[wx(sign.fx), y, wz(sign.fz)]} rotation={[0, sign.turn, 0]}>
      <mesh geometry={cube} material={casing} scale={[sign.w + 0.05, h + 0.05, 0.06]} raycast={() => null} />
      {face(sign.front, false)}
      {face(sign.back, true)}
      {[-0.4, 0.4].map((k) => (
        <mesh key={k} geometry={cube} material={casing} position={[k * sign.w, h / 2 + rod / 2, 0]} scale={[0.025, rod, 0.025]} raycast={() => null} />
      ))}
    </group>
  )
}

const markMaterial = (text: string | undefined) =>
  cached(`mark:${text ?? 'arrow'}`, () => {
    return new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      color: '#e8e4d6',
      map: text
        ? sheet(256, 128, (ctx) => {
            ctx.fillStyle = '#ffffff'
            ctx.font = '700 104px Arial, sans-serif'
            ctx.fillText(text, 128, 70, 250)
          })
        : sheet(128, 256, (ctx) => {
            ctx.fillStyle = '#ffffff'
            ctx.beginPath()
            for (const [x, y] of [[64, 6], [112, 104], [78, 92], [78, 250], [50, 250], [50, 92], [16, 104]]) ctx.lineTo(x, y)
            ctx.fill()
          }),
    })
  })

function Mark({ mark }: { mark: FloorMark }) {
  const scale: [number, number, number] = mark.text ? [mark.size, mark.size / 2, 1] : [mark.size / 2, mark.size, 1]
  return (
    <group position={[wx(mark.fx), 0.03, wz(mark.fz)]} rotation={[0, mark.heading + Math.PI, 0]}>
      <mesh geometry={plane} material={markMaterial(mark.text)} rotation={[-Math.PI / 2, 0, 0]} scale={scale} raycast={() => null} />
    </group>
  )
}

/** `boards` off leaves only the paint, for a floor seen from above. */
export function Wayfinding({ index, boards }: { index: number; boards: boolean }) {
  const { hanging, marks } = useMemo(() => levelSigns(index), [index])
  const top = STACK[index].h - 0.26
  return (
    <>
      {boards && hanging.map((sign) => <Hanging key={sign.key} sign={sign} top={top} />)}
      {marks.map((mark) => (
        <Mark key={mark.key} mark={mark} />
      ))}
    </>
  )
}

const PLATE_RATIO = 150 / 640

/** What the public may know about each unit, at its door. */
export function DoorPlates({ index }: { index: number }) {
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  return (
    <>
      {doorPlates(index).map((plate) => {
        const unit = units[plate.unitId]
        if (!unit) return null
        const tone = unitTone(unit, teamMode)
        const material = cached(`plate:${plate.unitId}:${tone.label}`, () => {
          return new THREE.MeshBasicMaterial({
            toneMapped: false,
            map: sheet(640, 150, (ctx) => {
              ctx.fillStyle = '#101c24'
              ctx.fillRect(0, 0, 640, 150)
              ctx.fillStyle = tone.color
              ctx.fillRect(0, 0, 200, 150)
              ctx.fillStyle = '#101c24'
              ctx.font = '700 88px Arial, sans-serif'
              ctx.fillText(plate.code, 100, 80, 184)
              ctx.fillStyle = tone.color
              ctx.font = '700 58px Arial, sans-serif'
              ctx.fillText(tone.label.toUpperCase(), 420, 52, 410)
              ctx.fillStyle = '#dfe8ed'
              ctx.font = '500 42px Arial, sans-serif'
              ctx.fillText(`${plate.areaSqft.toLocaleString()} sq ft`, 420, 110, 410)
            }),
          })
        })
        const w = 1.7
        return (
          <group key={plate.unitId}>
            <mesh geometry={plane} material={material} position={[plate.at[0], 2.36, plate.at[1]]} rotation={[0, plate.turn, 0]} scale={[w, w * PLATE_RATIO, 1]} raycast={() => null} />
            {[0, Math.PI].map((turn) => (
              <mesh
                key={turn}
                geometry={plane}
                material={material}
                position={[plate.blade[0], 2.3, plate.blade[1] + (turn ? -0.012 : 0.012)]}
                rotation={[0, turn, 0]}
                scale={[plate.bladeW, plate.bladeW * PLATE_RATIO, 1]}
                raycast={() => null}
              />
            ))}
          </group>
        )
      })}
    </>
  )
}
