import { ArrowUpRight, Building2, Car, Home, Layers, Store, X } from 'lucide-react'
import { FLOORS, ZONES } from '../data/project'
import { availabilityHeadline, cheapestAvailable, floorAvailability, zoneAvailability } from '../lib/availability'
import { formatPkr, useProjectStore } from '../store/useProjectStore'

/**
 * Shop-stock board.
 *
 * The single read-out for "which floor has how many shops left". It appears
 * when Nexora answers a stock question (or the team opens it from the toolbar),
 * and it is the same arithmetic the 3D X-ray lights up, so the number in the
 * list always matches the lit bays on the tower.
 *
 * Each row focuses that level in the scene; the footer states the basis of the
 * count so nobody mistakes demo statuses for a developer inventory sheet.
 */

type StockZone = 'shop' | 'residence' | 'parking'

const ZONE_TABS: Array<{ zone: StockZone; label: string; icon: typeof Store }> = [
  { zone: 'shop', label: 'Shops', icon: Store },
  { zone: 'residence', label: 'Residences', icon: Home },
  { zone: 'parking', label: 'Parking', icon: Car },
]

export function AvailabilityBoard() {
  const reveal = useProjectStore((state) => state.reveal)
  const revealOpen = useProjectStore((state) => state.revealOpen)
  const availabilityOpen = useProjectStore((state) => state.availabilityOpen)
  const setRevealOpen = useProjectStore((state) => state.setRevealOpen)
  const closeAvailability = useProjectStore((state) => state.closeAvailability)
  const revealAvailability = useProjectStore((state) => state.revealAvailability)
  const units = useProjectStore((state) => state.units)
  const teamMode = useProjectStore((state) => state.teamMode)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const setXray = useProjectStore((state) => state.setXray)

  const open = Boolean(reveal) && (revealOpen || availabilityOpen)
  if (!open || !reveal) return null

  const zone = reveal.zone
  const totals = zoneAvailability(zone, units, teamMode)
  const rows = FLOORS.filter((floor) => floor.zone === zone)
    .slice()
    .reverse()
    .map((floor) => floorAvailability(floor, units, teamMode))
  const entry = cheapestAvailable(units, teamMode)
  const zoneLabel = zone === 'shop' ? 'shops' : zone === 'residence' ? 'residences' : 'parking'

  return (
    <section className="stock-board glass-panel" aria-label={`${ZONES[zone].label} availability by level`}>
      <header className="stock-board__head">
        <div>
          <p className="eyebrow eyebrow--gold">
            <Layers size={12} /> X-ray · availability by level
          </p>
          <h2>{reveal.label}</h2>
          <p className="stock-board__sub">{availabilityHeadline(zone, units, teamMode)}</p>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => {
            if (availabilityOpen) closeAvailability()
            else setRevealOpen(false)
          }}
          aria-label="Close availability board"
        >
          <X size={16} />
        </button>
      </header>

      <div className="stock-board__tabs" role="tablist" aria-label="Zone">
        {ZONE_TABS.map((tab) => {
          const Icon = tab.icon
          const activeTab = tab.zone === zone
          return (
            <button
              key={tab.zone}
              type="button"
              role="tab"
              aria-selected={activeTab}
              className={`stock-board__tab${activeTab ? ' is-active' : ''}`}
              onClick={() =>
                revealAvailability({
                  zone: tab.zone,
                  availableOnly: reveal.availableOnly,
                  label: `${tab.label} left · ${zoneAvailability(tab.zone, units, teamMode).available} of ${zoneAvailability(tab.zone, units, teamMode).total}`,
                })
              }
            >
              <Icon size={13} />
              {tab.label}
            </button>
          )
        })}
      </div>

      <div className="stock-board__body">
        {zone === 'parking' ? (
          <p className="stock-board__note">
            The ten parking decks (L08–L17) carry no saleable unit inventory on the sanctioned drawings — bays are
            allocated with a purchase. Drive the tower to visit every deck in 3D.
          </p>
        ) : (
          <ul className="stock-board__rows">
            {rows.map((row) => {
              const pct = row.total === 0 ? 0 : Math.round((row.available / row.total) * 100)
              const activeRow = selectedFloorId === row.floor.id
              return (
                <li key={row.floor.id}>
                  <button
                    type="button"
                    className={`stock-row${activeRow ? ' is-active' : ''}${row.available === 0 ? ' is-empty' : ''}`}
                    onClick={() => {
                      selectFloor(row.floor.id)
                      setXray(zone as 'shop' | 'residence' | 'parking')
                      setRevealOpen(true)
                    }}
                  >
                    <span className="stock-row__code">{row.floor.code}</span>
                    <span className="stock-row__name">{row.floor.name}</span>
                    <span className="stock-row__meter" aria-hidden="true">
                      <span style={{ width: `${Math.max(3, pct)}%` }} />
                    </span>
                    <span className="stock-row__count">
                      <strong>{row.available}</strong>
                      <em>of {row.total}</em>
                    </span>
                    <span className="stock-row__meta">
                      {teamMode ? (
                        <>
                          {row.reserved} reserved · {row.sold} sold
                        </>
                      ) : row.hidden > 0 ? (
                        <>{row.hidden} on request</>
                      ) : (
                        'all published'
                      )}
                    </span>
                    <ArrowUpRight size={13} className="stock-row__go" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <footer className="stock-board__foot">
        <div>
          <strong>
            {totals.available} of {totals.total} {zoneLabel} available
          </strong>
          <small>
            {teamMode
              ? 'Internal view — every drawn unit counted.'
              : 'Public view — only units cleared for publication are counted; others show “status on request”.'}
          </small>
        </div>
        <div className="stock-board__price">
          {entry ? (
            <>
              <small>Entry, indicative</small>
              <strong>{formatPkr(entry.pricePkr ?? 0)}</strong>
              <em>{entry.areaSqft.toLocaleString('en-US')} sq ft {zoneLabel.replace(/s$/, '')}</em>
            </>
          ) : (
            <>
              <small>Pricing</small>
              <strong>On request</strong>
            </>
          )}
        </div>
      </footer>
      <p className="stock-board__caveat">
        <Building2 size={12} /> Statuses are demo data except Level 01 (handed over). Confirm live stock and prices
        with the sales desk before quoting.
      </p>
    </section>
  )
}

/** Collapsed chip so the board can be reopened after closing it. */
export function StockChip() {
  const reveal = useProjectStore((state) => state.reveal)
  const revealOpen = useProjectStore((state) => state.revealOpen)
  const availabilityOpen = useProjectStore((state) => state.availabilityOpen)
  const setRevealOpen = useProjectStore((state) => state.setRevealOpen)
  const xray = useProjectStore((state) => state.xray)
  if (!reveal || revealOpen || availabilityOpen || xray === 'off') return null
  return (
    <button type="button" className="stock-chip" onClick={() => setRevealOpen(true)}>
      <Layers size={13} /> {reveal.label}
    </button>
  )
}
