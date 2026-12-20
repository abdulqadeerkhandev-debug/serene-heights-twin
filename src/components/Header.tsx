import { useState } from 'react'
import { BrainCircuit, Cloud, Database, Lock, Menu, MessageSquareText, Settings2, X } from 'lucide-react'
import { useProjectStore } from '../store/useProjectStore'
import { asset } from '../lib/assets'
import { useTenant } from '../lib/tenant'
import { roleMeta } from '../data/roles'

export type AppTab = 'explorer' | 'project' | 'amenities' | 'investment'

const TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'explorer', label: 'Explore 3D' },
  { id: 'project', label: 'Project' },
  { id: 'amenities', label: 'Amenities' },
  { id: 'investment', label: 'Investment' },
]

interface HeaderProps {
  activeTab: AppTab
  onTabChange: (tab: AppTab) => void
  onOpenNexora: () => void
}

export function Header({ activeTab, onTabChange, onOpenNexora }: HeaderProps) {
  const tenant = useTenant()
  const role = useProjectStore((state) => state.role)
  const teamMode = useProjectStore((state) => state.teamMode)
  const openPin = useProjectStore((state) => state.openPin)
  const lockTeam = useProjectStore((state) => state.lockTeam)
  const openInventory = useProjectStore((state) => state.openInventory)
  const openCrm = useProjectStore((state) => state.openCrm)
  const openLead = useProjectStore((state) => state.openLead)
  const openAdmin = useProjectStore((state) => state.openAdmin)
  const newLeadCount = useProjectStore(
    (state) => state.leads.filter((lead) => lead.status === 'new').length,
  )
  const [menuOpen, setMenuOpen] = useState(false)

  const logoSrc = /^(https?:|data:)/.test(tenant.logo) ? tenant.logo : asset(tenant.logo)
  const currentRole = roleMeta(role)

  const selectTab = (tab: AppTab) => {
    onTabChange(tab)
    setMenuOpen(false)
  }

  return (
    <header className="topbar">
      <button className="brand" type="button" onClick={() => selectTab('explorer')} aria-label={`${tenant.brandName} 3D explorer home`}>
        <img src={logoSrc} alt={tenant.brandName} className="brand-logo" />
        <span className="brand-divider" aria-hidden="true" />
        <span className="brand-product">
          <span>{tenant.productName}</span>
          <small>
            {tenant.id === 'serene-heights'
              ? tenant.location
              : `${tenant.brandName} · ${tenant.location}`}
          </small>
        </span>
      </button>

      <nav className={`mainnav${menuOpen ? ' is-open' : ''}`} aria-label="Primary navigation">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`navlink${activeTab === tab.id ? ' is-active' : ''}`}
            onClick={() => selectTab(tab.id)}
          >
            {tab.label}
            {tab.id === 'explorer' && <span className="nav-dot" aria-hidden="true" />}
          </button>
        ))}
      </nav>

      <div className="topbar-actions">
        {tenant.features.nexora && (
          <button
            type="button"
            className="nexora-chip"
            onClick={onOpenNexora}
            title="Ask Nexora — evidence-first answers from the project knowledge pack"
          >
            <BrainCircuit size={14} />
            <span>Ask Nexora</span>
          </button>
        )}
        {tenant.features.leads && (
          <button
            type="button"
            className="enquire-chip"
            onClick={() => openLead()}
            title="Register your interest — synced to the sales CRM"
          >
            <MessageSquareText size={14} />
            <span>Enquire</span>
          </button>
        )}
        {teamMode && tenant.features.inventory && (
          <button type="button" className="inventory-chip" onClick={openInventory}>
            <Database size={14} />
            <span>Inventory</span>
          </button>
        )}
        {teamMode && (
          <button
            type="button"
            className="admin-chip"
            onClick={openAdmin}
            title="Admin & settings — feature switches, branding, Nexora endpoint, cameras"
          >
            <Settings2 size={14} />
            <span>Admin</span>
          </button>
        )}
        {teamMode && (
          <button type="button" className="crm-chip" onClick={() => openCrm()}>
            <Cloud size={14} />
            <span>Workspace</span>
            <span className="role-pill" style={{ color: currentRole.color, borderColor: `${currentRole.color}55` }}>
              {currentRole.short}
            </span>
            {newLeadCount > 0 && <em className="chip-badge">{newLeadCount}</em>}
          </button>
        )}
        <div className="mode-switch" role="group" aria-label="Viewing mode">
          <button
            type="button"
            className={!teamMode ? 'is-active' : ''}
            onClick={() => {
              if (teamMode) lockTeam()
              if (activeTab !== 'explorer') onTabChange('explorer')
            }}
            title="Client / public view — shows only what the CEO approves for public display"
          >
            Client
          </button>
          <button
            type="button"
            className={teamMode ? 'is-active' : ''}
            onClick={() => {
              if (!teamMode) {
                openPin()
                if (activeTab !== 'explorer') onTabChange('explorer')
              }
            }}
            title="Team workspace — Sales, Floor In-charge, HOD, Director & CEO: leads, CRM sync, inventory, cameras and hidden unit statuses"
          >
            <Lock size={11} />
            Team
          </button>
        </div>
        <button
          type="button"
          className="menu-toggle"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>
    </header>
  )
}
