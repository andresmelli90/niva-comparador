import { STORES, type StoreId } from './vtex'

export type Sucursal = {
  id: string
  storeId: StoreId
  nombre: string
  /** Sellers VTEX asociados al local (probar en orden para stock/precio). */
  sellerIds: string[]
  /** CP de la sucursal / zona (sesión Jumbo y simulación). */
  postalCode: string
  city: string
  address: string
  /** Distancia km si vino de pickup-points o geo. */
  distanceKm?: number
  /** "lat,lng" para sesión Jumbo (delivery-modal). */
  geoCoordinates?: string
}

type PickupApi = {
  paging?: { total?: number; page?: number; pageSize?: number; pages?: number }
  items?: Array<{
    distance?: number
    pickupPoint?: {
      id?: string
      friendlyName?: string
      address?: {
        postalCode?: string
        city?: string
        street?: string
        number?: string
      }
    }
  }>
}

type JumboDeliverySeller = {
  name?: string
  SellerName?: string
  city?: string
  state?: string
  postalCode?: string
  street?: string
  number?: string
  geocoordinates?: string
  grouping?: string
  storeid?: string
}

/** Fallback si falla la API Cencosud. */
const JUMBO_FALLBACK: Sucursal[] = [
  {
    id: 'jumbo-godoy-cruz',
    storeId: 'jumbo',
    nombre: 'Jumbo Godoy Cruz',
    sellerIds: ['jumboargentinaj5222mendoza'],
    postalCode: '5501',
    city: 'Mendoza',
    address: 'Balcarce',
    geoCoordinates: '-32.9265,-68.8445',
  },
  {
    id: 'jumbo-chacras',
    storeId: 'jumbo',
    nombre: 'Jumbo Chacras',
    sellerIds: ['jumboargentinaj5222mendoza'],
    postalCode: '5505',
    city: 'Mendoza',
    address: 'San Martín',
    geoCoordinates: '-32.9833,-68.8667',
  },
]

const VEA_FALLBACK: Sucursal[] = [
  {
    id: 'vea-godoy-cruz-sarmiento',
    storeId: 'vea',
    nombre: 'Vea Mendoza Godoy Cruz Sarmiento 998',
    sellerIds: ['jumboargentinav171sarmientoyalen'],
    postalCode: '5501',
    city: 'Mendoza',
    address: 'Sarmiento 998',
    geoCoordinates: '-32.939359,-68.834796',
  },
  {
    id: 'vea-guaymallen',
    storeId: 'vea',
    nombre: 'Vea Mendoza Guaymallén Tomás Godoy Cruz',
    sellerIds: ['jumboargentinav171sarmientoyalen'],
    postalCode: '5521',
    city: 'Mendoza',
    address: 'Tomás Godoy Cruz',
    geoCoordinates: '-32.894219,-68.789005',
  },
]

/**
 * Coto: sellerIds = código de sucursal del catálogo digital (Constructor).
 * Mendoza tiene un solo hiper (209). Ampliar lista cuando haga falta.
 */
const COTO_STORES: Sucursal[] = [
  {
    id: 'coto-209-mendoza',
    storeId: 'coto',
    nombre: 'Coto Centro Comercial Mendoza',
    sellerIds: ['209'],
    postalCode: '5500',
    city: 'Mendoza',
    address: 'Av. Perú y Carlos Pellegrini',
    geoCoordinates: '-32.9268,-68.8763',
  },
]

/** Átomo: catálogo online único (sin precio por sucursal). */
const ATOMO_STORES: Sucursal[] = [
  {
    id: 'atomo-online',
    storeId: 'atomo',
    nombre: 'Átomo Online',
    sellerIds: ['online'],
    postalCode: '5500',
    city: 'Mendoza',
    address: 'Entrega / retiro según cobertura Átomo',
    geoCoordinates: '-32.8895,-68.8458',
  },
]

/** BlowMax: mayorista online (catálogo único, sin precio por sucursal). */
const BLOWMAX_STORES: Sucursal[] = [
  {
    id: 'blowmax-online',
    storeId: 'blowmax',
    nombre: 'BlowMax Online',
    sellerIds: ['online'],
    postalCode: '5500',
    city: 'Mendoza',
    address: 'Mayorista online (compra mínima según web)',
    geoCoordinates: '-32.8895,-68.8458',
  },
]

function normalizeCp(cp?: string | null): string {
  return String(cp || '')
    .replace(/\D/g, '')
    .slice(0, 8)
}

function cleanStoreName(name: string): string {
  return name
    .replace(/^Retirá en\s+/i, '')
    .replace(/^Pickup\s+/i, '')
    .replace(/\s*-\s*Retirá sin bajarte del auto!?/i, '')
    .replace(/\u00e2/g, 'á')
    .trim()
}

function slugId(storeId: StoreId, nombre: string): string {
  return `${storeId}-${nombre.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
}

/** Haversine rough km. */
function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180
  const R = 6371
  const dLat = toRad(bLat - aLat)
  const dLng = toRad(bLng - aLng)
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(x))
}

/** Centroides aproximados por prefijo CP (Argentina). */
function approxCpLatLng(cp: string): { lat: number; lng: number } | null {
  if (cp.startsWith('55')) return { lat: -32.89, lng: -68.84 } // Mendoza
  if (cp.startsWith('50')) return { lat: -31.42, lng: -64.18 } // Córdoba
  if (cp.startsWith('20') || cp.startsWith('21')) return { lat: -32.95, lng: -60.65 } // Rosario
  if (cp.startsWith('14') || cp.startsWith('10') || cp.startsWith('11')) {
    return { lat: -34.6, lng: -58.38 } // CABA
  }
  if (cp.startsWith('16') || cp.startsWith('17') || cp.startsWith('18') || cp.startsWith('19')) {
    return { lat: -34.55, lng: -58.5 } // GBA
  }
  return null
}

function parseGeo(raw?: string | null): { lat: number; lng: number } | null {
  if (!raw) return null
  const parts = String(raw)
    .split(',')
    .map((s) => Number(s.trim()))
  if (parts.length < 2 || parts.some((n) => Number.isNaN(n))) return null
  return { lat: parts[0]!, lng: parts[1]! }
}

function mapDeliverySeller(
  storeId: 'jumbo' | 'vea',
  s: JumboDeliverySeller,
): Sucursal | null {
  const seller = String(s.SellerName || '').trim()
  const nombre = String(s.name || '').trim()
  // API a veces trae typos (ej. "umboargentina…")
  if (!seller || !nombre || !/^jumboargentina/i.test(seller)) return null
  const postalCode = normalizeCp(s.postalCode) || ''
  const street = String(s.street || '').trim()
  const number = String(s.number || '').trim()
  const geo = String(s.geocoordinates || '')
    .replace(/\s+/g, '')
    .trim()
  return {
    id: slugId(storeId, `${nombre}-${s.storeid || seller}`),
    storeId,
    nombre,
    sellerIds: [seller],
    postalCode: postalCode || '0000',
    city: s.city || s.grouping || '',
    address: `${street} ${number}`.trim(),
    geoCoordinates: geo || undefined,
  }
}

function sortByProximity(stores: Sucursal[], postalCode?: string | null): Sucursal[] {
  const cp = normalizeCp(postalCode)
  const origin = cp.length >= 4 ? approxCpLatLng(cp) : null
  if (origin) {
    return stores
      .map((s) => {
        const g = parseGeo(s.geoCoordinates)
        const d = g ? distanceKm(origin.lat, origin.lng, g.lat, g.lng) : undefined
        return { ...s, distanceKm: d }
      })
      .sort((a, b) => (a.distanceKm ?? 9e9) - (b.distanceKm ?? 9e9))
  }
  return [...stores].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

async function listCencosudSucursales(
  storeId: 'jumbo' | 'vea',
  postalCode?: string | null,
  signal?: AbortSignal,
): Promise<Sucursal[]> {
  const fallback = storeId === 'jumbo' ? JUMBO_FALLBACK : VEA_FALLBACK
  let stores: Sucursal[] = []

  try {
    const res = await fetch(`${STORES[storeId].proxyBase}/_niva/delivery-sellers`, {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!res.ok) throw new Error(`${STORES[storeId].nombre} sucursales: ${res.status}`)
    const data = (await res.json()) as JumboDeliverySeller[]
    stores = (Array.isArray(data) ? data : [])
      .map((s) => mapDeliverySeller(storeId, s))
      .filter((s): s is Sucursal => Boolean(s))
  } catch {
    stores = [...fallback]
  }

  if (!stores.length) stores = [...fallback]
  return sortByProximity(stores, postalCode)
}

function dedupeChangoPickups(data: PickupApi): Sucursal[] {
  const byKey = new Map<
    string,
    {
      nombre: string
      sellers: Set<string>
      postalCode: string
      city: string
      address: string
      distanceKm?: number
    }
  >()

  for (const item of data.items || []) {
    const pp = item.pickupPoint
    if (!pp?.friendlyName) continue
    const nombre = cleanStoreName(pp.friendlyName)
    const street = (pp.address?.street || '').trim()
    const number = (pp.address?.number || '').trim()
    const key = nombre.toLowerCase()
    const seller = String(pp.id || '').split('_')[0]
    const cur = byKey.get(key) || {
      nombre,
      sellers: new Set<string>(),
      postalCode: normalizeCp(pp.address?.postalCode),
      city: pp.address?.city || '',
      address: `${street} ${number}`.trim(),
      distanceKm: item.distance,
    }
    if (seller) cur.sellers.add(seller)
    if (!cur.address && (street || number)) cur.address = `${street} ${number}`.trim()
    if (!cur.postalCode) cur.postalCode = normalizeCp(pp.address?.postalCode)
    if (item.distance != null && (cur.distanceKm == null || item.distance < cur.distanceKm)) {
      cur.distanceKm = item.distance
    }
    byKey.set(key, cur)
  }

  return [...byKey.values()]
    .filter((s) => s.sellers.size > 0)
    .sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99))
    .map((s) => ({
      id: slugId('changomas', s.nombre),
      storeId: 'changomas' as const,
      nombre: s.nombre,
      sellerIds: [...s.sellers],
      postalCode: s.postalCode || '5500',
      city: s.city,
      address: s.address,
      distanceKm: s.distanceKm,
    }))
}

/** CPs semilla para armar catálogo nacional (pickup/regions no listan el país entero). */
const CATALOG_SEED_CPS = [
  '1000',
  '1425',
  '1609',
  '1900',
  '2000',
  '3000',
  '3400',
  '4000',
  '4400',
  '5000',
  '5500',
  '5700',
  '6000',
  '8000',
  '8300',
  '9000',
  '9400',
]

const CATALOG_TTL_MS = 30 * 60 * 1000
const catalogMemo = new Map<string, { at: number; stores: Sucursal[] }>()

function readCatalogMemo(key: string): Sucursal[] | null {
  const hit = catalogMemo.get(key)
  if (!hit) return null
  if (Date.now() - hit.at > CATALOG_TTL_MS) {
    catalogMemo.delete(key)
    return null
  }
  return hit.stores
}

function writeCatalogMemo(key: string, stores: Sucursal[]) {
  catalogMemo.set(key, { at: Date.now(), stores })
}

async function listChangoSucursales(signal?: AbortSignal): Promise<Sucursal[]> {
  const cached = readCatalogMemo('changomas')
  if (cached) return cached

  const merged: PickupApi = { items: [] }
  const results = await Promise.all(
    CATALOG_SEED_CPS.map(async (cp) => {
      try {
        const url = `${STORES.changomas.proxyBase}/api/checkout/pub/pickup-points?postalCode=${encodeURIComponent(cp)}&countryCode=ARG`
        const res = await fetch(url, { headers: { Accept: 'application/json' }, signal })
        if (!res.ok) return [] as NonNullable<PickupApi['items']>
        const data = (await res.json()) as PickupApi
        return data.items || []
      } catch {
        return [] as NonNullable<PickupApi['items']>
      }
    }),
  )
  for (const items of results) merged.items!.push(...items)
  const stores = dedupeChangoPickups(merged).sort((a, b) =>
    a.nombre.localeCompare(b.nombre, 'es'),
  )
  writeCatalogMemo('changomas', stores)
  return stores
}

/**
 * Hubs geo para pickup-points Carrefour (lng;lat).
 * /regions solo trae ~15 sellers de fulfillment; pickup trae Maxi/Hiper/Market/Express.
 */
const CARREFOUR_GEO_HUBS: Array<[number, number]> = [
  [-58.38, -34.6], // CABA
  [-58.55, -34.7], // GBA sur
  [-58.7, -34.45], // GBA norte/oeste
  [-57.95, -34.92], // La Plata
  [-60.65, -32.95], // Rosario
  [-64.18, -31.42], // Córdoba
  [-68.84, -32.89], // Mendoza
  [-65.2, -26.83], // Tucumán
  [-68.06, -38.95], // Neuquén
  [-62.27, -38.72], // Bahía Blanca
  [-65.3, -43.25], // Comodoro
  [-67.48, -45.86], // Caleta Olivia / sur
]

/** Seller genérico de retiro electro: peor para precio de súper. */
const CARREFOUR_WEAK_SELLER = 'carrefourar0899'

function normalizeCarrefourName(name: string): string {
  return cleanStoreName(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\bcarrefour\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function sellerRank(sellerId: string): number {
  if (!sellerId || sellerId === CARREFOUR_WEAK_SELLER) return 0
  return 1
}

async function fetchCarrefourPickupPages(
  pathBase: string,
  signal?: AbortSignal,
): Promise<NonNullable<PickupApi['items']>> {
  const out: NonNullable<PickupApi['items']> = []
  let page = 1
  let pages = 1
  while (page <= pages && page <= 6) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const sep = pathBase.includes('?') ? '&' : '?'
    const url = `${STORES.carrefour.proxyBase}${pathBase}${sep}page=${page}&pageSize=100`
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal })
    if (!res.ok) break
    const data = (await res.json()) as PickupApi
    out.push(...(data.items || []))
    pages = Math.max(1, Number(data.paging?.pages) || 1)
    if (!data.items?.length) break
    page += 1
  }
  return out
}

function dedupeCarrefourPickups(items: NonNullable<PickupApi['items']>): Sucursal[] {
  type Acc = {
    nombre: string
    sellers: Set<string>
    postalCode: string
    city: string
    address: string
    bestSeller: string
  }
  const byKey = new Map<string, Acc>()

  for (const item of items) {
    const pp = item.pickupPoint
    if (!pp?.friendlyName) continue
    const nombre = cleanStoreName(pp.friendlyName)
    const key = normalizeCarrefourName(nombre)
    if (!key) continue
    const seller = String(pp.id || '')
      .split('_')[0]
      ?.trim()
    if (!seller) continue
    const street = (pp.address?.street || '').trim()
    const number = (pp.address?.number || '').trim()
    const postalCode = normalizeCp(pp.address?.postalCode)
    const city = (pp.address?.city || '').trim()
    const address = `${street} ${number}`.trim()

    const cur = byKey.get(key)
    if (!cur) {
      byKey.set(key, {
        nombre,
        sellers: new Set([seller]),
        postalCode: postalCode || '0000',
        city,
        address,
        bestSeller: seller,
      })
      continue
    }
    cur.sellers.add(seller)
    if (sellerRank(seller) > sellerRank(cur.bestSeller)) {
      cur.bestSeller = seller
      cur.nombre = nombre
    }
    if (!cur.address && address) cur.address = address
    if (!cur.city && city) cur.city = city
    if ((!cur.postalCode || cur.postalCode === '0000') && postalCode) cur.postalCode = postalCode
  }

  return [...byKey.values()]
    .map((s) => {
      // Preferí seller “real” de la tienda; si solo hay 0899, usalo igual.
      const ordered = [s.bestSeller, ...s.sellers].filter(
        (id, i, arr) => id && arr.indexOf(id) === i,
      )
      return {
        id: `carrefour-${s.bestSeller}-${normalizeCarrefourName(s.nombre).replace(/\s+/g, '-')}`,
        storeId: 'carrefour' as const,
        nombre: s.nombre,
        sellerIds: ordered,
        postalCode: s.postalCode || '0000',
        city: s.city,
        address: s.address,
      }
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

/** Carrefour: catálogo desde pickup-points (incluye Maxi/Hiper; /regions no alcanza). */
async function listCarrefourSucursales(signal?: AbortSignal): Promise<Sucursal[]> {
  const cached = readCatalogMemo('carrefour-pickup-v2')
  if (cached) return cached

  const chunks = await Promise.all([
    ...CARREFOUR_GEO_HUBS.map(([lng, lat]) =>
      fetchCarrefourPickupPages(
        `/api/checkout/pub/pickup-points?geoCoordinates=${lng};${lat}`,
        signal,
      ).catch(() => [] as NonNullable<PickupApi['items']>),
    ),
    ...CATALOG_SEED_CPS.map((cp) =>
      fetchCarrefourPickupPages(
        `/api/checkout/pub/pickup-points?postalCode=${encodeURIComponent(cp)}&countryCode=ARG`,
        signal,
      ).catch(() => [] as NonNullable<PickupApi['items']>),
    ),
  ])

  const merged: NonNullable<PickupApi['items']> = []
  for (const items of chunks) merged.push(...items)
  const stores = dedupeCarrefourPickups(merged)
  writeCatalogMemo('carrefour-pickup-v2', stores)
  return stores
}

function listCotoSucursales(): Sucursal[] {
  return [...COTO_STORES].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

export async function listSucursales(
  storeId: StoreId,
  opts: { postalCode?: string | null; signal?: AbortSignal } = {},
): Promise<Sucursal[]> {
  // postalCode opcional: solo ordena Jumbo/Vea por cercanía si viene.
  if (storeId === 'coto') return listCotoSucursales()
  if (storeId === 'atomo') return [...ATOMO_STORES]
  if (storeId === 'blowmax') return [...BLOWMAX_STORES]
  if (storeId === 'changomas') return listChangoSucursales(opts.signal)
  if (storeId === 'carrefour') return listCarrefourSucursales(opts.signal)
  if (storeId === 'vea') return listCencosudSucursales('vea', opts.postalCode, opts.signal)
  return listCencosudSucursales('jumbo', opts.postalCode, opts.signal)
}

export async function listAllSucursales(opts: {
  postalCode?: string | null
  signal?: AbortSignal
} = {}): Promise<{
  jumbo: Sucursal[]
  changomas: Sucursal[]
  vea: Sucursal[]
  coto: Sucursal[]
  carrefour: Sucursal[]
  atomo: Sucursal[]
  blowmax: Sucursal[]
  error?: string
}> {
  try {
    const [jumbo, changomas, vea, coto, carrefour, atomo, blowmax] = await Promise.all([
      listSucursales('jumbo', opts),
      listSucursales('changomas', opts).catch(() => [] as Sucursal[]),
      listSucursales('vea', opts).catch(() => [] as Sucursal[]),
      listSucursales('coto', opts).catch(() => [] as Sucursal[]),
      listSucursales('carrefour', opts).catch(() => [] as Sucursal[]),
      listSucursales('atomo', opts).catch(() => [] as Sucursal[]),
      listSucursales('blowmax', opts).catch(() => [] as Sucursal[]),
    ])
    return { jumbo, changomas, vea, coto, carrefour, atomo, blowmax }
  } catch (err) {
    return {
      jumbo: [...JUMBO_FALLBACK],
      changomas: [],
      vea: [...VEA_FALLBACK],
      coto: [...COTO_STORES],
      carrefour: [],
      atomo: [...ATOMO_STORES],
      blowmax: [...BLOWMAX_STORES],
      error: err instanceof Error ? err.message : 'No se pudieron cargar sucursales',
    }
  }
}

/** Texto de búsqueda para filtrar combos de sucursal. */
export function sucursalSearchText(s: Sucursal): string {
  return [s.nombre, s.city, s.address, s.postalCode].filter(Boolean).join(' ').toLowerCase()
}
