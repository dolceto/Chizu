import { useState } from 'react'
import { Check, PenLine } from 'lucide-react'
import { DateField, KindChooser } from './Controls'
import { today, type Region, type Visit } from './domain'
import { saveLocations } from './locations'
import { t } from './i18n'
import s from './Controls.module.css'

export type QuickDraft = Pick<Visit, 'kind' | 'date'>
type Props = {
  region: Region
  visits: Visit[]
  draft?: QuickDraft
  change: (next: QuickDraft) => void
  more: (existing?: Visit) => void
  details: (visit: Visit) => void
  saved: (items: Visit[]) => void
}

export function QuickRecord({ region, visits, draft, change, more, details, saved }: Props) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const { kind, date } = draft ?? { kind: 'visit', date: today() }
  const existing = visits.find((v) => v.regionId === region.id && v.kind === kind && v.date === date)
  async function save() {
    if (saving) return
    if (existing) return details(existing)
    setSaving(true)
    setError('')
    try {
      saved(await saveLocations([region.id], kind, date))
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('저장하지 못했어요.', '保存できませんでした。', 'Could not save.')
      )
    } finally {
      setSaving(false)
    }
  }
  const note = existing
    ? t('메모와 상세 정보 수정', 'メモと詳細を編集', 'Edit notes and details')
    : t('메모와 상세 정보 추가', 'メモと詳細を追加', 'Add notes and details')
  return (
    <div className={s.quick} role="group" aria-label={t('빠른 기록', 'クイック記録', 'Quick entry')}>
      <KindChooser
        compact
        value={kind}
        onChange={(kind) => {
          change({ kind, date })
          setError('')
        }}
      />
      <div className={s.actions}>
        <DateField
          compact
          value={date}
          onChange={(date) => {
            change({ kind, date })
            setError('')
          }}
        />
        <button className="lineButton" aria-label={note} title={note} onClick={() => more(existing)}>
          <PenLine size={17} aria-hidden="true" />
          <span>{t('메모', 'メモ', 'Notes')}</span>
        </button>
        <button className="primary" onClick={save} disabled={saving}>
          {!existing && <Check size={17} aria-hidden="true" />}
          {existing
            ? t('기록 보기', '記録を見る', 'View entry')
            : saving
              ? t('저장 중', '保存中', 'Saving')
              : t('저장', '保存', 'Save')}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
