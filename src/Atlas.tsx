import { t, entryCount, placeCount, selectionCount } from './i18n'
import { categoryLabel } from './domain'
import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
  List,
  Plus,
  Search,
  SquareCheckBig,
  X,
} from 'lucide-react'
import {
  byId,
  countries,
  dateText,
  regionTitle,
  visitLabels,
  type Country,
  type Visit,
  type Summary,
  type Region,
} from './domain'
import { MapDrawing } from './MapDrawing'
import { KindMark } from './RecordForms'
import s from './Map.module.css'

type Props = {
  parent: Region | null
  country: Country
  regions: Region[]
  summary: Map<string, Summary>
  selected: Region | null
  items: Visit[]
  filter: string
  clearFilter: () => void
  multi: Set<string> | null
  toggleMulti: () => void
  onMultiNext: () => void
  select: (r: Region) => void
  onAdd: () => void
  onList: () => void
  back: (national?: boolean) => void
  details: (v: Visit) => void
  openCollection: () => void
}
export function Atlas({
  parent,
  country,
  regions,
  summary,
  selected,
  items,
  filter,
  clearFilter,
  multi,
  toggleMulti,
  onMultiNext,
  select,
  onAdd,
  onList,
  back,
  details,
  openCollection,
}: Props) {
  const [expanded, setExpanded] = useState(false)
  const scope = parent?.id ?? country
  const place = parent?.name ?? countries[country]
  const visited = regions.filter((r) => ['visit', 'stay'].includes(summary.get(r.id)?.kind ?? '')).length
  const unit = parent ? (parent.id === 'KR-11' ? '구' : '지역') : country === 'KR' ? '시도' : '도도부현'
  const here = parent ? (summary.get(parent.id)?.count ?? 0) : items.length
  const shown = items.filter((v) => !selected || selected.id === v.regionId)
  const stat = selected && summary.get(selected.id)
  const countText = t('다녀온 ' + unit, '訪問済み', 'Visited')
  useEffect(() => {
    setExpanded(false)
  }, [selected, scope, multi])
  return (
    <div className={s.atlas} data-open={expanded} data-multi={!!multi}>
      <section className={s.surface} aria-label={t('방문 지도', '旅の地図', 'Travel map')}>
        <div className={s.mobileHeading}>
          {parent && !multi && (
            <button
              aria-label={t('전국 지도로', '全国地図に戻る', 'Back to national map')}
              onClick={() => back(true)}
            >
              <ArrowLeft size={21} />
            </button>
          )}
          <div>
            <h1>{place}</h1>
            <p>
              {countText}{' '}
              <b>
                {visited} / {regions.length}
              </b>{' '}
              · {t('기록 ' + here + '건', '記録 ' + here + '件', entryCount(here))}
            </p>
          </div>
        </div>
        <div className={s.toolbar}>
          <button className={s.search} onClick={onList}>
            <Search size={20} />
            <span>
              {multi
                ? t('목록에서 선택', '一覧から選択', 'Choose from list')
                : t('지역 검색', '地域を検索', 'Search places')}
            </span>
            <List size={20} />
          </button>
          <button className={s.multiBtn} aria-pressed={!!multi} onClick={toggleMulti}>
            {multi ? <X size={17} /> : <SquareCheckBig size={18} />}
            {multi
              ? t('선택 취소', 'キャンセル', 'Cancel')
              : t('여러 곳 선택', '複数選択', 'Select multiple')}
          </button>
        </div>
        {filter && (
          <button
            onClick={clearFilter}
            className={s.filter}
            aria-label={t('지도 필터 해제', '地図の絞り込みを解除', 'Clear map filter')}
          >
            <span>{filter}</span>
            <X size={17} />
          </button>
        )}
        <MapDrawing
          key={scope}
          scope={scope}
          summary={summary}
          multi={multi}
          selected={multi ? '' : (selected?.id ?? '')}
          onSelect={select}
          onList={onList}
          clearSelection={back}
        />
        {!multi && (
          <div className={s.legend} role="group" aria-label={t('지도 범례', '地図の凡例', 'Map legend')}>
            {(['visit', 'stay', 'pass', 'empty'] as const).map((k) => (
              <span key={k}>
                <KindMark kind={k} />
                {k === 'empty' ? t('기록 없음', '未記録', 'No entry') : visitLabels[k]}
              </span>
            ))}
          </div>
        )}
      </section>
      <section className={s.side} aria-label={t('지도 기록', '地図の記録', 'Map entries')}>
        <button
          className={s.grip}
          aria-expanded={expanded}
          aria-label={
            expanded
              ? t('기록 패널 접기', '記録を折りたたむ', 'Collapse entries')
              : t('기록 패널 펼치기', '記録を展開', 'Expand entries')
          }
          onClick={() => setExpanded((v) => !v)}
        >
          <span />
          <ChevronDown size={18} />
        </button>
        <div className={s.overview}>
          <div className={s.heading}>
            {parent && !multi && (
              <button
                aria-label={t('전국 지도로', '全国地図に戻る', 'Back to national map')}
                onClick={() => back(true)}
              >
                <ArrowLeft size={21} />
              </button>
            )}
            <h1>{place}</h1>
            {parent?.native && <small lang={country === 'KR' ? 'ko' : 'ja'}>{parent.native}</small>}
            <button onClick={onList} className={s.regionList}>
              <List size={18} />
              {t('목록', '一覧', 'List')}
            </button>
          </div>
          <div className={s.metrics}>
            <span>
              {countText} <b>{visited}</b>
              <span>/ {regions.length}</span>
            </span>
            <span>
              {t('기록', '記録', 'Entries')} <b>{here}</b>
              {t('건', '件', '')}
            </span>
          </div>
          <progress value={visited} max={regions.length} aria-label={countText} />
        </div>
        {multi ? (
          <div className={s.selection}>
            <div>
              <h2>
                {multi.size
                  ? selectionCount(multi.size)
                  : t('가 본 지역을 골라보세요', '訪れた場所を選択', 'Where have you been?')}
              </h2>
              <p>
                {t(
                  '지도나 목록에서 여러 곳을 선택하세요.',
                  '地図か一覧で複数の地域を選べます。',
                  'Pick places on the map or in the list.'
                )}
              </p>
            </div>
            <div className={s.chips}>
              {[...multi].map((id) => (
                <button key={id} onClick={() => select(byId.get(id)!)}>
                  {byId.get(id)?.name}
                  <X size={15} />
                </button>
              ))}
            </div>
            <button className="primary" disabled={!multi.size} onClick={onMultiNext}>
              {multi.size
                ? t(
                    multi.size + '곳 기록하기',
                    multi.size + 'か所を記録',
                    'Record ' + placeCount(multi.size)
                  )
                : t('지역을 선택하세요', '場所を選択', 'Select places')}
              <Check size={18} />
            </button>
          </div>
        ) : (
          <>
            {!shown.length && !selected ? (
              <div className={s.empty}>
                <img width="320" height="188" src="/first-trip.svg" alt="" />
                <div>
                  <h2>
                    {filter
                      ? t(
                          '이 지역에는 검색 결과가 없어요',
                          'この地域に検索結果はありません',
                          'No results in this area'
                        )
                      : parent
                        ? t('어느 동네에 다녀왔나요?', 'どこに行きましたか？', 'Where did you go?')
                        : t('첫 여행을 기록해 보세요', '旅の記録を始めよう', 'Start your travel map')}
                  </h2>
                  <p>
                    {filter
                      ? t(
                          '필터를 해제하면 모든 기록을 볼 수 있어요.',
                          '絞り込みを解除すると、すべての記録が表示されます。',
                          'Clear the filter to see every entry.'
                        )
                      : t(
                          '다녀온 곳을 검색하거나 지도에서 골라' +
                            (parent ? '보세요.' : '\n나만의 지도를 채워보세요.'),
                          '地名を検索するか、地図で訪れた場所を選びましょう。',
                          'Search for a place or pick one on the map.'
                        )}
                  </p>
                </div>
                {filter ? (
                  <button className="lineButton" onClick={clearFilter}>
                    {t('필터 해제', '絞り込みを解除', 'Clear filter')}
                  </button>
                ) : (
                  <button className="primary" onClick={onAdd}>
                    <Plus size={20} />
                    {t('첫 기록 남기기', '最初の記録', 'Add first entry')}
                  </button>
                )}
              </div>
            ) : (
              <div className={s.details}>
                <div className={s.subheading}>
                  <h2>
                    {selected?.name ??
                      (filter
                        ? t('검색 결과', '検索結果', 'Search results')
                        : t('최근 기록', '最近の記録', 'Recent entries'))}
                  </h2>
                  {selected?.native && (
                    <small lang={country === 'KR' ? 'ko' : 'ja'} className={s.native}>
                      {selected.native}
                    </small>
                  )}
                  {stat && (
                    <span className={s.badge}>
                      <KindMark kind={stat.kind} />
                      {visitLabels[stat.kind]}
                    </span>
                  )}
                  {selected && (
                    <button
                      aria-label={t('지역 선택 해제', '地域の選択を解除', 'Deselect place')}
                      onClick={() => back()}
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
                {!shown.length && (
                  <p className={s.noVisits}>
                    {filter
                      ? t(
                          '이 지역과 일치하는 기록이 없어요.',
                          'この地域に一致する記録がありません。',
                          'No matching entries here.'
                        )
                      : t(
                          '아직 이곳에 남긴 기록이 없어요.',
                          'この地域にはまだ記録がありません。',
                          'No entries here yet.'
                        )}
                  </p>
                )}
                <div className={s.rows}>
                  {shown.map((v) => (
                    <button key={v.id} className={s.entry} onClick={() => details(v)}>
                      <b>{regionTitle(v)}</b>
                      <span>
                        {!selected && byId.get(v.regionId)?.path + ' · '}
                        {dateText(v.date)}
                        {v.category && ' · ' + categoryLabel(v.category)}
                      </span>
                      {v.memo && <p>{v.memo}</p>}
                      <ChevronRight size={18} />
                    </button>
                  ))}
                </div>
                {selected && (
                  <button className="primary" onClick={onAdd}>
                    <Plus size={19} />
                    {t(
                      selected.name + '에 기록 추가',
                      selected.name + 'に記録を追加',
                      'Add entry in ' + selected.name
                    )}
                  </button>
                )}
              </div>
            )}
            <button className={s.collection} onClick={openCollection}>
              <span>
                <Layers size={20} />
              </span>
              <div>
                <b>{t('지역 수집장', '地域コレクション', 'Place collection')}</b>
                <small>
                  {regions.length - visited
                    ? t(
                        '아직 방문하지 않은 ' + (regions.length - visited) + '곳 살펴보기',
                        '未訪問の' + (regions.length - visited) + 'か所を見る',
                        placeCount(regions.length - visited) + ' left to explore'
                      )
                    : t('모든 지역을 다녀왔어요', '全地域を訪れました', 'You’ve visited every area')}
                </small>
              </div>
              <ChevronRight size={18} />
            </button>
          </>
        )}
      </section>
    </div>
  )
}
