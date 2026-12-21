use robust::{Coord, orient2d};
use rstar::{AABB, RTree, RTreeObject};
use std::collections::HashMap;
use wasm_bindgen::prelude::*;

#[cfg(test)]
mod tests;

const OUTSIDE: i32 = 0;
const AMBIGUOUS: i32 = -1;
const UNAVAILABLE: i32 = -2;
const BAD_SHAPE: &str = "Invalid polygon data";

type Point = [f64; 2];

struct Row {
    point: Point,
    count: i32,
    region: i32,
}

struct Polygon<'a> {
    region: i32,
    bounds: AABB<Point>,
    rings: Vec<&'a [f64]>,
}

impl RTreeObject for Polygon<'_> {
    type Envelope = AABB<Point>;

    fn envelope(&self) -> Self::Envelope {
        self.bounds
    }
}

fn header(input: &mut &[f64]) -> Result<usize, String> {
    let (&n, tail) = input.split_first().ok_or(BAD_SHAPE)?;
    if n < 1. || n > i32::MAX as f64 || n.fract() != 0. {
        return Err(BAD_SHAPE.into());
    }
    *input = tail;
    Ok(n as usize)
}

// Each polygon starts with its 1-based region number and ring count.
// Each ring starts with its point count followed by interleaved x,y pairs.
fn decode(mut data: &[f64]) -> Result<RTree<Polygon<'_>>, String> {
    let mut polygons = Vec::new();
    while !data.is_empty() {
        let region = header(&mut data)? as i32;
        let count = header(&mut data)?;
        let mut rings = Vec::new();
        for _ in 0..count {
            let n = header(&mut data)?;
            let (ring, rest) = data.split_at_checked(n * 2).ok_or(BAD_SHAPE)?;
            if n < 4 || ring[..2] != ring[ring.len() - 2..] || ring.iter().any(|v| !v.is_finite()) {
                return Err(BAD_SHAPE.into());
            }
            rings.push(ring);
            data = rest;
        }
        let (mut left, mut bottom, mut right, mut top) = (
            f64::INFINITY,
            f64::INFINITY,
            f64::NEG_INFINITY,
            f64::NEG_INFINITY,
        );
        for p in rings[0].as_chunks::<2>().0 {
            left = left.min(p[0]);
            right = right.max(p[0]);
            bottom = bottom.min(p[1]);
            top = top.max(p[1]);
        }
        let bounds = AABB::from_corners([left, bottom], [right, top]);
        polygons.push(Polygon {
            region,
            bounds,
            rings,
        });
    }
    if polygons.is_empty() {
        return Err(BAD_SHAPE.into());
    }
    Ok(RTree::bulk_load(polygons))
}

// Use the same translated coordinates and half-open crossings as the TS reference.
// An exact hit on any ring (including a hole) leaves the point unassigned.
fn locate([x, y]: Point, polygon: &Polygon) -> i32 {
    let mut inside = false;
    for ring in &polygon.rings {
        let (mut ax, mut ay) = (ring[0] - x, ring[1] - y);
        for next in ring[2..].as_chunks::<2>().0 {
            let (bx, by) = (next[0] - x, next[1] - y);
            if ay == 0. && by == 0. {
                if ax.min(bx) <= 0. && ax.max(bx) >= 0. {
                    return AMBIGUOUS;
                }
            } else if (ay <= 0. && by >= 0.) || (ay >= 0. && by <= 0.) {
                let side = orient2d(
                    Coord { x: ax, y: ay },
                    Coord { x: bx, y: by },
                    Coord { x: 0., y: 0. },
                );
                if side == 0. {
                    return AMBIGUOUS;
                }
                if (by > 0. && ay <= 0. && side < 0.) || (by <= 0. && ay > 0. && side > 0.) {
                    inside = !inside;
                }
            }
            (ax, ay) = (bx, by);
        }
    }
    if inside { polygon.region } else { OUTSIDE }
}

#[wasm_bindgen]
pub struct Scan {
    rows: Vec<Row>,
    candidates: Vec<usize>,
}

#[wasm_bindgen]
impl Scan {
    #[wasm_bindgen(constructor)]
    pub fn new(points: &[f64]) -> Result<Scan, String> {
        if !points.len().is_multiple_of(2) || points.len() > 200_000 {
            return Err("Invalid point count".into());
        }
        let mut rows: Vec<Row> = Vec::new();
        let mut indices = HashMap::new();
        for xy in points.as_chunks::<2>().0 {
            let (x, y) = (xy[0], xy[1]);
            if !(-180.0..=180.0).contains(&x) || !(-90.0..=90.0).contains(&y) {
                return Err("Invalid coordinates".into());
            }
            // Match JS keys for +0 and -0, without rounding nearby points.
            let key = ((x + 0.).to_bits(), (y + 0.).to_bits());
            let i = *indices.entry(key).or_insert_with(|| {
                rows.push(Row {
                    point: [x, y],
                    count: 0,
                    region: OUTSIDE,
                });
                rows.len() - 1
            });
            rows[i].count += 1;
        }
        Ok(Self {
            rows,
            candidates: Vec::new(),
        })
    }

    pub fn select(&mut self, left: f64, bottom: f64, right: f64, top: f64) -> usize {
        self.candidates.clear();
        for (i, row) in self.rows.iter().enumerate() {
            let [x, y] = row.point;
            if left <= x && x <= right && bottom <= y && y <= top {
                self.candidates.push(i);
            }
        }
        self.candidates.len()
    }

    pub fn resolve(&mut self, data: &[f64]) -> Result<(), String> {
        let tree = decode(data)?;
        for &i in &self.candidates {
            let row = &mut self.rows[i];
            for polygon in tree.locate_in_envelope_intersecting(AABB::from_point(row.point)) {
                if row.region < 0 {
                    break;
                }
                let hit = locate(row.point, polygon);
                if hit == OUTSIDE {
                    continue;
                }
                row.region = if row.region == OUTSIDE || row.region == hit {
                    hit
                } else {
                    AMBIGUOUS
                };
            }
        }
        Ok(())
    }

    pub fn missing(&mut self) {
        for &i in &self.candidates {
            self.rows[i].region = UNAVAILABLE;
        }
    }

    // One result per distinct location, preserving first occurrence order.
    pub fn results(&self) -> Vec<i32> {
        self.rows
            .iter()
            .flat_map(|row| [row.region, row.count])
            .collect()
    }
}
