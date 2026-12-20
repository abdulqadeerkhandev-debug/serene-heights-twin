/**
 * Team roles and capabilities.
 *
 * Public / client view is not a team role: it is the default, unauthenticated
 * experience that only shows CEO-approved public information. Team roles
 * unlock internal data and tools according to the capability matrix below.
 */

export type TeamRole = 'sales' | 'floor' | 'hod' | 'director' | 'ceo'

export type Capability =
  | 'leads.edit'
  | 'inventory.edit'
  | 'progress.edit'
  | 'connectors'
  | 'executive'
  | 'publish.approve'

export interface RoleMeta {
  id: TeamRole
  label: string
  short: string
  blurb: string
  color: string
}

export const TEAM_ROLES: RoleMeta[] = [
  {
    id: 'sales',
    label: 'Sales Executive',
    short: 'Sales',
    blurb: 'Captures and works enquiries, edits inventory. Cannot publish hidden statuses or run CRM connectors.',
    color: '#7fc7e3',
  },
  {
    id: 'floor',
    label: 'Floor In-charge',
    short: 'Floor',
    blurb: 'Owns inventory and site progress updates for the building. Sees the pipeline read-only.',
    color: '#7fc7a3',
  },
  {
    id: 'hod',
    label: 'HOD · Sales',
    short: 'HOD',
    blurb: 'Heads-up view: full pipeline, approvals, site updates, connectors and the executive summary.',
    color: '#e7b45b',
  },
  {
    id: 'director',
    label: 'Director',
    short: 'Director',
    blurb: 'Portfolio oversight across sales, construction progress, CRM connectors and executive KPIs.',
    color: '#d9a7e8',
  },
  {
    id: 'ceo',
    label: 'CEO',
    short: 'CEO',
    blurb: 'Full access including publishing approvals, executive KPIs and all sync activity.',
    color: '#f4c676',
  },
]

const ROLE_META: Record<TeamRole, RoleMeta> = Object.fromEntries(
  TEAM_ROLES.map((role) => [role.id, role]),
) as Record<TeamRole, RoleMeta>

export const ROLE_RANK: Record<TeamRole, number> = {
  sales: 1,
  floor: 1,
  hod: 2,
  director: 3,
  ceo: 4,
}

const CAPABILITIES: Record<TeamRole, Capability[]> = {
  sales: ['leads.edit', 'inventory.edit'],
  floor: ['inventory.edit', 'progress.edit'],
  hod: ['leads.edit', 'inventory.edit', 'progress.edit', 'connectors', 'executive', 'publish.approve'],
  director: ['leads.edit', 'inventory.edit', 'progress.edit', 'connectors', 'executive', 'publish.approve'],
  ceo: ['leads.edit', 'inventory.edit', 'progress.edit', 'connectors', 'executive', 'publish.approve'],
}

export function isTeamRole(value: unknown): value is TeamRole {
  return typeof value === 'string' && value in ROLE_META
}

export function roleMeta(role: string): RoleMeta {
  return isTeamRole(role) ? ROLE_META[role] : ROLE_META.sales
}

export function roleCan(role: TeamRole, capability: Capability): boolean {
  return CAPABILITIES[role]?.includes(capability) ?? false
}

/** Roles that can see everything in Nexora's permission tiers. */
export function roleClearance(role: TeamRole | 'public'): 'public' | 'team' | 'executive' {
  if (role === 'public') return 'public'
  return ROLE_RANK[role] >= 3 ? 'executive' : 'team'
}
