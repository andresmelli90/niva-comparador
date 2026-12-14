import { forwardVtex } from '../server/vtexProxy.mjs'

function collect(node, out = []) {
  if (!node) return out
  if (Array.isArray(node)) {
    for (const i of node) collect(i, out)
    return out
  }
  if (typeof node === 'object') {
    out.push(node)
    for (const v of Object.values(node)) {
      if (v && typeof v === 'object') collect(v, out)
    }
  }
  return out
}

function asMoney(v) {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

function parse(html) {
  let aggregate = null
  let plain = null
  let promo = null
  let list = null
  for (const m of html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let p
    try {
      p = JSON.parse(m[1])
    } catch {
      continue
    }
    for (const node of collect(p)) {
      const t = String(node['@type'] || '')
      if (/AggregateOffer/i.test(t)) {
        aggregate = asMoney(node.lowPrice) ?? asMoney(node.highPrice) ?? aggregate
      }
      if (/(^|\s)Offer(\s|$)/i.test(t) && !/AggregateOffer/i.test(t)) {
        const price = asMoney(node.price)
        const spec = node.priceSpecification
        const sp = spec && typeof spec === 'object' ? asMoney(spec.price) : null
        if (price != null && sp != null && price < sp - 0.01) {
          promo = price
          list = sp
        } else if (price != null) {
          plain = price
        }
      }
    }
  }
  const meta = html.match(/property="product:price:amount"\s+content="(\d+(?:\.\d+)?)"/)
  const llevando = [...html.matchAll(/Llevando[^<]{0,60}/gi)].slice(0, 8).map((x) => x[0])
  const sinImp = [...html.matchAll(/PRECIO SIN IMPUESTOS[^<\n]{0,50}/gi)]
    .slice(0, 3)
    .map((x) => x[0])
  const clusterBlock = html.match(/"productClusters"\s*:\s*\{([^}]{0,1200})\}/)
  return {
    aggregate,
    plain,
    promo,
    list,
    meta: meta ? Number(meta[1]) : null,
    llevando,
    sinImp,
    clusters: clusterBlock ? clusterBlock[1] : null,
  }
}

for (const [store, link] of [
  ['jumbo', 'coca-cola-zero-354-ml'],
  ['changomas', 'gaseosa-coca-cola-sin-azucar-354-ml-2'],
]) {
  const r = await forwardVtex({
    storeKey: store,
    pathWithQuery: `/${link}/p`,
    accept: 'text/html',
  })
  const html = r.body.toString('utf8')
  console.log('\n==', store, link, '==')
  console.log(JSON.stringify(parse(html), null, 2))
}
