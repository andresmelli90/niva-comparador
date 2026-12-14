import { forwardVtex } from '../server/vtexProxy.mjs'

const SELLER = 'jumboargentinav171sarmientoyalen'
const GEO = '-32.939359,-68.834796'

const stores = await forwardVtex({
  storeKey: 'vea',
  pathWithQuery: '/_niva/delivery-sellers',
  accept: 'application/json',
})
const list = JSON.parse(stores.body.toString('utf8'))
const near = list.filter((s) => /godoy|guaymall/i.test(s.name || ''))
console.log(
  'vea stores ok',
  stores.status,
  'total',
  list.length,
  'godoy/guaymallen',
  near.map((s) => s.name).slice(0, 5),
)

const cat = await forwardVtex({
  storeKey: 'vea',
  pathWithQuery:
    '/api/catalog_system/pub/products/search/coca%20cola%20zero%20354?_from=0&_to=3',
  accept: 'application/json',
  sellerId: SELLER,
  geoCoordinates: GEO,
})
const products = JSON.parse(cat.body.toString('utf8'))
for (const p of products) {
  const item = p.items?.[0]
  console.log({
    name: p.productName,
    price: item?.sellers?.[0]?.commertialOffer?.Price,
    ean: item?.ean,
  })
}

const pdp = await forwardVtex({
  storeKey: 'vea',
  pathWithQuery: '/coca-cola-zero-354-ml/p',
  accept: 'text/html',
  sellerId: SELLER,
  geoCoordinates: GEO,
})
const html = pdp.body.toString('utf8')
console.log('pdp zero', html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)?.[1], 'sellerHdr', pdp.headers['x-niva-seller'])
