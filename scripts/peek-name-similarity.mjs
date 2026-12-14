function normalizeNameKey(nombre, marca = '') {
  const raw = `${marca} ${nombre}`.toLowerCase().normalize('NFD')
  const noAccents = raw.replace(/\p{M}/gu, '')
  return noAccents
    .replace(/\b(saborizada|agua|bebida|gaseosa)\b/g, ' ')
    .replace(/\b(\d+[.,]?\d*)\s*(lts?|litros?|ml|cc|kg|g|gr)\b/g, ' $1$2 ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokens(s) {
  return new Set(normalizeNameKey(s).split(' ').filter((t) => t.length > 1))
}

function jaccard(a, b) {
  const A = tokens(a)
  const B = tokens(b)
  let inter = 0
  for (const t of A) if (B.has(t)) inter++
  const union = A.size + B.size - inter
  return union ? inter / union : 0
}

function sizeToken(nombre) {
  const m = normalizeNameKey(nombre).match(/\b(\d+[.,]?\d*)(lts?|ml|cc)\b/)
  return m ? m[0].replace(',', '.') : null
}

const pairs = [
  ['Coca-cola Zero 354 Ml', 'Gaseosa Coca Cola Zero 354ml'],
  [
    'Gaseosa Coca Cola 1.75 Lt  Coca Cola Zero 1.75l',
    'Combo Dúo Gaseosa Coca Cola Original 1.75 L Y Coca Cola Zero 1.75 L',
  ],
  ['Coca-cola Zero 2,5 Lt', 'Gaseosa Coca Cola Zero 2.5 L'],
  ['Gaseosa Zero Sabor Cola 600 Ml Coca Cola', 'Gaseosa Coca Cola Zero 600 Ml'],
]

for (const [a, b] of pairs) {
  console.log({
    a,
    b,
    jaccard: jaccard(a, b).toFixed(2),
    sizeA: sizeToken(a),
    sizeB: sizeToken(b),
    comboMismatch: /combo|duo|d[uú]o/i.test(a) !== /combo|duo|d[uú]o/i.test(b),
  })
}
