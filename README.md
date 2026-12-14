# NivaComparador

Comparador de precios (MVP) con el stack de Niva: Vite + React 19 + TypeScript + Tailwind v4.

Integra **Jumbo** y **Chango Más** (VTEX): **código postal** para precios por zona, matching por **EAN** (fallback nombre), promos de producto y **export CSV**.

## Desarrollo

```bash
npm install
npm run dev
```

Abrí `/app` o `/app?q=aquarius%20pomelo`.

Las llamadas van por proxy:

- Dev/Prod: `/vtex/jumbo` → jumbo.com.ar · `/vtex/changomas` → masonline.com.ar (Chango Más)

## Scripts

- `npm run dev` — servidor local
- `npm run build` — build de producción
- `npm run lint` — oxlint
