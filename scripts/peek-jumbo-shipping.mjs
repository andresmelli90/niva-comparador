import { forwardVtex } from '../server/vtexProxy.mjs'

const bodies = [
  {
    name: 'shipping pickup points',
    path: '/_v/private/graphql/v1',
    body: {
      query: `query ($postalCode: String, $country: String) {
        shipping (postalCode: $postalCode, country: $country) {
          logisticsInfo { slas { id name deliveryChannel price shippingEstimate pickupStoreInfo { friendlyName address { city postalCode street } } } }
        }
      }`,
      variables: { postalCode: '5501', country: 'ARG' },
    },
  },
  {
    name: 'getPickupPoints',
    path: '/_v/private/graphql/v1',
    body: {
      query: `query { getPickupPoints(postalCode: "5501") { name } }`,
    },
  },
]

// Also try public shipping simulation endpoints used by shipping-option-components
const gets = [
  '/api/checkout/pub/orderForm?forceNewCart=true',
  '/api/checkout/pub/pickup-points?postalCode=5501&countryCode=ARG',
  '/api/checkout/pub/pickup-points?postalCode=1425&countryCode=ARG',
  '/api/io/_v/api/intelligent-search/product_search/?query=aquarius%20pomelo%201.5&count=5&locale=es-AR',
  // Cencosud custom
  '/_v/delivery-promises/stores?postalCode=5501',
  '/_v/shipping-option/stores?postalCode=5501',
  '/api/shipping-option/stores?postalCode=5501',
  '/api/geo/cities?state=Mendoza',
]

for (const g of gets) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: g,
    accept: 'application/json',
    postalCode: '5501',
  })
  console.log('\nGET', g, r.status)
  console.log(r.body.toString('utf8').slice(0, 450))
}

for (const b of bodies) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: b.path,
    method: 'POST',
    accept: 'application/json',
    postalCode: '5501',
    body: JSON.stringify(b.body),
  })
  console.log('\nPOST', b.name, r.status)
  console.log(r.body.toString('utf8').slice(0, 450))
}

// Create orderForm then attach address / simulate
const ofRes = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/api/checkout/pub/orderForm?forceNewCart=true',
  accept: 'application/json',
})
const orderForm = JSON.parse(ofRes.body.toString('utf8'))
const ofId = orderForm.orderFormId
console.log('\norderFormId', ofId)

// add item
const add = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: `/api/checkout/pub/orderForm/${ofId}/items`,
  method: 'POST',
  accept: 'application/json',
  postalCode: '5501',
  body: JSON.stringify({
    orderItems: [{ id: '277573', quantity: 1, seller: '1' }],
  }),
})
console.log('add item', add.status, add.body.toString('utf8').slice(0, 500))

const add2 = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: `/api/checkout/pub/orderForm/${ofId}/items`,
  method: 'POST',
  accept: 'application/json',
  postalCode: '5501',
  body: JSON.stringify({
    orderItems: [{ id: '277573', quantity: 1, seller: 'jumboargentinaj5202martinez' }],
  }),
})
console.log('add item martinez', add2.status, add2.body.toString('utf8').slice(0, 500))

// attachments shippingData
const ship = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: `/api/checkout/pub/orderForm/${ofId}/attachments/shippingData`,
  method: 'POST',
  accept: 'application/json',
  postalCode: '5501',
  body: JSON.stringify({
    clearAddressIfPostalCodeNotFound: false,
    selectedAddresses: [
      {
        addressType: 'search',
        country: 'ARG',
        postalCode: '5501',
        city: 'Godoy Cruz',
        state: 'Mendoza',
      },
    ],
  }),
})
console.log('shippingData', ship.status, ship.body.toString('utf8').slice(0, 800))
