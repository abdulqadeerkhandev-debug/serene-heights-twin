import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  FLOORS,
  INITIAL_UNITS,
  STATUS_META,
  getFloor,
  type Unit,
  type UnitStatus,
  type ZoneId,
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
import { isTeamRole, roleCan, roleMeta, type TeamRole } from '../data/roles'
import {
  initialFloorProgress,
  initialSiteUpdates,
  type FloorProgress,
  type SiteUpdate,
  type SiteUpdateInput,
} from '../data/site'
import { emitNexoraEvent } from '../lib/nexora'
import { FRONT_FACE, HALF_W, REAR_FACE, STACK, STREET_INDEX, stackItemFor, unitWorldCenter } from '../lib/towerLayout'
import { getDriveHud, playRequest, sendDriveCommand } from '../lib/drive'
import { getTenant } from '../lib/tenant'

export const DEMO_TEAM_PIN = '2468'

export type { TeamRole } from '../data/roles'
export type CameraGoal = 'entrance' | 'overview' | 'front' | 'floor' | 'unit' | 'spot' | 'drive' | 'cctv' | 'network'
export type StageView = '3d' | '2d' | 'tour'
export type CrmTab = 'pipeline' | 'activity' | 'site' | 'connections' | 'executive'

/**
 * X-ray looks through the tower to the unit stack, and the reveal isolates the
 * stock a buyer (or Nexora) asked about: "which shops are left on which floor".
 */
/** 'floor' is a floor opened by clicking it; it shuts again when it is closed. */
export type XrayMode = 'off' | 'on' | 'floor' | 'shop' | 'residence' | 'parking'

/** A tour cutaway: sweep the frontage while the selected level is opened. */
export interface RevealState {
  floorIds: string[]
  zone: ZoneId
  /** Set when the reveal came from a Nexora answer, so the banner can name it. */
  label: string
  /** Only spotlight available units. */
  availableOnly: boolean
  at: number
}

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

export type NewSiteUpdate = Omit<SiteUpdateInput, 'by'>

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
  /** Explorer presentation: 3D tower, the 2D sanctioned plan sheet, or the TVC tour. */
  stageView: StageView
  /** TVC tour: show the live tower behind the film plate and drive the camera from the shot list. */
  tour3d: boolean
  adminOpen: boolean
  crmTab: CrmTab
  crmConnector: string
  crmRuns: number
  lastSyncAt: number | null
  leads: Lead[]
  syncLog: SyncEvent[]
  siteUpdates: SiteUpdate[]
  floorProgress: Record<string, FloorProgress>
  leadTarget: LeadTarget | null
  cameraGoal: CameraGoal
  cameraNonce: number
  /**
   * World point of the last tap, for the zoom-to-unit ('unit') and
   * zoom-to-spot ('spot') camera goals. The view direction is kept from the
   * camera's current position, so a tap from the side zooms in from that side.
   */
  cameraFocus: { x: number; y: number; z: number; distance: number; from?: [number, number, number] } | null
  /** X-ray: opens the selected floor and shows its units and their status. */
  xray: XrayMode
  reveal: RevealState | null
  availabilityOpen: boolean
  /** Availability board visible (or minimised to the HUD chip). */
  revealOpen: boolean
  /** Driving or walking: the visitor moves through the building themselves. */
  driveMode: boolean
  /** Floor the car is currently parked on (null while on the boulevard). */
  driveLevelId: string | null
  driveError: string | null
  selectFloor: (floorId: string) => void
  clearFloor: () => void
  focusFloor: (floorId: string) => void
  selectUnit: (unitId: string | null) => void
  /** Select a unit and ease the camera onto its bay, keeping the current view direction. */
  zoomToUnit: (unitId: string) => void
  /** Select a floor and ease the camera onto the point tapped on it, keeping the current view direction. */
  zoomToSpot: (floorId: string, point: { x: number; y: number; z: number }, distance?: number) => void
  setHoveredFloor: (floorId: string | null) => void
  focusFront: () => void
  /** Back to the opening view, at the front door. */
  resetView: () => void
  /** The whole tower from across the boulevard. */
  showWhole: () => void
  setXray: (mode: XrayMode) => void
  cycleXray: () => void
  revealAvailability: (input: { zone: ZoneId; label?: string; availableOnly?: boolean; floorIds?: string[] }) => void
  clearReveal: () => void
  openAvailability: () => void
  closeAvailability: () => void
  setRevealOpen: (open: boolean) => void
  startDrive: () => void
  /** Start on foot: on the forecourt, by the lifts on a level, or inside a unit. */
  startWalk: (floorId?: string | null, unitId?: string | null) => void
  /** At the controls of the helicopter on the roof. */
  startFly: () => void
  stopDrive: () => void
  /** Where the car waits after the visitor left the drive: a floor id or 'road'. */
  pausedDrive: string | null
  /** Back into the car where it was left, from any floor or from outside. */
  continueDrive: () => void
  /** Status plates by the doors while driving or walking. */
  doorStock: boolean
  setDoorStock: (on: boolean) => void
  /** Exit: out of the car if it is inside the building, otherwise end the visit. */
  leaveDrive: () => void
  /** Only the building on screen: no header, rails or toolbar. */
  pureView: boolean
  /** The rails either side. A click on the building puts them away. */
  panelsOpen: boolean
  /** The visitor asked for the side panels; otherwise they stay away until a unit is opened. */
  panelsWanted: boolean
  toggleRails: () => void
  /** Neighbouring buildings and their labels, away from the drive and the walk. */
  surroundings: boolean
  toggleSurroundings: () => void
  setPureView: (on: boolean) => void
  setPanelsOpen: (open: boolean) => void
  /** A click on the building: open that floor and show it without the cards. */
  viewFloor: (floorId: string) => void
  setDriveLevel: (floorId: string | null) => void
  setDriveError: (message: string | null) => void
  openPin: () => void
  closePin: () => void
  unlockTeam: (pin: string) => boolean
  lockTeam: () => void
  setRole: (role: TeamRole) => void
  openInventory: () => void
  closeInventory: () => void
  setStageView: (view: StageView) => void
  setTour3d: (on: boolean) => void
  /** Pose the live camera from a TVC shot link (floorId or cameraGoal). */
  applyTourCamera: (link: { floorId?: string; cameraGoal?: 'overview' | 'front' }) => void
  openAdmin: () => void
  closeAdmin: () => void
  setStatus: (unitId: string, status: UnitStatus) => void
  togglePublicVisible: (unitId: string) => void
  approvePublish: (unitId: string) => void
  rejectPublish: (unitId: string) => void
  setBuyer: (unitId: string, buyer: string) => void
  setNote: (unitId: string, note: string) => void
  openLead: (target?: Partial<LeadTarget>) => void
  closeLead: () => void
  addLead: (input: LeadInput) => Lead
  setLeadStatus: (leadId: string, status: LeadStatus) => void
  addSiteUpdate: (input: NewSiteUpdate) => SiteUpdate | null
  toggleSiteUpdatePublic: (id: string) => void
  openCrm: (tab?: CrmTab) => void
  closeCrm: () => void
  setCrmTab: (tab: CrmTab) => void
  setCrmConnector: (connectorId: string) => void
  runCrmSync: () => string
  resetDemo: () => void
}

type PersistedState = Pick<
  ProjectState,
  | 'units'
  | 'leads'
  | 'syncLog'
  | 'crmConnector'
  | 'crmRuns'
  | 'lastSyncAt'
  | 'role'
  | 'siteUpdates'
  | 'floorProgress'
>

const cloneInitialUnits = (): Record<string, Unit> =>
  Object.fromEntries(
    Object.entries(INITIAL_UNITS).map(([id, unit]) => [id, { ...unit }]),
  )

const SYNC_LOG_LIMIT = 40
const SALES_OWNERS = ['Sana · Sales', 'Bilal · Sales', 'Aisha · Sales']
const MINUTE = 60 * 1000

function defaultConnector(): string {
  return getTenant().crm.defaultConnector || 'zameen'
}

/** Tabs that need an elevated capability; lower roles fall back to the pipeline. */
const TAB_CAPABILITY: Partial<Record<CrmTab, 'executive' | 'connectors'>> = {
  executive: 'executive',
  connections: 'connectors',
}

function tabAllowed(role: TeamRole, tab: CrmTab): boolean {
  const needed = TAB_CAPABILITY[tab]
  return !needed || roleCan(role, needed)
}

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

function enterPlay(): void {
  const state = useProjectStore.getState()
  const again = state.driveMode
  useProjectStore.setState({
    driveMode: true,
    driveLevelId: again ? getDriveHud().levelId : null,
    driveError: null,
    stageView: '3d',
    xray: 'off',
    reveal: null,
    availabilityOpen: false,
    selectedFloorId: null,
    selectedUnitId: null,
    cameraGoal: 'drive',
    cameraFocus: null,
    cameraNonce: state.cameraNonce + 1,
  })
  if (again) sendDriveCommand('restart')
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
      stageView: '3d',
      tour3d: false,
      adminOpen: false,
      crmTab: 'pipeline',
      crmConnector: defaultConnector(),
      crmRuns: 0,
      lastSyncAt: Date.now() - 8 * MINUTE,
      leads: initialLeads(),
      syncLog: initialSyncLog(),
      siteUpdates: initialSiteUpdates(),
      floorProgress: initialFloorProgress(),
      leadTarget: null,
      cameraGoal: 'entrance',
      cameraNonce: 0,
      cameraFocus: null,
      xray: 'off',
      reveal: null,
      availabilityOpen: false,
      revealOpen: false,
      pureView: false,
      panelsOpen: false,
      panelsWanted: false,
      toggleRails: () => set((state) => ({ panelsWanted: !state.panelsOpen, panelsOpen: !state.panelsOpen })),
      surroundings: false,
      toggleSurroundings: () => set((state) => ({ surroundings: !state.surroundings })),
      driveMode: false,
      driveLevelId: null,
      driveError: null,

      selectFloor: (floorId) =>
        set({
          selectedFloorId: floorId,
          selectedUnitId: null,
          xray: get().xray === 'off' && get().stageView === '3d' ? 'floor' : get().xray,
          cameraGoal: 'floor',
          hoveredFloorId: null,
          cameraFocus: null,
          cameraNonce: get().cameraNonce + 1,
        }),

      setPureView: (on) => set((state) => ({ pureView: on, panelsOpen: !on && state.panelsWanted })),
      setPanelsOpen: (open) => set({ panelsOpen: open }),

      viewFloor: (floorId) =>
        set((state) => ({
          selectedFloorId: floorId,
          selectedUnitId: null,
          hoveredFloorId: null,
          panelsOpen: false,
          // Remember that the click opened the floor, so closing it shuts it again.
          xray: state.xray === 'off' ? 'floor' : state.xray,
          cameraGoal: 'floor',
          cameraFocus: null,
          cameraNonce: state.cameraNonce + 1,
        })),

      clearFloor: () => {
        const state = get()
        if (state.xray === 'floor') {
          set({ xray: 'off', selectedFloorId: null, selectedUnitId: null, panelsOpen: !state.pureView && state.panelsWanted, cameraGoal: 'overview', cameraFocus: null, cameraNonce: state.cameraNonce + 1 })
          return
        }
        // In X-ray, closing the floor card closes the floor but leaves the camera
        // where the visitor put it, ready to pick the next one.
        if (state.xray !== 'off') {
          set({ selectedFloorId: null, selectedUnitId: null, reveal: null })
          return
        }
        set({
          selectedFloorId: null,
          selectedUnitId: null,
          cameraGoal: 'overview',
          cameraFocus: null,
          cameraNonce: state.cameraNonce + 1,
          reveal: null,
        })
      },

      focusFloor: (floorId) =>
        set({
          selectedFloorId: floorId,
          cameraGoal: 'floor',
          cameraFocus: null,
          cameraNonce: get().cameraNonce + 1,
        }),

      selectUnit: (unitId) => set({ selectedUnitId: unitId }),

      zoomToUnit: (unitId) => {
        const state = get()
        const target = unitWorldCenter(unitId, state.units)
        if (!target) return
        // Frame the bay from a couple of car lengths out: close enough that the
        // tapped shop fills a third of the view, far enough to keep its
        // neighbours and the floor line in frame for context.
        const distance = Math.max(15, Math.min(26, target.width * 1.6 + 12))
        set({
          selectedFloorId: target.floorId,
          selectedUnitId: unitId,
          panelsOpen: true,
          cameraGoal: 'unit',
          cameraFocus: { x: target.x, y: target.y, z: target.z, distance },
          cameraNonce: state.cameraNonce + 1,
        })
      },

      zoomToSpot: (floorId, point, distance = 44) => {
        const state = get()
        const item = stackItemFor(floorId)
        if (!item) return
        // Keep the tapped point inside the plate so a stray edge hit cannot
        // send the orbit target off into the street.
        set({
          selectedFloorId: floorId,
          selectedUnitId: null,
          cameraGoal: 'spot',
          cameraFocus: {
            x: Math.max(-HALF_W, Math.min(HALF_W, point.x)),
            y: Math.max(item.y, Math.min(item.y + item.h, point.y)),
            z: Math.max(REAR_FACE, Math.min(FRONT_FACE, point.z)),
            distance,
          },
          cameraNonce: state.cameraNonce + 1,
        })
      },

      setHoveredFloor: (floorId) => set({ hoveredFloorId: floorId }),

      focusFront: () =>
        set({
          cameraGoal: 'front',
          cameraFocus: null,
          cameraNonce: get().cameraNonce + 1,
        }),

      resetView: () =>
        set((state) => ({
          panelsOpen: !state.pureView && state.panelsWanted,
          selectedFloorId: null,
          selectedUnitId: null,
          cameraGoal: 'entrance',
          cameraFocus: null,
          cameraNonce: state.cameraNonce + 1,
          reveal: null,
          xray: 'off',
        })),

      showWhole: () => {
        get().resetView()
        set({ cameraGoal: 'overview' })
      },

      setXray: (mode) =>
        set((state) => ({
          xray: mode,
          reveal: mode === 'off' ? null : state.reveal,
        })),

      // The camera stays where the visitor put it, both ways.
      cycleXray: () =>
        set((state) =>
          state.xray !== 'off'
            ? { xray: 'off', reveal: null }
            : { xray: 'on', reveal: null, selectedFloorId: state.selectedFloorId ?? STACK[STREET_INDEX].floor.id },
        ),

      revealAvailability: ({ zone, label, availableOnly = true, floorIds }) => {
        const state = get()
        // Which levels actually hold available stock for the requested zone.
        const stockFloors = FLOORS.filter((floor) => floor.zone === zone)
          .filter((floor) => {
            const units = floor.unitIds.map((id) => state.units[id]).filter(Boolean)
            const visible = units.filter((unit) => state.teamMode || unit.publicVisible)
            const wanted = availableOnly
              ? visible.filter((unit) => unit.status === 'available')
              : visible
            return wanted.length > 0
          })
          .map((floor) => floor.id)
        const focus = (floorIds && floorIds.length > 0 ? floorIds : stockFloors).filter((id) =>
          FLOORS.some((floor) => floor.id === id),
        )
        if (focus.length === 0) {
          set({ driveError: null })
          return
        }
        const first = focus[0]
        const zoneLabel = zone === 'shop' ? 'shops' : zone === 'residence' ? 'residences' : zone === 'parking' ? 'parking decks' : zone === 'hall' ? 'open halls' : 'roof'
        const resolvedLabel =
          label ??
          (availableOnly ? `Available ${zoneLabel} · ${focus.length} level${focus.length > 1 ? 's' : ''}` : `All ${zoneLabel} · ${focus.length} levels`)
        emitNexoraEvent('scene.reveal', { zone, floors: focus, availableOnly, label: resolvedLabel })
        set({
          stageView: '3d',
          driveMode: false,
          xray: zone === 'shop' || zone === 'residence' || zone === 'parking' ? zone : 'on',
          reveal: { floorIds: focus, zone, label: resolvedLabel, availableOnly, at: Date.now() },
          selectedFloorId: first,
          selectedUnitId: null,
          cameraGoal: 'floor',
          cameraFocus: null,
          cameraNonce: state.cameraNonce + 1,
          revealOpen: true,
        })
      },

      clearReveal: () =>
        set((state) => ({
          reveal: null,
          xray: 'off',
          cameraGoal: 'overview',
          cameraFocus: null,
          cameraNonce: state.cameraNonce + 1,
        })),

      openAvailability: () =>
        set((state) => ({
          availabilityOpen: true,
          stageView: '3d',
          driveMode: false,
          driveLevelId: null,
          driveError: null,
          revealOpen: true,
          reveal: state.reveal ?? {
            floorIds: FLOORS.filter((floor) => floor.zone === 'shop' && floor.unitIds.length > 0).map((floor) => floor.id),
            zone: 'shop',
            label: 'Shop stock · available by level',
            availableOnly: true,
            at: Date.now(),
          },
          xray: state.xray === 'off' ? 'shop' : state.xray,
          selectedFloorId: state.selectedFloorId ?? STACK[STREET_INDEX].floor.id,
          cameraGoal: 'floor',
          cameraFocus: null,
          cameraNonce: state.cameraNonce + 1,
        })),

      closeAvailability: () =>
        set((state) => ({
          availabilityOpen: false,
          revealOpen: false,
          reveal: null,
          xray: 'off',
          cameraGoal: 'overview',
          cameraFocus: null,
          cameraNonce: state.cameraNonce + 1,
        })),

      setRevealOpen: (open) => set({ revealOpen: open }),

      startDrive: () => {
        playRequest.mode = 'drive'
        playRequest.unitId = null
        playRequest.levelIndex = null
        enterPlay()
        emitNexoraEvent('drive.started', {})
      },

      startWalk: (floorId = null, unitId = null) => {
        playRequest.mode = 'walk'
        playRequest.unitId = unitId
        playRequest.levelIndex = stackItemFor(floorId)?.index ?? null
        enterPlay()
        emitNexoraEvent('drive.started', { mode: 'walk' })
      },

      startFly: () => {
        playRequest.mode = 'fly'
        playRequest.unitId = null
        playRequest.levelIndex = null
        enterPlay()
        emitNexoraEvent('drive.started', { mode: 'fly' })
      },

      pausedDrive: null,
      doorStock: true,
      setDoorStock: (on) => set({ doorStock: on }),

      continueDrive: () => {
        if (get().driveMode) {
          sendDriveCommand('resume')
          return
        }
        playRequest.mode = 'resume'
        playRequest.unitId = null
        playRequest.levelIndex = null
        enterPlay()
        emitNexoraEvent('drive.started', { mode: 'resume' })
      },

      stopDrive: () => {
        const state = get()
        if (!state.driveMode) return
        const { carAt } = getDriveHud()
        // If the driver inspected a floor or shop from the car, leave the
        // camera goal on that selection: the orbit camera then glides straight
        // to what they were reading. Otherwise it returns to the overview.
        const inspecting =
          Boolean(state.selectedFloorId) &&
          (state.cameraGoal === 'unit' || state.cameraGoal === 'spot' || state.cameraGoal === 'floor')
        set({
          driveMode: false,
          pausedDrive: carAt,
          driveLevelId: null,
          driveError: null,
          cameraGoal: inspecting ? state.cameraGoal : 'overview',
          cameraFocus: inspecting ? state.cameraFocus : null,
          cameraNonce: state.cameraNonce + 1,
        })
        emitNexoraEvent('drive.stopped', {})
      },

      leaveDrive: () => {
        if (!sendDriveCommand('exit')) get().stopDrive()
      },

      setDriveLevel: (floorId) => set({ driveLevelId: floorId }),
      setDriveError: (message) => set({ driveError: message }),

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
        set({ teamMode: false, inventoryOpen: false, crmOpen: false, adminOpen: false, role: 'sales' }),

      setRole: (role) =>
        set((state) => ({
          role,
          crmTab: tabAllowed(role, state.crmTab) ? state.crmTab : 'pipeline',
        })),

      openInventory: () => set({ inventoryOpen: true }),
      closeInventory: () => set({ inventoryOpen: false }),
      setStageView: (view) =>
        set(
          view === 'tour'
            ? {
                stageView: 'tour',
                // The tour is a flat plate over the stage; leave drive/X-ray so
                // the tower behind it is the clean model.
                driveMode: false,
                driveLevelId: null,
                driveError: null,
                xray: 'off',
                reveal: null,
                availabilityOpen: false,
                revealOpen: false,
              }
            : { stageView: view, tour3d: false },
        ),

      setTour3d: (on) => set({ tour3d: on }),

      applyTourCamera: (link) =>
        set((state) => {
          if (link.floorId) {
            return {
              selectedFloorId: link.floorId,
              selectedUnitId: null,
              cameraGoal: 'floor',
              cameraFocus: null,
              cameraNonce: state.cameraNonce + 1,
            }
          }
          if (link.cameraGoal === 'front' || link.cameraGoal === 'overview') {
            return {
              selectedFloorId: null,
              selectedUnitId: null,
              cameraGoal: link.cameraGoal,
              cameraFocus: null,
              cameraNonce: state.cameraNonce + 1,
            }
          }
          return state
        }),

      openAdmin: () => set({ adminOpen: true }),
      closeAdmin: () => set({ adminOpen: false }),

      setStatus: (unitId, status) =>
        set((state) => {
          if (!state.teamMode || !roleCan(state.role, 'inventory.edit')) return state
          const unit = state.units[unitId]
          if (!unit || unit.status === status) return state
          const now = Date.now()
          const holdRef = `HOLD-${4000 + (Number(unit.code) % 1000 || 0)}`
          const detail =
            status === 'reserved'
              ? `${unit.floorLabel} · hold created (${holdRef}) · pushed to ${connectorLabel(state.crmConnector)}.`
              : `${unit.floorLabel} · ${unit.type} · status pushed to ${connectorLabel(state.crmConnector)}.`
          emitNexoraEvent('unit.status_changed', {
            unitId,
            code: unit.code,
            floor: unit.floorLabel,
            from: unit.status,
            to: status,
            by: roleMeta(state.role).label,
          })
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
          if (!state.teamMode || !roleCan(state.role, 'inventory.edit')) return state
          const unit = state.units[unitId]
          if (!unit) return state
          const now = Date.now()
          const actor = roleMeta(state.role).label

          // Hiding is always allowed for inventory editors (it is conservative).
          if (unit.publicVisible) {
            emitNexoraEvent('unit.visibility_changed', {
              unitId,
              code: unit.code,
              floor: unit.floorLabel,
              publicVisible: false,
              by: actor,
            })
            return {
              units: {
                ...state.units,
                [unitId]: {
                  ...unit,
                  publicVisible: false,
                  publishRequestedAt: undefined,
                  publishRequestedBy: undefined,
                },
              },
              syncLog: appendLog(state.syncLog, [
                makeEvent(
                  'system',
                  `Visibility rule changed · Unit ${unit.code}`,
                  'Real status hidden from public view — the team still sees it.',
                  now,
                ),
              ]),
            }
          }

          // Publishing a hidden status needs elevated approval.
          if (!roleCan(state.role, 'publish.approve')) {
            if (unit.publishRequestedAt) return state
            emitNexoraEvent('unit.publish_requested', {
              unitId,
              code: unit.code,
              floor: unit.floorLabel,
              by: actor,
            })
            return {
              units: {
                ...state.units,
                [unitId]: { ...unit, publishRequestedAt: now, publishRequestedBy: actor },
              },
              syncLog: appendLog(state.syncLog, [
                makeEvent(
                  'system',
                  `Publish approval requested · Unit ${unit.code}`,
                  `${actor} asked HOD, Director or CEO to publish this hidden status to the public gallery.`,
                  now,
                ),
              ]),
            }
          }

          emitNexoraEvent('unit.visibility_changed', {
            unitId,
            code: unit.code,
            floor: unit.floorLabel,
            publicVisible: true,
            by: actor,
          })
          return {
            units: {
              ...state.units,
              [unitId]: {
                ...unit,
                publicVisible: true,
                publishRequestedAt: undefined,
                publishRequestedBy: undefined,
              },
            },
            syncLog: appendLog(state.syncLog, [
              makeEvent(
                'system',
                `Visibility rule changed · Unit ${unit.code}`,
                `Status is now shown in the public gallery (approved by ${actor}).`,
                now,
              ),
            ]),
          }
        }),

      approvePublish: (unitId) =>
        set((state) => {
          if (!state.teamMode || !roleCan(state.role, 'publish.approve')) return state
          const unit = state.units[unitId]
          if (!unit || !unit.publishRequestedAt) return state
          const now = Date.now()
          const actor = roleMeta(state.role).label
          emitNexoraEvent('unit.published', {
            unitId,
            code: unit.code,
            floor: unit.floorLabel,
            approvedBy: actor,
            requestedBy: unit.publishRequestedBy ?? 'team',
          })
          return {
            units: {
              ...state.units,
              [unitId]: {
                ...unit,
                publicVisible: true,
                publishRequestedAt: undefined,
                publishRequestedBy: undefined,
              },
            },
            syncLog: appendLog(state.syncLog, [
              makeEvent(
                'system',
                `Publish approved · Unit ${unit.code}`,
                `${actor} approved publishing the real status to the public gallery (requested by ${unit.publishRequestedBy ?? 'team'}).`,
                now,
              ),
            ]),
          }
        }),

      rejectPublish: (unitId) =>
        set((state) => {
          if (!state.teamMode || !roleCan(state.role, 'publish.approve')) return state
          const unit = state.units[unitId]
          if (!unit || !unit.publishRequestedAt) return state
          const actor = roleMeta(state.role).label
          emitNexoraEvent('unit.publish_declined', {
            unitId,
            code: unit.code,
            floor: unit.floorLabel,
            by: actor,
          })
          return {
            units: {
              ...state.units,
              [unitId]: { ...unit, publishRequestedAt: undefined, publishRequestedBy: undefined },
            },
            syncLog: appendLog(state.syncLog, [
              makeEvent(
                'system',
                `Publish request declined · Unit ${unit.code}`,
                `${actor} kept this unit hidden from the public gallery.`,
              ),
            ]),
          }
        }),

      setBuyer: (unitId, buyer) =>
        set((state) => {
          if (!state.teamMode || !roleCan(state.role, 'inventory.edit')) return state
          const unit = state.units[unitId]
          if (!unit) return state
          return { units: { ...state.units, [unitId]: { ...unit, buyer } } }
        }),

      setNote: (unitId, note) =>
        set((state) => {
          if (!state.teamMode || !roleCan(state.role, 'inventory.edit')) return state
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
        emitNexoraEvent('lead.created', {
          ref: lead.ref,
          name: lead.name,
          phone: lead.phone,
          email: lead.email ?? null,
          floor: floor.code,
          floorName: floor.name,
          unit: unit?.code ?? null,
          valuePkr: lead.valuePkr ?? null,
          status: lead.status,
          owner: lead.owner,
          source: lead.source,
          message: lead.message ?? null,
        })
        return lead
      },

      setLeadStatus: (leadId, status) => {
        const state = get()
        if (!roleCan(state.role, 'leads.edit')) return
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
        emitNexoraEvent('lead.stage_changed', {
          ref: lead.ref,
          from: lead.status,
          to: status,
          by: roleMeta(state.role).label,
        })
      },

      addSiteUpdate: (input) => {
        const state = get()
        if (!state.teamMode || !roleCan(state.role, 'progress.edit')) return null
        const floor = getFloor(input.floorId)
        if (!floor) return null
        const now = Date.now()
        const percent = Math.max(0, Math.min(100, Math.round(input.percent)))
        const update: SiteUpdate = {
          id: `site-${now.toString(36)}-${state.siteUpdates.length + 1}`,
          floorId: floor.id,
          floorLabel: floor.code,
          stage: input.stage,
          percent,
          note: input.note.trim() || 'Progress update logged from site camera.',
          cameraId: input.cameraId,
          publicVisible: input.publicVisible,
          at: now,
          by: roleMeta(state.role).label,
          snapshot: input.snapshot,
        }
        set({
          siteUpdates: [update, ...state.siteUpdates].slice(0, 60),
          floorProgress: {
            ...state.floorProgress,
            [floor.id]: { percent, stage: input.stage, updatedAt: now },
          },
          syncLog: appendLog(state.syncLog, [
            makeEvent(
              'system',
              `Site update · ${floor.code} ${percent}%`,
              `${update.note} (${update.cameraId} · ${update.by} · ${update.publicVisible ? 'public' : 'internal'})`,
              now,
            ),
          ]),
        })
        emitNexoraEvent('progress.updated', {
          floor: floor.code,
          floorId: floor.id,
          stage: update.stage,
          percent,
          note: update.note,
          cameraId: update.cameraId,
          publicVisible: update.publicVisible,
          by: update.by,
        })
        return update
      },

      toggleSiteUpdatePublic: (id) => {
        const state = get()
        if (!state.teamMode || !roleCan(state.role, 'publish.approve')) return
        const update = state.siteUpdates.find((item) => item.id === id)
        if (!update) return
        const next = !update.publicVisible
        set({
          siteUpdates: state.siteUpdates.map((item) =>
            item.id === id ? { ...item, publicVisible: next } : item,
          ),
        })
        emitNexoraEvent('progress.visibility_changed', {
          id,
          floor: update.floorLabel,
          publicVisible: next,
          by: roleMeta(state.role).label,
        })
      },

      openCrm: (tab) =>
        set((state) => ({
          crmOpen: true,
          inventoryOpen: false,
          crmTab: tab && tabAllowed(state.role, tab) ? tab : state.crmTab,
        })),

      closeCrm: () => set({ crmOpen: false }),

      setCrmTab: (tab) =>
        set((state) => (tabAllowed(state.role, tab) ? { crmTab: tab } : state)),

      setCrmConnector: (connectorId) => {
        const state = get()
        if (!roleCan(state.role, 'connectors')) return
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
        emitNexoraEvent('crm.connector_switched', {
          connector: connectorId,
          by: roleMeta(state.role).label,
        })
      },

      runCrmSync: () => {
        const state = get()
        if (!roleCan(state.role, 'connectors')) {
          return 'Your role can view this panel but cannot run CRM sync — ask HOD, Director or CEO.'
        }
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

        const summary =
          pulled > 0
            ? `${pulled} update${pulled > 1 ? 's' : ''} pulled · outbound queue flushed`
            : `Already in sync · ${unitCount} units and ${leads.length} leads checked`
        emitNexoraEvent('crm.sync_completed', {
          connector: state.crmConnector,
          run,
          pulled,
          unitsChecked: unitCount,
          leadsChecked: leads.length,
          summary,
          by: roleMeta(state.role).label,
        })
        return summary
      },

      resetDemo: () => {
        set({
          units: cloneInitialUnits(),
          selectedUnitId: null,
          inventoryOpen: false,
          crmOpen: false,
          leadTarget: null,
          leads: initialLeads(),
          syncLog: initialSyncLog(),
          siteUpdates: initialSiteUpdates(),
          floorProgress: initialFloorProgress(),
          crmConnector: defaultConnector(),
          crmRuns: 0,
          lastSyncAt: Date.now(),
          xray: 'off',
          reveal: null,
          availabilityOpen: false,
          revealOpen: false,
          driveMode: false,
          driveLevelId: null,
          driveError: null,
          tour3d: false,
        })
        emitNexoraEvent('inventory.reset', { by: 'team' })
      },
    }),
    {
      name: 'serene-heights-demo-v1',
      version: 7,
      partialize: (state): PersistedState => ({
        units: state.units,
        leads: state.leads,
        syncLog: state.syncLog,
        crmConnector: state.crmConnector,
        crmRuns: state.crmRuns,
        lastSyncAt: state.lastSyncAt,
        role: state.role,
        siteUpdates: state.siteUpdates,
        floorProgress: state.floorProgress,
      }),
      migrate: (persisted, version) => {
        const saved = (persisted ?? {}) as Partial<PersistedState>
        const fresh = cloneInitialUnits()
        // Keep saved edits for units that still exist in the current inventory;
        // any newly modelled units are seeded from INITIAL_UNITS.
        const mergedUnits: Record<string, Unit> = { ...fresh }
        if (saved.units) {
          for (const [id, unit] of Object.entries(saved.units)) {
            if (mergedUnits[id] && unit && typeof unit === 'object') {
              mergedUnits[id] = { ...mergedUnits[id], ...unit }
            }
          }
        }
        // v5 replaced the demo inventory with the sanctioned 24-level plan set;
        // v6 re-seeded the progress grid, whose floor ids still used the old
        // model (lg/gf/f6…). Sessions older than v6 re-seed both.
        const sane = version >= 6
        // v7 corrected Level 01 from "handed over" to "grey structure complete".
        // Only the seeded entries change; whatever the team logged is kept.
        const seeds = new Map(initialSiteUpdates().map((u) => [u.id, u]))
        if (sane && version < 7) {
          saved.siteUpdates = saved.siteUpdates?.map((u) => {
            const seed = seeds.get(u.id)
            return seed ? { ...seed, at: u.at } : u
          })
          const old = saved.floorProgress
          const fresh7 = initialFloorProgress()
          if (old?.l01?.stage === 'handover') saved.floorProgress = { ...old, l01: fresh7.l01 }
          if (old?.l02?.percent === 62) saved.floorProgress = { ...saved.floorProgress, l02: fresh7.l02 }
        }
        const base = {
          units: mergedUnits,
          leads: sane && saved.leads ? saved.leads : initialLeads(),
          syncLog: sane && saved.syncLog ? saved.syncLog : initialSyncLog(),
          crmConnector: saved.crmConnector ?? defaultConnector(),
          crmRuns: sane ? (saved.crmRuns ?? 0) : 0,
          lastSyncAt: sane ? (saved.lastSyncAt ?? null) : Date.now() - 8 * MINUTE,
          role: isTeamRole(saved.role) ? saved.role : ('sales' as TeamRole),
          siteUpdates: sane && saved.siteUpdates ? saved.siteUpdates : initialSiteUpdates(),
          floorProgress:
            sane && saved.floorProgress ? saved.floorProgress : initialFloorProgress(),
        }
        return base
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
