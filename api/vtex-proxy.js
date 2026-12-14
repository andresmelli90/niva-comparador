import { forwardVtex } from '../server/vtexProxy.mjs'

/**
 * Vercel serverless: /vtex/:store/* → esta función.
 * Query: store, path (opcional). Header: x-niva-cp
 */
export default async function handler(req, res) {
  try {
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost'
    const proto = req.headers['x-forwarded-proto'] || 'https'
    const url = new URL(req.url || '/', `${proto}://${host}`)

    // /api/vtex-proxy?store=changomas&path=api/catalog...  OR rewrite preserves /vtex/...
    let storeKey = url.searchParams.get('store') || ''
    let pathWithQuery = url.searchParams.get('path') || ''

    if (!storeKey && url.pathname.startsWith('/vtex/')) {
      const parts = url.pathname.split('/').filter(Boolean) // vtex, store, ...
      storeKey = parts[1] || ''
      pathWithQuery = '/' + parts.slice(2).join('/') + url.search
    } else if (pathWithQuery) {
      pathWithQuery = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`
      if (url.search && !pathWithQuery.includes('?')) {
        // search params except store/path
        const extra = new URLSearchParams(url.searchParams)
        extra.delete('store')
        extra.delete('path')
        const qs = extra.toString()
        if (qs) pathWithQuery += (pathWithQuery.includes('?') ? '&' : '?') + qs
      }
    }

    if (!storeKey || !['jumbo', 'changomas', 'vea', 'carrefour'].includes(storeKey)) {
      res.statusCode = 400
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'store_required' }))
      return
    }

    const postalCode =
      (typeof req.headers['x-niva-cp'] === 'string' && req.headers['x-niva-cp']) ||
      url.searchParams.get('__cp') ||
      ''
    const sellerId =
      (typeof req.headers['x-niva-seller'] === 'string' && req.headers['x-niva-seller']) ||
      url.searchParams.get('__seller') ||
      ''
    const geoCoordinates =
      (typeof req.headers['x-niva-geo'] === 'string' && req.headers['x-niva-geo']) ||
      url.searchParams.get('__geo') ||
      ''

    let body = null
    if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
      body = await readBody(req)
    }

    const result = await forwardVtex({
      storeKey,
      pathWithQuery: pathWithQuery || '/',
      method: req.method || 'GET',
      accept: typeof req.headers.accept === 'string' ? req.headers.accept : undefined,
      postalCode,
      sellerId,
      geoCoordinates,
      body,
    })

    res.statusCode = result.status
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v)
    }
    res.end(result.body)
  } catch (err) {
    console.error('[api/vtex-proxy]', err)
    res.statusCode = 502
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'proxy_failed' }))
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (c) => chunks.push(Buffer.from(c)))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}
