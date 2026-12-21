import { boundaryVersion } from './boundaries'
import { t, entryCount, language } from './i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { geoMercator, geoPath } from 'd3-geo'
import { select } from 'd3-selection'
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom'
import type { FeatureCollection, MultiPolygon } from 'geojson'
import { Minus, Plus, Maximize, MapPinOff, RotateCw } from 'lucide-react'
import { byId, visitLabels, type Summary, type Region } from './domain'
import styles from './Map.module.css'

type Data = FeatureCollection<MultiPolygon>
type Bounds = [number, number, number, number]
type ControlBox = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
const viewLabels: Record<string, [string, string]> = {
  본토: ['本土', 'Mainland'],
  '도쿄 23구': ['東京23区', 'Tokyo wards'],
  '이즈 제도': ['伊豆諸島', 'Izu Islands'],
  '오가사와라 제도': ['小笠原諸島', 'Ogasawara Islands'],
  '오키 제도': ['隠岐諸島', 'Oki Islands'],
  '고토 열도': ['五島列島', 'Goto Islands'],
  '이키·쓰시마': ['壱岐・対馬', 'Iki & Tsushima'],
  '야쿠시마·다네가시마': ['屋久島・種子島', 'Yakushima & Tanegashima'],
  '아마미 군도': ['奄美群島', 'Amami Islands'],
  본섬: ['本島', 'Main island'],
  '미야코 제도': ['宮古列島', 'Miyako Islands'],
  '야에야마 제도': ['八重山列島', 'Yaeyama Islands'],
  '다이토 제도': ['大東諸島', 'Daito Islands'],
  내륙: ['本土', 'Mainland'],
  '울릉도·독도': ['鬱陵島・独島', 'Ulleungdo & Dokdo'],
  전체: ['全域', 'All'],
}
const views: Record<string, Record<string, Bounds>> = {
  'JP-13': {
    본토: [138.9, 35.47, 139.93, 35.92],
    '도쿄 23구': [139.55, 35.5, 139.93, 35.83],
    '이즈 제도': [139, 32.35, 140, 34.9],
    '오가사와라 제도': [142.02, 26.5, 142.33, 27.82],
  },
  'JP-32': { 본토: [131.65, 34.28, 133.4, 35.65], '오키 제도': [132.92, 35.98, 133.42, 36.38] },
  'JP-42': {
    본토: [129.5, 32.53, 130.4, 33.55],
    '고토 열도': [128.53, 32.53, 129.17, 33.29],
    '이키·쓰시마': [129.1, 33.66, 129.84, 34.75],
  },
  'JP-46': {
    본토: [130.08, 30.96, 131.26, 32.2],
    '야쿠시마·다네가시마': [130.08, 30.14, 131.13, 30.89],
    '아마미 군도': [128.3, 26.95, 130.1, 28.69],
  },
  'JP-47': {
    본섬: [127.48, 26.02, 128.38, 26.92],
    '미야코 제도': [124.58, 24.6, 125.5, 25.03],
    '야에야마 제도': [122.88, 24, 124.42, 24.64],
    '다이토 제도': [131.12, 25.74, 131.4, 26.02],
  },
  'KR-37': { 내륙: [127.7, 35.54, 129.63, 37.6], '울릉도·독도': [130.72, 37.19, 131.91, 37.61] },
}
const labelPositions: Record<string, [number, number]> = {
  '11': [126.98, 37.56],
  '21': [129.07, 35.19],
  '22': [128.6, 35.82],
  '23': [126.58, 37.47],
  '12': [126.95, 34.97],
  '25': [127.42, 36.31],
  '26': [129.18, 35.57],
  '29': [127.25, 36.57],
  '31': [127.35, 37.32],
  '32': [128.25, 37.8],
  '33': [127.96, 36.83],
  '34': [126.73, 36.57],
  '35': [127.1, 35.72],
  '37': [128.9, 36.4],
  '38': [128.27, 35.33],
  '39': [126.55, 33.38],
}
const overrides: Record<string, [number, number]> = {
  '11': [-1, -0.75],
  '23': [-1, 0.09],
  '21': [1, 0.46],
  '26': [1, 0],
  '25': [-1.98, 0.44],
  '29': [-2.15, -0.64],
}
// The western islands widen Incheon's bounds, leaving its urban districts tightly packed.
const incheonOffsets: Record<string, [number, number]> = {
  'KR-23510': [-1.6, -0.8],
  'KR-23520': [1.25, -0.9],
  'KR-23120': [0.7, -1.55],
  'KR-23110': [-1.95, 0],
  'KR-23100': [-0.55, 1.8],
}
const fill = {
  visit: 'var(--visit)',
  stay: 'var(--stay)',
  live: 'var(--live)',
  pass: 'url(#hatch)',
}
function draw(data: Data, scope: string, bounds: Bounds | undefined, w: number, h: number) {
  const narrow = w < 620
  const margin = Math.min(36, w * 0.048)
  const gapX = narrow ? margin : Math.min(115, w * 0.11)
  const right = narrow && scope !== 'KR' ? 60 : gapX
  const extent: [[number, number], [number, number]] = [
    [gapX, margin],
    [w - right, Math.max(h - margin, margin + 1)],
  ]
  const limit =
    bounds ??
    (scope === 'KR'
      ? [125.31, 33.02, 130.16, 38.7]
      : scope === 'JP'
        ? [128.25, 30.4, 146.25, 45.85]
        : null)
  const projection = geoMercator().fitExtent(
    extent,
    limit ? { type: 'MultiPoint', coordinates: [limit.slice(0, 2), limit.slice(2)] } : data
  )
  const path = geoPath(projection)
  return data.features
    .map((f) => {
      const r = byId.get(String(f.id))!
      const parts = f.geometry.coordinates.map((coordinates) => ({
        type: 'Polygon' as const,
        coordinates,
      }))
      const largest = parts.reduce((best, s) => (path.area(s) > path.area(best) ? s : best))
      // Ogasawara's largest island lies outside the inhabited island shortcut.
      const anchor =
        scope === 'KR'
          ? projection(labelPositions[r.id.slice(-2)])!
          : r.id === 'JP-13421'
            ? projection([142.209, 27.07])!
            : path.centroid(largest)
      return { r, d: path(f) ?? '', anchor, geo: projection.invert!(anchor)!, area: path.area(largest) }
    })
    .sort((a, b) => b.area - a.area)
}

function getPosition(key: string) {
  try {
    const raw = sessionStorage.getItem('view-' + key)
    if (!raw) return zoomIdentity
    const { x, y, k } = JSON.parse(raw)
    if ([x, y, k].every(Number.isFinite) && k >= 0.55 && k <= 32)
      return zoomIdentity.translate(x, y).scale(k)
  } catch {
    /* View position is optional. */
  }
  return zoomIdentity
}

function initialView(scope: string) {
  try {
    const saved = sessionStorage.getItem('island-' + scope)
    if (saved && (saved === '전체' || views[scope]?.[saved])) return saved
  } catch {
    /* Allow browsing without storage. */
  }
  return ''
}
type Props = {
  scope: string
  clearSelection: () => void
  summary: Map<string, Summary>
  selected: string
  multi: Set<string> | null
  onSelect: (region: Region) => void
  onList: () => void
}
export function MapDrawing({
  scope,
  summary,
  selected,
  multi,
  onSelect,
  onList,
  clearSelection,
}: Props) {
  const [data, setData] = useState<Data>()
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  const [hover, setHover] = useState<string>()
  const [keyboard, setKeyboard] = useState('')
  const [view, setView] = useState(() => initialView(scope))
  const bounds = views[scope]?.[view || Object.keys(views[scope] ?? {})[0]]
  const viewId = scope + view
  const drawing = useRef<HTMLDivElement>(null)
  const zoomBar = useRef<HTMLDivElement>(null)
  const islandButton = useRef<HTMLButtonElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const behavior = useRef<ZoomBehavior<SVGSVGElement, unknown>>(null)
  const [pos, setPos] = useState(zoomIdentity)
  const [{ width: w, height: h, controls }, resize] = useState({
    width: 0,
    height: 0,
    controls: [] as ControlBox[],
  })
  useEffect(() => {
    const canvas = drawing.current!
    const tools = [zoomBar.current, islandButton.current].filter(
      (el): el is HTMLDivElement | HTMLButtonElement => !!el
    )
    const observer = new ResizeObserver(() => {
      const map = canvas.getBoundingClientRect()
      const controls = tools.map((el) => {
        const box = el.getBoundingClientRect()
        return {
          left: box.left - map.left,
          right: box.right - map.left,
          top: box.top - map.top,
          bottom: box.bottom - map.top,
        }
      })
      resize({ width: map.width, height: map.height, controls })
    })
    observer.observe(canvas)
    tools.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [scope, error])
  useEffect(() => {
    const ac = new AbortController()
    setError(false)
    fetch('/maps/' + boundaryVersion + '/' + scope + '.json', { signal: ac.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error()
        const result = await response.json()
        if (!result?.features?.length) throw new Error()
        if (!ac.signal.aborted) setData(result)
      })
      .catch(() => {
        if (!ac.signal.aborted) setError(true)
      })
    return () => ac.abort()
  }, [scope, retry])

  const paths = useMemo(
    () => (data && w && h ? draw(data, scope, bounds, w, h) : []),
    [data, w, h, scope, bounds]
  )
  useEffect(() => {
    if (!svg.current || !paths.length) return
    const canvas = select(svg.current)
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.55, 32])
      .clickDistance(6)
      .on('zoom', (e) => setPos(e.transform))
      .on('end', (e) => {
        try {
          sessionStorage.setItem('view-' + viewId, JSON.stringify(e.transform))
        } catch {
          /* No position cache */
        }
      })
    canvas.call(z).on('dblclick.zoom', null).call(z.transform, getPosition(viewId))
    behavior.current = z
    return () => {
      canvas.on('.zoom', null)
    }
  }, [paths, viewId])

  useEffect(() => {
    const found = paths.find((p) => p.r.id === selected)
    if (!found || !svg.current || !behavior.current) return
    if (bounds) {
      const [lon, lat] = found.geo
      const contains = ([x0, y0, x1, y1]: Bounds) => x0 <= lon && lon <= x1 && y0 <= lat && lat <= y1
      const other = Object.entries(views[scope]).find(([, extent]) => contains(extent))
      if (!contains(bounds) && other) {
        chooseView(other[0], false)
        return
      }
    }
    const prev = getPosition(viewId)
    const [x, y] = found.anchor
    const [xx, yy] = prev.apply([x, y])
    if (xx < 12 || xx > w - 12 || yy < 12 || yy > h - 12) {
      const k = Math.max(1, Math.min(10, Math.sqrt(1800 / found.area)))
      select(svg.current).call(
        behavior.current.transform,
        zoomIdentity.translate(w / 2 - x * k, h / 2 - y * k).scale(k)
      )
    }
  }, [selected, paths, w, h, viewId, bounds, scope])

  function scale(mult: number) {
    if (!svg.current || !behavior.current) return
    const canvas = select(svg.current)
    if (mult) canvas.call(behavior.current.scaleBy, mult)
    else canvas.call(behavior.current.transform, zoomIdentity)
  }
  function chooseView(name: string, manual = true) {
    if (manual && selected && !multi) clearSelection()
    const chosen = name === Object.keys(views[scope])[0] ? '' : name
    try {
      sessionStorage.setItem('island-' + scope, chosen)
      sessionStorage.removeItem('view-' + scope + chosen)
    } catch {
      /* The selected view still works in memory. */
    }
    setView(chosen)
    if (chosen === view) scale(0)
  }
  const visible = paths
    .filter((p) => {
      const [x, y] = pos.apply(p.anchor)
      return x >= 0 && x <= w && y >= 0 && y <= h
    })
    .map((p) => p.r.id)
  const entry = [keyboard, selected].find((id) => visible.includes(id)) ?? visible[0]
  const highlighted = keyboard || hover
  function pick(r: Region) {
    setHover(undefined)
    onSelect(r)
  }
  return (
    <div className={styles.drawing}>
      {views[scope] && (
        <div
          className={styles.islands}
          role="group"
          aria-label={t('지역 이동', '表示エリア', 'Map area')}
        >
          {[...Object.keys(views[scope]), '전체'].map((v, i) => (
            <button
              key={v}
              aria-pressed={view === v || (!view && i === 0)}
              onClick={() => chooseView(v)}
            >
              {t(v, ...viewLabels[v])}
            </button>
          ))}
        </div>
      )}
      <div ref={drawing} className={styles.canvas}>
        {error ? (
          <div className={styles.message} role="alert">
            <MapPinOff size={35} />
            <b>
              {t(
                '지도를 불러오지 못했어요.',
                '地図を読み込めませんでした。',
                'This map could not be loaded.'
              )}
            </b>
            <button onClick={onList}>{t('지역 목록 열기', '地域一覧を開く', 'Open place list')}</button>
            <button onClick={() => setRetry((v) => v + 1)}>
              <RotateCw size={15} />
              {t('다시 시도', '再試行', 'Try again')}
            </button>
          </div>
        ) : !data ? (
          <div className={styles.message} role="status">
            {t('지도를 펼치는 중…', '地図を読み込み中…', 'Loading map…')}
          </div>
        ) : (
          <svg
            ref={svg}
            role="group"
            aria-label={t(
              '지역 선택 지도. 방향키로 이전 또는 다음 지역으로 이동하고 Enter로 선택하세요.',
              '地域選択地図。矢印キーで前後に移動し、Enter キーで選択します。',
              'Map. Use the arrow keys to move between places and Enter to select.'
            )}
            width="100%"
            height="100%"
            viewBox={'0 0 ' + w + ' ' + h}
            className={styles.map}
            onPointerDown={() => {
              setKeyboard('')
              setHover(undefined)
            }}
            onPointerLeave={() => setHover(undefined)}
          >
            <defs>
              <pattern id="hatch" width="7" height="7" patternUnits="userSpaceOnUse">
                <rect width="7" height="7" fill="#FFF8E9" />
                <path d="M-1 1L1 -1 M0 7L7 0 M6 8L8 6" stroke="var(--pass-stripe)" strokeWidth="1.3" />
              </pattern>
            </defs>
            <g className={styles.land} transform={pos.toString()}>
              {paths.map(({ r, d }) => {
                const kind = summary.get(r.id)?.kind
                const picked = multi ? multi.has(r.id) : selected === r.id
                return (
                  <path
                    d={d}
                    key={r.id}
                    vectorEffect="non-scaling-stroke"
                    role="button"
                    tabIndex={entry === r.id ? 0 : -1}
                    aria-pressed={picked}
                    data-id={r.id}
                    data-kind={kind ?? 'empty'}
                    aria-label={
                      r.path +
                      ' · ' +
                      (kind
                        ? visitLabels[kind] + ' ' + entryCount(summary.get(r.id)?.count ?? 0)
                        : t('기록 없음', '未記録', 'No entry'))
                    }
                    fill={multi && picked ? fill.visit : kind ? fill[kind] : 'var(--paper)'}
                    data-hover={hover === r.id && !keyboard && !picked}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(':focus-visible')) {
                        setHover(undefined)
                        setKeyboard(r.id)
                      }
                    }}
                    onBlur={() => setKeyboard('')}
                    onPointerMove={(e) => {
                      // A panel resize can move a new district under a stationary pointer.
                      if (!e.buttons && e.pointerType === 'mouse' && (e.movementX || e.movementY)) {
                        setHover(r.id)
                      }
                    }}
                    onPointerLeave={() => setHover(undefined)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setKeyboard(r.id)
                        pick(r)
                        return
                      }
                      if (!e.key.startsWith('Arrow') || !visible.length) return
                      e.preventDefault()
                      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
                      const next =
                        visible[(visible.indexOf(r.id) + visible.length + step) % visible.length]
                      svg.current
                        ?.querySelector<SVGPathElement>('[data-id="' + next + '"]')
                        ?.focus({ preventScroll: true })
                    }}
                    onClick={(e) => {
                      if (!e.defaultPrevented) pick(r)
                    }}
                  />
                )
              })}
              {paths
                .filter(
                  (p) => p.r.id === highlighted || (!multi && p.r.id === selected) || multi?.has(p.r.id)
                )
                .map((p) => (
                  <path
                    key={p.r.id}
                    d={p.d}
                    fill="none"
                    pointerEvents="none"
                    stroke="var(--ink)"
                    strokeWidth={p.r.id === keyboard ? 5 : 2.8}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              {keyboard && (
                <path
                  d={paths.find((p) => p.r.id === keyboard)?.d}
                  fill="none"
                  pointerEvents="none"
                  stroke="var(--cheddar)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </g>
            {mapLabels(paths, pos, scope, summary, selected, multi, highlighted, w, h, controls, pick)}
          </svg>
        )}
      </div>
      {!error && (
        <div ref={zoomBar} className={styles.zoom}>
          <button
            aria-label={t('지도 확대', '拡大', 'Zoom in')}
            disabled={pos.k >= 32}
            onClick={() => scale(1.5)}
          >
            <Plus />
          </button>
          <button
            aria-label={t('지도 축소', '縮小', 'Zoom out')}
            disabled={pos.k <= 0.55}
            onClick={() => scale(1 / 1.5)}
          >
            <Minus />
          </button>
          <button
            aria-label={t('지도 위치 초기화', '地図の位置をリセット', 'Reset map')}
            onClick={() => scale(0)}
          >
            <Maximize size={18} />
          </button>
        </div>
      )}
      {scope === 'JP' && (
        <button
          ref={islandButton}
          className={styles.okinawa}
          onClick={() => onSelect(byId.get('JP-47')!)}
        >
          {t('오키나와현', '沖縄県', 'Okinawa')}
        </button>
      )}
    </div>
  )
}

function mapLabels(
  paths: ReturnType<typeof draw>,
  pos: ZoomTransform,
  scope: string,
  summary: Map<string, Summary>,
  selected: string,
  multi: Set<string> | null,
  hover: string | undefined,
  w: number,
  h: number,
  controls: ControlBox[],
  onSelect: (r: Region) => void
) {
  const sizes: Array<[number, number, number]> = []
  const kr = scope === 'KR'
  const narrow = w < 620 || h < 410
  const font = narrow ? 12 : kr ? 15 : 14
  const landmarks = new Set(['JP-01', 'JP-13', 'JP-27', 'JP-40', 'JP-04', 'JP-23', 'JP-34', 'JP-46'])
  const priority = (id: string) =>
    id === selected && !multi
      ? 4
      : id === hover || multi?.has(id)
        ? 3
        : summary.has(id)
          ? 2
          : landmarks.has(id)
            ? 1
            : 0
  return (
    <g aria-hidden="true" className={styles.labels} pointerEvents="none" textAnchor="middle">
      {[...paths]
        .sort((a, b) => priority(b.r.id) - priority(a.r.id))
        .map(({ r, anchor, area }) => {
          const [px, py] = pos.apply(anchor as [number, number])
          const selectedHere = !multi && r.id === selected
          const active = r.id === hover || selectedHere
          const label = active ? r.name : r.short
          const half = label.length * font * (language === 'en' ? 0.296 : 0.47) + (active ? 13 : 3)
          const callout =
            scope === 'KR-23' && pos.k < 1.75 && (narrow || area < font * half * 2.6)
              ? incheonOffsets[r.id]
              : null
          const shift = kr && pos.k < 1.75 ? overrides[r.id.slice(-2)] : callout
          const offsetX = shift ? shift[0] * Math.min(68, w * 0.125, h * 0.118) : 0
          const offsetY = shift ? shift[1] * Math.min(44, h * 0.075) : 0
          if (px < 0 || py < 0 || px > w || py > h) return null
          let x = Math.max(half + 3, Math.min(w - half - 3, px + offsetX))
          let y = Math.max(selectedHere ? 45 : 17, Math.min(h - 17, py + offsetY))
          const collides = (cy: number) =>
            sizes.some(
              ([a, b, d]) =>
                Math.abs(x - a) < half + d + 3 && Math.abs(cy - b) < (active ? 32 : font + 10)
            )
          // Moving keyboard focus must not place the next name over the selected pin.
          if (active && !selectedHere && collides(y)) {
            y =
              [32, -32, 64, -64]
                .map((dy) => y + dy)
                .find((cy) => cy >= 17 && cy <= h - 17 && !collides(cy)) ?? y
          }
          for (const box of controls) {
            if (
              x + half < box.left ||
              x - half > box.right ||
              y + 17 < box.top ||
              y - (selectedHere ? 45 : 17) > box.bottom
            )
              continue
            x = box.left > w / 2 ? box.left - half - 4 : box.right + half + 4
          }
          const kind = summary.get(r.id)?.kind
          const picked = multi?.has(r.id)
          const display =
            active ||
            ((kr ||
              callout ||
              landmarks.has(r.id) ||
              r.id === 'JP-13421' ||
              area * pos.k ** 2 > font * half * 2.6) &&
              !collides(y))
          if (display) sizes.push([x, y, half])
          if (selectedHere) sizes.push([x, y - 30, 15])
          if (picked)
            return (
              <g key={r.id} transform={'translate(' + px + ',' + py + ')'}>
                <circle r="11" fill="#372411" />
                <path d="M-5 0l3.5 4 7-8" fill="none" stroke="white" strokeWidth="2.3" />
              </g>
            )
          return (
            <g key={r.id}>
              {display && (shift || Math.abs(x - px) > 6 || Math.abs(y - py) > 6) && (
                <>
                  <line x1={px} y1={py} x2={x} y2={y} stroke="#755632" strokeWidth="1.2" />
                  <circle cx={px} cy={py} r="2.6" fill="#543519" />
                </>
              )}
              {active && (
                <rect x={x - half} y={y - 14} width={half * 2} height={28} rx={8} fill="#372411" />
              )}
              {selectedHere && <image href="/cheese.svg" x={x - 14} y={y - 44} width="28" height="32" />}
              {!active &&
                kind &&
                kind !== 'pass' &&
                (display ||
                  !sizes.some(([a, b, d]) => Math.abs(x - a) < d + 6 && Math.abs(y - b) < 16)) && (
                  <g transform={'translate(' + x + ',' + (y - (display ? font * 0.9 : 0)) + ')'}>
                    {kind === 'live' ? (
                      <path fill="var(--ink)" d="M-6-1 0-6l6 5v6H2V1h-4v4h-4Z" />
                    ) : kind === 'stay' ? (
                      <path fill="#372411" d="M0-5A5 5 0 1 0 5 1 5 5 0 0 1 0-5" />
                    ) : (
                      <circle r="3.3" fill="#412C17" />
                    )}
                  </g>
                )}
              {display && (
                <text
                  onClick={(e) => {
                    if (!e.defaultPrevented) onSelect(r)
                  }}
                  x={x}
                  y={y}
                  fontSize={font}
                  dy=".35em"
                  fill={active ? '#fff' : '#472D15'}
                  stroke={active ? 'none' : kind && kind !== 'pass' ? fill[kind] : 'var(--paper)'}
                  strokeWidth={3.5}
                  paintOrder="stroke"
                >
                  {label}
                </text>
              )}
            </g>
          )
        })
        .reverse()}
    </g>
  )
}
