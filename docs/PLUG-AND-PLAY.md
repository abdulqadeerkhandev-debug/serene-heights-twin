# Plug-and-play / white-label kit

The same build can present a **different project or a different client** without touching component code. Everything brand- and feature-specific comes from one JSON file.

```
public/tenant.json                    ← the deployed site's config
public/tenants/<id>.json              ← optional extra configs, opened with ?tenant=<id>
src/lib/tenant.ts                     ← schema, defaults, loading, overrides
```

## What the tenant file controls

```jsonc
{
  "id": "serene-heights",              // project id (also sent to Nexora events)
  "brandName": "Serene Heights",
  "productName": "3D Sales Gallery",
  "location": "Gulberg · Lahore",
  "pageTitle": "Serene Heights Lahore · 3D Sales Gallery",
  "accent": "#e3bd79",                 // gold CTAs / highlights (any #rrggbb)
  "logo": "/assets/brand/logo-white.png",
  "features": {                        // feature flags (see below)
    "crm": true, "inventory": true, "cameras": true, "nexora": true, "leads": true,
    "xray": true, "drive": true, "media": true, "tvc": true
  },
  "crm": { "defaultConnector": "zameen", "label": "Demo connector" },
  "nexora": { "url": "", "enabled": true },
  "cameras": [
    { "id": "cam-boulevard", "name": "Boulevard & entrance",
      "floorId": "l01", "kind": "demo", "note": "Facing Main Boulevard." }
  ],
  "demoMode": true,
  "dataOwnershipNote": "Demo data only — stored in this browser; no live CRM or stream yet."
}
```

| Field | Notes |
| --- | --- |
| `accent` | Drives `--gold`, `--gold-strong`, `--gold-soft`; invalid values fall back to the default gold. |
| `logo` | Absolute URL, `data:` URI, or a path served from `public/`. |
| `features` | `crm`, `inventory`, `cameras`, `nexora`, `leads`, `xray`, `drive`, `media`, `tvc` (all default `true`). Each maps to a UI surface; off hides it cleanly. |
| `cameras[].kind` | `demo` · `hls` · `mp4` · `iframe` · `image`; paste stream URL in `url`. |
| `nexora.url` | Empty = built-in demo answers. |

## Run a second project from the same build

1. Add `public/tenants/<id>.json` (copy `sample-residence.json` as a template).
2. Open the site with `?tenant=<id>`, e.g. `/serene-heights-twin/?tenant=sample-residence`.
3. The app loads defaults → `tenant.json` → `tenants/<id>.json`. Branding, features, cameras and accent switch; building/inventory data stays the demo pack until you replace `src/data/` (see below).

`public/tenants/sample-residence.json` ("Azure Heights, Clifton · Karachi") is a working example.

## Changing building data (for a different project)

Geometry and inventory are code, not JSON — they are deliberately typed and drawn from sanctioned sheets. To rebrand a *different* building:

| File | What to change |
| --- | --- |
| `src/data/project.ts` | `PROJECT`, `FLOORS`, `INITIAL_UNITS`, `ZONES`, `SPACES`, `PAYMENT_PLANS`, `DATA_SOURCES` |
| `src/data/plans.ts` | level list, unit codes/areas/dimensions/`px`/`py` hotspots, sheet paths |
| `src/three/Tower.tsx` | `TOWER_WIDTH`, `TOWER_DEPTH`, bay layout |
| `public/assets/plans/` | sanctioned plan PNGs per level |
| `src/data/gulbergMap.ts` | real-world context (bake the new city's footprints from OSM) |

For Serene Heights these already match the supplied 15-sheet sanctioned drawing set (24 levels, 146 units). See `GULBERG-CONTEXT.md` for how the surroundings are built.

## Settings, three levels of permanence

| Level | How | Scope |
| --- | --- | --- |
| Session | `?nexora=`, `?tenant=` query params | that visit |
| This browser | **Admin** panel (Team mode) | that visitor, persisted in `serene-heights-tenant-v1` |
| Everyone | commit `tenant.json` (Admin → Export, or by hand) + push | all viewers, on redeploy |

Precedence: defaults → deployed `tenant.json` → browser overrides. The Admin export writes the **effective** config, so exporting then committing captures exactly what you see.

## Client-facing checklist

- [ ] Set `brandName`, `productName`, `pageTitle`, `location`, `accent`, `logo`.
- [ ] Turn off any feature the client hasn't bought (e.g. `nexora: false`).
- [ ] Replace `public/assets/brand/` logo and `public/assets/plans/` sheets.
- [ ] Set `crm.defaultConnector` and, when live, the CRM API config.
- [ ] Set real camera URLs (needs an HLS player dependency for `hls`).
- [ ] Confirm the `dataOwnershipNote` wording with the client.
- [ ] Set Pages/repo names; deploy; hard-refresh to verify.
