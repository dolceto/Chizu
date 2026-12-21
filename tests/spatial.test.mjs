import 'fake-indexeddb/auto'
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { boundaryVersion } from '../src/boundaries.ts'
import { readFileSync } from 'node:fs'
import { regions, searchRegions, byId, categoryLabel } from '../src/domain.ts'
import { setLanguage, chooseLanguage } from '../src/i18n.ts'
import { classify, decodeShapes, indexShapes, parseLocations } from '../src/spatial.ts'
import { saveLocations } from '../src/locations.ts'
import { db, removeVisits } from '../src/data.ts'

const dir = 'public/lookup/' + boundaryVersion + '/'
const load = (key) => decodeShapes(JSON.parse(readFileSync(dir + key + '.json', 'utf8')))
beforeEach(() => db.visits.clear())
after(() => db.delete())
test('Language switching keeps IDs, mixed script search, options and user choices stable', () => {
  assert.equal(chooseLanguage(null, ['fr', 'ja-JP', 'en']), 'ja')
  assert.equal(chooseLanguage('en', ['ko']), 'en')
  assert.equal(chooseLanguage('no-such-lang', []), 'ko')
  for (const [code, label, category] of [
    ['ja', '東京都 渋谷区', '飲食店'],
    ['en', 'Tokyo · Shibuya', 'Food'],
    ['ko', '도쿄도 시부야구', '음식점'],
  ]) {
    setLanguage(code)
    assert.equal(byId.get('JP-13113').path, label)
    assert.equal(categoryLabel('음식점'), category)
    for (const name of ['시부야', '渋谷区', 'Shibuya'])
      assert.equal(searchRegions(regions, name)[0].id, 'JP-13113')
    assert.ok(regions.every((r) => r.name && r.path && r.short))
  }
})
test('CSV headers determine order. Blank, non-numeric, infinite and out-of-range points are rejected', () => {
  const sample =
    '\uFEFFlongitude,latitude,other\n139.70,35.65,"a,b"\n,37.2,0\nhello,10,0\n1e309,0,0\n127,95,0'
  assert.deepEqual(parseLocations(sample, true), { points: [[139.7, 35.65]], invalid: 4 })
  assert.throws(() => parseLocations('lat,lat,lng\n1,2,3', true))
  assert.throws(() => parseLocations('lat,lng\n' + '35,140\n'.repeat(100001), true), RangeError)
})
test('GeoJSON points and route vertices are read in longitude, latitude order', () => {
  const source = {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2, 5] } },
      {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [3, 4],
            [5, 6],
          ],
        },
      },
    ],
  }
  assert.deepEqual(parseLocations(JSON.stringify(source), false).points, [
    [1, 2],
    [3, 4],
    [5, 6],
  ])
  assert.throws(() => parseLocations('{"type":"Polygon","coordinates":[]}', false))
})
test('A point in a hole, on an edge or in overlapping jurisdictions is not assigned', () => {
  const ring = (a, b) => [
    [a, a],
    [b, a],
    [b, b],
    [a, b],
    [a, a],
  ]
  const locate = indexShapes([
    { id: 'A', polygons: [[ring(0, 6), ring(2, 3)], [ring(20, 22)]] },
    { id: 'B', polygons: [[ring(4, 10)]] },
  ])
  assert.equal(locate([1, 1]), 'A')
  assert.equal(locate([21, 21]), 'A')
  assert.equal(locate([2.5, 2.5]), '')
  assert.equal(locate([6, 3]), null)
  assert.equal(locate([5, 5]), null)
  assert.equal(locate([9, 9]), 'B')
})
test('Real map shards group repeat points and account for every point even with a missing map', async () => {
  const input = parseLocations(readFileSync('public/sample.csv', 'utf8'), true)
  const result = await classify(input, load)
  assert.deepEqual(Object.fromEntries(result.matches.map((m) => [m.regionId, m.count])), {
    'KR-11020': 2,
    'KR-11220': 1,
    'JP-13113': 1,
    'JP-27127': 1,
  })
  assert.equal(result.outside, 1)
  const offline = await classify(input, () => {
    throw new Error('offline')
  })
  assert.equal(offline.unavailable, 5)
  assert.equal(offline.outside, 1)
  assert.equal(offline.matches.length, 0)
})
test('The 2026 N03 data resolves the former Aichi–Mie overlap to Kuwana', async () => {
  const point = [136.68135581618802, 35.1281336534554]
  assert.equal(indexShapes(load('JP-23'))(point), '')
  assert.equal(indexShapes(load('JP-24'))(point), 'JP-24205')
  const result = await classify({ points: [point], invalid: 0 }, load)
  assert.equal(result.ambiguous, 0)
  assert.deepEqual(result.matches, [{ regionId: 'JP-24205', count: 1 }])
})
test('Conflicting jurisdictions across two files are never assigned, even with a partial outage', async () => {
  const point = [136.68135581618802, 35.1281336534554]
  const overlap = (key) => [
    {
      id: key + '100',
      polygons: [
        [
          [
            [136, 35],
            [137, 35],
            [137, 36],
            [136, 36],
            [136, 35],
          ],
        ],
      ],
    },
  ]
  for (const missing of [null, 'JP-23', 'JP-24']) {
    const result = await classify({ points: [point], invalid: 0 }, (key) => {
      if (key === missing) throw new Error('offline')
      return overlap(key)
    })
    assert.equal(result.ambiguous, missing ? 0 : 1)
    assert.equal(result.unavailable, missing ? 1 : 0)
    assert.equal(result.matches.length, 0)
  }
})
test('Quick saves are unique by place, kind and date and can be undone individually', async () => {
  const ids = ['KR-11020']
  const previous = await saveLocations(ids, 'visit', null)
  const same = () => saveLocations(ids, 'live', null)
  const fresh = (await Promise.all([same(), same()])).flat()
  assert.equal(fresh.length, 1)
  assert.equal(fresh[0].batchId, undefined)
  const dated = await saveLocations(ids, 'live', '2024-02-29')
  assert.equal(dated.length, 1)
  await removeVisits(fresh)
  assert.deepEqual(
    (await db.visits.toArray()).map((v) => v.id).sort(),
    [previous[0].id, dated[0].id].sort()
  )
})
test('Concurrent imports do not duplicate visits or store coordinates. Undo preserves existing entries.', async () => {
  const original = await saveLocations(['KR-11020'], 'visit', null)
  const ids = ['KR-11020', 'JP-13113', 'JP-13113', 'KR-11220']
  const writes = await Promise.all([
    saveLocations(ids, 'visit', null),
    saveLocations(ids, 'visit', null),
  ])
  const imported = writes.flat()
  assert.equal(imported.length, 2)
  assert.equal(new Set(imported.map((v) => v.batchId)).size, 1)
  assert.ok(imported.every((v) => !('lat' in v) && !('lng' in v) && !('coordinates' in v)))
  await removeVisits(imported)
  assert.deepEqual(await db.visits.toArray(), original)
})
