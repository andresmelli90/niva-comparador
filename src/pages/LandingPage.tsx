import { Link } from 'react-router-dom'
import { APP_NAME, APP_TAGLINE, BRAND_FAMILY_MARK } from '../lib/brand'
import { btnGhostOnDark, btnPrimary } from '../lib/ui'

export function LandingPage() {
  return (
    <div className="min-h-dvh bg-paper text-ink">
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-5 py-4 sm:px-8">
        <p className="font-display text-xl font-bold tracking-tight text-cream sm:text-2xl">{APP_NAME}</p>
        <Link to="/app" className={btnPrimary()}>
          Abrir comparador
        </Link>
      </header>

      <section className="relative isolate min-h-dvh overflow-hidden pt-20 sm:pt-24">
        <div className="landing-hero-bg absolute inset-0 -z-10" aria-hidden />
        <div className="landing-hero-copy mx-auto flex min-h-[calc(100dvh-5rem)] max-w-6xl flex-col justify-center px-5 py-14 sm:px-8">
          <p className="font-display text-4xl font-bold tracking-tight text-cream sm:text-6xl lg:text-7xl">
            {APP_NAME}
          </p>
          <h1 className="mt-4 max-w-2xl text-2xl font-semibold tracking-tight text-cream sm:text-3xl lg:text-4xl">
            Compará precios reales, con promo incluida.
          </h1>
          <p className="mt-3 max-w-xl text-base text-cream/80 sm:text-lg">
            {APP_TAGLINE}. Compará Jumbo, Chango Más, Vea, Coto, Carrefour y Átomo: lista vs. efectivo (2x1, 3x2, 2da al
            50%) y exportá a CSV — con la experiencia clara de {BRAND_FAMILY_MARK}.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/app" className={btnPrimary('min-w-[10.5rem] px-5 py-3 text-base')}>
              Empezar a comparar
            </Link>
            <a href="#como" className={btnGhostOnDark('min-w-[10.5rem] px-5 py-3 text-base')}>
              Cómo funciona
            </a>
          </div>
        </div>
      </section>

      <section id="como" className="mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-24">
        <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Precio de góndola, no solo el de lista
        </h2>
        <ul className="mt-10 grid gap-8 sm:grid-cols-3">
          {[
            {
              title: 'Buscá el producto',
              body: 'Escribí marca o nombre. Traemos resultados de Jumbo, Chango Más, Vea, Coto, Carrefour y Átomo con SKU, EAN y link.',
            },
            {
              title: 'Vemos la promo del producto',
              body: '2x1, 3x2, 4x2, 2da al 50%… sin mezclar promos bancarias ni Cencopay.',
            },
            {
              title: 'Matching entre tiendas',
              body: 'Cruzamos por EAN (o nombre) y marcamos dónde está más barato. Exportá el cruce a CSV.',
            },
          ].map((item) => (
            <li key={item.title} className="landing-reveal border-t border-line pt-5">
              <h3 className="text-lg font-bold tracking-tight">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted sm:text-base">{item.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="relative overflow-hidden border-t border-line">
        <div className="landing-cta-bg absolute inset-0" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20">
          <p className="font-display text-3xl font-bold tracking-tight text-cream sm:text-5xl">
            Probá con “aquarius pomelo”.
          </p>
          <p className="mt-4 max-w-lg text-cream/80 sm:text-lg">
            Vas a ver $4.300 de lista y $3.225 de UI cuando aplica 2da al 50%.
          </p>
          <Link to="/app?q=aquarius%20pomelo" className={btnPrimary('mt-8 px-5 py-3 text-base')}>
            Buscar ahora
          </Link>
        </div>
      </section>

      <footer className="border-t border-line px-5 py-8 text-center text-sm text-muted sm:px-8">
        {APP_NAME} · parte de {BRAND_FAMILY_MARK}
      </footer>
    </div>
  )
}
