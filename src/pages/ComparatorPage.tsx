import {
  Check,
  ChevronDown,
  ExternalLink,
  Link2,
  LoaderCircle,
  Plus,
  RefreshCw,
  Search,
  Share2,
  SlidersHorizontal,
  Unlink,
  X,
} from 'lucide-react'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ProductThumb } from '../components/ProductThumb'
import { SucursalCombobox } from '../components/SucursalCombobox'
import { addFromMatchedRow } from '../lib/cart'
import {
  NIVA_CATEGORIES,
  nivaCategoryName,
  type NivaCategoryId,
} from '../lib/categories'
import {
  canLinkRows,
  linkMatchedRows,
  readManualLinks,
  unlinkMatchedRow,
  type ManualLinkGroup,
} from '../lib/manualLinks'
import { matchProducts, matchStats, type MatchedRow } from '../lib/match'
import {
  buildSearchCacheKey,
  cacheAgeLabel,
  getSearchCache,
  SEARCH_CACHE_TTL_MS,
  setSearchCache,
} from '../lib/searchCache'
import {
  buildComparisonSearchParams,
  comparisonShareHref,
  parseComparisonSearchParams,
  shareOrCopyLink,
} from '../lib/shareComparison'
import { APP_NAME } from '../lib/brand'
import {
  persistEnabledStores,
  readEnabledStores,
  readFiltersOpen,
  readStoredCp,
  readStoredSucursalIds,
  writeFiltersOpen,
  writeStoredCp,
  writeStoredSucursalIds,
} from '../lib/prefs'
import { listAllSucursales, type Sucursal } from '../lib/stores'
import {
  effectiveUnitPrice,
  formatArs,
  searchAllStores,
  STORE_IDS,
  STORES,
  type StoreId,
  type StoreProduct,
} from '../lib/vtex'
import { btnGhost, btnPrimary, fieldInput, fieldLabel, panel } from '../lib/ui'

function kindLabel(kind: MatchedRow['kind']) {
  if (kind === 'ean') return 'EAN'
  if (kind === 'nombre') return 'Nombre'
  if (kind === 'manual') return 'Manual'
  return 'Solo 1 tienda'
}

function kindBadgeClass(kind: MatchedRow['kind']) {
  if (kind === 'ean') return 'bg-ok-soft text-ok'
  if (kind === 'nombre') return 'bg-brand-soft text-brand-dark'
  if (kind === 'manual') return 'bg-warn-soft text-warn'
  return 'bg-cream text-muted'
}

function StorePriceRow({
  storeId,
  product,
  isBest,
  showName,
  isLoading,
}: {
  storeId: StoreId
  product: StoreProduct | undefined
  isBest: boolean
  showName?: boolean
  isLoading?: boolean
}) {
  const storeName = STORES[storeId].nombre

  if (!product) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
        <span className="text-sm font-semibold text-muted">{storeName}</span>
        {isLoading ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <LoaderCircle className="size-3.5 animate-spin" />
            Cargando
          </span>
        ) : (
          <span className="text-sm text-muted">—</span>
        )}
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

const ComparisonCard = memo(function ComparisonCard({
  row,
  enabledStores,
  loadingStores,
  linkingFromId,
  linkTargetable,
  onStartLink,
  onCompleteLink,
  onCancelLink,
  onUnlink,
}: {
  row: MatchedRow
  enabledStores: StoreId[]
  loadingStores: Partial<Record<StoreId, boolean>>
  linkingFromId: string | null
  linkTargetable: boolean
  onStartLink: (row: MatchedRow) => void
  onCompleteLink: (row: MatchedRow) => void
  onCancelLink: () => void
  onUnlink: (row: MatchedRow) => void
}) {
  const [added, setAdded] = useState(false)
  const best = row.mejorTienda
  const names = enabledStores
    .map((id) => row.byStore[id]?.nombre)
    .filter(Boolean)
    .map((n) => n!.trim().toLowerCase())
  const namesDiffer = names.length >= 2 && new Set(names).size > 1
  const showBest = Boolean(best) && row.kind !== 'solo' && enabledStores.includes(best!)
  const canAdd = enabledStores.some((id) => {
    const p = row.byStore[id]
    return p != null && p.disponible && effectiveUnitPrice(p) != null
  })
  const isLinkSource = linkingFromId === row.id
  const linking = Boolean(linkingFromId)

  function handleAdd() {
    if (!canAdd) return
    addFromMatchedRow(row, 1)
    setAdded(true)
    window.setTimeout(() => setAdded(false), 1200)
  }

  return (
    <article
      className={panel(
        `overflow-hidden transition ${
          isLinkSource
            ? 'ring-2 ring-brand'
            : linkTargetable
              ? 'ring-2 ring-ok/50'
              : linking && !isLinkSource
                ? 'opacity-45'
                : ''
        }`,
      )}
    >
      <header className="border-b border-line px-3 py-3 sm:px-5">
        <div className="flex items-start gap-3">
          <ProductThumb src={row.imagen} alt={row.nombre} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-semibold leading-snug text-ink sm:text-lg">
                {row.nombre}
              </h2>
              <span
                className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold uppercase tracking-wide sm:text-[11px] ${kindBadgeClass(row.kind)}`}
              >
                {kindLabel(row.kind)}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              {row.marca}
              {row.ean ? ` · EAN ${row.ean}` : ''}
              {row.categoriaNiva ? ` · ${nivaCategoryName(row.categoriaNiva)}` : ''}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {canAdd ? (
                <button
                  type="button"
                  className={btnGhost('h-8 px-2.5 text-xs')}
                  onClick={handleAdd}
                >
                  <Plus className="size-3.5" />
                  {added ? 'Agregado' : 'Agregar'}
                </button>
              ) : null}
              {row.kind === 'manual' ? (
                <button
                  type="button"
                  className={btnGhost('h-8 px-2.5 text-xs')}
                  onClick={() => onUnlink(row)}
                  title="Quitar unión manual"
                >
                  <Unlink className="size-3.5" />
                  Separar
                </button>
              ) : null}
              {isLinkSource ? (
                <button
                  type="button"
                  className={btnGhost('h-8 px-2.5 text-xs')}
                  onClick={onCancelLink}
                >
                  <X className="size-3.5" />
                  Cancelar
                </button>
              ) : linkTargetable ? (
                <button
                  type="button"
                  className={btnPrimary('h-8 px-2.5 text-xs')}
                  onClick={() => onCompleteLink(row)}
                >
                  <Link2 className="size-3.5" />
                  Unir acá
                </button>
              ) : !linking ? (
                <button
                  type="button"
                  className={btnGhost('h-8 px-2.5 text-xs')}
                  onClick={() => onStartLink(row)}
                  title="Unir con otro producto de otra tienda"
                >
                  <Link2 className="size-3.5" />
                  Unir
                </button>
              ) : null}
            </div>
          </div>
        </div>
        {isLinkSource ? (
          <p className="mt-2 text-sm font-medium text-brand-dark">
            Elegí otra fila (otra tienda) para unir este producto.
          </p>
        ) : null}
        {row.ahorro != null && row.ahorro > 0 && showBest ? (
          <p className="mt-2 text-sm font-semibold text-ok">
            Ahorrás {formatArs(row.ahorro)} eligiendo {STORES[best as StoreId].nombre}
          </p>
        ) : null}
      </header>

      <div className="divide-y divide-line/80 px-1.5 py-1.5 sm:px-2">
        {enabledStores.map((id) => (
          <StorePriceRow
            key={id}
            storeId={id}
            product={row.byStore[id]}
            isBest={showBest && best === id}
            showName={namesDiffer}
            isLoading={Boolean(loadingStores[id])}
          />
        ))}
      </div>
    </article>
  )
})

/** Estado local: tipear acá no re-renderiza las cards de resultados. */
const ProductQueryInput = memo(function ProductQueryInput({
  defaultValue,
}: {
  defaultValue: string
}) {
  const [value, setValue] = useState(defaultValue)
  return (
    <input
      id="q"
      name="product-q"
      className={fieldInput()}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      placeholder="ej. aquarius pomelo"
      autoComplete="off"
      enterKeyHint="search"
      inputMode="search"
    />
  )
})

export function ComparatorPage() {
  const [, setSearchParams] = useSearchParams()
  const sharedBoot = useRef(parseComparisonSearchParams(new URLSearchParams(window.location.search))).current
  const storedSucursales = readStoredSucursalIds()
  const initialQ = sharedBoot.q
  const initialSucursales = {
    jumbo: sharedBoot.sucursales.jumbo || storedSucursales.jumbo,
    changomas: sharedBoot.sucursales.changomas || storedSucursales.changomas,
    vea: sharedBoot.sucursales.vea || storedSucursales.vea,
    coto: sharedBoot.sucursales.coto || storedSucursales.coto,
    carrefour: sharedBoot.sucursales.carrefour || storedSucursales.carrefour,
    atomo: sharedBoot.sucursales.atomo || storedSucursales.atomo,
    blowmax: sharedBoot.sucursales.blowmax || storedSucursales.blowmax,
  }
  /** CP efectivo: sale de la sucursal elegida (ya no se pide al usuario). */
  const [postalCode, setPostalCode] = useState(sharedBoot.cp || readStoredCp())
  const [limit, setLimit] = useState(sharedBoot.limit || 12)
  /** On por defecto: Chango lee fichas para promos “llevando N” (más lento). */
  const [enrichPdp, setEnrichPdp] = useState(true)
  const [onlyPaired, setOnlyPaired] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState<NivaCategoryId | 'all'>('all')
  const [filtersOpen, setFiltersOpen] = useState(() => readFiltersOpen())
  const [enabledStores, setEnabledStores] = useState<StoreId[]>(
    () => sharedBoot.stores || readEnabledStores(),
  )
  const [loading, setLoading] = useState(false)
  const [loadingStores, setLoadingStores] = useState(false)
  /** Tiendas aún consultando en la búsqueda actual (spinner por precio). */
  const [storeLoading, setStoreLoading] = useState<Partial<Record<StoreId, boolean>>>({})
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [items, setItems] = useState<StoreProduct[]>([])
  const [lastQuery, setLastQuery] = useState('')
  const [lastCp, setLastCp] = useState('')
  /** Si hay resultados en cache: timestamp de cuando se guardaron. */
  const [cacheSavedAt, setCacheSavedAt] = useState<number | null>(null)
  const [shareFeedback, setShareFeedback] = useState<'shared' | 'copied' | null>(null)
  const [manualLinks, setManualLinks] = useState<ManualLinkGroup[]>(() => readManualLinks())
  const [linkingFromId, setLinkingFromId] = useState<string | null>(null)
  const [jumboStores, setJumboStores] = useState<Sucursal[]>([])
  const [changoStores, setChangoStores] = useState<Sucursal[]>([])
  const [veaStores, setVeaStores] = useState<Sucursal[]>([])
  const [cotoStores, setCotoStores] = useState<Sucursal[]>([])
  const [carrefourStores, setCarrefourStores] = useState<Sucursal[]>([])
  const [atomoStores, setAtomoStores] = useState<Sucursal[]>([])
  const [blowmaxStores, setBlowmaxStores] = useState<Sucursal[]>([])
  const [jumboSucursalId, setJumboSucursalId] = useState(initialSucursales.jumbo)
  const [changoSucursalId, setChangoSucursalId] = useState(initialSucursales.changomas)
  const [veaSucursalId, setVeaSucursalId] = useState(initialSucursales.vea)
  const [cotoSucursalId, setCotoSucursalId] = useState(initialSucursales.coto)
  const [carrefourSucursalId, setCarrefourSucursalId] = useState(initialSucursales.carrefour)
  const [atomoSucursalId, setAtomoSucursalId] = useState(initialSucursales.atomo)
  const [blowmaxSucursalId, setBlowmaxSucursalId] = useState(initialSucursales.blowmax)
  const abortRef = useRef<AbortController | null>(null)
  const storesHydratedRef = useRef(false)
  const pendingShareQueryRef = useRef(initialQ)
  const enrichPdpRef = useRef(enrichPdp)
  const limitRef = useRef(limit)
  const cpRef = useRef(postalCode)
  const enabledStoresRef = useRef(enabledStores)
  const jumboSucursalIdRef = useRef(jumboSucursalId)
  const changoSucursalIdRef = useRef(changoSucursalId)
  const veaSucursalIdRef = useRef(veaSucursalId)
  const cotoSucursalIdRef = useRef(cotoSucursalId)
  const carrefourSucursalIdRef = useRef(carrefourSucursalId)
  const atomoSucursalIdRef = useRef(atomoSucursalId)
  const blowmaxSucursalIdRef = useRef(blowmaxSucursalId)
  const jumboStoresRef = useRef(jumboStores)
  const changoStoresRef = useRef(changoStores)
  const veaStoresRef = useRef(veaStores)
  const cotoStoresRef = useRef(cotoStores)
  const carrefourStoresRef = useRef(carrefourStores)
  const atomoStoresRef = useRef(atomoStores)
  const blowmaxStoresRef = useRef(blowmaxStores)
  enrichPdpRef.current = enrichPdp
  limitRef.current = limit
  cpRef.current = postalCode
  enabledStoresRef.current = enabledStores
  jumboSucursalIdRef.current = jumboSucursalId
  changoSucursalIdRef.current = changoSucursalId
  veaSucursalIdRef.current = veaSucursalId
  cotoSucursalIdRef.current = cotoSucursalId
  carrefourSucursalIdRef.current = carrefourSucursalId
  atomoSucursalIdRef.current = atomoSucursalId
  blowmaxSucursalIdRef.current = blowmaxSucursalId
  jumboStoresRef.current = jumboStores
  changoStoresRef.current = changoStores
  veaStoresRef.current = veaStores
  cotoStoresRef.current = cotoStores
  carrefourStoresRef.current = carrefourStores
  atomoStoresRef.current = atomoStores
  blowmaxStoresRef.current = blowmaxStores

  const matched = useMemo(() => {
    const enabled = new Set(enabledStores)
    return matchProducts(
      items.filter((p) => enabled.has(p.storeId)),
      manualLinks,
    )
  }, [items, enabledStores, manualLinks])
  const linkingFrom = useMemo(
    () => (linkingFromId ? matched.find((r) => r.id === linkingFromId) || null : null),
    [linkingFromId, matched],
  )
  const categoriesInResults = useMemo(() => {
    const present = new Set(matched.map((r) => r.categoriaNiva))
    return NIVA_CATEGORIES.filter((c) => present.has(c.id))
  }, [matched])
  const visible = useMemo(() => {
    let rows = matched
    if (onlyPaired) rows = rows.filter((r) => r.kind !== 'solo')
    if (categoryFilter !== 'all') {
      rows = rows.filter((r) => r.categoriaNiva === categoryFilter)
    }
    return rows
  }, [matched, onlyPaired, categoryFilter])
  const stats = useMemo(() => matchStats(matched), [matched])
  const selectedJumbo = jumboStores.find((s) => s.id === jumboSucursalId)
  const selectedChango = changoStores.find((s) => s.id === changoSucursalId)
  const selectedVea = veaStores.find((s) => s.id === veaSucursalId)
  const selectedCoto = cotoStores.find((s) => s.id === cotoSucursalId)
  const selectedCarrefour = carrefourStores.find((s) => s.id === carrefourSucursalId)
  const selectedAtomo = atomoStores.find((s) => s.id === atomoSucursalId)

  const filtersSummary = useMemo(() => {
    const storeNames = enabledStores.map((id) => STORES[id].nombre)
    const sucursales = [
      enabledStores.includes('jumbo') ? selectedJumbo?.nombre : null,
      enabledStores.includes('changomas') ? selectedChango?.nombre : null,
      enabledStores.includes('vea') ? selectedVea?.nombre : null,
      enabledStores.includes('coto') ? selectedCoto?.nombre : null,
      enabledStores.includes('carrefour') ? selectedCarrefour?.nombre : null,
      enabledStores.includes('atomo') ? selectedAtomo?.nombre : null,
    ].filter(Boolean) as string[]
    const storesPart =
      storeNames.length === STORE_IDS.length
        ? 'Todos los supers'
        : storeNames.length
          ? storeNames.join(', ')
          : 'Sin supers'
    const branchPart = sucursales.length
      ? sucursales.length <= 2
        ? sucursales.join(' · ')
        : `${sucursales.slice(0, 2).join(' · ')} +${sucursales.length - 2}`
      : null
    return branchPart ? `${storesPart} · ${branchPart}` : storesPart
  }, [
    enabledStores,
    selectedJumbo,
    selectedChango,
    selectedVea,
    selectedCoto,
    selectedCarrefour,
    selectedAtomo,
  ])

  function toggleFiltersOpen() {
    setFiltersOpen((prev) => {
      const next = !prev
      writeFiltersOpen(next)
      return next
    })
  }

  function applySucursalCp(s?: Sucursal) {
    const cp = (s?.postalCode || '').replace(/\D/g, '').slice(0, 8)
    if (cp.length >= 4) {
      setPostalCode(cp)
      cpRef.current = cp
      writeStoredCp(cp)
    }
  }

  async function loadSucursales(signal?: AbortSignal): Promise<{
    jumbo?: Sucursal
    changomas?: Sucursal
    vea?: Sucursal
    coto?: Sucursal
    carrefour?: Sucursal
    atomo?: Sucursal
    blowmax?: Sucursal
  }> {
    setLoadingStores(true)
    try {
      const result = await listAllSucursales({ signal })
      if (signal?.aborted) return {}
      setJumboStores(result.jumbo)
      setChangoStores(result.changomas)
      setVeaStores(result.vea)
      setCotoStores(result.coto)
      setCarrefourStores(result.carrefour)
      setAtomoStores(result.atomo)
      setBlowmaxStores(result.blowmax)
      jumboStoresRef.current = result.jumbo
      changoStoresRef.current = result.changomas
      veaStoresRef.current = result.vea
      cotoStoresRef.current = result.coto
      carrefourStoresRef.current = result.carrefour
      atomoStoresRef.current = result.atomo
      blowmaxStoresRef.current = result.blowmax

      const nextJumboId = result.jumbo.some((s) => s.id === jumboSucursalIdRef.current)
        ? jumboSucursalIdRef.current
        : result.jumbo[0]?.id || ''
      const nextChangoId = result.changomas.some((s) => s.id === changoSucursalIdRef.current)
        ? changoSucursalIdRef.current
        : result.changomas[0]?.id || ''
      const nextVeaId = result.vea.some((s) => s.id === veaSucursalIdRef.current)
        ? veaSucursalIdRef.current
        : result.vea[0]?.id || ''
      const nextCotoId = result.coto.some((s) => s.id === cotoSucursalIdRef.current)
        ? cotoSucursalIdRef.current
        : result.coto[0]?.id || ''
      const nextCarrefourId = result.carrefour.some((s) => s.id === carrefourSucursalIdRef.current)
        ? carrefourSucursalIdRef.current
        : result.carrefour[0]?.id || ''
      const nextAtomoId = result.atomo.some((s) => s.id === atomoSucursalIdRef.current)
        ? atomoSucursalIdRef.current
        : result.atomo[0]?.id || ''
      const nextBlowmaxId = result.blowmax.some((s) => s.id === blowmaxSucursalIdRef.current)
        ? blowmaxSucursalIdRef.current
        : result.blowmax[0]?.id || ''
      setJumboSucursalId(nextJumboId)
      setChangoSucursalId(nextChangoId)
      setVeaSucursalId(nextVeaId)
      setCotoSucursalId(nextCotoId)
      setCarrefourSucursalId(nextCarrefourId)
      setAtomoSucursalId(nextAtomoId)
      setBlowmaxSucursalId(nextBlowmaxId)
      jumboSucursalIdRef.current = nextJumboId
      changoSucursalIdRef.current = nextChangoId
      veaSucursalIdRef.current = nextVeaId
      cotoSucursalIdRef.current = nextCotoId
      carrefourSucursalIdRef.current = nextCarrefourId
      atomoSucursalIdRef.current = nextAtomoId
      blowmaxSucursalIdRef.current = nextBlowmaxId

      if (result.error) {
        setWarnings((w) => [...w.filter((x) => !x.includes('sucursales')), result.error!])
      }
      storesHydratedRef.current = true
      return {
        jumbo: result.jumbo.find((s) => s.id === nextJumboId),
        changomas: result.changomas.find((s) => s.id === nextChangoId),
        vea: result.vea.find((s) => s.id === nextVeaId),
        coto: result.coto.find((s) => s.id === nextCotoId),
        carrefour: result.carrefour.find((s) => s.id === nextCarrefourId),
        atomo: result.atomo.find((s) => s.id === nextAtomoId),
        blowmax: result.blowmax.find((s) => s.id === nextBlowmaxId),
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return {}
      storesHydratedRef.current = true
      setWarnings((w) => [
        ...w.filter((x) => !x.includes('sucursales')),
        err instanceof Error ? err.message : 'No se pudieron cargar sucursales',
      ])
      return {}
    } finally {
      if (!signal?.aborted) setLoadingStores(false)
    }
  }

  function currentShareState(q = lastQuery || initialQ) {
    return {
      q,
      cp: cpRef.current,
      stores: enabledStoresRef.current,
      sucursales: {
        jumbo: jumboSucursalIdRef.current,
        changomas: changoSucursalIdRef.current,
        vea: veaSucursalIdRef.current,
        coto: cotoSucursalIdRef.current,
        carrefour: carrefourSucursalIdRef.current,
        atomo: atomoSucursalIdRef.current,
        blowmax: blowmaxSucursalIdRef.current,
      },
      limit: limitRef.current,
    }
  }

  function syncShareUrl(q = lastQuery || initialQ) {
    setSearchParams(buildComparisonSearchParams(currentShareState(q)), { replace: true })
  }

  async function handleShareLink() {
    const q = lastQuery || initialQ
    const state = currentShareState(q)
    const href = comparisonShareHref(state)
    syncShareUrl(q)
    const result = await shareOrCopyLink({
      href,
      title: q ? `${APP_NAME}: ${q}` : APP_NAME,
      text: q
        ? `Compará precios de “${q}” en Jumbo, Chango Más, Vea, Coto, Carrefour y Átomo`
        : 'Compará precios de supermercado',
    })
    if (result === 'cancelled') return
    if (result === 'shared' || result === 'copied' || result === 'prompted') {
      setShareFeedback(result === 'shared' ? 'shared' : 'copied')
      window.setTimeout(() => setShareFeedback(null), 1600)
    }
  }

  async function runSearch(q: string, signal?: AbortSignal, forceRefresh = false) {
    const trimmed = q.trim()
    if (!trimmed) {
      setError('Escribí un producto o marca para buscar.')
      return
    }

    const cp = cpRef.current.replace(/\D/g, '').slice(0, 8)
    const enabled = enabledStoresRef.current
    if (enabled.length === 0) {
      setError('Elegí al menos un supermercado.')
      return
    }

    setCategoryFilter('all')

    const jumbo = enabled.includes('jumbo')
      ? jumboStoresRef.current.find((s) => s.id === jumboSucursalIdRef.current)
      : undefined
    const chango = enabled.includes('changomas')
      ? changoStoresRef.current.find((s) => s.id === changoSucursalIdRef.current)
      : undefined
    const vea = enabled.includes('vea')
      ? veaStoresRef.current.find((s) => s.id === veaSucursalIdRef.current)
      : undefined
    const coto = enabled.includes('coto')
      ? cotoStoresRef.current.find((s) => s.id === cotoSucursalIdRef.current)
      : undefined
    const carrefour = enabled.includes('carrefour')
      ? carrefourStoresRef.current.find((s) => s.id === carrefourSucursalIdRef.current)
      : undefined
    const atomo = enabled.includes('atomo')
      ? atomoStoresRef.current.find((s) => s.id === atomoSucursalIdRef.current)
      : undefined
    const blowmax = enabled.includes('blowmax')
      ? blowmaxStoresRef.current.find((s) => s.id === blowmaxSucursalIdRef.current)
      : undefined
    writeStoredCp(cp)
    writeStoredSucursalIds({
      jumbo: jumboSucursalIdRef.current,
      changomas: changoSucursalIdRef.current,
      vea: veaSucursalIdRef.current,
      coto: cotoSucursalIdRef.current,
      carrefour: carrefourSucursalIdRef.current,
      atomo: atomoSucursalIdRef.current,
      blowmax: blowmaxSucursalIdRef.current,
    })
    persistEnabledStores(enabled)

    const cacheKey = buildSearchCacheKey({
      query: trimmed,
      limit: limitRef.current,
      enrichPdp: enrichPdpRef.current,
      stores: enabled,
      jumboSeller: jumbo?.sellerIds[0],
      changoSellers: chango?.sellerIds,
      veaSeller: vea?.sellerIds[0],
      cotoStore: coto?.sellerIds[0],
      carrefourSeller: carrefour?.sellerIds[0],
      atomoStore: atomo?.sellerIds[0],
      blowmaxStore: blowmax?.sellerIds[0],
      jumboGeo: jumbo?.geoCoordinates,
      veaGeo: vea?.geoCoordinates,
    })

    setSearchParams(buildComparisonSearchParams(currentShareState(trimmed)), { replace: true })

    const warn: string[] = []
    const selected = [
      enabled.includes('jumbo') ? jumbo : null,
      enabled.includes('changomas') ? chango : null,
      enabled.includes('vea') ? vea : null,
      enabled.includes('coto') ? coto : null,
      enabled.includes('carrefour') ? carrefour : null,
      enabled.includes('atomo') ? atomo : null,
      enabled.includes('blowmax') ? blowmax : null,
    ].filter((s) => s !== null)
    const anyMissing =
      (enabled.includes('jumbo') && !jumbo) ||
      (enabled.includes('changomas') && !chango) ||
      (enabled.includes('vea') && !vea) ||
      (enabled.includes('coto') && !coto) ||
      (enabled.includes('carrefour') && !carrefour) ||
      (enabled.includes('atomo') && !atomo) ||
      (enabled.includes('blowmax') && !blowmax)
    if (selected.length === 0 && enabled.length > 0) {
      warn.push('Sin sucursal: precios públicos (pueden diferir de tu retiro en tienda).')
    } else if (anyMissing) {
      if (enabled.includes('jumbo') && !jumbo) {
        warn.push('Sin sucursal Jumbo: se usa precio de zona/público.')
      }
      if (enabled.includes('changomas') && !chango) {
        warn.push('Sin sucursal Chango Más: se usa precio de zona/público.')
      }
      if (enabled.includes('vea') && !vea) {
        warn.push('Sin sucursal Vea: se usa precio de zona/público.')
      }
      if (enabled.includes('coto') && !coto) {
        warn.push('Sin sucursal Coto: se omite o se usa catálogo sin filtro de local.')
      }
      if (enabled.includes('carrefour') && !carrefour) {
        warn.push('Sin sucursal Carrefour: se usa precio de catálogo nacional.')
      }
      if (enabled.includes('atomo') && !atomo) {
        warn.push('Sin canal Átomo: se usa catálogo online.')
      }
      if (enabled.includes('blowmax') && !blowmax) {
        warn.push('Sin canal BlowMax: se usa catálogo online.')
      }
    }

    if (!forceRefresh) {
      const cached = getSearchCache(cacheKey)
      if (cached) {
        setItems(cached.items)
        setStoreLoading({})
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

    const pending: Partial<Record<StoreId, boolean>> = {}
    for (const id of enabled) pending[id] = true

    setLoading(true)
    setError(null)
    setWarnings([...warn])
    setCacheSavedAt(null)
    setItems([])
    setStoreLoading(pending)
    setLastQuery(trimmed)
    setLastCp(cp)

    try {
      const result = await searchAllStores({
        query: trimmed,
        stores: enabled,
        limit: limitRef.current,
        enrichPdp: enrichPdpRef.current,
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
          jumbo: jumbo?.sellerIds[0] || undefined,
          vea: vea?.sellerIds[0] || undefined,
        },
        jumboPromoSellerId: jumbo?.sellerIds[0] || null,
        signal: ac.signal,
        onStoreResult: (storeResult) => {
          if (ac.signal.aborted) return
          setItems((prev) => {
            const without = prev.filter((p) => p.storeId !== storeResult.id)
            return [...without, ...storeResult.items]
          })
          setStoreLoading((prev) => ({ ...prev, [storeResult.id]: false }))
          if (storeResult.error) {
            setWarnings((w) => [...w.filter((x) => x !== storeResult.error), storeResult.error!])
          }
        },
      })
      if (ac.signal.aborted) return
      const errorMessages = result.errors.map((e) => e.message)
      const savedAt = Date.now()
      setSearchCache(cacheKey, { items: result.items, errorMessages })
      setItems(result.items)
      setStoreLoading({})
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
      setStoreLoading({})
      setCacheSavedAt(null)
      setError(err instanceof Error ? err.message : 'No se pudo buscar en las tiendas.')
    } finally {
      signal?.removeEventListener('abort', onOuterAbort)
      if (abortRef.current === ac) {
        setLoading(false)
        setStoreLoading({})
      }
    }
  }

  useEffect(() => {
    writeStoredSucursalIds(initialSucursales)
    if (sharedBoot.stores) persistEnabledStores(sharedBoot.stores)
    if (sharedBoot.cp) writeStoredCp(sharedBoot.cp)
  }, [])

  useEffect(() => {
    const ac = new AbortController()
    void loadSucursales(ac.signal).then((picked) => {
      if (ac.signal.aborted) return
      // Si no había CP guardado, tomá el de alguna sucursal resuelta.
      const seed =
        picked.jumbo || picked.changomas || picked.vea || picked.coto || picked.carrefour
      if (!cpRef.current.replace(/\D/g, '') && seed) applySucursalCp(seed)
    })
    return () => ac.abort()
  }, [])

  // Link compartido con ?q=… → buscar una vez cuando hay sucursales.
  useEffect(() => {
    if (!pendingShareQueryRef.current || loadingStores || !storesHydratedRef.current) return
    const t = window.setTimeout(() => {
      const q = pendingShareQueryRef.current
      if (!q || loadingStores) return
      pendingShareQueryRef.current = ''
      void runSearch(q)
    }, 200)
    return () => window.clearTimeout(t)
  }, [loadingStores, jumboStores, changoStores, veaStores, cotoStores, carrefourStores])

  function toggleStore(id: StoreId) {
    setEnabledStores((prev) => {
      const on = prev.includes(id)
      if (on && prev.length <= 1) return prev
      const next = STORE_IDS.filter((s) => (s === id ? !on : prev.includes(s)))
      persistEnabledStores(next)
      enabledStoresRef.current = next

      // Si activás una tienda que no está en los resultados actuales, reconsultar.
      if (!on && lastQuery) {
        const hasStore = items.some((p) => p.storeId === id)
        if (!hasStore) {
          queueMicrotask(() => void runSearch(lastQuery, undefined, true))
        }
      }
      return next
    })
  }

  const showMobileShareBar = Boolean(lastQuery || items.length > 0)

  function handleStartLink(row: MatchedRow) {
    setLinkingFromId(row.id)
  }

  function handleCancelLink() {
    setLinkingFromId(null)
  }

  function handleCompleteLink(row: MatchedRow) {
    if (!linkingFrom || !canLinkRows(linkingFrom, row)) return
    setManualLinks(linkMatchedRows(linkingFrom, row))
    setLinkingFromId(null)
  }

  function handleUnlink(row: MatchedRow) {
    setManualLinks(unlinkMatchedRow(row))
    setLinkingFromId(null)
  }

  return (
    <div className={`space-y-5 sm:space-y-6 ${showMobileShareBar ? 'pb-20 md:pb-0' : ''}`}>
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-4xl">Comparar precios</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted sm:text-base">
          <span className="sm:hidden">
            Compará supers y elegí sucursal en Filtros. Uní productos en{' '}
            <Link
              to="/app/uniones"
              className="font-semibold text-brand-dark underline-offset-2 hover:underline"
            >
              Uniones
            </Link>{' '}
            o armá listas en{' '}
            <Link
              to="/app/categorias"
              className="font-semibold text-brand-dark underline-offset-2 hover:underline"
            >
              Categorías
            </Link>
            .
          </span>
          <span className="hidden sm:inline">
            Jumbo, Chango Más, Vea, Coto, Carrefour y Átomo. Filtrá el local en cada combo (Átomo es
            catálogo online). Si un producto quedó separado, usá{' '}
            <span className="font-semibold text-ink">Unir</span> o gestioná todo en{' '}
            <Link
              to="/app/uniones"
              className="font-semibold text-brand-dark underline-offset-2 hover:underline"
            >
              Uniones
            </Link>
            . Listas propias en{' '}
            <Link
              to="/app/categorias"
              className="font-semibold text-brand-dark underline-offset-2 hover:underline"
            >
              Categorías
            </Link>
            .
          </span>
        </p>
      </div>

      {linkingFrom ? (
        <div className="rounded-xl border border-brand/25 bg-brand-soft px-4 py-3 text-sm text-brand-dark">
          Uniendo “{linkingFrom.nombre}”. Tocá <strong>Unir acá</strong> en otra fila de otra tienda,
          o cancelá.
        </div>
      ) : null}

      <form
        className={panel('p-4 sm:p-5')}
        onSubmit={(e) => {
          e.preventDefault()
          const fd = new FormData(e.currentTarget)
          const q = String(fd.get('product-q') || '')
          void runSearch(q)
        }}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor="q" className={fieldLabel()}>
              Producto o marca
            </label>
            <ProductQueryInput
              key={lastQuery || initialQ || 'q'}
              defaultValue={lastQuery || initialQ}
            />
          </div>
          <div className="flex items-end gap-3">
            <div className="w-[5.75rem] shrink-0 sm:w-[6.5rem]">
              <label htmlFor="limit" className={fieldLabel()}>
                Por tienda
              </label>
              <select
                id="limit"
                className={fieldInput('h-11')}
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
            <div className="min-w-0 flex-1 sm:w-auto sm:flex-none">
              <span className={fieldLabel('invisible select-none')} aria-hidden>
                Buscar
              </span>
              <button
                type="submit"
                className={btnPrimary('h-11 w-full border border-transparent py-0 sm:min-w-[7.5rem]')}
                disabled={loading}
              >
                {loading ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Search className="size-4" />
                )}
                Buscar
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 border-t border-line pt-3">
          <button
            type="button"
            className="flex w-full items-start gap-2 rounded-lg px-1 py-1.5 text-left transition hover:bg-brand-soft/50"
            aria-expanded={filtersOpen}
            onClick={toggleFiltersOpen}
          >
            <SlidersHorizontal className="mt-0.5 size-4 shrink-0 text-brand" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                Filtros
                <ChevronDown
                  className={`size-4 text-muted transition ${filtersOpen ? 'rotate-180' : ''}`}
                />
              </span>
              {!filtersOpen ? (
                <span className="mt-0.5 block truncate text-xs text-muted">{filtersSummary}</span>
              ) : null}
            </span>
          </button>

          {filtersOpen ? (
            <div className="mt-3 space-y-4">
              <fieldset>
                <legend className={fieldLabel()}>Supermercados en resultados</legend>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {STORE_IDS.map((id) => {
                    const checked = enabledStores.includes(id)
                    return (
                      <label
                        key={id}
                        className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink"
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-brand"
                          checked={checked}
                          disabled={checked && enabledStores.length === 1}
                          onChange={() => toggleStore(id)}
                        />
                        <span className={checked ? 'font-semibold' : 'text-muted'}>
                          {STORES[id].nombre}
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>

              <div
                className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${loadingStores ? 'opacity-80' : ''}`}
              >
                <div className={!enabledStores.includes('jumbo') ? 'opacity-45' : undefined}>
                  <SucursalCombobox
                    label="Sucursal Jumbo"
                    stores={jumboStores}
                    value={jumboSucursalId}
                    loading={loadingStores}
                    disabled={!enabledStores.includes('jumbo')}
                    onChange={(id) => {
                      setJumboSucursalId(id)
                      jumboSucursalIdRef.current = id
                      applySucursalCp(jumboStores.find((s) => s.id === id))
                    }}
                  />
                  {selectedJumbo?.address ? (
                    <p className="mt-1 text-xs text-muted">{selectedJumbo.address}</p>
                  ) : null}
                </div>
                <div className={!enabledStores.includes('changomas') ? 'opacity-45' : undefined}>
                  <SucursalCombobox
                    label="Sucursal Chango Más"
                    stores={changoStores}
                    value={changoSucursalId}
                    loading={loadingStores}
                    disabled={!enabledStores.includes('changomas')}
                    onChange={(id) => {
                      setChangoSucursalId(id)
                      changoSucursalIdRef.current = id
                      applySucursalCp(changoStores.find((s) => s.id === id))
                    }}
                  />
                  {selectedChango?.address ? (
                    <p className="mt-1 text-xs text-muted">
                      {selectedChango.address}
                      {selectedChango.city ? `, ${selectedChango.city}` : ''}
                    </p>
                  ) : null}
                </div>
                <div className={!enabledStores.includes('vea') ? 'opacity-45' : undefined}>
                  <SucursalCombobox
                    label="Sucursal Vea"
                    stores={veaStores}
                    value={veaSucursalId}
                    loading={loadingStores}
                    disabled={!enabledStores.includes('vea')}
                    onChange={(id) => {
                      setVeaSucursalId(id)
                      veaSucursalIdRef.current = id
                      applySucursalCp(veaStores.find((s) => s.id === id))
                    }}
                  />
                  {selectedVea?.address ? (
                    <p className="mt-1 text-xs text-muted">
                      {selectedVea.address}
                      {selectedVea.city ? `, ${selectedVea.city}` : ''}
                    </p>
                  ) : null}
                </div>
                <div className={!enabledStores.includes('coto') ? 'opacity-45' : undefined}>
                  <SucursalCombobox
                    label="Sucursal Coto"
                    stores={cotoStores}
                    value={cotoSucursalId}
                    loading={loadingStores}
                    disabled={!enabledStores.includes('coto')}
                    emptyHint="Sin sucursales Coto"
                    onChange={(id) => {
                      setCotoSucursalId(id)
                      cotoSucursalIdRef.current = id
                      applySucursalCp(cotoStores.find((s) => s.id === id))
                    }}
                  />
                  {selectedCoto?.address ? (
                    <p className="mt-1 text-xs text-muted">
                      {selectedCoto.address}
                      {selectedCoto.city ? `, ${selectedCoto.city}` : ''}
                    </p>
                  ) : null}
                </div>
                <div className={!enabledStores.includes('carrefour') ? 'opacity-45' : undefined}>
                  <SucursalCombobox
                    label="Sucursal Carrefour"
                    stores={carrefourStores}
                    value={carrefourSucursalId}
                    loading={loadingStores}
                    disabled={!enabledStores.includes('carrefour')}
                    onChange={(id) => {
                      setCarrefourSucursalId(id)
                      carrefourSucursalIdRef.current = id
                      applySucursalCp(carrefourStores.find((s) => s.id === id))
                    }}
                  />
                </div>
                <div className={!enabledStores.includes('atomo') ? 'opacity-45' : undefined}>
                  <SucursalCombobox
                    label="Átomo"
                    stores={atomoStores}
                    value={atomoSucursalId}
                    loading={loadingStores}
                    disabled={!enabledStores.includes('atomo')}
                    emptyHint="Átomo Online"
                    onChange={(id) => {
                      setAtomoSucursalId(id)
                      atomoSucursalIdRef.current = id
                      applySucursalCp(atomoStores.find((s) => s.id === id))
                    }}
                  />
                  <p className="mt-1 text-xs text-muted">
                    Catálogo online (cobertura Mendoza / Cuyo)
                  </p>
                </div>
              </div>

              <p className="text-xs text-muted">
                Escribí en el combo para filtrar por nombre, ciudad o CP. El precio sale de la
                sucursal elegida. “Ver” no lleva tu local: elegilo también en su web.
              </p>

              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <label className="flex items-start gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    className="mt-1 accent-brand"
                    checked={enrichPdp}
                    onChange={(e) => setEnrichPdp(e.target.checked)}
                  />
                  <span>
                    Chango/Carrefour: leer fichas (más lento) para confirmar promos “llevando N”.
                  </span>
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
            </div>
          ) : null}
        </div>
      </form>

      {matched.length > 0 ? (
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
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1 text-sm text-muted">
          {items.length > 0 ? (
            <>
              <p>
                <span className="font-semibold text-ink">{stats.paired}</span> cruces
                <span className="text-muted">
                  {' '}
                  ({stats.byEan} EAN · {stats.byNombre} nombre) · {stats.solo} solo 1 tienda
                  {categoryFilter !== 'all' ? ` · filtro ${nivaCategoryName(categoryFilter)}` : ''}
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
            className={btnGhost('hidden h-11 sm:inline-flex sm:w-auto')}
            onClick={() => void handleShareLink()}
            title="Compartir link con producto, CP, supers y sucursales"
          >
            {shareFeedback ? <Check className="size-4" /> : <Share2 className="size-4" />}
            {shareFeedback === 'shared'
              ? 'Compartido'
              : shareFeedback === 'copied'
                ? 'Link copiado'
                : 'Compartir'}
          </button>
          <button
            type="button"
            className={btnGhost('h-11 w-full sm:w-auto')}
            disabled={!lastQuery || loading}
            onClick={() => void runSearch(lastQuery, undefined, true)}
            title="Vuelve a consultar las tiendas (ignora el cache)"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
        </div>
      </div>

      {showMobileShareBar ? (
        <div className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-paper/95 p-2.5 backdrop-blur md:hidden">
          <button
            type="button"
            className={btnPrimary('h-11 w-full')}
            onClick={() => void handleShareLink()}
          >
            {shareFeedback ? <Check className="size-4" /> : <Share2 className="size-4" />}
            {shareFeedback === 'shared'
              ? 'Compartido'
              : shareFeedback === 'copied'
                ? 'Link copiado'
                : 'Compartir comparación'}
          </button>
        </div>
      ) : null}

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
            Consultando supermercados…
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
            <ComparisonCard
              key={row.id}
              row={row}
              enabledStores={enabledStores}
              loadingStores={storeLoading}
              linkingFromId={linkingFromId}
              linkTargetable={Boolean(linkingFrom && canLinkRows(linkingFrom, row))}
              onStartLink={handleStartLink}
              onCompleteLink={handleCompleteLink}
              onCancelLink={handleCancelLink}
              onUnlink={handleUnlink}
            />
          ))}
        </div>
      )}
    </div>
  )
}
