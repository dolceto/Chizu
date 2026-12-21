export const seed = 20261221
export const workloads = [
  { name: 'seoul-1k', size: 1000 },
  { name: 'seoul-10k', size: 10000 },
  { name: 'seoul-100k', size: 100000 },
  { name: 'seoul-repeat', size: 100000, unique: 1000, geojson: true },
  { name: 'tokyo-1k', size: 1000 },
  { name: 'tokyo-10k', size: 10000 },
  { name: 'tokyo-100k', size: 100000 },
]

export function fixture({ name, size, unique = size, geojson = false }) {
  let state = seed
  function random() {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 4294967296
  }
  const jp = name.startsWith('tokyo')
  const sample = Array.from({ length: unique }, () =>
    jp
      ? [139.6 + 0.35 * random(), 35.56 + 0.24 * random()]
      : [126.76 + 0.43 * random(), 37.42 + 0.29 * random()]
  )
  const points = Array.from({ length: size }, (_, i) => sample[i % unique])
  const text = geojson
    ? JSON.stringify({ type: 'LineString', coordinates: points })
    : 'lng,lat\n' + points.map((p) => p.join(',')).join('\n')
  return { text, csv: !geojson }
}

// Alternate the first engine to balance warm caches and run order.
export async function compare(run) {
  const times = { typescript: [], wasm: [] }
  for (let i = 0; i < 10; i++) {
    const order = Object.keys(times)
    if (i % 2) order.reverse()
    for (const engine of order) {
      const elapsed = await run(engine)
      if (i >= 2) times[engine].push(Number(elapsed.toFixed(2)))
    }
  }
  const median = (values) => {
    const v = [...values].sort((a, b) => a - b)
    return Number(((v[3] + v[4]) / 2).toFixed(2))
  }
  const ts = median(times.typescript)
  const wasm = median(times.wasm)
  return { ts, wasm, ratio: Number((ts / wasm).toFixed(2)), times }
}
