import { StrictMode, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './motion.css'
import DashboardPage from './dashboard/DashboardPage.tsx'
import SidebarPreview from './previews/SidebarPreview.tsx'
import StudioPreview from './previews/StudioPreview.tsx'

const PAGES: Record<string, ComponentType> = {
  '/preview/sidebar': SidebarPreview,
  '/preview/studio': StudioPreview,
}

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

const Page = PAGES[window.location.pathname.replace(/\/$/, '')] ?? DashboardPage

createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
)
