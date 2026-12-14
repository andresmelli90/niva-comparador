import { forwardVtex } from '../server/vtexProxy.mjs'

const SELLER = 'jumboargentinaj5222mendoza'
const GEO = '-32.9265,-68.8445' // approx Godoy Cruz
const regionId = Buffer.from(`SW#${SELLER}`, 'utf8').toString('base64')
console.log('regionId', regionId)

async function sessionAndPrice(label, body, sc = '1') {
  const sess = await fetch(`https://www.jumbo.com.ar/api/sessions?sc=${sc}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ public: body }),
  })
  const cookies =
    typeof sess.headers.getSetCookie === 'function'
      ? sess.headers
          .getSetCookie()
          .map((c) => c.split(';')[0])
          .join('; ')
      : ''
  const sj = await sess.json()
  let segment = null
  try {
    segment = JSON.parse(Buffer.from(String(sj.segmentToken).split('.')[0], 'base64').toString('utf8'))
  } catch {
    /* ignore */
  }

  const pdp = await fetch('https://www.jumbo.com.ar/saborizada-aquarius-pomelo-1-5lt/p', {
    headers: { Accept: 'text/html', Cookie: cookies },
  })
  const html = await pdp.text()
  const agg = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  const pdp2 = await fetch('https://www.jumbo.com.ar/saborizada-aquarius-pomelo-2-25lt/p', {
    headers: { Accept: 'text/html', Cookie: cookies },
  })
  const html2 = await pdp2.text()
  const agg2 = html2.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)

  const cat = await fetch(
    'https://www.jumbo.com.ar/api/catalog_system/pub/products/search?fq=productId:278310&_from=0&_to=0',
    { headers: { Accept: 'application/json', Cookie: cookies } },
  )
  const products = await cat.json()
  const price = products[0]?.items?.[0]?.sellers?.[0]?.commertialOffer?.Price

  console.log(label, {
    sess: sess.status,
    segmentRegion: segment?.regionId,
    facets: segment?.facets,
    pdp15: agg ? Number(agg[1]) : null,
    pdp225: agg2 ? Number(agg2[1]) : null,
    catalog15: price,
  })
  return cookies
}

await sessionAndPrice('sw-seller', {
  buyselectMethod: { value: 'recogida' },
  regionId: { value: regionId },
  selectedSeller: { value: SELLER },
})

await sessionAndPrice('sw-seller+geo', {
  buyselectMethod: { value: 'recogida' },
  regionId: { value: regionId },
  selectedSeller: { value: SELLER },
  geoCoordinates: { value: GEO },
})

await sessionAndPrice('sw-delivery', {
  buyselectMethod: { value: 'delivery' },
  regionId: { value: regionId },
  selectedSeller: { value: SELLER },
  geoCoordinates: { value: GEO },
})

// Simulation like the modal (probe + product)
for (const sku of ['253158', '277573', '277189', '18994']) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: '/api/checkout/pub/orderForms/simulation?sc=1',
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify({
      items: [{ id: Number(sku), quantity: 1, seller: SELLER }],
      geoCoordinates: [-32.9265, -68.8445],
      country: 'ARG',
    }),
  })
  const j = JSON.parse(r.body.toString('utf8'))
  const item = j.items?.[0]
  console.log(
    'sim',
    sku,
    item
      ? { price: (item.sellingPrice ?? item.price) / 100, avail: item.availability, slas: j.logisticsInfo?.[0]?.slas?.length }
      : j.messages?.[0]?.text,
  )
}

// promo with mendoza already worked; check aquarius 1.5
const promo = await forwardVtex({
  storeKey: 'jumbo',
  pathWithQuery: '/_v/search-promotions',
  method: 'POST',
  accept: 'application/json',
  body: JSON.stringify({ seller: SELLER, skus: ['277573', '277189', '18994'] }),
})
console.log('promo', promo.body.toString('utf8').slice(0, 1000))
