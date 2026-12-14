import { Download, ExternalLink, LoaderCircle, RefreshCw, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { downloadCsv, matchedRowsToCsv } from '../lib/csv'
import { matchProducts, matchStats, type MatchedRow } from '../lib/match'
import {
  buildSearchCacheKey,
  cacheAgeLabel,
  getSearchCache,
  SEARCH_CACHE_TTL_MS,
  setSearchCache,
} from '../lib/searchCache'
import { listAllSucursales, type Sucursal } from '../lib/stores'
import {
  effectiveUnitPrice,
  formatArs,
  searchAllStores,
  STORES,
  type StoreId,
  type StoreProduct,
} from '../lib/vtex'
import { btnGhost, btnPrimary, fieldInput, fieldLabel, panel } from '../lib/ui'

const CP_STORAGE_KEY = 'niva-comparador-cp'
const SUCURSAL_STORAGE_KEY = 'niva-comparador-sucursales'

function readStoredCp(): string {
  try {
    return localStorage.getItem(CP_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

function readStoredSucursalIds(): { jumbo: string; changomas: string; vea: string } {
  try {
    const raw = localStorage.getItem(SUCURSAL_STORAGE_KEY)
    if (!raw) return { jumbo: '', changomas: '', vea: '' }
    const parsed = JSON.parse(raw) as { jumbo?: string; changomas?: string; vea?: string }
    return {
      jumbo: parsed.jumbo || '',
      changomas: parsed.changomas || '',
      vea: parsed.vea || '',
    }
  } catch {
    return { jumbo: '', changomas: '', vea: '' }
  }
}

function kindLabel(kind: MatchedRow['kind']) {
  if (kind === 'ean') return 'EAN'
  if (kind === 'nombre') return 'Nombre'
  return 'Solo 1 tienda'
}

function kindBadgeClass(kind: MatchedRow['kind']) {
  if (kind === 'ean') return 'bg-ok-soft text-ok'
  if (kind === 'nombre') return 'bg-brand-soft text-brand-dark'
  return 'bg-cream text-muted'
}

function StorePriceRow({
  storeId,
  product,
  isBest,
  showName,
}: {
  storeId: StoreId
  product: StoreProduct | undefined
  isBest: boolean
  showName?: boolean
}) {
  const storeName = STORES[storeId].nombre

  if (!product) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
        <span className="text-sm font-semibold text-muted">{storeName}</span>
        <span className="text-sm text-muted">—</span>
      </div>
    )
  }

  const effective = effectiveUnitPrice(product)
  const shelf = product.precio_ui
  const isFixedOffer =
    Boolean(product.promo) &&
    product.promo?.minQty === 1 &&
    product.precio_lista != null &&
    shelf != null &&
    product.precio_lista > shelf + 0.5
  const isNxMPromo =
    Boolean(product.promo) &&
    (product.promo?.minQty ?? 0) > 1 &&
    product.precio_por_unidad_si_aplicas_promo != null &&
    shelf != null &&
    Math.abs(product.precio_por_unidad_si_aplicas_promo - shelf) > 0.5

  return (
    <div
      className={
        isBest
          ? 'rounded-xl border border-ok/25 bg-ok-soft/70 px-3 py-2.5'
          : 'rounded-xl px-3 py-2.5'
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">
            {storeName}
            {isBest ? <span className="text-ok"> ★</span> : null}
          </p>
          {showName ? (
            <p className="mt-0.5 text-xs leading-snug text-muted">{product.nombre}</p>
          ) : null}
          {!product.disponible ? (
            <p className="mt-1 text-xs font-semibold text-warn">Sin stock en tu zona</p>
          ) : (
            <>
              {isFixedOffer ? (
                <p className="mt-1 text-xs font-semibold tabular-nums text-brand-dark">
                  antes {formatArs(product.precio_lista)} · {product.promo!.tipo}
                  {product.promo!.aproximado ? ' ~' : ''}
                </p>
              ) : isNxMPromo ? (
                <p className="mt-1 text-xs font-semibold tabular-nums text-brand-dark">
                  Llevando {product.promo!.minQty} · góndola {formatArs(shelf)} ·{' '}
                  {product.promo!.tipo}
                  {product.promo!.aproximado ? ' ~' : ''}
                </p>
              ) : product.promo ? (
                <p className="mt-1 text-xs font-semibold text-brand-dark">
                  {product.promo.tipo}
                  {product.promo.aproximado ? ' ~' : ''}
                </p>
              ) : null}
            </>
          )}
        </div>
        <div className="shrink-0 text-right">
          {product.disponible ? (
            <p
              className={
                isBest
                  ? 'text-base font-bold tabular-nums text-ok'
                  : 'text-base font-semibold tabular-nums text-ink'
              }
            >
              {formatArs(effective ?? shelf)}
            </p>
          ) : (
            <p className="text-sm font-semibold text-muted">Sin stock</p>
          )}
          {product.link ? (
            <a
              href={product.link}
              target="_blank"
              rel="noreferrer"
              title="En la web elegí tu CP/zona para ver el mismo precio"
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
            >
              Ver
              <ExternalLink className="size-3.5" />
            </a>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function ComparisonCard({ row }: { row: MatchedRow }) {
  const best = row.mejorTienda
  const names = [
    row.byStore.jumbo?.nombre,
    row.byStore.changomas?.nombre,
    row.byStore.vea?.nombre,
  ]
    .filter(Boolean)
    .map((n) => n!.trim().toLowerCase())
  const namesDiffer = names.length >= 2 && new Set(names).size > 1
  const showBest = Boolean(best) && row.kind !== 'solo'

  return (
    <article className={panel('overflow-hidden')}>
      <header className="border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-snug text-ink sm:text-lg">
              {row.nombre}
            </h2>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              {row.marca}
              {row.ean ? ` · EAN ${row.ean}` : ''}
            </p>
          </div>
          <span
            className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-semibold uppercase tracking-wide ${kindBadgeClass(row.kind)}`}
          >
            {kindLabel(row.kind)}
          </span>
        </div>
        {row.ahorro != null && row.ahorro > 0 && showBest ? (
          <p className="mt-2 text-sm font-semibold text-ok">
            Ahorrás {formatArs(row.ahorro)} eligiendo {STORES[best as StoreId].nombre}
          </p>
        ) : null}
      </header>

      <div className="divide-y divide-line/80 px-1.5 py-1.5 sm:px-2">
        {(['jumbo', 'changomas', 'vea'] as StoreId[]).map((id) => (
          <StorePriceRow
            key={id}
            storeId={id}
            product={row.byStore[id]}
            isBest={showBest && best === id}
            showName={namesDiffer}
          />
        ))}
      </div>
    </article>
  )
}

export function ComparatorPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialQ = searchParams.get('q') ?? 'aquarius pomelo'
  const initialCp = searchParams.get('cp') || readStoredCp()
  const storedSucursales = readStoredSucursalIds()
  const [query, setQuery] = useState(initialQ)
  const [postalCode, setPostalCode] = useState(initialCp)
  const [limit, setLimit] = useState(12)
  const [enrichPdp, setEnrichPdp] = useState(true)
  const [onlyPaired, setOnlyPaired] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loadingStores, setLoadingStores] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [items, setItems] = useState<StoreProduct[]>([])
  const [lastQuery, setLastQuery] = useState('')
  const [lastCp, setLastCp] = useState('')
  /** Si hay resultados en cache: timestamp de cuando se guardaron. */
  const [cacheSavedAt, setCacheSavedAt] = useState<number | null>(null)
  const [jumboStores, setJumboStores] = useState<Sucursal[]>([])
  const [changoStores, setChangoStores] = useState<Sucursal[]>([])
  const [veaStores, setVeaStores] = useState<Sucursal[]>([])
  const [jumboSucursalId, setJumboSucursalId] = useState(storedSucursales.jumbo)
  const [changoSucursalId, setChangoSucursalId] = useState(storedSucursales.changomas)
  const [veaSucursalId, setVeaSucursalId] = useState(storedSucursales.vea)
  const abortRef = useRef<AbortController | null>(null)
  const enrichPdpRef = useRef(enrichPdp)
  const limitRef = useRef(limit)
  const cpRef = useRef(postalCode)
  const jumboSucursalIdRef = useRef(jumboSucursalId)
  const changoSucursalIdRef = useRef(changoSucursalId)
  const veaSucursalIdRef = useRef(veaSucursalId)
  const jumboStoresRef = useRef(jumboStores)
  const changoStoresRef = useRef(changoStores)
  const veaStoresRef = useRef(veaStores)
  enrichPdpRef.current = enrichPdp
  limitRef.current = limit
  cpRef.current = postalCode
  jumboSucursalIdRef.current = jumboSucursalId
  changoSucursalIdRef.current = changoSucursalId
  veaSucursalIdRef.current = veaSucursalId
  jumboStoresRef.current = jumboStores
  changoStoresRef.current = changoStores
  veaStoresRef.current = veaStores

  const matched = useMemo(() => matchProducts(items), [items])
  const visible = useMemo(
    () => (onlyPaired ? matched.filter((r) => r.kind !== 'solo') : matched),
    [matched, onlyPaired],
  )
  const stats = useMemo(() => matchStats(matched), [matched])
  const cpDigits = postalCode.replace(/\D/g, '')
  const cpReady = cpDigits.length >= 4
  const selectedJumbo = jumboStores.find((s) => s.id === jumboSucursalId)
  const selectedChango = changoStores.find((s) => s.id === changoSucursalId)
  const selectedVea = veaStores.find((s) => s.id === veaSucursalId)

  async function loadSucursales(
    cp: string,
    signal?: AbortSignal,
  ): Promise<{ jumbo?: Sucursal; changomas?: Sucursal; vea?: Sucursal }> {
    setLoadingStores(true)
    try {
      const result = await listAllSucursales({ postalCode: cp, signal })
      if (signal?.aborted) return {}
      setJumboStores(result.jumbo)
      setChangoStores(result.changomas)
      setVeaStores(result.vea)
      jumboStoresRef.current = result.jumbo
      changoStoresRef.current = result.changomas
      veaStoresRef.current = result.vea

      const nextJumboId = result.jumbo.some((s) => s.id === jumboSucursalIdRef.current)
        ? jumboSucursalIdRef.current
        : result.jumbo[0]?.id || ''
      const nextChangoId = result.changomas.some((s) => s.id === changoSucursalIdRef.current)
        ? changoSucursalIdRef.current
        : result.changomas[0]?.id || ''
      const nextVeaId = result.vea.some((s) => s.id === veaSucursalIdRef.current)
        ? veaSucursalIdRef.current
        : result.vea[0]?.id || ''
      setJumboSucursalId(nextJumboId)
      setChangoSucursalId(nextChangoId)
      setVeaSucursalId(nextVeaId)
      jumboSucursalIdRef.current = nextJumboId
      changoSucursalIdRef.current = nextChangoId
      veaSucursalIdRef.current = nextVeaId

      if (result.error) {
        setWarnings((w) => [...w.filter((x) => !x.includes('sucursales')), result.error!])
      }
      return {
        jumbo: result.jumbo.find((s) => s.id === nextJumboId),
        changomas: result.changomas.find((s) => s.id === nextChangoId),
        vea: result.vea.find((s) => s.id === nextVeaId),
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return {}
      setWarnings((w) => [
        ...w.filter((x) => !x.includes('sucursales')),
        err instanceof Error ? err.message : 'No se pudieron cargar sucursales',
      ])
      return {}
    } finally {
      if (!signal?.aborted) setLoadingStores(false)
    }
  }

  async function runSearch(q: string, signal?: AbortSignal, forceRefresh = false) {
    const trimmed = q.trim()
    if (!trimmed) {
      setError('Escribí un producto o marca para buscar.')
      return
    }

    const cp = cpRef.current.replace(/\D/g, '').slice(0, 8)
    const jumbo = jumboStoresRef.current.find((s) => s.id === jumboSucursalIdRef.current)
    const chango = changoStoresRef.current.find((s) => s.id === changoSucursalIdRef.current)
    const vea = veaStoresRef.current.find((s) => s.id === veaSucursalIdRef.current)
    try {
      localStorage.setItem(CP_STORAGE_KEY, cp)
      localStorage.setItem(
        SUCURSAL_STORAGE_KEY,
        JSON.stringify({
          jumbo: jumboSucursalIdRef.current,
          changomas: changoSucursalIdRef.current,
          vea: veaSucursalIdRef.current,
        }),
      )
    } catch {
      /* ignore */
    }

    const cacheKey = buildSearchCacheKey({
      query: trimmed,
      limit: limitRef.current,
      enrichPdp: enrichPdpRef.current,
      jumboSeller: jumbo?.sellerIds[0],
      changoSellers: chango?.sellerIds,
      veaSeller: vea?.sellerIds[0],
      jumboGeo: jumbo?.geoCoordinates,
      veaGeo: vea?.geoCoordinates,
    })

    const nextParams: Record<string, string> = { q: trimmed }
    if (cp) nextParams.cp = cp
    setSearchParams(nextParams, { replace: true })

    const warn: string[] = []
    if (!jumbo && !chango && !vea) {
      warn.push('Sin sucursal: precios públicos (pueden diferir de tu retiro en tienda).')
    } else {
      if (!jumbo) warn.push('Sin sucursal Jumbo: se usa precio de zona/público.')
      if (!chango) warn.push('Sin sucursal Chango Más: se usa precio de zona/público.')
      if (!vea) warn.push('Sin sucursal Vea: se usa precio de zona/público.')
    }

    if (!forceRefresh) {
      const cached = getSearchCache(cacheKey)
      if (cached) {
        setItems(cached.items)
        setLastQuery(trimmed)
        setLastCp(cp)
        setCacheSavedAt(cached.savedAt)
        setError(
          cached.items.length === 0
            ? cached.errorMessages.length
              ? cached.errorMessages.join(' · ')
              : 'Sin resultados. Probá otro término.'
            : null,
        )
        setWarnings([...warn, ...cached.errorMessages])
        setLoading(false)
        return
      }
    }

    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac

    const onOuterAbort = () => ac.abort()
    signal?.addEventListener('abort', onOuterAbort)
    if (signal?.aborted) ac.abort()

    setLoading(true)
    setError(null)
    setWarnings([])
    setCacheSavedAt(null)
    setItems([])

    try {
      const result = await searchAllStores({
        query: trimmed,
        limit: limitRef.current,
        enrichPdp: enrichPdpRef.current,
        postalCode: cp,
        postalCodeByStore: {
          jumbo: jumbo?.postalCode || cp,
          changomas: chango?.postalCode || cp,
          vea: vea?.postalCode || cp,
        },
        sellersByStore: {
          jumbo: jumbo?.sellerIds,
          changomas: chango?.sellerIds,
          vea: vea?.sellerIds,
        },
        geoByStore: {
          jumbo: jumbo?.geoCoordinates,
          vea: vea?.geoCoordinates,
        },
        promoSellerByStore: {
          jumbo: jumbo?.sellerIds[0] || undefined,
          vea: vea?.sellerIds[0] || undefined,
        },
        jumboPromoSellerId: jumbo?.sellerIds[0] || null,
        signal: ac.signal,
      })
      if (ac.signal.aborted) return
      const errorMessages = result.errors.map((e) => e.message)
      const savedAt = Date.now()
      setSearchCache(cacheKey, { items: result.items, errorMessages })
      setItems(result.items)
      setLastQuery(trimmed)
      setLastCp(cp)
      setCacheSavedAt(savedAt)
      setWarnings([...warn, ...errorMessages])
      if (result.items.length === 0) {
        setError(
          errorMessages.length ? errorMessages.join(' · ') : 'Sin resultados. Probá otro término.',
        )
      }
    } catch (err) {
      if (ac.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return
      setItems([])
      setCacheSavedAt(null)
      setError(err instanceof Error ? err.message : 'No se pudo buscar en las tiendas.')
    } finally {
      signal?.removeEventListener('abort', onOuterAbort)
      if (abortRef.current === ac) setLoading(false)
    }
  }

  useEffect(() => {
    const ac = new AbortController()
    void loadSucursales(initialCp, ac.signal).then(() => {
      if (initialQ.trim() && !ac.signal.aborted) void runSearch(initialQ, ac.signal)
    })
    return () => ac.abort()
  }, [])

  useEffect(() => {
    if (!cpReady) {
      setJumboStores([])
      setChangoStores([])
      setVeaStores([])
      return
    }
    const ac = new AbortController()
    const t = window.setTimeout(() => {
      void loadSucursales(cpDigits, ac.signal)
    }, 350)
    return () => {
      ac.abort()
      window.clearTimeout(t)
    }
  }, [cpDigits, cpReady])

  function handleExport() {
    if (!visible.length) return
    const stamp = new Date().toISOString().slice(0, 10)
    const safe = (lastQuery || 'precios').replace(/[^\w\-]+/g, '_').slice(0, 40)
    downloadCsv(`niva-comparador-${safe}-${stamp}.csv`, matchedRowsToCsv(visible))
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Comparar precios</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
          Jumbo, Chango Más y Vea por sucursal de retiro. Matching por EAN / nombre.
        </p>
      </div>

      <form
        className={panel('p-4 sm:p-5')}
        onSubmit={(e) => {
          e.preventDefault()
          void runSearch(query)
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem_7rem_auto] sm:items-end">
          <div>
            <label htmlFor="q" className={fieldLabel()}>
              Producto o marca
            </label>
            <input
              id="q"
              className={fieldInput()}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ej. aquarius pomelo"
              autoComplete="off"
            />
          </div>
          <div>
            <label htmlFor="cp" className={fieldLabel()}>
              CP (buscar sucursales)
            </label>
            <input
              id="cp"
              className={fieldInput(!cpReady ? 'border-warn' : undefined)}
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="ej. 5500"
              inputMode="numeric"
              autoComplete="postal-code"
            />
          </div>
          <div>
            <label htmlFor="limit" className={fieldLabel()}>
              Por tienda
            </label>
            <select
              id="limit"
              className={fieldInput()}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
            >
              {[6, 12, 24, 36].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={btnPrimary('h-11 w-full sm:w-auto')} disabled={loading}>
            {loading ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
            Buscar
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="suc-jumbo" className={fieldLabel()}>
              Sucursal Jumbo
            </label>
            <select
              id="suc-jumbo"
              className={fieldInput()}
              value={jumboSucursalId}
              onChange={(e) => setJumboSucursalId(e.target.value)}
              disabled={loadingStores || jumboStores.length === 0}
            >
              {jumboStores.length === 0 ? (
                <option value="">Ingresá un CP para listar</option>
              ) : (
                jumboStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                    {s.city ? ` · ${s.city}` : ''}
                  </option>
                ))
              )}
            </select>
            {selectedJumbo?.address ? (
              <p className="mt-1 text-xs text-muted">{selectedJumbo.address}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="suc-chango" className={fieldLabel()}>
              Sucursal Chango Más
            </label>
            <select
              id="suc-chango"
              className={fieldInput()}
              value={changoSucursalId}
              onChange={(e) => setChangoSucursalId(e.target.value)}
              disabled={loadingStores || changoStores.length === 0}
            >
              {changoStores.length === 0 ? (
                <option value="">{loadingStores ? 'Cargando…' : 'Ingresá un CP para listar'}</option>
              ) : (
                changoStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                    {s.distanceKm != null ? ` · ${s.distanceKm.toFixed(1)} km` : ''}
                  </option>
                ))
              )}
            </select>
            {selectedChango?.address ? (
              <p className="mt-1 text-xs text-muted">
                {selectedChango.address}
                {selectedChango.city ? `, ${selectedChango.city}` : ''}
              </p>
            ) : null}
          </div>
          <div>
            <label htmlFor="suc-vea" className={fieldLabel()}>
              Sucursal Vea
            </label>
            <select
              id="suc-vea"
              className={fieldInput()}
              value={veaSucursalId}
              onChange={(e) => setVeaSucursalId(e.target.value)}
              disabled={loadingStores || veaStores.length === 0}
            >
              {veaStores.length === 0 ? (
                <option value="">{loadingStores ? 'Cargando…' : 'Ingresá un CP para listar'}</option>
              ) : (
                veaStores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                    {s.distanceKm != null ? ` · ${s.distanceKm.toFixed(1)} km` : s.city ? ` · ${s.city}` : ''}
                  </option>
                ))
              )}
            </select>
            {selectedVea?.address ? (
              <p className="mt-1 text-xs text-muted">
                {selectedVea.address}
                {selectedVea.city ? `, ${selectedVea.city}` : ''}
              </p>
            ) : null}
          </div>
        </div>

        <p className="mt-3 text-xs text-muted">
          El CP solo lista sucursales cercanas. El precio sale del seller de la sucursal elegida.
          “Ver” en Jumbo/Chango/Vea no lleva tu sucursal: elegila también en su web.
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <label className="flex items-start gap-2 text-sm text-muted">
            <input
              type="checkbox"
              className="mt-1 accent-brand"
              checked={enrichPdp}
              onChange={(e) => setEnrichPdp(e.target.checked)}
            />
            <span>Leer fichas para confirmar promo (no usamos clusters “surtido” a ciegas)</span>
          </label>
          <label className="flex items-start gap-2 text-sm text-muted">
            <input
              type="checkbox"
              className="mt-1 accent-brand"
              checked={onlyPaired}
              onChange={(e) => setOnlyPaired(e.target.checked)}
            />
            <span>Solo productos matcheados en 2+ tiendas</span>
          </label>
        </div>
      </form>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1 text-sm text-muted">
          {items.length > 0 ? (
            <>
              <p>
                <span className="font-semibold text-ink">{stats.paired}</span> cruces
                <span className="text-muted">
                  {' '}
                  ({stats.byEan} EAN · {stats.byNombre} nombre) · {stats.solo} solo 1 tienda
                </span>
              </p>
              {(lastQuery || lastCp) && (
                <p className="text-xs">
                  {lastQuery ? `“${lastQuery}”` : ''}
                  {lastQuery && lastCp ? ' · ' : ''}
                  {lastCp ? `CP ${lastCp}` : ''}
                </p>
              )}
              {cacheSavedAt != null && (
                <p className="text-xs">
                  Cache {cacheAgeLabel(cacheSavedAt)} · se renueva solo a los{' '}
                  {Math.round(SEARCH_CACHE_TTL_MS / 60_000)} min o con Actualizar
                </p>
              )}
            </>
          ) : (
            <p>Sin resultados todavía</p>
          )}
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <button
            type="button"
            className={btnGhost('w-full sm:w-auto')}
            disabled={!lastQuery || loading}
            onClick={() => void runSearch(lastQuery || query, undefined, true)}
            title="Vuelve a consultar las tiendas (ignora el cache)"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <button
            type="button"
            className={btnGhost('w-full sm:w-auto')}
            disabled={!visible.length || loading}
            onClick={handleExport}
          >
            <Download className="size-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {warnings.length > 0 && !error && (
        <div className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
          {warnings.join(' · ')}
        </div>
      )}

      {loading && items.length === 0 && (
        <div className={panel('px-4 py-12 text-center text-muted')}>
          <span className="inline-flex items-center gap-2">
            <LoaderCircle className="size-4 animate-spin" />
            Consultando Jumbo, Chango Más y Vea…
          </span>
        </div>
      )}

      {!loading && visible.length === 0 && !error && (
        <div className={panel('px-4 py-12 text-center text-muted')}>
          {items.length && onlyPaired
            ? 'No hubo cruces entre tiendas. Desactivá el filtro o ampliá la búsqueda.'
            : 'Buscá un producto para empezar.'}
        </div>
      )}

      {visible.length > 0 && (
        <div className="flex flex-col gap-3 sm:gap-4">
          {visible.map((row) => (
            <ComparisonCard key={row.id} row={row} />
          ))}
        </div>
      )}
    </div>
  )
}
