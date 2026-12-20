# Nexora Intelligence integration

**Nexora Intelligence** is the user's AI product. In the gallery it appears as the **Ask Nexora** chip in the top bar: an evidence-first assistant that answers questions about Serene Heights from the project knowledge pack, and can hand structured events (a lead, a unit enquiry, a published status) back to whichever Nexora instance is configured.

This prototype runs fully front-end: the bridge works against a **local knowledge pack and canned answers**. Point it at a real Nexora deployment and the same UI calls that instance instead.

## What exists in the app

| Piece | Location |
| --- | --- |
| Chat modal (open/close, roles, clearance) | `src/components/NexoraModal.tsx` |
| Knowledge pack, answer engine, bridge calls | `src/lib/nexora.ts` |
| Feature flag + endpoint | `public/tenant.json` → `features.nexora`, `nexora.url`, `nexora.enabled` |
| Admin controls | **Admin → Nexora Intelligence** (`AdminModal.tsx`) |
| Role clearance | `roleClearance()` in `src/data/roles.ts` |

## Configure the endpoint

Three ways, in increasing permanence:

1. **Query parameter** (one session): open the gallery with `?nexora=https://your-instance.example.com`. The URL is kept for the session (`sessionStorage` key `serene-nexora-url`).
2. **Admin panel** (this browser): Team mode → **Admin → Nexora Intelligence → Instance URL → Apply**. Stored with the other overrides in `serene-heights-tenant-v1`.
3. **Committed config** (everyone): set `nexora.url` in `public/tenant.json` (or export from Admin and commit). Pushed config redeploys the site.

Leaving the URL blank keeps the built-in demo answers.

## The event bridge

`src/lib/nexora.ts` exposes the bridge used by the rest of the app. When an endpoint is configured, events are POSTed to it; with no endpoint they are logged locally and reflected in the UI so a demo still shows the flow.

Events sent:

| Event | When | Payload |
| --- | --- | --- |
| `lead.created` | visitor/enquiry submitted from the gallery or a unit | project, unit id, name, contact, source |
| `unit.enquiry` | “Enquire about …” clicked for a specific unit or level | floor id, unit id, area, indicative price |
| `inventory.changed` | team edits status / visibility | unit id, previous → new status, actor role |
| `progress.published` | construction-progress update posted | level, percent, note, actor role |

The payload always includes `tenant` (the project id) so a multi-tenant Nexora can route by project.

## Roles and clearance

Nexora answers differently by clearance:

- **Public / client view** — answers about the project, amenities, location, public inventory only. No buyer names, no internal notes, no hidden statuses.
- **Team** — may include team-scoped context.
- **Executive** — full internal context.

The modal shows the current clearance in its header (`roleMeta(role).label · clearance`).

## Recommended next steps with the user's Nexora repo

The canonical Nexora code lives in the separate `nexora-intelligence` repository (and the local `nexora/` folder, which this project must not modify). To connect for real:

1. Deploy Nexora and note its base URL.
2. Confirm the endpoint(s) and payload schema it expects for the four events above — adjust the `postToNexora`/bridge functions in `src/lib/nexora.ts` to match.
3. Set the URL via Admin or `tenant.json`.
4. Test the four events from Team mode and confirm they land in Nexora.
5. For a same-origin deployment, no CORS work is needed; for cross-origin, allow the gallery's origin on the Nexora side.

## Switched off

If `features.nexora` is off, or `nexora.enabled` is false, or the endpoint fails health-check, the Ask Nexora chip is hidden/disabled and the rest of the gallery is unaffected. Toggle it any time from **Admin → Feature switches**.
