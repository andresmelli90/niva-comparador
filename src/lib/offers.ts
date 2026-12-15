import { browseCotoOffers, COTO_SALE_TYPES } from './coto'
import {
  effectiveUnitPrice,
  searchStoreProducts,
  STORES,
  type StoreId,
  type StoreProduct,
} from './vtex'

/** Semillas de búsqueda para descubrir promos en VTEX (no hay feed global de ofertas). */
const VTEX_OFFER_SEEDS = [
  'gaseosa',
  'cerveza',
  'leche',
  'yerba',
  'aceite',
  'arroz',
  'fideos',
  'detergente',
]

export { COTO_SALE_TYPES }

export type FetchOffersOptions = {
  storeId: StoreId
  /** Sellers / código Coto de la sucursal. */
  sellerIds?: string[] | null
  geoCoordinates?: string | null
  postalCode?: string | null
  /** Solo Coto: tipo de sale_type. */
  cotoSaleType?: string | null
  limitPerSeed?: number
  signal?: AbortSignal
}

function dedupeProducts(items: StoreProduct[]): StoreProduct[] {
  const byKey = new Map<string, StoreProduct>()
  for (const p of items) {
    const key = p.ean || p.sku || `${p.storeId}:${p.nombre}`
    const prev = byKey.get(key)
    if (!prev) {
      byKey.set(key, p)
      continue
    }
    const prevP = effectiveUnitPrice(prev)
    const nextP = effectiveUnitPrice(p)
    if (nextP != null && (prevP == null || nextP < prevP)) byKey.set(key, p)
  }
  return [...byKey.values()]
}

function hasUsablePromo(p: StoreProduct): boolean {
  if (!p.disponible) return false
  if (p.promo) return true
  // Oferta fija sin etiqueta parseada
  if (
    p.precio_lista != null &&
    p.precio_ui != null &&
    p.precio_ui > 0 &&
    p.precio_lista > p.precio_ui + 0.5
  ) {
    return true
  }
  return false
}

async function fetchVtexOffers(opts: FetchOffersOptions): Promise<StoreProduct[]> {
  const limit = Math.min(opts.limitPerSeed ?? 10, 24)
  const batches = await Promise.all(
    VTEX_OFFER_SEEDS.map(async (query) => {
      try {
        return await searchStoreProducts({
          store: opts.storeId,
          query,
          limit,
          enrichPdp: true,
          postalCode: opts.postalCode,
          sellerIds: opts.sellerIds,
          geoCoordinates: opts.geoCoordinates,
          promoSellerId: opts.sellerIds?.[0] || null,
          signal: opts.signal,
        })
      } catch {
        return [] as StoreProduct[]
      }
    }),
  )

  return dedupeProducts(batches.flat())
    .filter(hasUsablePromo)
    .sort((a, b) => (effectiveUnitPrice(a) ?? Infinity) - (effectiveUnitPrice(b) ?? Infinity))
}

export async function fetchStoreOffers(opts: FetchOffersOptions): Promise<{
  items: StoreProduct[]
  totalHint: number | null
  note?: string
}> {
  if (opts.storeId === 'coto') {
    const saleType = opts.cotoSaleType || COTO_SALE_TYPES[0].id
    const storeCode = opts.sellerIds?.[0] || null
    const { items, total } = await browseCotoOffers({
      saleType,
      storeCode,
      limit: Math.min((opts.limitPerSeed ?? 10) * 2, 36),
      signal: opts.signal,
    })
    return {
      items: dedupeProducts(items).sort(
        (a, b) => (effectiveUnitPrice(a) ?? Infinity) - (effectiveUnitPrice(b) ?? Infinity),
      ),
      totalHint: total,
      note: `Ofertas Coto · ${saleType}`,
    }
  }

  if (opts.storeId === 'atomo') {
    return {
      items: [],
      totalHint: 0,
      note: 'Átomo aún no tiene listado de ofertas en Niva (solo comparación por búsqueda).',
    }
  }

  if (opts.storeId === 'blowmax') {
    return {
      items: [],
      totalHint: 0,
      note: 'BlowMax aún no tiene listado de ofertas en Niva (solo comparación por búsqueda).',
    }
  }

  const items = await fetchVtexOffers(opts)
  return {
    items,
    totalHint: items.length,
    note: `Muestra de ofertas en ${STORES[opts.storeId].nombre} (categorías frecuentes de la sucursal). No es el catálogo completo de descuentos.`,
  }
}

export function groupOffersByPromo(items: StoreProduct[]): Array<{
  tipo: string
  items: StoreProduct[]
}> {
  const map = new Map<string, StoreProduct[]>()
  for (const p of items) {
    const tipo = p.promo?.tipo || (p.precio_lista != null && p.precio_ui != null && p.precio_ui < p.precio_lista - 0.5 ? 'Oferta' : 'Promo')
    const list = map.get(tipo) || []
    list.push(p)
    map.set(tipo, list)
  }
  return [...map.entries()]
    .map(([tipo, groupItems]) => ({ tipo, items: groupItems }))
    .sort((a, b) => b.items.length - a.items.length)
}
