import { forwardVtex } from '../server/vtexProxy.mjs'

function collectLdNodes(node, out = []) {
  if (!node) return out
  if (Array.isArray(node)) {
    for (const item of node) collectLdNodes(item, out)
    return out
  }
  if (typeof node === 'object') {
    out.push(node)
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') collectLdNodes(value, out)
    }
  }
  return out
}

function asMoney(value) {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

function parsePdp(html) {
  let aggregate = null
  let plainOffer = null
  let promoUnit = null
  let listFromSpec = null

  for (const match of html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let parsed
    try {
      parsed = JSON.parse(match[1])
    } catch {
      continue
    }
    for (const node of collectLdNodes(parsed)) {
      const type = String(node['@type'] || '')
      if (/AggregateOffer/i.test(type)) {
        aggregate = asMoney(node.lowPrice) ?? asMoney(node.highPrice) ?? aggregate
      }
      if (/(^|\s)Offer(\s|$)/i.test(type) && !/AggregateOffer/i.test(type)) {
        const price = asMoney(node.price)
        const spec = node.priceSpecification
        const specPrice = spec && typeof spec === 'object' ? asMoney(spec.price) : null
        if (price != null && specPrice != null && price < specPrice - 0.01) {
          promoUnit = price
          listFromSpec = specPrice
        } else if (price != null) {
          plainOffer = price
        }
      }
    }
  }

  if (aggregate == null) {
    const agg = html.match(
      /"@type"\s*:\s*"AggregateOffer"[\s\S]{0,400}?"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/,
    )
    if (agg) aggregate = Number(agg[1])
  }

  const ui = aggregate ?? plainOffer ?? listFromSpec
  if (ui == null) return null
  return {
    ui,
    promo: promoUnit != null && promoUnit < ui - 0.01 ? promoUnit : null,
    fuente: aggregate != null ? 'aggregate' : plainOffer != null ? 'offer' : 'list',
  }
}

async function search(storeKey, q) {
  const path = `/api/catalog_system/pub/products/search/${encodeURIComponent(q)}?_from=0&_to=7`
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: path,
    accept: 'application/json',
  })
  return JSON.parse(r.body.toString('utf8'))
}

async function pdp(storeKey, linkText) {
  const r = await forwardVtex({
    storeKey,
    pathWithQuery: `/${linkText}/p`,
    accept: 'text/html',
  })
  return parsePdp(r.body.toString('utf8'))
}

async function auditStore(storeKey) {
  console.log(`\n======== ${storeKey} ========`)
  const products = await search(storeKey, 'coca cola')
  for (const p of products.slice(0, 6)) {
    const offer = p.items?.[0]?.sellers?.[0]?.commertialOffer
    const catalog = offer?.Price
    const page = await pdp(storeKey, p.linkText)
    const ok = page && catalog != null && Math.abs(page.ui - catalog) < 1
    console.log(
      [
        p.productName.slice(0, 46).padEnd(46),
        `cat=${catalog}`.padEnd(12),
        `ui=${page?.ui ?? '—'}`.padEnd(12),
        page?.promo != null ? `promo=${page.promo}`.padEnd(16) : ''.padEnd(16),
        `(${page?.fuente || ''})`.padEnd(14),
        ok ? 'OK' : 'DIFF',
      ].join(' '),
    )
  }
}

await auditStore('jumbo')
await auditStore('changomas')
