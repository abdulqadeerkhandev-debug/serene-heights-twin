import { useEffect, useState } from 'react'
import {
  Bell,
  BookOpen,
  Clapperboard,
  BrainCircuit,
  Building2,
  Camera,
  Car,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  FileJson,
  Film,
  KeyRound,
  Layers,
  Lock,
  Paintbrush,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { roleCan } from '../data/roles'
import {
  DEFAULT_TENANT,
  getTenant,
  hasTenantOverrides,
  resetTenantOverrides,
  setNexoraUrl,
  setTenantOverride,
  tenantFeature,
  tenantJsonForExport,
  useTenant,
  type CameraKind,
  type TenantOverrides,
} from '../lib/tenant'
import { useProjectStore } from '../store/useProjectStore'

/**
 * Admin & settings panel.
 *
 * The team's control room for the gallery itself: feature switches (Nexora,
 * cameras, CRM, inventory, enquiries), branding and accent colour, the Nexora
 * endpoint, camera sources, and a one-click export of `tenant.json`.
 *
 * Overrides are stored per browser (`serene-heights-tenant-v1`) and layered on
 * top of the deployed `tenant.json`, so a sales head can flip a switch for a
 * demo without a redeploy. Downloading the export and committing it to
 * `public/tenant.json` makes the same settings permanent for every viewer —
 * GitHub Actions redeploys the site on push.
 */
export function AdminModal() {
  const closeAdmin = useProjectStore((state) => state.closeAdmin)
  const role = useProjectStore((state) => state.role)
  const [draft, setDraft] = useState(() => {
    const tenant = getTenant()
    return {
      brandName: tenant.brandName,
      productName: tenant.productName,
      location: tenant.location,
      pageTitle: tenant.pageTitle,
      accent: tenant.accent,
      dataOwnershipNote: tenant.dataOwnershipNote ?? '',
      nexoraUrl: tenant.nexora.url,
    }
  })
  const [nexoraDraft, setNexoraDraft] = useState(() => getTenant().nexora.url)
  const [copied, setCopied] = useState<'json' | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeAdmin()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeAdmin])

  const tenant = useTenant()
  const canControl = roleCan(role, 'publish.approve')
  const overrides = hasTenantOverrides()

  // Recomputed on every render so a switch flip is reflected in the export at once.
  const exportJson = tenantJsonForExport()

  const flashSaved = () => {
    setSavedFlash(true)
    window.setTimeout(() => setSavedFlash(false), 1600)
  }

  const patch = (value: TenantOverrides) => {
    setTenantOverride(value)
    flashSaved()
  }

  const toggleFeature = (feature: keyof typeof tenant.features) => {
    patch({ features: { [feature]: !tenant.features[feature] } })
  }

  const updateCamera = (id: string, changes: { kind?: CameraKind; url?: string }) => {
    const cameras = tenant.cameras.map((camera) =>
      camera.id === id ? { ...camera, ...changes } : camera,
    )
    patch({ cameras })
  }

  const applyBranding = () => {
    patch({
      brandName: draft.brandName.trim() || DEFAULT_TENANT.brandName,
      productName: draft.productName.trim() || DEFAULT_TENANT.productName,
      location: draft.location.trim() || DEFAULT_TENANT.location,
      pageTitle: draft.pageTitle.trim() || DEFAULT_TENANT.pageTitle,
      accent: /^#[0-9a-fA-F]{6}$/.test(draft.accent.trim()) ? draft.accent.trim() : tenant.accent,
      dataOwnershipNote: draft.dataOwnershipNote.trim(),
    })
  }

  const applyNexora = () => {
    patch({ nexora: { url: nexoraDraft.trim().replace(/\/$/, '') } })
    setNexoraUrl(nexoraDraft.trim())
  }

  const download = () => {
    const blob = new Blob([tenantJsonForExport()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'tenant.json'
    link.click()
    URL.revokeObjectURL(url)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tenantJsonForExport())
      setCopied('json')
      window.setTimeout(() => setCopied(null), 1800)
    } catch {
      // Clipboard blocked — the download button still works.
    }
  }

  const featureRows: Array<{
    id: keyof typeof tenant.features
    label: string
    blurb: string
    icon: typeof BrainCircuit
  }> = [
    { id: 'nexora', label: 'Nexora Intelligence', blurb: '“Ask Nexora” chip, knowledge pack and event bridge.', icon: BrainCircuit },
    { id: 'cameras', label: 'Site cameras & progress', blurb: 'Live camera feeds and the public construction timeline.', icon: Camera },
    { id: 'crm', label: 'CRM & leads workspace', blurb: 'Team workspace, lead capture, CRM sync connector.', icon: Database },
    { id: 'inventory', label: 'Inventory workspace', blurb: 'Unit table, status edits and publish approvals.', icon: Building2 },
    { id: 'leads', label: 'Enquiry button', blurb: '“Enquire” call to action for visitors.', icon: Bell },
    { id: 'xray', label: 'X-ray & stock board', blurb: 'See through the tower; “which floor has how many left”.', icon: Layers },
    { id: 'drive', label: 'Drive mode', blurb: 'Keyboard car walkthrough: the boulevard, service road, entrance and switchback ramp up the parking decks.', icon: Car },
    { id: 'media', label: 'Project media', blurb: 'Client video and images on the project pages.', icon: Film },
    { id: 'tvc', label: 'TVC tour', blurb: 'The developer’s launch film, shot by shot, on the stage.', icon: Clapperboard },
  ]

  return (
    <div
      className="modal-backdrop admin-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeAdmin()
      }}
    >
      <div className="admin-card" role="dialog" aria-modal="true" aria-labelledby="admin-title">
        <header className="admin-head">
          <div>
            <p className="eyebrow eyebrow--gold">
              <Sparkles size={12} /> Admin &amp; settings
            </p>
            <h2 id="admin-title">Control the gallery</h2>
            <p className="admin-sub">
              Feature switches, branding, Nexora endpoint and camera sources. Changes apply to this browser
              immediately; the exported <code>tenant.json</code> makes them permanent for every viewer.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={closeAdmin} aria-label="Close admin panel">
            <X size={18} />
          </button>
        </header>

        {!canControl && (
          <div className="admin-lock">
            <Lock size={14} />
            <span>
              You are previewing as <strong>{role}</strong>. HOD, Director or CEO can change site settings —
              switch role in the Team workspace to edit.
            </span>
          </div>
        )}

        <div className="admin-body">
          {/* Feature switches ------------------------------------------------ */}
          <section className="admin-section">
            <div className="admin-section-head">
              <h3>
                <Sparkles size={14} /> Feature switches
              </h3>
              <span className="admin-tag">Live for this browser</span>
            </div>
            <div className="admin-feature-grid">
              {featureRows.map((row) => {
                const Icon = row.icon
                const on = row.id === 'nexora' ? tenant.features.nexora && tenant.nexora.enabled : tenant.features[row.id]
                return (
                  <button
                    key={row.id}
                    type="button"
                    className={`admin-feature${on ? ' is-on' : ''}`}
                    onClick={() => canControl && toggleFeature(row.id)}
                    aria-pressed={on}
                    disabled={!canControl}
                  >
                    <span className="admin-feature-icon">
                      <Icon size={16} />
                    </span>
                    <span className="admin-feature-copy">
                      <strong>{row.label}</strong>
                      <small>{row.blurb}</small>
                    </span>
                    <span className="admin-switch" aria-hidden="true">
                      <span />
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Branding -------------------------------------------------------- */}
          <section className="admin-section">
            <div className="admin-section-head">
              <h3>
                <Paintbrush size={14} /> Branding
              </h3>
              <span className="admin-tag">tenant.json</span>
            </div>
            <div className="admin-form-grid">
              <label>
                Brand name
                <input
                  value={draft.brandName}
                  onChange={(event) => setDraft({ ...draft, brandName: event.target.value })}
                  disabled={!canControl}
                />
              </label>
              <label>
                Product name
                <input
                  value={draft.productName}
                  onChange={(event) => setDraft({ ...draft, productName: event.target.value })}
                  disabled={!canControl}
                />
              </label>
              <label>
                Location line
                <input
                  value={draft.location}
                  onChange={(event) => setDraft({ ...draft, location: event.target.value })}
                  disabled={!canControl}
                />
              </label>
              <label>
                Browser title
                <input
                  value={draft.pageTitle}
                  onChange={(event) => setDraft({ ...draft, pageTitle: event.target.value })}
                  disabled={!canControl}
                />
              </label>
              <label className="admin-accent-field">
                Accent colour
                <span className="admin-accent-row">
                  <input
                    type="color"
                    value={/^#[0-9a-fA-F]{6}$/.test(draft.accent) ? draft.accent : tenant.accent}
                    onChange={(event) => setDraft({ ...draft, accent: event.target.value })}
                    disabled={!canControl}
                    aria-label="Pick accent colour"
                  />
                  <input
                    value={draft.accent}
                    onChange={(event) => setDraft({ ...draft, accent: event.target.value })}
                    disabled={!canControl}
                  />
                </span>
              </label>
              <label className="admin-wide">
                Data ownership / demo note
                <textarea
                  rows={2}
                  value={draft.dataOwnershipNote}
                  onChange={(event) => setDraft({ ...draft, dataOwnershipNote: event.target.value })}
                  disabled={!canControl}
                />
              </label>
            </div>
            <div className="admin-actions">
              <button type="button" className="btn btn--gold btn--sm" onClick={applyBranding} disabled={!canControl}>
                <Save size={13} /> Apply branding
              </button>
              <span className="admin-hint">Rebrands the header, title and gold accent everywhere.</span>
            </div>
          </section>

          {/* Nexora ---------------------------------------------------------- */}
          <section className="admin-section">
            <div className="admin-section-head">
              <h3>
                <BrainCircuit size={14} /> Nexora Intelligence
              </h3>
              <span className={`admin-tag${tenantFeature('nexora') ? ' is-on' : ''}`}>
                {tenantFeature('nexora') ? 'Connected' : 'Off'}
              </span>
            </div>
            <div className="admin-inline">
              <label className="admin-grow">
                Nexora instance URL
                <input
                  value={nexoraDraft}
                  placeholder="https://nexora.your-domain.com  (leave blank to use the local knowledge pack)"
                  onChange={(event) => setNexoraDraft(event.target.value)}
                  disabled={!canControl}
                />
              </label>
              <button type="button" className="btn btn--ghost btn--sm" onClick={applyNexora} disabled={!canControl}>
                <Save size={13} /> Save endpoint
              </button>
            </div>
            <p className="admin-hint">
              With a URL set, the bridge also POSTs each event to{' '}
              <code>&lt;url&gt;/integrations/serene-heights/events</code> and “Ask Nexora” calls{' '}
              <code>&lt;url&gt;/ask</code>. With no URL, answers come from the bundled knowledge pack.
            </p>
            <div className="admin-chip-row">
              <span className={`admin-chip${tenant.features.nexora ? ' is-on' : ''}`}>
                <Eye size={12} /> Chip visible: {tenant.features.nexora ? 'yes' : 'no'}
              </span>
              <span className={`admin-chip${tenant.nexora.enabled ? ' is-on' : ''}`}>
                <KeyRound size={12} /> Endpoint enabled: {tenant.nexora.enabled ? 'yes' : 'no'}
              </span>
            </div>
          </section>

          {/* Cameras --------------------------------------------------------- */}
          <section className="admin-section">
            <div className="admin-section-head">
              <h3>
                <Camera size={14} /> Site cameras
              </h3>
              <span className="admin-tag">{tenant.cameras.length} sources</span>
            </div>
            <div className="admin-camera-list">
              {tenant.cameras.map((camera) => (
                <div className="admin-camera-row" key={camera.id}>
                  <div className="admin-camera-name">
                    <strong>{camera.name}</strong>
                    <small>{camera.note}</small>
                  </div>
                  <select
                    value={camera.kind}
                    onChange={(event) => updateCamera(camera.id, { kind: event.target.value as CameraKind })}
                    disabled={!canControl}
                    aria-label={`${camera.name} source type`}
                  >
                    <option value="demo">Demo feed</option>
                    <option value="hls">HLS stream (.m3u8)</option>
                    <option value="mp4">MP4 snapshot loop</option>
                    <option value="iframe">Embed (iframe)</option>
                    <option value="image">Still image</option>
                  </select>
                  <input
                    value={camera.url ?? ''}
                    placeholder={camera.kind === 'demo' ? 'No URL needed for demo feed' : 'https://…'}
                    onChange={(event) => updateCamera(camera.id, { url: event.target.value })}
                    disabled={!canControl || camera.kind === 'demo'}
                    aria-label={`${camera.name} stream URL`}
                  />
                </div>
              ))}
            </div>
            <p className="admin-hint">
              Camera kinds and URLs are stored in <code>tenant.json</code>. HLS needs a browser with native
              playback or a manifest that CORS allows; the demo feed always renders as “DEMO FEED · NO LIVE STREAM”.
            </p>
          </section>

          {/* Export ---------------------------------------------------------- */}
          <section className="admin-section admin-section--export">
            <div className="admin-section-head">
              <h3>
                <FileJson size={14} /> Export tenant.json
              </h3>
              {overrides && (
                <button type="button" className="admin-reset" onClick={() => { resetTenantOverrides(); flashSaved() }}>
                  <RotateCcw size={12} /> Reset local overrides
                </button>
              )}
            </div>
            <p className="admin-hint">
              Commit this file as <code>public/tenant.json</code> (or <code>public/tenants/&lt;id&gt;.json</code>)
              and push to <code>main</code>. GitHub Actions redeploys and every viewer sees these settings.
            </p>
            <pre className="admin-export" tabIndex={0}>
              {exportJson}
            </pre>
            <div className="admin-actions">
              <button type="button" className="btn btn--gold btn--sm" onClick={copy}>
                {copied === 'json' ? <Check size={13} /> : <Copy size={13} />}
                {copied === 'json' ? 'Copied' : 'Copy JSON'}
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={download}>
                <Download size={13} /> Download tenant.json
              </button>
              <span className="admin-hint">
                {savedFlash
                  ? 'Saved to this browser — export and commit to make it permanent.'
                  : overrides
                    ? 'Local overrides are active and included in the export.'
                    : 'No local overrides — this is the deployed config.'}
              </span>
            </div>
          </section>

          {/* Help ------------------------------------------------------------ */}
          <section className="admin-section admin-section--help">
            <h3>
              <BookOpen size={14} /> Where things live
            </h3>
            <ul className="admin-help-list">
              <li>
                <Code2 size={13} />
                <span>
                  <strong>Feature flags, brand, CRM default:</strong> <code>public/tenant.json</code> — no rebuild needed.
                </span>
              </li>
              <li>
                <Trash2 size={13} />
                <span>
                  <strong>Inventory, prices and plans:</strong> <code>src/data/plans.ts</code> and <code>src/data/project.ts</code>.
                </span>
              </li>
              <li>
                <BrainCircuit size={13} />
                <span>
                  <strong>Nexora knowledge pack:</strong> <code>src/lib/nexora.ts</code>; endpoint via this panel or <code>?nexora=</code>.
                </span>
              </li>
            </ul>
            <p className="admin-foot-note">
              Settings are demo-grade: the PIN and role switch are client-side. Before handling real buyer data,
              put authentication in front of the team workspace — see <code>docs/ADMIN-CONTROL.md</code>.
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
