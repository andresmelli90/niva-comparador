import { forwardVtex } from '../server/vtexProxy.mjs'

// Try common VTEX/IO GraphQL paths used by Jumbo store theme
const query = `
query enrichPromotions($input: EnrichPromotionsInput!) {
  enrichPromotions(input: $input) {
    promotions {
      code
      categoryType
      value
      end
      ref_id
    }
  }
}
`

const bodies = [
  {
    path: '/_v/private/graphql/v1',
    body: {
      query,
      variables: {
        input: { seller: 'jumboargentinaj5202martinez', skus: ['18994'] },
      },
    },
  },
  {
    path: '/api/io/_v/private/graphql/v1',
    body: {
      query,
      variables: {
        input: { seller: '1', skus: ['18994'] },
      },
    },
  },
  {
    path: '/_v/segment/graphql/v1',
    body: {
      query,
      variables: {
        input: { seller: '1', skus: ['18994'] },
      },
    },
  },
]

for (const attempt of bodies) {
  const r = await forwardVtex({
    storeKey: 'jumbo',
    pathWithQuery: attempt.path,
    method: 'POST',
    accept: 'application/json',
    body: JSON.stringify(attempt.body),
  })
  console.log('\n', attempt.path, r.status)
  console.log(r.body.toString('utf8').slice(0, 500))
}
