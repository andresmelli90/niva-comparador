import {
  ArrowLeft,
  ArrowUpDown,
  ExternalLink,
  FolderPlus,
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
  addProductsToCategory,
  createCustomCategory,
  deleteCustomCategory,
  memberLabel,
  readCustomCategories,
  removeMemberFromCategory,
  renameCustomCategory,
  resolveCategoryProducts,
  type CustomCategory,
  type ProductRef,
} from '../lib/customCategories'
import { readEnabledStores, readStoredCp, readStoredSucursalIds } from '../lib/prefs'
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

type Screen =
  | { kind: 'home' }
  | { kind: 'detail'; id: string }
  | { kind: 'add'; id: string }
  | { kind: 'prices'; id: string }

type PriceSort = 'asc' | 'desc'

function formatDate(ts: number) {
  try {
    return new Date(ts).toLocaleString('es-AR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return ''
  }
}

function MemberRow({
  member,
  onRemove,
}: {
  member: ProductRef
  onRemove?: () => void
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
        <button type="button" className={btnGhost('h-8 shrink-0 px-2 text-xs')} onClick={onRemove}>
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}

export function CustomCategoriesPage() {
  const [screen, setScreen] = useState<Screen>({ kind: 'home' })
  const [cats, setCats] = useState<CustomCategory[]>(() => readCustomCategories())
  const [newName, setNewName] = useState('')
  const [renameValue, setRenameValue] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [picked, setPicked] = useState<Partial<Record<string, StoreProduct>>>({})
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<StoreProduct[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [sucursales, setSucursales] = useState<Partial<Record<StoreId, Sucursal>>>({})
  const [priceItems, setPriceItems] = useState<StoreProduct[]>([])
  const [pricesLoading, setPricesLoading] = useState(false)
  const [pricesError, setPricesError] = useState<string | null>(null)
  const [pricesMissing, setPricesMissing] = useState(0)
  const [priceSort, setPriceSort] = useState<PriceSort>('asc')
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
    return () => {
      ac.abort()
      abortRef.current?.abort()
      pricesAbortRef.current?.abort()
    }
  }, [])

  const activeCat =
    screen.kind === 'detail' || screen.kind === 'add' || screen.kind === 'prices'
      ? cats.find((c) => c.id === screen.id) || null
      : null

  const pickedList = useMemo(() => Object.values(picked).filter(Boolean) as StoreProduct[], [picked])

  const resultsByStore = useMemo(() => {
    return STORE_IDS.map((id) => ({
      storeId: id,
      items: results.filter((p) => p.storeId === id),
    })).filter((g) => g.items.length > 0)
  }, [results])

  const sortedPriceItems = useMemo(() => {
    const list = [...priceItems]
    list.sort((a, b) => {
      const pa = effectiveUnitPrice(a) ?? Number.POSITIVE_INFINITY
      const pb = effectiveUnitPrice(b) ?? Number.POSITIVE_INFINITY
      return priceSort === 'asc' ? pa - pb : pb - pa
    })
    return list
  }, [priceItems, priceSort])

  const cheapest = useMemo(() => {
    const priced = priceItems
      .map((p) => ({ p, price: effectiveUnitPrice(p) }))
      .filter((x): x is { p: StoreProduct; price: number } => x.price != null)
    if (!priced.length) return null
    priced.sort((a, b) => a.price - b.price)
    return priced[0]
  }, [priceItems])

  function refresh() {
    setCats(readCustomCategories())
  }

  function goHome() {
    abortRef.current?.abort()
    pricesAbortRef.current?.abort()
    setScreen({ kind: 'home' })
    setPicked({})
    setQuery('')
    setResults([])
    setSearchError(null)
    setRenaming(false)
    setPriceItems([])
    setPricesError(null)
    setPricesMissing(0)
    refresh()
  }

  function openDetail(id: string) {
    pricesAbortRef.current?.abort()
    const cat = readCustomCategories().find((c) => c.id === id)
    setCats(readCustomCategories())
    setScreen({ kind: 'detail', id })
    setRenameValue(cat?.name || '')
    setRenaming(false)
    setPriceItems([])
    setPricesError(null)
  }

  async function openPrices(id: string) {
    const cat = readCustomCategories().find((c) => c.id === id)
    setCats(readCustomCategories())
    if (!cat) return
    setScreen({ kind: 'prices', id })
    setPriceSort('asc')
    await loadPrices(cat)
  }

  async function loadPrices(cat: CustomCategory) {
    pricesAbortRef.current?.abort()
    const ac = new AbortController()
    pricesAbortRef.current = ac
    setPricesLoading(true)
    setPricesError(null)
    setPriceItems([])
    setPricesMissing(0)

    try {
      const { items, missing } = await resolveCategoryProducts(cat, { signal: ac.signal })
      if (ac.signal.aborted) return
      setPriceItems(items)
      setPricesMissing(missing)
      if (items.length === 0) {
        setPricesError('No se pudieron obtener precios ahora. Probá Actualizar.')
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setPricesError(err instanceof Error ? err.message : 'Error al cargar precios')
    } finally {
      if (!ac.signal.aborted) setPricesLoading(false)
    }
  }

  function handleCreate(e?: React.FormEvent) {
    e?.preventDefault()
    if (!newName.trim()) return
    const next = createCustomCategory(newName)
    setCats(next)
    const created = next[0]
    setNewName('')
    if (created) openDetail(created.id)
  }

  function handleRename() {
    if (!activeCat || !renameValue.trim()) return
    setCats(renameCustomCategory(activeCat.id, renameValue))
    setRenaming(false)
  }

  function handleDelete(id: string) {
    if (!window.confirm('¿Eliminar esta categoría y todos sus productos?')) return
    setCats(deleteCustomCategory(id))
    goHome()
  }

  function pickKey(p: StoreProduct) {
    return `${p.storeId}:${p.sku || p.ean || p.nombre}`
  }

  function togglePick(p: StoreProduct) {
    const key = pickKey(p)
    setPicked((prev) => {
      if (prev[key]) {
        const next = { ...prev }
        delete next[key]
        return next
      }
      return { ...prev, [key]: p }
    })
    setSearchError(null)
  }

  function isPicked(p: StoreProduct) {
    return Boolean(picked[pickKey(p)])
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
            : 'Sin resultados.',
        )
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setSearchError(err instanceof Error ? err.message : 'Error al buscar')
    } finally {
      if (!ac.signal.aborted) setSearching(false)
    }
  }

  function savePicked() {
    if (!activeCat || pickedList.length === 0) return
    setCats(addProductsToCategory(activeCat.id, pickedList))
    setPicked({})
    setQuery('')
    setResults([])
    setScreen({ kind: 'detail', id: activeCat.id })
  }

  return (
    <div className="space-y-6">
      {screen.kind === 'home' ? (
        <>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Categorías
            </h1>
            <p className="mt-2 max-w-xl text-sm text-muted sm:text-base">
              Armá grupos de productos (ej. “leche deslactosada”) y compará sus precios en una grilla
              propia, aparte del buscador de Comparar.
            </p>
          </div>

          <form
            onSubmit={handleCreate}
            className={panel('flex flex-col gap-3 p-3 sm:flex-row sm:items-end sm:p-5')}
          >
            <div className="min-w-0 flex-1">
              <label className={fieldLabel()} htmlFor="cat-name">
                Nueva categoría
              </label>
              <input
                id="cat-name"
                className={fieldInput()}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej: leche deslactosada"
                enterKeyHint="done"
              />
            </div>
            <button
              type="submit"
              className={btnPrimary('h-11 w-full sm:w-auto')}
              disabled={!newName.trim()}
            >
              <FolderPlus className="size-4" />
              Crear
            </button>
          </form>

          {cats.length === 0 ? (
            <div className={panel('px-5 py-10 text-center text-sm text-muted')}>
              Todavía no hay categorías. Creá la primera arriba.
            </div>
          ) : (
            <ul className="space-y-3">
              {cats.map((cat) => (
                <li key={cat.id} className={panel('overflow-hidden')}>
                  <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
                    <button
                      type="button"
                      onClick={() => openDetail(cat.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block text-base font-semibold text-ink">{cat.name}</span>
                      <span className="mt-0.5 block text-xs text-muted">
                        {cat.members.length} producto{cat.members.length === 1 ? '' : 's'} ·{' '}
                        {formatDate(cat.createdAt)}
                      </span>
                    </button>
                    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                      <button
                        type="button"
                        className={btnPrimary('h-10 w-full px-3 text-xs sm:h-9 sm:w-auto')}
                        disabled={cat.members.length === 0}
                        onClick={() => void openPrices(cat.id)}
                      >
                        <Scale className="size-3.5" />
                        Precios
                      </button>
                      <button
                        type="button"
                        className={btnGhost('h-10 w-full px-3 text-xs sm:h-9 sm:w-auto')}
                        onClick={() => openDetail(cat.id)}
                      >
                        <Pencil className="size-3.5" />
                        Editar
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : null}

      {/* —— PRICES (vista distinta a Comparar) —— */}
      {screen.kind === 'prices' && activeCat ? (
        <>
          <div>
            <button
              type="button"
              className={btnGhost('mb-3 h-9 px-2.5 text-xs')}
              onClick={goHome}
            >
              <ArrowLeft className="size-3.5" />
              Volver
            </button>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Comparación de categoría
                </p>
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                  {activeCat.name}
                </h1>
                <p className="mt-1 text-sm text-muted">
                  Lista de artículos guardados con precios actuales (sucursales de Comparar).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={btnGhost()}
                  disabled={pricesLoading}
                  onClick={() => void loadPrices(activeCat)}
                >
                  {pricesLoading ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <RefreshCw className="size-4" />
                  )}
                  Actualizar
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="sm:w-56">
              <label className={fieldLabel()} htmlFor="cat-price-sort">
                Ordenar por precio
              </label>
              <div className="relative">
                <select
                  id="cat-price-sort"
                  className={fieldInput('pr-10')}
                  value={priceSort}
                  onChange={(e) => setPriceSort(e.target.value as PriceSort)}
                >
                  <option value="asc">Menor a mayor</option>
                  <option value="desc">Mayor a menor</option>
                </select>
                <ArrowUpDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              </div>
            </div>
            {cheapest ? (
              <p className="text-sm font-semibold text-ok">
                Más barato: {formatArs(cheapest.price)} · {STORES[cheapest.p.storeId].nombre}
              </p>
            ) : null}
          </div>

          {pricesError ? (
            <div className="rounded-xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn">
              {pricesError}
            </div>
          ) : null}
          {pricesMissing > 0 && !pricesError ? (
            <p className="text-sm text-muted">
              {pricesMissing} producto{pricesMissing === 1 ? '' : 's'} no se pudo resolver ahora.
            </p>
          ) : null}

          {pricesLoading && priceItems.length === 0 ? (
            <div className={panel('flex items-center justify-center gap-2 px-5 py-16 text-sm text-muted')}>
              <LoaderCircle className="size-5 animate-spin" />
              Buscando precios en los súpers…
            </div>
          ) : sortedPriceItems.length === 0 && !pricesLoading ? (
            <div className={panel('px-5 py-10 text-center text-sm text-muted')}>
              Sin precios para mostrar.
            </div>
          ) : (
            <>
              {/* Mobile: lista compacta */}
              <ul className="space-y-2 sm:hidden">
                {sortedPriceItems.map((p, i) => {
                  const price = effectiveUnitPrice(p)
                  const isBest =
                    cheapest != null &&
                    price != null &&
                    Math.abs(price - cheapest.price) < 0.01 &&
                    p.storeId === cheapest.p.storeId
                  return (
                    <li
                      key={`${p.storeId}-${p.sku || p.ean || p.nombre}-${i}`}
                      className={`flex gap-3 rounded-2xl border px-3 py-3 ${
                        isBest ? 'border-ok/40 bg-ok-soft/50' : 'border-line bg-card'
                      }`}
                    >
                      <ProductThumb src={p.imagen} alt={p.nombre} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                          {STORES[p.storeId].nombre}
                          {isBest ? ' · mejor' : ''}
                        </p>
                        <p className="text-sm font-semibold leading-snug text-ink">{p.nombre}</p>
                        <p className="mt-0.5 text-xs text-muted">{p.marca || '—'}</p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <p
                            className={`text-base font-bold tabular-nums ${
                              isBest ? 'text-ok' : 'text-ink'
                            }`}
                          >
                            {price != null ? formatArs(price) : '—'}
                          </p>
                          {p.link ? (
                            <a
                              href={p.link}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-brand"
                            >
                              Ver <ExternalLink className="size-3.5" />
                            </a>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>

              {/* Desktop: grilla tipo tabla */}
              <div className={`hidden overflow-hidden sm:block ${panel('')}`}>
                <div className="grid grid-cols-[minmax(0,1.6fr)_7rem_8rem_4.5rem] gap-3 border-b border-line bg-cream/60 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted">
                  <span>Producto</span>
                  <span>Súper</span>
                  <span className="text-right">Precio</span>
                  <span className="text-right">Link</span>
                </div>
                <ul className="divide-y divide-line/80">
                  {sortedPriceItems.map((p, i) => {
                    const price = effectiveUnitPrice(p)
                    const isBest =
                      cheapest != null &&
                      price != null &&
                      Math.abs(price - cheapest.price) < 0.01 &&
                      p.storeId === cheapest.p.storeId
                    return (
                      <li
                        key={`${p.storeId}-${p.sku || p.ean || p.nombre}-${i}`}
                        className={`grid grid-cols-[minmax(0,1.6fr)_7rem_8rem_4.5rem] items-center gap-3 px-4 py-3 ${
                          isBest ? 'bg-ok-soft/40' : 'bg-card'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <ProductThumb src={p.imagen} alt={p.nombre} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">{p.nombre}</p>
                            <p className="truncate text-xs text-muted">
                              {[p.marca, p.ean ? `EAN ${p.ean}` : null].filter(Boolean).join(' · ') ||
                                '—'}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-ink">
                          {STORES[p.storeId].nombre}
                          {isBest ? <span className="text-ok"> ★</span> : null}
                        </span>
                        <span
                          className={`text-right text-base font-bold tabular-nums ${
                            isBest ? 'text-ok' : 'text-ink'
                          }`}
                        >
                          {price != null ? formatArs(price) : '—'}
                        </span>
                        <span className="text-right">
                          {p.link ? (
                            <a
                              href={p.link}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                            >
                              Ver
                              <ExternalLink className="size-3.5" />
                            </a>
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </>
          )}
        </>
      ) : null}

      {(screen.kind === 'detail' || screen.kind === 'add') && activeCat ? (
        <>
          <div>
            <button type="button" className={btnGhost('mb-3 h-9 px-2.5 text-xs')} onClick={goHome}>
              <ArrowLeft className="size-3.5" />
              Volver
            </button>
            {renaming ? (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label className={fieldLabel()} htmlFor="rename-cat">
                    Nombre
                  </label>
                  <input
                    id="rename-cat"
                    className={fieldInput()}
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    autoFocus
                  />
                </div>
                <button type="button" className={btnPrimary('h-11')} onClick={handleRename}>
                  Guardar nombre
                </button>
                <button type="button" className={btnGhost('h-11')} onClick={() => setRenaming(false)}>
                  Cancelar
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                    {activeCat.name}
                  </h1>
                  <p className="mt-1 text-sm text-muted">
                    {activeCat.members.length} producto{activeCat.members.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={btnGhost()} onClick={() => setRenaming(true)}>
                    <Pencil className="size-4" />
                    Renombrar
                  </button>
                  <button
                    type="button"
                    className={btnGhost()}
                    onClick={() => handleDelete(activeCat.id)}
                  >
                    <Trash2 className="size-4" />
                    Eliminar
                  </button>
                </div>
              </div>
            )}
          </div>

          {screen.kind === 'detail' ? (
            <>
              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                <button
                  type="button"
                  className={btnPrimary('w-full sm:w-auto')}
                  disabled={activeCat.members.length === 0}
                  onClick={() => void openPrices(activeCat.id)}
                >
                  <Scale className="size-4" />
                  Comparar precios
                </button>
                <button
                  type="button"
                  className={btnGhost('w-full sm:w-auto')}
                  onClick={() => {
                    setPicked({})
                    setQuery('')
                    setResults([])
                    setSearchError(null)
                    setScreen({ kind: 'add', id: activeCat.id })
                  }}
                >
                  <Plus className="size-4" />
                  Agregar productos
                </button>
              </div>

              {activeCat.members.length === 0 ? (
                <div className={panel('px-5 py-10 text-center text-sm text-muted')}>
                  Esta categoría está vacía. Agregá productos de los súpers.
                </div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {activeCat.members.map((m, i) => (
                    <MemberRow
                      key={`${m.storeId}-${m.sku || m.ean || m.nameKey}-${i}`}
                      member={m}
                      onRemove={() => setCats(removeMemberFromCategory(activeCat.id, m))}
                    />
                  ))}
                </div>
              )}
            </>
          ) : null}

          {screen.kind === 'add' ? (
            <>
              <p className="text-sm text-muted">
                Buscá y tocá productos para marcarlos. La selección queda abajo y no mueve la lista.
              </p>

              <section className={panel('space-y-4 p-4 sm:p-5')}>
                <form onSubmit={runSearch} className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <div className="min-w-0 flex-1">
                    <label className={fieldLabel()} htmlFor="cat-search">
                      Buscar producto
                    </label>
                    <input
                      id="cat-search"
                      className={fieldInput()}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Ej: leche deslactosada"
                      enterKeyHint="search"
                      autoFocus
                    />
                  </div>
                  <button
                    type="submit"
                    className={btnPrimary('h-11 w-full sm:w-auto')}
                    disabled={searching}
                  >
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
                  <div className="max-h-[min(28rem,55dvh)] space-y-4 overflow-y-auto">
                    {resultsByStore.map(({ storeId, items }) => (
                      <section key={storeId}>
                        <div className="sticky top-0 z-10 mb-2 border-b border-line bg-card pb-1.5">
                          <h3 className="text-sm font-bold text-ink">{STORES[storeId].nombre}</h3>
                        </div>
                        <ul className="space-y-2">
                          {items.map((p) => {
                            const selected = isPicked(p)
                            return (
                              <li key={pickKey(p)}>
                                <button
                                  type="button"
                                  onClick={() => togglePick(p)}
                                  className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                                    selected
                                      ? 'border-brand bg-brand-soft'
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
                                  <span className="shrink-0 text-sm font-bold tabular-nums">
                                    {p.precio_ui != null ? formatArs(p.precio_ui) : '—'}
                                  </span>
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      </section>
                    ))}
                  </div>
                ) : null}
              </section>

              {/* Barra fija: seleccionados + acciones (no empuja la grilla) */}
              <div
                className={`sticky z-30 -mx-3 border-t border-line bg-card/95 px-3 py-3 shadow-[0_-8px_24px_rgb(12_26_31/0.08)] backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:shadow-panel ${
                  pickedList.length > 0
                    ? 'bottom-[calc(3.75rem+env(safe-area-inset-bottom))] md:bottom-3'
                    : 'bottom-[calc(3.75rem+env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none'
                }`}
              >
                {pickedList.length > 0 ? (
                  <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {pickedList.map((p) => (
                      <div
                        key={pickKey(p)}
                        className="inline-flex max-w-[14rem] shrink-0 items-center gap-2 rounded-xl border border-brand/30 bg-brand-soft/70 py-1.5 pl-1.5 pr-1"
                      >
                        <ProductThumb src={p.imagen} alt={p.nombre} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-bold uppercase tracking-wide text-muted">
                            {STORES[p.storeId].nombre}
                          </p>
                          <p className="truncate text-xs font-semibold text-ink">{p.nombre}</p>
                        </div>
                        <button
                          type="button"
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-white hover:text-ink"
                          aria-label={`Quitar ${p.nombre}`}
                          onClick={() =>
                            setPicked((prev) => {
                              const next = { ...prev }
                              delete next[pickKey(p)]
                              return next
                            })
                          }
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mb-3 text-xs text-muted sm:hidden">Ningún producto marcado todavía.</p>
                )}
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    className={btnGhost('w-full sm:w-auto')}
                    onClick={() => setScreen({ kind: 'detail', id: activeCat.id })}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className={btnPrimary('w-full sm:w-auto')}
                    disabled={pickedList.length === 0}
                    onClick={savePicked}
                  >
                    <Plus className="size-4" />
                    {pickedList.length > 0
                      ? `Agregar ${pickedList.length} a la categoría`
                      : 'Agregar a la categoría'}
                  </button>
                </div>
              </div>
              {/* Espacio para que el último resultado no quede bajo la barra */}
              {pickedList.length > 0 ? <div className="h-2" aria-hidden /> : null}
            </>
          ) : null}
        </>
      ) : null}

      {screen.kind !== 'home' && !activeCat ? (
        <div className={panel('px-5 py-8 text-center')}>
          <p className="text-sm text-muted">No se encontró la categoría.</p>
          <button type="button" className={btnPrimary('mt-4')} onClick={goHome}>
            Volver
          </button>
        </div>
      ) : null}
    </div>
  )
}
