import React from 'react'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAutoSync } from './services/sync/autoSync.js'
import Layout from './components/Layout.jsx'
import { ToastProvider } from './components/Toast.jsx'
import Inventory from './pages/Inventory.jsx'
import ShoppingList from './pages/ShoppingList.jsx'
import CatalogPage from './pages/CatalogPage.jsx'
import AssistantPage from './pages/AssistantPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'

// HashRouter → refreshes never 404 on GitHub Pages (no server rewrites needed).
// AutoSyncBoot runs background household sync (on launch, on return-to-app, and
// a gentle periodic sweep). It lives inside ToastProvider so sync errors can
// surface as toasts; it renders nothing itself.
function AutoSyncBoot() {
  useAutoSync()
  return null
}

export default function App() {
  return (
    <ToastProvider>
      <AutoSyncBoot />
      <HashRouter>
        <Layout>
          <Routes>
            {/* Stock is the home screen; /inventory kept as an alias for old bookmarks */}
            <Route path="/" element={<Inventory />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/shopping" element={<ShoppingList />} />
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/assistant" element={<AssistantPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </HashRouter>
    </ToastProvider>
  )
}
