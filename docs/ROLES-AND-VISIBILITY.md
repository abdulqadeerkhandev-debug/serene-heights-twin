# Roles & data visibility

The gallery is shared by the public and the sales team. The same URL shows **Client view** by default; entering the team PIN opens the workspace. Every team member then sees one of five roles, and the role decides what can be changed and what can be published.

## Roles

| Role | Key | Clearance | Can change inventory status | Can approve publishing a hidden unit | Can edit site/progress/cameras | Can open Admin & settings |
| --- | --- | --- | --- | --- | --- | --- |
| Sales Executive | `sales` | team | ✅ | ❌ (raises a request) | ❌ | ❌ |
| Floor In-charge | `floor` | team | ✅ | ❌ (raises a request) | ✅ | ❌ |
| HOD · Sales | `hod` | team | ✅ | ✅ | ✅ | ✅ |
| Director | `director` | executive | ✅ | ✅ | ✅ | ✅ |
| CEO | `ceo` | executive | ✅ | ✅ | ✅ | ✅ |

Clients / the public are not a role in the workspace — they are **Client view**, with clearance `public`. In Client view the app hides internal columns, buyer/hold names, internal notes, unpublished statuses, the CRM workspace and the Admin panel.

`src/data/roles.ts` holds the single source of truth: `TEAM_ROLES`, `roleMeta()`, `roleCan(role, capability)` and `roleClearance(role)`.

Capabilities used by the UI:

- `leads.edit` — record and move leads in the CRM workspace (Sales and above).
- `inventory.edit` — edit unit status, visibility, buyer/hold, note.
- `progress.edit` — post construction-progress updates and edit camera sources.
- `connectors` — change CRM connector / run sync.
- `executive` — executive-only views.
- `publish.approve` — HOD, Director and CEO only.

## Switching role (demo)

The Role switcher lives in the **Team workspace** header (the `Workspace` chip). Because there are no real accounts yet, the role can be switched freely for a demo — the app shows the current role in the top bar and the scope of what it is allowed to do.

When real accounts are added, the role should come from the login session instead of this switcher; the capability checks are already centralised, so only the source of `role` needs to change.

## Public vs. internal fields

Each unit has `publicVisible`. What the public sees depends on it:

| Field | Client view (`publicVisible: true`) | Client view (`publicVisible: false`) | Team view |
| --- | --- | --- | --- |
| Status | Real status | **“Status on request”** | Real status |
| Price | Indicative price | Indicative price | Indicative price + basis |
| Buyer / hold | Hidden | Hidden | Shown (Demo) |
| Internal note | Hidden | Hidden | Shown |

1. In Team mode, open **Inventory**, find the unit and toggle **Public visibility** off.
2. Switch to **Client view** — the unit now reads “Status on request” everywhere (list, plan hotspots, detail card).
3. Return to Team mode and toggle it back on to publish.

## Publishing a hidden status (approval)

Lower roles cannot make a hidden unit public on their own. When a role **without** `publish.approve` (Sales Executive, Floor In-charge) tries to set a hidden unit's public visibility to on, the app records a **pending approval request** instead of publishing. The Inventory workspace shows the pending request; HOD, Director or CEO approves or rejects it. Only then does the status become public for clients.

Seed example: unit `l20-1904` starts with `publicVisible: false` and an internal note that its publishing is awaiting Director approval.

## What the public never sees

- Buyer / hold names and internal notes.
- The real status of any unit marked hidden (“On request” is shown instead).
- Inventory, CRM workspace, Admin, progress-edit controls, camera sources.
- Internal-only project data flagged in `DATA_SOURCES` / notices.

The UI marks provisional data explicitly: **“Demo inventory”**, **“Status: demo”**, **“Schematic only”** chips and the “Drawing reproduced from the supplied sanctioned plan set… availability and prices are demo data” note.
