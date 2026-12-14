import { forwardVtex } from '../server/vtexProxy.mjs'

const r = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/coca-cola-zero-354-ml/p',
  accept: 'text/html',
})
const html = r.body.toString('utf8')

let idx = 0
let n = 0
while ((idx = html.indexOf('2066', idx)) >= 0 && n < 8) {
  console.log('\n=== hit', n, 'at', idx, '===')
  console.log(html.slice(Math.max(0, idx - 250), idx + 250).replace(/\s+/g, ' '))
  idx += 4
  n++
}

// Look for benefit / payment system names near product
for (const needle of [
  '6x4',
  'NxM',
  'nominalDiscountValue',
  'featuredOffers',
  'unitPrice',
  'effectivePrice',
]) {
  const i = html.indexOf(needle)
  console.log(needle, i)
}
