import { t, placeCount, entryCount, selectionCount } from './i18n'
import { categoryLabel, formerPlace } from './domain'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  MapPin,
  Search,
  X,
  PenLine,
  ChevronDown,
  Map,
  Trash2,
} from 'lucide-react'
import {
  byId,
  categories,
  dateText,
  regionTitle,
  regions,
  searchRegions,
  today,
  visitLabels,
  type Country,
  type Kind,
  type Region,
  type Summary,
  type Visit,
} from './domain'
import { makeVisits, removeVisits, saveVisits, storageError, type Draft } from './data'
import s from './Forms.module.css'

export function KindMark({ kind }: { kind: Kind | 'empty' }) {
  return <span className={'mark ' + kind} aria-hidden="true" />
}
export function Modal({ children, close }: { children: ReactNode; close: () => void }) {
  const [lastFocus] = useState(() => document.activeElement)
  return (
    <Dialog.Root
      open
      onOpenChange={(value) => {
        if (!value) close()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className={s.overlay} />
        <Dialog.Content
          className={s.modal}
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            if (lastFocus instanceof HTMLElement && lastFocus.isConnected)
              lastFocus.focus({ preventScroll: true })
          }}
        >
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Heading({ title, back }: { title: string; back?: () => void }) {
  return (
    <div className={s.heading}>
      {back ? (
        <button aria-label={t('뒤로', '戻る', 'Back')} onClick={back}>
          <ArrowLeft />
        </button>
      ) : (
        <span />
      )}
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.Close aria-label={t('닫기', '閉じる', 'Close')}>
        <X size={22} />
      </Dialog.Close>
    </div>
  )
}
export function Chooser({
  country,
  parent,
  mode,
  onPick,
  multi,
  summary,
  back,
  done,
}: {
  country: Country
  parent: Region | null
  mode: 'browse' | 'add' | 'parent' | 'multi'
  onPick: (r: Region) => void
  multi?: Set<string> | null
  summary: Map<string, Summary>
  back?: () => void
  done?: () => void
}) {
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const local = parent && !all && !query
  const choices = regions.filter(
    (r) =>
      r.country === country &&
      (mode === 'parent'
        ? !r.parentId
        : mode === 'multi'
          ? r.parentId === parent?.id
          : local
            ? r.parentId === parent.id
            : mode === 'add'
              ? r.parentId
              : !!query || !r.parentId)
  )
  const found = searchRegions(choices, query)
  function navigate(e: KeyboardEvent) {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter' && e.target === box.current && found[0]) {
      e.preventDefault()
      onPick(found[0])
      return
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const buttons = Array.from(list.current?.querySelectorAll('button') ?? [])
    const next = buttons.indexOf(e.target as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1)
    if (next < 0) box.current?.focus()
    else buttons[next]?.focus()
  }
  return (
    <>
      <Heading
        title={
          mode === 'browse'
            ? t('지역 검색', '地域を検索', 'Search places')
            : mode === 'parent'
              ? t('먼저 상위 지역을 고르세요', '広域の地域を選択', 'Choose an area first')
              : mode === 'multi'
                ? t('여러 지역 선택', '複数の地域を選択', 'Select places')
                : t('기록할 지역 선택', '記録する場所を選択', 'Choose a place')
        }
        back={back}
      />
      <div className={s.search} onKeyDown={navigate}>
        <label>
          <Search size={20} />
          <input
            type="search"
            autoFocus
            ref={box}
            aria-label={t('지역 검색', '地域を検索', 'Search places')}
            placeholder={
              country === 'KR'
                ? t(
                    '시도 또는 시군구 검색',
                    '広域自治体・市・郡・区を検索',
                    'Search cities or districts'
                  )
                : t('한글 또는 일본어로 검색', '日本語・韓国語・英語で検索', 'Search by place name')
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              if (list.current) list.current.scrollTop = 0
            }}
          />
        </label>
        <div className={s.results}>
          <span role="status">
            {country === 'KR' ? t('한국', '韓国', 'Korea') : t('일본', '日本', 'Japan')}
            {(local || mode === 'multi') && mode !== 'parent' ? ' · ' + parent?.name : ''} ·{' '}
            {placeCount(found.length)}
          </span>
          {parent && !query && mode !== 'multi' && mode !== 'parent' && (
            <button onClick={() => setAll(!all)}>
              {all ? t('이 지역만', 'この地域のみ', 'This area') : t('전체 지역', '全地域', 'All areas')}
            </button>
          )}
        </div>
        <div className={s.entries} ref={list}>
          {found.map((r) => {
            const stat = summary.get(r.id)
            const picked = multi?.has(r.id)
            return (
              <button key={r.id} onClick={() => onPick(r)} aria-pressed={multi ? picked : undefined}>
                <MapPin size={19} />
                <span>
                  <b>{r.path}</b>
                  {r.native && <small lang={r.country === 'JP' ? 'ja' : 'ko'}>{r.native}</small>}
                </span>
                {stat && (
                  <small>
                    {visitLabels[stat.kind]} · {entryCount(stat.count)}
                  </small>
                )}
                {picked ? <Check size={20} /> : <ChevronRight size={17} />}
              </button>
            )
          })}
          {!found.length && (
            <p className={s.notice}>
              {t(
                '일치하는 지역이 없어요. 국가나 지명을 확인해 주세요.',
                '一致する地域がありません。国と地名を確認してください。',
                'No places found. Check the country or spelling.'
              )}
            </p>
          )}
        </div>
      </div>
      {mode === 'multi' && (
        <div className={s.footer}>
          <button className="primary" onClick={done}>
            {selectionCount(multi?.size ?? 0)} · {t('지도로 돌아가기', '地図に戻る', 'Back to map')}
          </button>
        </div>
      )}
    </>
  )
}

export function Editor({
  hidden,
  batch,
  items,
  allVisits,
  original,
  onChangeRegion,
  onSave,
  back,
  dirty,
}: {
  hidden: boolean
  batch: boolean
  items: Region[]
  allVisits: Visit[]
  original?: Visit
  onChangeRegion: () => void
  onSave: (v: Visit[]) => void
  back?: () => void
  dirty: (v: boolean) => void
}) {
  const [form, setForm] = useState<Draft>(() => ({
    title: original?.title ?? '',
    category: original?.category ?? '',
    address: original?.address ?? '',
    memo: original?.memo ?? '',
    kind: original?.kind ?? 'visit',
    date: original ? original.date : batch ? null : today(),
  }))
  const [allowed, setAllowed] = useState<string[]>([])
  const [expanded, setExpanded] = useState(!!(form.category || form.memo || form.address))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [old, setOld] = useState<Visit>()
  const dateInput = useRef<HTMLInputElement>(null)
  const candidates = new Set(items.map((r) => r.id))
  const duplicates = allVisits.filter(
    (v) =>
      !v.unresolved &&
      v.id !== original?.id &&
      candidates.has(v.regionId) &&
      v.date === form.date &&
      v.kind === form.kind
  )
  const ids = items
    .filter((r) => allowed.includes(r.id) || !duplicates.some((v) => v.regionId === r.id))
    .map((r) => r.id)
  function change(next: Partial<Draft>) {
    dirty(true)
    setError('')
    setForm((f) => ({ ...f, ...next }))
    if ('date' in next || 'kind' in next) setAllowed([])
  }
  async function submit() {
    if (saving || !ids.length) return
    const date = form.date === null ? null : (dateInput.current?.value ?? '')
    if (date !== null && (!date || date > today())) {
      setForm((f) => ({ ...f, date }))
      setError(
        t(
          '오늘까지의 날짜를 고르거나 ‘날짜 모름’을 눌러 주세요.',
          '今日以前の日付か「日付不明」を選んでください。',
          'Choose today, a past date or Unknown date.'
        )
      )
      dateInput.current?.focus()
      return
    }
    setSaving(true)
    try {
      const visits = makeVisits(ids, { ...form, date }, original, batch)
      await saveVisits(visits, original)
      dirty(false)
      onSave(visits)
    } catch (e) {
      setError(storageError(e))
      setSaving(false)
    }
  }
  if (hidden) return null
  if (old)
    return (
      <>
        <Heading title={t('기존 기록', '既存の記録', 'Existing entry')} back={() => setOld(undefined)} />
        <div className={s.body}>
          <Article visit={old} />
        </div>
      </>
    )
  return (
    <>
      <Heading
        title={
          original
            ? t('기록 수정', '記録を編集', 'Edit entry')
            : batch
              ? t('여러 지역 기록', '複数の地域を記録', 'Add multiple places')
              : t('방문 기록', '記録を追加', 'Add entry')
        }
        back={back}
      />
      <form
        noValidate
        className={s.form}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className={s.body}>
          <div className={s.place}>
            <div>
              <small>{t('지역', '場所', 'Place')}</small>
              <strong>{batch ? selectionCount(items.length) : items[0].path}</strong>
              {batch ? (
                <p>{items.map((r) => r.name).join(' · ')}</p>
              ) : (
                items[0].native && (
                  <p lang={items[0].country === 'JP' ? 'ja' : 'ko'}>{items[0].native}</p>
                )
              )}
            </div>
            {!batch && (
              <button type="button" className="lineButton" onClick={onChangeRegion}>
                {t('변경', '変更', 'Change')}
              </button>
            )}
          </div>
          <fieldset>
            <legend>{t('방문 유형', '訪問の種類', 'Visit type')}</legend>
            <div className={s.segments}>
              {(Object.keys(visitLabels) as Kind[]).map((key) => (
                <button
                  type="button"
                  aria-pressed={form.kind === key}
                  key={key}
                  onClick={() => change({ kind: key })}
                >
                  <KindMark kind={key} />
                  {visitLabels[key]}
                  {form.kind === key && <Check size={15} />}
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor="visited">
              {t('날짜', '日付', 'Date')} <small>{t('오늘까지', '今日まで', 'Today or earlier')}</small>
            </label>
            <div className={s.date}>
              <input
                id="visited"
                type={form.date === null ? 'text' : 'date'}
                placeholder={
                  form.date === null ? t('연도. 월. 일.', '年 / 月 / 日', 'YYYY-MM-DD') : undefined
                }
                aria-invalid={!!error && form.date !== null && (!form.date || form.date > today())}
                aria-describedby={error ? 'save-error' : undefined}
                value={form.date ?? ''}
                ref={dateInput}
                max={form.date === null ? undefined : today()}
                required={form.date !== null}
                disabled={form.date === null}
                onChange={(e) => change({ date: e.target.value })}
              />
              <button
                type="button"
                className="lineButton"
                aria-pressed={form.date === null}
                onClick={() => change({ date: form.date === null ? today() : null })}
              >
                {form.date === null && <Check size={16} />}
                {t('날짜 모름', '日付不明', 'Unknown date')}
              </button>
            </div>
          </div>
          {!batch && (
            <>
              <label>
                {t('제목', 'タイトル', 'Title')} <small>{t('선택', '任意', 'Optional')}</small>
                <input
                  value={form.title}
                  maxLength={100}
                  placeholder={t('어떤 하루였나요?', 'どんな一日でしたか？', 'How was your day?')}
                  onChange={(e) => change({ title: e.target.value })}
                />
              </label>
              <button
                type="button"
                className={s.expand}
                onClick={() => setExpanded(!expanded)}
                aria-expanded={expanded}
              >
                <PenLine size={18} />
                {t('메모 · 분류 · 주소', 'メモ・カテゴリー・住所', 'Notes, category and address')}{' '}
                <ChevronDown size={17} />
              </button>
              {expanded && (
                <>
                  <label>
                    {t('메모', 'メモ', 'Notes')} <small>{t('선택', '任意', 'Optional')}</small>
                    <textarea
                      value={form.memo}
                      rows={3}
                      maxLength={10000}
                      placeholder={t(
                        '다음에 다시 떠올리고 싶은 것들',
                        '覚えておきたいこと',
                        'What would you like to remember?'
                      )}
                      onChange={(e) => change({ memo: e.target.value })}
                    />
                  </label>
                  <label>
                    {t('분류', 'カテゴリー', 'Category')} <small>{t('선택', '任意', 'Optional')}</small>
                    <select value={form.category} onChange={(e) => change({ category: e.target.value })}>
                      <option value="">{t('분류 없음', '未分類', 'No category')}</option>
                      {categories.map((key) => (
                        <option key={key} value={key}>
                          {categoryLabel(key)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {t('상세 주소', '住所', 'Address')} <small>{t('선택', '任意', 'Optional')}</small>
                    <input
                      value={form.address}
                      maxLength={300}
                      onChange={(e) => change({ address: e.target.value })}
                    />
                  </label>
                </>
              )}
            </>
          )}
          {!!duplicates.length && (
            <div className={s.duplicate}>
              <b>
                {t(
                  '같은 날짜와 유형으로 남긴 기록이 있어요.',
                  '同じ日付と種類の記録があります。',
                  'There’s already an entry with this date and type.'
                )}
              </b>
              {duplicates.map((v) => (
                <button key={v.id} type="button" onClick={() => setOld(v)}>
                  {regionTitle(v)} · {t('기존 기록 보기', '既存の記録を見る', 'Review entry')}
                </button>
              ))}
              {[...new Set(duplicates.map((v) => v.regionId))].map((id) => (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={allowed.includes(id)}
                    onChange={(e) =>
                      setAllowed(e.target.checked ? [...allowed, id] : allowed.filter((x) => x !== id))
                    }
                  />
                  {t(
                    byId.get(id)?.name + '에 별도 기록으로 저장',
                    byId.get(id)?.name + 'に別の記録として保存',
                    'Save a separate entry in ' + byId.get(id)?.name
                  )}
                </label>
              ))}
            </div>
          )}
        </div>
        <div className={s.footer}>
          {error ? (
            <p role="alert" id="save-error">
              {error}
            </p>
          ) : (
            <small role="status">
              {ids.length
                ? t(
                    '이 기기의 브라우저에 저장됩니다.',
                    'この端末のブラウザーに保存します。',
                    'Saved in this browser on this device.'
                  )
                : t(
                    '기존 기록을 확인하고 별도 저장 여부를 선택하세요.',
                    '既存の記録を確認し、別に保存するか選んでください。',
                    'Review the matching entry before saving another.'
                  )}
            </small>
          )}
          <button type="submit" className="primary" disabled={saving || !ids.length}>
            {saving
              ? t('저장 중…', '保存中…', 'Saving…')
              : original
                ? t('수정 저장', '変更を保存', 'Save changes')
                : batch
                  ? t(
                      ids.length + '곳에 각각 저장',
                      ids.length + 'か所に保存',
                      'Save ' + placeCount(ids.length)
                    )
                  : t(items[0].name + '에 저장', items[0].name + 'に保存', 'Save in ' + items[0].name)}
          </button>
        </div>
      </form>
    </>
  )
}
function Article({ visit: v }: { visit: Visit }) {
  return (
    <article className={s.article}>
      <p>{byId.get(v.regionId)?.path ?? formerPlace(v)}</p>
      <h3>{regionTitle(v)}</h3>
      <div>
        <KindMark kind={v.kind} /> {visitLabels[v.kind]} · {dateText(v.date)}
        {v.category && ' · ' + categoryLabel(v.category)}
      </div>
      {v.memo && <p>{v.memo}</p>}
      {v.address && (
        <p>
          <MapPin size={17} />
          {v.address}
        </p>
      )}
    </article>
  )
}
export function Detail({
  visit,
  onMap,
  edit,
  removed,
}: {
  visit: Visit
  onMap: () => void
  edit: () => void
  removed: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    setConfirm(false)
  }, [visit.id])
  async function erase() {
    try {
      await removeVisits([visit])
      removed()
    } catch (e) {
      setError(storageError(e))
    }
  }
  return (
    <>
      <Heading
        title={
          confirm
            ? t('기록 삭제', '記録を削除', 'Delete entry')
            : t('기록 상세', '記録の詳細', 'Entry details')
        }
      />
      <div className={s.body}>
        <Article visit={visit} />
        {confirm ? (
          <p role="alert">
            {t(
              '이 기록을 삭제할까요? 삭제한 내용은 되돌릴 수 없어요.',
              'この記録を削除しますか？元に戻せません。',
              'Delete this entry? This cannot be undone.'
            )}
          </p>
        ) : (
          <button className="primary" onClick={onMap}>
            <Map size={19} />
            {t('지도에서 보기', '地図で見る', 'Show on map')}
          </button>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      <div className={s.pair}>
        {confirm ? (
          <>
            <button className="lineButton" onClick={() => setConfirm(false)}>
              {t('취소', 'キャンセル', 'Cancel')}
            </button>
            <button className="danger" onClick={erase}>
              {t('삭제하기', '削除する', 'Delete')}
            </button>
          </>
        ) : (
          <>
            <button className="lineButton" onClick={edit}>
              <PenLine size={17} />
              {t('기록 수정', '編集', 'Edit')}
            </button>
            <button className="danger" onClick={() => setConfirm(true)}>
              <Trash2 size={17} />
              {t('기록 삭제', '削除', 'Delete')}
            </button>
          </>
        )}
      </div>
    </>
  )
}
