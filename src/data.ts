import { t } from './i18n.ts'
import { boundaryVersion } from './boundaries.ts'
import changes from './regionChanges.json' with { type: 'json' }
export class InputError extends Error {}
import { Dexie, type EntityTable } from 'dexie'
import { z } from 'zod'
import { byId, categories, normalize, regions, today, type Visit } from './domain.ts'

export const db = new Dexie('ChizuAtlas') as Dexie & { visits: EntityTable<Visit, 'id'> }
db.version(1).stores({ visits: 'id, regionId, date, batchId' })

const moved = new Map(Object.entries(changes.moved))
const split = new Map(Object.entries(changes.split))
export const currentId = (id: string) => moved.get(id) ?? id

function updateRegion(v: Visit): Visit {
  const previous = split.get(v.regionId)?.[0]
  if (previous && !v.unresolved) return { ...v, unresolved: previous }
  const regionId = currentId(v.regionId)
  return regionId === v.regionId ? v : { ...v, regionId }
}

db.version(2)
  .stores({})
  .upgrade((tx) =>
    tx
      .table('visits')
      .toCollection()
      .modify((v: Visit, ref) => {
        const updated = updateRegion(v)
        if (updated !== v) ref.value = updated
      })
  )

const uid = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9_-]+$/)
const visitKind = z.enum(['visit', 'stay', 'live', 'pass'])
const recordSchema = z
  .object({
    id: uid,
    regionId: z.string().max(96),
    kind: visitKind,
    date: z.iso.date().nullable(),
    title: z.string().max(100),
    memo: z.string().max(10000),
    category: z.union([z.enum(categories), z.literal('')]),
    address: z.string().max(300),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    batchId: uid.optional(),
    unresolved: z.string().min(1).max(300).optional(),
  })
  .strict()
const backupSchema = z
  .object({
    format: z.literal('Chizu'),
    version: z.literal(1),
    exportedAt: z.iso.datetime(),
    boundaries: z.string().max(120),
    visits: z.array(recordSchema).max(50000),
  })
  .strict()

export function encode(visits: Visit[]) {
  return JSON.stringify(
    backupSchema.parse({
      format: 'Chizu',
      version: 1,
      exportedAt: new Date().toISOString(),
      boundaries: boundaryVersion,
      visits,
    }),
    null,
    2
  )
}
export function decode(text: string): Visit[] {
  const contents = backupSchema.parse(JSON.parse(text))
  if (new Set(contents.visits.map((v) => v.id)).size !== contents.visits.length)
    throw new InputError(
      t(
        '파일 안에 같은 기록 번호가 두 개 이상 있습니다.',
        'ファイル内に重複した記録IDがあります。',
        'The file contains duplicate entry IDs.'
      )
    )
  return contents.visits.map((item) => {
    const v = updateRegion(item)
    if (v.unresolved || (byId.get(v.regionId)?.parentId && (!v.date || v.date <= today()))) return v
    return {
      ...v,
      unresolved:
        byId.get(v.regionId)?.path || v.regionId || t('지역 미확인', '地域不明', 'Unknown place'),
    }
  })
}
export type Draft = Pick<Visit, 'date' | 'kind' | 'title' | 'memo' | 'category' | 'address'>
export function makeVisits(ids: string[], draft: Draft, old?: Visit, batch = ids.length > 1): Visit[] {
  if (!ids.length || ids.some((id) => !byId.get(id)?.parentId) || new Set(ids).size !== ids.length)
    throw new InputError(
      t('지역을 다시 선택해 주세요.', '地域を選び直してください。', 'Select a valid place.')
    )
  if (ids.some((id) => byId.get(id)?.parentId !== byId.get(ids[0])?.parentId))
    throw new InputError(
      t(
        '같은 시도나 도도부현 안에서 선택해 주세요.',
        '同じ広域自治体または都道府県から選んでください。',
        'Select places in the same province or prefecture.'
      )
    )
  if (old && ids.length !== 1)
    throw new InputError(
      t(
        '수정할 지역 한 곳을 선택해 주세요.',
        '編集する地域を1つ選んでください。',
        'Choose one place to edit.'
      )
    )
  if (draft.date && draft.date > today())
    throw new InputError(
      t(
        '방문 날짜는 오늘까지 선택할 수 있어요.',
        '今日以前の日付を選んでください。',
        'Select today or an earlier date.'
      )
    )
  const now = new Date().toISOString()
  const batchId = old?.batchId ?? (batch ? crypto.randomUUID() : undefined)
  return ids.map((regionId) =>
    recordSchema.parse({
      ...draft,
      title: draft.title.trim(),
      memo: draft.memo.trim(),
      address: draft.address.trim(),
      regionId,
      id: old?.id ?? crypto.randomUUID(),
      ...(batchId ? { batchId } : {}),
      createdAt: old?.createdAt ?? now,
      updatedAt: now,
    })
  )
}
const same = (a: Visit, b: Visit) =>
  JSON.stringify(recordSchema.parse(a)) === JSON.stringify(recordSchema.parse(b))
async function assertUnchanged(v: Visit) {
  const current = await db.visits.get(v.id)
  if (!current || !same(current, v))
    throw new InputError(
      t(
        '다른 창에서 기록이 바뀌었습니다. 다시 열어 확인해 주세요.',
        '別の画面で記録が変更されました。再度開いてください。',
        'Another tab changed this entry. Reopen it to review.'
      )
    )
}

export async function saveVisits(items: Visit[], old?: Visit) {
  return db.transaction('rw', db.visits, async () => {
    if (old) {
      await assertUnchanged(old)
      await db.visits.put(items[0])
    } else await db.visits.bulkAdd(items)
  })
}
export async function removeVisits(items: Visit[]) {
  await db.transaction('rw', db.visits, async () => {
    for (const item of items) await assertUnchanged(item)
    await db.visits.bulkDelete(items.map((v) => v.id))
  })
}

export function compareBackup(incoming: Visit[], local: Visit[]) {
  const current = new Map(local.map((v) => [v.id, v]))
  const fresh: Visit[] = [],
    conflicts: { local: Visit; incoming: Visit }[] = []
  for (const item of incoming) {
    const v = current.get(item.id)
    if (!v) fresh.push(item)
    else if (!same(v, item)) conflicts.push({ local: v, incoming: item })
  }
  return { fresh, conflicts, duplicate: incoming.length - fresh.length - conflicts.length }
}

export async function restore(plan: ReturnType<typeof compareBackup>, replace: Set<string>) {
  const swaps = plan.conflicts.filter((c) => replace.has(c.local.id))
  await db.transaction('rw', db.visits, async () => {
    for (const { local } of swaps) await assertUnchanged(local)
    await db.visits.bulkAdd(plan.fresh)
    await db.visits.bulkPut(swaps.map((x) => x.incoming))
  })
  return plan.fresh.length + swaps.length
}

const legacyRow = z.object({
  id: uid,
  country: z.enum(['japan', 'korea']).default('korea'),
  sido: z.string(),
  sigungu: z.string(),
  visitType: visitKind.default('visit'),
  visitedAt: z.string(),
  title: z.string(),
  memo: z.string().optional(),
  category: z.string().optional(),
  address: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
const oldCategory: Record<string, string> = {
  restaurant: '음식점',
  cafe: '카페',
  travel: '여행',
  culture: '문화',
  etc: '기타',
}
export function migrate(list: unknown): Visit[] {
  return z
    .array(legacyRow)
    .parse(list)
    .map((row) => {
      const country = row.country === 'japan' ? 'JP' : 'KR'
      const formerGunwi =
        ['경상북도', '경북'].includes(row.sido.trim()) && row.sigungu.trim() === '군위군'
      const matches = regions.filter(
        (r) =>
          r.country === country &&
          r.parentId &&
          (byId.get(r.parentId)?.aliases.split('|').map(normalize).includes(normalize(row.sido)) ||
            (formerGunwi && r.id === 'KR-22520')) &&
          r.aliases.split('|').map(normalize).includes(normalize(row.sigungu))
      )
      const region = matches.length === 1 ? matches[0] : undefined
      const date = row.visitedAt.slice(0, 10)
      return recordSchema.parse({
        id: row.id,
        regionId: region?.id ?? '',
        kind: row.visitType,
        title: row.title,
        date,
        memo: row.memo ?? '',
        address: row.address ?? '',
        category: oldCategory[row.category ?? ''] ?? '',
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        ...(!region || date > today()
          ? { unresolved: [country, row.sido, row.sigungu].join(' ').trim() }
          : {}),
      })
    })
}
export async function readLegacy() {
  if (!(await Dexie.exists('ChizuDB'))) return []
  const old = new Dexie('ChizuDB')
  try {
    await old.open()
    return migrate(await old.table('records').toArray())
  } finally {
    old.close()
  }
}
export function storageError(e: unknown) {
  if (e instanceof z.ZodError || e instanceof SyntaxError)
    return t(
      '데이터 형식이나 입력 길이를 확인해 주세요.',
      'データの形式や入力の長さを確認してください。',
      'Check the data format and field lengths.'
    )
  if (e instanceof InputError) return e.message
  return t(
    '처리하지 못했습니다. 기기 저장 공간과 브라우저의 저장 권한을 확인하고 다시 시도해 주세요.',
    '空き容量とブラウザーの保存権限を確認し、再試行してください。',
    'Check available storage and browser permissions, then try again.'
  )
}
