const url = 'https://www.jumbo.com.ar/saborizada-aquarius-pomelo-2-25lt/p'
const html = await (await fetch(url, {
  headers: {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  },
})).text()

const prices = [...html.matchAll(/"price"\s*:\s*(\d+(?:\.\d+)?)/g)].map((m) => m[1])
console.log('unique prices', [...new Set(prices)])

const withSpec = [
  ...html.matchAll(
    /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
  ),
]
console.log(
  'withSpec',
  withSpec.map((m) => ({ ui: m[1], list: m[2] })),
)

const meta = html.match(/property="product:price:amount"\s+content="(\d+(?:\.\d+)?)"/)
console.log('meta', meta?.[1])

const spot = html.match(/"spotPrice"\s*:\s*(\d+(?:\.\d+)?)/)
const price = html.match(/"Price"\s*:\s*(\d+(?:\.\d+)?)/)
console.log('spot', spot?.[1], 'Price', price?.[1])
