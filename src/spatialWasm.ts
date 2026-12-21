import init, { Scan } from '../rust/pkg/chizu_spatial.js'
import coverage from './coverage.json' with { type: 'json' }
import type { classify, Point, ScanResult, Shape } from './spatial.ts'

export async function initialize() {
  await init({ module_or_path: new URL('../rust/pkg/chizu_spatial_bg.wasm', import.meta.url) })
  return classifyWasm
}

export function packPoints(points: Point[]) {
  const buffer = new Float64Array(points.length * 2)
  for (let i = 0; i < points.length; i++) {
    buffer[2 * i] = points[i][0]
    buffer[2 * i + 1] = points[i][1]
  }
  return buffer
}

// One transfer per shard. Each part has [region, ring count, point count, x, y, ...].
export function packPolygons(shapes: Shape[], ids: Map<string, number>) {
  let size = 0
  for (const shape of shapes) {
    for (const polygon of shape.polygons) {
      size += 2
      for (const ring of polygon) size += 1 + 2 * ring.length
    }
  }
  const packed = new Float64Array(size)
  let pos = 0
  for (const { id, polygons } of shapes) {
    const code = ids.get(id) ?? ids.size + 1
    ids.set(id, code)
    for (const polygon of polygons) {
      packed[pos++] = code
      packed[pos++] = polygon.length
      for (const ring of polygon) {
        packed[pos++] = ring.length
        for (const point of ring) {
          packed[pos++] = point[0]
          packed[pos++] = point[1]
        }
      }
    }
  }
  return packed
}

function summarize(
  rows: Int32Array,
  ids: Map<string, number>,
  total: number,
  invalid: number
): ScanResult {
  const names = [...ids.keys()]
  const counts = new Map<string, number>()
  let outside = 0,
    ambiguous = 0,
    unavailable = 0
  for (let i = 0; i < rows.length; i += 2) {
    const code = rows[i],
      count = rows[i + 1]
    if (code === -2) unavailable += count
    else if (code === -1) ambiguous += count
    else if (code === 0) outside += count
    else {
      const name = names[code - 1]
      if (!name) throw new Error('Invalid WASM region index')
      counts.set(name, (counts.get(name) ?? 0) + count)
    }
  }
  const matches = Array.from(counts, ([regionId, count]) => ({ regionId, count }))
  return { matches, total, invalid, outside, ambiguous, unavailable }
}

export const classifyWasm: typeof classify = async ({ points, invalid }, load, progress) => {
  const scan = new Scan(packPoints(points))
  const ids = new Map<string, number>()
  const scopes = Object.entries(coverage)
  try {
    for (const [i, [key, [left, bottom, right, top]]] of scopes.entries()) {
      if (scan.select(left, bottom, right, top)) {
        try {
          const shapes = await load(key)
          if (!shapes.length || shapes.some((s) => !s.id.startsWith(key) || !s.polygons.length))
            throw new Error('Invalid map shard')
          scan.resolve(packPolygons(shapes, ids))
        } catch {
          scan.missing()
        }
      }
      progress?.(((i + 1) / scopes.length) * 100)
    }
    return summarize(scan.results(), ids, points.length + invalid, invalid)
  } finally {
    scan.free()
  }
}
