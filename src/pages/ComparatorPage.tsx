import { Download, ExternalLink, LoaderCircle, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { downloadCsv, matchedRowsToCsv } from '../lib/csv'
import { matchProducts, matchStats, type MatchedRow } from '../lib/match'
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

function StorePriceCell({
  product,
  isBest,
  showName,
}: {
  product: StoreProduct | undefined
  isBest: boolean
  showName?: boolean
}) {
  if (!product) {
    return <span className="text-muted">—</span>
  }
  if (!product.disponible) {
    return (
      <div className="space-y-1">
        {showName ? (
          <p className="text-xs leading-snug text-muted">{product.nombre}</p>
        ) : null}
        <p className="text-xs font-semibold text-warn">Sin stock en tu zona</p>
        {product.link ? (
          <a
            href={product.link}
            target="_blank"
            rel="noreferrer"
            title="En la web elegí tu CP/zona para ver el mismo precio"
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            Ver
            <ExternalLink className="size-3.5" />
          </a>
        ) : null}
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
    <div className="space-y-1">
      {showName ? (
        <p className="text-xs leading-snug text-muted">{product.nombre}</p>
      ) : null}
      <p
        className={
          isBest
            ? 'font-bold tabular-nums text-ok'
            : 'font-semibold tabular-nums text-ink'
        }
      >
        {formatArs(effective ?? shelf)}
        {isBest ? ' ★' : ''}
      </p>
      {isFixedOffer ? (
        <p className="text-xs font-semibold tabular-nums text-brand-dark">
          antes {formatArs(product.precio_lista)} · {product.promo!.tipo}
          {product.promo!.aproximado ? ' ~' : ''}
        </p>
      ) : isNxMPromo ? (
        <p className="text-xs font-semibold tabular-nums text-brand-dark">
          Llevando {product.promo!.minQty} · góndola {formatArs(shelf)} ·{' '}
          {product.promo!.tipo}
          {product.promo!.aproximado ? ' ~' : ''}
        </p>
      ) : product.promo ? (
        <p className="text-xs font-semibold text-brand-dark">
          {product.promo.tipo}
          {product.promo.aproximado ? ' ~' : ''}
        </p>
      ) : null}
      {product.link ? (
        <a
          href={product.link}
          target="_blank"
          rel="noreferrer"
          title="En la web elegí tu CP/zona para ver el mismo precio"
          className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
        >
          Ver
          <ExternalLink className="size-3.5" />
        </a>
      ) : null}
    </div>
  )
}

function kindLabel(kind: MatchedRow['kind']) {
  if (kind === 'ean') return 'EAN'
  if (kind === 'nombre') return 'Nombre'
  return 'Solo 1 tienda'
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

  async function runSearch(q: string, signal?: AbortSignal) {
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

    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac

    const onOuterAbort = () => ac.abort()
    signal?.addEventListener('abort', onOuterAbort)
    if (signal?.aborted) ac.abort()

    setLoading(true)
    setError(null)
    setWarnings([])
    setItems([])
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
      setItems(result.items)
      setLastQuery(trimmed)
      setLastCp(cp)
      setWarnings([...warn, ...result.errors.map((e) => e.message)])
      if (result.items.length === 0) {
        setError(
          result.errors.length
            ? result.errors.map((e) => e.message).join(' · ')
            : 'Sin resultados. Probá otro término.',
        )
      }
    } catch (err) {
      if (ac.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) return
      setItems([])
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {items.length > 0
            ? `${stats.paired} cruces (${stats.byEan} EAN · ${stats.byNombre} nombre) · ${stats.solo} solo 1 tienda${
                lastQuery ? ` · “${lastQuery}”` : ''
              }${lastCp ? ` · CP ${lastCp}` : ''}${
                selectedJumbo || selectedChango || selectedVea
                  ? ` · ${[selectedJumbo?.nombre, selectedChango?.nombre, selectedVea?.nombre].filter(Boolean).join(' / ')}`
                  : ' · sin sucursal'
              }`
            : 'Sin resultados todavía'}
        </p>
        <button
          type="button"
          className={btnGhost()}
          disabled={!visible.length || loading}
          onClick={handleExport}
        >
          <Download className="size-4" />
          Exportar CSV
        </button>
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

      <div className={panel('overflow-hidden')}>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-line bg-cream/50 text-xs font-semibold uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3">Producto</th>
                <th className="px-4 py-3">Match</th>
                <th className="px-4 py-3">Jumbo</th>
                <th className="px-4 py-3">Chango Más</th>
                <th className="px-4 py-3">Vea</th>
                <th className="px-4 py-3 text-right">Ahorro</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    <span className="inline-flex items-center gap-2">
                      <LoaderCircle className="size-4 animate-spin" />
                      Consultando Jumbo, Chango Más y Vea…
                    </span>
                  </td>
                </tr>
              )}
              {!loading && visible.length === 0 && !error && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    {items.length && onlyPaired
                      ? 'No hubo cruces entre tiendas. Desactivá el filtro o ampliá la búsqueda.'
                      : 'Buscá un producto para empezar.'}
                  </td>
                </tr>
              )}
              {visible.map((row) => {
                const best = row.mejorTienda
                const names = [
                  row.byStore.jumbo?.nombre,
                  row.byStore.changomas?.nombre,
                  row.byStore.vea?.nombre,
                ]
                  .filter(Boolean)
                  .map((n) => n!.trim().toLowerCase())
                const namesDiffer = names.length >= 2 && new Set(names).size > 1
                return (
                  <tr key={row.id} className="border-b border-line/70 last:border-0">
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold text-ink">{row.nombre}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {row.marca}
                        {row.ean ? ` · EAN ${row.ean}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <span
                        className={
                          row.kind === 'ean'
                            ? 'inline-flex rounded-lg bg-ok-soft px-2 py-1 text-xs font-semibold text-ok'
                            : row.kind === 'nombre'
                              ? 'inline-flex rounded-lg bg-brand-soft px-2 py-1 text-xs font-semibold text-brand-dark'
                              : 'inline-flex rounded-lg bg-cream px-2 py-1 text-xs font-semibold text-muted'
                        }
                      >
                        {kindLabel(row.kind)}
                      </span>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StorePriceCell
                        product={row.byStore.jumbo}
                        isBest={best === 'jumbo' && row.kind !== 'solo'}
                        showName={namesDiffer}
                      />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StorePriceCell
                        product={row.byStore.changomas}
                        isBest={best === 'changomas' && row.kind !== 'solo'}
                        showName={namesDiffer}
                      />
                    </td>
                    <td className="px-4 py-3 align-top">
                      <StorePriceCell
                        product={row.byStore.vea}
                        isBest={best === 'vea' && row.kind !== 'solo'}
                        showName={namesDiffer}
                      />
                    </td>
                    <td className="px-4 py-3 align-top text-right">
                      {row.ahorro != null && row.ahorro > 0 ? (
                        <div>
                          <p className="font-bold tabular-nums text-ok">{formatArs(row.ahorro)}</p>
                          <p className="text-xs text-muted">
                            mejor en {best ? STORES[best as StoreId].nombre : '—'}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
