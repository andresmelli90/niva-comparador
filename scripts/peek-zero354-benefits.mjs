import { forwardVtex } from '../server/vtexProxy.mjs'

const r = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery:
    '/api/catalog_system/pub/products/search/coca%20cola%20zero%20354?_from=0&_to=5',
  accept: 'application/json',
})
const products = JSON.parse(r.body.toString('utf8'))
const p = products.find((x) => /zero.*354/i.test(x.productName)) || products[0]
console.log('picked', p?.productName, p?.linkText)
const item = p.items[0]
const seller = item.sellers[0]
const offer = seller.commertialOffer
console.log('sku', item.itemId, 'seller', seller.sellerId)
console.log('Teasers', JSON.stringify(offer.Teasers, null, 2))
console.log('DiscountHighLight', JSON.stringify(offer.DiscountHighLight, null, 2))

const sku = item.itemId
const sellerId = seller.sellerId
for (const qty of [1, 3, 6]) {
  const sim = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/api/checkout/pub/orderForms/simulation?RnbBehavior=0',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({
      items: [{ id: String(sku), quantity: qty, seller: String(sellerId) }],
      country: 'ARG',
    }),
  })
  console.log('\nqty', qty, 'status', sim.status)
  const raw = sim.body.toString('utf8')
  try {
    const data = JSON.parse(raw)
    const it = data.items?.[0]
    console.log({
      sellingPrice: it?.sellingPrice,
      price: it?.price,
      listPrice: it?.listPrice,
      quantity: it?.quantity,
      availability: it?.availability,
      priceTags: it?.priceTags,
      messages: data.messages?.slice?.(0, 3),
      itemKeys: it ? Object.keys(it) : [],
    })
  } catch {
    console.log(raw.slice(0, 400))
  }
}
