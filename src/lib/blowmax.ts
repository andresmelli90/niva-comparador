import { resolveNivaCategory } from './categories'
import { type StoreProduct } from './vtex'

const BLOWMAX_PROXY = '/blowmax'

type BlowmaxSearchItem = {
  uuid?: string
  id?: number | null
  name?: string
  brand?: string
  sku?: string | null
  gtin?: string | null
  price?: number
  listPrice?: number
  link?: string | null
  image?: string | null
  categories?: string[]
  available?: boolean
}

type BlowmaxSearchResponse = {
  products?: BlowmaxSearchItem[]
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100
}

function normalizeBlowmaxProduct(item: BlowmaxSearchItem): StoreProduct | null {
  const nombre = String(item.name || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!nombre) return null

  const priceRaw = Number(item.price)
  const listRaw = Number(item.listPrice)
  const price = Number.isFinite(priceRaw) && priceRaw > 0 ? roundMoney(priceRaw) : null
  const listPrice =
    Number.isFinite(listRaw) && listRaw > 0 ? roundMoney(listRaw) : price

  const cats = Array.isArray(item.categories) ? item.categories : []
  const gtin = item.gtin ? String(item.gtin).replace(/\D/g, '') : null
  const ean = gtin && gtin.length >= 8 && gtin.length <= 14 ? gtin : null

  return {
    nombre,
    marca: String(item.brand || '').trim(),
    sku: item.sku ? String(item.sku) : null,
    ean,
    link: item.link || null,
    imagen: item.image || null,
    categoriaNiva: resolveNivaCategory({
      storeId: 'blowmax',
      categories: [...cats, nombre],
    }),
    tienda: 'BlowMax',
    storeId: 'blowmax',
    precio_lista: listPrice,
    promo:
      listPrice != null && price != null && price < listPrice - 0.5
        ? {
            tipo: 'Oferta',
            texto: 'Precio oferta BlowMax',
            minQty: null,
            aproximado: false,
            inferido: true,
          }
        : null,
    precio_por_unidad_si_aplicas_promo: null,
    precio_por_unidad_si_llevas_2: null,
    precio_ui: price,
    precio_ui_fuente: 'blowmax-search',
    disponible: item.available !== false && price != null,
  }
}

export async function searchBlowmaxProducts(opts: {
  query: string
  limit?: number
  signal?: AbortSignal
}): Promise<StoreProduct[]> {
  const query = opts.query.trim()
  if (!query) return []
  const limit = Math.min(Math.max(opts.limit ?? 12, 1), 40)

  const url = `${BLOWMAX_PROXY}/search/${encodeURIComponent(query)}?limit=${limit}`
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: opts.signal,
  })
  if (!res.ok) {
    throw new Error(`BlowMax respondió ${res.status}`)
  }

  const data = (await res.json()) as BlowmaxSearchResponse
  const rows = Array.isArray(data.products) ? data.products : []
  const out: StoreProduct[] = []
  for (const row of rows) {
    const p = normalizeBlowmaxProduct(row)
    if (p) out.push(p)
  }
  return out
}
