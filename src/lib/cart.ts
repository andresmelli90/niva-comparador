import { normalizeEan, type MatchedRow } from './match'
import { STORE_IDS, STORES, type StoreId, type StoreProduct } from './vtex'

const CART_STORAGE_KEY = 'niva-comparador-cart'
const CART_EVENT = 'niva-comparador-cart-change'

export type CartStorePrice = {
  /** Precio unitario de góndola (sin aplicar umbral NxM / 2da). */
  precioGondola: number
  /** Precio unitario efectivo si se cumple la promo (c/u del paquete). */
  precioPromoUnidad: number | null
  /** Umbral de la promo (2 = 2da al %, 3 = 3x2…). 1 o null = siempre aplica / oferta fija. */
  minQty: number | null
  promo: string | null
  link: string | null
  disponible: boolean
  /** @deprecated snapshots viejos: precio unitario plano */
  precio?: number
}

export type CartLine = {
  id: string
  nombre: string
  marca: string
  ean: string | null
  imagen: string | null
  qty: number
  byStore: Partial<Record<StoreId, CartStorePrice>>
  addedAt: number
}

export type StoreTotal = {
  storeId: StoreId
  total: number | null
  missing: number
  covered: number
}

export type MixPick = {
  lineId: string
  nombre: string
  qty: number
  storeId: StoreId
  unitPrice: number
  lineTotal: number
  promoApplied: boolean
  promo: string | null
}

export type OptimalMix = {
  total: number
  picks: MixPick[]
  uncovered: Array<{ lineId: string; nombre: string; qty: number }>
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100
}

function normalizeEntry(raw: CartStorePrice): CartStorePrice | null {
  // Migración: snapshots viejos solo tenían `precio` (a menudo el de promo).
  if (raw.precioGondola == null || !(raw.precioGondola > 0)) {
    const flat = raw.precio
    if (flat == null || !(flat > 0)) return null
    return {
      precioGondola: flat,
      precioPromoUnidad: null,
      minQty: null,
      promo: raw.promo ?? null,
      link: raw.link ?? null,
      disponible: raw.disponible !== false,
    }
  }
  return {
    precioGondola: raw.precioGondola,
    precioPromoUnidad:
      raw.precioPromoUnidad != null && raw.precioPromoUnidad > 0 ? raw.precioPromoUnidad : null,
    minQty: raw.minQty != null && raw.minQty > 0 ? raw.minQty : null,
    promo: raw.promo ?? null,
    link: raw.link ?? null,
    disponible: raw.disponible !== false,
  }
}

function fromProduct(p: StoreProduct): CartStorePrice | null {
  if (!p.disponible) return null
  const shelf = p.precio_ui
  const lista = p.precio_lista
  const promoUnit = p.precio_por_unidad_si_aplicas_promo
  const minQty = p.promo?.minQty ?? null

  // Oferta fija: se paga el precio_ui siempre.
  if (minQty == null || minQty <= 1) {
    const unit = shelf ?? promoUnit ?? lista
    if (unit == null || !(unit > 0)) return null
    return {
      precioGondola: unit,
      precioPromoUnidad: promoUnit != null && promoUnit > 0 ? promoUnit : null,
      minQty: minQty != null && minQty > 0 ? minQty : null,
      promo: p.promo?.tipo ?? null,
      link: p.link,
      disponible: true,
    }
  }

  // NxM / 2da: góndola = precio_ui; promo c/u si aplica el umbral.
  if (shelf == null || !(shelf > 0)) return null
  return {
    precioGondola: shelf,
    precioPromoUnidad: promoUnit != null && promoUnit > 0 ? promoUnit : null,
    minQty,
    promo: p.promo?.tipo ?? null,
    link: p.link,
    disponible: true,
  }
}

/**
 * Total a pagar en una tienda para `qty` unidades.
 * - Oferta fija / sin umbral: góndola × qty
 * - NxM / 2da al %: grupos de minQty a precio promo; resto a góndola
 */
export function lineTotalForStore(entry: CartStorePrice | undefined | null, qty: number): number | null {
  if (!entry || !entry.disponible) return null
  const q = Math.max(0, Math.floor(qty))
  if (q <= 0) return 0

  const shelf = entry.precioGondola
  const promoUnit = entry.precioPromoUnidad
  const minQty = entry.minQty

  if (!(shelf > 0)) return null

  if (minQty == null || minQty <= 1 || promoUnit == null || !(promoUnit > 0)) {
    return roundMoney(shelf * q)
  }

  const groups = Math.floor(q / minQty)
  const rem = q % minQty
  return roundMoney(groups * minQty * promoUnit + rem * shelf)
}

export function promoAppliesForQty(entry: CartStorePrice | undefined | null, qty: number): boolean {
  if (!entry?.promo || entry.minQty == null || entry.minQty <= 1) return Boolean(entry?.promo)
  return qty >= entry.minQty && entry.precioPromoUnidad != null
}

export function formatStorePriceHint(entry: CartStorePrice, qty: number): string {
  const total = lineTotalForStore(entry, qty)
  if (total == null) return ''
  const unit = roundMoney(total / Math.max(1, qty))
  if (entry.minQty != null && entry.minQty > 1 && entry.promo) {
    if (qty < entry.minQty) {
      return `${formatMoney(unit)} c/u · llevá ${entry.minQty} p/ ${entry.promo}`
    }
    return `${formatMoney(unit)} c/u c/promo · ${entry.promo}`
  }
  if (entry.promo) return `${formatMoney(unit)} c/u · ${entry.promo}`
  return `${formatMoney(unit)} c/u`
}

function formatMoney(n: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n)
}

function snapshotFromRow(row: MatchedRow): Partial<Record<StoreId, CartStorePrice>> {
  const byStore: Partial<Record<StoreId, CartStorePrice>> = {}
  for (const id of STORE_IDS) {
    const p = row.byStore[id]
    if (!p) continue
    const snap = fromProduct(p)
    if (snap) byStore[id] = snap
  }
  return byStore
}

function lineKey(row: MatchedRow): string {
  const ean = normalizeEan(row.ean) || row.ean
  if (ean) return `ean:${ean}`
  return `name:${row.nombre.trim().toLowerCase()}|${row.marca.trim().toLowerCase()}`
}

export function loadCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as CartLine[]
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((l) => l && typeof l.id === 'string' && l.qty > 0)
      .map((l) => {
        const byStore: Partial<Record<StoreId, CartStorePrice>> = {}
        for (const id of STORE_IDS) {
          const rawEntry = l.byStore?.[id]
          if (!rawEntry) continue
          const norm = normalizeEntry(rawEntry)
          if (norm) byStore[id] = norm
        }
        return {
          ...l,
          imagen: l.imagen || null,
          qty: Math.max(1, Math.floor(Number(l.qty) || 1)),
          byStore,
        }
      })
      .filter((l) => Object.keys(l.byStore).length > 0)
  } catch {
    return []
  }
}

export function saveCart(lines: CartLine[]) {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines))
    window.dispatchEvent(new Event(CART_EVENT))
  } catch {
    /* ignore */
  }
}

export function cartLineCount(lines = loadCart()): number {
  return lines.reduce((n, l) => n + l.qty, 0)
}

export function subscribeCart(listener: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === CART_STORAGE_KEY || e.key === null) listener()
  }
  window.addEventListener(CART_EVENT, listener)
  window.addEventListener('storage', onStorage)
  return () => {
    window.removeEventListener(CART_EVENT, listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function addFromMatchedRow(row: MatchedRow, qty = 1): CartLine[] {
  const byStore = snapshotFromRow(row)
  if (Object.keys(byStore).length === 0) return loadCart()

  const lines = loadCart()
  const id = lineKey(row)
  const existing = lines.find((l) => l.id === id)
  if (existing) {
    existing.qty += Math.max(1, Math.floor(qty))
    existing.byStore = byStore
    existing.nombre = row.nombre
    existing.marca = row.marca
    existing.ean = normalizeEan(row.ean) || row.ean
    existing.imagen = row.imagen || existing.imagen || null
  } else {
    lines.push({
      id,
      nombre: row.nombre,
      marca: row.marca,
      ean: normalizeEan(row.ean) || row.ean,
      imagen: row.imagen || null,
      qty: Math.max(1, Math.floor(qty)),
      byStore,
      addedAt: Date.now(),
    })
  }
  saveCart(lines)
  return lines
}

export function setQty(lineId: string, qty: number): CartLine[] {
  const nextQty = Math.floor(qty)
  let lines = loadCart()
  if (nextQty <= 0) {
    lines = lines.filter((l) => l.id !== lineId)
  } else {
    lines = lines.map((l) => (l.id === lineId ? { ...l, qty: nextQty } : l))
  }
  saveCart(lines)
  return lines
}

export function removeLine(lineId: string): CartLine[] {
  const lines = loadCart().filter((l) => l.id !== lineId)
  saveCart(lines)
  return lines
}

export function clearCart(): CartLine[] {
  saveCart([])
  return []
}

export function totalsByStore(lines: CartLine[], enabledStores: StoreId[]): StoreTotal[] {
  return enabledStores.map((storeId) => {
    let total = 0
    let missing = 0
    let covered = 0
    for (const line of lines) {
      const lineTotal = lineTotalForStore(line.byStore[storeId], line.qty)
      if (lineTotal == null) {
        missing += 1
        continue
      }
      covered += 1
      total += lineTotal
    }
    return {
      storeId,
      total: covered === 0 ? null : roundMoney(total),
      missing,
      covered,
    }
  })
}

export function bestStoreTotal(totals: StoreTotal[]): StoreTotal | null {
  let best: StoreTotal | null = null
  for (const t of totals) {
    if (t.total == null) continue
    if (!best || best.total == null) {
      best = t
      continue
    }
    const bestComplete = best.missing === 0
    const tComplete = t.missing === 0
    if (tComplete && !bestComplete) {
      best = t
      continue
    }
    if (tComplete === bestComplete && t.total < best.total) best = t
  }
  return best
}

export function optimalMix(lines: CartLine[], enabledStores: StoreId[]): OptimalMix {
  const picks: MixPick[] = []
  const uncovered: OptimalMix['uncovered'] = []

  for (const line of lines) {
    let bestStore: StoreId | null = null
    let bestTotal: number | null = null
    for (const storeId of enabledStores) {
      const lineTotal = lineTotalForStore(line.byStore[storeId], line.qty)
      if (lineTotal == null) continue
      if (bestTotal == null || lineTotal < bestTotal) {
        bestTotal = lineTotal
        bestStore = storeId
      }
    }
    if (bestStore == null || bestTotal == null) {
      uncovered.push({ lineId: line.id, nombre: line.nombre, qty: line.qty })
      continue
    }
    const entry = line.byStore[bestStore]!
    picks.push({
      lineId: line.id,
      nombre: line.nombre,
      qty: line.qty,
      storeId: bestStore,
      unitPrice: roundMoney(bestTotal / line.qty),
      lineTotal: bestTotal,
      promoApplied: promoAppliesForQty(entry, line.qty),
      promo: entry.promo,
    })
  }

  const total = roundMoney(picks.reduce((s, p) => s + p.lineTotal, 0))
  return { total, picks, uncovered }
}

export function storeLabel(id: StoreId): string {
  return STORES[id].nombre
}
