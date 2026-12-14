const link = process.argv[2] || 'agua-saborizada-aquarius-pomelo-1-5-lt-2'
const url = `https://www.changomas.com.ar/${link}/p`
const res = await fetch(url, {
  headers: {
    Accept: 'text/html,application/xhtml+xml',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  },
})
console.log('status', res.status)
const html = await res.text()
console.log('title', (html.match(/<title>([^<]+)/) || [])[1])
const prices = [...html.matchAll(/"price"\s*:\s*(\d+(?:\.\d+)?)/g)].map((m) => m[1])
console.log('unique prices', [...new Set(prices)].slice(0, 30))
const idx = html.search(/priceSpecification/)
console.log('priceSpecification idx', idx)
if (idx > 0) console.log(html.slice(idx - 220, idx + 220))

// Also try intelligent search
const is = await fetch(
  'https://www.changomas.com.ar/api/io/_v/api/intelligent-search/product_search/?query=aquarius%20pomelo&count=2',
  { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } },
)
console.log('intelligent-search', is.status)
if (is.ok) {
  const data = await is.json()
  const p = data.products?.[0]
  console.log('is product', p?.productName, p?.priceRange)
  const offer = p?.items?.[0]?.sellers?.[0]?.commertialOffer
  console.log('teasers', JSON.stringify(offer?.teasers || offer?.Teasers || []).slice(0, 500))
  console.log('Price', offer?.Price, 'spot', offer?.spotPrice)
}
