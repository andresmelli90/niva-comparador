async function pdp(cp) {
  const res = await fetch('http://127.0.0.1:5177/vtex/jumbo/saborizada-aquarius-pomelo-2-25lt/p', {
    headers: { 'x-niva-cp': cp },
  })
  const html = await res.text()
  const withSpec = [
    ...html.matchAll(
      /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
    ),
  ]
  const last = withSpec[withSpec.length - 1]
  const catalog = await fetch(
    'http://127.0.0.1:5177/vtex/jumbo/api/catalog_system/pub/products/search?fq=productId:277911',
    { headers: { 'x-niva-cp': cp, Accept: 'application/json' } },
  ).then((r) => r.json())
  const price = catalog[0]?.items?.[0]?.sellers?.[0]?.commertialOffer?.Price
  console.log(
    `CP ${cp}: PDP ui=${last?.[1]} list=${last?.[2]} | catalog=${price}`,
  )
}

for (const cp of ['1000', '1425', '5000', '5500', '8000']) {
  await pdp(cp)
}

// sin CP
const res = await fetch('http://127.0.0.1:5177/vtex/jumbo/saborizada-aquarius-pomelo-2-25lt/p')
const html = await res.text()
const withSpec = [
  ...html.matchAll(
    /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
  ),
]
const last = withSpec[withSpec.length - 1]
console.log(`SIN CP: PDP ui=${last?.[1]} list=${last?.[2]}`)
