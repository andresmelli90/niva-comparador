import { forwardVtex } from '../server/vtexProxy.mjs'

async function probe(storeKey, body) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: '/_v/search-promotions',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify(body),
  })
  console.log('\n==', storeKey, JSON.stringify(body), r.status, '==')
  console.log(r.body.toString('utf8').slice(0, 1200))
}

// Jumbo sellers variants
await probe('jumbo', { skus: ['18994'], seller: 'jumboargentinaj5202martinez' })
await probe('jumbo', { skus: ['18994'], seller: '1' })
await probe('jumbo', { skus: ['18994'] })
await probe('jumbo', {
  skus: ['18994', '12110101009', '246613'],
  seller: 'jumboargentinaj5202martinez',
})

// Chango Zero 354 - find sku first
const search = await forwardVtex({
  storeKey: 'changomas',
  pathWithQuery:
    '/api/catalog_system/pub/products/search/coca%20cola%20zero%20354?_from=0&_to=2',
  accept: 'application/json',
})
const p = JSON.parse(search.body.toString('utf8'))[0]
const sku = p?.items?.[0]?.itemId
const sellerId = p?.items?.[0]?.sellers?.[0]?.sellerId
console.log('\nChango product', p?.productName, 'sku', sku, 'seller', sellerId)
await probe('changomas', { skus: [String(sku)], seller: String(sellerId) })
await probe('changomas', { skus: [String(sku)] })
await probe('changomas', { skus: [String(sku)], seller: 'masonlineprod0008' })
