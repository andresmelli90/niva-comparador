import { ChevronDown, Search } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { fieldInput, fieldLabel } from '../lib/ui'
import { sucursalSearchText, type Sucursal } from '../lib/stores'

type Props = {
  label: string
  stores: Sucursal[]
  value: string
  onChange: (id: string) => void
  disabled?: boolean
  loading?: boolean
  emptyHint?: string
}

export function SucursalCombobox({
  label,
  stores,
  value,
  onChange,
  disabled,
  loading,
  emptyHint = 'Sin sucursales',
}: Props) {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const selected = stores.find((s) => s.id === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return stores
    return stores.filter((s) => sucursalSearchText(s).includes(q))
  }, [stores, query])

  useEffect(() => {
    if (!open) setQuery('')
  }, [open])

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const display = selected
    ? `${selected.nombre}${selected.city ? ` · ${selected.city}` : ''}`
    : loading
      ? 'Cargando…'
      : stores.length
        ? 'Elegí sucursal…'
        : emptyHint

  return (
    <div ref={rootRef} className="relative">
      <label className={fieldLabel()}>{label}</label>
      <button
        type="button"
        className={fieldInput(
          `flex items-center justify-between gap-2 text-left ${disabled ? 'opacity-60' : ''}`,
        )}
        disabled={disabled || loading || stores.length === 0}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        <span className={`min-w-0 flex-1 truncate ${selected ? 'text-ink' : 'text-muted'}`}>
          {display}
        </span>
        <ChevronDown className={`size-4 shrink-0 text-muted transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open ? (
        <div
          id={listId}
          className="absolute z-40 mt-1 max-h-64 w-full overflow-hidden rounded-xl border border-line bg-white shadow-panel"
        >
          <div className="border-b border-line p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                autoFocus
                className={fieldInput('h-9 pl-8 text-xs')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar por nombre, ciudad o CP…"
              />
            </div>
          </div>
          <ul className="max-h-48 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <li className="px-3 py-2 text-xs text-muted">Sin coincidencias</li>
            ) : (
              filtered.map((s) => {
                const active = s.id === value
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={`flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm hover:bg-cream ${
                        active ? 'bg-brand-soft/60 font-semibold text-brand-dark' : 'text-ink'
                      }`}
                      onClick={() => {
                        onChange(s.id)
                        setOpen(false)
                      }}
                    >
                      <span className="leading-snug">{s.nombre}</span>
                      <span className="text-[11px] font-normal text-muted">
                        {[s.city, s.address, s.postalCode ? `CP ${s.postalCode}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </button>
                  </li>
                )
              })
            )}
          </ul>
          <p className="border-t border-line px-3 py-1.5 text-[11px] text-muted">
            {filtered.length} de {stores.length}
          </p>
        </div>
      ) : null}
    </div>
  )
}
