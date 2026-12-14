import { forwardCoto } from '../server/cotoProxy.mjs'

/**
 * Vercel: /coto/* → esta función.
 * Query: path (opcional) o rewrite /coto/:path*
 */
export default async function handler(req, res) {
  try {
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost'
    const proto = req.headers['x-forwarded-proto'] || 'https'
    const url = new URL(req.url || '/', `${proto}://${host}`)

    let pathWithQuery = url.searchParams.get('path') || ''

    if (!pathWithQuery && url.pathname.startsWith('/coto/')) {
      const parts = url.pathname.split('/').filter(Boolean) // coto, ...
      pathWithQuery = '/' + parts.slice(1).join('/') + url.search
    } else if (pathWithQuery) {
      pathWithQuery = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`
      if (url.search && !pathWithQuery.includes('?')) {
        const extra = new URLSearchParams(url.searchParams)
        extra.delete('path')
        const qs = extra.toString()
        if (qs) pathWithQuery += (pathWithQuery.includes('?') ? '&' : '?') + qs
      }
    } else if (url.pathname === '/coto' || url.pathname === '/api/coto-proxy') {
      pathWithQuery = '/' + url.search
    }

    const result = await forwardCoto({
      pathWithQuery: pathWithQuery || '/',
      method: req.method || 'GET',
    })

    res.statusCode = result.status
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v)
    }
    res.end(result.body)
  } catch (err) {
    console.error('[api/coto-proxy]', err)
    res.statusCode = 502
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'proxy_failed' }))
  }
}
