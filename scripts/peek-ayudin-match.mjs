import { createRequire } from 'module'
import { pathToFileURL } from 'url'
import path from 'path'

// Load compiled logic by duplicating the critical bits (avoid TS loader)
function normalizeEan(ean) {
  if (!ean) return null
  const digits = ean.replace(/\D/g, '')
  if (digits.length < 8) return null
  return digits.replace(/^0+/, '') || digits
}

function normalizeNameKey(nombre, marca) {
  const raw = `${marca ?? ''} ${nombre}`.toLowerCase().normalize('NFD')
  const noAccents = raw.replace(/\p{M}/gu, '')
  return noAccents
    .replace(/\b(saborizada|agua|bebida|gaseosa)\b/g, ' ')
    .replace(/(\d+),(\d+)/g, '$1.$2')
    .replace(/\b(\d+(?:\.\d+)?)\s*(lts?|litros?|l|ml|cc|kg|g|gr)\b/g, ' $1$2 ')
    .replace(/[^a-z0-9.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function nameTokens(nombre, marca) {
  return new Set(
    normalizeNameKey(nombre, marca)
      .split(' ')
      .filter((t) => t.length > 1 && !/^\d+(?:\.\d+)?$/.test(t)),
  )
}

function sizeToken(nombre) {
  const key = normalizeNameKey(nombre)
  const m = key.match(/\b(\d+(?:\.\d+)?)(lts?|l|ml|cc)\b/)
  if (!m) return null
  const n = Number(m[1])
  const unit = m[2].startsWith('l') && m[2] !== 'ml' ? 'l' : m[2]
  if (unit === 'l') return `${Math.round(n * 1000)}ml`
  if (unit === 'lt' || unit === 'lts') return `${Math.round(n * 1000)}ml`
  return `${n}${unit}`
}

function isComboName(nombre) {
  return /\b(combo|d[uú]o|pack\s*x\s*\d+|multipack|x\s*\d+\s*u)\b/i.test(nombre)
}

function eanPairLooksCompatible(a, b) {
  if (isComboName(a.nombre) !== isComboName(b.nombre)) return false
  const sizeA = sizeToken(a.nombre)
  const sizeB = sizeToken(b.nombre)
  if (sizeA && sizeB && sizeA !== sizeB) return false
  const A = nameTokens(a.nombre, a.marca)
  const B = nameTokens(b.nombre, b.marca)
  let inter = 0
  for (const t of A) if (B.has(t)) inter++
  const union = A.size + B.size - inter
  const jaccard = union ? inter / union : 0
  return { ok: jaccard >= 0.35, jaccard, sizeA, sizeB, A: [...A], B: [...B], inter, union }
}

const a = {
  nombre: 'Lavandina Ayudín Clásica 1 L',
  marca: 'AYUDIN',
  ean: '7790132098459',
  storeId: 'jumbo',
}
const b = {
  nombre: 'Lavandina Ayudín Original 1 Lt',
  marca: 'Ayudin',
  ean: '7790132098459',
  storeId: 'changomas',
}

console.log(eanPairLooksCompatible(a, b))
console.log('ean', normalizeEan(a.ean), normalizeEan(b.ean))

// Fetch real names from APIs
import { forwardVtex } from '../server/vtexProxy.mjs'
for (const [store, q] of [
  ['jumbo', 'ayudin clasica 1'],
  ['changomas', 'ayudin original 1'],
]) {
  const r = await forwardVtex({
    storeKey: store,
    pathWithQuery: `/api/catalog_system/pub/products/search/${encodeURIComponent(q)}?_from=0&_to=8`,
    accept: 'application/json',
    ...(store === 'jumbo'
      ? { sellerId: 'jumboargentinaj5222mendoza', geoCoordinates: '-32.9265,-68.8445' }
      : { postalCode: '5500' }),
  })
  const products = JSON.parse(r.body.toString('utf8'))
  for (const p of products.filter((x) => /ayudin|ayudín/i.test(x.productName + x.brand))) {
    const item = p.items?.[0]
    console.log(store, {
      name: p.productName,
      brand: p.brand,
      ean: item?.ean,
      sku: item?.itemId,
    })
  }
}
