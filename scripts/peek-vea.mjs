const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const home = await fetch('https://www.vea.com.ar/', { headers: { 'User-Agent': UA } })
const html = await home.text()
const accounts = [...new Set([...html.matchAll(/veaargentina[a-z0-9]*/gi)].map((m) => m[0].toLowerCase()))]
const delivery = [...html.matchAll(/delivery-sellers[^"']*/gi)].map((m) => m[0]).slice(0, 8)
const assets = [...html.matchAll(/veaargentina[^/"']+\.delivery-modal@[\d.]+/gi)].map((m) => m[0]).slice(0, 5)
console.log({ accounts: accounts.slice(0, 30), delivery, assets })

for (const path of [
  '/api/checkout/pub/pickup-points?postalCode=5500&countryCode=ARG',
  '/api/checkout/pub/pickup-points?postalCode=5501&countryCode=ARG',
  '/api/checkout/pub/regions?country=ARG&postalCode=5500',
  '/api/checkout/pub/regions?country=ARG&postalCode=1425',
]) {
  const r = await fetch('https://www.vea.com.ar' + path, {
    headers: { Accept: 'application/json', 'User-Agent': UA },
  })
  console.log(path, r.status, (await r.text()).slice(0, 300))
}

for (const env of [
  'veaargentinaio',
  'veaargentinaioprod',
  'veaargentina',
  'veaargentinaj5202',
]) {
  const u = `https://n24k65lqzf.execute-api.us-east-1.amazonaws.com/default/delivery-sellers?environment=${env}`
  const r = await fetch(u, { headers: { Accept: 'application/json' } })
  const t = await r.text()
  console.log(env, r.status, t.slice(0, 200), 'len', t.length)
}

// PDP seller strings
const pdp = await fetch('https://www.vea.com.ar/coca-cola-zero-354-ml/p', {
  headers: { Accept: 'text/html', 'User-Agent': UA },
})
const phtml = await pdp.text()
const sellers = [
  ...new Set(
    [...phtml.matchAll(/\b(veaargentina[a-z0-9]+)\b/gi)].map((m) => m[0].toLowerCase()),
  ),
]
const agg = phtml.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
console.log('pdp sellers', sellers, 'price', agg?.[1], 'status', pdp.status)

// Try search-promotions
const promo = await fetch('https://www.vea.com.ar/_v/search-promotions', {
  method: 'POST',
  headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': UA },
  body: JSON.stringify({ seller: sellers.find((s) => !/io$/.test(s)) || '1', skus: ['18994'] }),
})
console.log('promo', promo.status, (await promo.text()).slice(0, 400))
