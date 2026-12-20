/**
 * CRM-sync demo data types and seed records.
 *
 * Everything in this file is demo/sample data. No live CRM is connected in the
 * prototype: the store simulates the push/pull events a real sync service would
 * exchange with the developer's sales CRM (Zameen CRM, Salesforce, Zoho, Odoo,
 * HubSpot, Pipedrive or a custom REST/Webhook endpoint).
 */

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'won' | 'lost'
export type SyncDirection = 'push' | 'pull' | 'lead' | 'system'

export interface Lead {
  id: string
  ref: string
  name: string
  phone: string
  email?: string
  message?: string
  /** Floor the enquiry belongs to. */
  floorId: string
  floorLabel: string
  floorName: string
  unitId?: string
  unitCode?: string
  /** Indicative value of the unit the buyer asked about (demo figure). */
  valuePkr?: number
  source: string
  status: LeadStatus
  owner: string
  createdAt: number
  syncedAt: number
}

export interface SyncEvent {
  id: string
  at: number
  direction: SyncDirection
  title: string
  detail: string
}

export const LEAD_STATUS_META: Record<
  LeadStatus,
  { label: string; color: string; soft: string }
> = {
  new: { label: 'New', color: '#8fc4de', soft: 'rgba(143, 196, 222, 0.14)' },
  contacted: { label: 'Contacted', color: '#e7b45b', soft: 'rgba(231, 180, 91, 0.14)' },
  qualified: { label: 'Qualified', color: '#e3a86a', soft: 'rgba(227, 168, 106, 0.14)' },
  won: { label: 'Won', color: '#5fd3a0', soft: 'rgba(95, 211, 160, 0.14)' },
  lost: { label: 'Lost', color: '#e08181', soft: 'rgba(224, 129, 129, 0.14)' },
}

export const LEAD_STATUS_ORDER: LeadStatus[] = ['new', 'contacted', 'qualified', 'won', 'lost']

export const CRM_CONNECTORS = [
  {
    id: 'zameen',
    name: 'Zameen CRM',
    note: 'Lahore-built real-estate CRM/ERP: leads, files, installments and dealer commissions. REST/API access confirmed with the vendor during onboarding.',
  },
  {
    id: 'salesforce',
    name: 'Salesforce',
    note: 'Sales Cloud REST API + Platform Events / Outbound Messages for real-time two-way sync.',
  },
  {
    id: 'zoho',
    name: 'Zoho CRM',
    note: 'REST API + instant webhooks; popular with mid-size Pakistani sales teams.',
  },
  {
    id: 'hubspot',
    name: 'HubSpot',
    note: 'CRM objects API + webhooks for lead capture and deal-stage sync.',
  },
  {
    id: 'odoo',
    name: 'Odoo',
    note: 'JSON-RPC API + automation rules. Often used as a combined CRM/ERP for developers.',
  },
  {
    id: 'custom',
    name: 'Custom REST / Webhook',
    note: 'Any in-house or bespoke CRM with an HTTP API or outbound webhook — adapter written to its field map.',
  },
] as const

export type ConnectorId = (typeof CRM_CONNECTORS)[number]['id']

export function connectorMeta(id: string) {
  return CRM_CONNECTORS.find((connector) => connector.id === id) ?? CRM_CONNECTORS[0]
}

export function connectorLabel(id: string): string {
  return `${connectorMeta(id).name} (demo)`
}

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Seeded leads shown on first open. Timestamps are relative to when the demo seeds. */
export function initialLeads(now = Date.now()): Lead[] {
  return [
    {
      id: 'lead-1041',
      ref: 'SH-1041',
      name: 'Ayesha Khan',
      phone: '0300-1234567',
      email: 'ayesha.khan@example.com',
      message:
        'Interested in a smaller residence for rental yield. Please share the payment plan and the current rate per square foot.',
      floorId: 'l19',
      floorLabel: 'L19',
      floorName: 'Residences',
      unitId: 'l19-1803',
      unitCode: '1803',
      valuePkr: Math.round(1215 * 48000),
      source: '3D Sales Gallery',
      status: 'qualified',
      owner: 'Sana · Sales',
      createdAt: now - 52 * MINUTE,
      syncedAt: now - 50 * MINUTE,
    },
    {
      id: 'lead-1040',
      ref: 'SH-1040',
      name: 'Hamza Sheikh',
      phone: '0321-5550192',
      email: 'hamza.sheikh@example.com',
      message: 'Looking for a ~1,200 sq ft apartment for a software team’s relocation. Wants a call on Thursday.',
      floorId: 'l18',
      floorLabel: 'L18',
      floorName: 'Residences',
      unitId: 'l18-1802',
      unitCode: '1802',
      valuePkr: Math.round(1168 * 48000),
      source: '3D Sales Gallery',
      status: 'contacted',
      owner: 'Bilal · Sales',
      createdAt: now - 3 * HOUR,
      syncedAt: now - 3 * HOUR + 2 * MINUTE,
    },
    {
      id: 'lead-1039',
      ref: 'SH-1039',
      name: 'Fatima Noor',
      phone: '0333-7788991',
      message: 'Overseas Pakistani — asked about the advertised 60% profit share and 21 free nights.',
      floorId: 'l20',
      floorLabel: 'L20',
      floorName: 'Residences',
      unitId: 'l20-1901',
      unitCode: '1901',
      valuePkr: Math.round(2298 * 52000),
      source: '3D Sales Gallery',
      status: 'new',
      owner: 'Unassigned',
      createdAt: now - 6 * HOUR,
      syncedAt: now - 6 * HOUR + 1 * MINUTE,
    },
    {
      id: 'lead-1038',
      ref: 'SH-1038',
      name: 'Usman Raza',
      phone: '0345-2211088',
      email: 'usman.raza@example.com',
      message: 'Token received for residence 2003. Booking documents sent.',
      floorId: 'l21',
      floorLabel: 'L21',
      floorName: 'Large Residences',
      unitId: 'l21-2003',
      unitCode: '2003',
      valuePkr: Math.round(3000 * 52000),
      source: 'Walk-in · Sales office',
      status: 'won',
      owner: 'Sana · Sales',
      createdAt: now - 1 * DAY,
      syncedAt: now - 1 * DAY + 10 * MINUTE,
    },
    {
      id: 'lead-1037',
      ref: 'SH-1037',
      name: 'Maryam Javed',
      phone: '0301-9988776',
      message: 'Asked about the largest upper residence (2006) and whether the roof helipad is shared. Price on request.',
      floorId: 'l23',
      floorLabel: 'L23',
      floorName: 'Large Residences',
      unitId: 'l23-2006',
      unitCode: '2006',
      source: '3D Sales Gallery',
      status: 'contacted',
      owner: 'Bilal · Sales',
      createdAt: now - 2 * DAY,
      syncedAt: now - 2 * DAY + 3 * MINUTE,
    },
  ]
}

/** Seed activity feed shown on first open. */
export function initialSyncLog(now = Date.now()): SyncEvent[] {
  return [
    {
      id: 'sync-seed-1',
      at: now - 50 * MINUTE,
      direction: 'lead',
      title: 'Lead SH-1041 routed to Sana · Sales',
      detail: 'Source: 3D Sales Gallery · Unit 1803 (L18) · SLA clock started.',
    },
    {
      id: 'sync-seed-2',
      at: now - 2 * HOUR,
      direction: 'push',
      title: 'Unit 1904 updated to Reserved',
      detail: 'L20 · Residences 1901–1914 · pushed to CRM with hold ref HOLD-4460.',
    },
    {
      id: 'sync-seed-3',
      at: now - 5 * HOUR,
      direction: 'pull',
      title: 'Availability refreshed from CRM',
      detail: '146 units reconciled · 0 conflicts · prices unchanged.',
    },
    {
      id: 'sync-seed-4',
      at: now - 1 * DAY + 10 * MINUTE,
      direction: 'push',
      title: 'Lead SH-1038 marked Won',
      detail: 'Unit 2003 (L21) · deal written back to CRM · receipt logged.',
    },
    {
      id: 'sync-seed-5',
      at: now - 1 * DAY - 20 * MINUTE,
      direction: 'system',
      title: 'Visibility rule applied · Unit 1704',
      detail: 'Real status hidden from public view until CEO approval — still visible to the team.',
    },
  ]
}
