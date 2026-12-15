import { resolveNivaCategory, type NivaCategoryId } from './categories'

export type { NivaCategoryId }

export type StoreId = 'jumbo' | 'changomas' | 'vea' | 'coto' | 'carrefour' | 'atomo' | 'blowmax'

/**
 * Tiendas con adaptador listo pero ocultas (sin toggle, sin búsqueda, sin resultados).
 * Para reactivar: sacarla de acá y volver a agregarla a STORE_IDS.
 */
export const HIDDEN_STORE_IDS: readonly StoreId[] = ['blowmax']

/** Orden fijo de tiendas en UI / matching / CSV (solo visibles). */
export const STORE_IDS: StoreId[] = ['jumbo', 'changomas', 'vea', 'coto', 'carrefour', 'atomo']

export function isStoreVisible(id: StoreId): boolean {
  return !(HIDDEN_STORE_IDS as readonly string[]).includes(id)
}

export type StoreConfig = {
  id: StoreId
  nombre: string
  publicBase: string
  proxyBase: string
}

export const STORES: Record<StoreId, StoreConfig> = {
  jumbo: {
    id: 'jumbo',
    nombre: 'Jumbo',
    publicBase: 'https://www.jumbo.com.ar',
    // Rutas /vtex/* (no /proxy/*) para no chocar con redirects cacheados del browser
    proxyBase: '/vtex/jumbo',
  },
  changomas: {
    id: 'changomas',
    nombre: 'Chango Más',
    // Dominio real del e-commerce (changomas.com.ar redirige acá)
    publicBase: 'https://www.masonline.com.ar',
    proxyBase: '/vtex/changomas',
  },
  vea: {
    id: 'vea',
    nombre: 'Vea',
    publicBase: 'https://www.vea.com.ar',
    proxyBase: '/vtex/vea',
  },
  coto: {
    id: 'coto',
    nombre: 'Coto',
    publicBase: 'https://www.cotodigital.com.ar',
    // Constructor.io vía /coto (no VTEX)
    proxyBase: '/coto',
  },
  carrefour: {
    id: 'carrefour',
    nombre: 'Carrefour',
    publicBase: 'https://www.carrefour.com.ar',
    proxyBase: '/vtex/carrefour',
  },
  atomo: {
    id: 'atomo',
    nombre: 'Átomo',
    publicBase: 'https://atomoconviene.com/atomo-ecommerce',
    // PrestaShop / AmbJoliSearch vía /atomo (no VTEX)
    proxyBase: '/atomo',
  },
  blowmax: {
    id: 'blowmax',
    nombre: 'BlowMax',
    publicBase: 'https://blowmax.com.ar',
    // Kodea eCommerce vía /blowmax (no VTEX)
    proxyBase: '/blowmax',
  },
}

/** Jumbo/Vea: precio por seller de sucursal (sesión SW#) + promos Cencosud. */
export function isCencosudShelfStore(id: StoreId): boolean {
  return id === 'jumbo' || id === 'vea'
}

export type ProductPromo = {
  tipo: string
  texto: string
  minQty: number | null
  aproximado: boolean
  inferido: boolean
  candidatos?: string[]
}

export type StoreProduct = {
  nombre: string
  marca: string
  sku: string | null
  ean: string | null
  link: string | null
  /** URL de imagen de catálogo (puede ser null). */
  imagen: string | null
  /** Categoría unificada Niva (mapa manual). */
  categoriaNiva: NivaCategoryId
  tienda: string
  storeId: StoreId
  precio_lista: number | null
  promo: ProductPromo | null
  precio_por_unidad_si_aplicas_promo: number | null
  precio_por_unidad_si_llevas_2: number | null
  precio_ui: number | null
  precio_ui_fuente: string
  disponible: boolean
}

type VtexSearchProduct = {
  productName: string
  brand: string
  productId: string
  linkText?: string
  categoryId?: string
  categories?: string[]
  categoriesIds?: string[]
  productClusters?: Record<string, string>
  items?: Array<{
    itemId: string
    ean?: string
    images?: Array<{ imageUrl?: string }>
    sellers?: Array<{
      sellerId: string
      commertialOffer?: {
        Price?: number
        spotPrice?: number
        IsAvailable?: boolean
      }
    }>
  }>
}

/** Thumbnail VTEX (ids/NNN-w-h/) o URL original. */
export function productThumbUrl(url: string | null | undefined, size = 96): string | null {
  if (!url) return null
  const trimmed = String(url).trim()
  if (!trimmed) return null
  const m = trimmed.match(/\/arquivos\/ids\/(\d+)(?:-\d+-\d+)?\//i)
  if (m) {
    const dim = Math.max(32, Math.min(Math.round(size), 200))
    return trimmed.replace(
      /\/arquivos\/ids\/\d+(?:-\d+-\d+)?\//i,
      `/arquivos/ids/${m[1]}-${dim}-${dim}/`,
    )
  }
  return trimmed
}

type ParsedPromo = {
  tipo: string
  texto: string
  factor: number
  minQty: number
  aproximado?: boolean
  inferido?: boolean
  candidatos?: ParsedPromo[]
}

function isExcludedPromoText(name: string): boolean {
  return /cencopay|banco|tarjeta|visa|master|amex|naranja|cabal|csi|cuota|ahora\s*\d|mercado\s*pago|mo[dv]o|jumbo\s*al\s*\d|fin de semana|zona de ahorro|superofertas/i.test(
    name,
  )
}

/**
 * Clusters de campaña/surtido (ej. "PROMO 3X2 SURTIDO NDO", "Hasta 2do al 50%").
 * Indican que *puede* haber promo en el surtido, no que este SKU la tenga activa.
 */
function isWeakAssortmentCluster(name: string): boolean {
  return /\bsurtido\b|\bmega\s*flash\b|\bhasta\b/i.test(name)
}

/** Solo promos del producto: 2da al X%, NxM (2x1, 3x2, 4x2, …). */
export function parseProductPromo(name: string): ParsedPromo | null {
  const n = name.trim()
  if (!n || isExcludedPromoText(n)) return null

  let m = n.match(/(\d+)\s*%?[^\n]{0,40}segunda\s+unidad/i)
  if (m) {
    const pct = Number(m[1])
    return {
      tipo: `2da al ${pct}%`,
      texto: n,
      factor: (1 + (100 - pct) / 100) / 2,
      minQty: 2,
      aproximado: isWeakAssortmentCluster(n),
    }
  }

  // Jumbo: "2do al 50%" · Chango Más: "PROMO 2DA AL 50 SURTIDO" (sin %)
  m = n.match(/2d[oa]\s+al\s+(\d+)\s*%?/i)
  if (m) {
    const pct = Number(m[1])
    return {
      tipo: `2da al ${pct}%`,
      texto: n,
      factor: (1 + (100 - pct) / 100) / 2,
      minQty: 2,
      aproximado: isWeakAssortmentCluster(n),
    }
  }

  m = n.match(/(\d+)\s*x\s*(\d+)/i)
  if (m) {
    const get = Number(m[1])
    const pay = Number(m[2])
    if (get > pay && pay > 0) {
      return {
        tipo: `${get}x${pay}`,
        texto: n,
        factor: pay / get,
        minQty: get,
        aproximado: isWeakAssortmentCluster(n),
      }
    }
  }

  return null
}

const PRODUCT_PROMO_CANDIDATES: Array<{ tipo: string; factor: number; minQty: number }> = [
  // 2da antes que NxM con el mismo factor (0.75 = 2da al 50% = 4x3)
  { tipo: '2da al 50%', factor: 0.75, minQty: 2 },
  { tipo: '2da al 60%', factor: 0.7, minQty: 2 },
  { tipo: '2da al 70%', factor: 0.65, minQty: 2 },
  { tipo: '2da al 80%', factor: 0.6, minQty: 2 },
  { tipo: '2da al 40%', factor: 0.8, minQty: 2 },
  { tipo: '2da al 30%', factor: 0.85, minQty: 2 },
  { tipo: '2x1', factor: 1 / 2, minQty: 2 },
  { tipo: '3x2', factor: 2 / 3, minQty: 3 },
  { tipo: '4x2', factor: 2 / 4, minQty: 4 },
  { tipo: '4x3', factor: 3 / 4, minQty: 4 },
  { tipo: '5x3', factor: 3 / 5, minQty: 5 },
  { tipo: '5x4', factor: 4 / 5, minQty: 5 },
  { tipo: '6x4', factor: 4 / 6, minQty: 6 },
  { tipo: '6x5', factor: 5 / 6, minQty: 6 },
]

function promoTieRank(tipo: string): number {
  // Mayor = preferido en empate de factor (4x3 y 2da al 50% ambos 0.75)
  if (tipo.startsWith('2da')) return 30
  if (/^\d+x\d+$/.test(tipo)) return 10
  return 0
}

/** Hints de clusters confiables (sin “Hasta…/surtido”) solo para desambiguar etiqueta. */
function clusterPromoHints(clusterNames: string[]): string[] {
  const hints: string[] = []
  for (const name of clusterNames) {
    if (isWeakAssortmentCluster(name)) continue
    const promo = parseProductPromo(name)
    if (promo) hints.push(promo.tipo)
  }
  return hints
}

function inferPromoFromPrices(
  precioLista: number,
  precioUi: number,
  clusterNames: string[] = [],
): ParsedPromo | null {
  if (!(precioLista > 0) || !(precioUi > 0) || precioUi >= precioLista) return null
  const ratio = precioUi / precioLista
  const hints = new Set(clusterPromoHints(clusterNames))

  const matches = PRODUCT_PROMO_CANDIDATES.map((c) => ({
    c,
    diff: Math.abs(ratio - c.factor),
  })).filter((m) => m.diff < 0.02)

  if (!matches.length) return null

  matches.sort((a, b) => {
    if (a.diff !== b.diff) return a.diff - b.diff
    const aHint = hints.has(a.c.tipo) ? 1 : 0
    const bHint = hints.has(b.c.tipo) ? 1 : 0
    if (bHint !== aHint) return bHint - aHint
    return promoTieRank(b.c.tipo) - promoTieRank(a.c.tipo)
  })

  const best = matches[0].c
  const hintText = hints.has(best.tipo)
    ? clusterNames.find((n) => parseProductPromo(n)?.tipo === best.tipo) || best.tipo
    : `inferido por precio UI (${precioUi}) vs lista (${precioLista})`

  return {
    tipo: best.tipo,
    texto: hintText,
    factor: best.factor,
    minQty: best.minQty,
    inferido: true,
  }
}

function roundMoney(n: number) {
  return Math.round(n * 100) / 100
}

async function mapPool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length)
  let i = 0
  async function worker() {
    while (i < items.length) {
      const idx = i++
      out[idx] = await fn(items[idx])
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, () => worker()))
  return out
}

type PdpPrices = {
  /** Precio unitario grande de la ficha (ej. Jumbo $6350). */
  precio_ui: number
  /** “Llevando N $X c/u” cuando Offer.price < priceSpecification.price. */
  precio_promo_unidad?: number
  precio_lista_ld?: number
  fuente: string
  /** Seller regional embebido en la ficha (necesario para /_v/search-promotions). */
  sellerId?: string
}

type OfficialPromo = {
  code: string
  name: string
  effectiveDiscount?: number | null
  /** Precio fijo de oferta (1 u.), ej. Pepsi Black Vea $2550. */
  fixedPrice?: number | null
}

function mergeAbortSignals(signals: AbortSignal[]): AbortSignal {
  const ac = new AbortController()
  for (const signal of signals) {
    if (signal.aborted) {
      ac.abort()
      break
    }
    signal.addEventListener('abort', () => ac.abort(), { once: true })
  }
  return ac.signal
}

function normalizeCp(cp?: string | null): string {
  return String(cp || '')
    .replace(/\D/g, '')
    .slice(0, 8)
}

function storeFetchHeaders(
  opts: {
    postalCode?: string | null
    sellerId?: string | null
    geoCoordinates?: string | null
    accept?: string
  } = {},
): HeadersInit {
  const headers: Record<string, string> = { Accept: opts.accept || 'application/json' }
  const cp = normalizeCp(opts.postalCode)
  if (cp.length >= 4) headers['x-niva-cp'] = cp
  const seller = String(opts.sellerId || '').trim()
  if (seller) headers['x-niva-seller'] = seller
  const geo = String(opts.geoCoordinates || '').trim()
  if (geo) headers['x-niva-geo'] = geo
  return headers
}

/** Normaliza tamaño del query (1.5 l → 1500ml) para priorizar el SKU correcto. */
function querySizeToken(query: string): string | null {
  const key = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/(\d+),(\d+)/g, '$1.$2')
  const m = key.match(/\b(\d+(?:\.\d+)?)\s*(lts?|litros?|l|ml|cc)\b/)
  if (!m) return null
  const n = Number(m[1])
  const unit = m[2]
  if (unit.startsWith('l') && unit !== 'ml') return `${Math.round(n * 1000)}ml`
  return `${n}${unit === 'lt' || unit === 'lts' ? 'ml' : unit}`
}

function productSizeToken(nombre: string): string | null {
  const key = nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/(\d+),(\d+)/g, '$1.$2')
    .replace(/\b(\d+(?:\.\d+)?)\s*(lts?|litros?|l|ml|cc)\b/g, ' $1$2 ')
  const m = key.match(/\b(\d+(?:\.\d+)?)(lts?|l|ml|cc)\b/)
  if (!m) return null
  const n = Number(m[1])
  const unit = m[2]
  if (unit.startsWith('l') && unit !== 'ml') return `${Math.round(n * 1000)}ml`
  return `${n}${unit}`
}

function rankByQuerySize(items: VtexSearchProduct[], query: string): VtexSearchProduct[] {
  const want = querySizeToken(query)
  if (!want || items.length < 2) return items
  return [...items].sort((a, b) => {
    const aMatch = productSizeToken(a.productName) === want ? 0 : 1
    const bMatch = productSizeToken(b.productName) === want ? 0 : 1
    return aMatch - bMatch
  })
}

function collectLdNodes(node: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (!node) return out
  if (Array.isArray(node)) {
    for (const item of node) collectLdNodes(item, out)
    return out
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>
    out.push(obj)
    for (const value of Object.values(obj)) {
      if (value && typeof value === 'object') collectLdNodes(value, out)
    }
  }
  return out
}

function asMoney(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) && n > 0 ? n : null
}

/**
 * Precio grande de ficha = AggregateOffer / Offer unitario.
 * Offer + priceSpecification con price < lista = “Llevando N $X c/u”, no el precio principal.
 */
function parsePdpHtml(html: string): PdpPrices | null {
  let aggregate: number | null = null
  let plainOffer: number | null = null
  let promoUnit: number | null = null
  let listFromSpec: number | null = null

  const ldScripts = [
    ...html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    ),
  ]
  for (const match of ldScripts) {
    let parsed: unknown
    try {
      parsed = JSON.parse(match[1]!)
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
        const specPrice =
          spec && typeof spec === 'object'
            ? asMoney((spec as Record<string, unknown>).price)
            : null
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
  if (promoUnit == null || listFromSpec == null) {
    const withSpec = [
      ...html.matchAll(
        /"@type"\s*:\s*"Offer"[^\{]*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)[\s\S]*?"priceSpecification"\s*:\s*\{[\s\S]*?"price"\s*:\s*(\d+(?:\.\d+)?)/g,
      ),
    ]
    if (withSpec.length) {
      const m = withSpec[withSpec.length - 1]!
      const a = Number(m[1])
      const b = Number(m[2])
      if (a > 0 && b > 0 && a < b - 0.01) {
        promoUnit = a
        listFromSpec = b
      } else if (a > 0) {
        plainOffer = plainOffer ?? a
      }
    }
  }

  const meta = html.match(/property="product:price:amount"\s+content="(\d+(?:\.\d+)?)"/)
  const metaPrice = meta ? Number(meta[1]) : null

  const precioUi =
    aggregate ?? plainOffer ?? listFromSpec ?? (metaPrice && metaPrice > 0 ? metaPrice : null)
  if (precioUi == null) return null

  const precioPromo =
    promoUnit != null && promoUnit > 0 && promoUnit < precioUi - 0.01 ? promoUnit : undefined

  // Seller de sucursal en HTML SSR (ej. jumboargentinaj5202martinez); no "jumboargentinaio".
  const sellerId =
    [...html.matchAll(/\b(jumboargentina[a-z0-9]+)\b/gi)]
      .map((m) => m[1]!)
      .find((s) => !/^jumboargentinaio$/i.test(s)) || undefined

  return {
    precio_ui: precioUi,
    precio_promo_unidad: precioPromo,
    precio_lista_ld: listFromSpec ?? precioUi,
    fuente:
      aggregate != null
        ? 'json-ld-aggregate'
        : plainOffer != null
          ? 'json-ld-offer'
          : listFromSpec != null
            ? 'json-ld-list'
            : 'meta-product-price',
    sellerId,
  }
}

async function fetchPdpPrices(
  store: StoreConfig,
  linkText: string,
  signal?: AbortSignal,
  region?: { postalCode?: string | null; sellerId?: string | null; geoCoordinates?: string | null },
): Promise<PdpPrices | null> {
  const timeout = AbortSignal.timeout(12_000)
  const combined = signal ? mergeAbortSignals([signal, timeout]) : timeout
  let res: Response
  try {
    res = await fetch(`${store.proxyBase}/${linkText}/p`, {
      headers: storeFetchHeaders({
        postalCode: region?.postalCode,
        sellerId: region?.sellerId,
        geoCoordinates: region?.geoCoordinates,
        accept: 'text/html,application/xhtml+xml',
      }),
      signal: combined,
    })
  } catch {
    return null
  }
  if (!res.ok) return null
  return parsePdpHtml(await res.text())
}

function toPromo(p: ParsedPromo | null): ProductPromo | null {
  if (!p) return null
  return {
    tipo: p.tipo,
    texto: p.texto,
    minQty: p.minQty ?? null,
    aproximado: Boolean(p.aproximado),
    inferido: Boolean(p.inferido),
    candidatos: p.candidatos?.map((c) => c.tipo),
  }
}

function normalizeProduct(
  store: StoreConfig,
  p: VtexSearchProduct,
  pdp: PdpPrices | null,
): StoreProduct {
  const item = p.items?.[0]
  const offer = item?.sellers?.[0]?.commertialOffer
  const precioLista = offer?.Price ?? offer?.spotPrice ?? null
  const clusters = Object.values(p.productClusters || {})

  // Precio grande de ficha (= AggregateOffer / catálogo). Ej. Jumbo Coca $6350.
  const listaEfectiva =
    pdp?.precio_ui && pdp.precio_ui > 0
      ? pdp.precio_ui
      : pdp?.precio_lista_ld && pdp.precio_lista_ld > 0
        ? pdp.precio_lista_ld
        : precioLista

  // Jumbo/Vea: el JSON-LD de “Llevando N” suele quedar desfasado (ej. 6x4 en HTML
  // cuando search-promotions dice 6x5). La promo real la pone /_v/search-promotions.
  const precioPromoUnidad = isCencosudShelfStore(store.id)
    ? null
    : (pdp?.precio_promo_unidad ?? null)
  let promo: ParsedPromo | null = null
  if (!isCencosudShelfStore(store.id) && precioPromoUnidad != null && listaEfectiva != null) {
    promo = inferPromoFromPrices(listaEfectiva, precioPromoUnidad, clusters)
  }

  const precioUi = listaEfectiva

  const imagen = item?.images?.[0]?.imageUrl?.trim() || null
  const categoriaNiva = resolveNivaCategory({
    storeId: store.id,
    categoryId: p.categoryId,
    categoriesIds: p.categoriesIds,
    categories: p.categories,
  })

  return {
    nombre: p.productName,
    marca: p.brand,
    sku: item?.itemId ?? null,
    ean: item?.ean ?? null,
    link: p.linkText ? `${store.publicBase}/${p.linkText}/p` : null,
    imagen,
    categoriaNiva,
    tienda: store.nombre,
    storeId: store.id,
    precio_lista: listaEfectiva,
    promo: toPromo(promo),
    precio_por_unidad_si_aplicas_promo: precioPromoUnidad,
    precio_por_unidad_si_llevas_2:
      precioPromoUnidad != null &&
      (promo?.minQty === 2 ||
        String(promo?.tipo || '').startsWith('2da') ||
        promo?.tipo === '2x1')
        ? precioPromoUnidad
        : null,
    precio_ui: precioUi,
    precio_ui_fuente:
      pdp?.precio_ui != null && precioUi === pdp.precio_ui ? pdp.fuente : 'api-price',
    disponible: Boolean(offer?.IsAvailable),
  }
}

function applyOfficialPromo(product: StoreProduct, official: OfficialPromo): StoreProduct {
  const lista = product.precio_lista ?? product.precio_ui

  // Oferta a precio fijo (1 u.): ej. "OFERTA PEPSI" value=2550 sobre lista 3790.
  if (
    official.fixedPrice != null &&
    official.fixedPrice > 0 &&
    lista != null &&
    official.fixedPrice < lista - 0.5
  ) {
    const fixed = roundMoney(official.fixedPrice)
    const promo: ParsedPromo = {
      tipo: 'Oferta',
      texto: official.name || official.code || 'Oferta',
      factor: fixed / lista,
      minQty: 1,
      inferido: false,
      aproximado: false,
    }
    return {
      ...product,
      precio_lista: lista,
      precio_ui: fixed,
      promo: toPromo(promo),
      precio_por_unidad_si_aplicas_promo: fixed,
      precio_por_unidad_si_llevas_2: null,
      precio_ui_fuente:
        product.precio_ui_fuente === 'api-price'
          ? 'search-promotions-fixed'
          : `${product.precio_ui_fuente}+fixed`,
    }
  }

  const parsed =
    parseProductPromo(official.code) || parseProductPromo(official.name.replace(/\|.*/, ''))
  if (!parsed) return product

  // Priorizar factor NxM exacto (6x5 → 5/6). effectiveDiscount de Cencosud es
  // redondeado (“0.17”) y el JSON-LD de ficha a menudo trae un c/u viejo.
  const fromFactor =
    lista != null && parsed.factor > 0 && parsed.factor < 1
      ? roundMoney(lista * parsed.factor)
      : null
  const fromDiscount =
    lista != null &&
    official.effectiveDiscount != null &&
    official.effectiveDiscount > 0 &&
    official.effectiveDiscount < 1
      ? roundMoney(lista * (1 - official.effectiveDiscount))
      : null
  const precioPromo = fromFactor ?? fromDiscount ?? null

  const promo: ParsedPromo = {
    ...parsed,
    texto: official.name || parsed.texto,
    inferido: false,
    aproximado: false,
  }

  return {
    ...product,
    promo: toPromo(promo),
    precio_por_unidad_si_aplicas_promo: precioPromo,
    precio_por_unidad_si_llevas_2:
      precioPromo != null &&
      (promo.minQty === 2 || String(promo.tipo).startsWith('2da') || promo.tipo === '2x1')
        ? precioPromo
        : null,
    precio_ui_fuente:
      product.precio_ui_fuente === 'api-price'
        ? 'search-promotions'
        : `${product.precio_ui_fuente}+promos`,
  }
}

/** Jumbo/Vea: etiqueta real de promo (6x4, 2do al 50%, …) vía app de Cencosud. */
async function fetchCencosudPromotions(
  store: StoreConfig,
  sellerId: string,
  skus: string[],
  signal?: AbortSignal,
): Promise<Map<string, OfficialPromo>> {
  const out = new Map<string, OfficialPromo>()
  if (!isCencosudShelfStore(store.id) || !sellerId || skus.length === 0) return out

  try {
    const res = await fetch(`${store.proxyBase}/_v/search-promotions`, {
      method: 'POST',
      headers: {
        ...storeFetchHeaders({ sellerId }),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ seller: sellerId, skus }),
      signal,
    })
    if (!res.ok) return out
    const data = (await res.json()) as {
      promotions?: {
        generic?: {
          promotions?: Record<
            string,
            {
              code?: string
              name?: string
              effectiveDiscount?: string | number
              categoryType?: string
              discountType?: string
              value?: string | number
            }
          >
        }
      }
    }
    const bySku = data.promotions?.generic?.promotions || {}
    for (const [sku, promo] of Object.entries(bySku)) {
      if (!promo?.code) continue
      const disc = promo.effectiveDiscount != null ? Number(promo.effectiveDiscount) : null
      const rawValue = promo.value != null ? Number(promo.value) : null
      const isFixed =
        /fixed_price/i.test(String(promo.categoryType || '')) ||
        /fixed_price/i.test(String(promo.discountType || ''))
      out.set(sku, {
        code: promo.code,
        name: promo.name || promo.code,
        effectiveDiscount: Number.isFinite(disc) ? disc : null,
        fixedPrice: isFixed && rawValue != null && Number.isFinite(rawValue) && rawValue > 0 ? rawValue : null,
      })
    }
  } catch {
    // sin promos oficiales
  }
  return out
}

export type SearchStoreOptions = {
  store: StoreId | StoreConfig
  query: string
  limit?: number
  from?: number
  enrichPdp?: boolean
  /** Código postal AR (solo dígitos). Semilla de zona / sesión Chango. */
  postalCode?: string | null
  /** Sellers de la sucursal elegida (precio/stock real). */
  sellerIds?: string[] | null
  /** Geo "lat,lng" de la sucursal Jumbo. */
  geoCoordinates?: string | null
  /** Seller Jumbo para /_v/search-promotions (si no, el de la ficha). */
  promoSellerId?: string | null
  concurrency?: number
  signal?: AbortSignal
}

export async function searchStoreProducts(opts: SearchStoreOptions): Promise<StoreProduct[]> {
  const store = typeof opts.store === 'string' ? STORES[opts.store] : opts.store
  const query = opts.query.trim()
  if (!query) return []

  const limit = Math.min(opts.limit ?? 12, 50)
  const from = opts.from ?? 0
  const to = from + Math.max(limit, 1) - 1
  const enrichPdp = opts.enrichPdp ?? true
  const concurrency = opts.concurrency ?? 4
  const postalCode = normalizeCp(opts.postalCode)
  const sellerIds = (opts.sellerIds || []).map((s) => s.trim()).filter(Boolean)
  const geoCoordinates = String(opts.geoCoordinates || '').trim() || null
  const shelfSeller = isCencosudShelfStore(store.id) ? sellerIds[0] || null : null

  // Coto Digital: Constructor.io (no VTEX). sellerIds[0] = código de sucursal (ej. 209).
  if (store.id === 'coto') {
    const { searchCotoProducts } = await import('./coto')
    return searchCotoProducts({
      query,
      storeCode: sellerIds[0] || null,
      limit,
      signal: opts.signal,
    })
  }

  // Átomo Online: PrestaShop / AmbJoliSearch (catálogo online único).
  if (store.id === 'atomo') {
    const { searchAtomoProducts } = await import('./atomo')
    return searchAtomoProducts({
      query,
      limit,
      signal: opts.signal,
    })
  }

  // BlowMax: Kodea eCommerce (HTML SSR → window.data.products).
  if (store.id === 'blowmax') {
    if (!isStoreVisible('blowmax')) return []
    const { searchBlowmaxProducts } = await import('./blowmax')
    return searchBlowmaxProducts({
      query,
      limit,
      signal: opts.signal,
    })
  }

  // Jumbo/Vea: seller de sucursal (sesión SW#). Chango: CP → regions.
  const regionHeaders = storeFetchHeaders({
    postalCode: store.id === 'changomas' ? postalCode || null : null,
    sellerId: shelfSeller,
    geoCoordinates: isCencosudShelfStore(store.id) ? geoCoordinates : null,
  })

  // EAN puro: el search por path suele devolver []. Usar fq=alternateIds_Ean.
  const eanOnly = /^\d{8,14}$/.test(query)
  const url = eanOnly
    ? `${store.proxyBase}/api/catalog_system/pub/products/search?fq=alternateIds_Ean:${encodeURIComponent(query)}&_from=${from}&_to=${to}`
    : `${store.proxyBase}/api/catalog_system/pub/products/search/${encodeURIComponent(query)}?_from=${from}&_to=${to}`
  const res = await fetch(url, {
    headers: regionHeaders,
    signal: opts.signal,
  })
  if (!res.ok) {
    throw new Error(`${store.nombre} respondió ${res.status}`)
  }

  let products = (await res.json()) as VtexSearchProduct[]
  if (!Array.isArray(products) || products.length === 0) return []
  products = rankByQuerySize(products, query)

  const pdpRegion = {
    postalCode: store.id === 'changomas' ? postalCode || null : null,
    sellerId: shelfSeller,
    geoCoordinates: isCencosudShelfStore(store.id) ? geoCoordinates : null,
  }

  /**
   * PDP HTML: Chango/Carrefour si enrichPdp (confirmar “Llevando N” en ficha).
   * Jumbo/Vea: precio de búsqueda + /_v/search-promotions (1 POST).
   */
  let pdpByLink = new Map<string, PdpPrices | null>()
  const shouldFetchPdp =
    enrichPdp && (store.id === 'changomas' || store.id === 'carrefour')
  if (shouldFetchPdp) {
    const unique = [...new Set(products.map((p) => p.linkText).filter(Boolean))] as string[]
    const results = await mapPool(unique, concurrency, async (linkText) => {
      if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      return [linkText, await fetchPdpPrices(store, linkText, opts.signal, pdpRegion)] as const
    })
    pdpByLink = new Map(results)
  }

  let normalized = products.map((p) =>
    normalizeProduct(store, p, p.linkText ? pdpByLink.get(p.linkText) || null : null),
  )

  // Jumbo/Vea: promo oficial batch (6x4, 2do al 50%, precio fijo…).
  if (isCencosudShelfStore(store.id)) {
    const sellerId = opts.promoSellerId || shelfSeller
    const skus = normalized.map((p) => p.sku).filter((s): s is string => Boolean(s))
    if (sellerId && skus.length) {
      const official = await fetchCencosudPromotions(store, sellerId, skus, opts.signal)
      if (official.size) {
        normalized = normalized.map((product) => {
          if (!product.sku) return product
          const promo = official.get(product.sku)
          return promo ? applyOfficialPromo(product, promo) : product
        })
      }
    }
  }

  // Carrefour: precio/stock real por seller de sucursal (1 POST batch).
  if (store.id === 'carrefour' && sellerIds.length > 0) {
    const skus = normalized.map((p) => p.sku).filter((s): s is string => Boolean(s))
    const prices = await batchSimulateSellerPrices(
      store,
      skus,
      sellerIds,
      { postalCode: postalCode || null },
      opts.signal,
    )
    normalized = normalized.map((product) => {
      if (!product.sku) return product
      const price = prices.get(product.sku)
      if (price == null) return { ...product, disponible: false }
      return applySellerUnitPrice(product, price)
    })
  }

  return normalized
}

type SimulationItem = {
  id?: string
  sellingPrice?: number | null
  price?: number | null
  availability?: string
}

function simulationUnitPrice(item: SimulationItem | undefined): number | null {
  if (!item) return null
  if (item.availability && item.availability !== 'available') return null
  const cents = item.sellingPrice ?? item.price ?? 0
  if (!(cents > 0)) return null
  return roundMoney(cents / 100)
}

/** Simula N SKUs en un POST por seller. */
async function batchSimulateSellerPrices(
  store: StoreConfig,
  skus: string[],
  sellers: string[],
  region: { postalCode?: string | null },
  signal?: AbortSignal,
): Promise<Map<string, number>> {
  const out = new Map<string, number>()
  const unique = [...new Set(skus.map((s) => String(s).trim()).filter(Boolean))]
  if (!unique.length || sellers.length === 0) return out

  const cp = normalizeCp(region.postalCode)
  let pending = unique.filter((sku) => !out.has(sku))

  for (const seller of sellers.slice(0, 6)) {
    if (!pending.length) break
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    try {
      const res = await fetch(`${store.proxyBase}/api/checkout/pub/orderForms/simulation`, {
        method: 'POST',
        headers: {
          ...storeFetchHeaders({ postalCode: cp || null }),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          items: pending.map((id) => ({ id, quantity: 1, seller })),
          country: 'ARG',
          ...(cp.length >= 4 ? { postalCode: cp } : {}),
        }),
        signal,
      })
      if (!res.ok) continue
      const data = (await res.json()) as { items?: SimulationItem[] }
      const byId = new Map<string, SimulationItem>()
      for (const item of data.items || []) {
        if (item?.id != null) byId.set(String(item.id), item)
      }
      const still: string[] = []
      for (let i = 0; i < pending.length; i++) {
        const sku = pending[i]
        const item = byId.get(sku) || data.items?.[i]
        const price = simulationUnitPrice(item)
        if (price != null) out.set(sku, price)
        else still.push(sku)
      }
      pending = still
    } catch {
      // siguiente seller
    }
  }
  return out
}

function applySellerUnitPrice(product: StoreProduct, unitPrice: number): StoreProduct {
  const parsed = product.promo ? parseProductPromo(product.promo.tipo) : null
  const factor = parsed?.factor ?? null
  const precioPromo =
    factor != null && factor > 0 && factor < 1 ? roundMoney(unitPrice * factor) : null

  return {
    ...product,
    precio_lista: unitPrice,
    precio_ui: unitPrice,
    precio_por_unidad_si_aplicas_promo: precioPromo ?? product.precio_por_unidad_si_aplicas_promo,
    precio_por_unidad_si_llevas_2:
      precioPromo != null &&
      (parsed?.minQty === 2 ||
        String(parsed?.tipo || '').startsWith('2da') ||
        parsed?.tipo === '2x1')
        ? precioPromo
        : product.precio_por_unidad_si_llevas_2,
    precio_ui_fuente:
      product.precio_ui_fuente === 'api-price' ? 'simulation-seller' : `${product.precio_ui_fuente}+sim`,
    disponible: true,
  }
}

export type StoreSearchResult = {
  id: StoreId
  items: StoreProduct[]
  error: string | null
}

export type SearchAllOptions = {
  query: string
  stores?: StoreId[]
  limit?: number
  enrichPdp?: boolean
  postalCode?: string | null
  /** Sellers por tienda (sucursal elegida). */
  sellersByStore?: Partial<Record<StoreId, string[]>>
  /** Geo "lat,lng" por tienda (Jumbo/Vea). */
  geoByStore?: Partial<Record<StoreId, string>>
  /** Seller por tienda Cencosud para /_v/search-promotions. */
  promoSellerByStore?: Partial<Record<StoreId, string>>
  /** @deprecated usar promoSellerByStore.jumbo */
  jumboPromoSellerId?: string | null
  /** CP efectivo por tienda (de la sucursal). */
  postalCodeByStore?: Partial<Record<StoreId, string>>
  /** Callback al terminar cada tienda (resultados progresivos). */
  onStoreResult?: (result: StoreSearchResult) => void
  signal?: AbortSignal
}

export async function searchAllStores(opts: SearchAllOptions): Promise<{
  items: StoreProduct[]
  errors: Array<{ store: StoreId; message: string }>
}> {
  const stores = (opts.stores ?? [...STORE_IDS]).filter(isStoreVisible)
  const results = await Promise.all(
    stores.map(async (id) => {
      let result: StoreSearchResult
      try {
        const items = await searchStoreProducts({
          store: id,
          query: opts.query,
          limit: opts.limit,
          enrichPdp: opts.enrichPdp,
          postalCode: opts.postalCodeByStore?.[id] || opts.postalCode,
          sellerIds: opts.sellersByStore?.[id] || null,
          geoCoordinates: opts.geoByStore?.[id] || null,
          promoSellerId:
            opts.promoSellerByStore?.[id] ||
            (id === 'jumbo' ? opts.jumboPromoSellerId : null) ||
            null,
          signal: opts.signal,
        })
        result = { id, items, error: null }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err
        result = {
          id,
          items: [],
          error: err instanceof Error ? err.message : 'Error desconocido',
        }
      }
      opts.onStoreResult?.(result)
      return result
    }),
  )

  const items = results.flatMap((r) => r.items)
  const errors = results
    .filter((r) => r.error)
    .map((r) => ({ store: r.id, message: r.error! }))

  // Más barato primero (precio con promo incluida); sin stock al final
  items.sort((a, b) => {
    if (a.disponible !== b.disponible) return a.disponible ? -1 : 1
    return (effectiveUnitPrice(a) ?? Infinity) - (effectiveUnitPrice(b) ?? Infinity)
  })

  return { items, errors }
}

/**
 * Precio comparable “con promo incluida”:
 * NxM / 2da al % → c/u de la promo; oferta fija → ya viene en precio_ui.
 */
export function effectiveUnitPrice(p: StoreProduct | undefined | null): number | null {
  if (!p || !p.disponible) return null
  const promo = p.precio_por_unidad_si_aplicas_promo
  if (promo != null && !Number.isNaN(promo) && promo > 0) return promo
  const v = p.precio_ui ?? p.precio_lista
  return v != null && !Number.isNaN(v) && v > 0 ? v : null
}

function roundMoneyPublic(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * Total a pagar por `qty` unidades según el tipo de promo:
 * - Oferta fija (minQty ≤ 1): siempre precio de oferta.
 * - NxM / 2da al %: grupos completos a precio promo c/u; resto a góndola.
 * - Sin promo: góndola × qty.
 */
export function lineTotalForProductQty(
  p: StoreProduct | undefined | null,
  qty: number,
): number | null {
  if (!p || !p.disponible) return null
  const q = Math.max(0, Math.floor(qty))
  if (q <= 0) return 0

  const shelf = p.precio_ui
  const promoUnit = p.precio_por_unidad_si_aplicas_promo
  const minQty = p.promo?.minQty ?? null

  // Oferta fija / sin umbral de cantidad
  if (minQty == null || minQty <= 1) {
    const unit = shelf ?? promoUnit ?? p.precio_lista
    return unit != null && unit > 0 ? roundMoneyPublic(unit * q) : null
  }

  // Promo por cantidad (2da al %, 3x2, 6x4…)
  if (shelf == null || shelf <= 0) {
    const unit = promoUnit ?? p.precio_lista
    return unit != null && unit > 0 ? roundMoneyPublic(unit * q) : null
  }
  if (promoUnit == null || promoUnit <= 0) {
    return roundMoneyPublic(shelf * q)
  }

  const groups = Math.floor(q / minQty)
  const rem = q % minQty
  return roundMoneyPublic(groups * minQty * promoUnit + rem * shelf)
}

export function formatArs(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—'
  const hasCents = Math.abs(value - Math.round(value)) > 0.001
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  }).format(value)
}
