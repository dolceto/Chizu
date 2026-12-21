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
export function inPolygon(point, [outer, ...holes]) {
  return contains(point, outer) && !holes.some((hole) => contains(point, hole))
}
function area(ring) {
  let sum = 0
  for (let i = 1; i < ring.length; i++) sum += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1]
  return Math.abs(sum)
}
export function sampleInterior(shape) {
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
