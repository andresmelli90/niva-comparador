import { forwardVtex } from '../server/vtexProxy.mjs'

const paths = [
  '/api/dataentities/NL/search?_fields=name,address,city,state,postalCode,sellerId,id&_size=10',
  '/api/dataentities/ST/search?_fields=name,address,city,state,postalCode,sellerId,id&_size=10',
  '/api/dataentities/Stores/search?_fields=name,address,city,sellerId&_size=10',
  '/api/checkout/pub/orderForm',
  '/files/store-locator.json',
  '/api/catalog_system/pub/seller/list',
]

for (const path of paths) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: path,
    accept: 'application/json',
  })
  console.log('\n', path, r.status)
  console.log(r.body.toString('utf8').slice(0, 400))
}

// From PDP HTML, collect jumboargentina* sellers
const pdp = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/coca-cola-zero-354-ml/p',
  accept: 'text/html',
  postalCode: '5500',
})
const html = pdp.body.toString('utf8')
const sellers = [
  ...new Set(
    [...html.matchAll(/\b(jumboargentina[a-z0-9]+)\b/gi)]
      .map((m) => m[1].toLowerCase())
      .filter((s) => !/^jumboargentinaio$/i.test(s)),
  ),
]
console.log('\n sellers in PDP', sellers)

// Try delivery modal graphql-ish endpoints used by Cencosud AR
for (const path of [
  '/_v/private/graphql/v1?workspace=master&maxAge=short&appsEtag=remove&domain=store&locale=es-AR',
]) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: path,
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({
      query: `{
        getStores(postalCode: "5500") { name sellerId address city }
      }`,
    }),
  })
  console.log('\n gql', r.status, r.body.toString('utf8').slice(0, 500))
}
