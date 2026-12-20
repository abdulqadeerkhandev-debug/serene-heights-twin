import { useState } from 'react'
import { Cloud, Database, Lock, Menu, MessageSquareText, X } from 'lucide-react'
import { useProjectStore } from '../store/useProjectStore'
import { asset } from '../lib/assets'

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
}

export function Header({ activeTab, onTabChange }: HeaderProps) {
  const teamMode = useProjectStore((state) => state.teamMode)
  const openPin = useProjectStore((state) => state.openPin)
  const lockTeam = useProjectStore((state) => state.lockTeam)
  const openInventory = useProjectStore((state) => state.openInventory)
  const openCrm = useProjectStore((state) => state.openCrm)
  const openLead = useProjectStore((state) => state.openLead)
  const newLeadCount = useProjectStore(
    (state) => state.leads.filter((lead) => lead.status === 'new').length,
  )
  const [menuOpen, setMenuOpen] = useState(false)

  const selectTab = (tab: AppTab) => {
    onTabChange(tab)
    setMenuOpen(false)
  }

  return (
    <header className="topbar">
      <button className="brand" type="button" onClick={() => selectTab('explorer')} aria-label="Serene Heights 3D explorer home">
        <img src={asset('/assets/brand/logo-white.png')} alt="Serene Heights" className="brand-logo" />
        <span className="brand-divider" aria-hidden="true" />
        <span className="brand-product">
          <span>3D Sales Gallery</span>
          <small>Gulberg · Lahore</small>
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
        <button
          type="button"
          className="enquire-chip"
          onClick={() => openLead()}
          title="Register your interest — synced to the sales CRM"
        >
          <MessageSquareText size={14} />
          <span>Enquire</span>
        </button>
        {teamMode && (
          <>
            <button type="button" className="inventory-chip" onClick={openInventory}>
              <Database size={14} />
              <span>Inventory</span>
            </button>
            <button type="button" className="crm-chip" onClick={() => openCrm()}>
              <Cloud size={14} />
              <span>CRM</span>
              {newLeadCount > 0 && <em className="chip-badge">{newLeadCount}</em>}
            </button>
          </>
        )}
        <div className="mode-switch" role="group" aria-label="Viewing mode">
          <button
            type="button"
            className={!teamMode ? 'is-active' : ''}
            onClick={() => {
              if (teamMode) lockTeam()
              if (activeTab !== 'explorer') onTabChange('explorer')
            }}
            title="Public / presenter view — shows only what the CEO approves for public display"
          >
            Public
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
            title="Team view — Sales & CEO tools: leads, CRM sync, inventory and hidden unit statuses"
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
