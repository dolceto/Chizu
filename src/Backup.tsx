import { t, entryCount } from './i18n'
import { categoryLabel, formerPlace } from './domain'
import { InputError } from './data'
import { useRef, useState } from 'react'
import { MapPin, Download, FileUp, Database, ChevronRight, HardDrive, Check } from 'lucide-react'
import { byId, regionTitle, dateText, visitLabels, type Visit } from './domain'
import { compareBackup, decode, encode, readLegacy, restore, storageError } from './data'
import { Heading } from './RecordForms'
import s from './Forms.module.css'

export function Backup({
  all,
  coordinates,
  fix,
  onDone,
}: {
  all: Visit[]
  coordinates: () => void
  fix: (v: Visit) => void
  onDone: (text: string) => void
}) {
  const file = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<ReturnType<typeof compareBackup>>()
  const [choices, setChoices] = useState<Record<string, 'mine' | 'file'>>({})
  const [busy, setBusy] = useState(false)
  const pending = all.filter((v) => v.unresolved)
  const count = (country: string) =>
    all.filter((v) => !v.unresolved && byId.get(v.regionId)?.country === country).length
  const replace = new Set(Object.keys(choices).filter((id) => choices[id] === 'file'))
  const conflictCount = plan?.conflicts.length ?? 0
  const total = (plan?.fresh.length ?? 0) + replace.size
  function download() {
    try {
      const url = URL.createObjectURL(new Blob([encode(all)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'Chizu-' + new Date().toISOString().slice(0, 10) + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      setError('')
    } catch (e) {
      setError(storageError(e))
    }
  }
  async function preview(f?: File) {
    setBusy(true)
    setError('')
    setChoices({})
    try {
      if (f && f.size > 32 * 1024 * 1024)
        throw new InputError(
          t(
            '32MB 이하의 백업 파일을 선택해 주세요.',
            '32 MiB 以下のバックアップを選択してください。',
            'Choose a backup up to 32 MiB.'
          )
        )
      const incoming = f ? decode(await f.text()) : await readLegacy()
      if (!incoming.length)
        throw new InputError(
          f
            ? t('비어 있는 백업 파일입니다.', 'バックアップが空です。', 'This backup is empty.')
            : t(
                '이 브라우저에서 이전 버전의 기록을 찾지 못했어요.',
                'このブラウザーに旧版の記録がありません。',
                'No previous Chizu entries found in this browser.'
              )
        )
      setPlan(compareBackup(incoming, all))
    } catch (e) {
      setError(storageError(e))
    } finally {
      setBusy(false)
    }
  }
  async function apply() {
    if (!plan || busy) return
    setBusy(true)
    try {
      const count = await restore(plan, replace)
      const skipped = plan.duplicate + conflictCount - replace.size
      const review =
        plan.fresh.filter((v) => v.unresolved).length +
        plan.conflicts.filter((c) => replace.has(c.local.id) && c.incoming.unresolved).length
      onDone(
        t(
          count + '건 복원 · ' + skipped + '건 건너뜀 · 지역 확인 ' + review + '건',
          count + '件復元 · ' + skipped + '件スキップ · ' + review + '件要確認',
          count + ' restored · ' + skipped + ' skipped · ' + review + ' to review'
        )
      )
    } catch (e) {
      setError(storageError(e))
      setBusy(false)
    }
  }
  if (plan)
    return (
      <>
        <Heading
          title={t('복원 미리보기', '復元の確認', 'Review import')}
          back={() => {
            setPlan(undefined)
            setError('')
          }}
        />
        <div className={s.body}>
          <div className={s.info}>
            <b>
              {t('새 기록', '新規', 'New')} {entryCount(plan.fresh.filter((v) => !v.unresolved).length)}{' '}
              · {t('지역 확인', '要確認', 'Review')}{' '}
              {entryCount(plan.fresh.filter((v) => v.unresolved).length)}
            </b>
            <p>
              {t(
                '이미 있는 기록 ' +
                  plan.duplicate +
                  '건은 건너뜁니다. 지역 확인이 필요한 기록은 연결 후 지도에 표시됩니다.',
                plan.duplicate +
                  '件の重複を除外します。未確認の場所は地域を指定すると地図に表示されます。',
                'Skipping ' +
                  plan.duplicate +
                  ' duplicate(s). Review unknown places before they appear on the map.'
              )}
            </p>
          </div>
          {plan.conflicts.map(({ local, incoming }) => (
            <fieldset className={s.compare} key={local.id}>
              <legend>
                {t(
                  '같은 기록에 다른 내용이 있어요.',
                  '同じ記録に異なる内容があります。',
                  'Choose which version to keep.'
                )}
              </legend>
              {(
                [
                  ['mine', local],
                  ['file', incoming],
                ] as const
              ).map(([side, v]) => (
                <label key={side}>
                  <input
                    type="radio"
                    name={'choice-' + v.id}
                    checked={choices[v.id] === side}
                    onChange={() => setChoices({ ...choices, [v.id]: side })}
                  />
                  <span>
                    {side === 'mine'
                      ? t('현재 기록 유지', '現在の記録を保持', 'Keep current entry')
                      : t('가져온 기록으로 교체', 'ファイルの記録に置換', 'Use imported entry')}
                    <b>
                      {regionTitle(v)} · {visitLabels[v.kind]} · {dateText(v.date)}
                    </b>
                    <small>
                      {byId.get(v.regionId)?.path ?? formerPlace(v)} · {categoryLabel(v.category)}{' '}
                      {v.address}
                    </small>
                    <p>{v.memo}</p>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
          {!total && !conflictCount && (
            <p>
              {t(
                '가져올 새 기록이 없습니다.',
                '取り込む新しい記録はありません。',
                'Nothing new to import.'
              )}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <div className={s.pair}>
          <button
            className="lineButton"
            onClick={() => {
              setPlan(undefined)
              setError('')
            }}
          >
            {t('취소', 'キャンセル', 'Cancel')}
          </button>
          <button
            className="primary"
            disabled={!total || busy || conflictCount !== Object.keys(choices).length}
            onClick={apply}
          >
            <Check size={18} />
            {t('총 ' + total + '건 가져오기', total + '件取り込む', 'Import ' + total)}
          </button>
        </div>
      </>
    )
  return (
    <>
      <Heading title={t('백업과 설정', 'バックアップと設定', 'Backups and settings')} />
      <div className={s.body}>
        <div className={s.info}>
          <HardDrive size={25} />
          <h3>
            {t(
              '이 기기의 기록 ' + all.length + '건',
              'この端末の記録 ' + all.length + '件',
              entryCount(all.length) + ' on this device'
            )}
          </h3>
          <b>
            {t('한국', '韓国', 'Korea')} {entryCount(count('KR'))} · {t('일본', '日本', 'Japan')}{' '}
            {entryCount(count('JP'))}
            {pending.length
              ? t(' · 지역 확인 ', ' · 要確認 ', ' · Review ') + entryCount(pending.length)
              : ''}
          </b>
          <p>
            {t(
              '브라우저 데이터를 지우면 기록도 지워질 수 있어요. 기기를 바꾸기 전에 백업해 주세요.',
              'ブラウザーのデータ削除や機種変更の前にバックアップを作成してください。',
              'Back up before clearing browser data or switching devices.'
            )}
          </p>
        </div>
        {pending.length > 0 && (
          <section className={s.resolve}>
            <h3>{t('지역 확인 필요', '地域の確認が必要です', 'Review unknown places')}</h3>
            {pending.map((v) => (
              <button key={v.id} onClick={() => fix(v)}>
                {[v.title, formerPlace(v), dateText(v.date)].filter(Boolean).join(' · ')}
                <ChevronRight size={18} />
              </button>
            ))}
          </section>
        )}
        <div className={s.tools}>
          <button className="lineButton" disabled={busy} onClick={coordinates}>
            <MapPin size={19} />
            {t('좌표 파일 가져오기', '座標ファイルを読み込む', 'Import coordinates')}
          </button>
          <button className="primary" disabled={!all.length || busy} onClick={download}>
            <Download size={19} />
            {t('백업 파일 만들기', 'バックアップを作成', 'Create backup')}
          </button>
          <small>
            {t(
              '주소와 메모가 포함된 일반 JSON 파일입니다. 개인 공간에 보관하세요.',
              '住所とメモを含む平文の JSON ファイルです。安全な場所に保管してください。',
              'Keep the plain-text JSON file private. It includes your addresses and notes.'
            )}
          </small>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void preview(f)
              e.target.value = ''
            }}
          />
          <button className="lineButton" disabled={busy} onClick={() => file.current?.click()}>
            <FileUp size={19} />
            {t('파일에서 복원', 'ファイルから復元', 'Restore from file')}
          </button>
          <button className="lineButton" disabled={busy} onClick={() => preview()}>
            <Database size={18} />
            {t('이전 Chizu 기록 확인', '旧版の記録を確認', 'Check previous Chizu entries')}
          </button>
          <small>
            {t(
              '같은 사이트와 브라우저에 저장된 이전 버전을 읽습니다. 원본은 그대로 유지됩니다.',
              '同じサイトとブラウザーから旧版の記録を読み取ります。元の記録は変更しません。',
              'Reads previous entries on this site and browser. The originals stay intact.'
            )}
          </small>
        </div>
        {error && <p role="alert">{error}</p>}
        <details className={s.help}>
          <summary>
            {t('지도와 오프라인 사용 안내', '地図とオフライン利用', 'Maps and offline use')}
          </summary>
          <p>
            {t(
              '통과만 한 지역은 방문 수에 포함하지 않습니다. 여러 기록이 있으면 거주, 숙박, 방문, 통과 순으로 표시합니다.',
              '通過だけの地域は訪問数に含めません。居住、宿泊、訪問、通過の順で表示します。',
              'Passes do not count as visits. Places you lived in take priority, followed by stays, visits and passes.'
            )}
          </p>
          <p>
            {t(
              '불러온 지도는 오프라인에서도 볼 수 있습니다. 저장되지 않은 지역은 목록에서 기록하세요. 다른 기기와 자동으로 동기화되지 않습니다.',
              '取得済みの地図はオフラインでも見られます。未取得の地域は一覧から記録できます。端末間の自動同期はありません。',
              'Previously loaded maps work offline. Use the list for uncached areas. Devices do not sync automatically.'
            )}
          </p>
          <p>
            {t(
              '한국은 2026년 10월 1일, 일본은 2026년 1월 1일 기준입니다. 여러 구로 나뉜 옛 지역의 기록은 ‘지역 확인 필요’에서 연결해 주세요.',
              '韓国は2026年10月1日、日本は2026年1月1日時点の地図です。分割された地域の記録は「地域の確認が必要です」から選び直せます。',
              'Boundaries as of October 1, 2026 in Korea and January 1, 2026 in Japan. For places split into several districts, use “Review unknown places” to choose a district.'
            )}
          </p>
          <p>
            <span>{t('지도 원본과 이용 조건', '地図の出典と利用条件', 'Map sources and license')}</span>
            <a href="https://github.com/vuski/admdongkor" target="_blank" rel="noreferrer">
              SGIS · vuski/admdongkor
            </a>
            <a
              href="https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N03-2026.html"
              target="_blank"
              rel="noreferrer"
            >
              国土交通省 N03
            </a>
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
          </p>
        </details>
      </div>
    </>
  )
}
