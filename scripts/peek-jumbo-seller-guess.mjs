import { forwardVtex } from '../server/vtexProxy.mjs'

// CPs that regions API usually answers (BA / CABA)
for (const cp of ['1425', '1000', '1600', '1640', '1900', '2000', '5000', '8000']) {
  const reg = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: `/api/checkout/pub/regions?country=ARG&postalCode=${cp}`,
    accept: 'application/json',
  })
  let sellers = []
  try {
    const regions = JSON.parse(reg.body.toString('utf8'))
    sellers = (regions?.[0]?.sellers || []).map((s) => s.id)
  } catch {
    /* ignore */
  }
  console.log(cp, reg.status, sellers.slice(0, 6))
}

// Guess Mendoza sellers from naming pattern jumboargentinaj####name
const guesses = [
  'jumboargentinaj5201mendoza',
  'jumboargentinaj5202mendoza',
  'jumboargentinaj5203mendoza',
  'jumboargentinaj5210mendoza',
  'jumboargentinaj5220mendoza',
  'jumboargentinaj5230godoycruz',
  'jumboargentinaj5240godoycruz',
  'jumboargentinaj5250vistapueblo',
  'jumboargentinaj5260portalosandes',
  'jumboargentinaj5270losandes',
  'jumboargentinaj5280mendoza',
  'jumboargentinaj5300mendoza',
  'jumboargentinaj5400mendoza',
  'jumboargentinamendoza',
  'jumboargentinagodoycruz',
  'jumboargentinavistapueblo',
]

const sku = '277573' // aquarius 1.5
for (const seller of guesses) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/api/checkout/pub/orderForms/simulation',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({
      items: [{ id: sku, quantity: 1, seller }],
      country: 'ARG',
      postalCode: '5501',
    }),
  })
  const j = JSON.parse(r.body.toString('utf8'))
  const item = j.items?.[0]
  const msg = j.messages?.[0]?.text
  if (item) {
    console.log('HIT', seller, {
      price: (item.sellingPrice ?? item.price) / 100,
      avail: item.availability,
    })
  } else if (msg && !/no encontrado|no disponible/i.test(msg)) {
    console.log('MSG', seller, msg)
  }
}

// Also try search-promotions with guessed sellers — empty vs real response
for (const seller of ['jumboargentinaj5202martinez', ...guesses.slice(0, 8)]) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/_v/search-promotions',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({ seller, skus: [sku] }),
  })
  const body = r.body.toString('utf8')
  if (body.length > 5 && body !== '[]' && body !== '{}') {
    console.log('promo', seller, body.slice(0, 200))
  }
}
