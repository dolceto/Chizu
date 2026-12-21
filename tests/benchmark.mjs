import { inPolygon, sampleInterior } from './interior.mjs'
import assert from 'node:assert/strict'
import { boundaryVersion } from '../src/boundaries.ts'
import { readFileSync, readdirSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import console from 'node:console'
import { version } from 'node:process'
import { decodeShapes, indexShapes, parseLocations, classify } from '../src/spatial.ts'
import { byId } from '../src/domain.ts'

const dir = 'public/lookup/' + boundaryVersion + '/'
const load = (key) => decodeShapes(JSON.parse(readFileSync(dir + key + '.json', 'utf8')))
const cases = []
for (const file of readdirSync(dir)
  .filter((s) => s.endsWith('.json'))
  .sort()) {
  const shapes = load(file.slice(0, -5))
  const locate = indexShapes(shapes)
  for (const shape of shapes) {
    assert.ok(byId.has(shape.id))
    const point = sampleInterior(shape)
    assert.equal(locate(point), shape.id, shape.id)
    cases.push(point)
  }
}
assert.equal(cases.length, 2154)
const all = await classify({ points: cases, invalid: 0 }, load)
assert.equal(all.matches.length, 2154)
assert.ok(all.matches.every((m) => m.count === 1))
assert.equal(all.ambiguous, 0)
assert.equal(all.unavailable + all.outside + all.invalid, 0)
assert.ok(all.matches.some((m) => m.regionId === 'JP-23232'))
let seed = 20261221
function random() {
  seed = (1664525 * seed + 1013904223) >>> 0
  return seed / 4294967296
}
const points = Array.from({ length: 100000 }, () => [126.76 + 0.43 * random(), 37.42 + 0.29 * random()])
const seoul = load('KR-11')
const subset = points.slice(0, 2000)
const reference = subset.map(
  (p) => seoul.find((s) => s.polygons.some((poly) => inPolygon(p, poly)))?.id ?? ''
)
const locate = indexShapes(seoul)
assert.deepEqual(subset.map(locate), reference)
const csv = 'lng,lat\n' + points.map((p) => p.join(',')).join('\n')
const runs = []
let result
for (let i = 0; i < 5; i++) {
  const start = performance.now()
  result = await classify(parseLocations(csv, true), load)
  runs.push(Math.round(performance.now() - start))
}
const classified = result.matches.reduce((n, m) => n + m.count, 0)
assert.equal(classified + result.outside + result.ambiguous, points.length)
assert.equal(result.unavailable, 0)
assert.equal(result.invalid, 0)
const median = [...runs].sort((a, b) => a - b)[2]
console.log(
  JSON.stringify(
    {
      node: version,
      seed: 20261221,
      interiorSamples: cases.length,
      assigned: all.matches.length,
      overlap: all.ambiguous,
      seoulReferenceMatches: subset.length,
      points: points.length,
      classified,
      areas: result.matches.length,
      ambiguous: result.ambiguous,
      outside: result.outside,
      runsMs: runs,
      medianMs: median,
    },
    null,
    2
  )
)
