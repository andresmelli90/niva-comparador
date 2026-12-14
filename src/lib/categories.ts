import type { StoreId } from './vtex'

/** Categorías unificadas Niva (filtro de la app). */
export type NivaCategoryId =
  | 'almacen'
  | 'bebidas'
  | 'lacteos'
  | 'frutas_verduras'
  | 'carnes'
  | 'quesos_fiambres'
  | 'congelados'
  | 'panaderia'
  | 'limpieza'
  | 'perfumeria'
  | 'bebe'
  | 'mascotas'
  | 'hogar'
  | 'otros'

export type NivaCategory = {
  id: NivaCategoryId
  nombre: string
}

export const NIVA_CATEGORIES: NivaCategory[] = [
  { id: 'almacen', nombre: 'Almacén' },
  { id: 'bebidas', nombre: 'Bebidas' },
  { id: 'lacteos', nombre: 'Lácteos' },
  { id: 'frutas_verduras', nombre: 'Frutas y verduras' },
  { id: 'carnes', nombre: 'Carnes y pescados' },
  { id: 'quesos_fiambres', nombre: 'Quesos y fiambres' },
  { id: 'congelados', nombre: 'Congelados' },
  { id: 'panaderia', nombre: 'Panadería' },
  { id: 'limpieza', nombre: 'Limpieza' },
  { id: 'perfumeria', nombre: 'Perfumería' },
  { id: 'bebe', nombre: 'Bebé' },
  { id: 'mascotas', nombre: 'Mascotas' },
  { id: 'hogar', nombre: 'Hogar y electro' },
  { id: 'otros', nombre: 'Otros' },
]

export const NIVA_CATEGORY_IDS: NivaCategoryId[] = NIVA_CATEGORIES.map((c) => c.id)

export function nivaCategoryName(id: NivaCategoryId | null | undefined): string {
  if (!id) return 'Sin categoría'
  return NIVA_CATEGORIES.find((c) => c.id === id)?.nombre ?? id
}

/** Jumbo / Vea (misma taxonomía Cencosud). */
const VTEX_CENCOSUD_ID: Record<string, NivaCategoryId> = {
  '1': 'almacen',
  '2': 'bebidas',
  '3': 'frutas_verduras',
  '4': 'carnes',
  '5': 'carnes',
  '6': 'quesos_fiambres',
  '7': 'lacteos',
  '8': 'congelados',
  '9': 'panaderia',
  '10': 'carnes', // rotisería
  '11': 'perfumeria',
  '13': 'limpieza',
  '14': 'mascotas',
  '15': 'hogar',
  '16': 'hogar',
  '271': 'panaderia',
  '457': 'bebe',
  '463': 'lacteos', // pastas frescas
}

/** Chango Más / Masonline. */
const VTEX_CHANGO_ID: Record<string, NivaCategoryId> = {
  '1000038': 'almacen',
  '1000045': 'almacen', // desayunos
  '1000041': 'bebidas',
  '1000049': 'lacteos', // frescos (aprox.)
  '1000050': 'frutas_verduras',
  '1000042': 'carnes',
  '1000043': 'congelados',
  '1000036': 'panaderia',
  '1000034': 'limpieza',
  '1000037': 'perfumeria',
  '1000040': 'bebe',
  '1000035': 'mascotas',
  '1000032': 'hogar',
  '1000046': 'hogar',
  '1000047': 'perfumeria', // farmacia → cercana a perfumería
}

/**
 * Coto Digital (Constructor group_id).
 * Preferimos IDs de nivel medio/útil; “Frescos” solo no alcanza.
 */
const COTO_GROUP_ID: Record<string, NivaCategoryId> = {
  catv00001254: 'almacen',
  catv00001256: 'bebidas',
  catv00001301: 'bebidas', // sin alcohol
  catv00001300: 'bebidas', // con alcohol
  catv00001295: 'lacteos',
  catv00003285: 'frutas_verduras',
  catv00001460: 'carnes',
  catv00001292: 'carnes',
  catv00001258: 'limpieza',
  catv00001257: 'perfumeria',
  catv00001260: 'hogar',
  catv00006878: 'mascotas',
  catv00003530: 'panaderia',
  catv00003540: 'panaderia',
  // Congelados / fiambres si aparecen como grupo raíz/medio
  catv00001293: 'congelados',
  catv00001294: 'quesos_fiambres',
}

/** Fallback por nombre de categoría (normalizado). */
const NAME_HINTS: Array<{ re: RegExp; id: NivaCategoryId }> = [
  { re: /\bbebid/, id: 'bebidas' },
  { re: /\bgaseosa|\bcerveza|\bvino|\bagua\b|\bjugo/, id: 'bebidas' },
  { re: /\bl[aá]cteo|\bleche|\byogur|\bmanteca|\bcrema\b/, id: 'lacteos' },
  { re: /\bfruta|\bverdura/, id: 'frutas_verduras' },
  { re: /\bcarne|\bpescad|\bmarisco|\bpollo|\bcarnicer/, id: 'carnes' },
  { re: /\bqueso|\bfiambre|\bembutid/, id: 'quesos_fiambres' },
  { re: /\bcongelad|\bhelado/, id: 'congelados' },
  { re: /\bpanader|\bpasteler|\bpanific/, id: 'panaderia' },
  { re: /\blimpiez|\bdeterg|\blavandin|\bpapel higi/, id: 'limpieza' },
  { re: /\bperfumer|\bbelleza|\bshampoo|\bjab[oó]n/, id: 'perfumeria' },
  { re: /\bbeb[eé]|\bpa[nñ]al/, id: 'bebe' },
  { re: /\bmascota|\bperro|\bgato/, id: 'mascotas' },
  { re: /\bhogar|\belectro|\btextil|\bbazar/, id: 'hogar' },
  { re: /\balmac[eé]n|\bdesayun|\bmerienda/, id: 'almacen' },
]

function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

function fromName(name: string): NivaCategoryId | null {
  const n = normName(name)
  if (!n) return null
  for (const h of NAME_HINTS) {
    if (h.re.test(n)) return h.id
  }
  return null
}

function idsFromVtexPath(categoriesIds: string[] | undefined): string[] {
  const out: string[] = []
  for (const raw of categoriesIds || []) {
    const parts = String(raw)
      .split('/')
      .map((p) => p.trim())
      .filter(Boolean)
    // hoja → raíz
    for (let i = parts.length - 1; i >= 0; i--) out.push(parts[i]!)
  }
  return out
}

function namesFromVtexPaths(categories: string[] | undefined): string[] {
  const out: string[] = []
  for (const raw of categories || []) {
    const parts = String(raw)
      .split('/')
      .map((p) => p.trim())
      .filter(Boolean)
    for (let i = parts.length - 1; i >= 0; i--) out.push(parts[i]!)
  }
  return out
}

export type ResolveCategoryInput = {
  storeId: StoreId
  /** VTEX categoryId hoja. */
  categoryId?: string | null
  /** VTEX categoriesIds paths. */
  categoriesIds?: string[] | null
  /** VTEX categories name paths. */
  categories?: string[] | null
  /** Coto group_id list. */
  cotoGroupIds?: string[] | null
  /** Coto display names. */
  cotoGroupNames?: string[] | null
}

/**
 * Resuelve categoría Niva. Orden: IDs específicos → nombres → otros.
 */
export function resolveNivaCategory(input: ResolveCategoryInput): NivaCategoryId {
  if (input.storeId === 'coto') {
    for (const id of input.cotoGroupIds || []) {
      const hit = COTO_GROUP_ID[id]
      if (hit) return hit
    }
    for (const name of input.cotoGroupNames || []) {
      const hit = fromName(name)
      if (hit) return hit
    }
    return 'otros'
  }

  const idMap = input.storeId === 'changomas' ? VTEX_CHANGO_ID : VTEX_CENCOSUD_ID
  const idCandidates = [
    ...(input.categoryId ? [String(input.categoryId)] : []),
    ...idsFromVtexPath(input.categoriesIds || undefined),
  ]
  for (const id of idCandidates) {
    const hit = idMap[id]
    if (hit) return hit
  }

  for (const name of namesFromVtexPaths(input.categories || undefined)) {
    const hit = fromName(name)
    if (hit) return hit
  }

  return 'otros'
}
