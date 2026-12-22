import { Suspense, lazy, useEffect, useState } from 'react'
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
import { MassingIllustration } from './components/MassingIllustration'
import { TvcTour } from './components/TvcTour'
import { AvailabilityBoard, StockChip } from './components/AvailabilityBoard'
import { DriveHud } from './components/DriveHud'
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
  const driveMode = useProjectStore((state) => state.driveMode)
  const stopDrive = useProjectStore((state) => state.stopDrive)
  const setXray = useProjectStore((state) => state.setXray)
  const tour3d = useProjectStore((state) => state.tour3d)
  // On the tour stage the 3D canvas is normally parked; "3D behind" brings it
  // back as the plate turns translucent, so the real tower shows through.
  const sceneVisible = stageView === '3d' || (stageView === 'tour' && tour3d)

  // Esc leaves drive mode; the vehicle HUD says so, so make it true.
  useEffect(() => {
    if (!driveMode) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        stopDrive()
        setXray('off')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [driveMode, stopDrive, setXray])

  const goExplore = () => setActiveTab('explorer')

  return (
    <div className="app-shell">
      <Header activeTab={activeTab} onTabChange={setActiveTab} onOpenNexora={() => setNexoraOpen(true)} />

      {activeTab === 'explorer' ? (
        <main
          className={`stage${stageView === '2d' ? ' stage--plan' : ''}${
            stageView === 'tour' ? ' stage--tour' : ''
          }`}
        >
          <div
            className={sceneVisible ? 'stage-view' : 'stage-view is-hidden'}
            aria-hidden={!sceneVisible}
          >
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
            <div className="stage-plan stage-plan--split">
              <div className="stage-plan__sheet">
                <PlanViewer onClose={() => setStageView('3d')} />
              </div>
              <div className="stage-plan__massing">
                <MassingIllustration />
              </div>
            </div>
          )}
          {stageView === 'tour' && <TvcTour />}
          <div className="stage-shade stage-shade--top" aria-hidden="true" />
          <div className="stage-shade stage-shade--bottom" aria-hidden="true" />
          <div
            className={`stage-watermark${selectedFloorId || stageView !== '3d' ? ' is-hidden' : ''}`}
            aria-hidden="true"
          >
            <span>{tenant.brandName}</span>
            <small>{tenant.productName} · interactive 3D</small>
          </div>
          {/* The tour is a full-bleed layer with its own controls; the floating
              rails would sit on top of the film. */}
          {stageView !== 'tour' && (
            <>
              <LeftPanel />
              <RightRail />
              <MobileLevelBar />
              <StageToolbar />
            </>
          )}
          {stageView === '3d' && !driveMode && <HoverCard />}
          {stageView === '3d' && !driveMode && <AvailabilityBoard />}
          {stageView === '3d' && !driveMode && <StockChip />}
          {stageView === '3d' && driveMode && <DriveHud />}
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
