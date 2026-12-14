import { forwardVtex } from '../server/vtexProxy.mjs'

// Mimic app logic for Zero 354
const search = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery:
    '/api/catalog_system/pub/products/search/coca%20cola%20zero%20354?_from=0&_to=5',
  accept: 'application/json',
})
const p = JSON.parse(search.body.toString('utf8')).find((x) =>
  /zero.*354/i.test(x.productName),
)
const sku = p.items[0].itemId
const list = p.items[0].sellers[0].commertialOffer.Price

const pdp = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: `/${p.linkText}/p`,
  accept: 'text/html',
})
const html = pdp.body.toString('utf8')
const seller = [...html.matchAll(/\b(jumboargentina[a-z0-9]+)\b/gi)]
  .map((m) => m[1])
  .find((s) => !/^jumboargentinaio$/i.test(s))

const offerSpec = [
  ...html.matchAll(
    /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
  ),
]
const promoUnit = offerSpec.length ? Number(offerSpec[offerSpec.length - 1][1]) : null

const promoRes = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/_v/search-promotions',
  method: 'POST',
  accept: 'application/json',
  body: JSON.stringify({ seller, skus: [sku] }),
})
const promoJson = JSON.parse(promoRes.body.toString('utf8'))
const official = promoJson.promotions?.generic?.promotions?.[sku]

console.log({
  name: p.productName,
  sku,
  list,
  seller,
  promoUnit,
  officialCode: official?.code,
  officialName: official?.name,
  display: `${list} | Llevando ${official?.code?.match(/^(\d+)x/)?.[1] || '?'} ${promoUnit} c/u · ${official?.code}`,
})
