import { forwardVtex } from '../server/vtexProxy.mjs'

function parse(html) {
  const agg = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  const meta = html.match(/property="product:price:amount"\s+content="(\d+(?:\.\d+)?)"/)
  return { aggregate: agg ? Number(agg[1]) : null, meta: meta ? Number(meta[1]) : null }
}

// Direct fetch WITHOUT proxy session
for (const label of ['direct-no-cp', 'direct-cookie-cp']) {
  const headers = {
    Accept: 'text/html',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  }
  if (label === 'direct-cookie-cp') {
    const sess = await fetch('https://www.jumbo.com.ar/api/sessions', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        public: { country: { value: 'ARG' }, postalCode: { value: '5501' } },
      }),
    })
    const cookies =
      typeof sess.headers.getSetCookie === 'function'
        ? sess.headers
            .getSetCookie()
            .map((c) => c.split(';')[0])
            .join('; ')
        : ''
    headers.Cookie = cookies
    console.log('session status', sess.status, 'cookie?', Boolean(cookies), await sess.text().then((t) => t.slice(0, 200)))
  }
  const r = await fetch('https://www.jumbo.com.ar/saborizada-aquarius-pomelo-1-5lt/p', {
    headers,
  })
  const html = await r.text()
  console.log(label, parse(html))
}

// Proxy with/without CP
for (const cp of [undefined, '5501', '1425']) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/saborizada-aquarius-pomelo-1-5lt/p',
    accept: 'text/html',
    postalCode: cp,
  })
  console.log('proxy', cp || 'none', parse(r.body.toString('utf8')), {
    region: r.headers['x-niva-region-id'],
    sellers: r.headers['x-niva-sellers'],
  })
}

// Catalog search prices with/without
for (const cp of [undefined, '5501']) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery:
      '/api/catalog_system/pub/products/search?fq=productId:278310&_from=0&_to=0',
    accept: 'application/json',
    postalCode: cp,
  })
  const p = JSON.parse(r.body.toString('utf8'))[0]
  const o = p?.items?.[0]?.sellers?.[0]?.commertialOffer
  console.log('catalog', cp || 'none', p?.productName, o?.Price, o?.spotPrice, o?.AvailableQuantity)
}
