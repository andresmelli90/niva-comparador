const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const seller = 'jumboargentinav171sarmientoyalen'
const geo = '-32.939359,-68.834796'
const regionId = Buffer.from(`SW#${seller}`, 'utf8').toString('base64')

const sess = await fetch('https://www.vea.com.ar/api/sessions?sc=34', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': UA,
  },
  body: JSON.stringify({
    public: {
      buyselectMethod: { value: 'recogida' },
      regionId: { value: regionId },
      selectedSeller: { value: seller },
      geoCoordinates: { value: geo },
    },
  }),
})
const cookies =
  typeof sess.headers.getSetCookie === 'function'
    ? sess.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; ')
    : ''
console.log('sess', sess.status, (await sess.text()).slice(0, 180))

for (const link of ['saborizada-aquarius-pomelo-1-5lt', 'coca-cola-zero-354-ml']) {
  const pdp = await fetch(`https://www.vea.com.ar/${link}/p`, {
    headers: { Accept: 'text/html', 'User-Agent': UA, Cookie: cookies },
  })
  const html = await pdp.text()
  const m = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  console.log(link, m?.[1])
}

const pub = await fetch('https://www.vea.com.ar/coca-cola-zero-354-ml/p', {
  headers: { Accept: 'text/html', 'User-Agent': UA },
})
const ph = await pub.text()
console.log('public zero', ph.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)?.[1])
