import { useEffect, useMemo, useState } from 'react'
import { Check, Database, Eye, EyeOff, RotateCcw, X } from 'lucide-react'
import {
  FLOORS,
  STATUS_META,
  ZONES,
  type Unit,
  type UnitStatus,
} from '../data/project'
import { formatArea, formatPkr, useProjectStore } from '../store/useProjectStore'
import { roleCan, roleMeta } from '../data/roles'

type StatusFilter = 'all' | UnitStatus

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'available', label: 'Available' },
  { id: 'reserved', label: 'Reserved' },
  { id: 'sold', label: 'Sold' },
]

export function InventoryModal() {
  const units = useProjectStore((state) => state.units)
  const closeInventory = useProjectStore((state) => state.closeInventory)
  const setStatus = useProjectStore((state) => state.setStatus)
  const togglePublicVisible = useProjectStore((state) => state.togglePublicVisible)
  const approvePublish = useProjectStore((state) => state.approvePublish)
  const rejectPublish = useProjectStore((state) => state.rejectPublish)
  const role = useProjectStore((state) => state.role)
  const canApprove = roleCan(role, 'publish.approve')
  const resetDemo = useProjectStore((state) => state.resetDemo)
  const selectFloor = useProjectStore((state) => state.selectFloor)
  const selectUnit = useProjectStore((state) => state.selectUnit)
  const [filter, setFilter] = useState<StatusFilter>('all')
  const [zoneFilter, setZoneFilter] = useState<'all' | 'shop' | 'residence'>('all')
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeInventory()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeInventory])

  const allUnits = useMemo(() => {
    const floorOrder = new Map(FLOORS.map((floor, index) => [floor.id, index]))
    return Object.values(units).sort((a, b) => {
      const floorDiff = (floorOrder.get(b.floorId) ?? 0) - (floorOrder.get(a.floorId) ?? 0)
      if (floorDiff !== 0) return floorDiff
      return a.code.localeCompare(b.code)
    })
  }, [units])

  const totals = useMemo(() => {
    const list = Object.values(units)
    return {
      total: list.length,
      available: list.filter((unit) => unit.status === 'available').length,
      reserved: list.filter((unit) => unit.status === 'reserved').length,
      sold: list.filter((unit) => unit.status === 'sold').length,
      hidden: list.filter((unit) => !unit.publicVisible).length,
      pending: list.filter((unit) => !unit.publicVisible && unit.publishRequestedAt).length,
    }
  }, [units])

  const visibleUnits = useMemo(() => {
    const term = query.trim().toLowerCase()
    return allUnits.filter((unit) => {
      if (filter !== 'all' && unit.status !== filter) return false
      if (zoneFilter !== 'all') {
        const zoneOfUnit = FLOORS.find((floor) => floor.id === unit.floorId)?.zone
        if (zoneOfUnit !== zoneFilter) return false
      }
      if (!term) return true
      return [unit.code, unit.floorLabel, unit.type, unit.buyer ?? ''].some((value) =>
        value.toLowerCase().includes(term),
      )
    })
  }, [allUnits, filter, zoneFilter, query])

  const viewUnit = (unit: Unit) => {
    selectFloor(unit.floorId)
    selectUnit(unit.id)
    closeInventory()
  }

  return (
    <div
      className="modal-backdrop inventory-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && closeInventory()}
    >
      <section className="inventory-card" role="dialog" aria-modal="true" aria-labelledby="inventory-title">
        <header className="inventory-head">
          <div>
            <p className="eyebrow eyebrow--gold">
              <Database size={13} /> Team workspace
            </p>
            <h2 id="inventory-title">Inventory & availability</h2>
            <p className="inventory-sub">
              Change status, choose what the public can see, and jump straight to a unit on the 3D model.{' '}
              <strong>Acting as {roleMeta(role).label}</strong> —{' '}
              {canApprove
                ? 'you can publish hidden statuses directly.'
                : 'publishing a hidden status needs HOD, Director or CEO approval.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={closeInventory} aria-label="Close inventory">
            <X size={20} />
          </button>
        </header>

        <div className="inventory-stats">
          <div>
            <span>Total units</span>
            <strong>{totals.total}</strong>
          </div>
          <div>
            <span>Available</span>
            <strong style={{ color: STATUS_META.available.color }}>{totals.available}</strong>
          </div>
          <div>
            <span>Reserved</span>
            <strong style={{ color: STATUS_META.reserved.color }}>{totals.reserved}</strong>
          </div>
          <div>
            <span>Sold</span>
            <strong style={{ color: STATUS_META.sold.color }}>{totals.sold}</strong>
          </div>
          <div>
            <span>Hidden from public</span>
            <strong>{totals.hidden}</strong>
          </div>
        </div>

        <div className="inventory-toolbar">
          <div className="segmented segmented--filters" role="group" aria-label="Filter by status">
            {STATUS_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={filter === item.id ? 'is-active' : ''}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="segmented segmented--filters" role="group" aria-label="Filter by type">
            {(['all', 'shop', 'residence'] as const).map((zone) => (
              <button
                key={zone}
                type="button"
                className={zoneFilter === zone ? 'is-active' : ''}
                onClick={() => setZoneFilter(zone)}
              >
                {zone === 'all' ? 'All types' : ZONES[zone].label}
              </button>
            ))}
          </div>
          <input
            className="inventory-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search unit, floor, type or buyer…"
            aria-label="Search inventory"
          />
          <button type="button" className="btn btn--ghost btn--small" onClick={resetDemo}>
            <RotateCcw size={14} />
            Reset demo
          </button>
        </div>

        <div className="inventory-table-wrap">
          <table className="inventory-table">
            <thead>
              <tr>
                <th>Unit</th>
                <th>Floor</th>
                <th>Type</th>
                <th>Area</th>
                <th>Price</th>
                <th>Status</th>
                <th>Public</th>
                <th>Buyer / hold</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {visibleUnits.map((unit) => (
                <tr key={unit.id}>
                  <td>
                    <button type="button" className="unit-link" onClick={() => viewUnit(unit)}>
                      {unit.code}
                    </button>
                  </td>
                  <td>{unit.floorLabel}</td>
                  <td>{unit.type}</td>
                  <td>{formatArea(unit.areaSqft)}</td>
                  <td>{formatPkr(unit.pricePkr)}</td>
                  <td>
                    <select
                      className={`status-select status-select--${unit.status}`}
                      value={unit.status}
                      aria-label={`Status for unit ${unit.code}`}
                      onChange={(event) => setStatus(unit.id, event.target.value as UnitStatus)}
                    >
                      {(Object.keys(STATUS_META) as UnitStatus[]).map((status) => (
                        <option key={status} value={status}>
                          {STATUS_META[status].label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <div className="public-cell">
                      <button
                        type="button"
                        className={`public-toggle${unit.publicVisible ? ' is-public' : ''}${!unit.publicVisible && unit.publishRequestedAt ? ' is-pending' : ''}`}
                        onClick={() => togglePublicVisible(unit.id)}
                        aria-pressed={unit.publicVisible}
                        title={
                          unit.publicVisible
                            ? 'Visible to public — click to hide'
                            : unit.publishRequestedAt
                              ? `Publish requested by ${unit.publishRequestedBy ?? 'team'} — awaiting approval`
                              : canApprove
                                ? 'Hidden from public — click to publish'
                                : 'Hidden from public — click to request approval'
                        }
                      >
                        {unit.publicVisible ? (
                          <Eye size={15} />
                        ) : unit.publishRequestedAt ? (
                          <span className="pending-dot" aria-hidden="true" />
                        ) : (
                          <EyeOff size={15} />
                        )}
                        <span>
                          {unit.publicVisible ? 'Shown' : unit.publishRequestedAt ? 'Pending' : 'Hidden'}
                        </span>
                      </button>
                      {!unit.publicVisible && unit.publishRequestedAt && canApprove && (
                        <span className="publish-actions">
                          <button
                            type="button"
                            className="btn btn--gold btn--tiny approve-publish"
                            onClick={() => approvePublish(unit.id)}
                            title={`Approve publishing (requested by ${unit.publishRequestedBy ?? 'team'})`}
                          >
                            <Check size={12} /> Approve
                          </button>
                          <button
                            type="button"
                            className="btn btn--ghost btn--tiny decline-publish"
                            onClick={() => rejectPublish(unit.id)}
                            title="Decline publishing"
                          >
                            Decline
                          </button>
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="buyer-cell">{unit.buyer || <span className="muted">—</span>}</td>
                  <td>
                    <button type="button" className="row-view-btn" onClick={() => viewUnit(unit)}>
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {visibleUnits.length === 0 && (
                <tr>
                  <td colSpan={9} className="inventory-empty">
                    No units match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <footer className="inventory-foot">
          <span>
            <strong>{visibleUnits.length}</strong> of {allUnits.length} units shown
          </span>
          <span>Demo data only — connect a database and real user roles before launch.</span>
        </footer>
      </section>
    </div>
  )
}
