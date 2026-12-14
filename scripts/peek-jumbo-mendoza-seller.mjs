import { forwardVtex } from '../server/vtexProxy.mjs'

// Try known Cencosud / Jumbo store listing endpoints
const probes = [
  '/api/dataentities/NL/search?_fields=name,address,city,state,postalCode,sellerId,id,storeId&_where=city=Mendoza&_size=50',
  '/api/dataentities/NL/search?_fields=name,address,city,state,postalCode,sellerId,id&_where=postalCode=5500&_size=50',
  '/api/dataentities/NL/search?_fields=name,address,city,state,postalCode,sellerId,id&_where=postalCode=5501&_size=50',
  '/api/dataentities/ST/search?_fields=name,address,city,state,postalCode,sellerId,id&_size=50',
  '/api/dataentities/SC/search?_fields=name,address,city,postalCode,sellerId&_size=50',
  '/api/catalog_system/pvt/seller/list',
  '/api/catalog_system/pub/seller/list',
  '/api/fulfillment/pvt/orderForms/simulation',
  '/files/pickup-points.json',
  '/files/stores.json',
  '/api/io/_v/api/intelligent-search/product_search/aquarius?locale=es-AR&count=1',
]

for (const path of probes) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: path,
    accept: 'application/json',
    postalCode: '5501',
  })
  console.log('\n===', path, r.status)
  console.log(r.body.toString('utf8').slice(0, 500))
}

// Search HTML homepage / store selector scripts for mendoza sellers
const home = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/',
  accept: 'text/html',
  postalCode: '5501',
})
const html = home.body.toString('utf8')
const sellers = [
  ...new Set(
    [...html.matchAll(/\b(jumboargentina[a-z0-9]+)\b/gi)].map((m) => m[0].toLowerCase()),
  ),
]
console.log('\nhome sellers', sellers)

const mendozaHits = [
  ...html.matchAll(/mendoza|godoy|vista\s*pueblo|los\s*andes|j5\d{3}/gi),
].slice(0, 30)
console.log(
  'mendoza-ish',
  mendozaHits.map((m) => m[0]),
)

// Try session cookies via segments / region
for (const path of [
  '/api/sessions?items=regionId,postalCode,geoCoordinates,aspects',
  '/api/sessions',
]) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: path,
    method: path.includes('?') ? 'GET' : 'POST',
    accept: 'application/json',
    postalCode: '5501',
    body:
      path === '/api/sessions'
        ? JSON.stringify({
            public: {
              country: { value: 'ARG' },
              postalCode: { value: '5501' },
            },
          })
        : null,
  })
  console.log('\nsession', path, r.status, r.body.toString('utf8').slice(0, 600))
}
