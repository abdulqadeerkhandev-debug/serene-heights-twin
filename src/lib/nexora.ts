import { AMENITIES, FLOORS, INVESTMENT_POINTS, PAYMENT_PLANS, PROJECT, STATUS_META, ZONES, type Unit, type ZoneId } from '../data/project'
import { LEAD_STATUS_META, connectorLabel, type Lead, type SyncEvent } from '../data/crm'
import { STAGE_META, type FloorProgress, type SiteUpdate } from '../data/site'
import { roleClearance, type TeamRole } from '../data/roles'
import { getTenant, nexoraUrl } from './tenant'
import { describeZone, floorAvailability } from './availability'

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
  /** Effective clearance of the asker — decides whether hidden units are counted. */
  role?: TeamRole | 'public'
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

/** A UI action an answer can carry: open the building and light the stock. */
export interface NexoraSceneAction {
  kind: 'reveal'
  zone: ZoneId
  availableOnly: boolean
  label: string
  /** Levels to light; omitted means every level holding stock for the zone. */
  floorIds?: string[]
}

export interface NexoraAnswer {
  answer: string
  citations: KnowledgeCitation[]
  source: 'nexora' | 'local'
  notice?: string
  scene?: NexoraSceneAction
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
      `- ${PROJECT.name} ${PROJECT.city} — ${PROJECT.kicker}. Tagline: ${PROJECT.tagline.replace(/\.+$/, '')}.`,
      `- ${PROJECT.summary}`,
      `- Delivery timeline: ${PROJECT.deliveryTimeline}.`,
      `- Contact: ${PROJECT.contact.corporate} (corporate), ${PROJECT.contact.sales} (sales), ${PROJECT.contact.apartments} (apartments), ${PROJECT.contact.email}. Address: ${PROJECT.contact.address}.`,
      `- Programme on the sanctioned drawings: ${PROJECT.programme.map((item) => `${item.label}: ${item.value}`).join('; ')}.`,
      '- June 2026 marketing catalogue (alternative, disclosed not reconciled): LG+6 shops (LG, G, 1F–5F), 5 parking floors (6F–10F), 5 corporate office floors (11F–15F), 2 boutique hotel-apartment floors (16F–17F), penthouses (18F–19F), roof garden with helipad — 21 storeys. Portals claim 24, artwork 23. The drawing set (24 levels) is the source used for the twin’s floor model.',
      '- Tower footprint on the drawings: 94′ × 256′ hall, 8′ central passage, two 43′ banks.',
    ]),
    section('Sanctioned level status', 'public', [
      '- Level 01 (LG) has its grey (concrete) structure complete, confirmed by the owner; the ground-floor slab (Level 02) is next. No level has been handed over. All other levels are under construction / provisional.',
      ...statusLines,
    ]),
    section('Public availability', 'public', [
      'Only units approved for public display are listed. Units not listed are available on request.',
      ...publicInventoryLines,
    ]),
    section('Availability by floor (shops)', 'public', [
      'Counts follow the public visibility rule: a unit is counted only when it is cleared for publication and its status is available. Units withheld from public view are reported as “on request”.',
      describeZone('shop', input.units, false),
    ]),
    section('Availability by floor — internal (shops and residences)', 'team', [
      'Counts include every drawn unit including those hidden from the public gallery.',
      describeZone('shop', input.units, true),
      '',
      describeZone('residence', input.units, true),
    ]),
    section('Which floors exist? What about LG?', 'public', [
      '- The sanctioned 24-sheet drawing set models Level 01 to Level 24: L01–L07 shops, L08 open hall, L09–L13 parking decks, L14–L17 open halls, L18–L23 residences, L24 roof.',
      '- LG (Lower Ground) is **not** on the sanctioned drawings and is not modelled in the 3D tower. It appears only in the June 2026 marketing catalogue, which describes a 21-storey programme with LG+6 commercial floors.',
      '- Until the developer issues an LG floor plan, the gallery treats LG as unverified catalogue-only and does not draw it.',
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
    section('Parking and vehicle access', 'public', [
      '- Five parking decks, L09–L13, on the same 94′ × 256′ hall (19,780 sq ft each), with three lifts, a two-lane ramp from the street and driveways down to 18′ width.',
      '- The drawings mark bays on L09–L13 only. L08 (HALL-801) and L14–L17 are drawn as open halls with no bays; their use is still to be confirmed. The catalogue also lists five parking floors, but numbers them 6F–10F.',
      '- Parking bays are allocated with the units they serve — they are not sold as separate inventory. Confirm allocation with the sales desk.',
    ]),
    section('Services, amenities and facilities', 'public', [
      'Source: the developer’s website and printed catalogue. These are the planned facilities, not a handover certificate — the drawings do not schedule every one of them.',
      ...AMENITIES.map((amenity) => `- ${amenity.title}: ${amenity.items.join('; ')}.`),
    ]),
    section('Delivery timeline and milestones', 'public', [
      `- Delivery: ${PROJECT.deliveryTimeline}.`,
      '- The two figures are not reconciled: the printed June 2026 catalogue says 48 months, the website and some partner listings say 36 months. Ask for the written commitment in the sale agreement before quoting a date to a buyer.',
      '- Level 01 (LG) grey structure is complete and the ground-floor slab is next. No level has been handed over; every other level is under construction or provisional.',
    ]),
    section('Payment plans (indicative)', 'public', [
      'Indicative material from the catalogue and the developer’s marketing. No payment plan has been confirmed for any drawn unit.',
      ...PAYMENT_PLANS.map(
        (plan) =>
          `- ${plan.unit} — ${plan.total}. ${plan.down}. ${plan.monthly}. ${plan.perk}`,
      ),
    ]),
    section('Investment claims (marketing)', 'public', [
      'The developer’s marketing case, reproduced as claims rather than guarantees. Nothing here is a projection this gallery can verify.',
      ...INVESTMENT_POINTS.map((point) => `- ${point.title}: ${point.text}`),
    ]),
    section('Construction progress updates', 'public', [
      'Only the Level 01 (LG) grey structure is confirmed complete; no level has been handed over. Other percentages are demo placeholders unless a live camera/site report has replaced them.',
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

/** Short but meaningful terms that must not be dropped by the length filter. */
const SHORT_TERMS = new Set(['lg'])

/**
 * Words the pack does not literally contain but which mean the same thing to a
 * reader. Without this, "where is it located?" tokenises to `located`, matches
 * nothing, and gets the "I could not find that" answer even though the address
 * is right there in the project facts.
 */
const SYNONYMS: Record<string, string[]> = {
  delivered: ['delivery', 'timeline'],
  deliver: ['delivery', 'timeline'],
  delivery: ['timeline'],
  handover: ['delivery', 'timeline', 'handed'],
  completion: ['delivery', 'timeline', 'progress'],
  pending: ['open', 'questions', 'reconciliation'],
  outstanding: ['pending', 'open', 'questions'],
  missing: ['pending', 'open', 'questions'],
  located: ['address', 'location'],
  location: ['address', 'located'],
  situated: ['address', 'location'],
  address: ['location'],
  cost: ['price', 'pricing'],
  costs: ['price', 'pricing'],
  rate: ['price', 'pricing'],
  rates: ['price', 'pricing'],
}

/**
 * Count whole-word occurrences. Substring matching quietly matched "located"
 * inside "allocated", which sent "where is it located?" to a parking section
 * that has nothing to do with the project's address.
 */
function countOccurrences(haystack: string, term: string): number {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Allow a plural suffix so "configuration" still finds "configurations".
  const matches = haystack.match(new RegExp(`\\b${escaped}(?:s|es)?\\b`, 'g'))
  return matches ? matches.length : 0
}

function expandTerms(terms: string[]): string[] {
  const out = new Set(terms)
  for (const term of terms) for (const extra of SYNONYMS[term] ?? []) out.add(extra)
  return [...out]
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => (word.length > 2 || SHORT_TERMS.has(word)) && !STOPWORDS.has(word))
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

/** Longest answer assembled from one knowledge section. */
const ANSWER_BUDGET = 1000

const ANSWER_CLIP_NOTE =
  'Ask about one level or one topic for the rest — the cited section has the detail.'

/**
 * Build an answer out of whole lines. Paragraphs are ranked by how many query
 * terms they contain, then copied line by line (a bullet list line by line, so
 * a table of levels keeps complete rows) until the budget is reached. Nothing
 * is cut mid-sentence: when material is left out the answer says so and points
 * at the cited section instead of trailing off with an ellipsis.
 */
function assembleAnswer(paragraphs: string[], terms: string[]): string {
  if (paragraphs.length === 0) return ''
  const ranked = paragraphs
    .map((paragraph) => {
      const lower = paragraph.toLowerCase()
      const score = terms.reduce((acc, term) => acc + (countOccurrences(lower, term) > 0 ? 1 : 0), 0)
      return { paragraph, score }
    })
    .sort((a, b) => b.score - a.score)

  // Keep every block that matched a term, and always the best one.
  const blocks = ranked
    .filter((entry, index) => index === 0 || entry.score > 0)
    .map((entry) => entry.paragraph.split('\n').map((line) => line.trim()).filter(Boolean))

  const tokens: string[] = []
  blocks.forEach((block, index) => {
    if (index > 0) tokens.push('')
    tokens.push(...block)
  })

  const kept: string[] = []
  let length = 0
  let clipped = false
  for (const token of tokens) {
    const extra = kept.length > 0 ? token.length + 1 : token.length
    if (length + extra > ANSWER_BUDGET) {
      clipped = true
      break
    }
    kept.push(token)
    length += extra
  }
  while (kept.length > 0 && kept[kept.length - 1] === '') kept.pop()

  const answer = kept.join('\n')
  if (!answer) return trimToLimit(ranked[0]?.paragraph ?? '', ANSWER_BUDGET)
  return clipped ? `${answer}\n\n${ANSWER_CLIP_NOTE}` : answer
}

/** Cut a long section down to `limit` characters without splitting a word or a bullet. */
function trimToLimit(text: string, limit: number): string {
  if (text.length <= limit) return text
  const slice = text.slice(0, limit)
  const lineBreak = slice.lastIndexOf('\n')
  if (lineBreak > limit * 0.5) return `${slice.slice(0, lineBreak).trimEnd()}…`
  const space = slice.lastIndexOf(' ')
  return `${(space > 0 ? slice.slice(0, space) : slice).trimEnd()}…`
}

export function searchKnowledge(
  markdown: string,
  question: string,
  role: TeamRole | 'public',
): NexoraAnswer {
  const terms = expandTerms(tokenize(question))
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
        const occurrences = countOccurrences(bodyLower, term)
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
  const answer = assembleAnswer(paragraphs, terms)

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

/* ------------------------------------------------------------------ */
/* Availability answers + scene actions                                */
/* ------------------------------------------------------------------ */

function detectAvailabilityIntent(question: string): { zone: ZoneId; availableOnly: boolean } | null {
  const q = question.toLowerCase()
  const asksCount =
    /\b(how many|how much|how\s*many|count|number of|which floors?|what floors?|left|remaining|remain|still available|available|unsold|vacant|stock|inventory|on each floor|per floor|floor[- ]by[- ]floor|floor wise|floor-wise)\b/.test(
      q,
    )
  if (!asksCount) return null
  // Availability questions only — pricing, area and progress questions go to the pack.
  if (/\b(price|prices|pricing|rate|rates|cost|costs|payment|instal|area|size|sq|sqft|dimension|progress|handover|approval|crm|lead|pipeline|pending|configuration|lg\b)/.test(q)) {
    return null
  }
  let zone: ZoneId | null = null
  if (/\b(shop|shops|retail|showroom|showrooms|commercial|outlet|store)\b/.test(q)) zone = 'shop'
  else if (/\b(apartment|apartments|residence|residences|residential|flat|flats|penthouse|homes?|unit|units)\b/.test(q)) zone = 'residence'
  else if (/\b(parking|car park|car\s*park|deck|decks|bays?)\b/.test(q)) zone = 'parking'
  if (!zone) return null
  const availableOnly = !/\b(all (shops|units|residences|apartments)|full inventory|entire inventory|sold out|sold units|reserved)\b/.test(q)
  return { zone, availableOnly }
}

function availabilityAnswer(input: KnowledgeInput, zone: ZoneId): NexoraAnswer {
  const teamMode = (input.role ?? 'public') !== 'public'
  const text = describeZone(zone, input.units, teamMode)
  const note =
    zone === 'parking'
      ? 'Parking decks carry no saleable unit inventory on the drawings.'
      : teamMode
        ? 'Internal counts include every drawn unit whether or not it is published.'
        : 'Public counts include only units cleared for publication. Units marked “on request” are not counted as available.'
  const caveat =
    '\n\nStatuses are demo data seeded for this preview — so verify live stock with the sales desk before quoting.'
  const noun = zone === 'shop' ? 'shop' : zone === 'residence' ? 'residence' : zone
  const availableFloors = FLOORS.filter((floor) => floor.zone === zone && floorAvailability(floor, input.units, teamMode).available > 0).length
  return {
    answer: `${text}${caveat}`,
    citations: [
      { title: teamMode ? 'Full inventory with real statuses' : 'Public availability', access: teamMode ? 'team' : 'public', score: 9 },
      { title: 'Sanctioned level status', access: 'public', score: 6 },
    ],
    source: 'local',
    notice: note,
    scene: {
      kind: 'reveal',
      zone,
      availableOnly: true,
      label: `${noun === 'shop' ? 'Shops' : noun === 'residence' ? 'Residences' : 'Parking'} left · ${availableFloors} level${availableFloors === 1 ? '' : 's'}`,
    },
  }
}

/** A level asked about by code: "L12", "level 12", "floor 12". */
const LEVEL_REFERENCE = /\b(?:l\s*-?\s*(\d{1,2})|level\s+(\d{1,2})|floor\s+(\d{1,2}))\b/

/**
 * Level names that unambiguously mean one drawing level. Ordinals ("first
 * floor") are left out on purpose: they read differently in different markets,
 * and a wrong level is worse than a general answer.
 */
const NAMED_LEVELS: Array<{ pattern: RegExp; level: number }> = [
  { pattern: /\b(roof|rooftop|roof-top|helipad|terrace)\b/, level: 24 },
  { pattern: /\b(ground\s*floor|ground\s*level|ground\s*storey|boulevard\s*level)\b/, level: 1 },
]

function detectLevelCode(question: string): number | null {
  const match = LEVEL_REFERENCE.exec(question)
  if (match) {
    const raw = match[1] ?? match[2] ?? match[3]
    const value = Number(raw)
    if (Number.isFinite(value)) return value
  }
  for (const entry of NAMED_LEVELS) {
    if (entry.pattern.test(question)) return entry.level
  }
  return null
}

function asksForStockOrLevel(question: string): boolean {
  return /\b(how many|how much|count|number|left|remaining|still available|available|unsold|vacant|stock|inventory|shops?|retail|commercial|units?|apartments?|residences?|what is (on|at)|what's (on|at)|tell me about|where is|describe|located|plan|layout|area|size|is there|are there|do you have|does it have|helipad|terrace)\b/.test(
    question,
  )
}

/**
 * LG is the one floor people ask about that the twin deliberately does not
 * draw: it appears in the June 2026 marketing catalogue (21-storey programme)
 * but not in the sanctioned 24-sheet drawing set. Answer that plainly instead
 * of letting keyword search return shop counts for a level that does not exist
 * in the model.
 */
function localLgAnswer(question: string): NexoraAnswer | null {
  // "L.G." and "L G" mean LG: strip the dots between single letters first.
  const q = question
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/\b([a-z])\s*\.\s*([a-z])\b/g, '$1$2')
  const mentionsLg = /\b(lg|lower\s*ground|lower-ground|basement|b1|b-1)\b/.test(q)
  if (!mentionsLg) return null

  const shops = FLOORS.filter((floor) => floor.zone === 'shop').map((floor) => floor.code)
  const asksCommercial = /\b(shop|shops|retail|commercial|outlet|store|showroom)\b/.test(q)
  const asksResidential = /\b(apartment|apartments|residence|residences|flat|flats|penthouse)\b/.test(q)
  // Only an LG commercial question redirects to the drawn shop stock; a plain
  // "where is LG?" gets the answer and no reveal.
  const showShops = asksCommercial && !asksResidential

  return {
    answer:
      'LG (Lower Ground) is not drawn in this twin, so I will not quote shops, areas or prices for it.\n' +
      `- The sanctioned set is 24 levels: ${shops.join(', ')} shops, L08 open hall, L09–L13 parking decks, L14–L17 open halls, L18–L23 residences, L24 roof. No LG floor plan has been issued.\n` +
      '- LG appears only in the June 2026 marketing catalogue, which describes a different, 21-storey programme: LG + G + 1F–5F commercial, 6F–10F parking, 11F–15F corporate offices, 16F–17F hotel apartments, 18F–19F penthouses, roof garden with helipad.\n' +
      '- The catalogue’s numbering does not line up with the drawings (portals say 24, artwork 23), so until the developer issues an LG plan and a written reconciliation, LG stays catalogue-only and unverified. It is excluded from every count, board and answer on this site.',
    citations: [
      { title: 'Which floors exist? What about LG?', access: 'public', score: 9 },
      { title: 'Project facts', access: 'public', score: 6 },
    ],
    source: 'local',
    notice: showShops
      ? 'LG has no drawn stock — showing the commercial stock that is on the sanctioned drawings instead.'
      : 'LG appears only in the marketing catalogue, and is excluded from every count, board and answer on this site.',
    scene: showShops
      ? { kind: 'reveal', zone: 'shop', availableOnly: true, label: 'Shops left · drawn levels only' }
      : undefined,
  }
}

/**
 * A level named by code ("how many shops on L12", "what is on level 24").
 * Answering that from the zone totals was the other half of the LG bug: a
 * parking deck and the roof both came back with shop counts.
 */
function localLevelAnswer(input: KnowledgeInput, question: string): NexoraAnswer | null {
  const q = question.toLowerCase().replace(/[’']/g, '').replace(/\b([a-z])\s*\.\s*(\d)/g, '$1$2')
  if (!asksForStockOrLevel(q)) return null
  const levelNumber = detectLevelCode(q)

  // A named parking deck with no level code: "how many shops on the parking deck".
  // Only when the question is really about sellable stock — "is there parking?"
  // is a facilities question and belongs to the knowledge pack.
  const asksAboutStock =
    /\b(how many|how much|count|number|stock|inventory|shops?|retail|commercial|outlets?|stores?|showrooms?|units?|apartments?|residences?|left|remaining|available)\b/.test(q)
  if (levelNumber === null && asksAboutStock && /\b(parking|car\s*park|car park|decks?|bays?)\b/.test(q)) {
    // A question about bay counts is not a stock question; the knowledge pack has
    // the deck configuration and says bays are allocated, so let it answer.
    if (/\b(spaces?|bays?|capacity|how many cars)\b/.test(q)) return null
    const decks = FLOORS.filter((item) => item.zone === 'parking').map((item) => item.code)
    return {
      answer:
        `The parking decks (${decks[0]}–${decks[decks.length - 1]}) hold no saleable units, so there are no shops or residences to count on them.\n` +
        '- Saleable stock sits on L01–L07 (shops) and L18–L23 (residences).\n' +
        '- Parking bays are allocated with the units they serve; confirm allocation with the sales desk.',
      citations: [{ title: 'Sanctioned level status', access: 'public', score: 7 }],
      source: 'local',
      notice: 'Parking decks have no saleable stock — stock questions are answered on the shop and residence levels.',
    }
  }
  if (levelNumber === null) return null

  const floorId = `l${String(levelNumber).padStart(2, '0')}`
  const floor = FLOORS.find((item) => item.id === floorId)
  if (!floor) {
    return {
      answer:
        `L${String(levelNumber).padStart(2, '0')} is not a level in the sanctioned drawing set, so there is no stock, area or price to quote for it.\n` +
        '- The set runs L01 to L24: L01–L07 shops, L08 open hall, L09–L13 parking decks, L14–L17 open halls, L18–L23 residences, L24 roof.\n' +
        '- If you are thinking of a level outside that range, it belongs to a different programme (the June 2026 catalogue, or the developer’s artwork) and is not modelled here.',
      citations: [{ title: 'Which floors exist? What about LG?', access: 'public', score: 8 }],
      source: 'local',
    }
  }

  if (floor.zone === 'roof') {
    return {
      answer:
        `${floor.code} · ${floor.name} is the roof on the sanctioned drawings — there is no saleable stock modelled there.\n` +
        `- ${floor.description}\n` +
        `- Drawn features: ${floor.features.join(' · ')}.`,
      citations: [{ title: 'Sanctioned level status', access: 'public', score: 7 }],
      source: 'local',
      notice: 'The roof carries plant, terraces and the helipad — not shops, offices or residences.',
    }
  }

  const teamMode = (input.role ?? 'public') !== 'public'
  const availability = floorAvailability(floor, input.units, teamMode)
  const noun = floor.zone === 'shop' ? 'shops' : 'residences'

  if (floor.zone === 'hall') {
    return {
      answer:
        `${floor.code} (${floor.name}) is drawn as an open hall: no units and no parking bays are marked on its sheet.\n` +
        `- ${floor.description}\n` +
        'Its use is still to be confirmed by the developer, so there is no stock, area split or price to quote for it.',
      citations: [{ title: 'Sanctioned level status', access: 'public', score: 7 }],
      source: 'local',
      notice: 'Open halls have no published inventory.',
    }
  }

  if (floor.zone === 'parking' || availability.total === 0) {
    return {
      answer:
        `${floor.code} (${floor.name}) is a parking deck on the sanctioned drawings, not a saleable level.\n` +
        `- ${floor.description}\n` +
        'Parking decks carry no unit inventory, so there are no shops, offices or residences to count here. Bays are allocated with the units they serve and confirmed by the sales desk.',
      citations: [{ title: 'Sanctioned level status', access: 'public', score: 7 }],
      source: 'local',
      notice: 'Parking decks have no saleable stock — stock questions are answered on the shop and residence levels.',
    }
  }

  // "How many shops on L20?" must not be answered with residence counts: that is
  // the same failure mode as answering an LG question with shop stock.
  const asksShops = /\b(shop|shops|retail|commercial|outlet|store|showroom)\b/.test(q)
  const asksResidences = /\b(apartment|apartments|residence|residences|flat|flats|penthouse)\b/.test(q)
  if ((asksShops && floor.zone !== 'shop') || (asksResidences && floor.zone !== 'residence')) {
    const wanted = asksShops ? 'shops' : 'residences'
    const actual = floor.zone === 'shop' ? 'a shop level' : floor.zone === 'residence' ? 'a residence level' : 'a parking deck'
    const holds = floor.zone === 'shop' ? 'shops' : 'residences'
    const levels = FLOORS.filter((item) => item.zone === floor.zone).map((item) => item.code)
    return {
      answer:
        `There are no ${wanted} on ${floor.code} — it is ${actual} (${floor.name}), and it holds ${holds}, not ${wanted}.\n` +
        `- Levels holding ${holds}: ${levels.join(', ')}.\n` +
        (asksShops
          ? '- If you want the shop stock, ask “which levels have shops left” or “how many shops on L04”.'
          : '- If you want the residence stock, ask “how many residences are left”.'),
      citations: [{ title: 'Sanctioned level status', access: 'public', score: 7 }],
      source: 'local',
      notice: `${floor.code} carries no ${wanted} on the sanctioned drawings.`,
    }
  }

  const lines = [
    `${floor.code} · ${floor.name} — ${availability.available} of ${availability.total} ${noun} ${teamMode ? 'still available' : 'shown as available'}.`,
  ]
  if (teamMode) {
    lines.push(`- ${availability.reserved} reserved · ${availability.sold} sold · ${availability.total} drawn on the level.`)
  } else if (availability.hidden > 0) {
    lines.push(`- ${availability.hidden} ${availability.hidden === 1 ? 'unit is' : 'units are'} withheld from public view — “status on request”.`)
  }
  if (availability.area > 0) {
    lines.push(`- Planned saleable area: ${availability.area.toLocaleString('en-US')} sq ft across ${availability.total} units.`)
  }
  if (availability.fromPricePkr) {
    lines.push(
      `- Indicative entry point: ${availability.fromPricePkr >= 10000000 ? `PKR ${(availability.fromPricePkr / 10000000).toFixed(2)} crore` : `PKR ${(availability.fromPricePkr / 100000).toFixed(1)} lakh`} (benchmark rate, not a developer price).`,
    )
  }
  lines.push(
    floor.id === 'l01'
      ? '- Level 01 (LG) grey structure is complete. It has not been handed over.'
      : '- Only the Level 01 (LG) grey structure is confirmed complete; this level is provisional.',
  )

  return {
    answer: lines.join('\n'),
    citations: [
      { title: teamMode ? 'Full inventory with real statuses' : 'Public availability', access: teamMode ? 'team' : 'public', score: 9 },
      { title: 'Sanctioned level status', access: 'public', score: 7 },
    ],
    source: 'local',
    notice: teamMode
      ? 'Internal count includes every unit drawn on the level, published or not.'
      : 'Public counts include only units cleared for publication.',
    scene: {
      kind: 'reveal',
      zone: floor.zone,
      availableOnly: true,
      label: `${noun === 'shops' ? 'Shops' : 'Residences'} left · ${floor.code}`,
      floorIds: [floor.id],
    },
  }
}

/** Answer availability questions directly, with a scene action to open the tower. */
function localAvailabilityAnswer(input: KnowledgeInput, question: string): NexoraAnswer | null {
  const intent = detectAvailabilityIntent(question)
  if (!intent) return null
  if (intent.zone === 'parking') {
    // Parking decks have no unit stock: answer from the pack instead of inventing counts.
    return null
  }
  return availabilityAnswer(input, intent.zone)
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
  const lgAnswer = localLgAnswer(question)
  if (lgAnswer) return lgAnswer
  const levelAnswer = localLevelAnswer({ ...input, role }, question)
  if (levelAnswer) return levelAnswer
  const direct = localAvailabilityAnswer({ ...input, role }, question)
  if (direct) return direct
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
