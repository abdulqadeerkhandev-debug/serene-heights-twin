import { Suspense, lazy, useState } from 'react'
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
import { NexoraModal } from './components/NexoraModal'
import { AdminModal } from './components/AdminModal'
import { PlanViewer } from './components/PlanViewer'
import { useTenant } from './lib/tenant'
import { GpuFallback, SceneErrorBoundary, supportsWebGL } from './three/GpuFallback'
import { useProjectStore } from './store/useProjectStore'

const TowerScene = lazy(() => import('./three/Scene').then((module) => ({ default: module.TowerScene })))
const webglReady = supportsWebGL()

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('explorer')
  const [nexoraOpen, setNexoraOpen] = useState(false)
  const tenant = useTenant()
  const pinOpen = useProjectStore((state) => state.pinOpen)
  const inventoryOpen = useProjectStore((state) => state.inventoryOpen)
  const crmOpen = useProjectStore((state) => state.crmOpen)
  const leadTarget = useProjectStore((state) => state.leadTarget)
  const teamMode = useProjectStore((state) => state.teamMode)
  const selectedFloorId = useProjectStore((state) => state.selectedFloorId)
  const stageView = useProjectStore((state) => state.stageView)
  const adminOpen = useProjectStore((state) => state.adminOpen)
  const setStageView = useProjectStore((state) => state.setStageView)

  const goExplore = () => setActiveTab('explorer')

  return (
    <div className="app-shell">
      <Header activeTab={activeTab} onTabChange={setActiveTab} onOpenNexora={() => setNexoraOpen(true)} />

      {activeTab === 'explorer' ? (
        <main className={`stage${stageView === '2d' ? ' stage--plan' : ''}`}>
          <div className={stageView === '2d' ? 'stage-view is-hidden' : 'stage-view'} aria-hidden={stageView === '2d'}>
            {webglReady ? (
              <SceneErrorBoundary>
                <Suspense fallback={<div className="stage-loading">Preparing the tower…</div>}>
                  <TowerScene />
                </Suspense>
              </SceneErrorBoundary>
            ) : (
              <GpuFallback />
            )}
          </div>
          {stageView === '2d' && (
            <div className="stage-plan">
              <PlanViewer onClose={() => setStageView('3d')} />
            </div>
          )}
          <div className="stage-shade stage-shade--top" aria-hidden="true" />
          <div className="stage-shade stage-shade--bottom" aria-hidden="true" />
          <div className={`stage-watermark${selectedFloorId ? ' is-hidden' : ''}`} aria-hidden="true">
            <span>{tenant.brandName}</span>
            <small>{tenant.productName} · interactive 3D</small>
          </div>
          <LeftPanel />
          <RightRail />
          <MobileLevelBar />
          <StageToolbar />
          {stageView === '3d' && <HoverCard />}
          {stageView === '3d' && (
            <p className="map-credit">
              Gulberg context © OpenStreetMap contributors · ODbL 1.0
            </p>
          )}
        </main>
      ) : (
        <ContentPage tab={activeTab} onExplore={goExplore} />
      )}

      {pinOpen && <PinModal />}
      {inventoryOpen && teamMode && <InventoryModal />}
      {crmOpen && teamMode && <CrmModal />}
      {leadTarget && <LeadModal />}
      {nexoraOpen && <NexoraModal onClose={() => setNexoraOpen(false)} />}
      {adminOpen && teamMode && <AdminModal />}
    </div>
  )
}
