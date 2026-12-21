"""Prepare the archived sources listed in docs/DEVELOPMENT.md for prepare.mjs."""
import json
import sys
from pathlib import Path

import pyogrio
import shapely as shp

kr_path, jp_dir, out = map(Path, sys.argv[1:])
out.mkdir(parents=True, exist_ok=True)

def export(key, rows):
    features = []
    for code, props, geometry in rows:
        assert geometry.is_valid and not geometry.is_empty, (code, shp.is_valid_reason(geometry))
        fields = json.dumps(dict(type="Feature", id=key[:2] + "-" + code, properties=props), ensure_ascii=False)
        features.append(fields[:-1] + ',"geometry":' + shp.to_geojson(geometry) + '}')
    (out / (key + ".json")).write_text('{"type":"FeatureCollection","features":[' + ','.join(features) + ']}')


def korea():
    districts = pyogrio.read_dataframe(kr_path)
    assert districts.crs.to_epsg() == 4326
    national = []
    for prefix, group in districts.groupby(districts.adm_cd.str[:2]):
        areas = []
        for code, rows in group.groupby(group.adm_cd.str[:5]):
            assert rows.sgg.nunique() == rows.sggnm.nunique() == 1
            areas.append((code, dict(name=rows.sggnm.iloc[0]), shp.union_all(rows.geometry)))
        export('KR-' + prefix, areas)
        national.append((prefix, dict(name=group.sidonm.iloc[0]), shp.union_all([row[2] for row in areas])))
    export('KR', national)


def japan():
    # The nationwide drawing needs less detail. District lookups keep the full N03 rings.
    prefectures = pyogrio.read_dataframe(jp_dir / 'N03-20260101_prefecture.shp')
    land = prefectures[shp.area(prefectures.geometry) > 1e-6]
    groups = land.groupby(land.N03_007.str[:2])
    polys = [shp.multipolygons(g.geometry.values) for _, g in groups]
    simple = shp.coverage_simplify(polys, 0.00055)
    export('JP', [(key, dict(name=g.N03_001.iloc[0]), simple[i])
                  for i, (key, g) in enumerate(groups)])

    frame = pyogrio.read_dataframe(jp_dir / 'N03-20260101.shp')
    assert frame.crs.to_epsg() == 6668
    for prefix, group in frame.groupby(frame.N03_007.str[:2]):
        areas = []
        for code, rows in group.groupby('N03_007'):
            if code.endswith('000'):
                assert set(rows.N03_004) == {'所属未定地'}
                continue
            first = rows.iloc[0]
            ward = first.N03_005 if isinstance(first.N03_005, str) else ''
            city = first.N03_004 if ward else first.N03_003 if first.N03_004 == '泊村' else ''
            props = dict(city=city, name=ward or first.N03_004)
            areas.append((code, props, shp.multipolygons(rows.geometry.values)))
        export('JP-' + prefix, areas)

korea()
japan()
