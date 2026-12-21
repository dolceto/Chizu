use super::*;

fn square(id: i32, low: f64, high: f64) -> Vec<f64> {
    vec![
        id as f64, 1., 5., low, low, high, low, high, high, low, high, low, low,
    ]
}

#[test]
fn rings_edges_overlaps_and_duplicate_points() -> Result<(), String> {
    let mut scan = Scan::new(&[
        1., 1., 2.5, 2.5, 5., 5., 6., 3., 6., 6., 1., 1., 9., 9., 1., 0.,
    ])?;
    let mut area = square(1, 0., 6.);
    area[1] = 2.;
    area.extend_from_slice(&square(1, 2., 3.)[2..]);
    area.extend(square(2, 4., 10.));
    area.extend(square(2, 8., 10.));
    assert_eq!(scan.select(0., 0., 10., 10.), 7);
    scan.resolve(&area)?;
    assert_eq!(
        scan.results(),
        [1, 2, 0, 1, -1, 1, -1, 1, -1, 1, 2, 1, -1, 1]
    );
    Ok(())
}

#[test]
fn unresolved_has_priority_and_overlapping_shards_do_not_break_ties() -> Result<(), String> {
    let mut scan = Scan::new(&[1., 1., 3., 3., 12., 10.])?;
    for id in [1, 2] {
        scan.select(0., 0., 5., 5.);
        scan.resolve(&square(id, 0., 5.))?;
    }
    scan.select(2., 2., 4., 4.);
    scan.missing();
    assert_eq!(scan.results(), [-1, 1, -2, 1, 0, 1]);
    Ok(())
}

#[test]
fn corrupted_input_is_a_recoverable_error() -> Result<(), String> {
    assert!(Scan::new(&[1.]).is_err());
    assert!(Scan::new(&[f64::NAN, 0.]).is_err());
    assert!(Scan::new(&[1., 91.]).is_err());
    let mut scan = Scan::new(&[1., 1.])?;
    scan.select(0., 0., 2., 2.);
    for bad in [
        vec![],
        vec![0., 1.],
        vec![1., 1., 2., 1., 1.],
        vec![1., 1., f64::INFINITY],
    ] {
        assert!(scan.resolve(&bad).is_err());
    }
    let mut open = square(1, 0., 2.);
    open[4] = 1.;
    assert!(scan.resolve(&open).is_err());
    Ok(())
}
