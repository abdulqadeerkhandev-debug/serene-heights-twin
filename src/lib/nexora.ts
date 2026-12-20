import { FLOORS, PROJECT, STATUS_META, ZONES, type Unit } from '../data/project'
import { LEAD_STATUS_META, connectorLabel, type Lead, type SyncEvent } from '../data/crm'
import { STAGE_META, type FloorProgress, type SiteUpdate } from '../data/site'
import { roleClearance, type TeamRole } from '../data/roles'
import { getTenant, nexoraUrl } from './tenant'

/**
 * Bridge between the 3D Sales Gallery and Nexora Intelligence ("the company
 * brain"). Every domain write is emitted as a typed event through three
 * transports so it works wherever the gallery is hosted:
 *
 *   1. `window.postMessage` — when the gallery is embedded in a Nexora portal.
 *   2. `window` CustomEvent `nexora:event` — for same-page / browser listeners.
 *   3. HTTP POST to `<nexoraUrl>/integrations/serene-heights/events` — when a
 *      Nexora instance URL is configured (tenant JSON or `?nexora=`).
 *
 * A structured knowledge pack (Markdown, with section access tiers) can be
 * published to `<nexoraUrl>/integrations/serene-heights/knowledge`, and
 * questions are answered by Nexora's permission-aware search when online or by
 * the identical local fallback when offline.
 */

export interface KnowledgeInput {
  units: Record<string, Unit>
  leads: Lead[]
  syncLog: SyncEvent[]
  siteUpdates: SiteUpdate[]
  floorProgress: Record<string, FloorProgress>
  generatedAt?: number
}

export type KnowledgeAccess = 'public' | 'team' | 'ceo'

export interface KnowledgeSection {
  title: string
  access: KnowledgeAccess
  body: string
}

export interface KnowledgeCitation {
  title: string
  access: string
  score: number
}

export interface NexoraAnswer {
  answer: string
  citations: KnowledgeCitation[]
  source: 'nexora' | 'local'
  notice?: string
}

export interface NexoraEvent {
  id: string
  type: string
  at: number
  tenant: string
  data: Record<string, unknown>
}

const OUTBOX_LIMIT = 60
const outbox: NexoraEvent[] = []
const deliveredIds = new Set<string>()
const listeners = new Set<() => void>()
let eventSeq = 0

function accessRank(access: KnowledgeAccess): number {
  if (access === 'ceo') return 2
  if (access === 'team') return 1
  return 0
}

function clearanceRank(role: TeamRole | 'public'): number {
  const clearance = roleClearance(role)
  if (clearance === 'executive') return 2
  if (clearance === 'team') return 1
  return 0
}

/* ------------------------------------------------------------------ */
/* Event outbox                                                         */
/* ------------------------------------------------------------------ */

async function postNexoraEvent(url: string, event: NexoraEvent): Promise<boolean> {
  try {
    const response = await fetch(`${url}/integrations/serene-heights/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(event),
    })
    return response.ok
  } catch {
    return false
  }
}

function notifyOutbox() {
  listeners.forEach((listener) => listener())
}

export function subscribeNexoraOutbox(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getNexoraOutbox(): NexoraEvent[] {
  return outbox
}

export function isNexoraDelivered(id: string): boolean {
  return deliveredIds.has(id)
}

export function emitNexoraEvent(type: string, data: Record<string, unknown> = {}) {
  eventSeq += 1
  const event: NexoraEvent = {
    id: `evt-${Date.now().toString(36)}-${eventSeq}`,
    type,
    at: Date.now(),
    tenant: getTenant().id,
    data,
  }
  outbox.unshift(event)
  if (outbox.length > OUTBOX_LIMIT) outbox.length = OUTBOX_LIMIT
  notifyOutbox()

  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent('nexora:event', { detail: event }))
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ source: 'serene-heights-twin', kind: 'nexora:event', event }, '*')
    }
  } catch {
    // Non-fatal: the event is still in the outbox for manual flush.
  }

  const url = nexoraUrl()
  if (url) {
    void postNexoraEvent(url, event).then((ok) => {
      if (ok) {
        deliveredIds.add(event.id)
        notifyOutbox()
      }
    })
  }
}

/** Retry delivery of every undelivered event. Returns how many were accepted. */
export async function flushNexoraOutbox(): Promise<{ delivered: number; pending: number }> {
  const url = nexoraUrl()
  if (!url) return { delivered: 0, pending: outbox.filter((event) => !deliveredIds.has(event.id)).length }
  let delivered = 0
  for (const event of [...outbox].reverse()) {
    if (deliveredIds.has(event.id)) continue
    if (await postNexoraEvent(url, event)) {
      deliveredIds.add(event.id)
      delivered += 1
    }
  }
  notifyOutbox()
  return { delivered, pending: outbox.filter((event) => !deliveredIds.has(event.id)).length }
}

/* ------------------------------------------------------------------ */
/* Knowledge pack (Markdown + section ACLs)                             */
/* ------------------------------------------------------------------ */

function fmtPkr(value?: number): string {
  if (!value) return 'On request'
  if (value >= 10000000) return `PKR ${(value / 10000000).toFixed(2)} crore`
  if (value >= 100000) return `PKR ${(value / 100000).toFixed(1)} lakh`
  return `PKR ${value.toLocaleString('en-PK')}`
}

function fmtArea(value: number): string {
  return `${value.toLocaleString('en-US')} sq ft`
}

function section(title: string, access: KnowledgeAccess, lines: string[]): string {
  return `## ${title}\n_Access: ${access}_\n${lines.join('\n').trim()}\n`
}

export function buildKnowledgePack(input: KnowledgeInput): string {
  const tenant = getTenant()
  const generatedAt = input.generatedAt ?? Date.now()
  const unitList = Object.values(input.units)
  const floorUnits = (floorId: string) => FLOORS.find((floor) => floor.id === floorId)?.unitIds ?? []
  const floorAvailable = (floorId: string) =>
    floorUnits(floorId).filter((id) => input.units[id]?.status === 'available' && input.units[id]?.publicVisible).length

  const statusLines = FLOORS.map((floor) => {
    const total = floor.unitIds.length
    const progress = input.floorProgress[floor.id]
    const available = floorAvailable(floor.id)
    const inventory = total === 0 ? 'no saleable units listed' : `${available} of ${total} publicly available`
    const stage = progress ? ` · ${STAGE_META[progress.stage].label} ${progress.percent}%` : ''
    return `- ${floor.code} · ${floor.name} (${ZONES[floor.zone].label}) — ${floor.status}${stage} · ${inventory}`
  })

  const publicInventoryLines = FLOORS.flatMap((floor) =>
    floor.unitIds
      .map((id) => input.units[id])
      .filter((unit): unit is Unit => Boolean(unit && unit.publicVisible))
      .map(
        (unit) =>
          `- ${unit.code} · ${unit.floorLabel} ${FLOORS.find((floor) => floor.id === unit.floorId)?.name ?? ''} · ${unit.type} · ${fmtArea(unit.areaSqft)} · ${STATUS_META[unit.status].label} · ${fmtPkr(unit.pricePkr)}`,
      ),
  )

  const fullInventoryLines = unitList.map(
    (unit) =>
      `- ${unit.code} · ${unit.floorLabel} · ${unit.type} · ${fmtArea(unit.areaSqft)} · ${STATUS_META[unit.status].label} · ${unit.publicVisible ? 'public' : 'HIDDEN FROM PUBLIC'} · ${fmtPkr(unit.pricePkr)}`,
  )

  const publicProgress = input.siteUpdates
    .filter((update) => update.publicVisible)
    .map(
      (update) =>
        `- ${update.floorLabel} · ${STAGE_META[update.stage].label} ${update.percent}% · ${update.note} (logged ${new Date(update.at).toISOString().slice(0, 10)} by ${update.by})`,
    )

  const hiddenUnits = unitList.filter((unit) => !unit.publicVisible)
  const preview = unitList.find((unit) => unit.id === 'l20-1904')

  const leadCounts = input.leads.reduce<Record<string, number>>((acc, lead) => {
    acc[lead.status] = (acc[lead.status] ?? 0) + 1
    return acc
  }, {})
  const pipelineSummary = [
    `- Total enquiries: ${input.leads.length}`,
    ...Object.entries(leadCounts).map(([status, count]) => `- ${LEAD_STATUS_META[status as keyof typeof LEAD_STATUS_META].label}: ${count}`),
    `- CRM connector (demo): ${connectorLabel(getTenant().crm.defaultConnector)}`,
  ]
  const leadRegister = input.leads.map(
    (lead) =>
      `- ${lead.ref} · ${lead.name} · ${lead.phone}${lead.email ? ` · ${lead.email}` : ''} · ${lead.unitCode ? `Unit ${lead.unitCode}` : lead.floorLabel} · ${LEAD_STATUS_META[lead.status].label} · ${lead.owner} · ${fmtPkr(lead.valuePkr)} · source ${lead.source}`,
  )
  const syncActivity = input.syncLog
    .slice(0, 12)
    .map((event) => `- ${new Date(event.at).toISOString().slice(0, 16).replace('T', ' ')} · [${event.direction}] ${event.title} — ${event.detail}`)

  return [
    `# ${PROJECT.name} ${PROJECT.city} — Twin Knowledge Pack`,
    `_Tenant: ${tenant.id} · generated ${new Date(generatedAt).toISOString()} by the 3D Sales Gallery._\n`,
    section('Project facts', 'public', [
      `- ${PROJECT.name} ${PROJECT.city} — ${PROJECT.kicker}. Tagline: ${PROJECT.tagline}.`,
      `- ${PROJECT.summary}`,
      `- Delivery timeline: ${PROJECT.deliveryTimeline}.`,
      `- Contact: ${PROJECT.contact.corporate} (corporate), ${PROJECT.contact.sales} (sales), ${PROJECT.contact.apartments} (apartments), ${PROJECT.contact.email}. Address: ${PROJECT.contact.address}.`,
      `- Programme on the sanctioned drawings: ${PROJECT.programme.map((item) => `${item.label}: ${item.value}`).join('; ')}.`,
      '- June 2026 marketing catalogue (alternative, disclosed not reconciled): LG+6 shops (LG, G, 1F–5F), 5 parking floors (6F–10F), 5 corporate office floors (11F–15F), 2 boutique hotel-apartment floors (16F–17F), penthouses (18F–19F), roof garden with helipad — 21 storeys. Portals claim 24, artwork 23. The drawing set (24 levels) is the source used for the twin’s floor model.',
      '- Tower footprint on the drawings: 94′ × 256′ hall, 8′ central passage, two 43′ banks.',
    ]),
    section('Sanctioned level status', 'public', [
      '- Level 01 is the only level marked handed over (confirmed by the client). All other levels are under construction / provisional.',
      ...statusLines,
    ]),
    section('Public availability', 'public', [
      'Only units approved for public display are listed. Units not listed are available on request.',
      ...publicInventoryLines,
    ]),
    section('Indicative price guidance (not developer prices)', 'public', [
      '- No published price exists for any drawn unit. The gallery shows indicative benchmarks only: shops PKR 62,000 per sq ft; residences PKR 48,000 per sq ft (PKR 52,000 for the larger 20xx units).',
      '- Drawn areas: shops 464–4,772 sq ft; residences 713–3,737.5 sq ft; parking decks have no saleable units.',
      '- The 520 sq ft 1-bedroom in the broker proposal is quoted at PKR 2.86 crore (proposal sheet) vs PKR 2.75 crore (artwork) with 25% down and 48 monthly installments — those documents describe the catalogue’s hotel-apartment programme and are not part of the sanctioned drawing set.',
      '- Marketing perks (21 free nights, 60% profit share, 12–14% claimed returns) are not guaranteed — verify in the sale agreement.',
      '- Delivery: 48 months per the Jun 2026 catalogue; website and some partners state 36 months — confirm in the sale agreement.',
    ]),
    section('Open questions for the developer', 'public', [
      '- Written reconciliation: sanctioned drawings 24 levels vs June 2026 catalogue 21 levels vs portals 24 vs artwork 23.',
      '- Net/gross areas and which floors are commercial vs office/hotel — the drawings show shops and residences only.',
      '- Final sales inventory sheet with live statuses, prices and payment plans.',
      '- Level 01 fit-out and handover document.',
      '- Real CRM name and API access; live site-camera stream URLs.',
      '- Approval number reconciliation: partner listing LDA/DTP-III/3173 vs site-board photo LDA/TP/32 (both dated 28 April 2026).',
    ]),
    section('Full inventory with real statuses', 'team', [
      'Internal view — includes unit statuses hidden from the public gallery.',
      ...fullInventoryLines,
      ...hiddenUnits.map((unit) => `- Withheld from public view: ${unit.code} (${unit.floorLabel}) — ${unit.note ?? 'status shown as on request publicly.'}`),
    ]),
    section('Sales pipeline summary', 'team', pipelineSummary),
    section('Construction progress updates', 'public', [
      'Level 01 is the only level confirmed handed over. Other percentages are demo placeholders unless a live camera/site report has replaced them.',
      ...publicProgress,
    ]),
    section('All construction updates and floor progress', 'team', [
      ...input.siteUpdates.map(
        (update) =>
          `- ${update.floorLabel} · ${STAGE_META[update.stage].label} ${update.percent}% · ${update.publicVisible ? 'public' : 'internal'} · ${update.note} · by ${update.by} · camera ${update.cameraId}`,
      ),
      ...Object.entries(input.floorProgress).map(([floorId, progress]) => {
        const floor = FLOORS.find((item) => item.id === floorId)
        return `- Floor progress ${floor?.code ?? floorId}: ${STAGE_META[progress.stage].label} ${progress.percent}%`
      }),
    ]),
    section('Lead register (confidential)', 'ceo', leadRegister.length > 0 ? leadRegister : ['- No leads recorded.']),
    section('CRM sync activity', 'ceo', syncActivity.length > 0 ? syncActivity : ['- No sync events yet.']),
    section('Example unit economics (indicative)', 'public', [
      preview
        ? `- ${preview.code} (${preview.floorLabel}) · ${preview.type} · ${fmtArea(preview.areaSqft)} · ${fmtPkr(preview.pricePkr)} at PKR ${Math.round(preview.rate ?? 0).toLocaleString('en-US')}/sq ft (indicative) · dimensions on the drawing ${preview.dim ?? '—'}.`
        : '- No unit selected for an example.',
    ]),
  ].join('\n')
}

/* ------------------------------------------------------------------ */
/* Retrieval (shared contract with Nexora's /ask endpoint)             */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'what', 'which', 'who', 'how', 'many', 'much', 'does', 'with', 'from', 'that', 'this',
  'there', 'their', 'about', 'have', 'has', 'was', 'were', 'will', 'can', 'you', 'your', 'please', 'tell', 'give',
  'show', 'list', 'any', 'all', 'into', 'our', 'its', 'been', 'being', 'not', 'but', 'per',
])

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOPWORDS.has(word))
}

export function parseKnowledgePack(markdown: string): KnowledgeSection[] {
  const sections: KnowledgeSection[] = []
  const blocks = markdown.split(/^## /m).slice(1)
  for (const block of blocks) {
    const newline = block.indexOf('\n')
    const title = (newline === -1 ? block : block.slice(0, newline)).trim()
    let body = newline === -1 ? '' : block.slice(newline + 1)
    const accessMatch = /^_Access:\s*(public|team|ceo)_\s*$/m.exec(body)
    const access: KnowledgeAccess = accessMatch ? (accessMatch[1] as KnowledgeAccess) : 'public'
    if (accessMatch) body = body.replace(accessMatch[0], '')
    sections.push({ title, access, body: body.trim() })
  }
  return sections
}

export function searchKnowledge(
  markdown: string,
  question: string,
  role: TeamRole | 'public',
): NexoraAnswer {
  const terms = tokenize(question)
  const allowed = clearanceRank(role)
  const sections = parseKnowledgePack(markdown).filter((item) => accessRank(item.access) <= allowed)
  if (sections.length === 0) {
    return {
      answer: 'No knowledge sections are available for this role yet.',
      citations: [],
      source: 'local',
    }
  }
  if (terms.length === 0) {
    return {
      answer: 'Ask about availability, prices, the building configuration, construction progress or what is pending from the developer.',
      citations: [],
      source: 'local',
    }
  }

  const scored = sections
    .map((item) => {
      const titleTerms = new Set(tokenize(item.title))
      const bodyLower = item.body.toLowerCase()
      let score = 0
      for (const term of terms) {
        if (titleTerms.has(term)) score += 3
        const occurrences = bodyLower.split(term).length - 1
        if (occurrences > 0) score += 1 + Math.min(occurrences, 3) * 0.25
      }
      if (/\b(1904|1903|2003|1803|2001)\b/.test(question.toLowerCase()) && /\b(1904|1903|2003|1803|2001)\b/.test(item.body.toLowerCase())) {
        score += 1.5
      }
      return { item, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)

  if (scored.length === 0) {
    return {
      answer:
        'I could not find that in the current project knowledge. Nothing is guessed: ask about availability, pricing, level status, construction progress, or what is still pending from the developer.',
      citations: [],
      source: 'local',
    }
  }

  const best = scored[0]
  const paragraphs = best.item.body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
  const ranked = paragraphs
    .map((paragraph) => {
      const lower = paragraph.toLowerCase()
      const score = terms.reduce((acc, term) => acc + (lower.includes(term) ? 1 : 0), 0)
      return { paragraph, score }
    })
    .sort((a, b) => b.score - a.score)
  let answer = ''
  for (const candidate of ranked) {
    const next = answer ? `${answer}\n${candidate.paragraph}` : candidate.paragraph
    if (next.length > 640) break
    answer = next
    if (ranked.indexOf(candidate) >= 1 && candidate.score === 0) break
  }
  if (!answer) answer = paragraphs[0]?.slice(0, 640) ?? ''

  return {
    answer,
    citations: scored.slice(0, 3).map((entry) => ({
      title: entry.item.title,
      access: entry.item.access,
      score: Math.round(entry.score * 10) / 10,
    })),
    source: 'local',
  }
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), ms)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
  }
}

export async function checkNexoraHealth(url: string): Promise<boolean> {
  if (!url) return false
  try {
    const response = await fetchWithTimeout(`${url}/integrations/serene-heights/health`, { method: 'GET' }, 2500)
    return response.ok
  } catch {
    return false
  }
}

export async function askNexora(
  input: KnowledgeInput,
  question: string,
  role: TeamRole | 'public',
): Promise<NexoraAnswer> {
  const pack = buildKnowledgePack(input)
  const url = nexoraUrl()
  if (url) {
    try {
      const response = await fetchWithTimeout(
        `${url}/integrations/serene-heights/ask`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ question, role, clearance: roleClearance(role) }),
        },
        4000,
      )
      if (response.ok) {
        const data = (await response.json()) as { answer?: string; citations?: KnowledgeCitation[] }
        if (typeof data.answer === 'string') {
          return {
            answer: data.answer,
            citations: Array.isArray(data.citations) ? data.citations : [],
            source: 'nexora',
          }
        }
      }
    } catch {
      // fall through to the local grounded answer
    }
  }
  const local = searchKnowledge(pack, question, role)
  return url
    ? { ...local, notice: 'Nexora is unreachable right now — answered from the local knowledge pack.' }
    : local
}

export async function publishKnowledgePackToNexora(input: KnowledgeInput): Promise<{ ok: boolean; markdown: string; message: string }> {
  const markdown = buildKnowledgePack(input)
  const url = nexoraUrl()
  if (!url) {
    return {
      ok: false,
      markdown,
      message: 'Nexora URL is not configured. Pack generated locally — copy or download it, or start Nexora and reload with ?nexora=http://127.0.0.1:8000.',
    }
  }
  try {
    const response = await fetchWithTimeout(
      `${url}/integrations/serene-heights/knowledge`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          tenant: getTenant().id,
          title: `${PROJECT.name} ${PROJECT.city} — Twin Knowledge Pack`,
          markdown,
          generatedAt: Date.now(),
        }),
      },
      5000,
    )
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = (await response.json()) as { sections?: number; chunks?: number }
    return {
      ok: true,
      markdown,
      message: `Published to Nexora · ${data.sections ?? '—'} sections indexed with access tiers.`,
    }
  } catch (error) {
    return {
      ok: false,
      markdown,
      message: `Could not reach Nexora (${error instanceof Error ? error.message : 'network error'}). Pack generated locally.`,
    }
  }
}
