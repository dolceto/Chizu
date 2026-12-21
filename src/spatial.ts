import { csvParseRows } from 'd3-dsv'
import { feature } from 'topojson-client'
import Flatbush from 'flatbush'
import inside from 'point-in-polygon-hao'
import coverage from './coverage.json' with { type: 'json' }

export type Point = [number, number]
export type Shape = { id: string; polygons: number[][][][] }
export type ScanResult = {
  matches: { regionId: string; count: number }[]
  total: number
  invalid: number
  outside: number
  ambiguous: number
  unavailable: number
}
const limit = 100000
export function parseLocations(raw: string, csv: boolean) {
  const points: Point[] = []
  let invalid = 0
  function add(x: unknown, y: unknown) {
    if (points.length + invalid >= limit) throw new RangeError()
    if (
      typeof x !== 'number' ||
      typeof y !== 'number' ||
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      Math.abs(x) > 180 ||
      Math.abs(y) > 90
    ) {
      invalid++
      return
    }
    points.push([x, y])
  }
  const text = raw.replace(/^\uFEFF/, '').trim()
  if (csv) {
    let lat = -1,
      lng = -1
    const number = (v: string) =>
      /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v?.trim()) ? Number(v) : NaN
    csvParseRows(text, (row, index) => {
      if (!index) {
        const cols = row.map((v) => v.trim().toLowerCase())
        const y = cols.filter((v) => ['latitude', 'lat'].includes(v))
        const x = cols.filter((v) => ['longitude', 'lng', 'lon'].includes(v))
        if (x.length !== 1 || y.length !== 1) throw new SyntaxError()
        lat = cols.indexOf(y[0])
        lng = cols.indexOf(x[0])
      } else if (row.length > 1 || row[0]?.trim()) add(number(row[lng]), number(row[lat]))
      return null
    })
  } else {
    function point(v: unknown) {
      if (Array.isArray(v)) add(v[0], v[1])
      else add(null, null)
    }
    function walk(value: unknown, depth = 0) {
      if (!value || typeof value !== 'object' || depth > 10) throw new SyntaxError()
      const data = value as Record<string, unknown>
      const c = data.coordinates
      if (data.type === 'Feature') return walk(data.geometry, depth + 1)
      if (data.type === 'FeatureCollection' || data.type === 'GeometryCollection') {
        const entries = data.type === 'FeatureCollection' ? data.features : data.geometries
        if (!Array.isArray(entries)) throw new SyntaxError()
        for (const item of entries) walk(item, depth + 1)
      } else if (data.type === 'Point') point(c)
      else if ((data.type === 'MultiPoint' || data.type === 'LineString') && Array.isArray(c))
        c.forEach(point)
      else if (data.type === 'MultiLineString' && Array.isArray(c)) {
        for (const line of c) {
          if (!Array.isArray(line)) throw new SyntaxError()
          line.forEach(point)
        }
      } else throw new SyntaxError()
    }
    walk(JSON.parse(text))
  }
  if (!points.length && !invalid) throw new SyntaxError()
  return { points, invalid }
}

export function decodeShapes(data: Parameters<typeof feature>[0]): Shape[] {
  const collection = data.objects.data
  if (collection?.type !== 'GeometryCollection') throw new SyntaxError()
  return feature(data, collection).features.map(({ id, geometry }) => {
    if (typeof id !== 'string' || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon'))
      throw new SyntaxError()
    return { id, polygons: geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates }
  })
}

export function indexShapes(shapes: Shape[]) {
  const parts = shapes.flatMap((s) => s.polygons.map((polygon) => ({ id: s.id, polygon })))
  const tree = new Flatbush(parts.length)
  for (const {
    polygon: [ring],
  } of parts) {
    let left = Infinity,
      bottom = Infinity,
      right = -Infinity,
      top = -Infinity
    for (const [x, y] of ring) {
      left = Math.min(left, x)
      right = Math.max(right, x)
      bottom = Math.min(bottom, y)
      top = Math.max(top, y)
    }
    tree.add(left, bottom, right, top)
  }
  tree.finish()
  return function locate(point: Point): string | null {
    const [x, y] = point
    let id = ''
    for (const i of tree.search(x, y, x, y)) {
      const part = parts[i]
      const hit = inside(point, part.polygon)
      if (hit === 0 || (hit && id && part.id !== id)) return null
      if (hit) id = part.id
    }
    return id
  }
}

// Null means an edge or overlap. Never break ties by file order.
export async function classify(
  input: ReturnType<typeof parseLocations>,
  load: (key: string) => Promise<Shape[]>,
  progress?: (n: number) => void
): Promise<ScanResult> {
  const { points, invalid } = input
  const out: ScanResult = {
    matches: [],
    total: points.length + invalid,
    invalid,
    outside: 0,
    ambiguous: 0,
    unavailable: 0,
  }
  const unique = new Map<string, { p: Point; n: number; id: string | null; missing: boolean }>()
  for (const p of points) {
    const key = p.join(',')
    const before = unique.get(key)
    if (before) before.n++
    else unique.set(key, { p, n: 1, id: '', missing: false })
  }
  const rows = [...unique.values()]
  const scopes = Object.entries(coverage)
  for (const [i, [key, [left, bottom, right, top]]] of scopes.entries()) {
    const candidates = rows.filter(({ p: [x, y] }) => left <= x && x <= right && bottom <= y && y <= top)
    if (candidates.length) {
      try {
        const shapes = await load(key)
        if (!shapes.length || shapes.some((s) => !s.id.startsWith(key) || !s.polygons.length))
          throw new Error()
        const locate = indexShapes(shapes)
        for (const item of candidates) {
          const id = locate(item.p)
          if (id === null || (item.id && id && id !== item.id)) item.id = null
          else if (item.id === '') item.id = id
        }
      } catch {
        for (const item of candidates) item.missing = true
      }
    }
    progress?.(((i + 1) / scopes.length) * 100)
  }
  const counts = new Map<string, number>()
  for (const { id, n, missing } of rows) {
    if (missing) out.unavailable += n
    else if (id === null) out.ambiguous += n
    else if (!id) out.outside += n
    else counts.set(id, (counts.get(id) ?? 0) + n)
  }
  out.matches = Array.from(counts, ([regionId, count]) => ({ regionId, count }))
  return out
}
