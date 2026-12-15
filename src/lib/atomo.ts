import { resolveNivaCategory } from './categories'
import { type StoreProduct } from './vtex'

const ATOMO_PROXY = '/atomo'

type AtomoSearchItem = {
  type?: string
  img?: string
  link?: string
  pname?: string
  cname?: string
  feats?: string
  price?: string
}

type AtomoSearchResponse = {
  products?: AtomoSearchItem[]
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100
}

/** "4.299,00 $" → 4299 */
export function parseAtomoPrice(raw: string | null | undefined): number | null {
  if (!raw) return null
  const cleaned = String(raw)
    .replace(/\u00a0/g, ' ')
    .replace(/[^\d.,]/g, '')
    .trim()
  if (!cleaned) return null
  // miles con punto, decimales con coma
  const normalized = cleaned.replace(/\./g, '').replace(',', '.')
  const n = Number(normalized)
  return Number.isFinite(n) && n > 0 ? roundMoney(n) : null
}

/** Extrae EAN del slug (...-7790895000430.html) o null. */
export function eanFromAtomoLink(link: string | null | undefined): string | null {
  if (!link) return null
  const m = String(link).match(/-(\d{8,14})(?:\.html)?(?:\?|$)/i)
  return m?.[1] || null
}

/** ID de producto PrestaShop del path (.../9339-nombre...). */
export function skuFromAtomoLink(link: string | null | undefined): string | null {
  if (!link) return null
  try {
    const path = new URL(link, 'https://atomoconviene.com').pathname
    const file = path.split('/').filter(Boolean).pop() || ''
    const m = file.match(/^(\d+)-/)
    return m?.[1] || null
  } catch {
    return null
  }
}

function cleanLink(link: string | null | undefined): string | null {
  if (!link) return null
  try {
    const u = new URL(link, 'https://atomoconviene.com')
    u.searchParams.delete('fast_search')
    return u.toString()
  } catch {
    return link
  }
}

function normalizeAtomoProduct(item: AtomoSearchItem): StoreProduct | null {
  if (item.type && item.type !== 'product') return null
  const nombre = String(item.pname || '').replace(/\s+/g, ' ').trim()
  if (!nombre) return null

  const link = cleanLink(item.link)
  const price = parseAtomoPrice(item.price)
  const ean = eanFromAtomoLink(link)
  const sku = skuFromAtomoLink(link)
  const categoriaHint = [item.cname, item.feats, nombre].filter(Boolean).join(' ')

  return {
    nombre,
    marca: '',
    sku,
    ean,
    link,
    imagen: item.img || null,
    categoriaNiva: resolveNivaCategory({
      storeId: 'atomo',
      categories: item.cname ? [item.cname, nombre] : [nombre],
    }),
    tienda: 'Átomo',
    storeId: 'atomo',
    precio_lista: price,
    promo: null,
    precio_por_unidad_si_aplicas_promo: null,
    precio_por_unidad_si_llevas_2: null,
    precio_ui: price,
    precio_ui_fuente: 'atomo-search',
    disponible: price != null,
  }
}

export async function searchAtomoProducts(opts: {
  query: string
  limit?: number
  signal?: AbortSignal
}): Promise<StoreProduct[]> {
  const query = opts.query.trim()
  if (!query) return []
  const limit = Math.min(Math.max(opts.limit ?? 12, 1), 40)

  const url = `${ATOMO_PROXY}/search/${encodeURIComponent(query)}?limit=${limit}`
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: opts.signal,
  })
  if (!res.ok) {
    throw new Error(`Átomo respondió ${res.status}`)
  }

  const data = (await res.json()) as AtomoSearchResponse
  const rows = Array.isArray(data.products) ? data.products : []
  const out: StoreProduct[] = []
  for (const row of rows) {
    const p = normalizeAtomoProduct(row)
    if (p) out.push(p)
  }
  return out
}
