/** Proxy Coto Digital → Constructor.io (catálogo público). */

export const COTO_CNSTRC_KEY = 'key_r6xzz4IAoTWcipni'
export const COTO_CNSTRC_BASE = 'https://ac.cnstrc.com'
export const COTO_PUBLIC_BASE = 'https://www.cotodigital.com.ar'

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

/**
 * Rutas:
 *   /search/<query>?store=209&limit=12
 *   /browse/sale_type/<type>?store=209&limit=24
 *   /health
 */
export async function forwardCoto({ pathWithQuery, method = 'GET' }) {
  const raw = String(pathWithQuery || '/')
  const url = new URL(raw, 'http://local')
  const path = url.pathname

  if (path === '/health' || path === '/') {
    return {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: Buffer.from(JSON.stringify({ ok: true, store: 'coto' }), 'utf8'),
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
  const browseMatch = path.match(/^\/browse\/sale_type\/(.+)$/)
  if (!searchMatch && !browseMatch) {
    return {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
      body: Buffer.from(JSON.stringify({ error: 'not_found' }), 'utf8'),
    }
  }

  const storeCode = String(url.searchParams.get('store') || '').replace(/\D/g, '')
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 12) || 12, 1), 48)
  const page = Math.max(Number(url.searchParams.get('page') || 1) || 1, 1)

  let upstream
  if (browseMatch) {
    const saleType = decodeURIComponent(browseMatch[1] || '').trim()
    if (!saleType) {
      return {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
        body: Buffer.from(JSON.stringify({ error: 'sale_type_required' }), 'utf8'),
      }
    }
    upstream = new URL(`${COTO_CNSTRC_BASE}/browse/sale_type/${encodeURIComponent(saleType)}`)
  } else {
    const query = decodeURIComponent(searchMatch[1] || '').trim()
    if (!query) {
      return {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
        body: Buffer.from(JSON.stringify({ error: 'query_required' }), 'utf8'),
      }
    }
    upstream = new URL(`${COTO_CNSTRC_BASE}/search/${encodeURIComponent(query)}`)
  }

  upstream.searchParams.set('key', COTO_CNSTRC_KEY)
  upstream.searchParams.set('c', 'cio-js-client-niva')
  upstream.searchParams.set('i', 'niva-comparador')
  upstream.searchParams.set('s', '1')
  upstream.searchParams.set('num_results_per_page', String(limit))
  if (page > 1) upstream.searchParams.set('page', String(page))
  if (storeCode) {
    upstream.searchParams.set('filters[store_availability]', storeCode)
  }

  const cacheKey = upstream.toString()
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
      Accept: 'application/json',
      'User-Agent': UA,
      Origin: COTO_PUBLIC_BASE,
      Referer: `${COTO_PUBLIC_BASE}/`,
    },
  })

  const buf = Buffer.from(await res.arrayBuffer())
  const headers = {
    'Content-Type': res.headers.get('content-type') || 'application/json',
    'Cache-Control': 'no-store',
    'x-niva-cache': 'MISS',
  }
  if (storeCode) headers['x-niva-coto-store'] = storeCode

  if (res.ok && method === 'GET') {
    responseCacheSet(cacheKey, { status: res.status, headers, body: buf })
  }

  return { status: res.status, headers, body: buf }
}
