import type { StoreProduct } from './vtex'

/** Tiempo que se reusan resultados para la misma búsqueda + sucursales. */
export const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000

export type SearchCacheKeyInput = {
  query: string
  limit: number
  enrichPdp: boolean
  /** Tiendas activas en la búsqueda (ordenadas). */
  stores?: string[] | null
  jumboSeller?: string | null
  changoSellers?: string[] | null
  veaSeller?: string | null
  cotoStore?: string | null
  carrefourSeller?: string | null
  atomoStore?: string | null
  blowmaxStore?: string | null
  jumboGeo?: string | null
  veaGeo?: string | null
}

export type SearchCacheEntry = {
  items: StoreProduct[]
  errorMessages: string[]
  savedAt: number
}

const memory = new Map<string, SearchCacheEntry>()
const MAX_ENTRIES = 40

function norm(s: string | null | undefined): string {
  return String(s || '')
    .trim()
    .toLowerCase()
}

export function buildSearchCacheKey(input: SearchCacheKeyInput): string {
  const chango = [...(input.changoSellers || [])].map(norm).filter(Boolean).sort().join(',')
  const stores = [...(input.stores || [])].map(norm).filter(Boolean).sort().join(',')
  return [
    norm(input.query),
    `l${input.limit}`,
    input.enrichPdp ? 'pdp1' : 'pdp0',
    `s:${stores}`,
    `j:${norm(input.jumboSeller)}`,
    `jg:${norm(input.jumboGeo)}`,
    `c:${chango}`,
    `v:${norm(input.veaSeller)}`,
    `vg:${norm(input.veaGeo)}`,
    `o:${norm(input.cotoStore)}`,
    `cf:${norm(input.carrefourSeller)}`,
    `a:${norm(input.atomoStore)}`,
    `b:${norm(input.blowmaxStore)}`,
  ].join('|')
}

function prune() {
  if (memory.size <= MAX_ENTRIES) return
  const ordered = [...memory.entries()].sort((a, b) => a[1].savedAt - b[1].savedAt)
  const drop = ordered.length - MAX_ENTRIES
  for (let i = 0; i < drop; i++) memory.delete(ordered[i]![0])
}

export function getSearchCache(key: string, now = Date.now()): SearchCacheEntry | null {
  const hit = memory.get(key)
  if (!hit) return null
  if (now - hit.savedAt > SEARCH_CACHE_TTL_MS) {
    memory.delete(key)
    return null
  }
  return hit
}

export function setSearchCache(key: string, entry: Omit<SearchCacheEntry, 'savedAt'>, now = Date.now()) {
  memory.set(key, { ...entry, savedAt: now })
  prune()
}

export function invalidateSearchCache(key?: string) {
  if (key) memory.delete(key)
  else memory.clear()
}

export function cacheAgeLabel(savedAt: number, now = Date.now()): string {
  const mins = Math.max(0, Math.floor((now - savedAt) / 60_000))
  if (mins <= 0) return 'hace instantes'
  if (mins === 1) return 'hace 1 min'
  return `hace ${mins} min`
}
