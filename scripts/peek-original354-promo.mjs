import { forwardVtex } from '../server/vtexProxy.mjs'

const SELLER = 'jumboargentinaj5222mendoza'
const GEO = '-32.9265,-68.8445'

const r = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/gaseosa-coca-cola-sabor-original-354-ml/p',
  accept: 'text/html',
  sellerId: SELLER,
  geoCoordinates: GEO,
})
const html = r.body.toString('utf8')
const agg = [...html.matchAll(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/g)].map((m) => m[1])
const withSpec = [
  ...html.matchAll(
    /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
  ),
].map((m) => ({ a: Number(m[1]), b: Number(m[2]) }))
const meta = html.match(/property="product:price:amount"\s+content="(\d+(?:\.\d+)?)"/)
console.log({
  agg,
  withSpec: withSpec.slice(-5),
  meta: meta?.[1],
  calc: {
    x5: round(2150 * (5 / 6)),
    x4: round(2150 * (4 / 6)),
    disc17: round(2150 * (1 - 0.17)),
  },
})

function round(n) {
  return Math.round(n * 100) / 100
}
