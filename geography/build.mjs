import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { URL } from 'node:url'
import assert from 'node:assert/strict'
import { toRomaji } from 'wanakana'
import names from './names.json' with { type: 'json' }
import { boundaryVersion } from '../src/boundaries.ts'
import { getMunicipalityNameKo } from './japaneseToKorean.ts'
import { MUNICIPALITY_KANA } from './municipalityKana.ts'
import { getPrefectureNameKo } from './prefectureNames.ts'

const catalog = []
const coverage = {}
const special = { 小笠原村: '오가사와라촌', 大島町: '오시마정', 対馬市: '쓰시마시' }
const merged = {
  22138: ['中区', '東区', '西区', '南区'],
  22139: ['浜北区'],
}
function romanize(local) {
  if (names.wards[local]) return names.wards[local]
  if (local === '古宇郡') return 'Furuu'
  if (local === '国後郡') return 'Kunashiri'
  const suffix = { 市: /し$/, 区: /く$/, 町: /(まち|ちょう)$/, 村: /(むら|そん)$/ }[local.at(-1)]
  const kana = MUNICIPALITY_KANA[local]
  assert(kana, local)
  const ascii = toRomaji(kana.replace(suffix, ''))
    .replace(/ou/g, 'o')
    .replace(/oo/g, 'o')
    .replace(/uu/g, 'u')
  return ascii[0].toUpperCase() + ascii.slice(1)
}

function localize(country, code, { name, city }) {
  if (country === 'KR') {
    const [ja, en, short, ...extra] = names.kr[code]
    return [name.replace(/^(.{2,}?시)(.+구)$/, '$1 $2'), short, ja, en, ...extra]
  }
  if (code.length === 2) {
    const ko = getPrefectureNameKo(name)
    return [ko, ko === '홋카이도' ? ko : ko.replace(/[도부현]$/, ''), name, names.prefectures[code]]
  }
  const short = special[name] ?? getMunicipalityNameKo(name)
  const prefix =
    { 古宇郡: '후루우군', 国後郡: '구나시리군' }[city] ?? (city && getMunicipalityNameKo(city))
  const ko = prefix ? prefix + ' ' + short : short
  const en = [city, name].filter(Boolean).map(romanize).join(' ')
  const old = (merged[code] ?? []).flatMap((ward) => [
    city + ward,
    prefix + ' ' + getMunicipalityNameKo(ward),
    'Hamamatsu ' + romanize(ward),
  ])
  return [
    ko,
    short,
    city + name,
    en,
    name,
    MUNICIPALITY_KANA[name],
    getMunicipalityNameKo(name),
    ...old,
    ...(name === '檮原町' ? ['梼原町'] : []),
  ]
}

const read = (folder, key) =>
  gunzipSync(readFileSync(new URL(folder + '/' + key + '.json.gz', import.meta.url)))
const maps = 'public/maps/' + boundaryVersion
const lookup = 'public/lookup/' + boundaryVersion
mkdirSync(maps, { recursive: true })
mkdirSync(lookup, { recursive: true })

function emit(scope) {
  const { features, bbox } = JSON.parse(read('display', scope))
  const country = scope.slice(0, 2)
  const parentId = scope.length === 2 ? null : scope
  if (parentId) {
    coverage[scope] = bbox
    writeFileSync(lookup + '/' + scope + '.json', read('lookup', scope))
  }
  const data = features.map(({ id, geometry, properties }) => {
    assert(id.startsWith(scope) && id.length === (parentId ? 8 : 5), id)
    const [name, short, ja, en, ...extra] = localize(country, id.slice(3), properties)
    assert(name && short && ja && en, id)
    const aliases = [...new Set([name, short, ja, en, ...extra].filter(Boolean))].join('|')
    catalog.push({ id, country, parentId, name, short, aliases, ja, en })
    return { type: 'Feature', id, properties: {}, geometry }
  })
  writeFileSync(
    maps + '/' + scope + '.json',
    JSON.stringify({ type: 'FeatureCollection', features: data })
  )
  if (!parentId) for (const { id } of data) emit(id)
}
emit('KR')
emit('JP')
// Different towns can share an English reading even within the same prefecture.
const readings = new Map()
for (const r of catalog.filter((r) => r.country === 'JP' && r.parentId)) {
  const key = r.parentId + ' ' + r.en
  readings.set(key, [...(readings.get(key) ?? []), r])
}
for (const same of readings.values()) {
  if (same.length < 2) continue
  for (const r of same) {
    const kind = { 市: 'City', 村: 'Village', 町: 'Town', 区: 'Ward' }[r.ja.at(-1)]
    const area = { 江差町: ' (Hiyama)', 枝幸町: ' (Soya)' }[r.ja] ?? ''
    r.en += ' ' + kind + area
    r.aliases += '|' + r.en
  }
}
assert.equal(new Set(catalog.map((r) => r.parentId + ' ' + r.en)).size, catalog.length)
assert.equal(new Set(catalog.map((r) => r.id)).size, catalog.length)
assert.equal(Object.keys(coverage).length, 16 + 47)
assert.equal(catalog.length, 16 + 47 + 256 + 1898)
writeFileSync('src/regions.json', JSON.stringify(catalog))
writeFileSync('src/coverage.json', JSON.stringify(coverage))
