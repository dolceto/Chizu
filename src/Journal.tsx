import { useRef, type KeyboardEvent } from 'react'
import { ChevronDown, ChevronRight, Map, PenLine, Search, X } from 'lucide-react'
import {
  categories,
  categoryLabel,
  countries,
  dateText,
  emptyFilters,
  hasFilters,
  regionTitle,
  visitLabels,
  type Country,
  type Filters,
  type Region,
  type Visit,
} from './domain'
import { entryCount, language, t } from './i18n'
import styles from './Journal.module.css'

type Props = {
  visits: Visit[]
  filtered: Visit[]
  byId: Map<string, Region>
  filters: Filters
  onFilters: (next: Filters) => void
  onOpen: (visit: Visit) => void
  onMap: () => void
  onAdd: () => void
  country: Country
}

function Postcard({ country }: { country: Country }) {
  return (
    <svg className={styles.postcard} viewBox="0 0 560 210" aria-hidden="true">
      <path fill="#fae5c3" d="M0 0H560V210H0Z" />
      <circle cx="417" cy="80" r="52" fill="#ef7844" />
      <path
        fill="#ffefd9"
        d="M276 57h133l-19-4h-29l-13-6h-18l-11 4h-21Zm144 34h125l-23-4h-22l-12-5h-15l-15 5h-22Z"
      />
      <path
        d="M68 51q6 0 9 6 2-7 9-8m9-12q4 0 7 5 3-6 7-6m12 19q5 0 8 5 3-6 7-6"
        fill="none"
        stroke="#874424"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path fill="#e9ae83" d="M0 110Q65 150 143 113T277 91Q321 66 369 109T467 119L560 88V210H0Z" />
      {country === 'JP' && (
        <>
          <path fill="#d18a68" d="M21 150Q124 118 185 53h31q48 62 169 102Z" />
          <path
            fill="#fff4de"
            d="M147 87q22-16 38-34h31q12 15 29 30l-24-9 4 9-17-12-11 7-9-9-12 11 3-7Z"
          />
        </>
      )}
      <path fill="#c17955" d="M0 145C55 164 110 105 187 118S316 174 392 136Q493 95 560 115V210H0Z" />
      {country === 'KR' ? (
        <g fill="#844533">
          <path d="M0 143Q88 162 145 126Q193 98 262 136T397 163L560 117V210H0Z" />
          <path d="M173 127l3-74h-6V42h17v11h-6l3 74ZM177 45V24h3v21Z" />
          <path d="M169 42h19v3h-19zm1 8h17v2h-17zM178 12h1v14h-1z" />
        </g>
      ) : (
        <path fill="#844533" d="M0 145Q122 120 199 157T406 147Q463 126 560 118V210H0Z" />
      )}
      <path
        fill="#653b2d"
        d="M0 136h16v12h11v-5h12v18h17v-12h30v17h9v-13h20v-13h18v24h31v-11h28v-13h21v21h14v-11h12v20h23v-9h19v-5h33v18h9v-23h23v-11h14v24h26v-19h49v13h15v-25h19v8h16v-15h23v17h14v-12h24v12h14v67H0Z"
      />
      {country === 'JP' && (
        <path
          fill="#593322"
          d="M424 154v-12h-23q23-5 32-16v-3h-26q18-4 26-15v-4h-21q18-6 23-16h2V63h3v25h2q5 10 23 16h-21v4q8 11 26 15h-26v3q9 11 32 16h-23v15Z"
        />
      )}
      <path
        fill="#4e3027"
        d="M0 184h76v-8h30v6h39v-14h29v11h31v-4h34v10h29v-4h43v-9h23v11h38v-16h21v7h46v-8h12v17h55v-23h21v14h33v36H0Z"
      />
      <path
        stroke="#ffcc82"
        strokeWidth="5"
        strokeDasharray="4 7"
        d="M12 165h22m39-6h8m39-8h12m25 27h9m91 0h11m-61 12h28m58-22h13m51-17h5m18 24h9m11-19h20m53-4h6m30 19h13m8 22h10"
      />
    </svg>
  )
}

const englishMonth = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'long', timeZone: 'UTC' })

function monthName(month: string) {
  if (month === 'unknown') return dateText(null)
  if (language === 'en') return englishMonth.format(new Date(`${month}-01T00:00:00Z`))
  const year = month.slice(0, 4)
  const number = Number(month.slice(5))
  return language === 'ja' ? `${year}年${number}月` : `${year}년 ${number}월`
}

const monthOf = (visit: Visit) => visit.date?.slice(0, 7) ?? 'unknown'

function SearchFilters({ visits, filters, onFilters }: Pick<Props, 'visits' | 'filters' | 'onFilters'>) {
  const months = [...new Set([...visits.map(monthOf), filters.month].filter(Boolean))]
  const input = useRef<HTMLInputElement>(null)
  return (
    <div role="search" aria-label={t('기록장', '日記', 'Journal')}>
      <div className={styles.search}>
        <Search size={19} aria-hidden="true" />
        <input
          ref={input}
          value={filters.query}
          aria-label={t('기록 검색', '日記を検索', 'Search entries')}
          placeholder={t(
            '제목, 메모, 지역, 주소 검색',
            'タイトル、メモ、地名、住所',
            'Title, notes, place or address'
          )}
          onChange={(e) => onFilters({ ...filters, query: e.target.value })}
          enterKeyHint="search"
        />
        {filters.query && (
          <button
            aria-label={t('검색어 지우기', '検索語をクリア', 'Clear search')}
            onClick={() => {
              onFilters({ ...filters, query: '' })
              input.current?.focus()
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className={styles.filters}>
        <label>
          <select
            aria-label={t('기간', '期間', 'Month')}
            value={filters.month}
            onChange={(e) => onFilters({ ...filters, month: e.target.value })}
          >
            <option value="">{t('전체 기간', '全期間', 'All dates')}</option>
            {months.map((month) => (
              <option value={month} key={month}>
                {monthName(month)}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
        <label>
          <select
            aria-label={t('분류', 'カテゴリー', 'Category')}
            value={filters.category}
            onChange={(e) => onFilters({ ...filters, category: e.target.value })}
          >
            <option value="">{t('전체 분류', '全カテゴリー', 'All categories')}</option>
            {categories.map((category) => (
              <option value={category} key={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
        <label>
          <select
            aria-label={t('방문 유형', '訪問の種類', 'Visit type')}
            value={filters.kind}
            onChange={(e) => onFilters({ ...filters, kind: e.target.value as Filters['kind'] })}
          >
            <option value="">{t('전체 유형', '全種類', 'All types')}</option>
            {Object.entries(visitLabels).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" />
        </label>
      </div>
    </div>
  )
}

function highlight(text: string, query: string) {
  const pos = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1
  if (pos < 0) return text
  return (
    <>
      {pos > 18 ? '…' : ''}
      {text.slice(Math.max(0, pos - 18), pos)}
      <mark>{text.slice(pos, pos + query.length)}</mark>
      {text.slice(pos + query.length)}
    </>
  )
}

function Entry({
  visit,
  region,
  query,
  onOpen,
}: {
  visit: Visit
  region: Region
  query: string
  onOpen: Props['onOpen']
}) {
  return (
    <button className={styles.entry} data-entry onClick={() => onOpen(visit)}>
      {visit.date && (
        <time dateTime={visit.date} aria-label={dateText(visit.date)} className={styles.day}>
          {visit.date.slice(-2)}
        </time>
      )}
      <span className={styles.entryText}>
        <strong title={regionTitle(visit)}>{highlight(regionTitle(visit), query)}</strong>
        <span className={styles.details}>
          {highlight(region.path, query)}
          {region.native && (
            <span lang={region.country === 'JP' ? 'ja' : 'ko'}> {highlight(region.native, query)}</span>
          )}
          {' · '}
          {visitLabels[visit.kind]}
          {visit.category && ` · ${categoryLabel(visit.category)}`}
        </span>
        {visit.memo && <span className={styles.memo}>{highlight(visit.memo, query)}</span>}
        {visit.address && <span className={styles.address}>{highlight(visit.address, query)}</span>}
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  )
}

export function Journal({
  visits,
  filtered,
  byId,
  filters,
  onFilters,
  onOpen,
  onMap,
  onAdd,
  country,
}: Props) {
  const active = hasFilters(filters)
  const nation = country === 'KR' && language === 'ko' ? '한국' : countries[country]
  const cover = useRef<HTMLDivElement>(null)
  function changeFilters(next: Filters) {
    onFilters(next)
    if (cover.current && getComputedStyle(cover.current).position === 'sticky') {
      cover.current.closest('main')?.scrollTo({ top: 0 })
    }
  }

  function navigate(event: KeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing) return
    const target = event.target as HTMLElement
    if (!target.matches('input, [data-entry]')) return
    const input = event.currentTarget.querySelector('input')
    if (event.key === 'Escape') {
      input?.focus()
      if (filters.query) changeFilters({ ...filters, query: '' })
    } else if (target === input && event.key === 'Enter' && filtered.length) {
      onOpen(filtered[0])
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const entries = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-entry]')]
      const next = entries.findIndex((item) => item === target) + (event.key === 'ArrowDown' ? 1 : -1)
      if (next < 0) input?.focus()
      else entries[next]?.focus()
    }
  }

  return (
    <section
      className={styles.page}
      lang={language}
      aria-label={t('여행 기록장', '旅行日記', 'Travel journal')}
      onKeyDown={navigate}
    >
      <div className={visits.length ? styles.layout : styles.empty}>
        <div className={styles.cover} ref={cover}>
          <div className={styles.heading}>
            <h1>{t('기록장', '日記', 'Journal')}</h1>
            <span>
              {nation} · {entryCount(visits.length)}
            </span>
          </div>
          <Postcard country={country} />
          {!!visits.length && (
            <>
              <SearchFilters visits={visits} filters={filters} onFilters={changeFilters} />
              {active && (
                <div className={styles.count}>
                  <span role="status">
                    {t(
                      `검색 결과 ${entryCount(filtered.length)}`,
                      `検索結果 ${entryCount(filtered.length)}`,
                      filtered.length === 1 ? '1 result' : `${filtered.length} results`
                    )}
                  </span>
                  <button onClick={() => changeFilters(emptyFilters)}>
                    {t('필터 해제', '絞り込みを解除', 'Clear filters')}
                  </button>
                </div>
              )}
              {!!filtered.length && (
                <button className={styles.mapButton} onClick={onMap}>
                  <Map size={18} aria-hidden="true" />
                  {active
                    ? t('검색 결과를 지도에서 보기', '検索結果を地図で見る', 'Show results on map')
                    : t('지도에서 보기', '地図で見る', 'Show on map')}
                </button>
              )}
            </>
          )}
        </div>
        {!visits.length ? (
          <div className={styles.invitation}>
            <h2>
              {t(
                `${nation} 여행의 첫 기록을 남겨 보세요`,
                `${nation}の旅を日記に残しましょう`,
                `Start your ${nation} journal`
              )}
            </h2>
            <p>
              {t(
                '다녀온 곳을 고르면 이곳에 일기가 한 장씩 쌓입니다.',
                '訪れた場所を選んで記録すると、ここに日記が並びます。',
                'Choose a place you’ve visited to add your first entry.'
              )}
            </p>
            <button onClick={onAdd}>
              <PenLine size={18} aria-hidden="true" />
              {t('첫 기록 쓰기', '最初の日記を書く', 'Write your first entry')}
            </button>
          </div>
        ) : !filtered.length ? (
          <div className={styles.invitation}>
            <h2>{t('일치하는 기록이 없어요', '一致する記録がありません', 'No matching entries')}</h2>
            <p>
              {t(
                '검색어를 바꾸거나 필터를 해제해 보세요.',
                '検索語を変えるか、絞り込みを解除してください。',
                'Try a different search or clear the filters.'
              )}
            </p>
          </div>
        ) : (
          <div className={styles.list}>
            {filtered.map((visit, i) => (
              <div key={visit.id}>
                {(!i || monthOf(visit) !== monthOf(filtered[i - 1])) && (
                  <h2 className={styles.month}>{monthName(monthOf(visit))}</h2>
                )}
                <Entry
                  visit={visit}
                  region={byId.get(visit.regionId)!}
                  query={filters.query.trim()}
                  onOpen={onOpen}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
