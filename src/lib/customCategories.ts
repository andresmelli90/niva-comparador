import { productMatchesManualMember } from './match'
import {
  memberLabel,
  memberSearchQuery,
  productToRef,
  type ProductRef,
} from './manualLinks'
import { readStoredCp, readStoredSucursalIds } from './prefs'
import { listAllSucursales, type Sucursal } from './stores'
import { searchStoreProducts, type StoreId, type StoreProduct } from './vtex'

export type { ProductRef }
export { memberLabel, memberSearchQuery, productToRef }

export const CUSTOM_CATEGORIES_KEY = 'niva-comparador-custom-categories'

export type CustomCategory = {
  id: string
  name: string
  createdAt: number
  /** Productos de cualquier súper (puede haber varios del mismo). */
  members: ProductRef[]
}

function newId() {
  return `cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function refsEqual(a: ProductRef, b: ProductRef): boolean {
  if (a.storeId !== b.storeId) return false
  if (a.ean && b.ean && a.ean === b.ean) return true
  if (a.sku && b.sku && a.sku === b.sku) return true
  if (a.nameKey && b.nameKey && a.nameKey === b.nameKey && a.nameKey.length >= 4) return true
  if (a.nombre && b.nombre && a.nombre.trim().toLowerCase() === b.nombre.trim().toLowerCase()) {
    return true
  }
  return false
}

export function readCustomCategories(): CustomCategory[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CATEGORIES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as CustomCategory[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (c) =>
        c &&
        typeof c.id === 'string' &&
        typeof c.name === 'string' &&
        Array.isArray(c.members),
    )
  } catch {
    return []
  }
}

export function writeCustomCategories(cats: CustomCategory[]) {
  try {
    localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(cats.slice(0, 100)))
  } catch {
    /* ignore */
  }
}

export function getCustomCategory(id: string): CustomCategory | null {
  return readCustomCategories().find((c) => c.id === id) || null
}

export function createCustomCategory(name: string): CustomCategory[] {
  const trimmed = name.trim()
  if (!trimmed) return readCustomCategories()
  const cats = readCustomCategories()
  const cat: CustomCategory = {
    id: newId(),
    name: trimmed,
    createdAt: Date.now(),
    members: [],
  }
  const next = [cat, ...cats]
  writeCustomCategories(next)
  return next
}

export function renameCustomCategory(id: string, name: string): CustomCategory[] {
  const trimmed = name.trim()
  const cats = readCustomCategories()
  if (!trimmed) return cats
  const next = cats.map((c) => (c.id === id ? { ...c, name: trimmed } : c))
  writeCustomCategories(next)
  return next
}

export function deleteCustomCategory(id: string): CustomCategory[] {
  const next = readCustomCategories().filter((c) => c.id !== id)
  writeCustomCategories(next)
  return next
}

export function addProductToCategory(
  categoryId: string,
  product: StoreProduct,
): CustomCategory[] {
  const cats = readCustomCategories()
  const cat = cats.find((c) => c.id === categoryId)
  if (!cat) return cats
  const ref = productToRef(product)
  if (cat.members.some((m) => refsEqual(m, ref))) return cats
  const next = cats.map((c) =>
    c.id === categoryId ? { ...c, members: [...c.members, ref] } : c,
  )
  writeCustomCategories(next)
  return next
}

export function addProductsToCategory(
  categoryId: string,
  products: StoreProduct[],
): CustomCategory[] {
  let cats = readCustomCategories()
  for (const p of products) cats = addProductToCategory(categoryId, p)
  return cats
}

export function removeMemberFromCategory(
  categoryId: string,
  member: ProductRef,
): CustomCategory[] {
  const cats = readCustomCategories()
  const next = cats.map((c) =>
    c.id === categoryId
      ? { ...c, members: c.members.filter((m) => !refsEqual(m, member)) }
      : c,
  )
  writeCustomCategories(next)
  return next
}

function pickBestMatch(items: StoreProduct[], member: ProductRef): StoreProduct | null {
  const exact = items.find((p) => productMatchesManualMember(p, member))
  if (exact) return exact
  // Si hay EAN en el ref, no devolver un producto cualquiera del listado.
  if (member.ean) {
    const byEan = items.find((p) => p.ean && p.ean.replace(/\D/g, '') === member.ean)
    if (byEan) return byEan
    return null
  }
  return items[0] ?? null
}

/** Orden de intentos: EAN → nombre → SKU → nameKey. */
function resolveQueries(member: ProductRef): string[] {
  const out: string[] = []
  const push = (q: string | null | undefined) => {
    const t = String(q || '').trim()
    if (t && !out.includes(t)) out.push(t)
  }
  push(member.ean)
  push(member.nombre)
  push(member.sku)
  push(member.nameKey)
  return out
}

async function resolveWithSucursales(
  member: ProductRef,
  sucursales: Partial<Record<StoreId, Sucursal>>,
  signal?: AbortSignal,
): Promise<StoreProduct | null> {
  const queries = resolveQueries(member)
  if (!queries.length) return null
  const suc = sucursales[member.storeId]
  const cp = readStoredCp()

  for (const q of queries) {
    if (signal?.aborted) return null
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
      if (signal?.aborted) return null
      const hit = pickBestMatch(items, member)
      if (!hit) continue
      return {
        ...hit,
        nombre: member.nombre || hit.nombre,
        marca: member.marca || hit.marca,
        imagen: hit.imagen || member.imagen || null,
        ean: hit.ean || member.ean,
        sku: hit.sku || member.sku,
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return null
      // Probar siguiente query
    }
  }
  return null
}

/** Resuelve precios actuales de todos los productos de una categoría. */
export async function resolveCategoryProducts(
  category: CustomCategory,
  opts: { signal?: AbortSignal } = {},
): Promise<{ items: StoreProduct[]; missing: number }> {
  const stored = readStoredSucursalIds()
  const all = await listAllSucursales({ signal: opts.signal })
  if (opts.signal?.aborted) return { items: [], missing: category.members.length }

  const sucursales: Partial<Record<StoreId, Sucursal>> = {
    jumbo: all.jumbo.find((s) => s.id === stored.jumbo) || all.jumbo[0],
    changomas: all.changomas.find((s) => s.id === stored.changomas) || all.changomas[0],
    vea: all.vea.find((s) => s.id === stored.vea) || all.vea[0],
    coto: all.coto.find((s) => s.id === stored.coto) || all.coto[0],
    carrefour: all.carrefour.find((s) => s.id === stored.carrefour) || all.carrefour[0],
    atomo: all.atomo.find((s) => s.id === stored.atomo) || all.atomo[0],
    blowmax: all.blowmax.find((s) => s.id === stored.blowmax) || all.blowmax[0],
  }

  const results = await Promise.all(
    category.members.map((m) => resolveWithSucursales(m, sucursales, opts.signal)),
  )
  if (opts.signal?.aborted) return { items: [], missing: category.members.length }

  const items = results.filter((p): p is StoreProduct => Boolean(p))
  return { items, missing: category.members.length - items.length }
}
