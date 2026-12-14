import { resolveNivaCategory } from './categories'
import {
  formatArs,
  parseProductPromo,
  type ProductPromo,
  type StoreProduct,
} from './vtex'

export type CotoStoreCode = string

type CotoPriceRow = {
  id?: string
  store?: string
  listPrice?: number
  formatPrice?: number
  saleImage1?: string | null
}

type CotoDiscount = {
  id?: string
  comments?: string | null
  takingText?: string | null
  discountText?: string | null
  discountPrice?: string | null
  regularPriceText?: string | null
}

type CotoResult = {
  value?: string
  data?: {
    id?: string
    url?: string
    price?: CotoPriceRow[]
    sku_id?: string
    sku_plu?: number | string
    discounts?: CotoDiscount[]
    image_url?: string
    product_medium_image_url?: string
    product_large_image_url?: string
    product_brand?: string
    product_main_ean?: string | number
    sku_display_name?: string
    sku_description?: string
    store_availability?: string[]
    product_list_price?: number
    groups?: Array<{
      group_id?: string
      display_name?: string
      path?: string
    }>
  }
}

type CotoSearchResponse = {
  response?: {
    results?: CotoResult[]
    total_num_results?: number
  }
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100
}

function parseMoney(raw: string | null | undefined): number | null {
  if (!raw) return null
  const cleaned = String(raw)
    .replace(/[^\d.,]/g, '')
    .replace(/\.(?=.*\.)/g, '')
    .replace(',', '.')
  const n = Number(cleaned.replace(/[^\d.]/g, ''))
  return Number.isFinite(n) && n > 0 ? n : null
}

function eanString(raw: string | number | null | undefined): string | null {
  if (raw == null || raw === '') return null
  const digits = String(raw).replace(/\D/g, '')
  return digits || null
}

function productLink(urlPath?: string | null): string | null {
  if (!urlPath) return null
  const path = urlPath.startsWith('/') ? urlPath : `/${urlPath}`
  return `https://www.cotodigital.com.ar/sitios/cdigi/productos${path}`
}

/** Interpreta textos de promo Coto (3x2, 30%Dto, 2da Unid 50%…). */
function parseCotoDiscount(
  disc: CotoDiscount | undefined,
  listPrice: number | null,
): { promo: ProductPromo | null; salePrice: number | null; unitWithPromo: number | null } {
  if (!disc) return { promo: null, salePrice: null, unitWithPromo: null }

  const text = [disc.discountText, disc.takingText, disc.comments].filter(Boolean).join(' · ')
  const discountPrice = parseMoney(disc.discountPrice)

  // % off fijo → precio oferta en discountPrice
  const pct = String(disc.discountText || '').match(/(\d+)\s*%\s*dto/i)
  if (pct && discountPrice != null) {
    return {
      promo: {
        tipo: `${pct[1]}%Dto`,
        texto: text || disc.discountText || '',
        minQty: 1,
        aproximado: false,
        inferido: false,
      },
      salePrice: discountPrice,
      unitWithPromo: null,
    }
  }

  // NxM / 2da al %
  const taking = String(disc.takingText || '')
  const label = String(disc.discountText || '')
  const parsed = parseProductPromo(label) || parseProductPromo(taking)

  let factor: number | null = null
  let minQty: number | null = null
  let tipo = label || taking || 'promo'
  const mNxM = label.match(/(\d+)\s*[x×]\s*(\d+)/i)
  if (mNxM) {
    const n = Number(mNxM[1])
    const m = Number(mNxM[2])
    if (n > m && m > 0) {
      factor = m / n
      minQty = n
      tipo = `${n}x${m}`
    }
  } else if (parsed) {
    factor = parsed.factor
    minQty = parsed.minQty
    tipo = parsed.tipo
  }

  if (factor != null && listPrice != null && factor > 0 && factor < 1) {
    return {
      promo: {
        tipo,
        texto: text || tipo,
        minQty,
        aproximado: false,
        inferido: false,
      },
      salePrice: null,
      unitWithPromo: roundMoney(listPrice * factor),
    }
  }

  if (discountPrice != null && listPrice != null && discountPrice < listPrice - 0.5) {
    return {
      promo: {
        tipo: label || 'Oferta',
        texto: text || label || 'Oferta',
        minQty: 1,
        aproximado: false,
        inferido: false,
      },
      salePrice: discountPrice,
      unitWithPromo: null,
    }
  }

  return { promo: null, salePrice: null, unitWithPromo: null }
}

function normalizeCotoProduct(result: CotoResult, storeCode: string): StoreProduct | null {
  const d = result.data
  if (!d) return null

  const name = String(d.sku_display_name || result.value || '').trim()
  if (!name) return null

  const availability = (d.store_availability || []).map(String)
  const available = !storeCode || availability.includes(storeCode)

  const priceRow =
    (d.price || []).find((p) => String(p.store) === storeCode) ||
    (d.price || [])[0] ||
    null

  const listPrice =
    priceRow?.listPrice != null
      ? Number(priceRow.listPrice)
      : d.product_list_price != null
        ? Number(d.product_list_price)
        : null

  const disc = (d.discounts || [])[0]
  const { promo, salePrice, unitWithPromo } = parseCotoDiscount(disc, listPrice)

  const shelf = salePrice != null ? salePrice : listPrice

  const sku = d.sku_id || (d.sku_plu != null ? String(d.sku_plu) : d.id) || null

  const imagen =
    String(d.product_medium_image_url || d.image_url || d.product_large_image_url || '').trim() ||
    null

  const groups = d.groups || []
  const categoriaNiva = resolveNivaCategory({
    storeId: 'coto',
    cotoGroupIds: groups.map((g) => String(g.group_id || '')).filter(Boolean),
    cotoGroupNames: groups.map((g) => String(g.display_name || '')).filter(Boolean),
  })

  return {
    nombre: name,
    marca: String(d.product_brand || '').trim(),
    sku,
    ean: eanString(d.product_main_ean),
    link: productLink(d.url),
    imagen,
    categoriaNiva,
    tienda: 'Coto',
    storeId: 'coto',
    precio_lista: listPrice,
    promo,
    precio_por_unidad_si_aplicas_promo: unitWithPromo,
    precio_por_unidad_si_llevas_2:
      unitWithPromo != null && (promo?.minQty === 2 || String(promo?.tipo || '').startsWith('2da'))
        ? unitWithPromo
        : null,
    precio_ui: shelf,
    precio_ui_fuente: promo ? 'coto-constructor+promo' : 'coto-constructor',
    disponible: available && shelf != null && shelf > 0,
  }
}

export type SearchCotoOptions = {
  query: string
  /** Código de sucursal Coto (ej. 209 Mendoza). */
  storeCode?: string | null
  limit?: number
  signal?: AbortSignal
}

export async function searchCotoProducts(opts: SearchCotoOptions): Promise<StoreProduct[]> {
  const query = opts.query.trim()
  if (!query) return []

  const storeCode = String(opts.storeCode || '').replace(/\D/g, '')
  const limit = Math.min(opts.limit ?? 12, 48)
  const qs = new URLSearchParams()
  qs.set('limit', String(limit))
  if (storeCode) qs.set('store', storeCode)

  const url = `/coto/search/${encodeURIComponent(query)}?${qs.toString()}`
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: opts.signal,
  })
  if (!res.ok) {
    throw new Error(`Coto respondió ${res.status}`)
  }

  const data = (await res.json()) as CotoSearchResponse
  const results = data.response?.results || []
  return results
    .map((r) => normalizeCotoProduct(r, storeCode))
    .filter((p): p is StoreProduct => Boolean(p))
}

export const COTO_SALE_TYPES = [
  { id: '3X2', label: '3x2' },
  { id: '6X5', label: '6x5' },
  { id: '2da Unid 50% DTO!!', label: '2da al 50%' },
  { id: 'Hasta 30% DTO!!', label: 'Hasta 30% dto' },
  { id: 'Hasta 20% DTO!!', label: 'Hasta 20% dto' },
] as const

export type BrowseCotoOffersOptions = {
  saleType: string
  storeCode?: string | null
  limit?: number
  signal?: AbortSignal
}

/** Ofertas Coto por tipo de promo (Constructor browse sale_type). */
export async function browseCotoOffers(opts: BrowseCotoOffersOptions): Promise<{
  items: StoreProduct[]
  total: number | null
}> {
  const saleType = opts.saleType.trim()
  if (!saleType) return { items: [], total: 0 }

  const storeCode = String(opts.storeCode || '').replace(/\D/g, '')
  const limit = Math.min(opts.limit ?? 24, 48)
  const qs = new URLSearchParams()
  qs.set('limit', String(limit))
  if (storeCode) qs.set('store', storeCode)

  const url = `/coto/browse/sale_type/${encodeURIComponent(saleType)}?${qs.toString()}`
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: opts.signal,
  })
  if (!res.ok) {
    throw new Error(`Coto ofertas respondió ${res.status}`)
  }

  const data = (await res.json()) as CotoSearchResponse & {
    response?: { total_num_results?: number }
  }
  const results = data.response?.results || []
  const items = results
    .map((r) => normalizeCotoProduct(r, storeCode))
    .filter((p): p is StoreProduct => Boolean(p))
    .filter((p) => p.promo != null || (p.precio_lista != null && p.precio_ui != null && p.precio_ui < p.precio_lista - 0.5))

  return {
    items,
    total: data.response?.total_num_results ?? items.length,
  }
}

/** Re-export útil para UI/debug. */
export { formatArs }
