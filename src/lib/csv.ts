import type { MatchedRow } from './match'
import { STORES, effectiveUnitPrice, type StoreProduct } from './vtex'

function escapeCell(value: string | number | null | undefined): string {
  const raw = value == null ? '' : String(value)
  if (/[",\n\r]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`
  }
  return raw
}

/** CSV plano por producto/tienda (legacy). */
export function productsToCsv(items: StoreProduct[]): string {
  const headers = [
    'nombre',
    'marca',
    'sku',
    'ean',
    'tienda',
    'precio_lista',
    'promo',
    'precio_ui',
    'precio_por_unidad_si_llevas_2',
    'precio_ui_fuente',
    'disponible',
    'link',
  ]

  const lines = items.map((p) =>
    [
      p.nombre,
      p.marca,
      p.sku,
      p.ean,
      p.tienda,
      p.precio_lista,
      p.promo?.tipo ?? '',
      p.precio_ui,
      p.precio_por_unidad_si_llevas_2,
      p.precio_ui_fuente,
      p.disponible ? 'si' : 'no',
      p.link,
    ]
      .map(escapeCell)
      .join(','),
  )

  return `\uFEFF${[headers.join(','), ...lines].join('\n')}`
}

/** CSV de comparación (una fila = un match entre tiendas). */
export function matchedRowsToCsv(rows: MatchedRow[]): string {
  const headers = [
    'match',
    'ean',
    'nombre',
    'marca',
    'jumbo_lista',
    'jumbo_efectivo',
    'jumbo_promo',
    'jumbo_link',
    'changomas_lista',
    'changomas_efectivo',
    'changomas_promo',
    'changomas_link',
    'vea_lista',
    'vea_efectivo',
    'vea_promo',
    'vea_link',
    'coto_lista',
    'coto_efectivo',
    'coto_promo',
    'coto_link',
    'carrefour_lista',
    'carrefour_efectivo',
    'carrefour_promo',
    'carrefour_link',
    'mejor_tienda',
    'mejor_precio',
    'ahorro',
  ]

  const lines = rows.map((r) => {
    const j = r.byStore.jumbo
    const c = r.byStore.changomas
    const v = r.byStore.vea
    const o = r.byStore.coto
    const f = r.byStore.carrefour
    return [
      r.kind,
      r.ean,
      r.nombre,
      r.marca,
      j?.precio_lista ?? '',
      effectiveUnitPrice(j) ?? '',
      j?.promo?.tipo ?? '',
      j?.link ?? '',
      c?.precio_lista ?? '',
      effectiveUnitPrice(c) ?? '',
      c?.promo?.tipo ?? '',
      c?.link ?? '',
      v?.precio_lista ?? '',
      effectiveUnitPrice(v) ?? '',
      v?.promo?.tipo ?? '',
      v?.link ?? '',
      o?.precio_lista ?? '',
      effectiveUnitPrice(o) ?? '',
      o?.promo?.tipo ?? '',
      o?.link ?? '',
      f?.precio_lista ?? '',
      effectiveUnitPrice(f) ?? '',
      f?.promo?.tipo ?? '',
      f?.link ?? '',
      r.mejorTienda ? STORES[r.mejorTienda].nombre : '',
      r.mejorPrecio ?? '',
      r.ahorro ?? '',
    ]
      .map(escapeCell)
      .join(',')
  })

  return `\uFEFF${[headers.join(','), ...lines].join('\n')}`
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
