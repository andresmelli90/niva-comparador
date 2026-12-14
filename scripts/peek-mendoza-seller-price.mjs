import { forwardVtex } from '../server/vtexProxy.mjs'

const SELLER = 'jumboargentinaj5222mendoza'
const skus = {
  aquarius15: '277573',
  aquarius225: '277189',
  zero354: '18994',
}

function parse(html) {
  const agg = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  return agg ? Number(agg[1]) : null
}

for (const [name, sku] of Object.entries(skus)) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/api/checkout/pub/orderForms/simulation',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({
      items: [{ id: sku, quantity: 1, seller: SELLER }],
      country: 'ARG',
      postalCode: '5501',
    }),
  })
  const j = JSON.parse(r.body.toString('utf8'))
  const item = j.items?.[0]
  console.log(
    'sim',
    name,
    item
      ? {
          price: (item.sellingPrice ?? item.price) / 100,
          list: item.listPrice / 100,
          avail: item.availability,
        }
      : j.messages?.[0]?.text,
  )
}

// How does session with seller work? Try favoritePickup / sc / seller in session
const sessBodies = [
  {
    public: {
      country: { value: 'ARG' },
      postalCode: { value: '5501' },
    },
  },
  {
    public: {
      country: { value: 'ARG' },
      postalCode: { value: '5501' },
      sc: { value: '1' },
    },
  },
]

for (const body of sessBodies) {
  const sess = await fetch('https://www.jumbo.com.ar/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  })
  const cookies = sess.headers
    .getSetCookie?.()
    .map((c) => c.split(';')[0])
    .join('; ')
  const pdp = await fetch('https://www.jumbo.com.ar/saborizada-aquarius-pomelo-1-5lt/p', {
    headers: { Accept: 'text/html', Cookie: cookies || '' },
  })
  console.log('pdp after session', JSON.stringify(body.public), parse(await pdp.text()))
}

// search-promotions with mendoza seller
const promo = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/_v/search-promotions',
  method: 'POST',
  accept: 'application/json',
  body: JSON.stringify({ seller: SELLER, skus: Object.values(skus) }),
})
console.log('promo', promo.body.toString('utf8').slice(0, 800))

// Also try ItemsWithSimulation style via catalog with seller cookie — decode segment
const sess2 = await fetch('https://www.jumbo.com.ar/api/sessions', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify({
    public: {
      country: { value: 'ARG' },
      postalCode: { value: 'M5501' },
      // sometimes they set seller via region
    },
  }),
})
const sj = await sess2.json()
console.log('segmentToken', sj.segmentToken?.slice?.(0, 120))
try {
  const payload = JSON.parse(Buffer.from(sj.segmentToken.split('.')[0], 'base64').toString('utf8'))
  console.log('segment payload', payload)
} catch (e) {
  console.log('seg decode fail', e.message)
}
