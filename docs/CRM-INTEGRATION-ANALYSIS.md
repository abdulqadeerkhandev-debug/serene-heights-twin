# CRM integration analysis

> Status: **front-end / demo only.** No CRM account, API key or webhook URL has been supplied yet, so the gallery captures leads and simulates a sync. This document explains what is already built, what a real integration needs, and the choices to make when the developer or agency provides credentials.

## What the gallery already does

| Capability | Where | Backed by |
| --- | --- | --- |
| Lead capture (name, phone, email, interest, unit/level, budget, message) | `LeadModal.tsx` (opens from **Enquire**, unit cards, plan footer, project pages) | `leads` in the Zustand store, persisted in `serene-heights-demo-v1` |
| Lead assignment & stage pipeline (New → Contacted → Visit booked → Negotiation → Closed) | `CrmModal.tsx` → **Workspace** | `leads[].status`, `leads[].owner` |
| Connector abstraction | `src/data/crm.ts`, `src/lib/` helpers | `CONNECTORS` list, `syncLog` |
| Sync runs (manual “Sync now”) | `CrmModal.tsx` | Simulated request → appended `syncLog` rows, stage + connector stats |
| Source tracking | `Lead.source` | `3D gallery`, `unit card`, `plan view`, `project page` |
| Role-gated editing | `roleCan(role, 'leads.edit' / 'connectors')` | `src/data/roles.ts` |
| Nexora bridge | `src/lib/nexora.ts` | `lead.created` event (POST if endpoint configured) |

The connector list is a realistic menu (Zameen / OLX, WhatsApp Business, HubSpot, Zoho, Salesforce, Google Sheets) — selecting one changes the labels and default target, but **no network call leaves the browser**.

## What a real integration needs

A CRM integration has two directions:

**Outbound (gallery → CRM)** — when a lead is created or a stage changes, push it to the CRM.

**Inbound (CRM → gallery)** — statuses, owners, notes changed in the CRM flow back. Without this the gallery's copy drifts.

### Data model a CRM must accept

| Gallery field | Example | Notes |
| --- | --- | --- |
| `id` | `lead-1729…` | Local id; CRM returns its own on create |
| `name`, `phone`, `email` | | Phone is the primary identity in Pakistan; normalise to E.164 (`+92…`) |
| `interest` | `residence`, `shop`, `parking`, `investment` | Map to CRM lead source / product |
| `floorId`, `unitId` | `l21`, `l21-2003` | Unit codes come from `src/data/plans.ts` |
| `budgetPkr` | 5.8 crore | Optional |
| `message` | Free text | Include page/URL context |
| `source` | `3D gallery · unit card` | UTM / channel attribution |
| `owner` | `Sales 1` | Gallery stage owner ≠ CRM owner until mapped |
| `status` | `new` | Map to CRM pipeline stage |
| `createdAt` | ISO 8601 | |

### Common endpoint shapes to support

1. **REST + API key** (HubSpot, Zoho, Salesforce): server-side `POST /contacts` or `/leads`.
2. **Webhook / Zapier / Make**: `POST` JSON to a per-client webhook URL — the simplest option for a first go-live.
3. **Google Sheets** (Apps Script web app): a very common, low-cost choice for Pakistani sales teams.
4. **WhatsApp Business Cloud API**: notification to the sales number; also the channel most leads expect.

### Security

A browser-only app **cannot hold a CRM API key**. A real sync always needs a small server-side hop — one serverless function is enough:

```
Browser ──POST /api/leads──▶ Serverless fn (Vercel/Cloudflare/Apps Script)
                                │  holds the CRM key
                                ├─▶ CRM API / webhook
                                └─▶ returns { crmId }
```

Options, cheapest first:

| Option | Effort | Good for |
| --- | --- | --- |
| Webhook relay (Zapier / Make / n8n / Cloudflare Worker) | Low | First pilot with one client |
| Google Apps Script → Google Sheet + email | Very low | Clients already living in Sheets |
| Serverless function (Vercel) → CRM API | Medium | Proper HubSpot/Zoho/Salesforce integration |
| Direct Graph/WS API from a small Node service | Medium | WhatsApp notifications |

None of this changes the UI: the app already has one place where the sync happens, so the simulated call is replaced by a `fetch` to the relay, and `syncLog` records the real response.

## Recommended rollout

1. **Now** — keep the demo connector; capture leads in-browser for the pitch.
2. **Pilot** — client supplies the target (Sheet, WhatsApp number, or CRM sandbox). Add one relay endpoint; the gallery posts `lead.created` to it. Inbound not needed yet.
3. **Live** — two-way sync: pull stage/owner changes on load, push updates. Decide who wins conflicts (recommend: CRM wins for stage after creation; gallery owns nothing once pushed).
4. **Scale** — move inventory and leads to a small database so figures are shared between devices/offices; add real login per role.

## Questions for the client

1. Which CRM / where do leads land today (Sheet, WhatsApp, CRM)?
2. Who owns the CRM API credentials, and can they create a sandbox?
3. Preferred notification: WhatsApp, email, SMS?
4. Lead definition: should an “Enquire” click create a lead, or only a submitted form? (Currently only submitted forms count.)
5. Retention/consent wording for personal data.

## Data is demo until then

The UI labels leads and sync as demo (the Workspace header notes the connector is a demo connector; `dataOwnershipNote` says nothing leaves this browser). Do not present the sync log as real CRM activity in front of a client until step 2 is live.
