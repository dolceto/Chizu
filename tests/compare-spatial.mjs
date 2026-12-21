import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { cpus } from 'node:os'
import { version, stdout, stderr } from 'node:process'
import { initSync } from '../rust/pkg/chizu_spatial.js'
import { classifyWasm } from '../src/spatialWasm.ts'
import { boundaryVersion } from '../src/boundaries.ts'
import { classify, parseLocations, decodeShapes } from '../src/spatial.ts'
import { workloads, fixture, compare, seed } from './spatial-workloads.mjs'

const module = readFileSync('rust/pkg/chizu_spatial_bg.wasm')
initSync({ module })
const load = (key) =>
  decodeShapes(
    JSON.parse(readFileSync('public/lookup/' + boundaryVersion + '/' + key + '.json', 'utf8'))
  )
const engines = { typescript: classify, wasm: classifyWasm }

async function measure(scenario) {
  const { text, csv } = fixture(scenario)
  const input = parseLocations(text, csv)
  const maps = new Map()
  const expected = await classify(input, (key) => {
    const shapes = load(key)
    maps.set(key, shapes)
    return shapes
  })
  assert.equal(expected.invalid + expected.unavailable, 0)
  assert.equal(expected.total, scenario.size)
  const time = async (engine, ready) => {
    const start = performance.now()
    const result = await engines[engine](
      ready ? input : parseLocations(text, csv),
      ready ? (k) => maps.get(k) : load
    )
    const elapsed = performance.now() - start
    assert.deepEqual(result, expected)
    return elapsed
  }
  const ready = await compare((engine) => time(engine, true))
  maps.clear()
  const full = await compare((engine) => time(engine, false))
  return {
    name: scenario.name,
    regions: expected.matches.length,
    outside: expected.outside,
    ready,
    full,
  }
}
const results = []
for (const scenario of workloads) {
  const entry = await measure(scenario)
  results.push(entry)
  stderr.write(
    entry.name +
      '  ' +
      entry.ready.ts +
      ' / ' +
      entry.ready.wasm +
      '   ' +
      entry.full.ts +
      ' / ' +
      entry.full.wasm +
      ' ms\n'
  )
}
stdout.write(
  JSON.stringify(
    { node: version, cpu: cpus()[0].model, boundaryVersion, seed, wasmBytes: module.length, results },
    null,
    2
  ) + '\n'
)
