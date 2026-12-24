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

## How a question is routed (local mode)

With no Nexora URL set, `askNexora()` resolves a question in a fixed order so a keyword match can never quietly answer the wrong thing:

1. **LG / Lower Ground** — asked by name (`LG`, `lower ground`, `basement`, `B1`). Answered plainly: LG is not on the 24-sheet drawing set, it appears only in the June 2026 catalogue (21-storey programme), it is excluded from every count and board, and no LG floor plan has been issued. A commercial question such as *"how many shops on LG"* adds a notice and offers the **drawn** shop stock (L01–L07) instead — it never counts LG.
2. **A level named by code or clear name** — `L12`, `level 24`, `floor 4`, `roof`, `ground floor`, or the parking decks as a group.
   - A shop level answers with its shop count, a residence level with its residence count; **team clearance** also shows reserved/sold.
   - The roof (L24) and the parking decks (L09–L13) answer that they carry no saleable stock. L08 and L14–L17 answer as open halls whose use is unconfirmed.
   - Asking the wrong zone for a level (*"how many shops on L20"*) says so and lists the levels that do hold that zone — it does not return another zone's totals.
   - A level code outside L01–L24 answers that it is not in the sanctioned set.
   - A stock question about a real level carries a **Show me on the tower** scene action for that level only (`floorIds`).
3. **Zone availability** — *"how many shops are left"*, *"residences available"* — answered by `describeZone()` with the public/team visibility rule, plus a scene reveal.
4. **Knowledge-pack search** (`searchKnowledge`) — the remaining questions. Tokens keep short terms such as `LG` and `L.G.`; matches are **whole-word** (so `located` no longer matches inside “allocated”) with a plural suffix; a small synonym table maps *located / location / address*, *cost / rate / price*, *delivery / handover / completion* and *pending / outstanding* so ordinary phrasings reach the section that holds the answer.

### Answer assembly

A long section is no longer cut at a fixed character count. `assembleAnswer()` ranks the section's paragraphs by query-term overlap and copies **whole lines** (one bullet per line for tables of levels) until a 1000-character budget is reached. When material is left out the answer ends with *"Ask about one level or one topic for the rest — the cited section has the detail."* rather than an ellipsis mid-sentence.

### Sections the pack carries

| Section | Access |
| --- | --- |
| Project facts, sanctioned level status, public availability, shops by floor | public |
| Parking and vehicle access (drawings vs the catalogue’s five-floor claim) | public |
| Services, amenities and facilities (website + catalogue, marked as planned) | public |
| Delivery timeline and milestones (48 vs 36 months, flagged as unreconciled) | public |
| Payment plans (indicative), investment claims (marketing) | public |
| Indicative price guidance, open questions for the developer | public |
| Full inventory, internal shop/residence counts, all progress updates | team |
| Lead register, CRM sync activity | ceo |

Amenities and investment points are reproduced **as the developer's marketing copy**, with the source stated in the answer; the drawings do not schedule every facility. A question the pack has no section for (e.g. a mosque) still returns the honest *"I could not find that"* reply.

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
