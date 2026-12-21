import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { initSync, Scan } from '../rust/pkg/chizu_spatial.js'
import { boundaryVersion } from '../src/boundaries.ts'
import { classify, decodeShapes, indexShapes, parseLocations } from '../src/spatial.ts'
import { classifyWasm, packPoints, packPolygons } from '../src/spatialWasm.ts'
import { sampleInterior } from './interior.mjs'
import { fixture, workloads } from './spatial-workloads.mjs'

initSync({ module: readFileSync('rust/pkg/chizu_spatial_bg.wasm') })
const dir = 'public/lookup/' + boundaryVersion + '/'
const load = (key) => decodeShapes(JSON.parse(readFileSync(dir + key + '.json', 'utf8')))

function checkEveryPoint(shapes, points) {
  const locate = indexShapes(shapes)
  const ids = new Map()
  const scan = new Scan(packPoints(points))
  try {
    scan.select(-180, -90, 180, 90)
    scan.resolve(packPolygons(shapes, ids))
    const distinct = new Map()
    for (const p of points) {
      const k = p.join(',')
      const item = distinct.get(k)
      if (item) item.n++
      else distinct.set(k, { p, n: 1 })
    }
    const rows = scan.results()
    assert.equal(rows.length, distinct.size * 2)
    let i = 0
    for (const { p, n } of distinct.values()) {
      const found = locate(p)
      assert.equal(rows[i++], found === null ? -1 : found ? ids.get(found) : 0, String(p))
      assert.equal(rows[i++], n)
    }
  } finally {
    scan.free()
  }
}

test('WASM and TypeScript give the same IDs for every region, vertices and points next to edges', () => {
  let n = 0
  for (const file of readdirSync(dir).filter((s) => s.endsWith('.json'))) {
    const shapes = load(file.slice(0, -5))
    const points = shapes.flatMap((shape) => {
      const [x, y] = shape.polygons[0][0][0]
      return [sampleInterior(shape), [x, y], [x - 1e-10, y], [x + 1e-10, y]]
    })
    checkEveryPoint(shapes, points)
    n += shapes.length
  }
  assert.equal(n, 2154)
})

test('Every point in the two 100k CSV workloads has the same region ID in both indexes', async () => {
  for (const scenario of workloads.filter((w) => w.size === 100000 && !w.geojson)) {
    const input = parseLocations(fixture(scenario).text, true)
    assert.equal(input.points.length, scenario.size)
    const shapes = []
    await classify(input, (key) => {
      const shard = load(key)
      shapes.push(...shard)
      return shard
    })
    checkEveryPoint(shapes, input.points)
  }
})

test('WASM groups repeats, holes, overlaps, duplicate parts, and shared edges like the TS reference', () => {
  const box = (a, b) => [
    [a, a],
    [b, a],
    [b, b],
    [a, b],
    [a, a],
  ]
  const shapes = [
    { id: 'A', polygons: [[box(0, 6), box(2, 3)], [box(20, 22)]] },
    { id: 'B', polygons: [[box(4, 10)]] },
    { id: 'B', polygons: [[box(8, 10)]] },
    {
      id: 'C',
      polygons: [
        [
          [
            [0, 0],
            [5, 5],
            [0, 10],
            [0, 0],
          ],
        ],
      ],
    },
  ]
  checkEveryPoint(shapes, [
    [1, 1],
    [2.5, 2.5],
    [21, 21],
    [6, 3],
    [5, 5],
    [9, 9],
    [9, 9],
    [1, 0],
    [0, -0],
    [0, 0],
    [3, 3 + 1e-14],
    [3, 3 - 1e-14],
    [35, -80],
  ])
})

test('Both engines agree on grouping, progress, conflicting shards, gaps and failures', async () => {
  const csv = readFileSync('public/sample.csv', 'utf8')
  const input = parseLocations(csv + '\ninvalid,4\n', true)
  const seam = [136.68135581618802, 35.1281336534554]
  const overlap = (key) => [
    {
      id: key + '001',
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
  const unavailable = () => {
    throw new Error('missing')
  }
  const pair = { points: [seam, seam], invalid: 0 }
  for (const [data, read] of [
    [input, load],
    [input, unavailable],
    [pair, overlap],
    [pair, (k) => (k === 'JP-23' ? unavailable() : overlap(k))],
    [pair, load],
    [input, () => []],
    [{ points: [], invalid: 2 }, load],
  ]) {
    const a = [],
      b = []
    const actual = await classifyWasm(data, read, (p) => a.push(p))
    assert.deepEqual(actual, await classify(data, read, (p) => b.push(p)))
    assert.deepEqual(a, b)
    assert.equal(a.at(-1), 100)
  }
})
