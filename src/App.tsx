import { t, language, languages, type Language, setLanguage, entryCount } from './i18n'
import { LocationImport } from './LocationImport'
import { Fragment, useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  Map as MapIcon,
  BookOpen,
  LayoutGrid,
  Ellipsis,
  Plus,
  X,
  CheckCircle2,
  RefreshCw,
  Globe,
} from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Choice } from './Controls'
import { QuickRecord, type QuickDraft } from './QuickRecord'
import { Atlas } from './Atlas'
import { Journal } from './Journal'
import { Collection } from './Collection'
import { Backup } from './Backup'
import { Chooser, Detail, Discard, Editor, Modal } from './RecordForms'
import { currentId, db, removeVisits, storageError } from './data'
import {
  byId,
  categoryLabel,
  formerPlace,
  regions,
  emptyFilters,
  sortVisits,
  today,
  summarize,
  filterVisits,
  hasFilters,
  visitLabels,
  type Country,
  type Visit,
  type Region,
} from './domain'
import s from './App.module.css'

const tabs = [
  ['map', ['지도', '地図', 'Map'], MapIcon],
  ['journal', ['기록장', '日記', 'Journal'], BookOpen],
  ['collection', ['수집장', 'コレクション', 'Collection'], LayoutGrid],
] as const
type Tab = (typeof tabs)[number][0]
type Screen =
  'coordinates' | 'browse' | 'add' | 'more' | 'detail' | 'editor' | 'change' | 'parent' | 'multi'
type Position = { parentId: string; selected: string }
type Route = Position & { tab: Tab; country: Country; filtered: boolean }
const top = { parentId: '', selected: '' }
function stored(country: Country): Position {
  try {
    const saved = JSON.parse(localStorage.getItem('atlas-' + country) ?? 'null')
    const selected = byId.get(currentId(saved?.selected))
    const parent = byId.get(selected?.parentId ?? currentId(saved?.parentId))
    if (parent && parent.country === country && !parent.parentId) {
      return {
        parentId: parent.id,
        selected: selected?.parentId === parent.id ? selected.id : '',
      }
    }
  } catch {
    /* Optional view state. */
  }
  return top
}
function firstRoute(): Route {
  let country: Country = 'KR'
  try {
    if (localStorage.getItem('atlas-country') === 'JP') country = 'JP'
  } catch {
    /* Optional view state. */
  }
  return { country, ...stored(country), tab: 'map', filtered: false }
}
type Notice = { text: string; items?: Visit[]; undo?: boolean }
export function App() {
  const [locale, changeLocale] = useState(language)
  const [route, setRoute] = useState(firstRoute)
  const { tab, country, filtered } = route
  const parent = byId.get(route.parentId) ?? null
  const selected = byId.get(route.selected) ?? null
  const [screen, show] = useState<Screen | null>(null)
  const [multi, setMulti] = useState<Set<string> | null>(null)
  const [focusMemo, setFocusMemo] = useState(false)
  const [editItems, setItems] = useState<Region[]>([])
  const [draft, setDraft] = useState<QuickDraft>()
  const [discard, setDiscard] = useState<'close' | 'back'>()
  const [active, setActive] = useState<Visit>()
  const [editCountry, setEditCountry] = useState<Country>(country)
  const [filters, setFilters] = useState(emptyFilters)
  const [notice, notify] = useState<Notice>()
  const dirty = useRef(false)
  const main = useRef<HTMLElement>(null)
  const scroll = useRef(0)
  const {
    needRefresh: [update],
    updateServiceWorker,
  } = useRegisterSW({ immediate: true })
  const data = useLiveQuery(async () => {
    try {
      return { items: (await db.visits.toArray()).sort(sortVisits), error: '' }
    } catch (e) {
      return { items: [], error: storageError(e) }
    }
  })
  const all = data?.items ?? []
  const visits = useMemo(
    () => all.filter((v) => !v.unresolved && byId.get(v.regionId)?.country === country),
    [all, country]
  )
  const matches = useMemo(() => filterVisits(visits, filters), [visits, filters, locale])
  const inMap = filtered && hasFilters(filters)
  const shown = inMap ? matches : visits
  const summary = useMemo(() => summarize(shown), [shown])
  const full = useMemo(() => summarize(visits), [visits])
  const areas = regions.filter((r) => r.country === country && r.parentId === (parent?.id ?? null))
  const selectedItems = shown.filter((v) => !parent || byId.get(v.regionId)?.parentId === parent.id)
  const filter = inMap
    ? [
        filters.query,
        categoryLabel(filters.category),
        filters.kind && visitLabels[filters.kind],
        filters.month === 'unknown' ? t('날짜 모름', '日付不明', 'Unknown date') : filters.month,
      ]
        .filter(Boolean)
        .join(' · ')
    : ''
  function move(change: Partial<Route>) {
    const next = { ...route, ...change }
    if (tab === 'journal') scroll.current = main.current?.scrollTop ?? 0
    if (route.country !== next.country) {
      setFilters(emptyFilters)
      scroll.current = 0
    }
    if (Object.keys(change).some((k) => route[k as keyof Route] !== next[k as keyof Route]))
      history.pushState(next, '')
    setRoute(next)
    setMulti(null)
  }
  function close() {
    if (dirty.current) {
      setDiscard('close')
      return
    }
    show(null)
    setActive(undefined)
  }
  function backToDetail() {
    if (dirty.current) {
      setDiscard('back')
      return
    }
    if (active?.unresolved) show('more')
    else if (active) openDetail(active)
  }
  useEffect(() => setDraft(undefined), [selected, tab])
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = tab === 'journal' ? scroll.current : 0
  }, [tab, route.parentId, country])
  useEffect(() => {
    try {
      localStorage.setItem(
        'atlas-' + country,
        JSON.stringify({ parentId: route.parentId, selected: route.selected })
      )
      localStorage.setItem('atlas-country', country)
    } catch {
      /* Map navigation can continue without persistence. */
    }
  }, [country, route])
  useEffect(() => {
    if (!history.state?.tab) history.replaceState(route, '')
    function pop(event: PopStateEvent) {
      if (screen || multi) {
        history.pushState(route, '')
        if (screen) close()
        else setMulti(null)
        return
      }
      if (event.state?.tab) {
        if (tab === 'journal') scroll.current = main.current?.scrollTop ?? 0
        if (event.state.country !== country) setFilters(emptyFilters)
        setRoute(event.state)
      }
    }
    function leave(e: BeforeUnloadEvent) {
      if (dirty.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('popstate', pop)
    window.addEventListener('beforeunload', leave)
    return () => {
      window.removeEventListener('popstate', pop)
      window.removeEventListener('beforeunload', leave)
    }
  }, [route, screen, multi, tab, country])
  useEffect(() => {
    if (!notice) return
    const ref = setTimeout(() => notify(undefined), notice.undo ? 12000 : 6000)
    return () => clearTimeout(ref)
  }, [notice])
  function openDetail(v: Visit) {
    setActive(v)
    show('detail')
  }
  function seeRegion(r: Region, keepFilter = false) {
    move({
      tab: 'map',
      country: r.country,
      parentId: r.parentId ?? r.id,
      selected: r.parentId ? r.id : '',
      filtered: keepFilter,
    })
  }
  function select(r: Region) {
    if (multi && r.parentId) {
      const next = new Set(multi)
      if (!next.delete(r.id)) next.add(r.id)
      setMulti(next)
    } else seeRegion(r, inMap)
  }
  function start(items: Region[], old?: Visit, note = false) {
    setFocusMemo(note)
    setActive(old)
    setEditCountry(
      items[0]?.country ??
        (old?.unresolved?.startsWith('JP') ? 'JP' : old?.unresolved?.startsWith('KR') ? 'KR' : country)
    )
    setItems(items)
    show(items.length ? 'editor' : 'add')
  }
  function add() {
    start(tab === 'map' && selected ? [selected] : [])
  }
  function pick(r: Region) {
    if (screen === 'multi') {
      select(r)
      return
    }
    if (screen === 'parent') {
      move({ parentId: r.id, selected: '', filtered: false })
      setMulti(new Set())
      close()
      return
    }
    if (screen === 'browse') {
      seeRegion(r, inMap)
      close()
      return
    }
    if (screen === 'change' && r.id !== editItems[0]?.id) dirty.current = true
    setItems([r])
    show('editor')
  }
  function saved(items: Visit[]) {
    if (!items.length) {
      if (screen) close()
      notify({
        text: t(
          '모든 기록이 이미 저장되어 있어요.',
          'すべて保存済みです。',
          'All entries were already saved.'
        ),
      })
      return
    }
    const r = byId.get(items[0].regionId)!
    const isEdit = !!active
    const quick = !screen
    const undo = (quick || !!multi || screen === 'coordinates') && !isEdit
    if (!quick) close()
    if (quick) {
      if (inMap)
        setRoute((current) => (current.selected === r.id ? { ...current, filtered: false } : current))
    } else if (tab === 'journal' && isEdit) {
      setActive(items[0])
      show('detail')
    } else if (!undo) {
      if (selected?.id === r.id) setDraft({ kind: items[0].kind, date: items[0].date })
      seeRegion(r)
    } else
      move({
        tab: 'map',
        country: r.country,
        parentId: items.every((v) => byId.get(v.regionId)?.parentId === r.parentId) ? r.parentId! : '',
        selected: '',
        filtered: false,
      })
    notify({
      text: undo
        ? t(
            items.length + '건을 저장했어요',
            items.length + '件を保存しました',
            'Saved ' + entryCount(items.length)
          )
        : isEdit
          ? t('기록을 수정했어요', '記録を更新しました', 'Entry updated')
          : t('이 기기에 저장했어요', 'この端末に保存しました', 'Saved on this device'),
      items,
      undo,
    })
  }
  async function noticeAction(items: Visit[]) {
    if (!notice?.undo) {
      openDetail(items[0])
      notify(undefined)
      return
    }
    try {
      await removeVisits(items)
      notify({ text: t('저장을 취소했어요.', '保存を取り消しました', 'Save undone') })
    } catch (e) {
      notify({ text: storageError(e) })
    }
  }
  function back(national = false) {
    move(national ? top : { selected: '' })
  }
  function resultMap() {
    const first = byId.get(matches[0]?.regionId)
    const sameArea = first && matches.every((v) => byId.get(v.regionId)?.parentId === first.parentId)
    move({
      tab: 'map',
      filtered: hasFilters(filters),
      parentId: sameArea ? first.parentId! : '',
      selected: matches.length === 1 ? (first?.id ?? '') : '',
    })
  }
  const dialog = screen && (
    <Modal close={close}>
      {screen === 'more' && (
        <Backup
          coordinates={() => show('coordinates')}
          all={all}
          fix={(v) => start([], v)}
          onDone={(text) => {
            close()
            notify({ text })
          }}
        />
      )}
      {screen === 'coordinates' && (
        <LocationImport all={all} back={() => show('more')} onSaved={saved} />
      )}
      {screen === 'detail' && active && (
        <Detail
          visit={active}
          edit={() => start([byId.get(active.regionId)!], active)}
          onMap={() => {
            seeRegion(byId.get(active.regionId)!)
            close()
          }}
          removed={() => {
            close()
            notify({ text: t('기록을 삭제했어요', '記録を削除しました', 'Entry deleted') })
          }}
        />
      )}
      {(screen === 'editor' || screen === 'change') && (
        <Editor
          hidden={screen === 'change'}
          items={editItems}
          batch={!!multi}
          original={active}
          focusMemo={focusMemo}
          initial={
            tab === 'map' && selected && !multi ? (draft ?? { kind: 'visit', date: today() }) : undefined
          }
          allVisits={all}
          dirty={(value) => {
            dirty.current = value
          }}
          back={active ? backToDetail : undefined}
          onSave={saved}
          onChangeRegion={() => show('change')}
        />
      )}
      {['browse', 'add', 'parent', 'multi', 'change'].includes(screen) && (
        <>
          {active?.unresolved && (
            <div className={s.repair}>
              {t('지역 확인', '地域を確認', 'Review place')} · {formerPlace(active)}{' '}
              <button onClick={() => setEditCountry(editCountry === 'KR' ? 'JP' : 'KR')}>
                {editCountry === 'KR'
                  ? t('일본에서 찾기', '日本で探す', 'Search Japan')
                  : t('한국에서 찾기', '韓国で探す', 'Search Korea')}
              </button>
            </div>
          )}
          <Chooser
            country={screen === 'add' || screen === 'change' ? editCountry : country}
            parent={screen === 'change' || active?.unresolved || tab !== 'map' ? null : parent}
            mode={screen === 'change' ? 'add' : (screen as 'add' | 'browse' | 'multi' | 'parent')}
            onPick={pick}
            summary={screen === 'browse' ? summary : full}
            multi={multi}
            done={close}
            back={
              screen === 'change'
                ? () => show('editor')
                : active?.unresolved
                  ? () => show('more')
                  : undefined
            }
          />
        </>
      )}
      {discard && (
        <Discard
          cancel={() => setDiscard(undefined)}
          confirm={() => {
            dirty.current = false
            setDiscard(undefined)
            if (discard === 'back') backToDetail()
            else close()
          }}
        />
      )}
    </Modal>
  )
  return (
    <div className={s.app}>
      <header className={s.header}>
        <button
          className={s.logo}
          aria-label={t('Chizu 전국 지도', 'Chizu 全国地図', 'Chizu national map')}
          onClick={() => move({ ...top, tab: 'map', filtered: false })}
        >
          <img src="/cheese.svg" alt="" />
          Chizu
        </button>
        <nav className={s.tabs} aria-label={t('주 메뉴', 'メインメニュー', 'Main navigation')}>
          {tabs.map(([key, label, Icon]) => (
            <Fragment key={key}>
              {key === 'collection' && (
                <button className={s.quick} onClick={add}>
                  <Plus size={23} />
                  {t('기록', '記録', 'Add')}
                </button>
              )}
              <button
                aria-current={tab === key ? 'page' : undefined}
                onClick={() =>
                  move({
                    tab: key,
                    filtered: false,
                  })
                }
              >
                <Icon size={19} />
                {t(label[0], label[1], label[2])}
              </button>
            </Fragment>
          ))}
          <button className={s.more} onClick={() => show('more')}>
            <Ellipsis size={22} />
            {t('더보기', 'その他', 'More')}
          </button>
        </nav>
        <Choice
          className={s.locale}
          label={t('화면 언어', '表示言語', 'Language')}
          value={locale}
          options={Object.entries(languages)}
          onChange={(id) => {
            const next = id as Language
            setLanguage(next)
            changeLocale(next)
            notify(undefined)
          }}
        >
          <Globe aria-hidden="true" size={18} />
          <span>{locale.toUpperCase()}</span>
        </Choice>
        <div
          role="group"
          aria-label={t('국가 선택', '国を選択', 'Choose country')}
          className={s.countries}
        >
          {(['KR', 'JP'] as const).map((c) => (
            <button
              key={c}
              aria-pressed={country === c}
              onClick={() => {
                if (country !== c) move({ country: c, ...stored(c), filtered: false })
              }}
            >
              {c === 'KR' ? t('한국', '韓国', 'Korea') : t('일본', '日本', 'Japan')}
            </button>
          ))}
        </div>
        <button className={'primary ' + s.add} onClick={add}>
          <Plus size={21} />
          {t('방문 기록', '記録を追加', 'Add entry')}
        </button>
      </header>
      <main ref={main} className={s.main} id="content">
        {!data ? (
          <div className={s.loading}>
            {t('기록을 불러오는 중…', '記録を読み込み中…', 'Loading entries…')}
          </div>
        ) : data.error ? (
          <div className={s.loading} role="alert">
            {data.error}
            <button className="primary" onClick={() => location.reload()}>
              {t('다시 열기', '再読み込み', 'Reload')}
            </button>
          </div>
        ) : tab === 'map' ? (
          <Atlas
            country={country}
            parent={parent}
            selected={selected}
            regions={areas}
            summary={summary}
            items={selectedItems}
            filter={filter}
            clearFilter={() => {
              move({ filtered: false, selected: '' })
              setFilters(emptyFilters)
            }}
            multi={multi}
            toggleMulti={() => {
              if (multi) setMulti(null)
              else if (!parent) show('parent')
              else setMulti(new Set())
            }}
            onMultiNext={() => start([...(multi ?? [])].map((id) => byId.get(id)!))}
            select={select}
            back={back}
            details={openDetail}
            quickRecord={
              selected &&
              !multi && (
                <QuickRecord
                  key={selected.id}
                  region={selected}
                  visits={visits}
                  draft={draft}
                  change={setDraft}
                  more={(existing) => start([selected], existing, true)}
                  details={openDetail}
                  saved={saved}
                />
              )
            }
            onAdd={add}
            onList={() => show(multi ? 'multi' : 'browse')}
            openCollection={() => move({ tab: 'collection', filtered: false })}
          />
        ) : tab === 'journal' ? (
          <Journal
            visits={visits}
            filtered={matches}
            filters={filters}
            byId={byId}
            onFilters={setFilters}
            onOpen={openDetail}
            onMap={resultMap}
            onAdd={add}
            country={country}
          />
        ) : (
          <Collection
            regions={areas}
            country={country}
            parent={parent}
            summary={full}
            onSelect={(r) => (r.parentId ? seeRegion(r) : move({ parentId: r.id, selected: '' }))}
            onBack={() => move(top)}
          />
        )}
      </main>
      {dialog}
      {!screen && notice && (
        <div role="status" className={s.notice}>
          <CheckCircle2 size={20} />
          <span>{notice.text}</span>
          {notice.items && (
            <button onClick={() => noticeAction(notice.items!)}>
              {notice.undo
                ? t('실행 취소', '取り消す', 'Undo')
                : t('기록 보기', '記録を見る', 'View entry')}
            </button>
          )}
          <button
            aria-label={t('안내 닫기', '通知を閉じる', 'Dismiss')}
            onClick={() => notify(undefined)}
          >
            <X size={18} />
          </button>
        </div>
      )}
      {update && !notice && !screen && (
        <div className={s.notice}>
          <RefreshCw size={19} />
          {t('새 버전이 있어요.', '新しいバージョンがあります', 'An update is available')}
          <button onClick={() => updateServiceWorker(true)}>{t('업데이트', '更新', 'Update')}</button>
        </div>
      )}
    </div>
  )
}
