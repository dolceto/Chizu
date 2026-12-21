import { t, language } from './i18n.ts'
import changes from './regionChanges.json' with { type: 'json' }
export type Country = 'KR' | 'JP'
export type Region = {
  id: string
  country: Country
  parentId: string | null
  name: string
  native: string
  short: string
  path: string
  aliases: string
}
export const visitLabels = {
  get visit() {
    return t('방문', '訪問', 'Visit')
  },
  get stay() {
    return t('숙박', '宿泊', 'Stay')
  },
  get live() {
    return t('거주', '居住', 'Lived')
  },
  get pass() {
    return t('통과', '通過', 'Pass')
  },
}
export type Kind = keyof typeof visitLabels
export const categories = ['음식점', '카페', '여행', '문화', '기타'] as const
const translatedCategories: Record<string, [string, string]> = {
  음식점: ['飲食店', 'Food'],
  카페: ['カフェ', 'Café'],
  여행: ['旅行', 'Travel'],
  문화: ['文化', 'Culture'],
  기타: ['その他', 'Other'],
}
export function categoryLabel(value: string) {
  const labels = translatedCategories[value]
  return labels ? t(value, labels[0], labels[1]) : value
}
export type Visit = {
  id: string
  regionId: string
  kind: Kind
  date: string | null
  title: string
  memo: string
  category: string
  address: string
  createdAt: string
  updatedAt: string
  batchId?: string
  unresolved?: string
}
export type Filters = { query: string; category: string; kind: Kind | ''; month: string }
export const emptyFilters: Filters = { query: '', category: '', kind: '', month: '' }
export type Summary = { kind: Kind; count: number }

import catalog from './regions.json' with { type: 'json' }

export const countries = {
  get KR() {
    return t('대한민국', '韓国', 'Korea')
  },
  get JP() {
    return t('일본', '日本', 'Japan')
  },
}
const shortEnglish: Record<string, string> = {
  'KR-33': 'Chungbuk',
  'KR-34': 'Chungnam',
  'KR-35': 'Jeonbuk',
  'KR-32': 'Gangwon',
  'KR-37': 'Gyeongbuk',
  'KR-38': 'Gyeongnam',
}
const rawById = new Map(catalog.map((r) => [r.id, r]))
export const regions: Region[] = catalog.map((r) => ({
  ...r,
  country: r.country as Country,
  get name() {
    return t(r.name, r.ja, r.en)
  },
  get path() {
    const p = r.parentId ? rawById.get(r.parentId) : null
    return p ? t(p.name + ' ' + r.name, p.ja + ' ' + r.ja, p.en + ' · ' + r.en) : this.name
  },
  get short() {
    if (r.id === 'KR-12') return t(r.short, '全南光州', r.en)
    const en = / (?:Ward|City|Village|Town)(?: |$)/.test(r.en)
      ? r.en
      : (r.en
          .split(' ')
          .at(-1)
          ?.replace(/-(?:gu|si|do|gun)$/, '') ?? r.en)
    const ja =
      r.country === 'JP' && !r.parentId && r.id !== 'JP-01'
        ? r.ja.replace(/[都府県]$/, '')
        : r.ja.replace(/.+市(?=.+区$)/, '')
    return t(r.short, ja, shortEnglish[r.id] ?? en)
  },
  get native() {
    return r.country === 'KR' ? t('', r.name, r.name) : t(r.ja, '', r.ja)
  },
}))
export const byId = new Map(regions.map((r) => [r.id, r]))
const formerNames = new Map(Object.values(changes.split).map(([ko, ja, en]) => [ko, { ko, ja, en }]))
export function formerPlace(v: Visit) {
  const label = v.unresolved && formerNames.get(v.unresolved)
  return label ? t(label.ko.slice(3), label.ja, label.en) : v.unresolved
}
export const regionTitle = (v: Visit) =>
  v.title ||
  (byId.get(v.regionId)?.name ?? formerPlace(v) ?? t('지역 미확인', '地域不明', 'Unknown place')) +
    ' ' +
    visitLabels[v.kind]
export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s·-]+/g, '')
const searchable = new Map(
  catalog.map((r) => {
    const parent = r.parentId ? rawById.get(r.parentId) : null
    return [
      r.id,
      normalize(
        [
          r.aliases,
          (parent?.name ?? '') + r.name,
          (parent?.short ?? '') + r.name,
          (parent?.ja ?? '') + r.ja,
          (parent?.en ?? '') + r.en,
        ].join('|')
      ),
    ]
  })
)

export function searchRegions(items: Region[], query: string) {
  const q = normalize(query)
  if (!q) return items
  const exact = (r: Region) => Number(normalize(r.aliases).split('|').includes(q))
  return items.filter((r) => searchable.get(r.id)?.includes(q)).sort((a, b) => exact(b) - exact(a))
}
export function filterVisits(items: Visit[], f: Filters) {
  const q = normalize(f.query)
  return items.filter(
    (v) =>
      (!f.kind || v.kind === f.kind) &&
      (!f.category || v.category === f.category) &&
      (!f.month || (f.month === 'unknown' ? v.date === null : v.date?.startsWith(f.month))) &&
      (!q ||
        searchable.get(v.regionId)?.includes(q) ||
        normalize([regionTitle(v), v.memo, v.address].join('|')).includes(q))
  )
}
export const hasFilters = (f: Filters) => Object.values(f).some(Boolean)
export function localDate(day: Date) {
  return new Date(day.getTime() - day.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export const today = () => localDate(new Date())
export function sortVisits(a: Visit, b: Visit) {
  return (b.date ?? '').localeCompare(a.date ?? '') || b.createdAt.localeCompare(a.createdAt)
}
const rank = { pass: 1, visit: 2, stay: 3, live: 4 }
export function summarize(items: Visit[]) {
  const totals = new Map<string, Summary>()
  for (const v of items) {
    const r = byId.get(v.regionId)
    if (!r?.parentId || v.unresolved) continue
    for (const key of [r.id, r.parentId]) {
      const prev = totals.get(key)
      totals.set(key, {
        kind: prev && rank[prev.kind] > rank[v.kind] ? prev.kind : v.kind,
        count: (prev?.count ?? 0) + 1,
      })
    }
  }
  return totals
}
export function ancestorsMatch(v: Visit, r: Region) {
  return v.regionId === r.id || byId.get(v.regionId)?.parentId === r.id
}
export function dateText(s: string | null) {
  if (!s) return t('날짜 모름', '日付不明', 'Unknown date')
  if (language === 'ko') return s.replaceAll('-', '. ') + '.'
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(s + 'T00:00:00Z')
  )
}
