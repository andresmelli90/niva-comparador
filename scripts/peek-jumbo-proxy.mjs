const url = 'http://127.0.0.1:5177/vtex/jumbo/saborizada-aquarius-pomelo-2-25lt/p'
const res = await fetch(url, { headers: { 'x-niva-cp': '5000' } })
const html = await res.text()
console.log('status', res.status, 'len', html.length)
const prices = [...html.matchAll(/"price"\s*:\s*(\d+(?:\.\d+)?)/g)].map((m) => m[1])
console.log('prices', [...new Set(prices)].slice(0, 15))
const withSpec = [
  ...html.matchAll(
    /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
  ),
]
console.log(
  'withSpec',
  withSpec.map((m) => ({ ui: m[1], list: m[2] })),
)

// Also sim jumbo sku 277189
const search = await fetch(
  'http://127.0.0.1:5177/vtex/jumbo/api/catalog_system/pub/products/search?fq=productId:277911',
  { headers: { 'x-niva-cp': '5000', Accept: 'application/json' } },
)
console.log('search sellers header', search.headers.get('x-niva-sellers'))
const products = await search.json()
const sku = products[0]?.items?.[0]?.itemId
const catalogPrice = products[0]?.items?.[0]?.sellers?.[0]?.commertialOffer?.Price
console.log('sku', sku, 'catalogPrice', catalogPrice)

const sellers = (search.headers.get('x-niva-sellers') || '1').split(',').filter(Boolean)
for (const seller of sellers.slice(0, 5)) {
  const sim = await fetch('http://127.0.0.1:5177/vtex/jumbo/api/checkout/pub/orderForms/simulation', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-niva-cp': '5000',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      items: [{ id: String(sku), quantity: 1, seller }],
      country: 'ARG',
      postalCode: '5000',
    }),
  }).then((r) => r.json())
  const i = sim.items?.[0]
  console.log('sim', seller, {
    sellingPrice: i?.sellingPrice,
    avail: i?.availability,
    pesos: i?.sellingPrice != null ? i.sellingPrice / 100 : null,
  })
}
