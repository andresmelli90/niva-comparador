/** Proxy BlowMax (Kodea eCommerce): scrape /productos?q= → window.data.products. */

export const BLOWMAX_BASE = 'https://blowmax.com.ar'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

/** @type {Map<string, { status: number, headers: Record<string, string>, body: Buffer, ts: number }>} */
const responseCache = new Map()
const RESPONSE_CACHE_TTL_MS = 3 * 60 * 1000
const RESPONSE_CACHE_MAX = 60

function responseCacheGet(key) {
  const hit = responseCache.get(key)
  if (!hit) return null
  if (Date.now() - hit.ts > RESPONSE_CACHE_TTL_MS) {
    responseCache.delete(key)
    return null
  }
  return hit
}

function responseCacheSet(key, value) {
  responseCache.set(key, { ...value, ts: Date.now() })
  if (responseCache.size <= RESPONSE_CACHE_MAX) return
  const oldest = [...responseCache.entries()].sort((a, b) => a[1].ts - b[1].ts)
  const drop = responseCache.size - RESPONSE_CACHE_MAX
  for (let i = 0; i < drop; i++) responseCache.delete(oldest[i][0])
}

function absUrl(pathOrUrl) {
  if (!pathOrUrl) return null
  try {
    return new URL(pathOrUrl, BLOWMAX_BASE).toString()
  } catch {
    return null
  }
}

/**
 * Extrae el objeto de window.data.products embebido en el HTML SSR de Kodea.
 * @param {string} html
 * @returns {Record<string, any> | null}
 */
export function extractBlowmaxProductsMap(html) {
  const marker = 'window.data.products = Object.assign(window.data.products,'
  const idx = html.indexOf(marker)
  if (idx < 0) {
    // fallback: asignación directa
    const alt = html.indexOf('window.data.products = {')
    if (alt < 0) return null
    const start = html.indexOf('{', alt)
    const json = sliceBalancedObject(html, start)
    if (!json) return null
    try {
      return JSON.parse(json)
    } catch {
      return null
    }
  }
  const start = html.indexOf('{', idx + marker.length)
  if (start < 0) return null
  const json = sliceBalancedObject(html, start)
  if (!json) return null
  try {
    return JSON.parse(json)
  } catch {
    return null
  }
}

/** Recorre desde `{` hasta el `}` balanceado (respeta strings). */
function sliceBalancedObject(src, start) {
  if (src[start] !== '{') return null
  let depth = 0
  let inString = false
  let escape = false
  for (let i = start; i < src.length; i++) {
    const ch = src[i]
    if (inString) {
      if (escape) {
        escape = false
        continue
      }
      if (ch === '\\') {
        escape = true
        continue
      }
      if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
      continue
    }
    if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return src.slice(start, i + 1)
    }
  }
  return null
}

/**
 * Normaliza un producto Kodea a shape liviano para el cliente.
 * @param {string} uuid
 * @param {any} raw
 */
export function normalizeBlowmaxRaw(uuid, raw) {
  if (!raw || typeof raw !== 'object') return null
  const name = String(raw.name || '').replace(/\s+/g, ' ').trim()
  if (!name) return null

  const variations = Array.isArray(raw.variations) ? raw.variations : []
  const priced = variations
    .map((v) => ({
      sku: v?.sku != null ? String(v.sku) : null,
      gtin: v?.gtin != null ? String(v.gtin) : null,
      price: Number(v?.sellingPrice ?? v?.price ?? NaN),
      discounted: v?.discountedPrice != null ? Number(v.discountedPrice) : null,
      stock: Number(v?.stock ?? 0),
      availability: String(v?.availability || ''),
    }))
    .filter((v) => Number.isFinite(v.price) && v.price > 0)

  priced.sort((a, b) => a.price - b.price)
  const best = priced[0] || null

  let price =
    best?.price ??
    (Number.isFinite(Number(raw.minSellingPrice)) ? Number(raw.minSellingPrice) : null) ??
    (Number.isFinite(Number(raw.maxSellingPrice)) ? Number(raw.maxSellingPrice) : null)

  let discountedPrice = best?.discounted
  if (discountedPrice != null && (!Number.isFinite(discountedPrice) || discountedPrice <= 0)) {
    discountedPrice = null
  }

  const selling = discountedPrice != null && discountedPrice < price ? discountedPrice : price
  if (selling == null || !Number.isFinite(selling) || selling <= 0) return null

  const brand =
    raw.brand && typeof raw.brand === 'object'
      ? String(raw.brand.name || '').trim()
      : String(raw.brand || '').trim()

  const detailPath =
    (raw.urls && raw.urls.detail) ||
    (raw.slug ? `/producto/${raw.slug}` : null) ||
    null

  const imagePath =
    (Array.isArray(raw.urls?.images) && raw.urls.images[0]) ||
    (Array.isArray(raw.gallery?.[0]?.gallery) &&
      raw.gallery[0].gallery[0] &&
      `/images/product_image/${raw.gallery[0].gallery[0].id}/0?version=${raw.gallery[0].gallery[0].version || ''}`) ||
    null

  const categories = Array.isArray(raw.categoryNamePath)
    ? raw.categoryNamePath.map((c) => String(c || '').trim()).filter(Boolean)
    : []

  const gtin = best?.gtin || null
  const sku = String(raw.sku || best?.sku || '').trim() || null
  const inStock =
    best?.availability === 'in stock' ||
    Number(raw.totalNetStock ?? best?.stock ?? 0) > 0 ||
    String(raw.availability || '') === 'in stock'

  return {
    uuid: String(uuid),
    id: raw.id != null ? Number(raw.id) : null,
    name,
    brand,
    sku,
    gtin,
    price: selling,
    listPrice: price,
    link: absUrl(detailPath),
    image: absUrl(imagePath),
    categories,
    available: inStock,
  }
}

/**
 * Rutas:
 *   /search/<query>?limit=12
 *   /health
 */
export async function forwardBlowmax({ pathWithQuery, method = 'GET' }) {
  const raw = String(pathWithQuery || '/')
  const url = new URL(raw, 'http://local')
  const path = url.pathname

  if (path === '/health' || path === '/') {
    return {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: Buffer.from(JSON.stringify({ ok: true, store: 'blowmax' }), 'utf8'),
    }
  }

  if (method !== 'GET' && method !== 'HEAD') {
    return {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
      body: Buffer.from(JSON.stringify({ error: 'method_not_allowed' }), 'utf8'),
    }
  }

  const searchMatch = path.match(/^\/search\/(.+)$/)
  if (!searchMatch) {
    return {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
      body: Buffer.from(JSON.stringify({ error: 'not_found' }), 'utf8'),
    }
  }

  const query = decodeURIComponent(searchMatch[1] || '').trim()
  if (!query) {
    return {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
      body: Buffer.from(JSON.stringify({ error: 'query_required' }), 'utf8'),
    }
  }

  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 12) || 12, 1), 40)
  const upstream = new URL(`${BLOWMAX_BASE}/productos`)
  upstream.searchParams.set('q', query)

  const cacheKey = `${upstream.toString()}|l${limit}`
  const cached = responseCacheGet(cacheKey)
  if (cached) {
    return {
      status: cached.status,
      headers: { ...cached.headers, 'x-niva-cache': 'HIT' },
      body: cached.body,
    }
  }

  const res = await fetch(upstream, {
    method: 'GET',
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent': UA,
      'Accept-Language': 'es-AR,es;q=0.9',
      Referer: `${BLOWMAX_BASE}/`,
    },
  })

  if (!res.ok) {
    return {
      status: res.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: Buffer.from(
        JSON.stringify({ error: 'upstream_error', status: res.status, products: [] }),
        'utf8',
      ),
    }
  }

  const html = await res.text()
  const map = extractBlowmaxProductsMap(html)
  const products = []
  if (map) {
    for (const [uuid, raw] of Object.entries(map)) {
      const n = normalizeBlowmaxRaw(uuid, raw)
      if (n) products.push(n)
      if (products.length >= limit) break
    }
  }

  const payload = Buffer.from(JSON.stringify({ products, query, total: products.length }), 'utf8')
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'x-niva-cache': 'MISS',
  }

  if (method === 'GET') {
    responseCacheSet(cacheKey, { status: 200, headers, body: payload })
  }

  return { status: 200, headers, body: payload }
}
