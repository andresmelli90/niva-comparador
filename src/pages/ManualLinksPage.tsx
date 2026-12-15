import {
  ArrowLeft,
  Check,
  ExternalLink,
  Link2,
  List,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ProductThumb } from '../components/ProductThumb'
import {
  addProductToLink,
  deleteManualLink,
  groupTitle,
  memberLabel,
  memberSearchQuery,
  readManualLinks,
  removeMemberFromLink,
  upsertManualLinkFromProducts,
  type ManualLinkGroup,
  type ProductRef,
} from '../lib/manualLinks'
import { productMatchesManualMember } from '../lib/match'
import { readEnabledStores, readStoredCp, readStoredSucursalIds } from '../lib/prefs'
import { listAllSucursales, type Sucursal } from '../lib/stores'
import {
  effectiveUnitPrice,
  formatArs,
  searchAllStores,
  searchStoreProducts,
  STORE_IDS,
  STORES,
  type StoreId,
  type StoreProduct,
} from '../lib/vtex'
import { btnGhost, btnPrimary, fieldInput, fieldLabel, panel } from '../lib/ui'

type Screen =
  | { kind: 'home' }
  | { kind: 'list' }
  | { kind: 'prices' }
  | { kind: 'create' }
  | { kind: 'add-to'; groupId: string }

type UnionPriceRow = {
  groupId: string
  title: string
  imagen: string | null
  byStore: Partial<Record<StoreId, StoreProduct | null>>
  loading: boolean
  error: string | null
  mejorPrecio: number | null
  mejorTienda: StoreId | null
  ahorro: number | null
}

function formatDate(ts: number) {
  try {
    return new Date(ts).toLocaleString('es-AR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function MemberChip({
  member,
  onRemove,
  removeLabel = 'Quitar',
}: {
  member: ProductRef
  onRemove?: () => void
  removeLabel?: string
}) {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-line bg-white px-2.5 py-2">
      <ProductThumb src={member.imagen ?? null} alt={memberLabel(member)} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          {STORES[member.storeId].nombre}
        </p>
        <p className="text-sm font-semibold leading-snug text-ink">{memberLabel(member)}</p>
        <p className="mt-0.5 text-xs text-muted">
          {[member.marca, member.ean ? `EAN ${member.ean}` : null].filter(Boolean).join(' · ')}
        </p>
      </div>
      {onRemove ? (
        <button
          type="button"
          className={btnGhost('h-8 shrink-0 px-2 text-xs')}
          onClick={onRemove}
          title={removeLabel}
        >
          <X className="size-3.5" />
          <span className="sr-only sm:not-sr-only">{removeLabel}</span>
        </button>
      ) : null}
    </div>
  )
}

function PriceStoreRow({
  storeId,
  product,
  isBest,
  isLoading,
}: {
  storeId: StoreId
  product: StoreProduct | null | undefined
  isBest: boolean
  isLoading?: boolean
}) {
  const storeName = STORES[storeId].nombre

  if (product === undefined || (isLoading && product == null)) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
        <span className="text-sm font-semibold text-muted">{storeName}</span>
        <span className="inline-flex items-center gap-1.5 text-xs text-muted">
          <LoaderCircle className="size-3.5 animate-spin" />
          Cargando
        </span>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
        <span className="text-sm font-semibold text-muted">{storeName}</span>
        <span className="text-sm text-muted">Sin dato</span>
      </div>
    )
  }

  const effective = effectiveUnitPrice(product)
  const shelf = product.precio_ui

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
          <p className="mt-0.5 text-xs leading-snug text-muted">{product.nombre}</p>
          {!product.disponible ? (
            <p className="mt-1 text-xs font-semibold text-warn">Sin stock en tu zona</p>
          ) : product.promo ? (
            <p className="mt-1 text-xs font-semibold text-brand-dark">
              {product.promo.tipo}
              {product.promo.aproximado ? ' ~' : ''}
            </p>
          ) : null}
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

function pickBestMatch(items: StoreProduct[], member: ProductRef): StoreProduct | null {
  const exact = items.find((p) => productMatchesManualMember(p, member))
  if (exact) return exact
  return items[0] ?? null
}

function summarizePrices(
  byStore: Partial<Record<StoreId, StoreProduct | null>>,
): Pick<UnionPriceRow, 'mejorPrecio' | 'mejorTienda' | 'ahorro'> {
  const priced: Array<{ storeId: StoreId; price: number }> = []
  for (const id of STORE_IDS) {
    const p = byStore[id]
    if (!p || !p.disponible) continue
    const price = effectiveUnitPrice(p)
    if (price == null) continue
    priced.push({ storeId: id, price })
  }
  if (priced.length === 0) {
    return { mejorPrecio: null, mejorTienda: null, ahorro: null }
  }
  priced.sort((a, b) => a.price - b.price)
  const best = priced[0]
  const worst = priced[priced.length - 1]
  return {
    mejorPrecio: best.price,
    mejorTienda: best.storeId,
    ahorro: priced.length >= 2 ? worst.price - best.price : null,
  }
}

export function ManualLinksPage() {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' })
  const [links, setLinks] = useState<ManualLinkGroup[]>(() => readManualLinks())
  const [picked, setPicked] = useState<Partial<Record<StoreId, StoreProduct>>>({})
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<StoreProduct[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)
  const [sucursales, setSucursales] = useState<Partial<Record<StoreId, Sucursal>>>({})
  const [priceRows, setPriceRows] = useState<UnionPriceRow[]>([])
  const [pricesLoading, setPricesLoading] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const pricesAbortRef = useRef<AbortController | null>(null)

  const enabledStores = useMemo(() => readEnabledStores(), [])

  useEffect(() => {
    const ac = new AbortController()
    const stored = readStoredSucursalIds()
    void listAllSucursales({ signal: ac.signal }).then((r) => {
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
    return () => ac.abort()
  }, [])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      pricesAbortRef.current?.abort()
    }
  }, [])

  const editingGroup =
    screen.kind === 'add-to' ? links.find((g) => g.id === screen.groupId) : null

  const pickedList = useMemo(
    () => STORE_IDS.map((id) => picked[id]).filter((p): p is StoreProduct => Boolean(p)),
    [picked],
  )

  const resultsByStore = useMemo(() => {
    return STORE_IDS.map((id) => ({
      storeId: id,
      items: results.filter((p) => p.storeId === id),
    })).filter((g) => g.items.length > 0)
  }, [results])

  function resetSearch() {
    abortRef.current?.abort()
    setPicked({})
    setQuery('')
    setResults([])
    setSearchError(null)
    setSearching(false)
  }

  function goHome() {
    resetSearch()
    pricesAbortRef.current?.abort()
    setScreen({ kind: 'home' })
    setLinks(readManualLinks())
  }

  function goList() {
    resetSearch()
    pricesAbortRef.current?.abort()
    setLinks(readManualLinks())
    setScreen({ kind: 'list' })
  }

  function openCreate() {
    resetSearch()
    pricesAbortRef.current?.abort()
    setScreen({ kind: 'create' })
  }

  function openAddTo(groupId: string) {
    resetSearch()
    pricesAbortRef.current?.abort()
    setScreen({ kind: 'add-to', groupId })
  }

  async function resolveMember(
    member: ProductRef,
    signal: AbortSignal,
  ): Promise<StoreProduct | null> {
    const q = memberSearchQuery(member)
    if (!q) return null
    const suc = sucursales[member.storeId]
    const cp = readStoredCp()
    try {
      const items = await searchStoreProducts({
        store: member.storeId,
        query: q,
        limit: 8,
        enrichPdp: false,
        postalCode: suc?.postalCode || cp || null,
        sellerIds: suc?.sellerIds,
        geoCoordinates: suc?.geoCoordinates,
        signal,
      })
      if (signal.aborted) return null
      return pickBestMatch(items, member)
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null
      return null
    }
  }

  async function loadUnionPrices(groups: ManualLinkGroup[]) {
    pricesAbortRef.current?.abort()
    const ac = new AbortController()
    pricesAbortRef.current = ac

    const initial: UnionPriceRow[] = groups.map((g) => ({
      groupId: g.id,
      title: groupTitle(g),
      imagen: g.members.find((m) => m.imagen)?.imagen ?? null,
      byStore: Object.fromEntries(g.members.map((m) => [m.storeId, undefined])) as Partial<
        Record<StoreId, StoreProduct | null>
      >,
      loading: true,
      error: null,
      mejorPrecio: null,
      mejorTienda: null,
      ahorro: null,
    }))
    setPriceRows(initial)
    setPricesLoading(true)

    try {
      for (const group of groups) {
        if (ac.signal.aborted) return
        const byStore: Partial<Record<StoreId, StoreProduct | null>> = {}
        const results = await Promise.all(
          group.members.map(async (member) => {
            const product = await resolveMember(member, ac.signal)
            return { storeId: member.storeId, product }
          }),
        )
        if (ac.signal.aborted) return
        for (const r of results) byStore[r.storeId] = r.product
        const summary = summarizePrices(byStore)
        setPriceRows((prev) =>
          prev.map((row) =>
            row.groupId === group.id
              ? {
                  ...row,
                  byStore,
                  loading: false,
                  ...summary,
                  imagen: summary.mejorTienda
                    ? byStore[summary.mejorTienda]?.imagen || row.imagen
                    : row.imagen,
                }
              : row,
          ),
        )
      }
    } finally {
      if (!ac.signal.aborted) setPricesLoading(false)
    }
  }

  function goPrices() {
    resetSearch()
    const current = readManualLinks()
    setLinks(current)
    setScreen({ kind: 'prices' })
    void loadUnionPrices(current)
  }

  function handleDelete(id: string) {
    const next = deleteManualLink(id)
    setLinks(next)
    if (screen.kind === 'add-to' && screen.groupId === id) {
      setScreen({ kind: 'list' })
      resetSearch()
    }
  }

  function handleRemoveMember(groupId: string, member: ProductRef) {
    setLinks(removeMemberFromLink(groupId, member))
  }

  function togglePick(product: StoreProduct) {
    setPicked((prev) => {
      const cur = prev[product.storeId]
      if (
        cur &&
        ((product.sku && cur.sku === product.sku) ||
          (product.ean && cur.ean === product.ean) ||
          cur.nombre === product.nombre)
      ) {
        const next = { ...prev }
        delete next[product.storeId]
        return next
      }
      return { ...prev, [product.storeId]: product }
    })
    setSearchError(null)
  }

  function isPicked(p: StoreProduct) {
    const cur = picked[p.storeId]
    if (!cur) return false
    if (p.sku && cur.sku && p.sku === cur.sku) return true
    if (p.ean && cur.ean && p.ean === cur.ean) return true
    return cur.nombre === p.nombre
  }

  async function runSearch(e?: React.FormEvent) {
    e?.preventDefault()
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setSearchError('Escribí al menos 2 caracteres.')
      return
    }

    const jumbo = sucursales.jumbo
    const chango = sucursales.changomas
    const vea = sucursales.vea
    const coto = sucursales.coto
    const carrefour = sucursales.carrefour
    const atomo = sucursales.atomo
    const blowmax = sucursales.blowmax
    const cp = readStoredCp()

    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac
    setSearching(true)
    setSearchError(null)
    setResults([])

    try {
      const result = await searchAllStores({
        query: trimmed,
        stores: enabledStores,
        limit: 10,
        enrichPdp: false,
        postalCode: cp || null,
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
        signal: ac.signal,
      })
      if (ac.signal.aborted) return
      setResults(result.items)
      if (result.items.length === 0) {
        setSearchError(
          result.errors.length
            ? result.errors.map((x) => x.message).join(' · ')
            : 'Sin resultados. Probá otro término.',
        )
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setSearchError(err instanceof Error ? err.message : 'Error al buscar')
    } finally {
      if (!ac.signal.aborted) setSearching(false)
    }
  }

  function saveDraft() {
    if (screen.kind === 'create') {
      if (pickedList.length < 2) {
        setSearchError('Elegí al menos 2 productos de súpers distintos.')
        return
      }
      setLinks(upsertManualLinkFromProducts(pickedList))
      resetSearch()
      setSavedFlash(true)
      setScreen({ kind: 'list' })
      window.setTimeout(() => setSavedFlash(false), 2500)
      return
    }
    if (screen.kind === 'add-to') {
      if (pickedList.length === 0) {
        setSearchError('Elegí al menos un producto.')
        return
      }
      let next = readManualLinks()
      for (const p of pickedList) {
        next = addProductToLink(screen.groupId, p)
      }
      setLinks(next)
      resetSearch()
      setSavedFlash(true)
      setScreen({ kind: 'list' })
      window.setTimeout(() => setSavedFlash(false), 2500)
    }
  }

  const canSaveCreate = pickedList.length >= 2
  const canSaveAdd = pickedList.length >= 1

  return (
    <div className="space-y-6">
      {/* —— HOME —— */}
      {screen.kind === 'home' ? (
        <>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Uniones
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted sm:text-base">
              Cuando el comparador no junta solo el mismo producto entre súpers, acá podés unirlos
              vos. Se guardan en este navegador.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            <button
              type="button"
              onClick={goPrices}
              className={panel(
                'flex flex-col items-start gap-3 border-brand/30 bg-brand-soft/40 p-5 text-left transition hover:border-brand sm:col-span-2 sm:p-6',
              )}
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand text-white">
                <Scale className="size-5" />
              </span>
              <span>
                <span className="block text-lg font-bold text-ink">Comparar precios</span>
                <span className="mt-1 block text-sm text-muted">
                  {links.length === 0
                    ? 'Necesitás al menos una unión para ver precios'
                    : `Ver precios actuales de tus ${links.length} unión${links.length === 1 ? '' : 'es'}`}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={goList}
              className={panel(
                'flex flex-col items-start gap-3 p-5 text-left transition hover:border-brand/40 sm:p-6',
              )}
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-cream text-ink">
                <Pencil className="size-5" />
              </span>
              <span>
                <span className="block text-lg font-bold text-ink">Editar uniones</span>
                <span className="mt-1 block text-sm text-muted">
                  {links.length === 0
                    ? 'Todavía no hay ninguna guardada'
                    : `Agregar, quitar o eliminar uniones`}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={openCreate}
              className={panel(
                'flex flex-col items-start gap-3 p-5 text-left transition hover:border-brand/40 sm:p-6',
              )}
            >
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand-dark">
                <Plus className="size-5" />
              </span>
              <span>
                <span className="block text-lg font-bold text-ink">Crear nueva unión</span>
                <span className="mt-1 block text-sm text-muted">
                  Buscá el mismo producto en 2 o más súpers y unilos
                </span>
              </span>
            </button>
          </div>

          <p className="text-sm text-muted">
            Tip: también podés unir desde <strong>Comparar</strong> con el botón Unir de cada fila.
          </p>
        </>
      ) : null}

      {/* —— PRICES —— */}
      {screen.kind === 'prices' ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <button
                type="button"
                className={btnGhost('mb-3 h-9 px-2.5 text-xs')}
                onClick={goHome}
              >
                <ArrowLeft className="size-3.5" />
                Volver
              </button>
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Precios de tus uniones
              </h1>
              <p className="mt-1 text-sm text-muted">
                Precios según las sucursales guardadas en Comparar.
              </p>
            </div>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
              <button
                type="button"
                className={btnGhost('w-full sm:w-auto')}
                disabled={pricesLoading || links.length === 0}
                onClick={() => void loadUnionPrices(links)}
              >
                {pricesLoading ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Actualizar
              </button>
              <button type="button" className={btnGhost('w-full sm:w-auto')} onClick={goList}>
                <List className="size-4" />
                Editar
              </button>
            </div>
          </div>

          {links.length === 0 ? (
            <div className={panel('px-5 py-10 text-center')}>
              <p className="text-sm text-muted">Todavía no tenés uniones para comparar.</p>
              <button type="button" className={btnPrimary('mt-4')} onClick={openCreate}>
                <Plus className="size-4" />
                Crear nueva unión
              </button>
            </div>
          ) : (
            <ul className="space-y-4">
              {priceRows.map((row) => {
                const storesInRow = STORE_IDS.filter((id) => id in row.byStore || row.loading)
                return (
                  <li key={row.groupId} className={panel('overflow-hidden')}>
                    <header className="flex items-start gap-3 border-b border-line px-4 py-3 sm:px-5">
                      <ProductThumb src={row.imagen} alt={row.title} />
                      <div className="min-w-0 flex-1">
                        <h2 className="text-base font-semibold leading-snug text-ink sm:text-lg">
                          {row.title}
                        </h2>
                        {row.ahorro != null && row.ahorro > 0 && row.mejorTienda ? (
                          <p className="mt-1 text-sm font-semibold text-ok">
                            Ahorrás {formatArs(row.ahorro)} eligiendo{' '}
                            {STORES[row.mejorTienda].nombre}
                          </p>
                        ) : row.loading ? (
                          <p className="mt-1 text-sm text-muted">Buscando precios…</p>
                        ) : (
                          <p className="mt-1 text-sm text-muted">
                            {row.mejorPrecio != null
                              ? `Mejor precio ${formatArs(row.mejorPrecio)}`
                              : 'Sin precios disponibles'}
                          </p>
                        )}
                      </div>
                    </header>
                    <div className="divide-y divide-line/80 px-1.5 py-1.5 sm:px-2">
                      {(storesInRow.length > 0 ? storesInRow : STORE_IDS).map((storeId) => {
                        if (!(storeId in row.byStore) && !row.loading) return null
                        return (
                          <PriceStoreRow
                            key={storeId}
                            storeId={storeId}
                            product={row.byStore[storeId]}
                            isBest={row.mejorTienda === storeId && Boolean(row.byStore[storeId])}
                            isLoading={row.loading && row.byStore[storeId] === undefined}
                          />
                        )
                      })}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      ) : null}

      {/* —— LIST (EDIT) —— */}
      {screen.kind === 'list' ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <button
                type="button"
                className={btnGhost('mb-3 h-9 px-2.5 text-xs')}
                onClick={goHome}
              >
                <ArrowLeft className="size-3.5" />
                Volver
              </button>
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Editar uniones
              </h1>
              <p className="mt-1 text-sm text-muted">
                Sacá una tienda, agregá otra o eliminá la unión completa.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={btnGhost()}
                onClick={goPrices}
                disabled={links.length === 0}
              >
                <Scale className="size-4" />
                Precios
              </button>
              <button type="button" className={btnPrimary()} onClick={openCreate}>
                <Plus className="size-4" />
                Nueva unión
              </button>
            </div>
          </div>

          {savedFlash ? (
            <div className="flex items-center gap-2 rounded-xl border border-ok/30 bg-ok-soft px-4 py-3 text-sm font-medium text-ok">
              <Check className="size-4 shrink-0" />
              Unión guardada
            </div>
          ) : null}

          {links.length === 0 ? (
            <div className={panel('px-5 py-10 text-center')}>
              <p className="text-sm text-muted">Todavía no tenés uniones guardadas.</p>
              <button type="button" className={btnPrimary('mt-4')} onClick={openCreate}>
                <Plus className="size-4" />
                Crear nueva unión
              </button>
            </div>
          ) : (
            <ul className="space-y-4">
              {links.map((group, index) => (
                <li key={group.id} className={panel('overflow-hidden')}>
                  <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-ink">
                        {groupTitle(group)}
                      </p>
                      <p className="text-xs text-muted">
                        Unión {index + 1} · {group.members.length} súper
                        {group.members.length === 1 ? '' : 's'} · {formatDate(group.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className={btnGhost('h-8 px-2.5 text-xs')}
                        onClick={() => openAddTo(group.id)}
                      >
                        <Plus className="size-3.5" />
                        Agregar tienda
                      </button>
                      <button
                        type="button"
                        className={btnGhost('h-8 px-2.5 text-xs')}
                        onClick={() => {
                          if (window.confirm('¿Eliminar esta unión?')) handleDelete(group.id)
                        }}
                      >
                        <Trash2 className="size-3.5" />
                        Eliminar
                      </button>
                    </div>
                  </header>
                  <div className="grid gap-2 p-3 sm:grid-cols-2 sm:p-4">
                    {group.members.map((m) => (
                      <MemberChip
                        key={`${group.id}-${m.storeId}-${m.sku || m.ean || m.nameKey}`}
                        member={m}
                        removeLabel="Quitar"
                        onRemove={() => handleRemoveMember(group.id, m)}
                      />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}

      {/* —— CREATE / ADD-TO —— */}
      {screen.kind === 'create' || screen.kind === 'add-to' ? (
        <>
          <div>
            <button
              type="button"
              className={btnGhost('mb-3 h-9 px-2.5 text-xs')}
              onClick={() => {
                resetSearch()
                setScreen({ kind: screen.kind === 'create' ? 'home' : 'list' })
              }}
            >
              <ArrowLeft className="size-3.5" />
              Volver
            </button>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {screen.kind === 'create' ? 'Crear nueva unión' : 'Agregar tienda'}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {screen.kind === 'create'
                ? 'Buscá el producto y tocá uno por cada súper que quieras unir (mínimo 2).'
                : 'Buscá y elegí el producto de otra tienda. Si ya está en la unión, lo reemplaza.'}
            </p>
          </div>

          {screen.kind === 'create' ? (
            <div className={panel('flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5')}>
              <div className="flex items-center gap-2 text-sm">
                <span
                  className={`inline-flex size-7 items-center justify-center rounded-full text-xs font-bold ${
                    query.trim().length >= 2 || results.length > 0
                      ? 'bg-ok text-white'
                      : 'bg-cream text-muted'
                  }`}
                >
                  1
                </span>
                <span className="font-medium text-ink">Buscar</span>
              </div>
              <span className="hidden text-muted sm:inline">→</span>
              <div className="flex items-center gap-2 text-sm">
                <span
                  className={`inline-flex size-7 items-center justify-center rounded-full text-xs font-bold ${
                    pickedList.length >= 1 ? 'bg-ok text-white' : 'bg-cream text-muted'
                  }`}
                >
                  2
                </span>
                <span className="font-medium text-ink">Elegir ({pickedList.length}/2+)</span>
              </div>
              <span className="hidden text-muted sm:inline">→</span>
              <div className="flex items-center gap-2 text-sm">
                <span
                  className={`inline-flex size-7 items-center justify-center rounded-full text-xs font-bold ${
                    canSaveCreate ? 'bg-ok text-white' : 'bg-cream text-muted'
                  }`}
                >
                  3
                </span>
                <span className="font-medium text-ink">Guardar</span>
              </div>
            </div>
          ) : null}

          {editingGroup ? (
            <section className="space-y-2">
              <p className={fieldLabel()}>Ya está en esta unión</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {editingGroup.members.map((m) => (
                  <MemberChip key={`${m.storeId}-${m.sku || m.ean || m.nameKey}`} member={m} />
                ))}
              </div>
            </section>
          ) : null}

          {pickedList.length > 0 ? (
            <section className="space-y-2">
              <p className={fieldLabel()}>
                {screen.kind === 'create' ? 'Seleccionados para unir' : 'Vas a agregar'} (
                {pickedList.length})
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {pickedList.map((p) => (
                  <MemberChip
                    key={`${p.storeId}-${p.sku || p.ean || p.nombre}`}
                    member={{
                      storeId: p.storeId,
                      ean: p.ean,
                      sku: p.sku,
                      nameKey: p.nombre,
                      nombre: p.nombre,
                      marca: p.marca,
                      imagen: p.imagen,
                    }}
                    onRemove={() =>
                      setPicked((prev) => {
                        const next = { ...prev }
                        delete next[p.storeId]
                        return next
                      })
                    }
                  />
                ))}
              </div>
            </section>
          ) : null}

          <section className={panel('space-y-4 p-4 sm:p-5')}>
            <form onSubmit={runSearch} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <label className={fieldLabel()} htmlFor="union-search">
                  1. Buscar producto
                </label>
                <input
                  id="union-search"
                  className={fieldInput()}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Ej: coca cola 1.5"
                  autoFocus
                />
              </div>
              <button type="submit" className={btnPrimary('h-11')} disabled={searching}>
                {searching ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Search className="size-4" />
                )}
                Buscar
              </button>
            </form>

            {searchError ? <p className="text-sm text-warn">{searchError}</p> : null}

            {resultsByStore.length > 0 ? (
              <div className="space-y-1">
                <p className={fieldLabel()}>2. Tocá un producto por súper</p>
                <div className="max-h-96 space-y-4 overflow-y-auto">
                  {resultsByStore.map(({ storeId, items }) => {
                    const alreadyInGroup =
                      screen.kind === 'add-to' &&
                      editingGroup?.members.some((m) => m.storeId === storeId)
                    const storePicked = Boolean(picked[storeId])
                    return (
                      <section key={storeId}>
                        <div className="sticky top-0 z-10 mb-2 flex items-center justify-between gap-2 border-b border-line bg-card pb-1.5">
                          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
                            {STORES[storeId].nombre}
                            {storePicked ? (
                              <Check className="size-4 text-ok" aria-label="Elegido" />
                            ) : null}
                          </h3>
                          <span className="text-xs text-muted">
                            {items.length} resultado{items.length === 1 ? '' : 's'}
                            {alreadyInGroup ? ' · reemplaza' : ''}
                          </span>
                        </div>
                        <ul className="space-y-2">
                          {items.map((p) => {
                            const selected = isPicked(p)
                            return (
                              <li key={`${p.storeId}-${p.sku || p.ean || p.nombre}`}>
                                <button
                                  type="button"
                                  onClick={() => togglePick(p)}
                                  className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                                    selected
                                      ? 'border-brand bg-brand-soft ring-1 ring-brand/30'
                                      : 'border-line bg-white hover:border-brand/40'
                                  }`}
                                >
                                  <ProductThumb src={p.imagen} alt={p.nombre} size="sm" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-semibold leading-snug">{p.nombre}</p>
                                    <p className="mt-0.5 text-xs text-muted">
                                      {[p.marca, p.ean ? `EAN ${p.ean}` : null]
                                        .filter(Boolean)
                                        .join(' · ')}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 flex-col items-end gap-1">
                                    <span className="text-sm font-bold tabular-nums">
                                      {p.precio_ui != null ? formatArs(p.precio_ui) : '—'}
                                    </span>
                                    {selected ? (
                                      <span className="text-[11px] font-semibold text-brand-dark">
                                        Elegido
                                      </span>
                                    ) : null}
                                  </div>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    )
                  })}
                </div>
              </div>
            ) : searching ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <LoaderCircle className="size-4 animate-spin" />
                Buscando en los súpers…
              </p>
            ) : (
              <p className="text-sm text-muted">
                Escribí el nombre del producto y tocá Buscar para ver resultados por súper.
              </p>
            )}
          </section>

          <div className="sticky bottom-3 z-10 flex flex-wrap justify-end gap-2 rounded-2xl border border-line bg-card/95 p-3 shadow-panel backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
            <button
              type="button"
              className={btnGhost()}
              onClick={() => {
                resetSearch()
                setScreen({ kind: screen.kind === 'create' ? 'home' : 'list' })
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={btnPrimary()}
              onClick={saveDraft}
              disabled={screen.kind === 'create' ? !canSaveCreate : !canSaveAdd}
            >
              <Link2 className="size-4" />
              {screen.kind === 'create'
                ? canSaveCreate
                  ? `Guardar unión (${pickedList.length} súpers)`
                  : 'Elegí al menos 2 súpers'
                : canSaveAdd
                  ? 'Agregar a la unión'
                  : 'Elegí un producto'}
            </button>
          </div>
        </>
      ) : null}
    </div>
  )
}
