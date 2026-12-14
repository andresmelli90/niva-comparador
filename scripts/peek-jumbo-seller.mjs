import { forwardVtex } from '../server/vtexProxy.mjs'

const search = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery:
    '/api/catalog_system/pub/products/search/coca%20cola%20zero%20354?_from=0&_to=5',
  accept: 'application/json',
})
const products = JSON.parse(search.body.toString('utf8'))
const p = products.find((x) => /zero.*354/i.test(x.productName))
console.log('product', p?.productName)
console.log(
  'sellers',
  p?.items?.[0]?.sellers?.map((s) => ({
    id: s.sellerId,
    name: s.sellerName,
    default: s.sellerDefault,
  })),
)

for (const cp of ['1000', '1425', '5000', '2000']) {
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
  console.log('CP', cp, 'sellers', sellers.slice(0, 4))
  if (!sellers[0]) continue
  const promo = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/_v/search-promotions',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({ seller: sellers[0], skus: ['18994'] }),
  })
  console.log('  promo', promo.body.toString('utf8').slice(0, 350))
}

// PDP HTML seller strings
const pdp = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/coca-cola-zero-354-ml/p',
  accept: 'text/html',
})
const html = pdp.body.toString('utf8')
const sellerHits = [
  ...new Set(
    [...html.matchAll(/jumboargentina[a-z0-9]+/gi)].map((m) => m[0].toLowerCase()),
  ),
]
console.log('pdp seller-like', sellerHits.slice(0, 20))
