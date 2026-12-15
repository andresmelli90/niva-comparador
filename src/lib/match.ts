import type { NivaCategoryId } from './categories'
import { effectiveUnitPrice, STORE_IDS, type StoreId, type StoreProduct } from './vtex'

export type MatchKind = 'ean' | 'nombre' | 'manual' | 'solo'

/** Miembro de una unión manual (mismo shape que ProductRef en manualLinks). */
export type ManualLinkMember = {
  storeId: StoreId
  ean: string | null
  sku: string | null
  nameKey: string
  /** Etiquetas opcionales para UI (links viejos pueden no tenerlas). */
  nombre?: string | null
  marca?: string | null
  imagen?: string | null
}

export type ManualLinkInput = {
  id: string
  members: ManualLinkMember[]
}

export type MatchedRow = {
  id: string
  kind: MatchKind
  ean: string | null
  nombre: string
  marca: string
  /** Primera imagen disponible entre tiendas del match. */
  imagen: string | null
  /** Categoría Niva preferida del match (primera tienda con dato). */
  categoriaNiva: NivaCategoryId
  byStore: Partial<Record<StoreId, StoreProduct>>
  /** Precio efectivo más bajo entre tiendas con dato */
  mejorPrecio: number | null
  mejorTienda: StoreId | null
  /** Diferencia absoluta entre max y min efectivo (solo si hay 2+ precios) */
  ahorro: number | null
}

/** Fila mínima para agregar un solo producto al carrito (p. ej. desde Descuentos). */
export function productToMatchedRow(p: StoreProduct): MatchedRow {
  return {
    id: `solo-${p.storeId}-${p.sku ?? p.ean ?? p.nombre}`,
    kind: 'solo',
    ean: normalizeEan(p.ean) ?? p.ean,
    nombre: p.nombre,
    marca: p.marca,
    imagen: p.imagen,
    categoriaNiva: p.categoriaNiva || 'otros',
    byStore: { [p.storeId]: p },
    mejorPrecio: effectiveUnitPrice(p),
    mejorTienda: p.storeId,
    ahorro: null,
  }
}

const STORE_ORDER: StoreId[] = STORE_IDS

/** Dígito verificador EAN-13 (GS1) a partir del cuerpo de 12 dígitos. */
function ean13CheckDigit(body12: string): string {
  let sum = 0
  for (let i = 0; i < 12; i++) {
    const d = Number(body12[i])
    // Desde la derecha: pesos 3,1,3,1…
    const weight = (11 - i) % 2 === 0 ? 3 : 1
    sum += d * weight
  }
  return String((10 - (sum % 10)) % 10)
}

/**
 * EAN solo dígitos, comparable entre tiendas.
 * Completa EAN-13 si falta el dígito verificador (12→13), p. ej.
 * 779089564047 ↔ 7790895640476.
 */
export function normalizeEan(ean: string | null | undefined): string | null {
  if (!ean) return null
  let digits = ean.replace(/\D/g, '')
  if (digits.length < 8) return null
  // Varias fichas VTEX traen el GTIN sin check digit (12). Completar a EAN-13.
  if (digits.length === 12) {
    digits = `${digits}${ean13CheckDigit(digits)}`
  }
  // Unificar EANs con ceros a la izquierda (UPC→EAN)
  return digits.replace(/^0+/, '') || digits
}

/**
 * Clave de nombre: minúsculas, sin acentos, sin unidades ruidosas duplicadas,
 * solo letras/números. Preserva decimales (2,5 → 2.5) antes de limpiar.
 */
export function normalizeNameKey(nombre: string, marca?: string | null): string {
  const raw = `${marca ?? ''} ${nombre}`.toLowerCase().normalize('NFD')
  const noAccents = raw.replace(/\p{M}/gu, '')
  return noAccents
    .replace(/\b(saborizada|agua|bebida|gaseosa)\b/g, ' ')
    .replace(/(\d+),(\d+)/g, '$1.$2')
    .replace(/\b(\d+(?:\.\d+)?)\s*(lts?|litros?|l|ml|cc|kg|g|gr)\b/g, ' $1$2 ')
    // 1.5lt / 1.5lts → 1.5l (misma clave entre Jumbo/Chango/Vea)
    .replace(/\b(\d+(?:\.\d+)?)(lts?|litros?)\b/g, '$1l')
    .replace(/[^a-z0-9.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isComboName(nombre: string): boolean {
  return /\b(combo|d[uú]o|pack\s*x\s*\d+|multipack|x\s*\d+\s*u)\b/i.test(nombre)
}

/**
 * Mismo EAN ⇒ mismo producto.
 * Única excepción: unitario vs combo/pack que a veces reutilizan EAN en el catálogo.
 * (Tamaño/nombre ya no se miran: 2.2 vs 2.25, cc vs ml, etc.)
 */
export function eanPairLooksCompatible(a: StoreProduct, b: StoreProduct): boolean {
  return isComboName(a.nombre) === isComboName(b.nombre)
}

function buildRow(
  kind: MatchKind,
  products: StoreProduct[],
  id: string,
): MatchedRow {
  const byStore: Partial<Record<StoreId, StoreProduct>> = {}
  for (const p of products) {
    const prev = byStore[p.storeId]
    // Si hay duplicados en la misma tienda, nos quedamos con el más barato (con promo)
    const prevPrice = effectiveUnitPrice(prev)
    const nextPrice = effectiveUnitPrice(p)
    if (!prev || (nextPrice != null && (prevPrice == null || nextPrice < prevPrice))) {
      byStore[p.storeId] = p
    }
  }

  const preferred =
    byStore.jumbo ??
    byStore.changomas ??
    byStore.vea ??
    byStore.coto ??
    byStore.carrefour ??
    products[0]

  let mejorPrecio: number | null = null
  let mejorTienda: StoreId | null = null
  const prices: number[] = []

  for (const idStore of STORE_ORDER) {
    const price = effectiveUnitPrice(byStore[idStore])
    if (price == null) continue
    prices.push(price)
    if (mejorPrecio == null || price < mejorPrecio) {
      mejorPrecio = price
      mejorTienda = idStore
    }
  }

  const ahorro =
    prices.length >= 2 ? Math.round((Math.max(...prices) - Math.min(...prices)) * 100) / 100 : null

  const imagen =
    STORE_ORDER.map((s) => byStore[s]?.imagen).find((u) => Boolean(u)) ||
    preferred?.imagen ||
    null

  const categoriaNiva =
    STORE_ORDER.map((s) => byStore[s]?.categoriaNiva).find((c) => c && c !== 'otros') ||
    preferred?.categoriaNiva ||
    'otros'

  return {
    id,
    kind,
    ean: normalizeEan(preferred?.ean) ?? preferred?.ean ?? null,
    nombre: preferred?.nombre ?? 'Producto',
    marca: preferred?.marca ?? '',
    imagen,
    categoriaNiva,
    byStore,
    mejorPrecio,
    mejorTienda,
    ahorro,
  }
}

/**
 * Empareja productos entre tiendas:
 * 0) uniones manuales del usuario
 * 1) EAN exacto
 * 2) nombre+marca normalizados
 * 3) resto como filas "solo"
 */
export function productMatchesManualMember(p: StoreProduct, ref: ManualLinkMember): boolean {
  if (p.storeId !== ref.storeId) return false
  const ean = normalizeEan(p.ean)
  if (ref.ean && ean && ref.ean === ean) return true
  if (ref.sku && p.sku && String(p.sku).trim() === ref.sku) return true
  const nameKey = normalizeNameKey(p.nombre, p.marca)
  if (ref.nameKey && nameKey && ref.nameKey === nameKey && ref.nameKey.length >= 4) return true
  return false
}

export function matchProducts(
  items: StoreProduct[],
  manualLinks: ManualLinkInput[] = [],
): MatchedRow[] {
  const unused = new Set(items.map((_, i) => i))
  const rows: MatchedRow[] = []
  let seq = 0

  // --- 0) Uniones manuales ---
  for (const link of manualLinks) {
    const picked: number[] = []
    const usedStore = new Set<StoreId>()
    for (const i of unused) {
      const p = items[i]
      if (usedStore.has(p.storeId)) continue
      if (!link.members.some((m) => productMatchesManualMember(p, m))) continue
      picked.push(i)
      usedStore.add(p.storeId)
    }
    if (picked.length < 2) continue
    for (const i of picked) unused.delete(i)
    rows.push(
      buildRow(
        'manual',
        picked.map((i) => items[i]),
        `manual-${link.id}-${seq++}`,
      ),
    )
  }

  // --- 1) Por EAN ---
  const byEan = new Map<string, number[]>()
  for (const i of unused) {
    const ean = normalizeEan(items[i].ean)
    if (!ean) continue
    const list = byEan.get(ean) ?? []
    list.push(i)
    byEan.set(ean, list)
  }

  for (const [ean, idxs] of byEan) {
    const byStoreIdx = new Map<StoreId, number[]>()
    for (const i of idxs) {
      if (!unused.has(i)) continue
      const sid = items[i].storeId
      const list = byStoreIdx.get(sid) ?? []
      list.push(i)
      byStoreIdx.set(sid, list)
    }
    if (byStoreIdx.size < 2) continue

    // Una fila por EAN con hasta 1 producto compatible por tienda.
    const usedLocal = new Set<number>()
    const seedStore = STORE_ORDER.find((s) => (byStoreIdx.get(s) || []).length > 0)
    if (!seedStore) continue

    for (const seedIdx of byStoreIdx.get(seedStore) || []) {
      if (usedLocal.has(seedIdx) || !unused.has(seedIdx)) continue
      const picked: number[] = [seedIdx]
      const seed = items[seedIdx]

      for (const sid of STORE_ORDER) {
        if (sid === seedStore) continue
        const candidates = byStoreIdx.get(sid) || []
        const matchIdx = candidates.find(
          (i) => unused.has(i) && !usedLocal.has(i) && eanPairLooksCompatible(seed, items[i]),
        )
        if (matchIdx != null) picked.push(matchIdx)
      }

      if (picked.length < 2) continue
      for (const i of picked) {
        usedLocal.add(i)
        unused.delete(i)
      }
      rows.push(
        buildRow(
          'ean',
          picked.map((i) => items[i]),
          `ean-${ean}-${seq++}`,
        ),
      )
    }
  }

  // --- 2) Por nombre normalizado (solo índices aún libres) ---
  const byName = new Map<string, number[]>()
  for (const i of unused) {
    const p = items[i]
    const key = normalizeNameKey(p.nombre, p.marca)
    if (key.length < 4) continue
    const list = byName.get(key) ?? []
    list.push(i)
    byName.set(key, list)
  }

  for (const [key, idxs] of byName) {
    const free = idxs.filter((i) => unused.has(i))
    const stores = new Set(free.map((i) => items[i].storeId))
    if (stores.size < 2) continue
    const group = free.map((i) => items[i])
    free.forEach((i) => unused.delete(i))
    rows.push(buildRow('nombre', group, `name-${key.slice(0, 40)}-${seq++}`))
  }

  // --- 3) Solo una tienda ---
  for (const i of unused) {
    const p = items[i]
    rows.push(buildRow('solo', [p], `solo-${p.storeId}-${p.sku ?? i}-${seq++}`))
  }

  // Pares primero, mayor ahorro, luego precio
  rows.sort((a, b) => {
    const aPair = a.kind === 'solo' ? 1 : 0
    const bPair = b.kind === 'solo' ? 1 : 0
    if (aPair !== bPair) return aPair - bPair
    const aAh = a.ahorro ?? -1
    const bAh = b.ahorro ?? -1
    if (bAh !== aAh) return bAh - aAh
    return (a.mejorPrecio ?? Infinity) - (b.mejorPrecio ?? Infinity)
  })

  return rows
}

export function matchStats(rows: MatchedRow[]) {
  const paired = rows.filter((r) => r.kind !== 'solo')
  return {
    total: rows.length,
    paired: paired.length,
    byEan: rows.filter((r) => r.kind === 'ean').length,
    byNombre: rows.filter((r) => r.kind === 'nombre').length,
    solo: rows.filter((r) => r.kind === 'solo').length,
  }
}
