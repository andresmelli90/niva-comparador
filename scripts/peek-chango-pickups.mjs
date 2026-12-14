import { forwardVtex } from '../server/vtexProxy.mjs'

const r = await forwardVtex({
  storeKey: 'changomas',
  pathWithQuery: '/api/checkout/pub/pickup-points?postalCode=5500&countryCode=ARG',
  accept: 'application/json',
})
const data = JSON.parse(r.body.toString('utf8'))
const byName = new Map()
for (const item of data.items || []) {
  const pp = item.pickupPoint
  const name = (pp.friendlyName || '').replace(/^Retirá en\s+/i, '').replace(/^Pickup\s+/i, '')
  const key = `${name}|${pp.address?.street}|${pp.address?.number}`
  const seller = String(pp.id || '').split('_')[0]
  const cur = byName.get(key) || {
    nombre: name,
    address: `${pp.address?.street || ''} ${pp.address?.number || ''}`.trim(),
    city: pp.address?.city,
    cp: pp.address?.postalCode,
    sellers: new Set(),
    dist: item.distance,
  }
  if (seller) cur.sellers.add(seller)
  byName.set(key, cur)
}
for (const v of byName.values()) {
  console.log({
    ...v,
    sellers: [...v.sellers],
  })
}
