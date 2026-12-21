import 'fake-indexeddb/auto'
import { boundaryVersion } from '../src/boundaries.ts'
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { geoArea } from 'd3-geo'
import { Dexie } from 'dexie'
import {
  regions,
  byId,
  searchRegions,
  summarize,
  regionTitle,
  emptyFilters,
  filterVisits,
  sortVisits,
  localDate,
} from '../src/domain.ts'
import {
  db,
  makeVisits,
  saveVisits,
  removeVisits,
  compareBackup,
  encode,
  decode,
  restore,
  readLegacy,
  migrate,
} from '../src/data.ts'

const form = { date: '2025-09-10', kind: 'visit', title: '', memo: '', address: '', category: '' }
const visit = (id, values = {}) => makeVisits([id], { ...form, ...values })[0]
const jung = 'KR-11020'
const busan = 'KR-21010'
beforeEach(() => db.visits.clear())
after(() => db.delete())

test('Every selectable region has one map feature in its own layer, with valid polygon winding', () => {
  const dir = 'public/maps/' + boundaryVersion + '/'
  const files = readdirSync(dir).filter((name) => name.endsWith('.json'))
  assert.equal(files.length, 65)
  const seen = new Set()
  for (const file of files) {
    const { features } = JSON.parse(readFileSync(dir + file, 'utf8'))
    for (const f of features) {
      const r = byId.get(f.id)
      assert.equal(file, (r.parentId ?? r.country) + '.json')
      const area = geoArea(f)
      assert.ok(area > 0 && area < 0.1, f.id + ' ' + area)
      assert.ok(!seen.has(f.id))
      seen.add(f.id)
    }
  }
  assert.equal(seen.size, regions.length)
  for (const [key, count] of Object.entries({ KR: 256, JP: 1898 })) {
    assert.equal(regions.filter((r) => r.country === key && r.parentId).length, count)
  }
})
test('Same-name districts remain separate across Korea and Japan', () => {
  assert.equal(searchRegions(regions, '중구').length, 5)
  assert.equal(searchRegions(regions, '서울 중구')[0].id, jung)
  for (const word of ['시부야', '시부야구', '渋谷区', '東京都 渋谷区'])
    assert.equal(searchRegions(regions, word)[0].id, 'JP-13113')
  const totals = summarize([visit(jung), visit('JP-01101')])
  assert.ok(!totals.has(busan) && !totals.has('KR-21') && !totals.has('JP-27128'))
  assert.equal(totals.get('JP-01').count, 1)
})
test('Residence survives a backup and takes priority in a region and its parent', () => {
  const home = visit(jung, { kind: 'live', date: null })
  const entries = [visit(jung, { kind: 'stay' }), home, visit(jung), visit('KR-11010', { kind: 'pass' })]
  assert.deepEqual(decode(encode(entries)), entries)
  assert.deepEqual(filterVisits(entries, { ...emptyFilters, kind: 'live' }), [home])
  assert.equal(regionTitle(home), '중구 거주')
  const totals = summarize(entries)
  assert.deepEqual(totals.get(jung), { kind: 'live', count: 3 })
  assert.deepEqual(totals.get('KR-11'), { kind: 'live', count: 4 })
  assert.throws(() => visit(jung, { kind: 'invalid' }))
})
test('Calendar preserves local midnight and end of the day on leap dates', () => {
  for (const hour of [0, 12, 23]) assert.equal(localDate(new Date(2024, 1, 29, hour, 59)), '2024-02-29')
})
test('Stay takes priority over visits, passing through does not count as visited and unlinked records do not color the map', () => {
  const first = visit(jung, { kind: 'stay' })
  const rest = [
    visit(jung),
    visit(jung, { kind: 'pass' }),
    visit('KR-11010', { kind: 'pass' }),
    { ...visit(busan), unresolved: '검토' },
  ]
  const full = summarize([first, ...rest])
  assert.deepEqual(full.get(jung), { kind: 'stay', count: 3 })
  assert.deepEqual(full.get('KR-11'), { kind: 'stay', count: 4 })
  assert.ok(!full.has('KR-21'))
  assert.equal(summarize(rest).get(jung).kind, 'visit')
  assert.equal(full.get('KR-11010').kind, 'pass')
  assert.equal(regionTitle(first), '중구 숙박')
})
test('Search filters include title, memo, address and local aliases. Unknown date is separate.', () => {
  const known = visit(jung, {
    title: '  점심 ',
    memo: '잔치국수',
    category: '음식점',
    address: '을지로 1가',
  })
  const unknown = visit('KR-11010', { date: null })
  const items = [unknown, known].sort(sortVisits)
  assert.equal(items[0].title, '점심')
  for (const query of ['점심', '국수', '을지로1가', '서울 중구'])
    assert.deepEqual(
      filterVisits(items, {
        ...emptyFilters,
        query,
        category: '음식점',
        month: '2025-09',
        kind: 'visit',
      }),
      [known]
    )
  assert.deepEqual(filterVisits(items, { ...emptyFilters, month: 'unknown' }), [unknown])
  assert.equal(filterVisits(items, { ...emptyFilters, kind: 'stay' }).length, 0)
})
test('Rejects empty, parent-only, repeated or mixed-scope selections and impossible or future dates', () => {
  for (const ids of [[], [''], ['KR-11'], [jung, jung], [jung, busan]])
    assert.throws(() => makeVisits(ids, form))
  for (const date of ['', '2025-02-29', '2999-01-01']) assert.throws(() => visit(jung, { date }))
  assert.throws(() => visit(jung, { title: 'a'.repeat(101) }))
})
test('Batch undo removes exactly its own records. Stale edits cannot delete newer work.', async () => {
  const original = visit(jung)
  const added = makeVisits(['KR-11010', 'KR-11030', 'KR-11040'], { ...form, date: null })
  assert.equal(new Set(added.map((v) => v.batchId)).size, 1)
  await saveVisits([original])
  await saveVisits(added)
  assert.equal(await db.visits.count(), 4)
  await removeVisits(added)
  assert.deepEqual(await db.visits.toArray(), [original])
  await saveVisits(added)
  const updated = makeVisits([busan], { ...form, title: '수정' }, added[1])
  await saveVisits(updated, added[1])
  await assert.rejects(removeVisits(added), /다른 창/)
  await assert.rejects(saveVisits(updated, added[1]), /다른 창/)
  assert.equal(await db.visits.count(), 4)
  assert.equal((await db.visits.get(added[1].id)).regionId, busan)
})
test('Backups preview duplicates, new, unknown and conflicting rows without overwriting by default', async () => {
  const items = [visit(jung), visit(busan)]
  await saveVisits(items)
  const incoming = [
    items[0],
    { ...items[1], kind: 'stay' },
    visit('JP-13113'),
    { ...visit(jung), regionId: 'KR-00000' },
  ]
  const plan = compareBackup(decode(encode(incoming)), items)
  assert.equal(plan.duplicate, 1)
  assert.equal(plan.fresh.length, 2)
  assert.equal(plan.conflicts.length, 1)
  assert.ok(plan.fresh[1].unresolved)
  assert.equal(await restore(plan, new Set()), 2)
  assert.equal((await db.visits.get(items[1].id)).kind, 'visit')
  const again = compareBackup(decode(encode(incoming)), await db.visits.toArray())
  assert.equal(await restore(again, new Set([items[1].id])), 1)
  assert.equal(compareBackup(decode(encode(incoming)), await db.visits.toArray()).duplicate, 4)
})
test('Invalid backups are rejected and failed imports roll back every insert', async () => {
  const a = visit(jung),
    b = visit(busan)
  const file = encode([a])
  for (const bad of [
    '{',
    file.replace('"version": 1', '"version": 2'),
    file.replace('"visit"', '"other"'),
    encode([a, a]),
  ])
    assert.throws(() => decode(bad))
  await saveVisits([a])
  await assert.rejects(restore(compareBackup([b, a], []), new Set()))
  assert.deepEqual(await db.visits.toArray(), [a])
})
test('A legacy database is only read. Ambiguous or missing locations require confirmation.', async () => {
  const old = new Dexie('ChizuDB')
  old.version(3).stores({ records: 'id, sido, sigungu' })
  const entry = {
    id: 'old',
    country: 'korea',
    sido: '서울특별시',
    sigungu: '중구',
    title: '기존 제목',
    visitedAt: form.date,
    category: 'cafe',
    createdAt: '2025-09-11T00:00:00Z',
    updatedAt: '2025-09-11T00:00:00Z',
  }
  try {
    await old.table('records').add(entry)
    const [record] = await readLegacy()
    assert.equal(record.regionId, jung)
    assert.equal(record.category, '카페')
    assert.deepEqual(await old.table('records').get('old'), entry)
    assert.equal(await db.visits.count(), 0)
    for (const row of [
      { sido: '', sigungu: '' },
      { country: 'japan', sido: '홋카이도', sigungu: '泊村' },
    ]) {
      const [unknown] = migrate([{ ...entry, ...row }])
      assert.ok(unknown.unresolved)
      assert.equal(summarize([unknown]).size, 0)
      assert.equal(makeVisits([jung], form, unknown)[0].unresolved, undefined)
    }
  } finally {
    await old.delete()
  }
})
