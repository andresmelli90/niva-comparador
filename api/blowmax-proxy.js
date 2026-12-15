import { forwardBlowmax } from '../server/blowmaxProxy.mjs'

/**
 * Vercel: /blowmax/* → esta función.
 * Query: path (opcional) o rewrite /blowmax/:path*
 */
export default async function handler(req, res) {
  try {
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost'
    const proto = req.headers['x-forwarded-proto'] || 'https'
    const url = new URL(req.url || '/', `${proto}://${host}`)

    let pathWithQuery = url.searchParams.get('path') || ''

    if (!pathWithQuery && url.pathname.startsWith('/blowmax/')) {
      const parts = url.pathname.split('/').filter(Boolean) // blowmax, ...
      pathWithQuery = '/' + parts.slice(1).join('/') + url.search
    } else if (pathWithQuery) {
      pathWithQuery = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`
      if (url.search && !pathWithQuery.includes('?')) {
        const extra = new URLSearchParams(url.searchParams)
        extra.delete('path')
        const qs = extra.toString()
        if (qs) pathWithQuery += (pathWithQuery.includes('?') ? '&' : '?') + qs
      }
    } else if (url.pathname === '/blowmax' || url.pathname === '/api/blowmax-proxy') {
      pathWithQuery = '/' + url.search
    }

    const result = await forwardBlowmax({
      pathWithQuery: pathWithQuery || '/',
      method: req.method || 'GET',
    })

    res.statusCode = result.status
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v)
    }
    res.end(result.body)
  } catch (err) {
    console.error('[api/blowmax-proxy]', err)
    res.statusCode = 502
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'proxy_failed' }))
  }
}
