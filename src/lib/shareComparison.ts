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
  const carrefour = (sp.get('carrefour') || '').trim()
  const atomo = (sp.get('atomo') || '').trim()
  const blowmax = (sp.get('blowmax') || '').trim()
  if (jumbo) sucursales.jumbo = jumbo
  if (changomas) sucursales.changomas = changomas
  if (vea) sucursales.vea = vea
  if (coto) sucursales.coto = coto
  if (carrefour) sucursales.carrefour = carrefour
  if (atomo) sucursales.atomo = atomo
  if (blowmax) sucursales.blowmax = blowmax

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
  if (state.sucursales.carrefour) sp.set('carrefour', state.sucursales.carrefour)
  if (state.sucursales.atomo) sp.set('atomo', state.sucursales.atomo)
  if (state.sucursales.blowmax) sp.set('blowmax', state.sucursales.blowmax)

  if (state.limit && state.limit !== 12) sp.set('limit', String(state.limit))

  return sp
}

export function comparisonShareHref(state: ComparisonShareState, origin = window.location.origin): string {
  const sp = buildComparisonSearchParams(state)
  const qs = sp.toString()
  return qs ? `${origin}/app?${qs}` : `${origin}/app`
}

export type ShareLinkResult = 'shared' | 'copied' | 'prompted' | 'cancelled'

/**
 * Preferí el sheet nativo (WhatsApp, etc.) en móvil; si no hay, copiá al portapapeles.
 */
export async function shareOrCopyLink(opts: {
  href: string
  title: string
  text?: string
}): Promise<ShareLinkResult> {
  const { href, title, text } = opts

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const full: ShareData = { title, url: href, ...(text ? { text } : {}) }
      const basic: ShareData = { title, url: href }
      const payload =
        typeof navigator.canShare !== 'function'
          ? full
          : navigator.canShare(full)
            ? full
            : navigator.canShare(basic)
              ? basic
              : null
      if (payload) {
        await navigator.share(payload)
        return 'shared'
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled'
      // cae a clipboard
    }
  }

  try {
    await navigator.clipboard.writeText(href)
    return 'copied'
  } catch {
    window.prompt('Copiá el link:', href)
    return 'prompted'
  }
}
