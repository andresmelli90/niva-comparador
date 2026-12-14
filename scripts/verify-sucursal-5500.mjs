import { forwardVtex } from '../server/vtexProxy.mjs'

const CP = '5500'
const SKU_J = '18994' // Zero 354 Jumbo
const SKU_C = '31' // Zero 354 Chango

// Chango Guaymallén sellers
const changoSellers = ['masonlineprod0024', 'masonlineprod0008', 'masonlineprod0014']

async function sim(storeKey, sku, seller, cp) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: '/api/checkout/pub/orderForms/simulation?RnbBehavior=0',
    method: 'POST',
    accept: 'application/json',
    postalCode: cp,
    body: JSON.stringify({
      items: [{ id: String(sku), quantity: 1, seller }],
      country: 'ARG',
      postalCode: cp,
    }),
  })
  const d = JSON.parse(r.body.toString('utf8'))
  const it = d.items?.[0]
  return {
    seller,
    avail: it?.availability,
    price: it?.sellingPrice != null ? it.sellingPrice / 100 : null,
    msg: d.messages?.[0]?.text?.slice(0, 60),
  }
}

console.log('=== Chango Zero 354 por seller Guaymallén ===')
for (const s of changoSellers) {
  console.log(await sim('changomas', SKU_C, s, '5519'))
}

console.log('\n=== Jumbo catalog CP 5501 (Godoy Cruz) ===')
const j = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery:
    '/api/catalog_system/pub/products/search/coca%20cola%20zero%20354?_from=0&_to=5',
  accept: 'application/json',
  postalCode: '5501',
})
const products = JSON.parse(j.body.toString('utf8'))
const zero = products.find((p) => /zero.*354/i.test(p.productName))
console.log({
  name: zero?.productName,
  price: zero?.items?.[0]?.sellers?.[0]?.commertialOffer?.Price,
})

console.log('\n=== Chango pickup list count CP5500 ===')
const pick = await forwardVtex({
  storeKey: 'changomas',
  pathWithQuery: `/api/checkout/pub/pickup-points?postalCode=${CP}&countryCode=ARG`,
  accept: 'application/json',
})
const data = JSON.parse(pick.body.toString('utf8'))
console.log('pickup items', data.items?.length)
