import { Link2, LoaderCircle, Plus, Search, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ProductThumb } from '../components/ProductThumb'
import {
  addProductToLink,
  deleteManualLink,
  memberLabel,
  readManualLinks,
  removeMemberFromLink,
  upsertManualLinkFromProducts,
  type ManualLinkGroup,
  type ProductRef,
} from '../lib/manualLinks'
import { readEnabledStores, readStoredCp, readStoredSucursalIds } from '../lib/prefs'
import { listAllSucursales, type Sucursal } from '../lib/stores'
import {
  formatArs,
  searchAllStores,
  STORE_IDS,
  STORES,
  type StoreId,
  type StoreProduct,
} from '../lib/vtex'
import { btnGhost, btnPrimary, fieldInput, fieldLabel, panel } from '../lib/ui'

type DraftMode =
  | { kind: 'create' }
  | { kind: 'add-to'; groupId: string }
  | null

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
          {[member.marca, member.ean ? `EAN ${member.ean}` : null, member.sku ? `SKU ${member.sku}` : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      {onRemove ? (
        <button
          type="button"
          className={btnGhost('h-8 shrink-0 px-2 text-xs')}
          onClick={onRemove}
          title="Quitar de la unión"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}

export function ManualLinksPage() {
  const [links, setLinks] = useState<ManualLinkGroup[]>(() => readManualLinks())
  const [draft, setDraft] = useState<DraftMode>(null)
  const [picked, setPicked] = useState<Partial<Record<StoreId, StoreProduct>>>({})
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<StoreProduct[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [sucursales, setSucursales] = useState<Partial<Record<StoreId, Sucursal>>>({})
  const abortRef = useRef<AbortController | null>(null)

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
      })
    })
    return () => ac.abort()
  }, [])

  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  const editingGroup = draft?.kind === 'add-to' ? links.find((g) => g.id === draft.groupId) : null

  const pickedList = useMemo(
    () => STORE_IDS.map((id) => picked[id]).filter((p): p is StoreProduct => Boolean(p)),
    [picked],
  )

  function refresh() {
    setLinks(readManualLinks())
  }

  function openCreate() {
    abortRef.current?.abort()
    setDraft({ kind: 'create' })
    setPicked({})
    setQuery('')
    setResults([])
    setSearchError(null)
  }

  function openAddTo(groupId: string) {
    abortRef.current?.abort()
    setDraft({ kind: 'add-to', groupId })
    setPicked({})
    setQuery('')
    setResults([])
    setSearchError(null)
  }

  function closeDraft() {
    abortRef.current?.abort()
    setDraft(null)
    setPicked({})
    setQuery('')
    setResults([])
    setSearchError(null)
    setSearching(false)
  }

  function handleDelete(id: string) {
    setLinks(deleteManualLink(id))
    if (draft?.kind === 'add-to' && draft.groupId === id) closeDraft()
  }

  function handleRemoveMember(groupId: string, member: ProductRef) {
    setLinks(removeMemberFromLink(groupId, member))
  }

  function togglePick(product: StoreProduct) {
    setPicked((prev) => {
      const cur = prev[product.storeId]
      if (cur && (cur.sku === product.sku || cur.ean === product.ean || cur.nombre === product.nombre)) {
        const next = { ...prev }
        delete next[product.storeId]
        return next
      }
      return { ...prev, [product.storeId]: product }
    })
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
        },
        sellersByStore: {
          jumbo: jumbo?.sellerIds,
          changomas: chango?.sellerIds,
          vea: vea?.sellerIds,
          coto: coto?.sellerIds,
          carrefour: carrefour?.sellerIds,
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
    if (draft?.kind === 'create') {
      if (pickedList.length < 2) {
        setSearchError('Elegí al menos 2 productos de tiendas distintas.')
        return
      }
      setLinks(upsertManualLinkFromProducts(pickedList))
      closeDraft()
      return
    }
    if (draft?.kind === 'add-to') {
      if (pickedList.length === 0) {
        setSearchError('Elegí al menos un producto.')
        return
      }
      let next = readManualLinks()
      for (const p of pickedList) {
        next = addProductToLink(draft.groupId, p)
      }
      setLinks(next)
      closeDraft()
    }
  }

  function isPicked(p: StoreProduct) {
    const cur = picked[p.storeId]
    if (!cur) return false
    if (p.sku && cur.sku && p.sku === cur.sku) return true
    if (p.ean && cur.ean && p.ean === cur.ean) return true
    return cur.nombre === p.nombre
  }

  const resultsByStore = useMemo(() => {
    return STORE_IDS.map((id) => ({
      storeId: id,
      items: results.filter((p) => p.storeId === id),
    })).filter((g) => g.items.length > 0)
  }, [results])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Uniones manuales
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted">
            Acá ves todos los productos que uniste a mano. Podés borrar una unión, sacar una tienda
            o agregar otra buscando el producto.
          </p>
        </div>
        <button type="button" className={btnPrimary()} onClick={openCreate} disabled={Boolean(draft)}>
          <Plus className="size-4" />
          Nueva unión
        </button>
      </div>

      {draft ? (
        <section className={panel('space-y-4 p-4 sm:p-5')}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink">
                {draft.kind === 'create' ? 'Nueva unión' : 'Agregar a la unión'}
              </h2>
              <p className="mt-0.5 text-sm text-muted">
                {draft.kind === 'create'
                  ? 'Buscá y elegí un producto por tienda (mínimo 2).'
                  : 'Buscá un producto de otra tienda (o reemplazá una existente).'}
              </p>
            </div>
            <button type="button" className={btnGhost('h-9 px-2.5')} onClick={closeDraft}>
              <X className="size-4" />
              Cerrar
            </button>
          </div>

          {editingGroup ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {editingGroup.members.map((m) => (
                <MemberChip key={`${m.storeId}-${m.sku || m.ean || m.nameKey}`} member={m} />
              ))}
            </div>
          ) : null}

          {pickedList.length > 0 ? (
            <div>
              <p className={fieldLabel()}>Seleccionados ({pickedList.length})</p>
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
            </div>
          ) : null}

          <form onSubmit={runSearch} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label className={fieldLabel()} htmlFor="union-search">
                Buscar producto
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
            <div className="max-h-96 space-y-4 overflow-y-auto">
              {resultsByStore.map(({ storeId, items }) => {
                const alreadyInGroup =
                  draft.kind === 'add-to' &&
                  editingGroup?.members.some((m) => m.storeId === storeId)
                return (
                  <section key={storeId}>
                    <div className="sticky top-0 z-10 mb-2 flex items-center justify-between gap-2 border-b border-line bg-card pb-1.5">
                      <h3 className="text-sm font-bold text-ink">{STORES[storeId].nombre}</h3>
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
                )
              })}
            </div>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3">
            <button type="button" className={btnGhost()} onClick={closeDraft}>
              Cancelar
            </button>
            <button
              type="button"
              className={btnPrimary()}
              onClick={saveDraft}
              disabled={draft.kind === 'create' ? pickedList.length < 2 : pickedList.length < 1}
            >
              <Link2 className="size-4" />
              Guardar
            </button>
          </div>
        </section>
      ) : null}

      {links.length === 0 && !draft ? (
        <div className={panel('px-5 py-10 text-center')}>
          <p className="text-sm text-muted">
            Todavía no hay uniones. Creá una acá o usá <strong>Unir</strong> en Comparar.
          </p>
          <button type="button" className={btnPrimary('mt-4')} onClick={openCreate}>
            <Plus className="size-4" />
            Nueva unión
          </button>
        </div>
      ) : (
        <ul className="space-y-4">
          {links.map((group) => (
            <li key={group.id} className={panel('overflow-hidden')}>
              <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {group.members.length} tiendas unidas
                  </p>
                  <p className="text-xs text-muted">{formatDate(group.createdAt)}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    className={btnGhost('h-8 px-2.5 text-xs')}
                    onClick={() => openAddTo(group.id)}
                    disabled={Boolean(draft)}
                  >
                    <Plus className="size-3.5" />
                    Agregar
                  </button>
                  <button
                    type="button"
                    className={btnGhost('h-8 px-2.5 text-xs')}
                    onClick={() => handleDelete(group.id)}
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
                    onRemove={() => handleRemoveMember(group.id, m)}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      {links.length > 0 ? (
        <p className="text-center text-xs text-muted">
          {links.length} unión{links.length === 1 ? '' : 'es'} · se guardan en este navegador
          <button type="button" className="ml-2 underline hover:text-ink" onClick={refresh}>
            Actualizar
          </button>
        </p>
      ) : null}
    </div>
  )
}
