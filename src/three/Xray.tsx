import { useMemo, useState } from 'react'
import { Edges, Html } from '@react-three/drei'
import { FT, HALF_W, TOWER_DEPTH, TOWER_WIDTH, TOWER_Z, layoutBays, pairForUnit, unitParts, wx, wz, type StackItem } from '../lib/towerLayout'
import { UNIT_TONES as TONES, floorAvailability, unitTone as toneOf } from '../lib/availability'
import { floorPoints } from '../lib/wayfinding'
import { useProjectStore } from '../store/useProjectStore'

/**
 * The one floor the visitor has opened. Its walls are off; every unit carries a
 * tinted volume and a tag with its code and what the public view may say about
 * it. Hidden units only ever read "On request".
 */

export function OpenFloor({ item }: { item: StackItem }) {
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const selectedUnitId = useProjectStore((state) => state.selectedUnitId)
  const zoomToUnit = useProjectStore((state) => state.zoomToUnit)
  const [over, setOver] = useState<string | null>(null)
  const { floor, h } = item
  const bays = useMemo(() => layoutBays(floor, units), [floor, units])
  const summary = useMemo(() => floorAvailability(floor, units, teamMode), [floor, units, teamMode])
  const height = h - 0.3

  return (
    <group>
      {/* The floor's outline, and a catch-all so a click between units keeps it open */}
      <mesh
        position={[0, 0.05, TOWER_Z]}
        onClick={(event) => {
          if (event.delta > 6) return
          event.stopPropagation()
          useProjectStore.getState().setPanelsOpen(true)
        }}
      >
        <boxGeometry args={[TOWER_WIDTH + 0.4, 0.1, TOWER_DEPTH + 0.4]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        <Edges threshold={15} color="#ffd27d" lineWidth={2.2} />
      </mesh>

      {bays.map((bay) => {
        const tone = toneOf(bay.unit, teamMode)
        const chosen = bay.unit.id === selectedUnitId
        const hot = over === bay.unit.id
        const pair = pairForUnit(bay.unit.id)
        return (
          <group key={bay.unit.id}>
            {unitParts(bay.rect, item.index).map((part) => (
              <mesh
                key={`${part.x0}-${part.z0}`}
                position={[wx((part.x0 + part.x1) / 2), height / 2, wz((part.z0 + part.z1) / 2)]}
                renderOrder={3}
                onPointerOver={(event) => {
                  event.stopPropagation()
                  setOver(bay.unit.id)
                  document.body.style.cursor = 'pointer'
                }}
                onPointerOut={() => {
                  setOver((id) => (id === bay.unit.id ? null : id))
                  document.body.style.cursor = ''
                }}
                onClick={(event) => {
                  if (event.delta > 6) return
                  event.stopPropagation()
                  zoomToUnit(bay.unit.id)
                }}
              >
                <boxGeometry args={[(part.x1 - part.x0) * FT - 0.12, height, (part.z1 - part.z0) * FT - 0.12]} />
                <meshBasicMaterial
                  color={chosen ? '#ffffff' : tone.color}
                  transparent
                  opacity={chosen ? 0.16 : hot ? tone.opacity + 0.16 : tone.opacity}
                  depthWrite={false}
                  toneMapped={false}
                />
                <Edges threshold={15} color={chosen || hot ? '#ffffff' : tone.color} lineWidth={chosen || hot ? 2.4 : 1.4} />
              </mesh>
            ))}
            <Html position={[bay.x, height + 0.5, bay.z]} center zIndexRange={[chosen || hot ? 6 : 4, 0]} style={{ pointerEvents: 'none' }}>
              <div className={`xray-tag xray-tag--unit${chosen || hot ? ' is-active' : ''}${tone === TONES.available ? '' : ' xray-tag--none'}`}>
                <strong>{bay.unit.code}</strong>
                <span>{tone === TONES.hidden ? 'Status on request' : tone.label}</span>
                {(chosen || hot) && (
                  <em>
                    · {bay.unit.areaSqft.toLocaleString()} sq ft{pair ? ' · two-storey sample' : ''}
                  </em>
                )}
              </div>
            </Html>
          </group>
        )
      })}

      {floor.zone !== 'roof' &&
        floorPoints(item.index).map((point) => (
          <Html key={point.key} position={[point.x, 1.4, point.z]} center zIndexRange={[3, 0]} style={{ pointerEvents: 'none' }}>
            <div className={`xray-tag xray-tag--way xray-tag--${point.key}`}>
              <strong>{point.label}</strong>
              {point.note && <span>{point.note}</span>}
            </div>
          </Html>
        ))}

      <Html position={[-HALF_W - 2, height + 2.6, TOWER_Z - TOWER_DEPTH / 2]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <div className={`xray-tag is-active${summary.total === 0 ? ' xray-tag--plain' : ''}`}>
          <strong>{floor.code}</strong>
          <span>
            {summary.total > 0
              ? `${summary.available} of ${summary.total} ${floor.zone === 'shop' ? 'shops' : 'homes'} available`
              : floor.zone === 'roof'
                ? 'roof · helipad'
                : floor.zone === 'hall'
                  ? 'open hall · no units drawn'
                  : 'parking deck'}
          </span>
          {!teamMode && summary.hidden > 0 && <em>· {summary.hidden} on request</em>}
        </div>
      </Html>
    </group>
  )
}
