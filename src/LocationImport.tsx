import { useEffect, useRef, useState } from 'react'
import { Check, Download, FileUp, Search, ShieldCheck, X } from 'lucide-react'
import { byId, dateText, searchRegions, today, visitLabels, type Kind, type Visit } from './domain'
import { entryCount, language, placeCount, t } from './i18n'
import { analyzeLocations, saveLocations, type ScanResult } from './locations'
import { Heading, KindMark } from './RecordForms'
import s from './LocationImport.module.css'

type Props = { back: () => void; all: Visit[]; onSaved: (visits: Visit[]) => void }

function pointCount(count: number) {
  const n = count.toLocaleString(language)
  return t(`${n}개`, `${n}点`, count === 1 ? '1 point' : `${n} points`)
}

function message(e: unknown) {
  return e instanceof Error && e.message
    ? e.message
    : t(
        '처리하지 못했습니다. 다시 시도해 주세요.',
        '処理できませんでした。もう一度お試しください。',
        'Unable to complete the import. Please try again.'
      )
}

function FileGuide() {
  return (
    <>
      <div className={s.intro}>
        <h3>{t('좌표에서 다녀온 지역 찾기', '座標から訪れた地域を探す', 'Find places you visited')}</h3>
        <p>
          {t(
            '한국과 일본의 지역을 찾아 보여드려요. 같은 지역의 좌표는 한 건으로 묶고, 확인한 지역만 기록합니다.',
            '韓国と日本の地域を判定します。同じ地域の座標は1件にまとめ、選んだ地域だけを記録します。',
            'Find places in Korea and Japan. Points in the same area become one entry. You choose what to save.'
          )}
        </p>
      </div>
      <div className={s.formats}>
        <strong>CSV · UTF-8</strong>
        <p>
          {t(
            '첫 줄에 열 이름을 넣어 주세요.',
            '先頭行に列名を入れてください。',
            'Include column names in the first row.'
          )}
        </p>
        <p>
          <code>lat,lng</code> {t('또는', 'または', 'or')} <code>latitude,longitude</code>
        </p>
        <a href="/sample.csv" download="sample.csv">
          <Download size={17} aria-hidden="true" />
          {t('예제 CSV 다운로드', 'サンプルCSVをダウンロード', 'Download sample CSV')}
        </a>
        <strong>GeoJSON</strong>
        <p>
          {t(
            'Point, MultiPoint, LineString, Feature, FeatureCollection 등',
            'Point、MultiPoint、LineString、Feature、FeatureCollection など',
            'Point, MultiPoint, LineString, Feature and FeatureCollection'
          )}
        </p>
      </div>
      <p className={s.privacy}>
        <ShieldCheck size={21} aria-hidden="true" />
        {t(
          '파일은 이 브라우저에서만 읽습니다. 파일을 업로드하거나 원본 좌표를 저장하지 않습니다.',
          'ファイルはこのブラウザーでのみ処理します。アップロードや元の座標の保存は行いません。',
          'The file stays in this browser. Chizu does not upload it or store the original coordinates.'
        )}
      </p>
    </>
  )
}

function Summary({ result }: { result: ScanResult }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  const points = result.matches.reduce((n, m) => n + m.count, 0)
  const skipped = result.total - points
  const reasons = [
    [result.invalid, t('잘못된 좌표', '無効な座標', 'Invalid coordinates')],
    [result.outside, t('지도 범위 밖', '地図の範囲外', 'Outside the map')],
    [result.ambiguous, t('지역을 특정할 수 없음', '地域を特定できない', 'Ambiguous location')],
    [result.unavailable, t('지도 데이터 없음', '地図データなし', 'Map data unavailable')],
  ] as const
  return (
    <div className={s.summary}>
      <h3 ref={heading} tabIndex={-1}>
        {points
          ? t(
              `${placeCount(result.matches.length)}을 찾았어요`,
              `${placeCount(result.matches.length)}が見つかりました`,
              `Found ${placeCount(result.matches.length)}`
            )
          : t('일치하는 지역이 없어요', '一致する地域がありません', 'No matching places')}
      </h3>
      <p>
        {t(
          `좌표 ${pointCount(result.total)} 중 ${pointCount(points)}를 분류했습니다.`,
          `全${pointCount(result.total)}のうち${pointCount(points)}を分類しました。`,
          `Matched ${points.toLocaleString(language)} of ${pointCount(result.total)}.`
        )}
      </p>
      {skipped > 0 && (
        <details open={!points}>
          <summary>
            {t(
              `제외한 좌표 ${pointCount(skipped)}`,
              `除外した座標 ${pointCount(skipped)}`,
              `Skipped ${pointCount(skipped)}`
            )}
          </summary>
          <dl>
            {reasons.map(
              ([n, reason]) =>
                n > 0 && (
                  <div key={reason}>
                    <dt>{reason}</dt>
                    <dd>{pointCount(n)}</dd>
                  </div>
                )
            )}
          </dl>
        </details>
      )}
      {!points && (
        <p>
          {t(
            '위도·경도 순서와 파일 형식을 확인하고 다시 선택해 주세요.',
            '緯度・経度の順序とファイル形式を確認して選び直してください。',
            'Check the coordinate order and file format, then choose another file.'
          )}
        </p>
      )}
    </div>
  )
}

function Options({
  kind,
  date,
  setKind,
  setDate,
}: {
  kind: Kind
  date: string | null
  setKind: (value: Kind) => void
  setDate: (value: string | null) => void
}) {
  const invalid = date !== null && (!date || date > today())
  return (
    <>
      <fieldset>
        <legend>{t('방문 유형', '訪問の種類', 'Visit type')}</legend>
        <div className={s.kinds}>
          {(Object.keys(visitLabels) as Kind[]).map((key) => (
            <button key={key} aria-pressed={key === kind} onClick={() => setKind(key)}>
              <KindMark kind={key} />
              {visitLabels[key]}
              {key === kind && <Check size={15} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="import-date">
          {t('날짜', '日付', 'Date')} <small>{t('오늘까지', '今日まで', 'Up to today')}</small>
        </label>
        <div className={s.date}>
          <input
            id="import-date"
            type={date === null ? 'text' : 'date'}
            placeholder={date === null ? t('연도. 월. 일.', '年 / 月 / 日', 'YYYY-MM-DD') : undefined}
            max={date === null ? undefined : today()}
            disabled={date === null}
            value={date ?? ''}
            required={date !== null}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'import-date-error' : undefined}
            onChange={(e) => setDate(e.target.value)}
          />
          <button aria-pressed={date === null} onClick={() => setDate(date === null ? today() : null)}>
            {date === null && <Check size={16} aria-hidden="true" />}
            {dateText(null)}
          </button>
        </div>
        {invalid && (
          <p role="alert" id="import-date-error">
            {t(
              '오늘까지의 날짜를 고르거나 ‘날짜 모름’을 눌러 주세요.',
              '今日以前の日付か「日付不明」を選んでください。',
              'Choose today or an earlier date, or select “Unknown date”.'
            )}
          </p>
        )}
      </div>
    </>
  )
}

function Places({
  matches,
  duplicates,
  excluded,
  setExcluded,
}: {
  matches: ScanResult['matches']
  duplicates: Set<string>
  excluded: Set<string>
  setExcluded: (next: Set<string>) => void
}) {
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const visible = query.trim()
    ? new Set(
        searchRegions(
          matches.map((m) => byId.get(m.regionId)!),
          query
        ).map((r) => r.id)
      )
    : null
  const rows = visible ? matches.filter((m) => visible.has(m.regionId)) : matches
  const available = rows.filter((m) => !duplicates.has(m.regionId)).map((m) => m.regionId)
  const allSelected = available.every((id) => !excluded.has(id))
  function toggle(ids: string[], exclude: boolean) {
    const next = new Set(excluded)
    for (const id of ids) {
      if (exclude) next.add(id)
      else next.delete(id)
    }
    setExcluded(next)
  }
  return (
    <div role="group" aria-labelledby="import-places">
      <div className={s.listHead}>
        <strong id="import-places">{t('지역 선택', '地域の選択', 'Select places')}</strong>
        {!!available.length && (
          <button onClick={() => toggle(available, allSelected)}>
            {allSelected
              ? visible
                ? t('결과 선택 해제', '検索結果の選択解除', 'Deselect results')
                : t('모두 해제', 'すべて解除', 'Deselect all')
              : visible
                ? t('결과 전체 선택', '検索結果をすべて選択', 'Select results')
                : t('모두 선택', 'すべて選択', 'Select all')}
          </button>
        )}
      </div>
      {matches.length > 12 && (
        <div className={s.search}>
          <Search size={18} aria-hidden="true" />
          <input
            ref={search}
            value={query}
            aria-label={t('지역 검색', '地域を検索', 'Search places')}
            placeholder={t('지역 이름 검색', '地名を検索', 'Search places')}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              aria-label={t('검색어 지우기', '検索語をクリア', 'Clear search')}
              onClick={() => {
                setQuery('')
                search.current?.focus()
              }}
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
      {rows.map(({ regionId, count }) => {
        const region = byId.get(regionId)!
        const duplicate = duplicates.has(regionId)
        const checked = !duplicate && !excluded.has(regionId)
        return (
          <label className={s.row} key={regionId}>
            <input
              type="checkbox"
              checked={checked}
              disabled={duplicate}
              onChange={() => toggle([regionId], checked)}
            />
            <span>
              {region.path}
              {region.native && (
                <small lang={region.country === 'KR' ? 'ko' : 'ja'}>{region.native}</small>
              )}
            </span>
            <small>
              {pointCount(count)}
              {duplicate && <b>{t('중복 제외', '重複を除外', 'Duplicate')}</b>}
            </small>
          </label>
        )
      })}
      {!rows.length && (
        <p role="status">
          {t('검색한 지역이 없습니다.', '一致する地域がありません。', 'No matching places.')}
        </p>
      )}
    </div>
  )
}

function Preview({ result, all, onSaved, back }: Props & { result: ScanResult }) {
  const [kind, setKind] = useState<Kind>('visit')
  const [date, setDate] = useState<string | null>(null)
  const [excluded, setExcluded] = useState(new Set<string>())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const duplicates = new Set(
    all.filter((v) => !v.unresolved && v.kind === kind && v.date === date).map((v) => v.regionId)
  )
  const fresh = result.matches.filter((m) => !duplicates.has(m.regionId))
  const duplicateCount = result.matches.length - fresh.length
  const ids = fresh.filter((m) => !excluded.has(m.regionId)).map((m) => m.regionId)
  const ready = ids.length > 0 && (date === null || (!!date && date <= today()))
  async function save() {
    if (!ready || busy) return
    setError('')
    setBusy(true)
    try {
      onSaved(await saveLocations(ids, kind, date))
    } catch (e) {
      setError(message(e))
      setBusy(false)
    }
  }
  return (
    <>
      <Heading
        title={t('가져올 지역 확인', '読み込む地域の確認', 'Review places')}
        back={busy ? undefined : back}
      />
      <div className={s.body}>
        <Summary result={result} />
        {!!result.matches.length && (
          <fieldset className={s.options} disabled={busy}>
            <Options
              kind={kind}
              date={date}
              setKind={(v) => {
                setKind(v)
                setError('')
              }}
              setDate={(v) => {
                setDate(v)
                setError('')
              }}
            />
            {duplicateCount > 0 && (
              <p className={s.duplicate}>
                {t(
                  '지역과 날짜, 방문 유형이 모두 같은 기록은 제외했습니다.',
                  '地域、日付、訪問の種類がすべて同じ記録は除外しました。',
                  'Entries with the same place, date and visit type are skipped.'
                )}
              </p>
            )}
            <Places
              matches={result.matches}
              duplicates={duplicates}
              excluded={excluded}
              setExcluded={(next) => {
                setExcluded(next)
                setError('')
              }}
            />
          </fieldset>
        )}
      </div>
      <div className={s.footer}>
        {error && <p role="alert">{error}</p>}
        {result.matches.length ? (
          <>
            <p role="status">
              {t(
                `${placeCount(result.matches.length)} 중 ${placeCount(ids.length)} 선택 · 중복 ${placeCount(duplicateCount)} 제외`,
                `全${placeCount(result.matches.length)}・${placeCount(ids.length)}選択・重複${placeCount(duplicateCount)}除外`,
                `${ids.length} of ${result.matches.length} selected · ${duplicateCount} duplicate${duplicateCount === 1 ? '' : 's'} skipped`
              )}
            </p>
            <button className="primary" disabled={busy || !ready} onClick={save}>
              {busy
                ? t('저장 중…', '保存中…', 'Saving…')
                : t(
                    `선택한 ${entryCount(ids.length)} 저장`,
                    `選択した${entryCount(ids.length)}を保存`,
                    `Save ${entryCount(ids.length)}`
                  )}
            </button>
          </>
        ) : (
          <button className="lineButton" onClick={back}>
            {t('다른 파일 선택', '別のファイルを選択', 'Choose another file')}
          </button>
        )}
      </div>
    </>
  )
}

export function LocationImport({ back, all, onSaved }: Props) {
  const [result, setResult] = useState<ScanResult>()
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  function cancel() {
    controller.current?.abort()
    controller.current = null
    setProgress(null)
  }
  async function read(file: File) {
    const task = new AbortController()
    controller.current = task
    setError('')
    setProgress(0)
    try {
      const found = await analyzeLocations(file, task.signal, (n) => {
        if (!task.signal.aborted) setProgress(Math.max(0, Math.min(100, Math.round(n))))
      })
      if (!task.signal.aborted) setResult(found)
    } catch (e) {
      if (!task.signal.aborted) setError(message(e))
    } finally {
      if (controller.current === task) {
        controller.current = null
        setProgress(null)
      }
    }
  }
  const title = t('좌표 파일 가져오기', '座標ファイルを読み込む', 'Import coordinates')
  if (result)
    return <Preview back={() => setResult(undefined)} all={all} onSaved={onSaved} result={result} />
  return (
    <>
      <Heading title={title} back={progress === null ? back : cancel} />
      <div className={s.body}>
        {progress === null ? (
          <FileGuide />
        ) : (
          <div className={s.loading}>
            <strong role="status">
              {t('지역을 찾고 있어요', '地域を検索中', 'Finding places')}{' '}
              <span aria-hidden="true">· {progress}%</span>
            </strong>
            <progress
              value={progress}
              max={100}
              aria-label={t('좌표 분석 진행률', '座標の解析状況', 'Coordinate analysis progress')}
            />
          </div>
        )}
      </div>
      <div className={s.footer}>
        {error && <p role="alert">{error}</p>}
        {progress === null ? (
          <>
            <p>
              {t(
                '최대 10 MiB · 좌표 100,000개',
                '最大10 MiB・100,000点',
                'Up to 10 MiB · 100,000 points'
              )}
            </p>
            <input
              type="file"
              ref={input}
              hidden
              accept=".csv,.geojson,.json,text/csv,application/geo+json,application/json"
              aria-label={title}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) void read(file)
              }}
            />
            <button className="primary" onClick={() => input.current?.click()}>
              <FileUp size={18} aria-hidden="true" />
              {t('파일 선택', 'ファイルを選択', 'Choose file')}
            </button>
          </>
        ) : (
          <button className="lineButton" onClick={cancel}>
            {t('분석 취소', '解析をキャンセル', 'Cancel analysis')}
          </button>
        )}
      </div>
    </>
  )
}
