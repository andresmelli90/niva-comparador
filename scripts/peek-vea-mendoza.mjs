const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const r = await fetch(
  'https://n24k65lqzf.execute-api.us-east-1.amazonaws.com/default/delivery-sellers?environment=veaargentina',
  { headers: { Accept: 'application/json', 'User-Agent': UA } },
)
const all = await r.json()
console.log('total', all.length)
const mza = all.filter((s) => /mendoza|5500|5501|godoy|alvear/i.test(JSON.stringify(s)))
console.log('mendoza', mza.length)
for (const s of mza.slice(0, 20)) {
  console.log({
    name: s.name,
    seller: s.SellerName,
    city: s.city,
    cp: s.postalCode,
    geo: s.geocoordinates,
    grouping: s.grouping,
  })
}

// Test seller session like Jumbo (SW# + sc=32) on Vea domain
const sample = mza[0] || all.find((s) => /mendoza/i.test(s.grouping || ''))
if (!sample) {
  console.log('no mendoza sample')
  process.exit(0)
}
const seller = sample.SellerName
const geo = String(sample.geocoordinates || '').replace(/\s+/g, '')
const regionId = Buffer.from(`SW#${seller}`, 'utf8').toString('base64')
console.log('trying', seller, geo, regionId)

for (const sc of ['32', '1']) {
  const sess = await fetch(`https://www.vea.com.ar/api/sessions?sc=${sc}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': UA,
    },
    body: JSON.stringify({
      public: {
        buyselectMethod: { value: 'recogida' },
        regionId: { value: regionId },
        selectedSeller: { value: seller },
        ...(geo ? { geoCoordinates: { value: geo } } : {}),
      },
    }),
  })
  const cookies =
    typeof sess.headers.getSetCookie === 'function'
      ? sess.headers
          .getSetCookie()
          .map((c) => c.split(';')[0])
          .join('; ')
      : ''
  const text = await sess.text()
  const pdp = await fetch('https://www.vea.com.ar/saborizada-aquarius-pomelo-1-5lt/p', {
    headers: { Accept: 'text/html', 'User-Agent': UA, Cookie: cookies },
  }).catch(() => null)
  let price = null
  if (pdp?.ok) {
    const html = await pdp.text()
    const m = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
    price = m ? Number(m[1]) : null
  }
  // also try zero 354 link
  const pdp2 = await fetch('https://www.vea.com.ar/coca-cola-zero-354-ml/p', {
    headers: { Accept: 'text/html', 'User-Agent': UA, Cookie: cookies },
  })
  const html2 = await pdp2.text()
  const m2 = html2.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  console.log('sc', sc, 'sess', sess.status, text.slice(0, 120), 'aquarius', price, 'zero354', m2?.[1])
}

// search-promotions with vea seller
const promo = await fetch('https://www.vea.com.ar/_v/search-promotions', {
  method: 'POST',
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': UA,
  },
  body: JSON.stringify({ seller, skus: ['18994', '31542'] }),
})
console.log('promo', promo.status, (await promo.text()).slice(0, 500))
