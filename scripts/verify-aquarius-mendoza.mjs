import { forwardVtex } from '../server/vtexProxy.mjs'

const SELLER = 'jumboargentinaj5222mendoza'
const GEO = '-32.9265,-68.8445'

function parse(html) {
  const agg = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  return agg ? Number(agg[1]) : null
}

for (const [label, opts] of [
  ['public', {}],
  ['cp-only-poison-check', { postalCode: '5501' }],
  ['mendoza-seller', { sellerId: SELLER, geoCoordinates: GEO }],
]) {
  const pdp = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/saborizada-aquarius-pomelo-1-5lt/p',
    accept: 'text/html',
    ...opts,
  })
  const cat = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery:
      '/api/catalog_system/pub/products/search?fq=productId:278310&_from=0&_to=0',
    accept: 'application/json',
    ...opts,
  })
  const products = JSON.parse(cat.body.toString('utf8'))
  console.log(label, {
    pdp: parse(pdp.body.toString('utf8')),
    catalog: products[0]?.items?.[0]?.sellers?.[0]?.commertialOffer?.Price,
    sellerHdr: pdp.headers['x-niva-seller'],
  })
}

const stores = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/_niva/delivery-sellers',
  accept: 'application/json',
})
const list = JSON.parse(stores.body.toString('utf8'))
const mza = list.filter((s) => /mendoza/i.test(s.grouping || s.state || ''))
console.log(
  'mendoza stores',
  mza.map((s) => ({ name: s.name, seller: s.SellerName, cp: s.postalCode })),
)
