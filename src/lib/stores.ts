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
  paging?: { total?: number }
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

async function listChangoSucursales(
  postalCode: string,
  signal?: AbortSignal,
): Promise<Sucursal[]> {
  const cp = normalizeCp(postalCode)
  if (cp.length < 4) return []

  const url = `${STORES.changomas.proxyBase}/api/checkout/pub/pickup-points?postalCode=${encodeURIComponent(cp)}&countryCode=ARG`
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!res.ok) {
    throw new Error(`Chango Más sucursales: ${res.status}`)
  }
  const data = (await res.json()) as PickupApi
  return dedupeChangoPickups(data)
}

function listCotoSucursales(postalCode?: string | null): Sucursal[] {
  return sortByProximity([...COTO_STORES], postalCode)
}

export async function listSucursales(
  storeId: StoreId,
  opts: { postalCode?: string | null; signal?: AbortSignal } = {},
): Promise<Sucursal[]> {
  if (storeId === 'coto') {
    return listCotoSucursales(opts.postalCode)
  }
  if (storeId === 'changomas') {
    return listChangoSucursales(opts.postalCode || '', opts.signal)
  }
  if (storeId === 'vea') {
    return listCencosudSucursales('vea', opts.postalCode, opts.signal)
  }
  return listCencosudSucursales('jumbo', opts.postalCode, opts.signal)
}

export async function listAllSucursales(opts: {
  postalCode?: string | null
  signal?: AbortSignal
}): Promise<{
  jumbo: Sucursal[]
  changomas: Sucursal[]
  vea: Sucursal[]
  coto: Sucursal[]
  error?: string
}> {
  try {
    const [jumbo, changomas, vea, coto] = await Promise.all([
      listSucursales('jumbo', opts),
      listSucursales('changomas', opts).catch(() => [] as Sucursal[]),
      listSucursales('vea', opts).catch(() => [] as Sucursal[]),
      listSucursales('coto', opts).catch(() => [] as Sucursal[]),
    ])
    return { jumbo, changomas, vea, coto }
  } catch (err) {
    return {
      jumbo: [...JUMBO_FALLBACK],
      changomas: [],
      vea: [...VEA_FALLBACK],
      coto: [...COTO_STORES],
      error: err instanceof Error ? err.message : 'No se pudieron cargar sucursales',
    }
  }
}
