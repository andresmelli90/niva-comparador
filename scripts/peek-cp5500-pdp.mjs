import { forwardVtex } from '../server/vtexProxy.mjs'

const CP = '5500'
const r = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/coca-cola-zero-354-ml/p',
  accept: 'text/html',
  postalCode: CP,
})
const html = r.body.toString('utf8')
const agg = [...html.matchAll(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/g)].map((m) => m[1])
const withSpec = [
  ...html.matchAll(
    /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
  ),
].map((m) => ({ promo: m[1], list: m[2] }))
console.log({ agg, withSpec: withSpec.slice(-3) })

const promo = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/_v/search-promotions',
  method: 'POST',
  accept: 'application/json',
  postalCode: CP,
  body: JSON.stringify({
    seller: 'jumboargentinaj5202martinez',
    skus: ['18994'],
  }),
})
console.log('promo', promo.body.toString('utf8'))
