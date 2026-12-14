import { forwardVtex } from '../server/vtexProxy.mjs'

const search = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/api/catalog_system/pub/products/search/coca%20cola?_from=0&_to=11',
  accept: 'application/json',
})
const products = JSON.parse(search.body.toString('utf8'))
const skus = products.map((p) => p.items?.[0]?.itemId).filter(Boolean)
console.log('skus', skus)

const seller = 'jumboargentinaj5202martinez'
for (const batch of [skus.slice(0, 1), skus.slice(0, 3), skus.slice(0, 6), skus]) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/_v/search-promotions',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({ seller, skus: batch }),
  })
  console.log('\nbatch', batch.length, 'status', r.status)
  console.log(r.body.toString('utf8').slice(0, 900))
}
