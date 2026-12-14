import { STORE_IDS, type StoreId } from './vtex'
import type { StoredSucursalIds } from './prefs'

export type ComparisonShareState = {
  q: string
  cp: string
  stores: StoreId[]
  sucursales: StoredSucursalIds
  limit?: number
}

/** Lee estado compartible desde la URL (params faltantes → null / vacío). */
export function parseComparisonSearchParams(sp: URLSearchParams): {
  q: string
  cp: string
  stores: StoreId[] | null
  sucursales: Partial<StoredSucursalIds>
  limit: number | null
} {
  const q = (sp.get('q') || '').trim()
  const cp = (sp.get('cp') || '').replace(/\D/g, '').slice(0, 8)

  const storesRaw = (sp.get('stores') || '').trim()
  let stores: StoreId[] | null = null
  if (storesRaw) {
    const selected = STORE_IDS.filter((id) =>
      storesRaw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .includes(id),
    )
    if (selected.length) stores = selected
  }

  const sucursales: Partial<StoredSucursalIds> = {}
  const jumbo = (sp.get('jumbo') || '').trim()
  const changomas = (sp.get('changomas') || '').trim()
  const vea = (sp.get('vea') || '').trim()
  const coto = (sp.get('coto') || '').trim()
  if (jumbo) sucursales.jumbo = jumbo
  if (changomas) sucursales.changomas = changomas
  if (vea) sucursales.vea = vea
  if (coto) sucursales.coto = coto

  const limitN = Number(sp.get('limit') || '')
  const limit = Number.isFinite(limitN) && limitN > 0 ? Math.min(Math.round(limitN), 50) : null

  return { q, cp, stores, sucursales, limit }
}

/** Arma query params para un link de comparación reproducible. */
export function buildComparisonSearchParams(state: ComparisonShareState): URLSearchParams {
  const sp = new URLSearchParams()
  const q = state.q.trim()
  if (q) sp.set('q', q)

  const cp = state.cp.replace(/\D/g, '').slice(0, 8)
  if (cp) sp.set('cp', cp)

  // Siempre incluir supers: el receptor no debe heredar su localStorage.
  if (state.stores.length > 0) {
    sp.set('stores', state.stores.join(','))
  }

  if (state.sucursales.jumbo) sp.set('jumbo', state.sucursales.jumbo)
  if (state.sucursales.changomas) sp.set('changomas', state.sucursales.changomas)
  if (state.sucursales.vea) sp.set('vea', state.sucursales.vea)
  if (state.sucursales.coto) sp.set('coto', state.sucursales.coto)

  if (state.limit && state.limit !== 12) sp.set('limit', String(state.limit))

  return sp
}

export function comparisonShareHref(state: ComparisonShareState, origin = window.location.origin): string {
  const sp = buildComparisonSearchParams(state)
  const qs = sp.toString()
  return qs ? `${origin}/app?${qs}` : `${origin}/app`
}
