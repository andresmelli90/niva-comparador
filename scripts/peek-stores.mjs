import { forwardVtex } from '../server/vtexProxy.mjs'

async function tryGet(storeKey, path) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: path,
    accept: 'application/json',
  })
  const body = r.body.toString('utf8')
  console.log('\n==', storeKey, path, r.status, '==')
  console.log(body.slice(0, 700))
  return { status: r.status, body }
}

// Common VTEX / Cencosud pickup & store endpoints
const jumboPaths = [
  '/api/checkout/pub/pickup-points?geoCoordinates=-32.89;-68.84&pageSize=20',
  '/api/checkout/pub/pickup-points?postalCode=5500&countryCode=ARG',
  '/api/dataentities/SU/search?_fields=name,address,city,state,postalCode,id&_size=5',
  '/api/catalog_system/pvt/seller/list',
  '/api/seller-register/pvt/sellers',
  '/_v/private/graphql/v1',
]

for (const p of jumboPaths.slice(0, 3)) {
  await tryGet('jumbo', p)
}

await tryGet(
  'changomas',
  '/api/checkout/pub/pickup-points?geoCoordinates=-32.89;-68.84&pageSize=20',
)
await tryGet('changomas', '/api/checkout/pub/pickup-points?postalCode=5500&countryCode=ARG')

// Session with seller/channel
for (const storeKey of ['jumbo', 'changomas']) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: '/api/sessions',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({
      public: {
        country: { value: 'ARG' },
        postalCode: { value: '5500' },
      },
    }),
  })
  console.log('\n session', storeKey, r.status, r.body.toString('utf8').slice(0, 500))
}
