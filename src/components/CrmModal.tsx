import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  Building2,
  Camera,
  ChevronRight,
  CircleDollarSign,
  Cloud,
  Crown,
  Database,
  Download,
  EyeOff,
  Inbox,
  Layers,
  Plug,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import {
  CRM_CONNECTORS,
  LEAD_STATUS_META,
  LEAD_STATUS_ORDER,
  connectorMeta,
  type Lead,
  type LeadStatus,
  type SyncDirection,
  type SyncEvent,
} from '../data/crm'
import { TEAM_ROLES, roleCan, roleMeta } from '../data/roles'
import { formatPkr, useProjectStore, type CrmTab } from '../store/useProjectStore'
import { formatRelative } from '../lib/time'
import { useTenant } from '../lib/tenant'
import { SiteTab } from './SiteTab'

const TAB_META: Array<{ id: CrmTab; label: string; cap?: 'executive' | 'connectors' }> = [
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'site', label: 'Site & progress' },
  { id: 'activity', label: 'Activity' },
  { id: 'connections', label: 'Connections', cap: 'connectors' },
  { id: 'executive', label: 'Executive', cap: 'executive' },
]

const DIRECTION_META: Record<SyncDirection, { label: string; icon: typeof Inbox; color: string }> = {
  lead: { label: 'Lead captured', icon: Inbox, color: '#8fc4de' },
  push: { label: 'Pushed to CRM', icon: ArrowUpFromLine, color: '#e3bd79' },
  pull: { label: 'Pulled from CRM', icon: ArrowDownToLine, color: '#5fd3a0' },
  system: { label: 'System', icon: ShieldCheck, color: '#a9b9d6' },
}

const SAMPLE_PAYLOAD = `{
  "event": "lead.created",
  "source": "serene-heights-3d-gallery",
  "data": {
    "ref": "SH-1042",
    "name": "Ahmed Raza",
    "phone": "+923001234567",
    "email": "ahmed@example.com",
    "interest": { "floor": "L18", "unit": "1803", "areaSqft": 1215 },
    "message": "Please share the payment plan.",
    "consent": true
  }
}`

function csvCell(value: string | number | undefined): string {
  const text = value === undefined ? '' : String(value)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function exportLeadsCsv(leads: Lead[]) {
  const header = [
    'Ref',
    'Name',
    'Phone',
    'Email',
    'Status',
    'Owner',
    'Floor',
    'Floor name',
    'Unit',
    'Indicative value (PKR)',
    'Source',
    'Message',
    'Created at',
    'Synced at',
  ]
  const rows = leads.map((lead) => [
    lead.ref,
    lead.name,
    lead.phone,
    lead.email,
    LEAD_STATUS_META[lead.status].label,
    lead.owner,
    lead.floorLabel,
    lead.floorName,
    lead.unitCode,
    lead.valuePkr,
    lead.source,
    lead.message,
    new Date(lead.createdAt).toISOString(),
    new Date(lead.syncedAt).toISOString(),
  ])
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `serene-heights-leads-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function SyncBadge({ lastSyncAt, connectorId, runs }: { lastSyncAt: number | null; connectorId: string; runs: number }) {
  const meta = connectorMeta(connectorId)
  return (
    <div className="crm-syncbar">
      <span className="crm-sync-dot" aria-hidden="true" />
      <span>
        <strong>{meta.name}</strong> · demo connector
      </span>
      <span className="crm-syncbar-sep">·</span>
      <span>Last sync {lastSyncAt ? formatRelative(lastSyncAt) : 'not yet'}</span>
      <span className="crm-syncbar-sep">·</span>
      <span>{runs} manual sync{runs === 1 ? '' : 's'}</span>
      <span className="crm-syncbar-note">No live CRM is connected in this prototype</span>
    </div>
  )
}

function PipelineTab() {
  const leads = useProjectStore((state) => state.leads)
  const setLeadStatus = useProjectStore((state) => state.setLeadStatus)
  const role = useProjectStore((state) => state.role)
  const canEditLeads = roleCan(role, 'leads.edit')

  const counts = useMemo(() => {
    const base: Record<LeadStatus, number> = { new: 0, contacted: 0, qualified: 0, won: 0, lost: 0 }
    leads.forEach((lead) => {
      base[lead.status] += 1
    })
    return base
  }, [leads])

  return (
    <>
      <div className="crm-stats">
        {LEAD_STATUS_ORDER.map((status) => {
          const meta = LEAD_STATUS_META[status]
          return (
            <div key={status}>
              <span>{meta.label}</span>
              <strong style={{ color: meta.color }}>{counts[status]}</strong>
            </div>
          )
        })}
      </div>

      <div className="crm-body">
        <div className="crm-body-head">
          <div>
            <p className="eyebrow eyebrow--gold">Live pipeline</p>
            <h3>Enquiries from the 3D gallery and sales office</h3>
          </div>
          <p className="crm-body-hint">
            {canEditLeads
              ? `Change a stage here and it is pushed to the CRM connector. New enquiries from the 3D gallery appear on this list instantly. Acting as ${roleMeta(role).label}.`
              : `Read-only for ${roleMeta(role).label}: the pipeline is visible for site context, but stage changes are made by Sales, HOD, Director or CEO.`}
          </p>
        </div>

        <div className="lead-list">
          {leads.length === 0 && (
            <div className="inventory-empty">
              <Inbox size={18} /> No enquiries yet — submit one from the 3D gallery.
            </div>
          )}
          {leads.map((lead) => {
            const meta = LEAD_STATUS_META[lead.status]
            return (
              <article className="lead-row" key={lead.id} data-ref={lead.ref}>
                <div className="lead-row-main">
                  <div className="lead-row-top">
                    <span className="lead-ref">{lead.ref}</span>
                    <strong>{lead.name}</strong>
                    <span className="lead-source">{lead.source}</span>
                    <span className="lead-age">{formatRelative(lead.createdAt)}</span>
                  </div>
                  <div className="lead-row-meta">
                    <span>{lead.phone}</span>
                    {lead.email && <span>{lead.email}</span>}
                    <span>
                      {lead.unitCode
                        ? `Unit ${lead.unitCode} · ${lead.floorLabel} ${lead.floorName}`
                        : `${lead.floorLabel} · ${lead.floorName}`}
                    </span>
                    <span>{lead.owner}</span>
                  </div>
                  {lead.message && <p className="lead-message">“{lead.message}”</p>}
                </div>
                <div className="lead-row-side">
                  <strong className="lead-value">{lead.valuePkr ? formatPkr(lead.valuePkr) : 'General enquiry'}</strong>
                  <select
                    className="status-select lead-status-select"
                    aria-label={`Stage for ${lead.ref}`}
                    value={lead.status}
                    disabled={!canEditLeads}
                    title={canEditLeads ? undefined : 'Read-only for your role'}
                    style={{ color: meta.color, background: meta.soft, borderColor: `${meta.color}55`, opacity: canEditLeads ? 1 : 0.7 }}
                    onChange={(event) => setLeadStatus(lead.id, event.target.value as LeadStatus)}
                  >
                    {LEAD_STATUS_ORDER.map((status) => (
                      <option key={status} value={status}>
                        {LEAD_STATUS_META[status].label}
                      </option>
                    ))}
                  </select>
                  <span className="lead-synced">Synced {formatRelative(lead.syncedAt)}</span>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </>
  )
}

function DirectionIcon({ direction }: { direction: SyncDirection }) {
  const meta = DIRECTION_META[direction]
  const Icon = meta.icon
  return (
    <span className="sync-icon" style={{ color: meta.color, borderColor: `${meta.color}44`, background: `${meta.color}14` }}>
      <Icon size={14} />
    </span>
  )
}

function ActivityTab() {
  const syncLog = useProjectStore((state) => state.syncLog)
  return (
    <div className="crm-body crm-body--single">
      <div className="crm-body-head">
        <div>
          <p className="eyebrow eyebrow--gold">Sync activity</p>
          <h3>Every write to and from the sales CRM</h3>
        </div>
        <p className="crm-body-hint">
          Leads, stage changes and unit availability edits are logged here with direction and time. In production
          these entries mirror the real connector’s webhook delivery log.
        </p>
      </div>
      <ol className="sync-feed">
        {syncLog.map((event: SyncEvent) => (
          <li key={event.id} className="sync-event">
            <DirectionIcon direction={event.direction} />
            <div className="sync-event-copy">
              <div className="sync-event-top">
                <strong>{event.title}</strong>
                <span>{formatRelative(event.at)}</span>
              </div>
              <p>{event.detail}</p>
              <small>{DIRECTION_META[event.direction].label}</small>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

function ConnectionsTab() {
  const role = useProjectStore((state) => state.role)
  const crmConnector = useProjectStore((state) => state.crmConnector)
  const setCrmConnector = useProjectStore((state) => state.setCrmConnector)
  const crmRuns = useProjectStore((state) => state.crmRuns)
  const lastSyncAt = useProjectStore((state) => state.lastSyncAt)
  const runCrmSync = useProjectStore((state) => state.runCrmSync)
  const leads = useProjectStore((state) => state.leads)

  const [syncing, setSyncing] = useState(false)
  const [syncNote, setSyncNote] = useState<string | null>(null)
  const timerRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    },
    [],
  )

  const canConnect = roleCan(role, 'connectors')

  const startSync = () => {
    if (!canConnect || syncing) return
    setSyncing(true)
    setSyncNote(null)
    timerRef.current = window.setTimeout(() => {
      const result = runCrmSync()
      setSyncing(false)
      setSyncNote(result)
    }, 850)
  }

  return (
    <div className="crm-body crm-connections">
      {!canConnect && (
        <div className="role-restricted" role="status">
          <ShieldCheck size={15} /> {roleMeta(role).label} can view connector status only — HOD, Director or CEO runs
          CRM sync and switches connectors.
        </div>
      )}
      <div className="crm-body-head">
        <div>
          <p className="eyebrow eyebrow--gold">Connectors</p>
          <h3>Choose the CRM your team already runs</h3>
        </div>
        <p className="crm-body-hint">
          One adapter per CRM, one shared field map. The developer confirmed no CRM publicly — the first discovery
          call picks the connector, then credentials are stored server-side, never in the browser.
        </p>
      </div>

      <div className="connector-grid" role="radiogroup" aria-label="CRM connector">
        {CRM_CONNECTORS.map((connector) => {
          const active = connector.id === crmConnector
          return (
            <button
              key={connector.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`connector-card${active ? ' is-active' : ''}`}
              onClick={() => setCrmConnector(connector.id)}
              disabled={!canConnect}
            >
              <span className="connector-icon">
                <Plug size={15} />
              </span>
              <span className="connector-copy">
                <strong>
                  {connector.name}
                  {active && <em>Demo active</em>}
                </strong>
                <small>{connector.note}</small>
              </span>
            </button>
          )
        })}
      </div>

      <div className="sync-panel-grid">
        <section className="sync-panel">
          <div className="sync-panel-head">
            <span className="sync-panel-icon">
              <RefreshCw size={16} className={syncing ? 'is-spinning' : undefined} />
            </span>
            <div>
              <h4>Two-way sync</h4>
              <p>
                Pulls remote stage changes into the 3D gallery and flushes local enquiries and unit edits to the CRM.
              </p>
            </div>
          </div>
          <button type="button" className="btn btn--gold btn--wide" onClick={startSync} disabled={syncing || !canConnect}>
            <RefreshCw size={14} className={syncing ? 'is-spinning' : undefined} />
            {syncing ? 'Syncing with demo CRM…' : 'Run two-way sync now'}
          </button>
          {syncNote && (
            <p className="sync-result" role="status">
              {syncNote}
            </p>
          )}
          <dl className="sync-facts">
            <div>
              <dt>Connector</dt>
              <dd>{connectorMeta(crmConnector).name} (demo)</dd>
            </div>
            <div>
              <dt>Mode</dt>
              <dd>Two-way · webhook + nightly reconcile</dd>
            </div>
            <div>
              <dt>Last sync</dt>
              <dd>{lastSyncAt ? formatRelative(lastSyncAt) : 'Not yet'}</dd>
            </div>
            <div>
              <dt>Completed syncs</dt>
              <dd>{crmRuns}</dd>
            </div>
          </dl>
          <button type="button" className="btn btn--ghost btn--wide" onClick={() => exportLeadsCsv(leads)}>
            <Download size={14} />
            Export {leads.length} leads as CSV
          </button>
        </section>

        <section className="sync-panel">
          <div className="sync-panel-head">
            <span className="sync-panel-icon">
              <Layers size={16} />
            </span>
            <div>
              <h4>Webhook payload preview</h4>
              <p>Example body posted to the CRM the moment a visitor submits the enquiry form.</p>
            </div>
          </div>
          <pre className="payload-preview">{SAMPLE_PAYLOAD}</pre>
          <p className="sync-panel-foot">
            Field mapping, idempotency keys and conflict rules are documented in{' '}
            <code>docs/CRM-INTEGRATION-ANALYSIS.md</code>.
          </p>
        </section>
      </div>
    </div>
  )
}

function ExecutiveTab() {
  const leads = useProjectStore((state) => state.leads)
  const units = useProjectStore((state) => state.units)
  const syncLog = useProjectStore((state) => state.syncLog)
  const lastSyncAt = useProjectStore((state) => state.lastSyncAt)
  const crmRuns = useProjectStore((state) => state.crmRuns)
  const closeCrm = useProjectStore((state) => state.closeCrm)
  const openInventory = useProjectStore((state) => state.openInventory)

  const stats = useMemo(() => {
    const counts: Record<LeadStatus, number> = { new: 0, contacted: 0, qualified: 0, won: 0, lost: 0 }
    const values: Record<LeadStatus, number> = { new: 0, contacted: 0, qualified: 0, won: 0, lost: 0 }
    leads.forEach((lead) => {
      counts[lead.status] += 1
      values[lead.status] += lead.valuePkr ?? 0
    })
    const openValue = values.new + values.contacted + values.qualified
    const unitList = Object.values(units)
    const unitCounts = {
      total: unitList.length,
      available: unitList.filter((unit) => unit.status === 'available').length,
      reserved: unitList.filter((unit) => unit.status === 'reserved').length,
      sold: unitList.filter((unit) => unit.status === 'sold').length,
      hidden: unitList.filter((unit) => !unit.publicVisible).length,
    }
    const owners = new Map<string, { leads: number; openValue: number; won: number }>()
    leads.forEach((lead) => {
      const entry = owners.get(lead.owner) ?? { leads: 0, openValue: 0, won: 0 }
      entry.leads += 1
      if (lead.status === 'won') entry.won += 1
      else if (lead.status !== 'lost') entry.openValue += lead.valuePkr ?? 0
      owners.set(lead.owner, entry)
    })
    return { counts, values, openValue, wonValue: values.won, unitCounts, owners: [...owners.entries()] }
  }, [leads, units])

  const hiddenUnits = Object.values(units).filter((unit) => !unit.publicVisible)
  const conversion = leads.length > 0 ? Math.round((stats.counts.won / leads.length) * 100) : 0
  const unitTotal = Math.max(1, stats.unitCounts.total)
  const barMax = Math.max(1, ...LEAD_STATUS_ORDER.map((status) => stats.counts[status]))

  return (
    <div className="crm-body crm-body--single">
      <div className="crm-body-head">
        <div>
          <p className="eyebrow eyebrow--gold">
            <Crown size={12} /> Executive view
          </p>
          <h3>One screen for pipeline, inventory and sync health</h3>
        </div>
        <p className="crm-body-hint">
          What the CEO sees: enquiry value by stage, team ownership, inventory exposure and units whose real status
          is still withheld from the public gallery.
        </p>
      </div>

      <div className="exec-kpis">
        <div className="exec-kpi">
          <span>
            <CircleDollarSign size={13} /> Open pipeline value
          </span>
          <strong>{formatPkr(stats.openValue)}</strong>
          <small>Across {stats.counts.new + stats.counts.contacted + stats.counts.qualified} active enquiries</small>
        </div>
        <div className="exec-kpi">
          <span>
            <Sparkles size={13} /> Won value
          </span>
          <strong>{formatPkr(stats.wonValue)}</strong>
          <small>{stats.counts.won} booking{stats.counts.won === 1 ? '' : 's'} marked won</small>
        </div>
        <div className="exec-kpi">
          <span>
            <Activity size={13} /> Lead-to-booking
          </span>
          <strong>{conversion}%</strong>
          <small>{stats.counts.won} of {leads.length} enquiries won · demo data</small>
        </div>
        <div className="exec-kpi">
          <span>
            <RefreshCw size={13} /> Sync health
          </span>
          <strong>{syncLog.length > 0 ? 'Healthy' : 'Idle'}</strong>
          <small>{crmRuns} manual sync{crmRuns === 1 ? '' : 's'} · {(lastSyncAt ? formatRelative(lastSyncAt) : 'Not yet')}</small>
        </div>
      </div>

      <div className="exec-grid">
        <section className="exec-card">
          <h4>Pipeline by stage</h4>
          <div className="exec-bars">
            {LEAD_STATUS_ORDER.map((status) => {
              const meta = LEAD_STATUS_META[status]
              return (
                <div className="exec-bar-row" key={status}>
                  <span>{meta.label}</span>
                  <div className="exec-bar-track">
                    <div
                      className="exec-bar-fill"
                      style={{
                        width: `${Math.max(5, (stats.counts[status] / barMax) * 100)}%`,
                        background: meta.color,
                      }}
                    />
                  </div>
                  <strong>{stats.counts[status]}</strong>
                  <em>{stats.values[status] > 0 ? formatPkr(stats.values[status]) : '—'}</em>
                </div>
              )
            })}
          </div>
        </section>

        <section className="exec-card">
          <h4>Inventory exposure</h4>
          <div className="exec-stack" aria-hidden="true">
            <span style={{ width: `${(stats.unitCounts.available / unitTotal) * 100}%`, background: '#5fd3a0' }} />
            <span style={{ width: `${(stats.unitCounts.reserved / unitTotal) * 100}%`, background: '#e7b45b' }} />
            <span style={{ width: `${(stats.unitCounts.sold / unitTotal) * 100}%`, background: '#e08181' }} />
          </div>
          <div className="exec-legend">
            <span><i style={{ background: '#5fd3a0' }} /> Available <strong>{stats.unitCounts.available}</strong></span>
            <span><i style={{ background: '#e7b45b' }} /> Reserved <strong>{stats.unitCounts.reserved}</strong></span>
            <span><i style={{ background: '#e08181' }} /> Sold <strong>{stats.unitCounts.sold}</strong></span>
          </div>
          <div className="exec-approval">
            <span className="exec-approval-icon">
              <EyeOff size={15} />
            </span>
            <div>
              <strong>
                {stats.unitCounts.hidden} unit{stats.unitCounts.hidden === 1 ? '' : 's'} withheld from public view
              </strong>
              <p>
                {hiddenUnits.length > 0
                  ? hiddenUnits.map((unit) => `${unit.code} (${unit.floorLabel})`).join(', ')
                  : 'All unit statuses are public.'}{' '}
                — CEO approval is required before publishing.
              </p>
            </div>
            <button
              type="button"
              className="btn btn--ghost btn--small"
              onClick={() => {
                closeCrm()
                openInventory()
              }}
            >
              Review inventory <ChevronRight size={13} />
            </button>
          </div>
        </section>

        <section className="exec-card exec-card--wide">
          <h4>Sales team · demo workload</h4>
          <div className="exec-table" role="table" aria-label="Sales team workload">
            <div className="exec-table-row exec-table-head" role="row">
              <span role="columnheader">Owner</span>
              <span role="columnheader">Leads</span>
              <span role="columnheader">Open value</span>
              <span role="columnheader">Won</span>
            </div>
            {stats.owners.map(([owner, entry]) => (
              <div className="exec-table-row" role="row" key={owner}>
                <span role="cell">{owner}</span>
                <span role="cell">{entry.leads}</span>
                <span role="cell">{entry.openValue > 0 ? formatPkr(entry.openValue) : '—'}</span>
                <span role="cell">{entry.won}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

export function CrmModal() {
  const closeCrm = useProjectStore((state) => state.closeCrm)
  const crmTab = useProjectStore((state) => state.crmTab)
  const setCrmTab = useProjectStore((state) => state.setCrmTab)
  const role = useProjectStore((state) => state.role)
  const setRole = useProjectStore((state) => state.setRole)
  const leads = useProjectStore((state) => state.leads)
  const syncLog = useProjectStore((state) => state.syncLog)
  const lastSyncAt = useProjectStore((state) => state.lastSyncAt)
  const crmConnector = useProjectStore((state) => state.crmConnector)
  const crmRuns = useProjectStore((state) => state.crmRuns)
  const siteUpdates = useProjectStore((state) => state.siteUpdates)
  const closeRef = useRef<HTMLButtonElement>(null)
  const tenant = useTenant()

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCrm()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeCrm])

  const tabs = TAB_META.filter((tab) => !tab.cap || roleCan(role, tab.cap))
  const activeTab: CrmTab = tabs.some((tab) => tab.id === crmTab) ? crmTab : 'pipeline'
  const newCount = leads.filter((lead) => lead.status === 'new').length
  const currentRole = roleMeta(role)

  return (
    <div
      className="modal-backdrop crm-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeCrm()
      }}
    >
      <div className="crm-card" role="dialog" aria-modal="true" aria-labelledby="crm-title">
        <div className="crm-head">
          <div className="crm-head-copy">
            <p className="eyebrow eyebrow--gold">
              <Cloud size={12} /> Team workspace · {tenant.crm.label ?? 'demo connector'}
            </p>
            <h2 id="crm-title">Team workspace &amp; CRM sync</h2>
            <p className="inventory-sub">
              Enquiries, inventory, live site cameras and construction updates — one workspace for the whole team,
              synced with the sales CRM.
            </p>
          </div>
          <div className="crm-head-actions">
            <button
              ref={closeRef}
              type="button"
              className="icon-btn crm-close"
              onClick={closeCrm}
              aria-label="Close CRM panel"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="role-bar">
          <div className="role-switch" role="group" aria-label="Team role (demo: switch freely)">
            {TEAM_ROLES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`role-switch-btn${role === item.id ? ' is-active' : ''}`}
                style={role === item.id ? { borderColor: `${item.color}88`, color: item.color, background: `${item.color}1c` } : undefined}
                onClick={() => setRole(item.id)}
                aria-pressed={role === item.id}
                title={item.blurb}
              >
                <span className="role-dot" style={{ background: item.color }} aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>
          <p className="role-blurb">
            <strong style={{ color: currentRole.color }}>{currentRole.label}</strong> — {currentRole.blurb}{' '}
            <em>Demo: switch roles freely to preview each view. Production maps roles to real logins.</em>
          </p>
        </div>

        <div className="crm-tabs" role="tablist" aria-label="Team workspace sections">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`crm-tab${activeTab === tab.id ? ' is-active' : ''}`}
              onClick={() => setCrmTab(tab.id)}
            >
              {tab.id === 'site' && <Camera size={13} />}
              {tab.label}
              {tab.id === 'pipeline' && newCount > 0 && <span className="crm-tab-badge">{newCount} new</span>}
              {tab.id === 'activity' && <span className="crm-tab-count">{syncLog.length}</span>}
              {tab.id === 'site' && <span className="crm-tab-count">{siteUpdates.length}</span>}
            </button>
          ))}
        </div>

        <SyncBadge lastSyncAt={lastSyncAt} connectorId={crmConnector} runs={crmRuns} />

        {activeTab === 'pipeline' && <PipelineTab />}
        {activeTab === 'site' && <SiteTab />}
        {activeTab === 'activity' && <ActivityTab />}
        {activeTab === 'connections' && <ConnectionsTab />}
        {activeTab === 'executive' && roleCan(role, 'executive') && <ExecutiveTab />}

        <div className="crm-foot">
          <span>
            <Database size={12} /> {tenant.dataOwnershipNote ?? 'Demo data only · stored in this browser'}
          </span>
          <span>
            <Building2 size={12} /> {tenant.brandName} · {tenant.productName}
          </span>
        </div>
      </div>
    </div>
  )
}
