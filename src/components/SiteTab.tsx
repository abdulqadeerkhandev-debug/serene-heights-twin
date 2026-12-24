import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Camera,
  CameraOff,
  Check,
  Clock,
  Eye,
  EyeOff,
  Film,
  MapPin,
  RefreshCw,
  Video,
} from 'lucide-react'
import { FLOORS, getFloor } from '../data/project'
import {
  SITE_STAGES,
  STAGE_META,
  type FloorProgress,
  type SiteStage,
  type SiteUpdate,
} from '../data/site'
import { roleCan, roleMeta } from '../data/roles'
import { formatRelative } from '../lib/time'
import { useTenant, type TenantCamera } from '../lib/tenant'
import { useProjectStore } from '../store/useProjectStore'

/* ------------------------------------------------------------------ */
/* Demo camera feed (canvas). Clearly labelled as a placeholder until  */
/* the developer supplies a real stream URL in public/tenant.json.      */
/* ------------------------------------------------------------------ */

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

const DEMO_FLOOR_BY_CAMERA: Record<string, number> = {
  'cam-boulevard': 1,
  'cam-podium': 0,
  'cam-tower': 15,
  'cam-roof': 19,
}

export function drawDemoFrame(
  canvas: HTMLCanvasElement,
  camera: TenantCamera,
  now = Date.now(),
  width = 640,
  height = 360,
) {
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const accent =
    getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#e3bd79'

  // Dusk sky
  const sky = ctx.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, '#0a1c2b')
  sky.addColorStop(0.55, '#24445a')
  sky.addColorStop(0.82, '#c98a5b')
  sky.addColorStop(1, '#f3bf86')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, width, height)

  // Haze + sun glow
  const glow = ctx.createRadialGradient(width * 0.78, height * 0.78, 8, width * 0.78, height * 0.78, 190)
  glow.addColorStop(0, 'rgba(255, 214, 150, 0.9)')
  glow.addColorStop(0.35, 'rgba(255, 180, 110, 0.28)')
  glow.addColorStop(1, 'rgba(255, 180, 110, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)

  // Distant skyline
  const horizon = height * 0.8
  for (let i = 0; i < 26; i += 1) {
    const bw = 16 + hash(i + 3) * 26
    const bh = 22 + hash(i + 11) * 78
    const bx = (i / 26) * width + hash(i + 5) * 12 - 10
    ctx.fillStyle = `rgba(10, 24, 36, ${0.5 + hash(i + 20) * 0.3})`
    ctx.fillRect(bx, horizon - bh, bw, bh + 4)
    for (let w = 0; w < 6; w += 1) {
      if (hash(i * 7 + w) > 0.55) {
        ctx.fillStyle = 'rgba(255, 205, 130, 0.55)'
        ctx.fillRect(bx + 3 + (w % 2) * (bw / 2 - 3), horizon - bh + 6 + Math.floor(w / 2) * 11, 3, 4)
      }
    }
  }

  // Ground
  const ground = ctx.createLinearGradient(0, horizon, 0, height)
  ground.addColorStop(0, '#13202a')
  ground.addColorStop(1, '#070d12')
  ctx.fillStyle = ground
  ctx.fillRect(0, horizon, width, height - horizon)

  // Tower (Serene Heights, 21 levels)
  const towerW = 132
  const towerX = width * 0.5 - towerW / 2
  const towerTop = height * 0.13
  const towerH = horizon - towerTop
  const levels = 19
  const levelH = towerH / levels
  const towerGrad = ctx.createLinearGradient(towerX, 0, towerX + towerW, 0)
  towerGrad.addColorStop(0, '#12222f')
  towerGrad.addColorStop(0.5, '#1b3242')
  towerGrad.addColorStop(1, '#0e1c27')
  ctx.fillStyle = towerGrad
  ctx.fillRect(towerX, towerTop, towerW, towerH)

  // Lit windows + the observed floor band
  const focusLevel = DEMO_FLOOR_BY_CAMERA[camera.id] ?? 14
  for (let row = 0; row < levels; row += 1) {
    const y = towerTop + row * levelH
    if (row > focusLevel) {
      ctx.fillStyle = 'rgba(7, 14, 20, 0.55)'
      ctx.fillRect(towerX, y, towerW, levelH)
    }
    for (let col = 0; col < 7; col += 1) {
      const lit = hash(row * 13 + col * 7 + camera.id.length) > (row > focusLevel ? 0.82 : 0.42)
      ctx.fillStyle = lit
        ? row * 31 + col * 17 < 200 || hash(row + col * 3) > 0.4
          ? 'rgba(255, 208, 132, 0.88)'
          : 'rgba(140, 205, 235, 0.7)'
        : 'rgba(20, 40, 56, 0.9)'
      ctx.fillRect(towerX + 8 + col * 17.5, y + levelH * 0.24, 11, levelH * 0.5)
    }
    ctx.strokeStyle = 'rgba(190, 220, 235, 0.12)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(towerX, y)
    ctx.lineTo(towerX + towerW, y)
    ctx.stroke()
  }

  if (focusLevel >= 0 && focusLevel < levels) {
    const y = towerTop + focusLevel * levelH
    ctx.fillStyle = accent
    ctx.fillRect(towerX - 6, y, towerW + 12, Math.max(3, levelH * 0.62))
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.fillRect(towerX - 6, y + Math.max(3, levelH * 0.62) - 2, towerW + 12, 2)
  }

  // Crane
  ctx.strokeStyle = accent
  ctx.lineWidth = 3
  const craneX = towerX + towerW + 26
  ctx.beginPath()
  ctx.moveTo(craneX, horizon)
  ctx.lineTo(craneX, towerTop - 28)
  ctx.lineTo(craneX - 186, towerTop - 28)
  ctx.moveTo(craneX, towerTop - 48)
  ctx.lineTo(craneX - 70, towerTop - 28)
  ctx.stroke()
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(craneX - 140, towerTop - 28)
  ctx.lineTo(craneX - 140, towerTop + 16)
  ctx.stroke()
  ctx.fillStyle = accent
  ctx.fillRect(craneX - 148, towerTop + 16, 16, 9)

  // Twinkle lights along the base
  for (let i = 0; i < 16; i += 1) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 120, 120, 0.9)' : 'rgba(255, 214, 150, 0.8)'
    ctx.beginPath()
    ctx.arc(60 + i * 34, horizon + 6, 1.6, 0, Math.PI * 2)
    ctx.fill()
  }

  // Scanlines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.06)'
  for (let y = 0; y < height; y += 4) ctx.fillRect(0, y, width, 1)

  // HUD overlays
  ctx.fillStyle = 'rgba(4, 12, 18, 0.72)'
  ctx.fillRect(10, 10, 196, 24)
  ctx.fillStyle = accent
  ctx.font = '600 11px Manrope, system-ui, sans-serif'
  ctx.fillText('DEMO FEED · NO LIVE STREAM', 18, 26)

  const blink = Math.floor(now / 700) % 2 === 0
  ctx.fillStyle = blink ? '#ff5c5c' : 'rgba(255, 92, 92, 0.25)'
  ctx.beginPath()
  ctx.arc(width - 118, 22, 4.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#edf3f5'
  ctx.font = '600 11px Manrope, system-ui, sans-serif'
  ctx.fillText('REC', width - 108, 26)

  ctx.fillStyle = 'rgba(4, 12, 18, 0.72)'
  ctx.fillRect(10, height - 46, 320, 36)
  ctx.fillStyle = '#edf3f5'
  ctx.font = '600 11px Manrope, system-ui, sans-serif'
  ctx.fillText(camera.name.toUpperCase(), 18, height - 30)
  ctx.fillStyle = 'rgba(237, 243, 245, 0.62)'
  ctx.font = '500 10px Manrope, system-ui, sans-serif'
  ctx.fillText(new Date(now).toLocaleString('en-PK', { hour12: false }), 18, height - 16)

  ctx.fillStyle = 'rgba(237, 243, 245, 0.55)'
  ctx.font = '500 10px Manrope, system-ui, sans-serif'
  const caption = `${Math.round(hash(Math.floor(now / 4000)) * 3)}% cloud cover · illustrative render`
  ctx.fillText(caption, width - ctx.measureText(caption).width - 12, height - 14)
}

function DemoFeed({
  camera,
  onCaptureReady,
}: {
  camera: TenantCamera
  onCaptureReady: (capture: (() => string | null) | null) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const paint = () => drawDemoFrame(canvas, camera, Date.now())
    paint()
    const timer = window.setInterval(paint, 1000)
    onCaptureReady(() => {
      try {
        return canvas.toDataURL('image/jpeg', 0.72)
      } catch {
        return null
      }
    })
    return () => {
      window.clearInterval(timer)
      onCaptureReady(null)
    }
  }, [camera, onCaptureReady])

  return <canvas ref={ref} className="site-video site-video--demo" aria-label={`${camera.name} demo camera feed`} />
}

interface FeedProps {
  camera: TenantCamera
  onCapture: (snapshot: string | null, note?: string) => void
}

function CameraFeed({ camera, onCapture }: FeedProps) {
  const captureRef = useRef<(() => string | null) | null>(null)
  const [tick, setTick] = useState(0)
  const [note, setNote] = useState<string | null>(null)
  const canStream = camera.kind !== 'demo' && Boolean(camera.url)

  const setCapture = useCallback((fn: (() => string | null) | null) => {
    captureRef.current = fn
  }, [])

  const takeSnapshot = () => {
    if (camera.kind === 'iframe') {
      setNote('Embedded players cannot be captured in the browser — attach the camera reference instead.')
      onCapture(null, 'iframe')
      return
    }
    if (camera.kind === 'image' && camera.url) {
      // For an MJPEG / snapshot URL the URL itself is the snapshot.
      setNote('Snapshot URL attached to the update.')
      onCapture(camera.url, 'image')
      return
    }
    const data = captureRef.current?.() ?? null
    if (data) {
      setNote('Snapshot attached to the draft update below.')
      onCapture(data, 'image')
    } else {
      setNote('Could not capture a frame yet — wait for the feed to load and try again.')
    }
  }

  const captureFromVideo = (event: React.MouseEvent<HTMLVideoElement>) => {
    const video = event.currentTarget
    try {
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth || 640
      canvas.height = video.videoHeight || 360
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
      captureRef.current = () => canvas.toDataURL('image/jpeg', 0.72)
    } catch {
      captureRef.current = null
    }
  }

  let body: React.ReactNode
  if (!canStream) {
    body = <DemoFeed camera={camera} onCaptureReady={setCapture} />
  } else if (camera.kind === 'mp4' || camera.kind === 'hls') {
    const nativeHls =
      camera.kind !== 'hls' || document.createElement('video').canPlayType('application/vnd.apple.mpegurl') !== ''
    body = nativeHls ? (
      <video
        key={camera.url}
        className="site-video"
        src={camera.url}
        autoPlay
        muted
        loop
        playsInline
        controls
        crossOrigin="anonymous"
        onClick={captureFromVideo}
        aria-label={`${camera.name} live feed`}
      />
    ) : (
      <div className="site-feed-fallback">
        <Film size={26} />
        <strong>HLS stream configured</strong>
        <p>
          This browser needs a native HLS player. Open the stream in a new tab (Safari plays HLS natively) or use an
          MP4 / MJPEG snapshot URL for in-page viewing.
        </p>
        <a className="btn btn--ghost btn--small" href={camera.url} target="_blank" rel="noreferrer">
          Open stream
        </a>
      </div>
    )
  } else if (camera.kind === 'image') {
    const src = `${camera.url}${camera.url?.includes('?') ? '&' : '?'}t=${tick}`
    body = (
      <img className="site-video" src={src} alt={`${camera.name} snapshot feed`} />
    )
  } else {
    body = (
      <iframe
        key={camera.url}
        className="site-video"
        src={camera.url}
        title={`${camera.name} live player`}
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="no-referrer"
      />
    )
  }

  return (
    <div className="site-feed">
      <div className={`site-feed-frame${canStream ? '' : ' is-demo'}`}>
        {body}
        <span className="site-feed-tag">
          {canStream ? (
            <>
              <Video size={11} /> Live feed · {camera.kind.toUpperCase()}
            </>
          ) : (
            <>
              <CameraOff size={11} /> Demo feed · awaiting camera URL
            </>
          )}
        </span>
      </div>
      <div className="site-feed-foot">
        <div>
          <strong>{camera.name}</strong>
          <small>
            Watches {getFloor(camera.floorId)?.code ?? camera.floorId}
            {camera.note ? ` · ${camera.note}` : ''}
          </small>
        </div>
        <div className="site-feed-actions">
          {camera.kind === 'image' && (
            <button type="button" className="btn btn--ghost btn--small" onClick={() => setTick((n) => n + 1)}>
              <RefreshCw size={12} /> Refresh frame
            </button>
          )}
          <button type="button" className="btn btn--gold btn--small capture-snapshot" onClick={takeSnapshot}>
            <Camera size={13} /> Take snapshot
          </button>
        </div>
      </div>
      {note && (
        <p className="site-feed-note" role="status">
          {note}
        </p>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Progress form + floor progress + history                             */
/* ------------------------------------------------------------------ */

function SiteProgressEditor({ camera, snapshot, onDone }: { camera: TenantCamera; snapshot: string | null; onDone: () => void }) {
  const addSiteUpdate = useProjectStore((state) => state.addSiteUpdate)
  const role = useProjectStore((state) => state.role)
  const canEdit = roleCan(role, 'progress.edit')
  const [floorId, setFloorId] = useState(camera.floorId)
  const [stage, setStage] = useState<SiteStage>('structure')
  const [percent, setPercent] = useState(40)
  const [note, setNote] = useState('')
  const [publicVisible, setPublicVisible] = useState(true)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    setFloorId(camera.floorId)
  }, [camera.floorId])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!canEdit) {
      setMessage('Your role can read site updates but cannot log them — Floor In-charge, HOD, Director or CEO can.')
      return
    }
    const update = addSiteUpdate({
      floorId,
      stage,
      percent,
      note,
      cameraId: camera.id,
      publicVisible,
      snapshot: snapshot ?? undefined,
    })
    if (update) {
      setMessage(`Logged ${update.floorLabel} · ${STAGE_META[update.stage].label} ${update.percent}% (${update.publicVisible ? 'public timeline' : 'internal only'}).`)
      setNote('')
      onDone()
    }
  }

  return (
    <form className="site-form" onSubmit={submit}>
      <div className="site-form-head">
        <div>
          <p className="eyebrow eyebrow--gold">Take an update</p>
          <h4>Log construction progress from this camera</h4>
        </div>
        <span className={`role-cap${canEdit ? ' is-ok' : ''}`}>
          {canEdit ? `${roleMeta(role).short} · can log updates` : `${roleMeta(role).short} · read-only`}
        </span>
      </div>
      <div className="site-form-grid">
        <label>
          <span>Floor / level</span>
          <select value={floorId} onChange={(event) => setFloorId(event.target.value)} aria-label="Progress floor">
            {FLOORS.map((floor) => (
              <option key={floor.id} value={floor.id}>
                {floor.code} · {floor.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Stage</span>
          <select value={stage} onChange={(event) => setStage(event.target.value as SiteStage)} aria-label="Progress stage">
            {SITE_STAGES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Completion · {percent}%</span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={percent}
            onChange={(event) => setPercent(Number(event.target.value))}
            aria-label="Progress percent"
          />
        </label>
      </div>
      <label className="site-form-note">
        <span>Site note</span>
        <textarea
          rows={2}
          value={note}
          placeholder="What changed on site since the last update? e.g. 14F glazing installed on the north elevation."
          onChange={(event) => setNote(event.target.value)}
          aria-label="Progress note"
        />
      </label>
      <div className="site-form-foot">
        <label className="site-check">
          <input
            type="checkbox"
            checked={publicVisible}
            onChange={(event) => setPublicVisible(event.target.checked)}
          />
          <span>Show on public project timeline</span>
        </label>
        <span className="site-attach">
          {snapshot ? <Check size={12} /> : <Camera size={12} />}
          {snapshot ? 'Snapshot attached' : 'No snapshot attached — take one above'}
        </span>
        <button type="submit" className="btn btn--gold btn--small log-update-btn" disabled={!canEdit}>
          Log progress update
        </button>
      </div>
      {message && (
        <p className="site-form-message" role="status">
          {message}
        </p>
      )}
    </form>
  )
}

function FloorProgressGrid({ progress }: { progress: Record<string, FloorProgress> }) {
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const closeCrm = useProjectStore((state) => state.closeCrm)
  const rows = [...FLOORS].reverse()
  return (
    <div className="floor-progress-list" aria-label="Floor progress">
      {rows.map((floor) => {
        const entry = progress[floor.id]
        const meta = entry ? STAGE_META[entry.stage] : null
        return (
          <button
            type="button"
            key={floor.id}
            className={`floor-progress-row${entry ? '' : ' is-empty'}`}
            onClick={() => {
              selectFloor(floor.id)
              closeCrm()
            }}
            title="Show this level on the 3D model"
          >
            <span className="floor-progress-code">{floor.code}</span>
            <span className="floor-progress-name">{floor.name}</span>
            <span className="floor-progress-track">
              <span
                className="floor-progress-fill"
                style={{
                  width: `${entry ? Math.max(3, entry.percent) : 0}%`,
                  background: meta?.color ?? '#5b7182',
                }}
              />
            </span>
            <span className="floor-progress-value">{entry ? `${entry.percent}%` : '—'}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Public timeline (Project page)                                       */
/* ------------------------------------------------------------------ */

export function PublicProgressTimeline() {
  const siteUpdates = useProjectStore((state) => state.siteUpdates)
  const visible = siteUpdates.filter((update) => update.publicVisible)
  const progressCount = visible.length
  return (
    <section className="public-progress" aria-label="Construction progress timeline">
      <div className="public-progress-head">
        <div>
          <p className="eyebrow eyebrow--gold">
            <Camera size={12} /> Site cameras &amp; progress
          </p>
          <h3>Progress timeline from the site team</h3>
        </div>
        <p>
          Updates below are published by the site team from the 3D gallery. {progressCount} public update
          {progressCount === 1 ? '' : 's'} · only Level 01 (LG) has its grey structure confirmed complete; other percentages
          are demo placeholders until live camera streams or site reports replace them.
        </p>
      </div>
      {visible.length === 0 ? (
        <p className="public-progress-empty">No public progress updates yet — check back soon.</p>
      ) : (
        <ol className="public-progress-list">
          {visible.slice(0, 8).map((update) => (
            <li key={update.id} className="public-progress-item">
              {update.snapshot && update.snapshot.startsWith('data:') ? (
                <img src={update.snapshot} alt={`Snapshot for ${update.floorLabel} progress update`} />
              ) : (
                <span className="public-progress-badge" style={{ borderColor: `${STAGE_META[update.stage].color}66`, color: STAGE_META[update.stage].color }}>
                  {update.percent}%
                </span>
              )}
              <div>
                <strong>
                  {update.floorLabel} · {STAGE_META[update.stage].label} · {update.percent}%
                </strong>
                <p>{update.note}</p>
                <small>
                  <Clock size={11} /> {new Date(update.at).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' })} · {update.by}
                </small>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Team CRM tab: cameras + progress                                     */
/* ------------------------------------------------------------------ */

export function SiteTab() {
  const role = useProjectStore((state) => state.role)
  const canEditProgress = roleCan(role, 'progress.edit')
  const canApprove = roleCan(role, 'publish.approve')
  const siteUpdates = useProjectStore((state) => state.siteUpdates)
  const floorProgress = useProjectStore((state) => state.floorProgress)
  const toggleSiteUpdatePublic = useProjectStore((state) => state.toggleSiteUpdatePublic)
  const cameras = useTenant().cameras
  const [activeCameraId, setActiveCameraId] = useState(cameras[0]?.id ?? '')
  const activeCamera = cameras.find((cam) => cam.id === activeCameraId) ?? cameras[0]
  const [snapshot, setSnapshot] = useState<string | null>(null)
  const [formKey, setFormKey] = useState(0)

  useEffect(() => {
    if (!cameras.some((cam) => cam.id === activeCameraId)) setActiveCameraId(cameras[0]?.id ?? '')
  }, [cameras, activeCameraId])

  const captureFor = useCallback((data: string | null) => {
    setSnapshot(data)
    setFormKey((n) => n + 1)
  }, [])

  if (!activeCamera) {
    return (
      <div className="crm-body crm-body--single">
        <div className="inventory-empty">
          <CameraOff size={16} /> No cameras configured. Add stream URLs under <code>cameras</code> in{' '}
          <code>public/tenant.json</code>.
        </div>
      </div>
    )
  }

  const publicCount = siteUpdates.filter((update) => update.publicVisible).length

  return (
    <div className="crm-body crm-site">
      <div className="crm-body-head">
        <div>
          <p className="eyebrow eyebrow--gold">
            <Camera size={12} /> Live site cameras &amp; progress
          </p>
          <h3>See the building, snapshot it, take an update</h3>
        </div>
        <p className="crm-body-hint">
          Cameras are plug-and-play: add an HLS, MP4, MJPEG snapshot or iframe URL per camera in{' '}
          <code>public/tenant.json</code>. Until then each slot shows a labelled demo feed. {publicCount} of{' '}
          {siteUpdates.length} updates are on the public timeline. You are acting as {roleMeta(role).label}
          {canEditProgress ? '.' : ' (read-only for progress).'}
        </p>
      </div>

      <div className="site-layout">
        <div className="site-main">
          <div className="site-cam-tabs" role="tablist" aria-label="Site cameras">
            {cameras.map((cam) => (
              <button
                key={cam.id}
                type="button"
                role="tab"
                aria-selected={cam.id === activeCamera.id}
                className={`site-cam-tab${cam.id === activeCamera.id ? ' is-active' : ''}`}
                onClick={() => {
                  setActiveCameraId(cam.id)
                  setSnapshot(null)
                }}
              >
                {cam.kind === 'demo' || !cam.url ? <CameraOff size={12} /> : <Video size={12} />}
                {cam.name}
                <em>{cam.kind === 'demo' || !cam.url ? 'Demo' : 'Live'}</em>
              </button>
            ))}
          </div>

          <CameraFeed key={activeCamera.id} camera={activeCamera} onCapture={captureFor} />

          <SiteProgressEditor key={`${activeCamera.id}-${formKey}`} camera={activeCamera} snapshot={snapshot} onDone={() => setSnapshot(null)} />
        </div>

        <aside className="site-side">
          <section className="site-side-card">
            <div className="site-side-head">
              <h4>
                <MapPin size={13} /> Floor progress
              </h4>
              <small>Click a level to see it in 3D</small>
            </div>
            <FloorProgressGrid progress={floorProgress} />
          </section>

          <section className="site-side-card">
            <div className="site-side-head">
              <h4>
                <Clock size={13} /> Update log
              </h4>
              <small>{canApprove ? 'Approvers can switch updates between public and internal.' : 'Public timeline needs HOD, Director or CEO approval to change.'}</small>
            </div>
            <ol className="site-log">
              {siteUpdates.slice(0, 10).map((update: SiteUpdate) => (
                <li key={update.id} className="site-log-item">
                  {update.snapshot && update.snapshot.startsWith('data:') && (
                    <img src={update.snapshot} alt="" className="site-log-thumb" />
                  )}
                  <div className="site-log-copy">
                    <div className="site-log-top">
                      <strong>
                        {update.floorLabel} · {STAGE_META[update.stage].label} {update.percent}%
                      </strong>
                      <span className={`site-vis${update.publicVisible ? ' is-public' : ''}`}>
                        {update.publicVisible ? 'Public' : 'Internal'}
                      </span>
                    </div>
                    <p>{update.note}</p>
                    <small>
                      {formatRelative(update.at)} · {update.by} · {update.cameraId}
                    </small>
                    {canApprove && (
                      <button
                        type="button"
                        className="site-vis-toggle"
                        onClick={() => toggleSiteUpdatePublic(update.id)}
                      >
                        {update.publicVisible ? <EyeOff size={12} /> : <Eye size={12} />}
                        {update.publicVisible ? 'Move to internal only' : 'Publish to timeline'}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  )
}
