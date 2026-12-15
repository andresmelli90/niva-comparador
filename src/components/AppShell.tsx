import {
  FolderKanban,
  Link2,
  Percent,
  Scale,
  ShoppingCart,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { cartLineCount, subscribeCart } from '../lib/cart'
import { APP_NAME } from '../lib/brand'
import { cn } from '../lib/cn'

function topNavClass({ isActive }: { isActive: boolean }) {
  return isActive ? 'text-cream' : 'text-cream/80 hover:text-cream'
}

const MOBILE_TABS = [
  { to: '/app', end: true as const, label: 'Comparar', icon: Scale },
  { to: '/app/categorias', end: false as const, label: 'Categorías', icon: FolderKanban },
  { to: '/app/uniones', end: false as const, label: 'Uniones', icon: Link2 },
  { to: '/app/descuentos', end: false as const, label: 'Ofertas', icon: Percent },
  { to: '/app/simular', end: false as const, label: 'Simular', icon: ShoppingCart },
]

export function AppShell() {
  const [cartQty, setCartQty] = useState(0)

  useEffect(() => {
    const sync = () => setCartQty(cartLineCount())
    sync()
    return subscribeCart(sync)
  }, [])

  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="sticky top-0 z-20 border-b border-line/40 bg-ink text-cream pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-3 px-3 sm:h-14 sm:px-6">
          <Link
            to="/"
            className="min-w-0 shrink font-display text-base font-bold tracking-tight sm:text-lg"
          >
            <span className="truncate">{APP_NAME}</span>
          </Link>

          <nav className="hidden items-center justify-end gap-x-4 text-sm font-semibold md:flex">
            <NavLink to="/app" end className={topNavClass}>
              Comparar
            </NavLink>
            <NavLink to="/app/categorias" className={topNavClass}>
              Categorías
            </NavLink>
            <NavLink to="/app/uniones" className={topNavClass}>
              Uniones
            </NavLink>
            <NavLink to="/app/descuentos" className={topNavClass}>
              Descuentos
            </NavLink>
            <NavLink to="/app/simular" className={topNavClass}>
              <span className="inline-flex items-center gap-1.5">
                Simulá tu compra
                {cartQty > 0 ? (
                  <span className="rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                    {cartQty}
                  </span>
                ) : null}
              </span>
            </NavLink>
          </nav>

          <Link
            to="/app/simular"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-cream/90 md:hidden"
            aria-label={cartQty > 0 ? `Simular, ${cartQty} en carrito` : 'Simular compra'}
          >
            <ShoppingCart className="size-4" />
            {cartQty > 0 ? (
              <span className="rounded-md bg-brand px-1.5 py-0.5 text-[11px] font-bold text-white tabular-nums">
                {cartQty}
              </span>
            ) : null}
          </Link>
        </div>
      </header>

      <main
        className={cn(
          'mx-auto max-w-3xl px-3 py-5 sm:max-w-6xl sm:px-6 sm:py-10',
          'pb-[calc(4.25rem+env(safe-area-inset-bottom))] md:pb-10',
        )}
      >
        <Outlet />
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card/95 backdrop-blur md:hidden pb-[env(safe-area-inset-bottom)]"
        aria-label="Navegación principal"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {MOBILE_TABS.map(({ to, end, label, icon: Icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'flex flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-semibold leading-none',
                    isActive ? 'text-brand' : 'text-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={cn(
                        'relative inline-flex size-8 items-center justify-center rounded-xl',
                        isActive && 'bg-brand-soft',
                      )}
                    >
                      <Icon className="size-5" strokeWidth={isActive ? 2.4 : 2} />
                      {to === '/app/simular' && cartQty > 0 ? (
                        <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-brand px-1 text-[9px] font-bold leading-4 text-white tabular-nums">
                          {cartQty > 99 ? '99+' : cartQty}
                        </span>
                      ) : null}
                    </span>
                    <span className="max-w-full truncate px-0.5">{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
