/** Proxy Átomo Online (PrestaShop / AmbJoliSearch). */

export const ATOMO_PUBLIC_BASE = 'https://atomoconviene.com'
export const ATOMO_SHOP_BASE = `${ATOMO_PUBLIC_BASE}/atomo-ecommerce`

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
 *   /search/<query>?limit=12
 *   /health
 */
export async function forwardAtomo({ pathWithQuery, method = 'GET' }) {
  const raw = String(pathWithQuery || '/')
  const url = new URL(raw, 'http://local')
  const path = url.pathname

  if (path === '/health' || path === '/') {
    return {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: Buffer.from(JSON.stringify({ ok: true, store: 'atomo' }), 'utf8'),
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
  const upstream = new URL(`${ATOMO_SHOP_BASE}/module/ambjolisearch/jolisearch`)
  upstream.searchParams.set('s', query)
  upstream.searchParams.set('ajax', '1')
  upstream.searchParams.set('resultsPerPage', String(limit))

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
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'X-Requested-With': 'XMLHttpRequest',
      'User-Agent': UA,
      Origin: ATOMO_PUBLIC_BASE,
      Referer: `${ATOMO_SHOP_BASE}/`,
    },
  })

  const buf = Buffer.from(await res.arrayBuffer())
  // AmbJoliSearch a veces responde text/html aunque el body sea JSON.
  let contentType = res.headers.get('content-type') || 'application/json'
  const head = buf.subarray(0, 1).toString('utf8')
  if (head === '{' || head === '[') contentType = 'application/json; charset=utf-8'
  const headers = {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    'x-niva-cache': 'MISS',
  }

  if (res.ok && method === 'GET') {
    responseCacheSet(cacheKey, { status: res.status, headers, body: buf })
  }

  return { status: res.status, headers, body: buf }
}
