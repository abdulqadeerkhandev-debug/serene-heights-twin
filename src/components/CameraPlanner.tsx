import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Moon, Plus, RotateCcw, ScanEye, Sparkles, Sun, Trash2, X } from 'lucide-react'
import { FLOORS } from '../data/project'
import {
  BLIND, CELL, LEVELS, MODELS, analyse, bestPositions, bitrate, blindBelow, coverSpot, gridOf, hfov, mountHeight, nextId, placeName, reachAt, sameSpec, storage,
  tiltFor, watts, modelById, type Area, type PlanCamera, type Spec,
} from '../lib/cameraPlan'
import { camerasOf, planOf, useCctv } from '../lib/cctv'
import { useSettings } from '../lib/settings'
import { FT } from '../lib/towerLayout'
import { lookThrough } from './ViewControls'

/**
 * The camera planner: a floor from above, every camera on it, what each one can
 * see, and what is left blind. Move a camera or change its lens and the picture,
 * the cable load and the storage are worked out again.
 */

const deg = (rad: number) => Math.round((rad * 180) / Math.PI)
const areaName = (area: Area) => (area === 'outside' ? 'Outside, ground level' : `${FLOORS[area].code} · ${FLOORS[area].name}`)

/** The plan lies on its side: the boulevard is at the right. */
function Plan({ area, cams, best, blind, picked, onPick, onMove, adding, onAdd }: {
  area: Area
  cams: PlanCamera[]
  best: Uint8Array
  blind: ReturnType<typeof analyse>['blind']
  picked: string | null
  onPick: (id: string | null) => void
  onMove: (id: string, patch: Partial<PlanCamera>) => void
  adding: boolean
  onAdd: (fx: number, fz: number) => void
}) {
  const grid = gridOf(area)
  const paper = useRef<HTMLCanvasElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: string; turn: boolean } | null>(null)
  const w = grid.nz * CELL
  const h = grid.nx * CELL

  useEffect(() => {
    const ctx = paper.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, grid.nz, grid.nx)
    const tones = [BLIND, ...[...LEVELS].reverse().map((l) => l.color)]
    for (let j = 0; j < grid.nz; j += 1) {
      for (let i = 0; i < grid.nx; i += 1) {
        const k = j * grid.nx + i
        ctx.fillStyle = grid.watch[k] ? tones[best[k]] : grid.wall[k] ? '#31434f' : '#0c1820'
        ctx.globalAlpha = grid.watch[k] ? 0.72 : 1
        ctx.fillRect(j, i, 1, 1)
      }
    }
  }, [grid, best])

  const at = (event: React.PointerEvent): [number, number] => {
    const m = svg.current!.getScreenCTM()!.inverse()
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m)
    return [grid.x0 + p.y, grid.z0 + p.x]
  }
  const X = (fz: number) => fz - grid.z0
  const Y = (fx: number) => fx - grid.x0
  return (
    <div className="plan-sheet" style={{ aspectRatio: `${w} / ${h}` }}>
      <canvas ref={paper} width={grid.nz} height={grid.nx} aria-hidden="true" />
      <svg
        ref={svg}
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={`Plan of ${areaName(area)} with ${cams.length} cameras`}
        className={adding ? 'is-adding' : ''}
        onPointerDown={(event) => {
          if (adding) onAdd(...at(event))
          else onPick(null)
        }}
        onPointerMove={(event) => {
          const now = drag.current
          const cam = now && cams.find((c) => c.id === now.id)
          if (!now || !cam) return
          const [fx, fz] = at(event)
          if (now.turn) onMove(now.id, { yaw: Math.atan2(fx - cam.fx, fz - cam.fz) })
          else onMove(now.id, { fx: Math.min(grid.x0 + h - 0.5, Math.max(grid.x0 + 0.5, fx)), fz: Math.min(grid.z0 + w - 0.5, Math.max(grid.z0 + 0.5, fz)) })
        }}
        onPointerUp={() => void (drag.current = null)}
        onPointerLeave={() => void (drag.current = null)}
      >
        {area === 'outside' && (
          <text x={X(128)} y={Y(47)} className="plan-sheet__label" textAnchor="middle">
            Serene Heights
          </text>
        )}
        <text x={w - 2} y={6} className="plan-sheet__hint" textAnchor="end">
          Main Boulevard →
        </text>
        {blind.slice(0, 9).map((spot, i) => (
          <g key={`${spot.fx}-${spot.fz}`} className="plan-blind">
            <circle cx={X(spot.fz)} cy={Y(spot.fx)} r={3.6} />
            <text x={X(spot.fz)} y={Y(spot.fx) + 1.7} textAnchor="middle">
              {i + 1}
            </text>
          </g>
        ))}
        {cams.map((cam) => {
          const on = cam.id === picked
          const half = Math.min(Math.PI - 0.01, hfov(cam.spec) / 2)
          const r = (on ? Math.min(90, reachAt(cam.spec, 125) / FT) : 9)
          const p = (a: number, d: number) => `${X(cam.fz + Math.cos(a) * d)} ${Y(cam.fx + Math.sin(a) * d)}`
          const wedge = `M ${X(cam.fz)} ${Y(cam.fx)} L ${p(cam.yaw - half, r)} A ${r} ${r} 0 ${half > Math.PI / 2 ? 1 : 0} 1 ${p(cam.yaw + half, r)} Z`
          return (
            <g key={cam.id} className={`plan-cam${on ? ' is-on' : ''}`}>
              <path d={wedge} />
              <circle
                cx={X(cam.fz)}
                cy={Y(cam.fx)}
                r={3.2}
                onPointerDown={(event) => {
                  event.stopPropagation()
                  onPick(cam.id)
                  drag.current = { id: cam.id, turn: false }
                }}
              >
                <title>{`${cam.id} ${cam.name}`}</title>
              </circle>
              {on && cam.spec.kind !== 'fisheye' && (
                <circle
                  className="plan-cam__turn"
                  cx={X(cam.fz + Math.cos(cam.yaw) * 15)}
                  cy={Y(cam.fx + Math.sin(cam.yaw) * 15)}
                  r={2.6}
                  onPointerDown={(event) => {
                    event.stopPropagation()
                    drag.current = { id: cam.id, turn: true }
                  }}
                >
                  <title>Drag to turn the camera</title>
                </circle>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

/** Lens, picture and codec of one camera. Also used while looking through it. */
export function SpecEditor({ spec, onChange }: { spec: Spec; onChange: (spec: Spec) => void }) {
  const model = MODELS.find((m) => sameSpec(m.spec, spec))
  return (
    <div className="spec-edit">
      <label>
        Model
        <select value={model?.id ?? ''} onChange={(event) => onChange(modelById(event.target.value).spec)}>
          {!model && <option value="">Your own settings</option>}
          {MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label} · {m.use}
            </option>
          ))}
        </select>
      </label>
      {spec.kind !== 'fisheye' && (
        <label>
          Lens {spec.lens} mm · {deg(hfov(spec))}° wide
          <input type="range" min={2.8} max={16} step={0.4} value={spec.lens} onChange={(event) => onChange({ ...spec, lens: Math.round(Number(event.target.value) * 10) / 10 })} />
        </label>
      )}
      <div className="spec-edit__row">
        <label>
          Picture
          <select value={spec.mp} onChange={(event) => onChange({ ...spec, mp: Number(event.target.value) as Spec['mp'] })}>
            <option value={2}>2 MP</option>
            <option value={4}>4 MP</option>
            <option value={8}>8 MP (4K)</option>
          </select>
        </label>
        <label>
          Frames
          <select value={spec.fps} onChange={(event) => onChange({ ...spec, fps: Number(event.target.value) })}>
            {[10, 15, 25].map((v) => (
              <option key={v} value={v}>
                {v} / s
              </option>
            ))}
          </select>
        </label>
        <label>
          Video
          <select value={spec.codec} onChange={(event) => onChange({ ...spec, codec: event.target.value as Spec['codec'] })}>
            <option>H.265</option>
            <option>H.264</option>
          </select>
        </label>
      </div>
      <ul className="spec-reach">
        {LEVELS.map((l) => (
          <li key={l.id}>
            <i style={{ background: l.color }} /> {l.label} <strong>up to {reachAt(spec, l.px).toFixed(0)} m</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Smallest usual PoE switch that takes this many cameras with a port or two spare. */
const switchFor = (n: number): number => [8, 16, 24, 48].find((ports) => ports >= n * 1.2) ?? 48

export function CameraPlanner() {
  const { planner, edits } = useCctv()
  const barriers = useSettings((state) => state.barriers)
  const area = planner ?? 'outside'
  const [night, setNight] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [days, setDays] = useState(30)
  const cams = planOf(area, edits)
  const { best, share, blind } = useMemo(() => analyse(area, cams, night), [area, cams, night])
  const cam = cams.find((c) => c.id === picked)
  const close = () => useCctv.setState({ planner: null })
  const save = (next: PlanCamera[]) => useCctv.setState({ edits: { ...useCctv.getState().edits, [area]: next } })
  const change = (id: string, patch: Partial<PlanCamera>) => save(cams.map((c) => (c.id === id ? { ...c, ...patch } : c)))

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Lets the button show that it is working before the sums start.
  const work = (job: () => PlanCamera[]) => {
    setBusy(true)
    setNote('')
    window.setTimeout(() => {
      const next = job()
      if (next === cams) setNote('No wall or column near that spot can hold a camera with a clear view of it.')
      else save(next)
      setBusy(false)
    }, 40)
  }

  const all = camerasOf(edits)
  const sum = (list: Array<{ spec: Spec }>) => ({ n: list.length, mbps: list.reduce((n, c) => n + bitrate(c.spec), 0), watts: list.reduce((n, c) => n + watts(c.spec), 0) })
  // The outside cameras of a storey share its cabinet.
  const here = sum([...cams, ...(area === 'outside' ? [] : all.filter((c) => c.index === area && c.place === 'outside'))])
  const whole = sum(all)
  const pct = (v: number) => `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`

  const download = () => {
    const rows = [['Area', 'Camera', 'Place', 'Lens mm', 'MP', 'From left wall ft', 'From rear wall ft', 'Height m', 'Facing deg (0 = boulevard, 90 = Kalma Chowk side)', 'Tilt down deg', 'Angle deg', 'Recognise up to m']]
    for (const a of ['outside' as Area, ...FLOORS.keys()]) {
      for (const c of planOf(a, edits)) rows.push([areaName(a), c.id, c.name, c.spec.kind === 'fisheye' ? '360' : String(c.spec.lens), String(c.spec.mp), c.fx.toFixed(1), c.fz.toFixed(1), c.h.toFixed(1), String((deg(c.yaw) + 360) % 360), String(deg(c.tilt)), String(deg(hfov(c.spec))), reachAt(c.spec, 125).toFixed(1)])
    }
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((v) => `"${v.replaceAll('"', '""')}"`).join(',')).join('\n')], { type: 'text/csv' }))
    link.download = 'camera-list-suggested.csv'
    link.click()
    URL.revokeObjectURL(link.href)
  }

  return createPortal(
    <div className="planner" role="dialog" aria-modal="true" aria-label="Camera planner">
      <header>
        <div>
          <strong>Camera planner</strong>
          <span>Suggested layout, for discussion with your security installer</span>
        </div>
        <label>
          <span className="planner__label">Area</span>
          <select
            value={String(area)}
            onChange={(event) => {
              setPicked(null)
              setAdding(false)
              useCctv.setState({ planner: event.target.value === 'outside' ? 'outside' : Number(event.target.value) })
            }}
          >
            <option value="outside">{areaName('outside')}</option>
            {[...FLOORS.keys()].reverse().map((i) => (
              <option key={i} value={i}>
                {areaName(i)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="tool-btn" aria-pressed={night} onClick={() => setNight(!night)} title="At night a camera sees only as far as its own infra-red light">
          {night ? <Moon size={14} /> : <Sun size={14} />} {night ? 'Night' : 'Day'}
        </button>
        <button type="button" className="tool-btn" onClick={download}>
          <Download size={14} /> Camera list
        </button>
        <button type="button" className="icon-btn" onClick={close} aria-label="Close the planner">
          <X size={16} />
        </button>
      </header>

      <div className="planner__main">
        <div className="planner__plan">
          <Plan
            area={area}
            cams={cams}
            best={best}
            blind={blind}
            picked={picked}
            onPick={setPicked}
            onMove={change}
            adding={adding}
            onAdd={(fx, fz) => {
              const { spec } = modelById('wide')
              const name = placeName(area, fx, fz)
              const id = nextId(area, cams)
              save([...cams, { id, name: name[0].toUpperCase() + name.slice(1), fx, fz, h: mountHeight(area), yaw: Math.atan2((area === 'outside' ? fx - 47 : 47 - fx), area === 'outside' ? fz - 128 : 128 - fz), tilt: tiltFor(spec), spec }])
              setPicked(id)
              setAdding(false)
            }}
          />
          <div className="planner__key">
            {LEVELS.map((l) => (
              <span key={l.id}>
                <i style={{ background: l.color }} /> {l.label}
              </span>
            ))}
            <span>
              <i style={{ background: BLIND }} /> Blind spot
            </span>
            <span>
              <i style={{ background: '#31434f' }} /> {area === 'outside' ? 'Building' : 'Walls, shops and homes (private, not filmed)'}
            </span>
          </div>
          <div className="planner__tools">
            <button type="button" className="btn btn--gold btn--small" disabled={busy} onClick={() => work(() => bestPositions(area, area === 'outside' ? cams.filter((c) => c.name.includes('number plates')) : []))}>
              <Sparkles size={14} /> {busy ? 'Working it out…' : 'Find best positions'}
            </button>
            <button type="button" className={`btn btn--ghost btn--small${adding ? ' is-active' : ''}`} aria-pressed={adding} onClick={() => setAdding(!adding)}>
              <Plus size={14} /> {adding ? 'Tap the plan' : 'Add a camera'}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              disabled={!edits[area]}
              onClick={() => {
                const { [area]: _mine, ...rest } = useCctv.getState().edits
                useCctv.setState({ edits: rest })
                setPicked(null)
              }}
            >
              <RotateCcw size={14} /> Undo my changes here
            </button>
          </div>
        </div>

        <aside>
          <section>
            <h3>
              {cams.length} cameras · {pct(1 - share[4])} covered
            </h3>
            <div className="planner__bar" aria-hidden="true">
              {share.map((v, i) => (
                <i key={i} style={{ width: `${v * 100}%`, background: i < 4 ? LEVELS[i].color : BLIND }} />
              ))}
            </div>
            <p>
              A familiar person can be recognised on {pct(share[0] + share[1])} of the area. {share[4] > 0 ? `${pct(share[4])} is blind.` : 'Nothing is blind.'}
            </p>
            {note && <p role="status">{note}</p>}
            {blind.length > 0 && (
              <ol className="planner__blind">
                {blind.slice(0, 5).map((spot) => (
                  <li key={`${spot.fx}-${spot.fz}`}>
                    <span>
                      {spot.where} · {spot.size.toFixed(0)} m²
                    </span>
                    <button type="button" disabled={busy} onClick={() => work(() => coverSpot(area, cams, spot))}>
                      Cover it
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {cam ? (
            <section>
              <h3>
                {cam.id} · {cam.name}
              </h3>
              <SpecEditor spec={cam.spec} onChange={(spec) => change(cam.id, { spec, tilt: tiltFor(spec) })} />
              <label className="planner__slider">
                Height {cam.h.toFixed(1)} m
                <input type="range" min={2.2} max={area === 'outside' ? 8 : Math.max(2.4, mountHeight(area))} step={0.1} value={cam.h} onChange={(event) => change(cam.id, { h: Number(event.target.value) })} />
              </label>
              {cam.spec.kind !== 'fisheye' && (
                <label className="planner__slider">
                  Tilt down {deg(cam.tilt)}°
                  <input type="range" min={0} max={1.2} step={0.02} value={cam.tilt} onChange={(event) => change(cam.id, { tilt: Number(event.target.value) })} />
                </label>
              )}
              <p>Misses anyone closer than {blindBelow(cam).toFixed(1)} m, straight below it. Infra-red reaches {cam.spec.ir} m at night.</p>
              <div className="planner__tools">
                <button
                  type="button"
                  className="btn btn--gold btn--small"
                  onClick={() => {
                    close()
                    lookThrough(cam.id)
                  }}
                >
                  <ScanEye size={14} /> See its view
                </button>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => {
                    save(cams.filter((c) => c.id !== cam.id))
                    setPicked(null)
                  }}
                >
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            </section>
          ) : (
            <section>
              <h3>Cameras here</h3>
              <div className="planner__cams">
                {cams.map((c) => (
                  <button key={c.id} type="button" onClick={() => setPicked(c.id)}>
                    <strong>{c.id.split('-')[1]}</strong> {c.name} <small>{c.spec.kind === 'fisheye' ? '360°' : `${c.spec.lens} mm`}</small>
                  </button>
                ))}
              </div>
              <p>Tap a camera to change its lens or height. Drag it to move it; drag the white dot to turn it.</p>
            </section>
          )}

          {area === 'outside' && (
            <section>
              <h3>Security barriers</h3>
              <label className="planner__check">
                <input type="checkbox" checked={barriers} onChange={(event) => useSettings.setState({ barriers: event.target.checked })} /> Barrier at each ramp, with a guard and booth
              </label>
              <p>Advised: the two ramps are the only ways a car can get in. Each has a lifting arm, a card reader and a number-plate camera. The arm rises as you drive up.</p>
            </section>
          )}

          <section>
            <h3>Network</h3>
            <table>
              <thead>
                <tr>
                  <th />
                  <th>{area === 'outside' ? 'Outside' : FLOORS[area].code}</th>
                  <th>Building</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th>Cameras</th>
                  <td>{here.n}</td>
                  <td>{whole.n}</td>
                </tr>
                <tr>
                  <th>Video load</th>
                  <td>{here.mbps.toFixed(0)} Mbit/s</td>
                  <td>{whole.mbps.toFixed(0)} Mbit/s</td>
                </tr>
                <tr>
                  <th>Camera power</th>
                  <td>{here.watts.toFixed(0)} W</td>
                  <td>{(whole.watts / 1000).toFixed(2)} kW</td>
                </tr>
                <tr>
                  <th>
                    <select value={days} aria-label="Days of recording" onChange={(event) => setDays(Number(event.target.value))}>
                      {[15, 30, 60, 90].map((d) => (
                        <option key={d} value={d}>
                          {d} days kept
                        </option>
                      ))}
                    </select>
                  </th>
                  <td>{storage(here.mbps, days).toFixed(1)} TB</td>
                  <td>{storage(whole.mbps, days).toFixed(0)} TB</td>
                </tr>
              </tbody>
            </table>
            <p>
              Each camera sends its video over one cable to the {switchFor(here.n)}-port PoE switch in {area === 'outside' ? 'the L02' : 'this floor’s'} cabinet, down the fibre to the core switch, then to the recorder and the
              video wall. This {area === 'outside' ? 'area' : 'floor'} uses {pct(here.mbps / 1000)} of a 1 Gbit/s link; the whole building needs a 10 Gbit/s core{whole.mbps < 700 ? ' only for spare room' : ''}.
            </p>
          </section>
          <p className="planner__note">
            Worked out from the model’s walls, typical sensor sizes and the pixel densities in IEC 62676-4. Vehicles, furniture and doors are not counted, so confirm on site.
          </p>
        </aside>
      </div>
    </div>,
    document.body,
  )
}
