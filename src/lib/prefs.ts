import { STORE_IDS, type StoreId } from './vtex'

export const CP_STORAGE_KEY = 'niva-comparador-cp'
export const SUCURSAL_STORAGE_KEY = 'niva-comparador-sucursales'
export const STORES_ENABLED_KEY = 'niva-comparador-stores-enabled'
export const FILTERS_OPEN_KEY = 'niva-comparador-filters-open'

export type StoredSucursalIds = {
  jumbo: string
  changomas: string
  vea: string
  coto: string
  carrefour: string
  atomo: string
  blowmax: string
}

export function readStoredCp(): string {
  try {
    return localStorage.getItem(CP_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function writeStoredCp(cp: string) {
  try {
    localStorage.setItem(CP_STORAGE_KEY, cp)
  } catch {
    /* ignore */
  }
}

export function readStoredSucursalIds(): StoredSucursalIds {
  try {
    const raw = localStorage.getItem(SUCURSAL_STORAGE_KEY)
    if (!raw) {
      return { jumbo: '', changomas: '', vea: '', coto: '', carrefour: '', atomo: '', blowmax: '' }
    }
    const parsed = JSON.parse(raw) as Partial<StoredSucursalIds>
    return {
      jumbo: parsed.jumbo || '',
      changomas: parsed.changomas || '',
      vea: parsed.vea || '',
      coto: parsed.coto || '',
      carrefour: parsed.carrefour || '',
      atomo: parsed.atomo || '',
      blowmax: parsed.blowmax || '',
    }
  } catch {
    return { jumbo: '', changomas: '', vea: '', coto: '', carrefour: '', atomo: '', blowmax: '' }
  }
}

export function writeStoredSucursalIds(ids: StoredSucursalIds) {
  try {
    localStorage.setItem(SUCURSAL_STORAGE_KEY, JSON.stringify(ids))
  } catch {
    /* ignore */
  }
}

export function readEnabledStores(): StoreId[] {
  try {
    const raw = localStorage.getItem(STORES_ENABLED_KEY)
    if (!raw) return [...STORE_IDS]
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return [...STORE_IDS]
    const selected = STORE_IDS.filter((id) => parsed.includes(id))
    return selected.length > 0 ? selected : [...STORE_IDS]
  } catch {
    return [...STORE_IDS]
  }
}

export function persistEnabledStores(stores: StoreId[]) {
  try {
    localStorage.setItem(STORES_ENABLED_KEY, JSON.stringify(stores))
  } catch {
    /* ignore */
  }
}

/** Preferencia UI: panel de filtros en Comparar. Default cerrado en mobile. */
export function readFiltersOpen(): boolean {
  try {
    const raw = localStorage.getItem(FILTERS_OPEN_KEY)
    if (raw == null) {
      if (typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches) {
        return false
      }
      return true
    }
    return raw === '1' || raw === 'true'
  } catch {
    return true
  }
}

export function writeFiltersOpen(open: boolean) {
  try {
    localStorage.setItem(FILTERS_OPEN_KEY, open ? '1' : '0')
  } catch {
    /* ignore */
  }
}
