---
version: alpha
name: Chizu Cheese Atlas
description: 한국과 일본에서 다녀온 동네와 살았던 곳을 표시하는 여행 지도첩
colors:
  ink: "#372411"
  muted: "#765E47"
  cream: "#FFFAEF"
  paper: "#FFFDF8"
  canvas: "#F9EFD7"
  cheddar: "#FFC32B"
  cheddar-hover: "#FFB719"
  honey: "#FFEFBB"
  line: "#E8D8BE"
  line-strong: "#B28955"
  focus: "#98510B"
  danger: "#9B351B"
  visit: "#FFE07A"
  stay: "#F7941D"
  live: "#85C6AD"
  pass-stripe: "#83663B"
typography:
  title:
    fontFamily: Pretendard Variable
    fontSize: 38px
    fontWeight: 820
    lineHeight: 1.25
  title-small:
    fontFamily: Pretendard Variable
    fontSize: 28px
    fontWeight: 820
    lineHeight: 1.25
  body:
    fontFamily: Pretendard Variable
    fontSize: 16px
    fontWeight: 400
  primary:
    fontFamily: Pretendard Variable
    fontSize: 16px
    fontWeight: 780
    lineHeight: 1.35
  choice:
    fontFamily: Pretendard Variable
    fontSize: 15px
    fontWeight: 640
rounded:
  sm: 10px
  md: 14px
  lg: 20px
  xl: 28px
  pill: 999px
spacing:
  compact: 4px
  control: 8px
  row: 12px
  group: 16px
  section: 24px
  panel: 32px
motion:
  feedback:
    duration: 160ms
---

# 치즈 아틀라스

## 브랜드와 위계

펼쳐 둔 지도첩에 직접 색을 칠하는 경험을 만든다. 크림색 바탕 위에 짙은 갈색으로 지명과 기록을 크고 또렷하게 쓴다. 체더색은 저장과 주요 행동에, 치즈 모양 핀은 선택된 동네에 사용한다. 기록장은 엽서와 월별 날짜, 수집장은 지역별 색과 기호로 구분한다.

[공통 스타일](src/base.css)의 CSS 변수가 구현 기준이다. 색상 이름에는 `--`, 모서리에는 `--radius-`를 붙인다. `--title-size`는 28~38px 범위에서 조정한다. 패널 간격은 위 척도를 기준으로 하고 좁은 화면에서는 글자 크기와 누를 공간을 먼저 확보한다. 시스템 글꼴로 일본어와 한글을 보완한다.

## 지도와 기록

- [Atlas](src/Atlas.tsx)와 [MapDrawing](src/MapDrawing.tsx)은 빈 지역을 종이색, 선택 지역을 경계선과 핀으로 표시한다. 마우스 클릭에 사각 테두리를 더하지 않는다. 방향키 이동은 대상의 실제 경계를 따라 이중선으로 표시한다.
- 방문은 버터색과 점, 숙박은 주황과 달, 거주는 민트와 집, 통과는 사선이다. [수집장](src/Collection.tsx)과 지도는 거주 → 숙박 → 방문 → 통과 순으로 같은 지역의 대표 유형을 정한다. 통과만 남긴 곳은 방문 수에서 제외한다.
- [QuickRecord](src/QuickRecord.tsx)에서 유형과 날짜를 고른 뒤 바로 저장한다. 메모를 열어도 선택한 값을 유지한다. 같은 지역·날짜·유형이면 기존 기록을 보여 주고 메모 버튼으로 해당 기록을 수정한다. 별도 기록은 메뉴에서 기록을 추가한 뒤 상세 화면에서 확인한다.

## 공통 컴포넌트

- [Controls](src/Controls.tsx)의 `KindChooser`, `Choice`, `DateField`와 [전용 달력](src/CalendarGrid.tsx)을 사용한다. 달력은 현지 날짜를 기준으로 오늘까지 선택할 수 있다. 날짜를 모를 때는 비워 둔다. 기본 날짜 팝업이나 별도 디자인의 선택 메뉴를 섞지 않는다.
- 주요 행동은 `.primary`, 보조 행동은 `.lineButton`, 삭제와 파기는 `.danger`를 쓴다. 한 화면의 주요 행동끼리 강조를 경쟁시키지 않는다. [Modal](src/RecordForms.tsx)은 입력을 버릴 때 확인하고 닫은 뒤 초점을 돌려준다.
- [컨트롤 스타일](src/Controls.module.css)에서 달력과 메뉴의 선택·호버·비활성·키보드 포커스를 구별한다. 선택을 색에만 의존하지 않는다. 동작을 줄이도록 설정한 기기에서는 전환 효과를 생략한다.

## 반응형과 검수

[지도](src/Map.module.css)는 960px 이하에서 기록 패널을 아래로 배치한다. 가로 680~960px, 높이 540px 이하에서는 지도를 옆에 유지한다. [기록장](src/Journal.module.css) 900px, [수집장](src/Collection.module.css) 870px, [기록 양식](src/Forms.module.css) 600px을 기준으로 재배치한다. 375·768·1440·1920px와 좁고 낮은 화면에서 한국어·일본어·영어를 확인한다. 빠른 저장을 하단 탭이나 안내 메시지가 덮어서는 안 된다.
