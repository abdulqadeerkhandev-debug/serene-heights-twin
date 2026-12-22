# Admin & settings

The **Admin** panel is the control room for the gallery itself. It lives in the top bar in **Team mode** and is available to HOD, Director and CEO (roles with `publish.approve`); lower roles can open it to see the settings but cannot change them.

> Changes made here apply **to this browser immediately**. To make them permanent for every viewer, use **Export `tenant.json`** in the panel and commit the file to `public/tenant.json` — the push redeploys the site.

## Sections

### Feature switches

| Switch | Turns off |
| --- | --- |
| **Nexora Intelligence** | the “Ask Nexora” chip, knowledge-pack answers and the event bridge |
| **Site cameras & progress** | the camera feeds and the public construction timeline |
| **CRM & leads workspace** | the Team workspace (leads, CRM sync, connector status) |
| **Inventory workspace** | the Inventory table and status edits |
| **Enquiry button** | the visitor “Enquire” call to action |
| **X-ray & stock board** | the X-ray cycle and the “which floor has how many left” board |
| **Drive mode** | the keyboard car walkthrough and the switchback ramp up into the decks |
| **Project media** | client video and images on the project pages |
| **TVC tour** | the launch-film stage view, its toolbar button and its poster |

Every switch is read live: turning Nexora off removes the chip from the header for this browser at once, and the exported config records the new value. TVC tour off removes the `TVC tour` button and falls back to the 3D tower if the tour was open. Only HOD, Director and CEO can flip switches; lower roles see the values.

### Branding

Brand name, product name, browser title, accent colour (`#rrggbb`, also drives the gold CTAs and highlights) and the data-ownership / demo note shown to visitors. **Apply branding** re-themes the header, page title and accent everywhere.

### Nexora Intelligence

- **Instance URL** — point the bridge at the user's own Nexora Intelligence deployment (e.g. a Vercel URL). Leave blank to use the built-in demo answers. Also accepted as a one-time `?nexora=<url>` query parameter.
- Shows the live **Nexora endpoint**, **feature flag** and **Nexora enabled** state as chips.

### Site cameras

Four camera slots (`cam-boulevard`, `cam-podium`, `cam-tower`, `cam-roof`), each mapped to a level. Kind can be `demo`, `hls`, `mp4`, `iframe` or `image`; paste the stream URL into the field. `demo` keeps the simulated feed. Real HLS/DASH playback needs an `hls.js`-style player dependency, which is not bundled in this prototype.

### Export `tenant.json`

Shows the **effective** config (deployed `tenant.json` + this browser's overrides) as ready-to-commit JSON. Buttons: **Copy** and **Download**. Committing the downloaded file over `public/tenant.json` makes the settings permanent for everyone. **Reset local overrides** discards this browser's changes and falls back to the deployed config.

## How overrides work

```
defaults  →  public/tenant.json (deployed)  →  this browser's overrides
```

- Overrides are stored in `localStorage` under `serene-heights-tenant-v1`.
- Precedence is enforced in `rebuildTenant()` in `src/lib/tenant.ts`; deployed config is applied **before** overrides, so a switch is never silently undone.
- Components read the live config through the `useTenant()` hook (`useSyncExternalStore`), so header chips, the Admin panel and content update the moment a setting changes.

## Permanent configuration (the plug-and-play path)

Two equivalent ways to set a site up permanently:

1. **Admin → Export `tenant.json` → commit** (no code editing), or
2. Edit `public/tenant.json` by hand and push.

Both end at the same file. See `PLUG-AND-PLAY.md` for the full field reference and how to run a second project from the same build with `?tenant=<id>`.
