import { forwardVtex } from '../server/vtexProxy.mjs'

const CP = '5500'

async function regions(storeKey) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: `/api/checkout/pub/regions?country=ARG&postalCode=${CP}`,
    accept: 'application/json',
    postalCode: CP,
  })
  let sellers = []
  try {
    const data = JSON.parse(r.body.toString('utf8'))
    sellers = (data?.[0]?.sellers || []).map((s) => s.id)
  } catch {
    /* ignore */
  }
  console.log(`\n${storeKey} regions CP ${CP} status=${r.status}`)
  console.log('  header sellers', r.headers['x-niva-sellers'])
  console.log('  body sellers', sellers.slice(0, 8))
  return sellers
}

async function catalog(storeKey, withCp) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery:
      '/api/catalog_system/pub/products/search/coca%20cola%20zero%20354?_from=0&_to=5',
    accept: 'application/json',
    postalCode: withCp ? CP : '',
  })
  const products = JSON.parse(r.body.toString('utf8'))
  const p = products.find((x) => /zero.*354/i.test(x.productName)) || products[0]
  const offer = p?.items?.[0]?.sellers?.[0]?.commertialOffer
  console.log(
    `${storeKey} catalog cp=${withCp ? CP : 'none'}`,
    p?.productName,
    'sku',
    p?.items?.[0]?.itemId,
    'seller',
    p?.items?.[0]?.sellers?.[0]?.sellerId,
    'price',
    offer?.Price,
    'avail',
    offer?.IsAvailable,
  )
  return p
}

async function pdp(storeKey, link, withCp) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: `/${link}/p`,
    accept: 'text/html',
    postalCode: withCp ? CP : '',
  })
  const html = r.body.toString('utf8')
  const agg = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  const sellers = [
    ...new Set(
      [...html.matchAll(/\b(jumboargentina[a-z0-9]+|masonlineprod\w+)\b/gi)].map((m) =>
        m[1].toLowerCase(),
      ),
    ),
  ].filter((s) => !/^jumboargentinaio$/i.test(s))
  console.log(
    `${storeKey} pdp cp=${withCp ? CP : 'none'}`,
    'lowPrice',
    agg?.[1],
    'sellers-in-html',
    sellers.slice(0, 6),
  )
  return { lowPrice: agg ? Number(agg[1]) : null, sellers }
}

async function promos(seller, skus) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/_v/search-promotions',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({ seller, skus }),
    postalCode: CP,
  })
  const data = JSON.parse(r.body.toString('utf8'))
  const bySku = data.promotions?.generic?.promotions || {}
  console.log(
    `promos seller=${seller}`,
    Object.fromEntries(
      Object.entries(bySku).map(([k, v]) => [k, { code: v.code, name: v.name }]),
    ),
  )
}

const jumboSellers = await regions('jumbo')
const changoSellers = await regions('changomas')

const jPub = await catalog('jumbo', false)
const jCp = await catalog('jumbo', true)
const cPub = await catalog('changomas', false)
const cCp = await catalog('changomas', true)

const jLink = jPub?.linkText || 'coca-cola-zero-354-ml'
const cLink = cPub?.linkText || 'gaseosa-coca-cola-sin-azucar-354-ml-2'
await pdp('jumbo', jLink, false)
await pdp('jumbo', jLink, true)
await pdp('changomas', cLink, false)
await pdp('changomas', cLink, true)

const sku = jPub?.items?.[0]?.itemId || '18994'
const sellerDefault = 'jumboargentinaj5202martinez'
await promos(sellerDefault, [sku])
if (jumboSellers[0]) await promos(jumboSellers[0], [sku])

// Chango sim stock for CP 5500
if (changoSellers.length && cPub?.items?.[0]?.itemId) {
  const skuC = cPub.items[0].itemId
  for (const seller of changoSellers.slice(0, 5)) {
    const sim = await forwardVtex({
      storeKey: 'changomas',
      pathWithQuery: '/api/checkout/pub/orderForms/simulation',
      method: 'POST',
      accept: 'application/json',
      postalCode: CP,
      body: JSON.stringify({
        items: [{ id: String(skuC), quantity: 1, seller }],
        country: 'ARG',
        postalCode: CP,
      }),
    })
    const data = JSON.parse(sim.body.toString('utf8'))
    const item = data.items?.[0]
    console.log('chango sim', seller, {
      avail: item?.availability,
      sellingPrice: item?.sellingPrice,
      price: item?.price,
      msg: data.messages?.[0]?.text,
    })
  }
}
