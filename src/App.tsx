import { Navigate, Route, Routes } from 'react-router-dom'
import { ManualLinksPage } from './pages/ManualLinksPage'
import { AppShell } from './components/AppShell'
import { ComparatorPage } from './pages/ComparatorPage'
import { LandingPage } from './pages/LandingPage'
import { OffersPage } from './pages/OffersPage'
import { SimulatePage } from './pages/SimulatePage'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/app" element={<AppShell />}>
        <Route index element={<ComparatorPage />} />
        <Route path="uniones" element={<ManualLinksPage />} />
        <Route path="simular" element={<SimulatePage />} />
        <Route path="descuentos" element={<OffersPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
