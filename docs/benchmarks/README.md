# Chizu 좌표 판정 성능 비교

Apple M5의 Chrome에서 10만 점을 처리할 때 Rust + WebAssembly(WASM)가 수도권에서 **57.95ms**, 도쿄에서 **113.70ms**를 절약했습니다. 도쿄 1천 점에서는 6.90ms 더 걸렸습니다. Chizu는 기본적으로 WASM으로 좌표를 판정하고, 모듈을 불러오거나 초기화하지 못하면 TypeScript로 자동 전환합니다.

## Chrome에서 파일 한 개를 처리하는 시간

2026-12-21 · macOS · Apple M5 · Headless Chrome 159 · 로컬 HTTP · 단위 ms

| 입력 | 좌표 수 | TypeScript | Rust + WASM | WASM 시간 변화 |
|---|---:|---:|---:|---:|
| 수도권 CSV | 1,000 | 20.60 | 19.95 | 3.2% 단축 |
| 수도권 CSV | 10,000 | 40.05 | 33.75 | 15.7% 단축 |
| 수도권 CSV | 100,000 | 226.10 | 168.15 | **25.6% 단축** |
| 도쿄 CSV | 1,000 | 129.90 | 136.80 | **5.3% 증가** |
| 도쿄 CSV | 10,000 | 176.65 | 160.05 | 9.4% 단축 |
| 도쿄 CSV | 100,000 | 474.15 | 360.45 | **24.0% 단축** |
| 수도권 GeoJSON, 1천 점을 100회 반복 | 100,000 | 34.10 | 26.05 | 23.6% 단축 |

[회차별 측정값](chrome.json) · [측정 코드](../../tests/compare-browser.mjs) · [입력 생성과 실행 순서](../../tests/spatial-workloads.mjs)

- 두 빌드의 Worker를 같은 출처에서 실행했습니다. 매번 새 Worker를 만들기 직전부터 최종 메시지를 받을 때까지 측정했습니다. 파일 읽기, 파싱, 경계 파일 요청과 디코딩, 모듈 초기화, 좌표 복사, 판정과 집계를 포함했습니다. 파일 생성과 선택, UI 렌더링, DB 저장은 제외했습니다.
- 입력별로 두 엔진의 실행 순서를 번갈아 바꿨습니다. 각 엔진을 2회 예열한 뒤 8회 측정해 중앙값을 계산했습니다. 시간 변화는 두 중앙값의 차이를 TypeScript 중앙값으로 나눴습니다. 10만 점 CSV에서는 두 지역 모두 8회 전부 WASM이 빨랐습니다.
- 서비스 워커를 등록하지 않은 페이지에서 측정했습니다. 브라우저와 운영체제의 캐시는 재사용될 수 있습니다. 별도로 수도권 10만 점을 새 Chrome 세션에서 한 번씩, 엔진별 6회 교대로 측정한 중앙값은 [292.30ms와 220.40ms](cold.json)였습니다. 브라우저 실행 시간은 제외했습니다.
- 실제 개인 위치는 사용하지 않았습니다. 시드 `20261221`로 수도권(경도 126.76~127.19, 위도 37.42~37.71)과 도쿄 일대(경도 139.60~139.95, 위도 35.56~35.80)에 균등하게 점을 만들었습니다. 경계는 Chizu의 `KR-20261001-JP-20260101`입니다. 10만 점 중 수도권은 49곳에 10만 점, 도쿄는 40곳에 83,768점이 배정됐습니다. 도쿄 표본 중 16,232점은 지도 밖이었습니다.
- 모바일 기기와 실제 인터넷에서는 전송 속도와 기기 성능이 달라집니다. 이 표만으로 모든 지역에 공통인 전환 기준을 정할 수는 없습니다.

## 처리 단계별 비교

Node.js 26.4.0에서 같은 입력과 순서로 측정한 중앙값입니다. 각 칸은 TypeScript / Rust + WASM 순이며 단위는 ms입니다.

| 입력 | 좌표 수 | 좌표와 경계 디코딩 후 판정 | 파일 문자열 파싱부터 집계까지 |
|---|---:|---:|---:|
| 수도권 CSV | 1,000 | 2.35 / 1.74 | 6.81 / 6.16 |
| 수도권 CSV | 10,000 | 19.48 / 11.07 | 27.92 / 17.24 |
| 수도권 CSV | 100,000 | 192.78 / 103.25 | 223.73 / 126.56 |
| 도쿄 CSV | 1,000 | 7.34 / 9.93 | 123.42 / 126.22 |
| 도쿄 CSV | 10,000 | 36.14 / 27.41 | 156.21 / 146.38 |
| 도쿄 CSV | 100,000 | 341.13 / 196.00 | 481.91 / 344.98 |
| 수도권 반복 GeoJSON | 100,000 | 11.34 / 3.09 | 23.16 / 15.41 |

[회차별 측정값](node.json) · [측정 코드](../../tests/compare-spatial.mjs)

첫 구간에는 중복 제거, 공간 인덱스 생성, 점의 포함 여부 판정과 집계가 들어갑니다. WASM에 전달할 배열을 만들고 복사하는 시간도 포함됩니다. 두 번째 구간은 CSV·GeoJSON 파싱과 로컬 경계 파일 읽기, JSON·TopoJSON 디코딩을 추가합니다. Node에서는 모듈을 먼저 초기화하며 Worker와 네트워크를 사용하지 않습니다.

도쿄 1천 점은 두 방식 모두 경계 파일을 읽고 디코딩하는 시간이 큽니다. 이 표본 범위와 겹치는 도쿄 주변 경계 파일은 5개로 압축 전 합계 14.58 MB, 수도권은 4개로 0.86 MB입니다. 소량 입력에서는 이 비용과 WASM 변환 비용이 판정 단계의 이득을 제한합니다.

## 구현 범위와 검증

[Worker](../../src/spatial.worker.ts)가 CSV·GeoJSON을 읽고 필요한 경계 파일을 불러와 디코딩합니다. UI와 로컬 저장 경로는 두 빌드에서 같습니다.

- [기존 TypeScript](../../src/spatial.ts)는 문자열 키로 좌표를 묶고 Flatbush와 point-in-polygon-hao로 지역을 찾습니다.
- [Rust](../../rust/src/lib.rs)는 좌표의 비트 패턴으로 중복을 묶고 [rstar](https://docs.rs/rstar/latest/rstar/struct.RTree.html)로 후보 다각형을 좁힌 뒤 [robust의 orient2d](https://docs.rs/robust/latest/robust/fn.orient2d.html)로 경계선과 교차 방향을 판정합니다. [연결 코드](../../src/spatialWasm.ts)는 좌표를 한 번에 보내고 경계도 파일별로 묶어 전달합니다. 결과에는 자료 구조, 공간 인덱스와 언어 간 변환 비용의 차이도 반영됩니다.
- WASM 모듈은 52,162바이트입니다. Worker와 연결 코드까지 더한 빌드 간 차이는 압축 전 57,195바이트입니다. 비교용 TypeScript 단독 빌드에는 WASM이 없습니다.
- [대조 테스트](../../tests/wasm.test.mjs)는 한국·일본 2,154개 지역에서 내부 점, 꼭짓점과 경도 ±0.0000000001도 지점까지 8,616개 표본을 검사합니다. 두 CSV의 20만 점도 해당 경계를 합친 인덱스에서 점마다 대조했습니다. 지역 ID와 판정 상태가 모두 일치했습니다. 경계선, 구멍, 겹침, 누락된 경계, 중복 좌표와 진행률도 검사합니다. 이는 두 구현의 일치 여부를 검증합니다. 실제 GPS 오차는 측정하지 않았습니다.
- 측정 도중 엔진이 바뀌거나 누락 파일, 잘못된 좌표, 집계 결과 불일치가 있으면 중단합니다. 별도로 WASM 파일을 제외한 빌드에서 TypeScript가 수도권 10만 점을 동일하게 처리했습니다. 온라인에서 [예제 CSV](../../public/sample.csv)를 한 번 읽은 후 오프라인에서도 WASM이 6점 중 5점을 4곳에 배정했습니다. 처음 보는 지역에는 해당 경계 파일이 필요합니다.

## 재현

프로젝트 루트에서 실행합니다. 저장소에 미리 빌드한 WASM이 있어 비교에 Rust 설치는 필요하지 않습니다. 브라우저 비교에는 Chrome과 `agent-browser` CLI가 필요합니다. 측정 당시 CLI 버전은 0.37.1이었습니다.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm benchmark:wasm
# macOS의 Chrome 경로. 다른 환경은 설치 경로에 맞게 지정합니다.
export AGENT_BROWSER_EXECUTABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
pnpm benchmark:browser
```

위 비교 명령은 예열 후 측정한 표를 재현합니다. 첫 실행 보조 측정은 별도로 진행했습니다. JSON만 저장하려면 지도 생성 후 `node tests/compare-spatial.mjs > node-run.json`과 `node tests/compare-browser.mjs > chrome-run.json`을 차례로 실행하세요. 기본 WASM 빌드는 `pnpm build`, 비교용 TypeScript 단독 빌드는 `pnpm build:ts`로 만듭니다. 빌드한 앱은 `pnpm preview`로 실행합니다.

Rust 코드를 수정한 경우 아래 순서로 모듈을 다시 생성합니다. 측정에 사용한 rustc는 1.100.1입니다. `wasm-bindgen-cli` 버전은 [Cargo.toml](../../rust/Cargo.toml)과 일치해야 합니다.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-bindgen-cli --version 0.2.130 --locked
cargo test --manifest-path rust/Cargo.toml --locked
pnpm wasm:build
pnpm test
```
