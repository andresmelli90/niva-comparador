import { forwardVtex } from '../server/vtexProxy.mjs'

function parsePdp(html) {
  const agg = html.match(/"@type"\s*:\s*"AggregateOffer"[\s\S]*?"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  const meta = html.match(/property="product:price:amount"\s+content="(\d+(?:\.\d+)?)"/)
  const sellers = [
    ...new Set(
      [...html.matchAll(/\b(jumboargentina[a-z0-9]+)\b/gi)]
        .map((m) => m[1].toLowerCase())
        .filter((s) => !/^jumboargentinaio$/i.test(s)),
    ),
  ]
  const withSpec = [
    ...html.matchAll(
      /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
    ),
  ].map((m) => ({ a: Number(m[1]), b: Number(m[2]) }))
  return {
    aggregate: agg ? Number(agg[1]) : null,
    meta: meta ? Number(meta[1]) : null,
    sellers,
    withSpec: withSpec.slice(-3),
  }
}

for (const cp of [null, '5500', '5501', '1425']) {
  for (const link of ['saborizada-aquarius-pomelo-1-5lt', 'saborizada-aquarius-pomelo-2-25lt']) {
    const r = await forwardVtex({
      storeKey: 'jumbo',
      pathWithQuery: `/${link}/p`,
      accept: 'text/html',
      postalCode: cp || undefined,
    })
    console.log(cp || 'none', link, parsePdp(r.body.toString('utf8')))
  }
}

for (const seller of ['jumboargentinaj5202martinez', '1']) {
  for (const sku of ['277573', '277189']) {
    const r = await forwardVtex({
      storeKey: 'jumbo',
      pathWithQuery: '/api/checkout/pub/orderForms/simulation',
      method: 'POST',
      accept: 'application/json',
      postalCode: '5501',
      body: JSON.stringify({
        items: [{ id: sku, quantity: 1, seller }],
        country: 'ARG',
        postalCode: '5501',
      }),
    })
    let parsed
    try {
      parsed = JSON.parse(r.body.toString('utf8'))
    } catch {
      parsed = r.body.toString('utf8').slice(0, 200)
    }
    const item = parsed?.items?.[0]
    console.log(
      'sim',
      seller,
      sku,
      r.status,
      item
        ? {
            price: item.sellingPrice ?? item.price,
            availability: item.availability,
            sellerChain: item.sellerChain,
          }
        : parsed,
    )
  }
}

// regions for Mendoza CPs
for (const cp of ['5500', '5501', '5519', '5521']) {
  const reg = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: `/api/checkout/pub/regions?country=ARG&postalCode=${cp}`,
    accept: 'application/json',
  })
  console.log('regions', cp, reg.status, reg.body.toString('utf8').slice(0, 400))
}
