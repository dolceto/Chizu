import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, House, Moon, Search, SearchX, X } from 'lucide-react'
import { countries, searchRegions, visitLabels, type Country, type Region, type Summary } from './domain'
import { entryCount, language, placeCount, t } from './i18n'
import styles from './Collection.module.css'

type Props = {
  regions: Region[]
  parent: Region | null
  summary: Map<string, Summary>
  onSelect: (region: Region) => void
  onBack: () => void
  country: Country
}

type Status = 'all' | keyof typeof visitLabels | 'none'

function Sign({ status }: { status: Status }) {
  if (status === 'all') return null
  if (status === 'live') return <House size={17} strokeWidth={2.5} aria-hidden="true" />
  if (status === 'stay') return <Moon size={16} fill="currentColor" aria-hidden="true" />
  return <span data-mark={status} aria-hidden="true" />
}

function Board({ regions, parent, summary, onSelect, onBack, country }: Props) {
  const [filter, setFilter] = useState<Status>('all')
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const firstTile = useRef<HTMLButtonElement>(null)
  const labels = {
    all: t('전체', 'すべて', 'All'),
    ...visitLabels,
    none: t('기록 없음', '未記録', 'No entry'),
  }
  const statuses = Object.keys(labels) as Status[]
  const nation = countries[country]
  const name = parent?.name ?? nation
  const visited = parent
    ? t('다녀온 지역', '訪問した地域', 'Places visited')
    : country === 'KR'
      ? t('다녀온 시도', '訪問した広域自治体', 'Regions visited')
      : t('다녀온 도도부현', '訪問した都道府県', 'Prefectures visited')
  const action = parent
    ? t('지도에서 보기', '地図で見る', 'Show on map')
    : t('하위 지역 보기', '地域の一覧を見る', 'Explore areas')
  const statusOf = (r: Region) => summary.get(r.id)?.kind ?? 'none'
  const visits = regions.filter((r) => {
    const kind = statusOf(r)
    return kind !== 'none' && kind !== 'pass'
  }).length
  const compact =
    country === 'KR' && language === 'ko' && regions.every((r) => !parent || r.name.length <= 4)
  const shown = searchRegions(
    filter === 'all' ? regions : regions.filter((r) => statusOf(r) === filter),
    query
  )

  return (
    <section
      className={styles.board}
      lang={language}
      aria-label={t('지역 수집장', '地域のコレクション', 'Regional collection')}
    >
      <div className={styles.spread}>
        {parent && (
          <button className={styles.back} onClick={onBack}>
            <ChevronLeft size={18} aria-hidden="true" />
            {t(`${nation} 전체`, `${nation}全体`, `All of ${nation}`)}
          </button>
        )}
        <div className={styles.header}>
          <div>
            <h1>{t(`${name} 수집장`, `${name}のコレクション`, `${name} Collection`)}</h1>
            <p>
              {parent
                ? t(
                    '지역을 선택하면 지도에서 기록을 볼 수 있어요.',
                    '地域を選ぶと、地図で記録を確認できます。',
                    'Choose a place to see its entries on the map.'
                  )
                : t(
                    '칸을 선택해 세부 지역을 살펴보세요.',
                    '地域を選んで、訪れた場所を詳しく見てみましょう。',
                    'Choose a region to explore the places within it.'
                  )}
            </p>
          </div>
          <div className={styles.progress}>
            <div>
              <span>{visited}</span>
              <strong>{String(visits).padStart(2, '0')}</strong>
              <span>/ {regions.length}</span>
            </div>
            <progress aria-label={`${name} · ${visited}`} value={visits} max={regions.length} />
          </div>
        </div>
        <div
          className={styles.filters}
          role="group"
          aria-label={t('지역별 대표 유형', '地域ごとの訪問の種類', 'Filter by visit type')}
        >
          {statuses.map((key) => {
            const count =
              key === 'all' ? regions.length : regions.filter((r) => statusOf(r) === key).length
            return (
              <button
                key={key}
                data-kind={key}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                <Sign status={key} />
                {labels[key]}
                <span>{count}</span>
              </button>
            )
          })}
        </div>
        {regions.length > 25 && (
          <div
            className={styles.search}
            role="search"
            aria-label={t('수집장', 'コレクション', 'Collection')}
          >
            <Search size={18} aria-hidden="true" />
            <input
              ref={search}
              value={query}
              aria-label={t(
                '수집장 지역 검색',
                'コレクションで地名を検索',
                'Search places in collection'
              )}
              placeholder={t('지역 이름 검색', '地名を検索', 'Search by place name')}
              enterKeyHint="search"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Escape') setQuery('')
                if (e.key === 'Enter' && shown.length === 1) onSelect(shown[0])
                else if (e.key === 'Enter' || e.key === 'ArrowDown') firstTile.current?.focus()
              }}
            />
            {query && (
              <>
                <span role="status">{placeCount(shown.length)}</span>
                <button
                  aria-label={t('검색어 지우기', '検索語をクリア', 'Clear search')}
                  onClick={() => {
                    setQuery('')
                    search.current?.focus()
                  }}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        )}
        <div
          className={styles.grid}
          role="group"
          data-compact={compact}
          data-national={!parent}
          aria-label={`${labels[filter]} · ${placeCount(shown.length)}`}
        >
          {shown.map((region, i) => {
            const status = statusOf(region)
            const count = summary.get(region.id)?.count ?? 0
            const label = parent ? region.name : region.short
            const fullName = [region.path, region.native].filter(Boolean).join(' ')
            return (
              <button
                key={region.id}
                ref={i === 0 ? firstTile : null}
                data-kind={status}
                onClick={() => onSelect(region)}
                aria-label={`${fullName}, ${labels[status]}, ${count ? t('기록 ', '記録', '') + entryCount(count) + ', ' : ''}${action}`}
              >
                <Sign status={status} />
                <span>{label}</span>
                {region.native && (
                  <small lang={region.country === 'JP' ? 'ja' : 'ko'}>{region.native}</small>
                )}
                {!parent && <ChevronRight className={styles.drill} size={14} aria-hidden="true" />}
              </button>
            )
          })}
        </div>
        {!shown.length && (
          <div className={styles.blank} role="status">
            <SearchX size={32} aria-hidden="true" />
            <p>
              {t(
                '이 조건에 맞는 지역이 없어요.',
                '条件に合う地域がありません。',
                'No places match your filters.'
              )}
            </p>
            <button
              onClick={() => {
                setQuery('')
                setFilter('all')
                search.current?.focus()
              }}
            >
              {t('전체 보기', 'すべて表示', 'Show all')}
            </button>
          </div>
        )}
        <p className={styles.note}>
          {t(
            '거주, 숙박, 방문, 통과 순으로 한 칸에 한 유형만 표시합니다. 통과만 한 곳은 다녀온 지역 수에서 제외합니다.',
            '各地域には居住、宿泊、訪問、通過の順で、優先度が最も高い種類だけを表示します。通過しただけの地域は訪問数に含めません。',
            'Places you lived in take priority, followed by stays, visits and passes. Passing through alone doesn’t count toward your progress.'
          )}
        </p>
      </div>
    </section>
  )
}

export function Collection(props: Props) {
  return <Board key={props.parent?.id ?? props.country} {...props} />
}
