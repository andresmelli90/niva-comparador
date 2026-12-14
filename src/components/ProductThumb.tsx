import { useState } from 'react'
import { cn } from '../lib/cn'
import { productThumbUrl } from '../lib/vtex'

export function ProductThumb({
  src,
  alt,
  size = 'md',
  className,
}: {
  src?: string | null
  alt: string
  size?: 'sm' | 'md'
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const url = productThumbUrl(src, size === 'sm' ? 64 : 96)
  const box = size === 'sm' ? 'size-12' : 'size-14 sm:size-16'

  if (!url || failed) {
    return (
      <div
        className={cn(
          box,
          'shrink-0 rounded-xl border border-line bg-cream/80',
          className,
        )}
        aria-hidden
      />
    )
  }

  return (
    <img
      src={url}
      alt={alt}
      width={size === 'sm' ? 48 : 64}
      height={size === 'sm' ? 48 : 64}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={cn(
        box,
        'shrink-0 rounded-xl border border-line bg-white object-contain p-1',
        className,
      )}
    />
  )
}
