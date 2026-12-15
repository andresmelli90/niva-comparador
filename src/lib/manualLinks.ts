import {
  normalizeEan,
  normalizeNameKey,
  type ManualLinkInput,
  type ManualLinkMember,
  type MatchedRow,
} from './match'
import type { StoreId, StoreProduct } from './vtex'

export const MANUAL_LINKS_KEY = 'niva-comparador-manual-links'

export type ProductRef = ManualLinkMember
export type ManualLinkGroup = ManualLinkInput & { createdAt: number }

export function productToRef(p: StoreProduct): ProductRef {
  return {
    storeId: p.storeId,
    ean: normalizeEan(p.ean),
    sku: p.sku ? String(p.sku).trim() : null,
    nameKey: normalizeNameKey(p.nombre, p.marca),
    nombre: p.nombre || null,
    marca: p.marca || null,
    imagen: p.imagen || null,
  }
}

export function memberLabel(m: ProductRef): string {
  if (m.nombre?.trim()) return m.nombre.trim()
  if (m.nameKey?.trim()) return m.nameKey.trim()
  if (m.ean) return `EAN ${m.ean}`
  if (m.sku) return `SKU ${m.sku}`
  return 'Producto'
}

/** Query de búsqueda para re-resolver precios de un miembro guardado. */
export function memberSearchQuery(m: ProductRef): string {
  if (m.ean?.trim()) return m.ean.trim()
  if (m.nombre?.trim()) return m.nombre.trim()
  if (m.sku?.trim()) return m.sku.trim()
  if (m.nameKey?.trim()) return m.nameKey.trim()
  return ''
}

export function groupTitle(group: ManualLinkGroup): string {
  const named = group.members.find((m) => m.nombre?.trim())
  if (named?.nombre) return named.nombre.trim()
  return memberLabel(group.members[0])
}

export function refsFromRow(row: MatchedRow): ProductRef[] {
  return Object.values(row.byStore)
    .filter((p): p is StoreProduct => Boolean(p))
    .map(productToRef)
}

function refsOverlap(a: ProductRef, b: ProductRef): boolean {
  if (a.storeId !== b.storeId) return false
  if (a.ean && b.ean && a.ean === b.ean) return true
  if (a.sku && b.sku && a.sku === b.sku) return true
  if (a.nameKey && b.nameKey && a.nameKey === b.nameKey && a.nameKey.length >= 4) return true
  return false
}

export function canLinkRows(a: MatchedRow, b: MatchedRow): boolean {
  if (a.id === b.id) return false
  const storesA = new Set(Object.keys(a.byStore) as StoreId[])
  const storesB = new Set(Object.keys(b.byStore) as StoreId[])
  for (const s of storesA) {
    if (storesB.has(s)) return false
  }
  return storesA.size > 0 && storesB.size > 0
}

export function readManualLinks(): ManualLinkGroup[] {
  try {
    const raw = localStorage.getItem(MANUAL_LINKS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as ManualLinkGroup[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (g) => g && typeof g.id === 'string' && Array.isArray(g.members) && g.members.length >= 2,
    )
  } catch {
    return []
  }
}

export function writeManualLinks(groups: ManualLinkGroup[]) {
  try {
    localStorage.setItem(MANUAL_LINKS_KEY, JSON.stringify(groups.slice(0, 200)))
  } catch {
    /* ignore */
  }
}

function mergeMembers(a: ProductRef[], b: ProductRef[]): ProductRef[] {
  const out = [...a]
  for (const ref of b) {
    const idx = out.findIndex((x) => refsOverlap(x, ref))
    if (idx < 0) {
      out.push(ref)
      continue
    }
    // Preferir etiquetas más completas al fusionar
    const prev = out[idx]
    out[idx] = {
      ...prev,
      ...ref,
      nombre: ref.nombre || prev.nombre,
      marca: ref.marca || prev.marca,
      imagen: ref.imagen || prev.imagen,
      ean: ref.ean || prev.ean,
      sku: ref.sku || prev.sku,
      nameKey: ref.nameKey || prev.nameKey,
    }
  }
  return out
}

function newLinkId() {
  return `link-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/** Une dos filas: crea o fusiona un grupo de link manual. */
export function linkMatchedRows(a: MatchedRow, b: MatchedRow): ManualLinkGroup[] {
  if (!canLinkRows(a, b)) return readManualLinks()
  return upsertManualLink(mergeMembers(refsFromRow(a), refsFromRow(b)))
}

/** Quita uniones que involucren productos de esta fila. */
export function unlinkMatchedRow(row: MatchedRow): ManualLinkGroup[] {
  const refs = refsFromRow(row)
  const groups = readManualLinks().filter(
    (g) => !g.members.some((m) => refs.some((r) => refsOverlap(m, r))),
  )
  writeManualLinks(groups)
  return groups
}

/** Crea o actualiza un grupo a partir de productos buscados. */
export function upsertManualLinkFromProducts(
  products: StoreProduct[],
  existingId?: string | null,
): ManualLinkGroup[] {
  const byStore = new Map<StoreId, StoreProduct>()
  for (const p of products) byStore.set(p.storeId, p)
  return upsertManualLink([...byStore.values()].map(productToRef), existingId)
}

/** Upsert genérico: si quedan < 2 miembros y hay id, elimina el grupo. */
export function upsertManualLink(
  members: ProductRef[],
  existingId?: string | null,
): ManualLinkGroup[] {
  const groups = readManualLinks()
  const uniqueStores = new Set(members.map((m) => m.storeId))
  if (members.length < 2 || uniqueStores.size < 2) {
    if (!existingId) return groups
    const next = groups.filter((g) => g.id !== existingId)
    writeManualLinks(next)
    return next
  }

  // Una sola ref por tienda
  const byStore = new Map<StoreId, ProductRef>()
  for (const m of members) byStore.set(m.storeId, m)
  const clean = [...byStore.values()]

  const existing = existingId ? groups.find((g) => g.id === existingId) : undefined
  const touched: ManualLinkGroup[] = []
  const rest: ManualLinkGroup[] = []
  for (const g of groups) {
    if (existing && g.id === existing.id) continue
    const hits = g.members.some((m) => clean.some((n) => refsOverlap(m, n)))
    if (hits) touched.push(g)
    else rest.push(g)
  }

  let mergedMembers = clean
  for (const g of touched) mergedMembers = mergeMembers(mergedMembers, g.members)
  // De nuevo 1 por tienda
  const finalByStore = new Map<StoreId, ProductRef>()
  for (const m of mergedMembers) finalByStore.set(m.storeId, m)
  const finalMembers = [...finalByStore.values()]
  if (finalMembers.length < 2) {
    writeManualLinks(rest)
    return rest
  }

  const group: ManualLinkGroup = {
    id: existing?.id || touched[0]?.id || newLinkId(),
    members: finalMembers,
    createdAt: existing?.createdAt || touched[0]?.createdAt || Date.now(),
  }

  const next = [group, ...rest]
  writeManualLinks(next)
  return next
}

export function deleteManualLink(id: string): ManualLinkGroup[] {
  const next = readManualLinks().filter((g) => g.id !== id)
  writeManualLinks(next)
  return next
}

/** Quita un miembro; si quedan menos de 2, elimina el grupo. */
export function removeMemberFromLink(
  groupId: string,
  member: ProductRef,
): ManualLinkGroup[] {
  const groups = readManualLinks()
  const group = groups.find((g) => g.id === groupId)
  if (!group) return groups
  const members = group.members.filter((m) => !refsOverlap(m, member))
  return upsertManualLink(members, groupId)
}

/** Agrega/reemplaza el producto de una tienda en un grupo existente. */
export function addProductToLink(
  groupId: string,
  product: StoreProduct,
): ManualLinkGroup[] {
  const groups = readManualLinks()
  const group = groups.find((g) => g.id === groupId)
  if (!group) return groups
  const ref = productToRef(product)
  const withoutStore = group.members.filter((m) => m.storeId !== ref.storeId)
  return upsertManualLink([...withoutStore, ref], groupId)
}
