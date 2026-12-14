import { forwardVtex } from '../server/vtexProxy.mjs'

const CP = '5500'
const Q = 'coca cola zero 354'

async function search(storeKey) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: `/api/catalog_system/pub/products/search/${encodeURIComponent(Q)}?_from=0&_to=11`,
    accept: 'application/json',
    postalCode: CP,
  })
  const products = JSON.parse(r.body.toString('utf8'))
  return products.map((p) => {
    const item = p.items?.[0]
    const offer = item?.sellers?.[0]?.commertialOffer
    return {
      name: p.productName,
      link: p.linkText,
      ean: item?.ean || null,
      sku: item?.itemId || null,
      price: offer?.Price ?? null,
      avail: offer?.IsAvailable,
    }
  })
}

async function pdpPrice(storeKey, link) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: `/${link}/p`,
    accept: 'text/html',
    postalCode: CP,
  })
  const html = r.body.toString('utf8')
  const low = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  const withSpec = [
    ...html.matchAll(
      /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
    ),
  ]
  const last = withSpec[withSpec.length - 1]
  return {
    low: low ? Number(low[1]) : null,
    promo: last ? Number(last[1]) : null,
    list: last ? Number(last[2]) : null,
  }
}

const jumbo = await search('jumbo')
const chango = await search('changomas')

console.log('\n=== JUMBO catalog CP5500 ===')
for (const p of jumbo) console.log(p)

console.log('\n=== CHANGO catalog CP5500 ===')
for (const p of chango) console.log(p)

console.log('\n=== EAN MATCHES ===')
const byEanJ = new Map(jumbo.filter((p) => p.ean).map((p) => [p.ean, p]))
const byEanC = new Map(chango.filter((p) => p.ean).map((p) => [p.ean, p]))
for (const ean of byEanJ.keys()) {
  if (!byEanC.has(ean)) continue
  const j = byEanJ.get(ean)
  const c = byEanC.get(ean)
  const jp = await pdpPrice('jumbo', j.link)
  const cp = await pdpPrice('changomas', c.link)
  console.log({
    ean,
    jumbo: j.name,
    chango: c.name,
    catJ: j.price,
    catC: c.price,
    pdpJ: jp,
    pdpC: cp,
  })
}
