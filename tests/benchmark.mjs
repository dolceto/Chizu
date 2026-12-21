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
// A separate ray-crossing implementation supplies non-boundary reference cases.
function contains([x, y], ring) {
  let hit = false
  for (let i = 1; i < ring.length; i++) {
    const [x0, y0] = ring[i - 1],
      [x1, y1] = ring[i]
    if (y0 > y !== y1 > y && x < ((x1 - x0) * (y - y0)) / (y1 - y0) + x0) hit = !hit
  }
  return hit
}
function inPolygon(point, [outer, ...holes]) {
  return contains(point, outer) && !holes.some((hole) => contains(point, hole))
}
function area(ring) {
  let sum = 0
  for (let i = 1; i < ring.length; i++) sum += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1]
  return Math.abs(sum)
}
function sampleInterior(shape) {
  const parts = shape.polygons
    .map((rings) => ({ rings, area: area(rings[0]) }))
    .sort((a, b) => b.area - a.area)
  for (const { rings } of parts) {
    let left = Infinity,
      bottom = Infinity,
      right = -Infinity,
      top = -Infinity
    for (const [x, y] of rings[0]) {
      left = Math.min(left, x)
      bottom = Math.min(bottom, y)
      right = Math.max(right, x)
      top = Math.max(top, y)
    }
    const width = right - left,
      height = top - bottom
    for (const n of [1, 5, 17, 51])
      for (let i = 0; i < n * n; i++) {
        const point = [
          left + (((i % n) + 0.5) * width) / n,
          bottom + ((Math.floor(i / n) + 0.5) * height) / n,
        ]
        if (inPolygon(point, rings)) return point
      }
  }
  throw new Error(shape.id)
}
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
