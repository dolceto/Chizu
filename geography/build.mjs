import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { URL } from 'node:url'
import assert from 'node:assert/strict'
import { toRomaji } from 'wanakana'
import namesByCode from './names.json' with { type: 'json' }
import { geoArea } from 'd3-geo'
import { topology } from 'topojson-server'
import { presimplify, simplify } from 'topojson-simplify'
import { feature } from 'topojson-client'
import { getMunicipalityNameKo } from './japaneseToKorean.ts'
import { MUNICIPALITY_KANA } from './municipalityKana.ts'
import { getPrefectureNameKo } from './prefectureNames.ts'

const inputs = (name) => JSON.parse(readFileSync(new URL(name + '.json', import.meta.url))).features
const catalog = []
const groups = new Map()
const parents = new Set()
const shortKR =
  '서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ')
const names = { 32: '강원특별자치도', 35: '전북특별자치도' }
const special = { 小笠原村: '오가사와라촌', 大島町: '오시마정', 対馬市: '쓰시마시' }

function romanize(local) {
  if (namesByCode.wards[local]) return namesByCode.wards[local]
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
function koreanEnglish(code, name, en) {
  if (code === '23030') return 'Michuhol-gu'
  if (name === '철원군') return 'Cheorwon-gun'
  if (en === 'Sejongsi') return 'Sejong'
  if (name.includes(' ')) {
    if (name.startsWith('창원시')) return 'Changwon ' + en.replace(/gu$/, '-gu')
    if (name.startsWith('포항시')) return 'Pohang ' + en
    return en.replace(/si([a-z])/, (_, s) => ' ' + s.toUpperCase()).replace(/gu$/, '-gu')
  }
  return en.replace(/(?<!-)si$/, '-si').replace(/(?<!-)gun$/, '-gun')
}

function add(country, code, name, native, short, extra, geometry, romanized) {
  const id = country + '-' + code
  const parentId = code.length === 2 ? null : id.slice(0, 5)
  if (parentId) assert(parents.has(parentId), id)
  const en =
    romanized ??
    (country === 'KR'
      ? koreanEnglish(code, name, extra[1])
      : extra[0].normalize('NFD').replace(/\p{M}/gu, ''))
  const ja = country === 'JP' ? native : namesByCode.kr[code]
  assert(ja && en, id)
  const aliases = [...new Set([name, short, ja, en, ...extra].filter(Boolean))].join('|')
  catalog.push({ id, country, parentId, name, short, aliases, ja, en })
  if (!parentId) parents.add(id)
  const key = parentId ?? country
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push({ type: 'Feature', id, properties: {}, geometry })
}

inputs('sido').forEach(({ properties: p, geometry }, i) => {
  add('KR', p.code, names[p.code] ?? p.name, '', shortKR[i], [p.name, p.name_eng], geometry)
})
for (const { properties: p, geometry } of inputs('sigungu')) {
  const name = p.code === '23030' ? '미추홀구' : p.name.replace(/^(.{2,}?시)(.+구)$/, '$1 $2')
  add('KR', p.code, name, '', name.split(' ').at(-1), [p.name, p.name_eng], geometry)
}
for (const { properties: p, geometry } of inputs('prefectures').sort((a, b) =>
  a.properties.code.localeCompare(b.properties.code)
)) {
  const name = getPrefectureNameKo(p.name)
  add(
    'JP',
    p.code,
    name,
    p.name,
    name === '홋카이도' ? name : name.replace(/[도부현]$/, ''),
    [p.name_eng],
    geometry
  )
}
for (const { properties: p, geometry } of inputs('municipalities')) {
  const { N03_007: code, N03_003: city, N03_004: local } = p
  if (!code) {
    assert.equal(local, '所属未定地')
    continue
  }
  const nativeCity = city?.endsWith('市') || local === '泊村' ? city : ''
  const short = special[local] ?? getMunicipalityNameKo(local)
  const name = nativeCity
    ? ({ 古宇郡: '후루우군', 国後郡: '구나시리군' }[nativeCity] ?? getMunicipalityNameKo(nativeCity)) +
      ' ' +
      short
    : short
  add(
    'JP',
    code,
    name,
    nativeCity + local,
    short,
    [local, MUNICIPALITY_KANA[local], getMunicipalityNameKo(local)],
    geometry,
    [nativeCity, local].filter(Boolean).map(romanize).join(' ')
  )
}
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
assert.equal(groups.size, 66)
assert.equal(catalog.length, 17 + 47 + 250 + 1902)
mkdirSync('public/maps', { recursive: true })
writeFileSync('src/regions.json', JSON.stringify(catalog))

// Simplify common borders together. Preserve even tiny islands and make outer rings clockwise for D3.
function signed(ring) {
  return ring.slice(1).reduce((a, [x, y], i) => a + ring[i][0] * y - ring[i][1] * x, 0)
}
function restore(poly, original) {
  return poly.map((coords, i) => {
    const points = coords.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)])
    const ring = Math.abs(signed(points)) < 1e-11 ? original[i] : points
    // D3 uses spherical winding. A nearly collinear coastal sliver can flip on the sphere.
    const clockwise = geoArea({ type: 'Polygon', coordinates: [ring] }) < 2 * Math.PI
    return clockwise === (i === 0) ? ring : [...ring].reverse()
  })
}
const polygons = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
// Keep unsimplified geometry separate so display simplification cannot move an imported point.
mkdirSync('public/lookup', { recursive: true })
const coverage = {}
for (const [key, features] of groups) {
  if (key.length > 2) {
    const shapes = features.map((f) => ({ id: f.id, polygons: polygons(f.geometry) }))
    const box = [Infinity, Infinity, -Infinity, -Infinity]
    for (const { polygons: parts } of shapes)
      for (const [ring] of parts)
        for (const [x, y] of ring) {
          box[0] = Math.min(box[0], x)
          box[1] = Math.min(box[1], y)
          box[2] = Math.max(box[2], x)
          box[3] = Math.max(box[3], y)
        }
    coverage[key] = box
    writeFileSync('public/lookup/' + key + '.json', JSON.stringify(shapes))
  }
  const arcs = topology({ data: { type: 'FeatureCollection', features } })
  const simplified = simplify(presimplify(arcs), key.length === 2 ? 0.000015 : 0.0000004)
  const data = feature(simplified, simplified.objects.data).features.map(({ id, geometry }, index) => {
    const raw = polygons(features[index].geometry)
    const coordinates = polygons(geometry).map((poly, i) => restore(poly, raw[i]))
    assert.equal(coordinates.length, raw.length)
    return { id, type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } }
  })
  writeFileSync(
    'public/maps/' + key + '.json',
    JSON.stringify({ type: 'FeatureCollection', features: data })
  )
}
writeFileSync('src/coverage.json', JSON.stringify(coverage))
