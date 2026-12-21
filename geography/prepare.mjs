import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { argv } from 'node:process'
import { gzipSync } from 'node:zlib'
import { geoArea } from 'd3-geo'
import { topology } from 'topojson-server'
import { presimplify, simplify } from 'topojson-simplify'
import { feature, quantize } from 'topojson-client'

const [directory, target] = argv.slice(2)
mkdirSync(target + '/lookup', { recursive: true })
mkdirSync(target + '/display', { recursive: true })
const write = (name, value) =>
  writeFileSync(target + '/' + name + '.json.gz', gzipSync(JSON.stringify(value)))
const polygons = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
function signed(ring) {
  return ring.slice(1).reduce((a, [x, y], i) => a + ring[i][0] * y - ring[i][1] * x, 0)
}
function restore(poly, original) {
  return poly.map((coords, i) => {
    const points = coords.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)])
    // Keep a small outline when simplifying an isolated island collapses the entire ring.
    let ring = points
    if (Math.abs(signed(points)) < 1e-11) {
      const step = Math.ceil(original[i].length / 12)
      const outline = original[i].filter((_, j) => j % step === 0 || j === original[i].length - 1)
      ring = Math.abs(signed(outline)) < 1e-11 ? original[i] : outline
    }
    const clockwise = geoArea({ type: 'Polygon', coordinates: [ring] }) < 2 * Math.PI
    return clockwise === (i === 0) ? ring : [...ring].reverse()
  })
}

function prepare(key, data) {
  const national = key.length === 2
  // Shared borders are encoded once. Only the drawing is simplified.
  const topo = topology({ data })
  if (!national) {
    const exact = quantize(topo, { scale: [1e-9, 1e-9], translate: [0, 0] })
    write('lookup/' + key, exact)
  }
  const reduced = simplify(presimplify(topo), national ? 0.000015 : 0.0000004)
  const items = feature(reduced, reduced.objects.data).features.map(
    ({ id, geometry, properties }, i) => {
      const raw = polygons(data.features[i].geometry)
      assert.equal(raw.length, polygons(geometry).length)
      const sizes = raw.map(([ring]) => Math.abs(signed(ring)))
      const largest = Math.max(...sizes)
      const coordinates = polygons(geometry)
        .map((poly, j) =>
          sizes[j] === largest || sizes[j] >= (national ? 2e-5 : 2e-7) ? restore(poly, raw[j]) : null
        )
        .filter(Boolean)
      return { type: 'Feature', id, properties, geometry: { type: 'MultiPolygon', coordinates } }
    }
  )
  write('display/' + key, { bbox: topo.bbox, features: items })
}

for (const file of readdirSync(directory).sort()) {
  if (!/^(KR|JP)(-\d\d)?\.json$/.test(file)) continue
  prepare(file.slice(0, -5), JSON.parse(readFileSync(directory + '/' + file)))
}
