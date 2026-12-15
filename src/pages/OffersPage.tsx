import { LoaderCircle, Plus, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ProductThumb } from '../components/ProductThumb'
import { addFromMatchedRow } from '../lib/cart'
import {
  NIVA_CATEGORIES,
  nivaCategoryName,
  type NivaCategoryId,
} from '../lib/categories'
import { productToMatchedRow } from '../lib/match'
import {
  COTO_SALE_TYPES,
  fetchStoreOffers,
  groupOffersByPromo,
} from '../lib/offers'
import { readEnabledStores, readStoredCp, readStoredSucursalIds } from '../lib/prefs'
import { listAllSucursales, type Sucursal } from '../lib/stores'
import {
  effectiveUnitPrice,
  formatArs,
  STORE_IDS,
  STORES,
  type StoreId,
  type StoreProduct,
} from '../lib/vtex'
import { btnGhost, btnPrimary, fieldLabel, panel } from '../lib/ui'

function OfferCard({
  product,
  onAdded,
}: {
  product: StoreProduct
  onAdded?: () => void
}) {
  const [added, setAdded] = useState(false)
  const effective = effectiveUnitPrice(product)
  const shelf = product.precio_ui
  const lista = product.precio_lista
  const showAntes =
    lista != null && shelf != null && lista > shelf + 0.5 && (product.promo?.minQty ?? 1) <= 1

  function handleAdd() {
    addFromMatchedRow(productToMatchedRow(product), 1)
    setAdded(true)
    onAdded?.()
    window.setTimeout(() => setAdded(false), 1200)
  }

  return (
    <article className={panel('flex gap-3 p-3 sm:p-4')}>
      <ProductThumb src={product.imagen} alt={product.nombre} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug">{product.nombre}</p>
        <p className="mt-0.5 text-xs text-muted">
          {product.marca}
          {product.ean ? ` · EAN ${product.ean}` : ''}
          {product.categoriaNiva ? ` · ${nivaCategoryName(product.categoriaNiva)}` : ''}
        </p>
        {product.promo ? (
          <p className="mt-1 text-xs font-semibold text-brand-dark">
            {product.promo.tipo}
            {product.promo.minQty != null && product.promo.minQty > 1
              ? ` · llevando ${product.promo.minQty}`
              : ''}
            {showAntes ? ` · antes ${formatArs(lista)}` : null}
            {!showAntes &&
            shelf != null &&
            product.precio_por_unidad_si_aplicas_promo != null &&
            Math.abs(product.precio_por_unidad_si_aplicas_promo - shelf) > 0.5
              ? ` · góndola ${formatArs(shelf)}`
              : null}
          </p>
        ) : showAntes ? (
          <p className="mt-1 text-xs font-semibold text-brand-dark">
            antes {formatArs(lista)}
          </p>
        ) : null}
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-base font-bold tabular-nums text-ink">
            {formatArs(effective ?? shelf)}
          </p>
          <button type="button" className={btnGhost('h-8 px-2.5 text-xs')} onClick={handleAdd}>
            <Plus className="size-3.5" />
            {added ? 'Agregado' : 'Agregar'}
          </button>
        </div>
      </div>
    </article>
  )
}

export function OffersPage() {
  const enabled = useMemo(() => readEnabledStores(), [])
  const storeTabs = useMemo(
    () => (enabled.length ? enabled : STORE_IDS).filter((id) => STORE_IDS.includes(id)),
    [enabled],
  )
  const [storeId, setStoreId] = useState<StoreId>(storeTabs[0] || 'jumbo')
  const [cotoSaleType, setCotoSaleType] = useState<string>(COTO_SALE_TYPES[0].id)
  const [loading, setLoading] = useState(false)
  const [loadingStores, setLoadingStores] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [totalHint, setTotalHint] = useState<number | null>(null)
  const [items, setItems] = useState<StoreProduct[]>([])
  const [categoryFilter, setCategoryFilter] = useState<NivaCategoryId | 'all'>('all')
  const [sucursales, setSucursales] = useState<Partial<Record<StoreId, Sucursal>>>({})
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const ac = new AbortController()
    const stored = readStoredSucursalIds()
    setLoadingStores(true)
    void listAllSucursales({ signal: ac.signal })
      .then((r) => {
        if (ac.signal.aborted) return
        setSucursales({
          jumbo: r.jumbo.find((s) => s.id === stored.jumbo) || r.jumbo[0],
          changomas: r.changomas.find((s) => s.id === stored.changomas) || r.changomas[0],
          vea: r.vea.find((s) => s.id === stored.vea) || r.vea[0],
          coto: r.coto.find((s) => s.id === stored.coto) || r.coto[0],
          carrefour: r.carrefour.find((s) => s.id === stored.carrefour) || r.carrefour[0],
          atomo: r.atomo.find((s) => s.id === stored.atomo) || r.atomo[0],
          blowmax: r.blowmax.find((s) => s.id === stored.blowmax) || r.blowmax[0],
        })
      })
      .finally(() => {
        if (!ac.signal.aborted) setLoadingStores(false)
      })
    return () => ac.abort()
  }, [])

  async function loadOffers(target: StoreId = storeId) {
    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac
    setLoading(true)
    setError(null)
    setItems([])
    setNote(null)
    setTotalHint(null)

    const suc = sucursales[target]
    const cp = readStoredCp().replace(/\D/g, '')

    try {
      const result = await fetchStoreOffers({
        storeId: target,
        sellerIds: suc?.sellerIds,
        geoCoordinates: suc?.geoCoordinates,
        postalCode: suc?.postalCode || cp,
        cotoSaleType: target === 'coto' ? cotoSaleType : null,
        limitPerSeed: 10,
        signal: ac.signal,
      })
      if (ac.signal.aborted) return
      setItems(result.items)
      setTotalHint(result.totalHint)
      setNote(result.note || null)
      if (result.items.length === 0) {
        setError('No encontramos ofertas con la sucursal actual. Probá otro super o tipo.')
      }
    } catch (err) {
      if (ac.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return
      setError(err instanceof Error ? err.message : 'No se pudieron cargar descuentos.')
    } finally {
      if (abortRef.current === ac) setLoading(false)
    }
  }

  const sucursalesReady = !loadingStores

  useEffect(() => {
    if (!sucursalesReady) return
    void loadOffers(storeId)
    // loadOffers cierra sobre sucursales actuales; recargar al cambiar super/tipo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, cotoSaleType, sucursalesReady])

  const filteredItems = useMemo(() => {
    if (categoryFilter === 'all') return items
    return items.filter((p) => p.categoriaNiva === categoryFilter)
  }, [items, categoryFilter])
  const categoriesInResults = useMemo(() => {
    const present = new Set(items.map((p) => p.categoriaNiva))
    return NIVA_CATEGORIES.filter((c) => present.has(c.id))
  }, [items])
  const grouped = useMemo(() => groupOffersByPromo(filteredItems), [filteredItems])
  const selectedSuc = sucursales[storeId]
  const cpHint = readStoredCp().replace(/\D/g, '')

  useEffect(() => {
    setCategoryFilter('all')
  }, [storeId, cotoSaleType])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-4xl">Descuentos</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
          Ofertas de la sucursal elegida en{' '}
          <Link to="/app" className="font-semibold text-brand hover:underline">
            Comparar
          </Link>
          {cpHint ? ` (CP ${cpHint})` : ''}. Es una muestra por cadena, no el listado completo del
          súper.
        </p>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {storeTabs.map((id) => (
          <button
            key={id}
            type="button"
            className={
              storeId === id
                ? btnPrimary('h-9 shrink-0 px-3 text-xs sm:text-sm')
                : btnGhost('h-9 shrink-0 px-3 text-xs sm:text-sm')
            }
            onClick={() => setStoreId(id)}
          >
            {STORES[id].nombre}
          </button>
        ))}
        <button
          type="button"
          className={btnGhost('h-9 shrink-0 px-3 text-xs sm:text-sm')}
          disabled={loading || loadingStores}
          onClick={() => void loadOffers(storeId)}
          title="Actualizar"
        >
          <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      {storeId === 'coto' ? (
        <div>
          <p className={fieldLabel()}>Tipo de oferta Coto</p>
          <div className="flex flex-wrap gap-2">
            {COTO_SALE_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={
                  cotoSaleType === t.id
                    ? btnPrimary('h-8 px-2.5 text-xs')
                    : btnGhost('h-8 px-2.5 text-xs')
                }
                onClick={() => setCotoSaleType(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {selectedSuc ? (
        <p className="text-xs text-muted">
          Sucursal: <span className="font-semibold text-ink">{selectedSuc.nombre}</span>
          {selectedSuc.address ? ` · ${selectedSuc.address}` : ''}
        </p>
      ) : (
        <p className="text-xs text-warn">
          Sin sucursal guardada para {STORES[storeId].nombre}. Configurala en Comparar para precios
          más fieles.
        </p>
      )}

      {note && !error ? <p className="text-xs text-muted">{note}</p> : null}

      {error ? (
        <div className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className={panel('px-4 py-12 text-center text-muted')}>
          <span className="inline-flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin" />
            Buscando descuentos en {STORES[storeId].nombre}…
          </span>
        </div>
      ) : null}

      {!loading && items.length > 0 ? (
        <div className="space-y-6">
          <div>
            <p className={fieldLabel()}>Categoría Niva</p>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                className={
                  categoryFilter === 'all'
                    ? btnPrimary('h-8 shrink-0 px-2.5 text-xs')
                    : btnGhost('h-8 shrink-0 px-2.5 text-xs')
                }
                onClick={() => setCategoryFilter('all')}
              >
                Todas
              </button>
              {categoriesInResults.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={
                    categoryFilter === c.id
                      ? btnPrimary('h-8 shrink-0 px-2.5 text-xs')
                      : btnGhost('h-8 shrink-0 px-2.5 text-xs')
                  }
                  onClick={() => setCategoryFilter(c.id)}
                >
                  {c.nombre}
                </button>
              ))}
            </div>
          </div>
          <p className="text-sm text-muted">
            <span className="font-semibold text-ink">{filteredItems.length}</span> productos con promo
            {items.length !== filteredItems.length ? ` (de ${items.length})` : ''}
            {totalHint != null && totalHint > items.length ? ` · ~${totalHint} en catálogo` : ''}
          </p>
          {grouped.map((group) => (
            <section key={group.tipo} className="space-y-3">
              <h2 className="text-base font-bold tracking-tight">
                {group.tipo}{' '}
                <span className="text-sm font-semibold text-muted">({group.items.length})</span>
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {group.items.map((p) => (
                  <OfferCard key={`${p.storeId}-${p.sku ?? p.ean ?? p.nombre}`} product={p} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  )
}
