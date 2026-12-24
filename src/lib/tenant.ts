import { useSyncExternalStore } from 'react'

/**
 * Plug-and-play tenant configuration.
 *
 * The same build can be branded and re-configured for another project or client
 * without touching component code: edit `public/tenant.json` (or add
 * `public/tenants/<id>.json` and open the app with `?tenant=<id>`).
 * Building geometry and unit inventory come from `src/data/project.ts`; see
 * `docs/PLUG-AND-PLAY.md` for the full white-label checklist.
 */

export type CameraKind = 'demo' | 'hls' | 'mp4' | 'iframe' | 'image'

export interface TenantCamera {
  id: string
  name: string
  /** Floor this camera is mainly watching, used to prefill progress updates. */
  floorId: string
  kind: CameraKind
  url?: string
  note?: string
}

export interface TenantFeatures {
  crm: boolean
  inventory: boolean
  cameras: boolean
  nexora: boolean
  leads: boolean
  /** X-ray: see through the envelope to the unit stack. */
  xray: boolean
  /** Drive mode: drive in from the boulevard, park, walk and ride the lifts. */
  drive: boolean
  /** Client media: video and image uploads on the project pages. */
  media: boolean
  /** TVC tour: the developer's launch film as a chaptered stage view. */
  tvc: boolean
}

export interface TenantConfig {
  id: string
  brandName: string
  productName: string
  location: string
  pageTitle: string
  /** Accent colour hex (`#rrggbb`) used for gold CTAs, rails and highlights. */
  accent: string
  logo: string
  features: TenantFeatures
  crm: {
    defaultConnector: string
    /** Short label shown next to "Team workspace" in the CRM header. */
    label?: string
  }
  nexora: {
    url: string
    enabled: boolean
  }
  cameras: TenantCamera[]
  demoMode: boolean
  dataOwnershipNote?: string
}

export const DEFAULT_TENANT: TenantConfig = {
  id: 'serene-heights',
  brandName: 'Serene Heights',
  productName: '3D Sales Gallery',
  location: 'Gulberg · Lahore',
  pageTitle: 'Serene Heights Lahore · 3D Sales Gallery',
  accent: '#e3bd79',
  logo: '/assets/brand/logo-white.png',
  features: { crm: true, inventory: true, cameras: true, nexora: true, leads: true, xray: true, drive: true, media: true, tvc: true },
  crm: { defaultConnector: 'zameen', label: 'Demo connector' },
  nexora: { url: '', enabled: true },
  cameras: [
    { id: 'cam-boulevard', name: 'Boulevard & entrance', floorId: 'l01', kind: 'demo', note: 'Facing Main Boulevard and the porte-cochère.' },
    { id: 'cam-podium', name: 'Level 01 shops', floorId: 'l01', kind: 'demo', note: 'Shop frontage and driveway access.' },
    { id: 'cam-tower', name: 'Tower & crane — north', floorId: 'l21', kind: 'demo', note: 'Upper floors, envelope and rooftop works.' },
    { id: 'cam-roof', name: 'Roof & helipad', floorId: 'l24', kind: 'demo', note: 'Helipad, generators and tank deck.' },
  ],
  demoMode: true,
  dataOwnershipNote: 'Demo data only — stored in this browser; no live CRM or camera stream is connected yet.',
}

/**
 * Admin overrides are stored per browser and layered on top of tenant.json, so
 * a sales head can switch a feature on/off for a demo without a redeploy. The
 * same settings can be exported as tenant.json and committed to make them
 * permanent for every viewer (see docs/ADMIN-CONTROL.md).
 */
export type TenantOverrides = Partial<
  Pick<TenantConfig, 'brandName' | 'productName' | 'location' | 'pageTitle' | 'accent' | 'dataOwnershipNote'>
> & {
  features?: Partial<TenantFeatures>
  nexora?: Partial<TenantConfig['nexora']>
  crm?: Partial<TenantConfig['crm']>
  cameras?: TenantCamera[]
}

export const TENANT_STORAGE_KEY = 'serene-heights-tenant-v1'

let baseTenant: Partial<TenantConfig> = {}
let currentTenant: TenantConfig = { ...DEFAULT_TENANT }
let overrides: TenantOverrides = {}
const listeners = new Set<() => void>()
let snapshot: TenantConfig = { ...DEFAULT_TENANT }

export function getTenant(): TenantConfig {
  return currentTenant
}

export function subscribeTenant(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Stable snapshot for useSyncExternalStore. */
export function getTenantSnapshot(): TenantConfig {
  return snapshot
}

/**
 * Live tenant config for components. Unlike `getTenant()` this re-renders when
 * an admin switches a feature, changes branding or edits the Nexora endpoint.
 */
export function useTenant(): TenantConfig {
  return useSyncExternalStore(subscribeTenant, getTenantSnapshot, getTenantSnapshot)
}

function notifyTenant() {
  snapshot = currentTenant
  listeners.forEach((listener) => listener())
}

function loadOverrides(): TenantOverrides {
  try {
    const raw = window.localStorage.getItem(TENANT_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as TenantOverrides
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function persistOverrides() {
  try {
    if (Object.keys(overrides).length === 0) {
      window.localStorage.removeItem(TENANT_STORAGE_KEY)
    } else {
      window.localStorage.setItem(TENANT_STORAGE_KEY, JSON.stringify(overrides))
    }
  } catch {
    // Private browsing: overrides stay in memory for this session.
  }
}

function rebuildTenant() {
  // Precedence: defaults → deployed tenant.json → this browser's overrides.
  // (Applying base after overrides would silently undo every admin switch.)
  currentTenant = mergeTenant(mergeTenant({ ...DEFAULT_TENANT }, baseTenant), overrides as Partial<TenantConfig>)
  applyTenant(currentTenant)
  notifyTenant()
}

function hexToRgba(hex: string, alpha: number): string | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const value = parseInt(match[1], 16)
  const r = (value >> 16) & 255
  const g = (value >> 8) & 255
  const b = value & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function lighten(hex: string, amount: number): string | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const value = parseInt(match[1], 16)
  const channel = (shift: number) => {
    const c = (value >> shift) & 255
    return Math.min(255, Math.round(c + (255 - c) * amount))
  }
  const toHex = (c: number) => c.toString(16).padStart(2, '0')
  return `#${toHex(channel(16))}${toHex(channel(8))}${toHex(channel(0))}`
}

function mergeTenant(base: TenantConfig, patch: Partial<TenantConfig>): TenantConfig {
  return {
    ...base,
    ...patch,
    features: { ...base.features, ...(patch.features ?? {}) },
    crm: { ...base.crm, ...(patch.crm ?? {}) },
    nexora: { ...base.nexora, ...(patch.nexora ?? {}) },
    cameras: Array.isArray(patch.cameras) ? patch.cameras : base.cameras,
  }
}

export function applyTenant(tenant: TenantConfig) {
  currentTenant = tenant
  if (typeof document === 'undefined') return
  document.title = tenant.pageTitle || `${tenant.brandName} · 3D Sales Gallery`
  const root = document.documentElement
  const accent = tenant.accent
  root.style.setProperty('--gold', accent)
  root.style.setProperty('--gold-strong', lighten(accent, 0.22) ?? accent)
  root.style.setProperty('--gold-soft', hexToRgba(accent, 0.14) ?? 'rgba(227, 189, 121, 0.14)')
  root.dataset.tenant = tenant.id
}

export function nexoraUrl(): string {
  const fromTenant = currentTenant.nexora?.url?.trim()
  if (fromTenant) return fromTenant.replace(/\/$/, '')
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('nexora')
    if (fromQuery) {
      const clean = fromQuery.replace(/\/$/, '')
      window.sessionStorage.setItem('serene-nexora-url', clean)
      return clean
    }
    return window.sessionStorage.getItem('serene-nexora-url') ?? ''
  } catch {
    return ''
  }
}

/** Persist a Nexora instance URL for this browser session (empty string clears it). */
export function setNexoraUrl(url: string) {
  const clean = url.trim().replace(/\/$/, '')
  try {
    if (clean) window.sessionStorage.setItem('serene-nexora-url', clean)
    else window.sessionStorage.removeItem('serene-nexora-url')
  } catch {
    // sessionStorage unavailable — the URL simply won't persist across reloads.
  }
}

/**
 * Load the tenant config before first render. Never throws: any failure falls
 * back to the bundled Serene Heights defaults so the gallery always boots.
 */
export async function initTenant(): Promise<TenantConfig> {
  const params = new URLSearchParams(window.location.search)
  const requested = params.get('tenant')
  const base = document.baseURI
  const load = async (file: string): Promise<Partial<TenantConfig> | null> => {
    try {
      const response = await fetch(new URL(file, base).toString(), { cache: 'no-cache' })
      if (!response.ok) return null
      const data = (await response.json()) as Partial<TenantConfig>
      return data && typeof data === 'object' ? data : null
    } catch {
      return null
    }
  }

  let tenant: TenantConfig = { ...DEFAULT_TENANT }
  const rootConfig = await load('tenant.json')
  if (rootConfig) tenant = mergeTenant(tenant, rootConfig)
  if (requested && requested !== tenant.id) {
    const alt = await load(`tenants/${encodeURIComponent(requested)}.json`)
    if (alt) {
      tenant = mergeTenant({ ...DEFAULT_TENANT }, alt)
      if (!alt.accent) tenant.accent = rootConfig?.accent ?? DEFAULT_TENANT.accent
    }
  }
  baseTenant = tenant
  overrides = loadOverrides()
  currentTenant = mergeTenant(tenant, overrides as Partial<TenantConfig>)
  applyTenant(currentTenant)
  notifyTenant()
  return currentTenant
}

/* ------------------------------------------------------------------ */
/* Admin controls (per-browser overrides)                              */
/* ------------------------------------------------------------------ */

export function tenantOverrides(): TenantOverrides {
  return overrides
}

export function hasTenantOverrides(): boolean {
  return Object.keys(overrides).length > 0
}

function mergeOverrides(patch: TenantOverrides): TenantOverrides {
  return {
    ...overrides,
    ...patch,
    features: { ...(overrides.features ?? {}), ...(patch.features ?? {}) },
    nexora: { ...(overrides.nexora ?? {}), ...(patch.nexora ?? {}) },
    crm: { ...(overrides.crm ?? {}), ...(patch.crm ?? {}) },
    cameras: patch.cameras ?? overrides.cameras,
  }
}

/** Apply a per-browser override and re-render every subscribed component. */
export function setTenantOverride(patch: TenantOverrides) {
  overrides = mergeOverrides(patch)
  persistOverrides()
  rebuildTenant()
}

export function resetTenantOverrides() {
  overrides = {}
  persistOverrides()
  rebuildTenant()
}

/**
 * The effective config (tenant.json + this browser's overrides) as a
 * ready-to-commit tenant.json. Committing it makes the settings permanent for
 * every viewer; the local overrides can then be reset.
 */
export function tenantJsonForExport(): string {
  const clean: TenantConfig = {
    ...currentTenant,
    features: { ...currentTenant.features },
    crm: { ...currentTenant.crm },
    nexora: { ...currentTenant.nexora },
    cameras: currentTenant.cameras.map((camera) => ({ ...camera })),
  }
  return `${JSON.stringify(clean, null, 2)}\n`
}

/** Feature gate helper: reads the effective (tenant.json + overrides) config. */
export function tenantFeature(feature: keyof TenantFeatures): boolean {
  if (feature === 'nexora') return Boolean(currentTenant.features.nexora && currentTenant.nexora.enabled)
  return Boolean(currentTenant.features[feature])
}
