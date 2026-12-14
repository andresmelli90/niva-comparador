import { forwardVtex } from '../server/vtexProxy.mjs'

const r = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/coca-cola-zero-354-ml/p',
  accept: 'text/html',
})
const html = r.body.toString('utf8')

const patterns = [
  /6x4/gi,
  /3x2/gi,
  /Llevando\s*\d+/gi,
  /2do al \d+%/gi,
  /"name"\s*:\s*"[^"]*6x4[^"]*"/gi,
  /"name"\s*:\s*"[^"]*3x2[^"]*"/gi,
  /"teaserType"[^}]{0,200}/gi,
  /"discountName"[^,]{0,80}/gi,
  /"promotionName"[^,]{0,80}/gi,
  /"Price"\s*:\s*2066[^,]*/g,
]

for (const re of patterns) {
  const m = [...html.matchAll(re)].slice(0, 10).map((x) => x[0])
  if (m.length) console.log(String(re), '=>', m)
}

for (const needle of ['6x4', 'Llevando', 'teaser', 'SPOT_PRICE', '2066.67']) {
  const i = html.indexOf(needle)
  console.log('\n---', needle, 'idx', i, '---')
  if (i >= 0) console.log(html.slice(Math.max(0, i - 150), i + 200).replace(/\s+/g, ' '))
}
