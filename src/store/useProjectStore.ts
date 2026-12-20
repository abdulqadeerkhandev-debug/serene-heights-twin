import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  FLOORS,
  INITIAL_UNITS,
  STATUS_META,
  getFloor,
  type Unit,
  type UnitStatus,
} from '../data/project'
import {
  LEAD_STATUS_META,
  connectorLabel,
  connectorMeta,
  initialLeads,
  initialSyncLog,
  type Lead,
  type LeadStatus,
  type SyncDirection,
  type SyncEvent,
} from '../data/crm'

export const DEMO_TEAM_PIN = '2468'

export type CameraGoal = 'overview' | 'front' | 'floor'
export type TeamRole = 'sales' | 'ceo'
export type CrmTab = 'pipeline' | 'activity' | 'connections' | 'executive'

export interface LeadInput {
  name: string
  phone: string
  email?: string
  message?: string
  floorId: string
  unitId?: string
  source?: string
}

export interface LeadTarget {
  floorId: string | null
  unitId: string | null
}

interface ProjectState {
  units: Record<string, Unit>
  selectedFloorId: string | null
  selectedUnitId: string | null
  hoveredFloorId: string | null
  teamMode: boolean
  role: TeamRole
  pinOpen: boolean
  pinError: string | null
  inventoryOpen: boolean
  crmOpen: boolean
  crmTab: CrmTab
  crmConnector: string
  crmRuns: number
  lastSyncAt: number | null
  leads: Lead[]
  syncLog: SyncEvent[]
  leadTarget: LeadTarget | null
  cameraGoal: CameraGoal
  cameraNonce: number
  selectFloor: (floorId: string) => void
  clearFloor: () => void
  focusFloor: (floorId: string) => void
  selectUnit: (unitId: string | null) => void
  setHoveredFloor: (floorId: string | null) => void
  focusFront: () => void
  resetView: () => void
  openPin: () => void
  closePin: () => void
  unlockTeam: (pin: string) => boolean
  lockTeam: () => void
  setRole: (role: TeamRole) => void
  openInventory: () => void
  closeInventory: () => void
  setStatus: (unitId: string, status: UnitStatus) => void
  togglePublicVisible: (unitId: string) => void
  setBuyer: (unitId: string, buyer: string) => void
  setNote: (unitId: string, note: string) => void
  openLead: (target?: Partial<LeadTarget>) => void
  closeLead: () => void
  addLead: (input: LeadInput) => Lead
  setLeadStatus: (leadId: string, status: LeadStatus) => void
  openCrm: (tab?: CrmTab) => void
  closeCrm: () => void
  setCrmTab: (tab: CrmTab) => void
  setCrmConnector: (connectorId: string) => void
  runCrmSync: () => string
  resetDemo: () => void
}

type PersistedState = Pick<
  ProjectState,
  'units' | 'leads' | 'syncLog' | 'crmConnector' | 'crmRuns' | 'lastSyncAt' | 'role'
>

const cloneInitialUnits = (): Record<string, Unit> =>
  Object.fromEntries(
    Object.entries(INITIAL_UNITS).map(([id, unit]) => [id, { ...unit }]),
  )

const SYNC_LOG_LIMIT = 40
const SALES_OWNERS = ['Sana · Sales', 'Bilal · Sales', 'Aisha · Sales']
const MINUTE = 60 * 1000

let eventSeq = 0
function makeEvent(
  direction: SyncDirection,
  title: string,
  detail: string,
  at = Date.now(),
): SyncEvent {
  eventSeq += 1
  return { id: `sync-${at.toString(36)}-${eventSeq}`, at, direction, title, detail }
}

/** Prepend new events (given oldest → newest) to the activity feed. */
function appendLog(log: SyncEvent[], events: SyncEvent[]): SyncEvent[] {
  return [...[...events].reverse(), ...log].slice(0, SYNC_LOG_LIMIT)
}

function nextLeadRef(leads: Lead[]): string {
  const max = leads.reduce((acc, lead) => {
    const n = Number(lead.ref.replace(/\D/g, ''))
    return Number.isFinite(n) && n > acc ? n : acc
  }, 1040)
  return `SH-${max + 1}`
}

export const useProjectStore = create<ProjectState>()(
  persist(
    (set, get) => ({
      units: cloneInitialUnits(),
      selectedFloorId: null,
      selectedUnitId: null,
      hoveredFloorId: null,
      teamMode: false,
      role: 'sales',
      pinOpen: false,
      pinError: null,
      inventoryOpen: false,
      crmOpen: false,
      crmTab: 'pipeline',
      crmConnector: 'zameen',
      crmRuns: 0,
      lastSyncAt: Date.now() - 8 * MINUTE,
      leads: initialLeads(),
      syncLog: initialSyncLog(),
      leadTarget: null,
      cameraGoal: 'overview',
      cameraNonce: 0,

      selectFloor: (floorId) =>
        set({
          selectedFloorId: floorId,
          selectedUnitId: null,
          cameraGoal: 'floor',
          cameraNonce: get().cameraNonce + 1,
        }),

      clearFloor: () =>
        set({
          selectedFloorId: null,
          selectedUnitId: null,
          cameraGoal: 'overview',
          cameraNonce: get().cameraNonce + 1,
        }),

      focusFloor: (floorId) =>
        set({
          selectedFloorId: floorId,
          cameraGoal: 'floor',
          cameraNonce: get().cameraNonce + 1,
        }),

      selectUnit: (unitId) => set({ selectedUnitId: unitId }),

      setHoveredFloor: (floorId) => set({ hoveredFloorId: floorId }),

      focusFront: () =>
        set({
          cameraGoal: 'front',
          cameraNonce: get().cameraNonce + 1,
        }),

      resetView: () =>
        set({
          selectedFloorId: null,
          selectedUnitId: null,
          cameraGoal: 'overview',
          cameraNonce: get().cameraNonce + 1,
        }),

      openPin: () => set({ pinOpen: true, pinError: null }),
      closePin: () => set({ pinOpen: false, pinError: null }),

      unlockTeam: (pin) => {
        if (pin.trim() !== DEMO_TEAM_PIN) {
          set({ pinError: 'That PIN is not recognised. Demo PIN: 2468' })
          return false
        }
        set({ teamMode: true, pinOpen: false, pinError: null })
        return true
      },

      lockTeam: () =>
        set({ teamMode: false, inventoryOpen: false, crmOpen: false, role: 'sales' }),

      setRole: (role) =>
        set((state) => ({
          role,
          crmTab: role !== 'ceo' && state.crmTab === 'executive' ? 'pipeline' : state.crmTab,
        })),

      openInventory: () => set({ inventoryOpen: true }),
      closeInventory: () => set({ inventoryOpen: false }),

      setStatus: (unitId, status) =>
        set((state) => {
          const unit = state.units[unitId]
          if (!unit || unit.status === status) return state
          const now = Date.now()
          const holdRef = `HOLD-${4000 + (Number(unit.code) % 1000 || 0)}`
          const detail =
            status === 'reserved'
              ? `${unit.floorLabel} · hold created (${holdRef}) · pushed to ${connectorLabel(state.crmConnector)}.`
              : `${unit.floorLabel} · ${unit.type} · status pushed to ${connectorLabel(state.crmConnector)}.`
          return {
            units: {
              ...state.units,
              [unitId]: {
                ...unit,
                status,
                buyer:
                  status === 'available'
                    ? undefined
                    : status === 'reserved'
                      ? (unit.buyer ?? 'Demo hold')
                      : (unit.buyer ?? 'Demo owner'),
              },
            },
            syncLog: appendLog(state.syncLog, [
              makeEvent(
                'push',
                `Unit ${unit.code} → ${STATUS_META[status].label}`,
                detail,
                now,
              ),
            ]),
            lastSyncAt: now,
          }
        }),

      togglePublicVisible: (unitId) =>
        set((state) => {
          const unit = state.units[unitId]
          if (!unit) return state
          const nextVisible = !unit.publicVisible
          return {
            units: {
              ...state.units,
              [unitId]: { ...unit, publicVisible: nextVisible },
            },
            syncLog: appendLog(state.syncLog, [
              makeEvent(
                'system',
                `Visibility rule changed · Unit ${unit.code}`,
                nextVisible
                  ? 'Status is now shown in the public gallery.'
                  : 'Real status hidden from public view — the team still sees it.',
              ),
            ]),
          }
        }),

      setBuyer: (unitId, buyer) =>
        set((state) => {
          const unit = state.units[unitId]
          if (!unit) return state
          return { units: { ...state.units, [unitId]: { ...unit, buyer } } }
        }),

      setNote: (unitId, note) =>
        set((state) => {
          const unit = state.units[unitId]
          if (!unit) return state
          return { units: { ...state.units, [unitId]: { ...unit, note } } }
        }),

      openLead: (target) =>
        set({
          leadTarget: {
            floorId: target?.floorId ?? null,
            unitId: target?.unitId ?? null,
          },
        }),

      closeLead: () => set({ leadTarget: null }),

      addLead: (input) => {
        const state = get()
        const floor = getFloor(input.floorId) ?? FLOORS[0]
        const unit = input.unitId ? state.units[input.unitId] : undefined
        const now = Date.now()
        const ref = nextLeadRef(state.leads)
        const owner = SALES_OWNERS[state.leads.length % SALES_OWNERS.length]
        const lead: Lead = {
          id: `lead-${ref.slice(3)}`,
          ref,
          name: input.name.trim(),
          phone: input.phone.trim(),
          email: input.email?.trim() || undefined,
          message: input.message?.trim() || undefined,
          floorId: floor.id,
          floorLabel: floor.code,
          floorName: floor.name,
          unitId: unit?.id,
          unitCode: unit?.code,
          valuePkr: unit?.pricePkr,
          source: input.source ?? '3D Sales Gallery',
          status: 'new',
          owner,
          createdAt: now,
          syncedAt: now,
        }
        const context = unit
          ? `Unit ${unit.code} (${floor.code})`
          : `${floor.name} (${floor.code})`
        const events = [
          makeEvent(
            'lead',
            `Enquiry ${ref} captured from 3D Sales Gallery`,
            `${lead.name} · ${context} · source: ${lead.source}.`,
            now,
          ),
          makeEvent(
            'push',
            `Lead ${ref} pushed to ${connectorLabel(state.crmConnector)}`,
            `Contact created and routed to ${owner}.`,
            now,
          ),
        ]
        set({
          leads: [lead, ...state.leads],
          syncLog: appendLog(state.syncLog, events),
          lastSyncAt: now,
        })
        return lead
      },

      setLeadStatus: (leadId, status) => {
        const state = get()
        const lead = state.leads.find((item) => item.id === leadId)
        if (!lead || lead.status === status) return
        const now = Date.now()
        set({
          leads: state.leads.map((item) =>
            item.id === leadId ? { ...item, status, syncedAt: now } : item,
          ),
          syncLog: appendLog(state.syncLog, [
            makeEvent(
              'push',
              `Lead ${lead.ref} moved to ${LEAD_STATUS_META[status].label}`,
              `Stage updated in the 3D gallery and pushed to ${connectorLabel(state.crmConnector)}.`,
              now,
            ),
          ]),
          lastSyncAt: now,
        })
        if (status === 'new') return
      },

      openCrm: (tab) =>
        set((state) => ({
          crmOpen: true,
          inventoryOpen: false,
          crmTab:
            tab && (tab !== 'executive' || state.role === 'ceo') ? tab : state.crmTab,
        })),

      closeCrm: () => set({ crmOpen: false }),

      setCrmTab: (tab) => set({ crmTab: tab }),

      setCrmConnector: (connectorId) => {
        const state = get()
        if (state.crmConnector === connectorId) return
        set({
          crmConnector: connectorId,
          syncLog: appendLog(state.syncLog, [
            makeEvent(
              'system',
              `Connector switched to ${connectorMeta(connectorId).name} (demo)`,
              'Live API credentials and a field-mapping sign-off are required before data leaves this browser.',
            ),
          ]),
        })
      },

      runCrmSync: () => {
        const state = get()
        const run = state.crmRuns + 1
        const now = Date.now()
        const connector = connectorLabel(state.crmConnector)
        const events: SyncEvent[] = []
        let leads = state.leads
        let pulled = 0
        const unitCount = Object.keys(state.units).length

        const patchLead = (id: string, patch: Partial<Lead>): boolean => {
          const lead = leads.find((item) => item.id === id)
          if (!lead) return false
          const changed = Object.entries(patch).some(
            ([key, value]) => lead[key as keyof Lead] !== value,
          )
          if (!changed) return false
          leads = leads.map((item) =>
            item.id === id ? { ...item, ...patch, syncedAt: now } : item,
          )
          return true
        }

        if (run === 1) {
          if (
            patchLead('lead-1039', { status: 'contacted', owner: 'Bilal · Sales' })
          ) {
            pulled += 1
            events.push(
              makeEvent(
                'pull',
                `Contact updated from ${connector}`,
                'SH-1039 · Fatima Noor marked Contacted in CRM and assigned to Bilal · Sales.',
                now,
              ),
            )
          }
          events.push(
            makeEvent(
              'pull',
              'Availability reconciled',
              `${unitCount} units checked · 0 conflicts · prices unchanged.`,
              now,
            ),
          )
        } else if (run === 2) {
          if (patchLead('lead-1040', { status: 'qualified' })) {
            pulled += 1
            events.push(
              makeEvent(
                'pull',
                `Deal note imported from ${connector}`,
                'SH-1040 · Hamza Sheikh moved to Qualified by sales. Budget and call time synced.',
                now,
              ),
            )
          }
          events.push(
            makeEvent(
              'push',
              'Outbound queue flushed',
              `${leads.length} leads already written to CRM · 0 pending.`,
              now,
            ),
          )
        } else if (run === 3) {
          if (patchLead('lead-1037', { status: 'qualified', owner: 'Aisha · Sales' })) {
            pulled += 1
            events.push(
              makeEvent(
                'pull',
                `Contact updated from ${connector}`,
                'SH-1037 · Maryam Javed advanced to Qualified and reassigned to Aisha · Sales.',
                now,
              ),
            )
          }
          events.push(
            makeEvent(
              'pull',
              'Availability reconciled',
              `${unitCount} units checked · 0 conflicts · visibility rules unchanged.`,
              now,
            ),
          )
        } else {
          events.push(
            makeEvent(
              'pull',
              `No remote changes from ${connector}`,
              `${leads.length} leads checked · nothing new to import.`,
              now,
            ),
          )
          events.push(
            makeEvent(
              'push',
              'Outbound queue flushed',
              `${unitCount} units and ${leads.length} leads already in sync · 0 pending writes.`,
              now,
            ),
          )
        }

        set({
          leads,
          syncLog: appendLog(state.syncLog, events),
          crmRuns: run,
          lastSyncAt: now,
        })

        return pulled > 0
          ? `${pulled} update${pulled > 1 ? 's' : ''} pulled · outbound queue flushed`
          : `Already in sync · ${unitCount} units and ${leads.length} leads checked`
      },

      resetDemo: () =>
        set({
          units: cloneInitialUnits(),
          selectedUnitId: null,
          inventoryOpen: false,
          crmOpen: false,
          leadTarget: null,
          leads: initialLeads(),
          syncLog: initialSyncLog(),
          crmRuns: 0,
          lastSyncAt: Date.now(),
        }),
    }),
    {
      name: 'serene-heights-demo-v1',
      version: 2,
      partialize: (state): PersistedState => ({
        units: state.units,
        leads: state.leads,
        syncLog: state.syncLog,
        crmConnector: state.crmConnector,
        crmRuns: state.crmRuns,
        lastSyncAt: state.lastSyncAt,
        role: state.role,
      }),
      migrate: (persisted, version) => {
        const saved = (persisted ?? {}) as Partial<PersistedState>
        if (version < 2) {
          return {
            units: saved.units ?? cloneInitialUnits(),
            leads: initialLeads(),
            syncLog: initialSyncLog(),
            crmConnector: 'zameen',
            crmRuns: 0,
            lastSyncAt: Date.now() - 8 * MINUTE,
            role: 'sales',
          }
        }
        return {
          units: saved.units ?? cloneInitialUnits(),
          leads: saved.leads ?? initialLeads(),
          syncLog: saved.syncLog ?? initialSyncLog(),
          crmConnector: saved.crmConnector ?? 'zameen',
          crmRuns: saved.crmRuns ?? 0,
          lastSyncAt: saved.lastSyncAt ?? null,
          role: saved.role === 'ceo' ? 'ceo' : 'sales',
        }
      },
    },
  ),
)

export function formatPkr(value?: number): string {
  if (!value) return 'On request'
  if (value >= 10000000) {
    return `PKR ${(value / 10000000).toFixed(2)} crore`
  }
  if (value >= 100000) {
    return `PKR ${(value / 100000).toFixed(1)} lakh`
  }
  return `PKR ${value.toLocaleString('en-PK')}`
}

export function formatArea(value: number): string {
  return `${value.toLocaleString('en-US')} sq ft`
}
