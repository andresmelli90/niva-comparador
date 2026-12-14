import { Link, Outlet } from 'react-router-dom'
import { APP_NAME } from '../lib/brand'

export function AppShell() {
  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="sticky top-0 z-20 border-b border-line/40 bg-ink text-cream">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="font-display text-lg font-bold tracking-tight">
            {APP_NAME}
          </Link>
          <nav className="flex items-center gap-4 text-sm font-semibold text-cream/80">
            <Link to="/app" className="hover:text-cream">
              Comparar
            </Link>
            <Link to="/" className="hover:text-cream">
              Inicio
            </Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-3 py-6 sm:max-w-6xl sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  )
}
