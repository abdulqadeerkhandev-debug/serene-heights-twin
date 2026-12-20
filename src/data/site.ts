/**
 * Site cameras + construction progress log.
 *
 * Camera streams themselves are configured per tenant in `public/tenant.json`
 * (`cameras`). Until a live stream URL is supplied, each camera renders a
 * clearly-labelled demo feed. Progress entries are demo placeholders unless a
 * note says otherwise — Level 01 is the only level confirmed complete.
 */

export type SiteStage = 'structure' | 'envelope' | 'mep' | 'finishing' | 'handover'

export const SITE_STAGES: Array<{ id: SiteStage; label: string; color: string }> = [
  { id: 'structure', label: 'Structure & concrete', color: '#8fa6b4' },
  { id: 'envelope', label: 'Envelope & façade', color: '#83c5e3' },
  { id: 'mep', label: 'MEP & services', color: '#e7b45b' },
  { id: 'finishing', label: 'Finishing & fit-out', color: '#d9a7e8' },
  { id: 'handover', label: 'Handover', color: '#5fd3a0' },
]

export const STAGE_META: Record<SiteStage, { label: string; color: string }> = Object.fromEntries(
  SITE_STAGES.map((stage) => [stage.id, { label: stage.label, color: stage.color }]),
) as Record<SiteStage, { label: string; color: string }>

export interface SiteUpdate {
  id: string
  floorId: string
  floorLabel: string
  stage: SiteStage
  percent: number
  note: string
  cameraId: string
  /** Whether the update is also shown on the public progress timeline. */
  publicVisible: boolean
  at: number
  by: string
  snapshot?: string
}

export interface SiteUpdateInput {
  floorId: string
  stage: SiteStage
  percent: number
  note: string
  cameraId: string
  publicVisible: boolean
  by: string
  /** Optional JPEG data URL or snapshot image URL captured from the site camera. */
  snapshot?: string
}

export interface FloorProgress {
  percent: number
  stage: SiteStage
  updatedAt: number
}

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

export function initialSiteUpdates(now = Date.now()): SiteUpdate[] {
  return [
    {
      id: 'site-seed-4',
      floorId: 'l21',
      floorLabel: 'L21',
      stage: 'envelope',
      percent: 46,
      note: 'Facade and glazing progressing on the upper residence plates. Demo placeholder until a live camera or site report is connected.',
      cameraId: 'cam-tower',
      publicVisible: true,
      at: now - 5 * HOUR,
      by: 'Director',
    },
    {
      id: 'site-seed-3',
      floorId: 'l01',
      floorLabel: 'L01',
      stage: 'structure',
      percent: 62,
      note: 'Boulevard shopfronts and the entrance canopy zone in progress. Demo placeholder — awaiting the next site report.',
      cameraId: 'cam-boulevard',
      publicVisible: true,
      at: now - 1 * DAY - 3 * HOUR,
      by: 'Floor In-charge',
    },
    {
      id: 'site-seed-2',
      floorId: 'l09',
      floorLabel: 'L09',
      stage: 'structure',
      percent: 78,
      note: 'Parking deck slab and the ramp loop underway. Demo placeholder.',
      cameraId: 'cam-tower',
      publicVisible: true,
      at: now - 2 * DAY - 6 * HOUR,
      by: 'Floor In-charge',
    },
    {
      id: 'site-seed-1',
      floorId: 'l01',
      floorLabel: 'L01',
      stage: 'handover',
      percent: 100,
      note: 'Level 01 handed over — confirmed by the client. Fit-out and the final handover document are still awaited from the developer.',
      cameraId: 'cam-podium',
      publicVisible: true,
      at: now - 4 * DAY,
      by: 'Project office',
    },
  ]
}

/** Latest progress per floor (derived from seeds; updated as the team logs new entries). */
export function initialFloorProgress(now = Date.now()): Record<string, FloorProgress> {
  return {
    l01: { percent: 100, stage: 'handover', updatedAt: now - 4 * DAY },
    l02: { percent: 62, stage: 'structure', updatedAt: now - 1 * DAY },
    l07: { percent: 54, stage: 'structure', updatedAt: now - 3 * DAY },
    l09: { percent: 78, stage: 'structure', updatedAt: now - 2 * DAY },
    l14: { percent: 42, stage: 'structure', updatedAt: now - 2 * DAY },
    l18: { percent: 12, stage: 'structure', updatedAt: now - 3 * DAY },
    l21: { percent: 46, stage: 'envelope', updatedAt: now - 5 * HOUR },
    l24: { percent: 8, stage: 'structure', updatedAt: now - 6 * DAY },
  }
}
