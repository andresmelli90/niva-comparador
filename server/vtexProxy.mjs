/** Proxy VTEX compartido (Vite dev + Vercel serverless). */

export const VTEX_STORES = {
  jumbo: 'https://www.jumbo.com.ar',
  changomas: 'https://www.masonline.com.ar',
  vea: 'https://www.vea.com.ar',
  carrefour: 'https://www.carrefour.com.ar',
}

/** Cencosud delivery-sellers (modal de sucursal). */
const DELIVERY_SELLERS = {
  jumbo:
    'https://n24k65lqzf.execute-api.us-east-1.amazonaws.com/default/delivery-sellers?environment=jumboargentinaio',
  vea: 'https://n24k65lqzf.execute-api.us-east-1.amazonaws.com/default/delivery-sellers?environment=veaargentina',
}

/** Canal de venta del modal de entrega (no el SC público 1). */
const CENCOSUD_SC = {
  jumbo: '32',
  vea: '34',
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

/** @type {Map<string, { cookie: string, sellers: string[], regionId: string | null, ts: number }>} */
const sessionCache = new Map()
const SESSION_TTL_MS = 10 * 60 * 1000

/** Cache corto de respuestas GET upstream (catálogo/PDP) por store+seller+path. */
/** @type {Map<string, { status: number, headers: Record<string, string>, body: Buffer, ts: number }>} */
const responseCache = new Map()
const RESPONSE_CACHE_TTL_MS = 3 * 60 * 1000
const RESPONSE_CACHE_MAX = 80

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

export function normalizePostalCode(cp) {
  return String(cp || '')
    .replace(/\D/g, '')
    .slice(0, 8)
}

function extractCookies(res) {
  const list =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : []
  if (list.length) {
    return list
      .map((c) => String(c).split(';')[0])
      .filter(Boolean)
      .join('; ')
  }
  const single = res.headers.get('set-cookie')
  if (!single) return ''
  return single
    .split(/,(?=[^;]+=)/)
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ')
}

/**
 * Jumbo/Vea: sesión por seller de sucursal (delivery-modal).
 * regionId = base64("SW#" + sellerId). Sin esto, un CP suelto envenena precios.
 */
export async function getCencosudSellerSession(storeKey, sellerId, geoCoordinates) {
  const seller = String(sellerId || '').trim()
  const upstreamBase = VTEX_STORES[storeKey]
  const sc = CENCOSUD_SC[storeKey]
  if (!seller || !upstreamBase || !sc) {
    return { cookie: '', sellers: [], regionId: null, postalCode: '', sellerId: '' }
  }

  const geo = String(geoCoordinates || '').trim()
  const key = `${storeKey}|seller|${seller}|${geo}`
  const hit = sessionCache.get(key)
  if (hit && Date.now() - hit.ts < SESSION_TTL_MS) {
    return { ...hit, postalCode: '', sellerId: seller }
  }

  const regionId = Buffer.from(`SW#${seller}`, 'utf8').toString('base64')
  const publicFields = {
    buyselectMethod: { value: 'recogida' },
    regionId: { value: regionId },
    selectedSeller: { value: seller },
  }
  if (geo) publicFields.geoCoordinates = { value: geo }

  const sessRes = await fetch(`${upstreamBase}/api/sessions?sc=${sc}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': UA,
    },
    body: JSON.stringify({ public: publicFields }),
    redirect: 'follow',
  })

  const cookie = extractCookies(sessRes)
  const entry = {
    cookie,
    sellers: [seller],
    regionId,
    ts: Date.now(),
  }
  sessionCache.set(key, entry)
  return { ...entry, postalCode: '', sellerId: seller }
}

/** @deprecated usar getCencosudSellerSession */
export async function getJumboSellerSession(sellerId, geoCoordinates) {
  return getCencosudSellerSession('jumbo', sellerId, geoCoordinates)
}

/**
 * Chango: sesión por CP + regions VTEX.
 * No usar para Jumbo/Vea: regions falla y el postalCode solo altera mal el precio.
 */
export async function getRegionSession(upstreamBase, postalCode) {
  const cp = normalizePostalCode(postalCode)
  if (!cp || cp.length < 4) {
    return { cookie: '', sellers: [], regionId: null, postalCode: '' }
  }

  const key = `${upstreamBase}|cp|${cp}`
  const hit = sessionCache.get(key)
  if (hit && Date.now() - hit.ts < SESSION_TTL_MS) return { ...hit, postalCode: cp }

  const regionsRes = await fetch(
    `${upstreamBase}/api/checkout/pub/regions?country=ARG&postalCode=${encodeURIComponent(cp)}`,
    {
      headers: { Accept: 'application/json', 'User-Agent': UA },
      redirect: 'follow',
    },
  )
  const regions = regionsRes.ok ? await regionsRes.json() : []
  const regionId = regions?.[0]?.id ?? null
  const sellers = (regions?.[0]?.sellers || []).map((s) => s.id).filter(Boolean)

  if (!regionId) {
    const empty = { cookie: '', sellers, regionId: null, ts: Date.now() }
    sessionCache.set(key, empty)
    return { ...empty, postalCode: cp }
  }

  const sessRes = await fetch(`${upstreamBase}/api/sessions`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'User-Agent': UA,
    },
    body: JSON.stringify({
      public: {
        country: { value: 'ARG' },
        postalCode: { value: cp },
        regionId: { value: regionId },
      },
    }),
    redirect: 'follow',
  })

  const cookie = extractCookies(sessRes)
  const entry = { cookie, sellers, regionId, ts: Date.now() }
  sessionCache.set(key, entry)
  return { ...entry, postalCode: cp }
}

export async function fetchDeliverySellers(storeKey) {
  const url = DELIVERY_SELLERS[storeKey]
  if (!url) throw new Error(`no delivery-sellers for ${storeKey}`)
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
    redirect: 'follow',
  })
  if (!res.ok) throw new Error(`delivery-sellers ${res.status}`)
  return res.json()
}

export async function fetchJumboDeliverySellers() {
  return fetchDeliverySellers('jumbo')
}

/**
 * @param {{ storeKey: string, pathWithQuery: string, method?: string, accept?: string, postalCode?: string, sellerId?: string, geoCoordinates?: string, body?: Buffer | string | null }} opts
 */
export async function forwardVtex(opts) {
  const upstreamBase = VTEX_STORES[opts.storeKey]
  if (!upstreamBase) {
    return {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
      body: Buffer.from(JSON.stringify({ error: 'unknown_store', store: opts.storeKey })),
    }
  }

  const pathWithQuery = opts.pathWithQuery.startsWith('/')
    ? opts.pathWithQuery
    : `/${opts.pathWithQuery}`

  if (
    (opts.storeKey === 'jumbo' || opts.storeKey === 'vea') &&
    pathWithQuery.split('?')[0] === '/_niva/delivery-sellers'
  ) {
    try {
      const data = await fetchDeliverySellers(opts.storeKey)
      return {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
        body: Buffer.from(JSON.stringify(data)),
      }
    } catch (err) {
      return {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
        body: Buffer.from(
          JSON.stringify({
            error: 'delivery_sellers_failed',
            message: err instanceof Error ? err.message : 'unknown',
          }),
        ),
      }
    }
  }

  const upstreamUrl = upstreamBase + pathWithQuery

  const headers = new Headers()
  headers.set('User-Agent', UA)
  if (opts.accept) headers.set('Accept', opts.accept)
  else headers.set('Accept', '*/*')

  const cp = normalizePostalCode(opts.postalCode)
  const sellerId = String(opts.sellerId || '').trim()
  const geo = String(opts.geoCoordinates || '').trim()

  let regionMeta = {
    cookie: '',
    sellers: [],
    regionId: null,
    postalCode: '',
    sellerId: '',
  }

  if ((opts.storeKey === 'jumbo' || opts.storeKey === 'vea') && sellerId) {
    regionMeta = await getCencosudSellerSession(opts.storeKey, sellerId, geo)
  } else if (opts.storeKey === 'changomas' && cp.length >= 4) {
    // Carrefour: no sesión por regions en catálogo (deja ítems sin stock).
    // Precio de sucursal se resuelve con orderForm/simulation en el cliente.
    regionMeta = await getRegionSession(upstreamBase, cp)
  }

  if (regionMeta.cookie) headers.set('Cookie', regionMeta.cookie)

  const method = opts.method || 'GET'
  const cacheableGet = method === 'GET' || method === 'HEAD'
  const cacheKey = cacheableGet
    ? [
        opts.storeKey,
        sellerId || '',
        geo || '',
        cp || '',
        pathWithQuery,
        opts.accept || '',
      ].join('|')
    : ''

  if (cacheableGet) {
    const cached = responseCacheGet(cacheKey)
    if (cached) {
      return {
        status: cached.status,
        headers: { ...cached.headers, 'x-niva-cache': 'HIT' },
        body: cached.body,
      }
    }
  }

  const init = {
    method,
    headers,
    redirect: 'follow',
  }
  if (opts.body && method !== 'GET' && method !== 'HEAD') {
    init.body = opts.body
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json')
    }
  }

  const upstream = await fetch(upstreamUrl, init)
  const buf = Buffer.from(await upstream.arrayBuffer())
  const status = upstream.status === 206 ? 200 : upstream.status
  const outHeaders = {
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    Pragma: 'no-cache',
  }
  const contentType = upstream.headers.get('content-type')
  if (contentType) outHeaders['Content-Type'] = contentType
  if (regionMeta.postalCode) outHeaders['x-niva-cp'] = regionMeta.postalCode
  if (regionMeta.regionId) outHeaders['x-niva-region-id'] = regionMeta.regionId
  if (regionMeta.sellerId) outHeaders['x-niva-seller'] = regionMeta.sellerId
  if (regionMeta.sellers?.length) {
    outHeaders['x-niva-sellers'] = regionMeta.sellers.slice(0, 12).join(',')
  }
  outHeaders['x-niva-cache'] = 'MISS'

  if (cacheableGet && status >= 200 && status < 400) {
    responseCacheSet(cacheKey, { status, headers: outHeaders, body: buf })
  }

  return { status, headers: outHeaders, body: buf }
}

export function storeKeyFromProxyPrefix(prefix) {
  if (prefix.endsWith('/jumbo')) return 'jumbo'
  if (prefix.endsWith('/changomas')) return 'changomas'
  if (prefix.endsWith('/vea')) return 'vea'
  if (prefix.endsWith('/carrefour')) return 'carrefour'
  return null
}
