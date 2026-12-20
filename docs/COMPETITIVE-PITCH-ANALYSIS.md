# Serene Heights — competitive pitch & market analysis

> Working sales narrative for the interactive 3D sales gallery, and how it compares with what Lahore developers and marketing agencies put in front of buyers today.

---

## 1. The opportunity

Gulberg Main Boulevard is Lahore's most liquid commercial and residential corridor. Buyers there are informed, compare several projects, and make decisions on the basis of *trust in the numbers*: what exactly is being delivered, on which floor, at what area, when.

Most developer websites still present **renders and a brochure PDF**. The gap is a tool that lets a buyer stand in the future building, pick a specific unit, and see its real area and what's around it — and gives the sales team one place to record, track and publish truth.

## 2. What we show (demo assets)

| Asset | What it proves |
| --- | --- |
| **True-to-scale 3D tower** built from the 15-sheet sanctioned drawing set (94′ × 256′, 24 levels, 146 units) | We can model the actual sanctioned building, not a marketing guess |
| **Real Gulberg around the plot** — 380 OSM footprints, Main Boulevard → Liberty → Kalma Chowk, 11 named landmark towers with labels | Buyers orient themselves by landmarks; the context makes distance intuitive |
| **2D sanctioned plan view** — black-and-white per-level sheets with clickable per-unit hotspots (area, dimensions, availability) | Gives the “shop square feet” detail a buyer asks for, in 3D and on the drawing |
| **Unit-level data** — code, type, area, dimensions as printed on the drawing, floor, indicative price basis | Every number is traceable to a sheet; nothing is invented silently |
| **Client view vs Team workspace** — hidden statuses read “Status on request” publicly; roles Sales → Floor → HOD → Director → CEO; publishing a hidden status needs HOD+ approval | Governance is built into the sales process, not bolted on |
| **Lead capture + CRM workspace** — stage pipeline, sync log, release-ready connector abstraction | Enquiries become a pipeline, not an inbox |
| **Admin & settings** — feature switches, branding, accent, Nexora endpoint, camera sources, export `tenant.json` | A sales head can run the show without a developer; another project can reuse the build |
| **Live-site layer** — construction progress timeline per level, camera slots | The site feels alive; progress is shown honestly |
| **Ask Nexora** — evidence-first assistant on the project knowledge pack | Answers only from official facts; bridged to the client's Nexora Intelligence |
| **GitHub Pages auto-deploy** — every push rebuilds and publishes | Zero hosting cost; every viewer gets the new version |

## 3. Competitive landscape (typical for Lahore)

| Competitor pattern | What it does well | Where it falls short |
| --- | --- | --- |
| **Developer brochure site** (render hero + contact form) | Looks glossy, cheap to make | No unit-level truth; buyers still call to ask areas and availability |
| **Zameen / OLX listing** | Distribution, search | Template listing; no plan interaction, no project story |
| **Agency “interactive” microsite** (video, hot-spots on renders) | Visual wow | Static renders, fake perspective; 3D rarely matches sanctioned drawings; no team workflow or governance |
| **Generic 3D configurators** | Nice tech | Built for cars/furniture; can't do floor/unit inventory, 2D sanctioned sheets, roles, CRM |
| **WhatsApp-only sales** | Direct, personal | No traceable inventory; availability claims drift; managers lack visibility |
| **Architect PDF sets** | Accurate | Unreadable to buyers; not interactive; never live |

## 4. Where this build wins

1. **Truth from the sanctioned drawings.** Most competitors approximate. Here the tower's footprint, levels, unit codes, areas and dimensions come from the drawing set; conflicts (catalogue 21 levels vs drawings 24) are disclosed side-by-side, not hidden.
2. **Real neighbourhood.** Buyer orientation by real landmarks (Pace, Hafeez Centre, Askari, Liberty) rather than generic city blocks — and it is properly attributed (OSM ODbL).
3. **Two views of every unit.** 3D for feeling, 2D black-and-white for the actual square footage — exactly what a shop buyer wants before signing.
4. **Governance by role.** Internal statuses, buyer holds and notes stay internal; publishing is approved. This is a sales-operations product, not just a website.
5. **Owner-controllable.** Feature switches, branding, endpoint and camera sources in one Admin panel; exported config makes it permanent. No developer ticket to turn a feature on/off.
6. **Reusable across projects.** Plug-and-play tenant config (`tenant.json`, `?tenant=<id>`) turns project #1 into a subscription-ready template.
7. **Near-zero running cost.** Static hosting on GitHub Pages; no server to maintain until a real CRM is connected.
8. **Honest about what's provisional.** “Demo inventory”, “Status on request”, indicative pricing — trust with buyers and with the developer.

## 5. Who pays, and for what

| Buyer | Pain | Offer |
| --- | --- | --- |
| **Developer / project owner** | Sales team gives inconsistent availability and prices; buyers can't visualise; brochure looks like everyone else's | One gallery URL for all marketing; team workspace as the single source of availability; admin control |
| **Sales head / agency** | Leads scattered across WhatsApp; no visibility on team follow-up | Lead capture → pipeline → CRM sync (once connected); roles and approval |
| **Marketing agency** | Every client microsite is a bespoke build | White-label template: new `tenant.json`, new drawings, done |

Suggested commercial framing (to be finalised with the user):
- One-off build + annual licence per project; or monthly subscription incl. hosting, updates and support.
- Add-on: CRM / WhatsApp relay setup; data entry from developer inventory sheet; extra city context bake.

## 6. Objection handling

| Objection | Answer |
| --- | --- |
| “We already have a website.” | This sits beside it: the website tells the story; the gallery closes unit-level questions and feeds the sales team. |
| “Are these real prices/availability?” | No — and the app says so. Figures are indicative until the developer issues a price and status list; areas and dimensions come from the sanctioned drawings. |
| “Our team won't use another tool.” | Team view is the same app, one PIN; their existing CRM stays, it just receives leads (pilot). |
| “Is it accurate 3D?” | It is built from the sanctioned drawing set (turn-area options for a photoreal render exist); the surroundings are real OSM context with attribution. |
| “What does it cost to run?” | Static hosting is free on GitHub Pages; the only running cost appears when a real CRM/stream is connected. |
| “Data privacy?” | Nothing leaves the browser today; with a real CRM we add a server-side relay so credentials never ship to the browser. |

## 7. Demo script (10 minutes)

1. **Open on the tower** — orbit; point out the real Gulberg skyline and landmark labels (Askari, Pace, Hafeez Centre, Liberty).
2. **Click a residence level** — card shows the sanctioned units; right rail shows the compact 2D sheet.
3. **Switch to 2D plan** — the black-and-white sanctioned sheet; click a hotspot → area, dimensions on the drawing (“43′-0″ × 28′-3″”), indicative price.
4. **Team → PIN 2468** — change a status; switch to Client view → “Status on request”; try publishing as Sales → approval request → switch to HOD/Director → approve.
5. **Enquire** — submit a lead; open **Workspace** → lead appears; move stage → sync log.
6. **Admin** — flip Nexora off/on; show branding accent; open **Export tenant.json**; explain “commit → everyone sees it”.
7. **Ask Nexora** — ask an area/availability question; show it answers from the knowledge pack, not invented.
8. **Close** — one URL, zero hosting cost, owner-controlled, reusable for the next project.

## 8. What to fix before a paid pitch

- Replace indicative prices with the developer's real price list (or explicitly sell “on request” mode).
- Connect the first real CRM target (or WhatsApp) via a relay.
- Live camera streams or clearly labelled “demo feed” on client-facing pages.
- Confirm permission for renders/logo; keep the official-vs-demo disclosure visible.
- Add real logins for team roles (PIN is a demo gate only).
