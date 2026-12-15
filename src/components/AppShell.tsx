import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { cartLineCount, subscribeCart } from '../lib/cart'
import { APP_NAME } from '../lib/brand'

function navClass({ isActive }: { isActive: boolean }) {
  return isActive ? 'text-cream' : 'text-cream/80 hover:text-cream'
}

export function AppShell() {
  const [cartQty, setCartQty] = useState(0)

  useEffect(() => {
    const sync = () => setCartQty(cartLineCount())
    sync()
    return subscribeCart(sync)
  }, [])

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="sticky top-0 z-20 border-b border-line/40 bg-ink text-cream">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="shrink-0 font-display text-lg font-bold tracking-tight">
            {APP_NAME}
          </Link>
          <nav className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-sm font-semibold sm:gap-x-4">
            <NavLink to="/app" end className={navClass}>
              Comparar
            </NavLink>
            <NavLink to="/app/categorias" className={navClass}>
              Categorías
            </NavLink>
            <NavLink to="/app/uniones" className={navClass}>
              Uniones
            </NavLink>
            <NavLink to="/app/descuentos" className={navClass}>
              Descuentos
            </NavLink>
            <NavLink to="/app/simular" className={navClass}>
              <span className="inline-flex items-center gap-1.5">
                <span className="hidden sm:inline">Simulá tu compra</span>
                <span className="sm:hidden">Simular</span>
                {cartQty > 0 ? (
                  <span className="rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    {cartQty}
                  </span>
                ) : null}
              </span>
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-3 py-6 sm:max-w-6xl sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  )
}
