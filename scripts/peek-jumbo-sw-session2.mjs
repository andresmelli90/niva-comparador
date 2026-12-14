const SELLER = 'jumboargentinaj5222mendoza'
const regionId = Buffer.from(`SW#${SELLER}`, 'utf8').toString('base64')
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

function parseCookies(res) {
  const list =
    typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
  return list.map((c) => c.split(';')[0]).filter(Boolean).join('; ')
}

async function trySession(sc, withBootstrap) {
  let cookie = ''
  if (withBootstrap) {
    const boot = await fetch('https://www.jumbo.com.ar/api/sessions?items=*', {
      headers: { Accept: 'application/json', 'User-Agent': UA },
    })
    cookie = parseCookies(boot)
  }

  const body = {
    public: {
      buyselectMethod: { value: 'recogida' },
      regionId: { value: regionId },
      selectedSeller: { value: SELLER },
      geoCoordinates: { value: '-32.9265,-68.8445' },
    },
  }

  const sess = await fetch(`https://www.jumbo.com.ar/api/sessions?sc=${sc}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': UA,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
  })
  const newCookie = parseCookies(sess) || cookie
  const text = await sess.text()
  let segment = null
  try {
    const sj = JSON.parse(text)
    const raw = String(sj.segmentToken || '').split('.')[0]
    // base64url
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((raw.length + 3) % 4)
    segment = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'))
  } catch {
    /* ignore */
  }

  const pdp = await fetch('https://www.jumbo.com.ar/saborizada-aquarius-pomelo-1-5lt/p', {
    headers: { Accept: 'text/html', 'User-Agent': UA, Cookie: newCookie },
  })
  const html = await pdp.text()
  const agg = html.match(/"lowPrice"\s*:\s*(\d+(?:\.\d+)?)/)
  console.log({
    sc,
    withBootstrap,
    status: sess.status,
    body: text.slice(0, 180),
    segmentRegion: segment?.regionId,
    facets: segment?.facets,
    channel: segment?.channel,
    pdp15: agg ? Number(agg[1]) : null,
  })
}

for (const sc of ['1', '32', '']) {
  await trySession(sc || '1', false)
  await trySession(sc || '1', true)
}

// Also try PATCH-style update: first create empty session, then POST selectedSeller
const boot = await fetch('https://www.jumbo.com.ar/', { headers: { 'User-Agent': UA } })
const cookie = parseCookies(boot)
console.log('home cookies', cookie.slice(0, 120))

const sess = await fetch('https://www.jumbo.com.ar/api/sessions?sc=1', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'User-Agent': UA,
    Cookie: cookie,
  },
  body: JSON.stringify({
    public: {
      buyselectMethod: { value: 'recogida-' + SELLER },
      regionId: { value: regionId },
      selectedSeller: { value: SELLER },
    },
  }),
})
console.log('home+session', sess.status, (await sess.text()).slice(0, 300), parseCookies(sess))
