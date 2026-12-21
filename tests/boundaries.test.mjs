import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test, after } from 'node:test'
import { Dexie } from 'dexie'
import { boundaryVersion } from '../src/boundaries.ts'
import changes from '../src/regionChanges.json' with { type: 'json' }
import { db, decode, encode, makeVisits, migrate, saveVisits } from '../src/data.ts'
import { setLanguage } from '../src/i18n.ts'
import { formerPlace, regions, byId, searchRegions, summarize } from '../src/domain.ts'
import { classify, decodeShapes } from '../src/spatial.ts'

after(() => db.delete())
const form = {
  date: '2020-10-11',
  title: '여행',
  kind: 'stay',
  memo: '원래 메모',
  address: '',
  category: '',
}

test('The 2026 catalog and multilingual search expose current subdivisions only', () => {
  for (const [scope, count] of Object.entries({
    'KR-12': 27,
    'KR-22': 9,
    'KR-23': 11,
    'KR-31': 47,
    'KR-37': 23,
    'JP-22': 39,
  }))
    assert.equal(regions.filter((r) => r.parentId === scope).length, count, scope)
  for (const [name, target] of [
    ['군위군', 'KR-22520'],
    ['전남광주통합특별시', 'KR-12'],
    ['전라남도 여수시', 'KR-12070'],
    ['영종구', 'KR-23110'],
    ['Geomdan-gu', 'KR-23120'],
    ['富川市遠美区', 'KR-31051'],
    ['화성시 동탄구', 'KR-31244'],
    ['Hamamatsu Chuo', 'JP-22138'],
    ['浜松市浜名区', 'JP-22139'],
    ['하마마쓰시 덴류구', 'JP-22140'],
    ['浜松市浜北区', 'JP-22139'],
  ])
    assert.equal(searchRegions(regions, name)[0]?.id, target, name)
  for (const [from, to] of Object.entries(changes.moved)) {
    assert.ok(!byId.has(from) && byId.has(to), from)
    assert.equal(from.length, to.length)
  }
  for (const id of Object.keys(changes.split)) assert.ok(!byId.has(id))
})

test('Dexie version 1 records and JSON backups migrate identically and keep all notes and IDs', async () => {
  const oldIds = [
    ...Object.keys(changes.moved).filter((id) => id.length === 8),
    ...Object.keys(changes.split),
    'KR-11020',
  ]
  const rows = oldIds.map((regionId) => ({ ...makeVisits(['KR-11020'], form)[0], regionId }))
  const original = new Dexie('ChizuAtlas')
  original.version(1).stores({ visits: 'id, regionId, date, batchId' })
  await original.table('visits').bulkAdd(rows)
  original.close()
  const records = await db.visits.bulkGet(rows.map((v) => v.id))
  const previous = JSON.stringify({
    ...JSON.parse(encode(rows)),
    boundaries: 'KR-2018 / JP-Chizu-2026-01',
  })
  assert.deepEqual(records, decode(previous))
  assert.equal(records.length, rows.length)
  assert.equal(records.filter((r) => r.unresolved).length, 5)
  assert.deepEqual(decode(encode(records)), records)
  assert.equal(JSON.parse(encode(records)).boundaries, boundaryVersion)
  for (const [i, v] of records.entries()) {
    const old = rows[i]
    assert.equal(v.regionId, changes.moved[old.regionId] ?? old.regionId)
    assert.equal(v.unresolved, changes.split[old.regionId]?.[0])
    assert.equal(v.memo, old.memo)
    assert.equal(v.id, old.id)
    assert.equal(v.updatedAt, old.updatedAt)
  }
  const pending = records.find((v) => v.regionId === 'KR-31240')
  assert.equal(summarize([pending]).size, 0)
  for (const [language, name] of [
    ['ja', '京畿道 華城市'],
    ['en', 'Gyeonggi-do · Hwaseong'],
    ['ko', '경기도 화성시'],
  ]) {
    setLanguage(language)
    assert.equal(formerPlace(pending), name)
    assert.equal(formerPlace({ ...pending, unresolved: 'my own label' }), 'my own label')
  }
  const fixed = makeVisits(['KR-31244'], form, pending)
  await saveVisits(fixed, pending)
  assert.deepEqual(await db.visits.get(pending.id), fixed[0])
  assert.equal(fixed[0].unresolved, undefined)
  assert.equal(await db.visits.count(), rows.length)
})

test('Legacy name-only entries follow mergers, but split locations need confirmation', () => {
  const base = { ...makeVisits(['KR-11020'], form)[0], visitType: 'stay', visitedAt: form.date }
  for (const [sido, sigungu, country, expected] of [
    ['광주광역시', '광산구', 'korea', 'KR-12050'],
    ['전라남도', '여수시', 'korea', 'KR-12070'],
    ['경상북도', '군위군', 'korea', 'KR-22520'],
    ['인천광역시', '동구', 'korea', 'KR-23100'],
    ['인천광역시', '중구', 'korea', ''],
    ['인천광역시', '서구', 'korea', ''],
    ['경기도', '화성시', 'korea', ''],
    ['静岡県', '浜松市北区', 'japan', ''],
    ['静岡県', '浜松市中区', 'japan', 'JP-22138'],
  ]) {
    const [v] = migrate([{ ...base, sido, sigungu, country }])
    assert.equal(v.regionId, expected, sigungu)
    assert.equal(!!v.unresolved, !expected)
  }
})

test('Coordinates inside changed districts resolve to their 2026 identifiers', async () => {
  const samples = [
    [126.45052, 37.4485, 'KR-23110'],
    [126.6192, 37.475, 'KR-23100'],
    [126.6707, 37.602, 'KR-23120'],
    [126.676, 37.545, 'KR-23130'],
    [126.902, 35.165, 'KR-12040'],
    [127.749, 34.752, 'KR-12070'],
    [128.5727, 36.2429, 'KR-22520'],
    [126.783, 37.5035, 'KR-31051'],
    [126.795, 37.476, 'KR-31052'],
    [126.7947, 37.5278, 'KR-31053'],
    [126.8314, 37.1996, 'KR-31241'],
    [126.949, 37.222, 'KR-31242'],
    [127.033, 37.207, 'KR-31243'],
    [127.098, 37.2, 'KR-31244'],
    [137.735, 34.704, 'JP-22138'],
    [137.784, 34.791, 'JP-22139'],
    [137.815, 34.873, 'JP-22140'],
  ]
  const cache = new Map()
  function load(key) {
    if (!cache.has(key))
      cache.set(
        key,
        decodeShapes(
          JSON.parse(readFileSync('public/lookup/' + boundaryVersion + '/' + key + '.json', 'utf8'))
        )
      )
    return cache.get(key)
  }
  for (const [x, y, id] of samples) {
    const result = await classify({ points: [[x, y]], invalid: 0 }, load)
    assert.deepEqual(result.matches, [{ regionId: id, count: 1 }], id)
  }
})
