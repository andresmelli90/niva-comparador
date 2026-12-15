import { LoaderCircle, Minus, Plus, Search, ShoppingCart, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ProductThumb } from '../components/ProductThumb'
import {
  addFromMatchedRow,
  bestStoreTotal,
  clearCart,
  formatStorePriceHint,
  lineTotalForStore,
  loadCart,
  optimalMix,
  removeLine,
  setQty,
  storeLabel,
  subscribeCart,
  totalsByStore,
  type CartLine,
} from '../lib/cart'
import { matchProducts, type MatchedRow } from '../lib/match'
import { readEnabledStores, readStoredCp, readStoredSucursalIds } from '../lib/prefs'
import { listAllSucursales, type Sucursal } from '../lib/stores'
import {
  effectiveUnitPrice,
  formatArs,
  searchAllStores,
  STORES,
  type StoreId,
} from '../lib/vtex'
import { btnGhost, btnPrimary, fieldInput, fieldLabel, panel } from '../lib/ui'

function rowHasPrice(row: MatchedRow, enabled: StoreId[]): boolean {
  return enabled.some((id) => {
    const p = row.byStore[id]
    return p != null && effectiveUnitPrice(p) != null && p.disponible
  })
}

export function SimulatePage() {
  const [lines, setLines] = useState<CartLine[]>(() => loadCart())
  const [enabledStores] = useState<StoreId[]>(() => readEnabledStores())
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [loadingStores, setLoadingStores] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchRows, setSearchRows] = useState<MatchedRow[]>([])
  const [addedFlash, setAddedFlash] = useState<string | null>(null)
  const [jumbo, setJumbo] = useState<Sucursal | undefined>()
  const [chango, setChango] = useState<Sucursal | undefined>()
  const [vea, setVea] = useState<Sucursal | undefined>()
  const [coto, setCoto] = useState<Sucursal | undefined>()
  const [carrefour, setCarrefour] = useState<Sucursal | undefined>()
  const [atomo, setAtomo] = useState<Sucursal | undefined>()
  const [blowmax, setBlowmax] = useState<Sucursal | undefined>()
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => subscribeCart(() => setLines(loadCart())), [])

  useEffect(() => {
    const ac = new AbortController()
    const stored = readStoredSucursalIds()
    setLoadingStores(true)
    void listAllSucursales({ signal: ac.signal })
      .then((r) => {
        if (ac.signal.aborted) return
        setJumbo(r.jumbo.find((s) => s.id === stored.jumbo) || r.jumbo[0])
        setChango(r.changomas.find((s) => s.id === stored.changomas) || r.changomas[0])
        setVea(r.vea.find((s) => s.id === stored.vea) || r.vea[0])
        setCoto(r.coto.find((s) => s.id === stored.coto) || r.coto[0])
        setCarrefour(r.carrefour.find((s) => s.id === stored.carrefour) || r.carrefour[0])
        setAtomo(r.atomo.find((s) => s.id === stored.atomo) || r.atomo[0])
        setBlowmax(r.blowmax.find((s) => s.id === stored.blowmax) || r.blowmax[0])
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoadingStores(false)
      })
    return () => ac.abort()
  }, [])

  const totals = useMemo(() => totalsByStore(lines, enabledStores), [lines, enabledStores])
  const best = useMemo(() => bestStoreTotal(totals), [totals])
  const mix = useMemo(() => optimalMix(lines, enabledStores), [lines, enabledStores])

  async function runSearch(e?: React.FormEvent) {
    e?.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) {
      setError('Escribí un producto para buscar.')
      return
    }

    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac
    setLoading(true)
    setError(null)
    setSearchRows([])

    const cp = readStoredCp().replace(/\D/g, '')
    try {
      const result = await searchAllStores({
        query: trimmed,
        stores: enabledStores,
        limit: 12,
        enrichPdp: true,
        postalCode: cp,
        postalCodeByStore: {
          jumbo: jumbo?.postalCode || cp,
          changomas: chango?.postalCode || cp,
          vea: vea?.postalCode || cp,
          coto: coto?.postalCode || cp,
          carrefour: carrefour?.postalCode || cp,
          atomo: atomo?.postalCode || cp,
          blowmax: blowmax?.postalCode || cp,
        },
        sellersByStore: {
          jumbo: jumbo?.sellerIds,
          changomas: chango?.sellerIds,
          vea: vea?.sellerIds,
          coto: coto?.sellerIds,
          carrefour: carrefour?.sellerIds,
          atomo: atomo?.sellerIds,
          blowmax: blowmax?.sellerIds,
        },
        geoByStore: {
          jumbo: jumbo?.geoCoordinates,
          vea: vea?.geoCoordinates,
        },
        promoSellerByStore: {
          jumbo: jumbo?.sellerIds[0],
          vea: vea?.sellerIds[0],
        },
        signal: ac.signal,
      })
      if (ac.signal.aborted) return
      const rows = matchProducts(result.items).filter((r) => rowHasPrice(r, enabledStores))
      setSearchRows(rows)
      if (rows.length === 0) {
        setError(
          result.errors.length
            ? result.errors.map((x) => x.message).join(' · ')
            : 'Sin resultados con precio. Probá otro término.',
        )
      }
    } catch (err) {
      if (ac.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return
      setError(err instanceof Error ? err.message : 'No se pudo buscar.')
    } finally {
      if (abortRef.current === ac) setLoading(false)
    }
  }

  function handleAdd(row: MatchedRow) {
    addFromMatchedRow(row, 1)
    setAddedFlash(row.id)
    window.setTimeout(() => setAddedFlash((id) => (id === row.id ? null : id)), 1200)
  }

  const cpHint = readStoredCp().replace(/\D/g, '')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Simulá tu compra
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
          Armá una lista y compará el total si comprás todo en un super, o el mix óptimo (lo más
          barato de cada ítem). Usa el CP y sucursales de{' '}
          <Link to="/app" className="font-semibold text-brand hover:underline">
            Comparar
          </Link>
          {cpHint ? ` (CP ${cpHint})` : ''}.
        </p>
      </div>

      {lines.length > 0 ? (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className={panel('p-4 sm:p-5')}>
            <h2 className="text-base font-bold tracking-tight">Totales por supermercado</h2>
            <ul className="mt-3 divide-y divide-line">
              {totals.map((t) => {
                const isBest = best?.storeId === t.storeId && t.total != null
                return (
                  <li
                    key={t.storeId}
                    className={
                      isBest
                        ? 'flex items-center justify-between gap-3 bg-ok-soft/60 px-2 py-2.5 rounded-xl'
                        : 'flex items-center justify-between gap-3 px-2 py-2.5'
                    }
                  >
                    <div>
                      <p className="text-sm font-semibold">
                        {STORES[t.storeId].nombre}
                        {isBest ? <span className="text-ok"> ★</span> : null}
                      </p>
                      {t.missing > 0 ? (
                        <p className="text-xs text-warn">
                          Faltan {t.missing} ítem{t.missing === 1 ? '' : 's'}
                        </p>
                      ) : (
                        <p className="text-xs text-muted">Lista completa</p>
                      )}
                    </div>
                    <p
                      className={
                        isBest
                          ? 'text-base font-bold tabular-nums text-ok'
                          : 'text-base font-semibold tabular-nums'
                      }
                    >
                      {formatArs(t.total)}
                    </p>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className={panel('p-4 sm:p-5')}>
            <h2 className="text-base font-bold tracking-tight">Mix óptimo</h2>
            <p className="mt-1 text-sm text-muted">
              Total {formatArs(mix.total)}
              {best?.total != null && mix.total < best.total - 0.5 ? (
                <span className="font-semibold text-ok">
                  {' '}
                  · ahorrás {formatArs(best.total - mix.total)} vs el mejor super completo
                </span>
              ) : null}
            </p>
            {mix.picks.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Sin ítems con precio.</p>
            ) : (
              <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto text-sm">
                {mix.picks.map((p) => (
                  <li key={p.lineId} className="flex justify-between gap-3">
                    <span className="min-w-0">
                      <span className="truncate">
                        {p.qty}× {p.nombre}{' '}
                        <span className="text-muted">({storeLabel(p.storeId)})</span>
                      </span>
                      {p.promoApplied && p.promo ? (
                        <span className="mt-0.5 block text-xs text-brand-dark">{p.promo}</span>
                      ) : p.promo && !p.promoApplied ? (
                        <span className="mt-0.5 block text-xs text-muted">
                          Sin promo (precio góndola)
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 tabular-nums font-semibold">
                      {formatArs(p.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {mix.uncovered.length > 0 ? (
              <p className="mt-3 text-xs text-warn">
                Sin precio en ninguna tienda: {mix.uncovered.map((u) => u.nombre).join(', ')}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section className={panel('p-4 sm:p-5')}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 text-base font-bold tracking-tight">
            <ShoppingCart className="size-4" />
            Tu lista ({lines.length})
          </h2>
          {lines.length > 0 ? (
            <button
              type="button"
              className={btnGhost('px-2.5 py-1.5 text-xs')}
              onClick={() => clearCart()}
            >
              <Trash2 className="size-3.5" />
              Vaciar
            </button>
          ) : null}
        </div>

        {lines.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Todavía no hay productos. Buscá abajo o agregá desde{' '}
            <Link to="/app" className="font-semibold text-brand hover:underline">
              Comparar
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line">
            {lines.map((line) => (
              <li key={line.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <ProductThumb src={line.imagen} alt={line.nombre} size="sm" />
                  <div className="min-w-0">
                  <p className="text-sm font-semibold leading-snug">{line.nombre}</p>
                  <p className="text-xs text-muted">
                    {line.marca}
                    {line.ean ? ` · EAN ${line.ean}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {enabledStores
                      .map((id) => {
                        const entry = line.byStore[id]
                        if (!entry) return null
                        const total = lineTotalForStore(entry, line.qty)
                        if (total == null) return null
                        return `${STORES[id].nombre} ${formatArs(total)} (${formatStorePriceHint(entry, line.qty)})`
                      })
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className={btnGhost('size-9 px-0')}
                    aria-label="Menos"
                    onClick={() => setQty(line.id, line.qty - 1)}
                  >
                    <Minus className="size-4" />
                  </button>
                  <span className="w-8 text-center text-sm font-bold tabular-nums">{line.qty}</span>
                  <button
                    type="button"
                    className={btnGhost('size-9 px-0')}
                    aria-label="Más"
                    onClick={() => setQty(line.id, line.qty + 1)}
                  >
                    <Plus className="size-4" />
                  </button>
                  <button
                    type="button"
                    className={btnGhost('size-9 px-0 text-danger')}
                    aria-label="Quitar"
                    onClick={() => removeLine(line.id)}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={panel('p-4 sm:p-5')}>
        <h2 className="text-base font-bold tracking-tight">Agregar productos</h2>
        <form className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={runSearch}>
          <div className="min-w-0 flex-1">
            <label htmlFor="sim-q" className={fieldLabel()}>
              Producto o marca
            </label>
            <input
              id="sim-q"
              className={fieldInput()}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ej. leche descremada"
              autoComplete="off"
            />
          </div>
          <button
            type="submit"
            className={btnPrimary('h-11 w-full sm:w-auto')}
            disabled={loading || loadingStores}
          >
            {loading ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Search className="size-4" />
            )}
            Buscar
          </button>
        </form>

        {error ? (
          <div className="mt-3 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </div>
        ) : null}

        {loading && searchRows.length === 0 ? (
          <p className="mt-4 inline-flex items-center gap-2 text-sm text-muted">
            <LoaderCircle className="size-4 animate-spin" />
            Buscando…
          </p>
        ) : null}

        {searchRows.length > 0 ? (
          <ul className="mt-4 space-y-2">
            {searchRows.map((row) => {
              const prices = enabledStores
                .map((id) => {
                  const p = row.byStore[id]
                  const v = effectiveUnitPrice(p)
                  return v != null ? `${STORES[id].nombre} ${formatArs(v)}` : null
                })
                .filter(Boolean)
              return (
                <li
                  key={row.id}
                  className="flex flex-col gap-2 rounded-xl border border-line px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <ProductThumb src={row.imagen} alt={row.nombre} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold leading-snug">{row.nombre}</p>
                      <p className="text-xs text-muted">
                        {row.marca}
                        {row.ean ? ` · EAN ${row.ean}` : ''}
                      </p>
                      <p className="mt-1 text-xs text-muted">{prices.join(' · ')}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={btnPrimary('h-9 shrink-0 px-3 text-xs')}
                    onClick={() => handleAdd(row)}
                  >
                    {addedFlash === row.id ? 'Agregado' : 'Agregar'}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : null}
      </section>
    </div>
  )
}
