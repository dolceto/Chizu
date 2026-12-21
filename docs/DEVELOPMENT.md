# Chizu 개발 안내

[서비스 소개](../README.md)

## 개발 환경

Node.js 22.18 이상과 pnpm 10.28.0을 사용합니다. 검증 환경은 Node.js 26.4.0, macOS Chrome입니다. 압축한 소스를 풀어 개발할 때는 프로젝트 루트에서 실행합니다.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

```sh
pnpm test
pnpm lint
pnpm benchmark
pnpm build
pnpm preview --host 127.0.0.1 --port 4173 --strictPort
```

빌드한 `dist/`를 사이트 루트에 두면 됩니다. PWA는 HTTPS 또는 로컬 주소에서 사용하세요. 소스를 수정한 뒤 미리보기를 갱신하려면 서버를 멈추고 다시 빌드합니다. 새 버전 알림이 있으면 입력을 마친 뒤 업데이트하세요.

| 영역 | 구현 위치 |
|---|---|
| React · TypeScript · Vite | `src/App.tsx`, `vite.config.ts` |
| [치즈 아틀라스 디자인 시스템](../DESIGN.md) · CSS Modules · Radix Dialog/Select · React DayPicker | `src/base.css`, `src/Controls.tsx`, `src/CalendarGrid.tsx`, `src/QuickRecord.tsx`, `src/RecordForms.tsx` |
| D3 Geo · SVG · 확대와 섬 이동 | `src/Atlas.tsx`, `src/MapDrawing.tsx` |
| 월별 기록장과 지역별 수집장 | `src/Journal.tsx`, `src/Collection.tsx` |
| Dexie · IndexedDB · Zod | `src/data.ts`, `src/domain.ts`, `src/Backup.tsx` |
| 좌표 판정 · Rust + WASM | `src/spatial.worker.ts`, `src/spatialWasm.ts`, `rust/src/lib.rs`, `tests/wasm.test.mjs` |
| 경계 가공과 회귀 테스트 | `geography/build.mjs`, `tests/atlas.test.mjs` |

## 지역 기록과 복구

지도에서 지역을 선택하면 `QuickRecord`가 기본값을 방문과 오늘로 설정합니다. 날짜는 사용자 기기의 달력 기준입니다. 날짜를 모르면 `null`을 사용합니다. 거주(`live`)는 한 지역에서 살았다는 기록이며 거주 기간을 추정하지 않습니다. 지역을 바꾸면 빠른 입력을 초기화합니다.

빠른 저장과 좌표 가져오기는 `saveLocations`를 공유합니다. 한 곳만 저장할 때는 IndexedDB의 `regionId` 인덱스로 기존 기록을 조회합니다. 지역·날짜·유형이 같으면 중복 저장을 막습니다. 사용자가 상세 화면에서 별도 기록으로 저장하도록 선택한 경우만 예외입니다. 취소할 때는 저장 후 다른 창에서 바뀐 기록이 없는지 확인합니다.

[화면 구성과 조작 예시](design-preview.html) · [디자인 토큰](design-tokens.json)

## 좌표를 여행 기록으로 바꾸는 과정

여행 경로에는 같은 장소에서 반복 측정한 점, 이동 중 지나친 동네, 경계선 위의 점이 섞입니다. Chizu는 파일을 읽어 지역별로 묶고, 사용자가 고른 지역에만 기록을 남깁니다. [예제 CSV](../public/sample.csv)로 실행하면 6점 중 5점이 서울 중구·서초구, 도쿄 시부야구, 오사카시 기타구 4곳에 배정되고 나머지 1점은 지도 밖으로 표시됩니다.

1. [Web Worker](../src/spatial.worker.ts)에서 UTF-8 CSV와 GeoJSON을 읽습니다. 10 MiB와 10만 점을 상한으로 두고, 좌표 순서와 범위를 확인합니다. 경로는 파일에 실제로 있는 꼭짓점만 검사합니다. 두 점 사이에서 들른 곳을 추정하지 않습니다.
2. [경계 가공 과정](../geography/prepare.mjs)에서 그리기용 지도를 단순화합니다. 좌표 판정용 경계는 꼭짓점을 단순화하지 않고 위·경도 소수점 아홉 자리 단위의 TopoJSON으로 인코딩합니다. 한국 시도와 일본 도도부현 63곳의 경계 상자를 미리 계산해 후보 지역의 파일만 요청합니다. 서버는 요청한 광역 지역을 알 수 있습니다. 파일 내용과 원본 좌표는 전송하지 않습니다.
3. [Rust로 구현한 공간 검색](../rust/src/lib.rs)은 동일한 점을 한 번만 계산합니다. rstar의 R-tree로 후보 다각형을 찾고, 내부의 빈 영역까지 고려해 점이 속하는지 판정합니다. 경계선·중첩, 지도 밖, 잘못된 좌표, 불러오지 못한 경계를 따로 집계합니다. 예를 들어 두 광역 지역 중 하나의 파일을 받지 못하면 나머지 한 곳에 임의로 배정하지 않습니다.
4. [저장 처리](../src/locations.ts)는 선택한 지역 ID와 기록 유형, 날짜를 이용합니다. IndexedDB 트랜잭션 안에서 중복을 다시 검사해 서로 다른 탭에서 같은 기록을 동시에 가져와도 한 건만 남깁니다. 실행 취소는 방금 추가한 기록에만 적용됩니다.

### 기존 TypeScript 단독 측정

`pnpm test`로 [경계와 저장 예외](../tests/spatial.test.mjs)를 확인하고 `pnpm benchmark`로 [공간 검색 검증과 시간 측정](../tests/benchmark.mjs)을 실행합니다. 외부 API 키나 개인 위치 파일이 필요하지 않습니다.

| 검증 대상 | 입력과 방법 | 결과 |
|---|---|---|
| 전체 지역의 연결 | 원본에서 한국 256개, 일본 1,898개 지역의 내부 점을 한 개씩 생성 | 2,154점 단일 배정, 누락 0점 |
| 공간 인덱스 | 수도권 무작위 점 2,000개를 서울 경계에서 별도 광선 교차 알고리즘으로 전수 검색한 결과와 비교 | 2,000점 일치 |
| 처리 시간 | 수도권 합성 CSV 10만 점, 시드 `20261221`, 5회 실행 | 49개 지역으로 집계, 364·268·273·252·281ms, 중앙값 **273ms** |

예전 판에서 아이치현과 미에현에 중복 배정되던 경도 `136.68135581618802`, 위도 `35.1281336534554`는 2026년 N03에서 미에현 구와나시에만 속합니다. 이 점과 함께 두 파일에서 서로 다른 지역을 반환하는 경우, 파일 하나를 불러오지 못하는 경우도 검사합니다.

측정 환경은 macOS, Apple M5, Node.js 26.4.0입니다. CSV 해석, 로컬 경계 읽기와 TopoJSON 디코딩, 인덱스 생성, 지역별 집계를 포함합니다. 네트워크 전송, 브라우저와 Worker 시작, 화면 표시, 저장은 제외했습니다. 경계 내부 표본은 코드의 일관성을 확인하는 데 쓰며 실제 GPS 정확도를 나타내지 않습니다.

동일한 시드의 CSV를 로컬 프로덕션 빌드에서 Chrome으로 다섯 번 불러왔습니다. 파일 입력의 `change` 이벤트에서 시작해 결과 화면 제목이 나타난 뒤 두 번째 `requestAnimationFrame`까지 323·254·272·260·243ms, 중앙값 **260ms**였습니다. 매번 49곳에 10만 점이 모두 배정됐습니다. 같은 브라우저에서 파일을 다시 선택했으므로 캐시가 영향을 줄 수 있습니다. 파일 선택 창에서 보낸 시간과 저장은 제외합니다. Node 측정과 실행 환경이 달라 두 수치를 차감해 렌더링 시간을 계산할 수 없습니다.

### 좌표 처리 엔진 선택

개발 서버(`pnpm dev`)와 기본 빌드(`pnpm build`)에서는 [Web Worker](../src/spatial.worker.ts)가 Rust + WebAssembly로 중복 제거와 행정구역 판정을 실행합니다. 모듈 로딩이나 초기화에 실패하면 [기존 TypeScript 구현](../src/spatial.ts)으로 자동 전환합니다. `pnpm build:ts`로 TypeScript 단독 빌드를 만들 수 있습니다. 두 방식 모두 입력 파일과 기록을 기기 안에서 처리합니다.

저장소의 `rust/pkg`에 브라우저용 모듈이 포함되어 있어 Vercel은 `pnpm build`만 실행합니다. Rust 소스를 수정하면 [모듈 재생성 절차](benchmarks/README.md#재현)에 따라 `pnpm wasm:build`를 실행하고 `rust/pkg`의 변경 사항도 함께 반영하세요.

[같은 입력으로 두 엔진을 비교한 결과와 재현 방법](benchmarks/README.md)에서 Chrome의 10만 점 처리 시간은 수도권에서 25.6%, 도쿄에서 24.0% 줄었습니다. 도쿄 1천 점은 6.9ms 늘었습니다. 위의 TypeScript 단독 측정은 실행 횟수와 측정 구간이 달라 두 엔진의 비교에는 사용하지 않았습니다.

## 행정구역과 기록 이전

| 국가 | 기준일 | 지도 단위 | 자료 |
|---|---|---|---|
| 한국 | 2026-10-01 | 16개 시도, 256개 하위 지역 | [통계청 SGIS](https://sgis.kostat.go.kr) 행정동 경계를 보정한 [vuski/admdongkor](https://github.com/vuski/admdongkor/tree/3bc00489b76696db864bdbea4b19985cdfa8b403/ver20261001) |
| 일본 | 2026-01-01 | 47개 도도부현, 1,898개 하위 지역 | [일본 국토교통성 국토수치정보 행정구역 N03](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2026.html) 도도부현·시구정촌 경계 |

지역 수는 지도에서 구별해 기록할 수 있는 단위입니다. 한국은 일반구가 있는 도시에서 각 구를 따로 셉니다. 일본 정령지정도시도 행정구 단위로 세며, 소속 미정지 코드 7개는 수집 대상에서 제외합니다. 양국 자료가 중첩되면 좌표를 자동으로 배정하지 않습니다. 지도는 여행 기록을 위한 표시용이며 기준일 이후의 변경과 세부 해안선은 실제와 다를 수 있습니다.

[행정안전부의 2026년 7월 개편](https://www.mois.go.kr/frt/bbs/type001/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000052&nttId=127039)과 [하마마쓰시의 7구에서 3구로의 개편](https://www.city.hamamatsu.shizuoka.jp/kikaku/kuseido/)을 반영했습니다. [지역 ID 대응표](../src/regionChanges.json)는 기존 IndexedDB 기록, JSON 백업, 마지막으로 열었던 지역에 적용됩니다.

- 새 지역 한 곳이 확정되면 기존 기록의 지역 ID만 바꿉니다. 군위군은 대구로 이동하고 광주와 전남의 시군구는 전남광주통합특별시 아래로 옮깁니다. 같은 구로 합쳐져도 서로 다른 원본 기록은 모두 유지합니다.
- 인천 중구·서구, 부천시, 화성시, 하마마쓰시 기타구는 원래 지역만으로 새 구를 결정할 수 없습니다. 원래 지역명, 날짜와 메모를 보존하고 사용자가 **더보기**의 **지역 확인 필요**에서 선택할 때까지 방문 집계에서 제외합니다.
- [이전 테스트](../tests/boundaries.test.mjs)는 ID가 바뀐 하위 지역 100곳과 분할된 5곳, 변경 없는 대조군을 IndexedDB와 백업으로 각각 불러옵니다. 신설·조정 지역의 좌표 17개도 확인합니다.

### 경계 데이터 재생성

일반 빌드는 저장소에 있는 압축 자료를 사용합니다. `pnpm maps`가 표시용 지도 65개와 좌표 판정용 파일 63개를 배포 경로로 풀고 다국어 목록과 검색 범위를 생성합니다. [기준일](../src/boundaries.ts)을 경로와 오프라인 캐시 이름에 넣어 이전 지도의 응답과 분리합니다.

원본 데이터부터 재생성할 때만 Python과 아래 파일 두 개가 필요합니다. 원본은 임시 디렉터리에서 처리합니다.

- [한국 행정동 GeoJSON](https://raw.githubusercontent.com/vuski/admdongkor/3bc00489b76696db864bdbea4b19985cdfa8b403/ver20261001/HangJeongDong_ver20261001.geojson)의 SHA-256은 `843ece3a0b3429742cd4a1b699cc13987a88b5e5401f382e7fdaaa194ea5e605`입니다.
- [일본 N03 전국 ZIP](https://nlftp.mlit.go.jp/ksj/gml/data/N03/N03-2026/N03-20260101_GML.zip)의 SHA-256은 `1f714fca019e22e6f84012dba420384fc7b49c6ad8bd0a867ab1cfb593a78477`입니다.

```sh
work=$(mktemp -d)
python3 -m venv "$work/venv"
"$work/venv/bin/python" -m pip install geopandas==1.2.1 pyogrio==0.13.0 shapely==2.2.0
unzip -q N03-20260101_GML.zip '*.shp' '*.shx' '*.dbf' '*.cpg' '*.prj' -d "$work"
"$work/venv/bin/python" geography/extract.py HangJeongDong_ver20261001.geojson "$work" "$work/raw"
node --max-old-space-size=6144 geography/prepare.mjs "$work/raw" "$work/new"
diff -qr geography/display "$work/new/display"
diff -qr geography/lookup "$work/new/lookup"
```

[원본 변환기](../geography/extract.py)는 한국 행정동을 통계 지역 코드로 병합하고 일본 행정구 코드를 기준으로 섬을 묶습니다. 일본은 JGD2011 경위도를 사용합니다. 표시용 지도에만 해안선 단순화와 미세한 섬 생략을 적용합니다. 경계 자료를 교체할 때는 새 지역의 이름과 변경 ID를 검토하고 두 디렉터리와 기준일을 함께 갱신합니다.

### 출처와 이용 조건

한국 자료는 [통계청 통계지리정보서비스(SGIS)](https://sgis.kostat.go.kr)에서 공공누리 제1유형으로 개방한 행정동 경계를 가공한 것이며, [vuski/admdongkor](https://github.com/vuski/admdongkor)가 보정해 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)으로 배포합니다. [원자료 이용 조건](https://github.com/vuski/admdongkor/blob/3bc00489b76696db864bdbea4b19985cdfa8b403/LICENSE-DATA)

일본 자료는 国土交通省「国土数値情報（行政区域データ）令和8年版」을 Chizu에서 시각화와 좌표 검색용으로 가공했습니다. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · 原典「測量法に基づく国土地理院長承認（複製）R 7JHf 351」。
