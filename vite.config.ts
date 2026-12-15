import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import type { Connect, Plugin } from 'vite'
import { defineConfig } from 'vite'
// Proxy compartido en ESM plano (también lo usa api/vtex-proxy.js en Vercel)
// @ts-expect-error sin tipos para .mjs
import { forwardVtex, storeKeyFromProxyPrefix } from './server/vtexProxy.mjs'
// @ts-expect-error sin tipos para .mjs
import { forwardCoto } from './server/cotoProxy.mjs'
// @ts-expect-error sin tipos para .mjs
import { forwardAtomo } from './server/atomoProxy.mjs'
// @ts-expect-error sin tipos para .mjs
import { forwardBlowmax } from './server/blowmaxProxy.mjs'

const PREFIXES = ['/vtex/jumbo', '/vtex/changomas', '/vtex/vea', '/vtex/carrefour']

function vtexDevProxy(): Plugin {
  return {
    name: 'vtex-dev-proxy',
    configureServer(server) {
      const handler: Connect.NextHandleFunction = async (req, res, next) => {
        const raw = req.url || ''
        const pathOnly = raw.split('?')[0] || ''

        if (pathOnly === '/coto' || pathOnly.startsWith('/coto/')) {
          try {
            const result = await forwardCoto({
              pathWithQuery: raw.slice('/coto'.length) || '/',
              method: req.method || 'GET',
            })
            res.statusCode = result.status
            for (const [k, v] of Object.entries(result.headers)) {
              if (typeof v === 'string') res.setHeader(k, v)
            }
            res.end(result.body)
          } catch (err) {
            console.error('[coto-dev-proxy]', err)
            res.statusCode = 502
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: 'proxy_failed' }))
          }
          return
        }

        if (pathOnly === '/atomo' || pathOnly.startsWith('/atomo/')) {
          try {
            const result = await forwardAtomo({
              pathWithQuery: raw.slice('/atomo'.length) || '/',
              method: req.method || 'GET',
            })
            res.statusCode = result.status
            for (const [k, v] of Object.entries(result.headers)) {
              if (typeof v === 'string') res.setHeader(k, v)
            }
            res.end(result.body)
          } catch (err) {
            console.error('[atomo-dev-proxy]', err)
            res.statusCode = 502
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: 'proxy_failed' }))
          }
          return
        }

        if (pathOnly === '/blowmax' || pathOnly.startsWith('/blowmax/')) {
          try {
            const result = await forwardBlowmax({
              pathWithQuery: raw.slice('/blowmax'.length) || '/',
              method: req.method || 'GET',
            })
            res.statusCode = result.status
            for (const [k, v] of Object.entries(result.headers)) {
              if (typeof v === 'string') res.setHeader(k, v)
            }
            res.end(result.body)
          } catch (err) {
            console.error('[blowmax-dev-proxy]', err)
            res.statusCode = 502
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ error: 'proxy_failed' }))
          }
          return
        }

        const prefix = PREFIXES.find((p) => pathOnly === p || pathOnly.startsWith(p + '/'))
        if (!prefix) {
          next()
          return
        }

        const storeKey = storeKeyFromProxyPrefix(prefix)
        if (!storeKey) {
          next()
          return
        }

        try {
          const chunks: Buffer[] = []
          if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
            await new Promise<void>((resolve, reject) => {
              req.on('data', (c) => chunks.push(Buffer.from(c)))
              req.on('end', () => resolve())
              req.on('error', reject)
            })
          }

          const accept = typeof req.headers.accept === 'string' ? req.headers.accept : undefined
          const url = new URL(raw, 'http://localhost')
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

          const result = await forwardVtex({
            storeKey,
            pathWithQuery: raw.slice(prefix.length) || '/',
            method: req.method || 'GET',
            accept,
            postalCode,
            sellerId,
            geoCoordinates,
            body: chunks.length ? Buffer.concat(chunks) : null,
          })

          res.statusCode = result.status
          for (const [k, v] of Object.entries(result.headers)) {
            if (typeof v === 'string') res.setHeader(k, v)
          }
          res.end(result.body)
        } catch (err) {
          console.error('[vtex-dev-proxy]', err)
          res.statusCode = 502
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify({ error: 'proxy_failed' }))
        }
      }

      server.middlewares.use(handler)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), vtexDevProxy()],
  server: {
    host: true,
    port: 5177,
    strictPort: true,
  },
})
