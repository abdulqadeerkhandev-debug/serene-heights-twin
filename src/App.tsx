import { useState } from 'react'
import './App.css'
import { Header, type AppTab } from './components/Header'
import { ContentPage } from './components/ContentPages'
import {
  LeftPanel,
  MobileLevelBar,
  RightRail,
  StageToolbar,
} from './components/ExplorerPanels'
import { InventoryModal } from './components/InventoryModal'
import { PinModal } from './components/PinModal'
import { HoverCard } from './components/HoverCard'
import { LeadModal } from './components/LeadModal'
import { CrmModal } from './components/CrmModal'
import { TowerScene } from './three/Scene'
import { useProjectStore } from './store/useProjectStore'

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('explorer')
  const pinOpen = useProjectStore((state) => state.pinOpen)
  const inventoryOpen = useProjectStore((state) => state.inventoryOpen)
  const crmOpen = useProjectStore((state) => state.crmOpen)
  const leadTarget = useProjectStore((state) => state.leadTarget)
  const teamMode = useProjectStore((state) => state.teamMode)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)

  const goExplore = () => setActiveTab('explorer')

  return (
    <div className="app-shell">
      <Header activeTab={activeTab} onTabChange={setActiveTab} />

      {activeTab === 'explorer' ? (
        <main className="stage">
          <TowerScene />
          <div className="stage-shade stage-shade--top" aria-hidden="true" />
          <div className="stage-shade stage-shade--bottom" aria-hidden="true" />
          <div className={`stage-watermark${selectedFloorId ? ' is-hidden' : ''}`} aria-hidden="true">
            <span>Serene Heights</span>
            <small>Interactive 3D sales gallery · prototype</small>
          </div>
          <LeftPanel />
          <RightRail />
          <MobileLevelBar />
          <StageToolbar />
          <HoverCard />
        </main>
      ) : (
        <ContentPage tab={activeTab} onExplore={goExplore} />
      )}

      {pinOpen && <PinModal />}
      {inventoryOpen && teamMode && <InventoryModal />}
      {crmOpen && teamMode && <CrmModal />}
      {leadTarget && <LeadModal />}
    </div>
  )
}
