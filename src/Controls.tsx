import { lazy, Suspense, useState, type ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Select from '@radix-ui/react-select'
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  House,
  MapPin,
  Moon,
  Route,
  X,
} from 'lucide-react'
import { t, language } from './i18n'
import { dateText, localDate, today, visitLabels, type Kind } from './domain'
import s from './Controls.module.css'

const CalendarGrid = lazy(() => import('./CalendarGrid'))

export function Choice({
  label,
  value,
  options,
  onChange,
  className,
  children,
}: {
  label: string
  value: string
  options: [string, string][]
  onChange: (next: string) => void
  className?: string
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <Select.Root
      open={open}
      onOpenChange={setOpen}
      value={value || 'all'}
      onValueChange={(v) => onChange(v === 'all' ? '' : v)}
    >
      <Select.Trigger className={className ?? s.choice} aria-label={label}>
        {children ?? <Select.Value />}
        <Select.Icon asChild>
          <ChevronDown size={16} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <div
          className={s.pickerLayer}
          role={open ? 'dialog' : undefined}
          aria-label={open ? label : undefined}
          aria-modal={open || undefined}
          hidden={!open}
        >
          <Select.Content
            aria-label={label}
            className={s.menu}
            position="popper"
            sideOffset={6}
            collisionPadding={10}
          >
            <Select.Viewport className={s.options}>
              {options.map(([id, text]) => (
                <Select.Item
                  key={id}
                  value={id || 'all'}
                  tabIndex={value === id ? 0 : -1}
                  className={s.item}
                >
                  <Select.ItemText>{text}</Select.ItemText>
                  <Select.ItemIndicator>
                    <Check size={17} />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </div>
      </Select.Portal>
    </Select.Root>
  )
}

export function KindMark({ kind }: { kind: Kind | 'empty' }) {
  return (
    <span className={'mark ' + kind} aria-hidden="true">
      {kind === 'live' && <House size={11} strokeWidth={2.7} />}
    </span>
  )
}

const symbols = { visit: MapPin, stay: Moon, live: House, pass: Route }
export function KindChooser({
  value,
  onChange,
  compact = false,
}: {
  value: Kind
  onChange: (kind: Kind) => void
  compact?: boolean
}) {
  const label = t('방문 유형', '訪問の種類', 'Visit type')
  return (
    <fieldset className={s.types} aria-label={label}>
      {!compact && <legend>{label}</legend>}
      <div className={s.kinds}>
        {(Object.keys(visitLabels) as Kind[]).map((kind) => {
          const Icon = symbols[kind]
          return (
            <button
              type="button"
              key={kind}
              data-kind={kind}
              aria-pressed={kind === value}
              onClick={() => onChange(kind)}
            >
              <Icon size={17} aria-hidden="true" />
              {visitLabels[kind]}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

type DateProps = { value: string | null; onChange: (date: string | null) => void }
function Calendar({ value, onChange }: DateProps) {
  const now = new Date()
  const selected = value && value <= today() ? new Date(value + 'T12:00:00') : undefined
  const [month, setMonth] = useState(selected ?? now)
  const year = month.getFullYear()
  const current = now.getFullYear()
  const index = month.getMonth()
  const last = year === current ? now.getMonth() : 11
  const format = new Intl.DateTimeFormat(language, { month: 'short' })
  const yearField = (
    <Choice
      label={t('연도', '年', 'Year')}
      value={String(year)}
      options={Array.from({ length: current - Math.min(1900, year) + 1 }, (_, i) => [
        String(current - i),
        String(current - i) + t('년', '年', ''),
      ])}
      onChange={(next) =>
        setMonth(new Date(+next, +next === current ? Math.min(index, now.getMonth()) : index, 1))
      }
    />
  )
  const monthField = (
    <Choice
      label={t('월', '月', 'Month')}
      value={String(index)}
      options={Array.from({ length: last + 1 }, (_, i) => [
        String(i),
        format.format(new Date(year, i, 1)),
      ])}
      onChange={(next) => setMonth(new Date(year, +next, 1))}
    />
  )
  return (
    <Dialog.Content className={s.calendar} aria-describedby={undefined}>
      <div className={s.title}>
        <Dialog.Title>{t('날짜 선택', '日付を選択', 'Choose date')}</Dialog.Title>
        <Dialog.Close aria-label={t('닫기', '閉じる', 'Close')}>
          <X size={20} />
        </Dialog.Close>
      </div>
      <div className={s.month}>
        <button
          type="button"
          aria-label={t('이전 달', '前の月', 'Previous month')}
          onClick={() => setMonth(new Date(year, index - 1, 1))}
        >
          <ChevronLeft size={20} />
        </button>
        {language === 'en' ? monthField : yearField}
        {language === 'en' ? yearField : monthField}
        <button
          type="button"
          aria-label={t('다음 달', '次の月', 'Next month')}
          disabled={year === current && index === last}
          onClick={() => setMonth(new Date(year, index + 1, 1))}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <Suspense
        fallback={
          <div className={s.wait} role="status">
            {t('달력을 여는 중…', '読み込み中…', 'Opening calendar…')}
          </div>
        }
      >
        <CalendarGrid
          selected={selected}
          month={month}
          onMonthChange={setMonth}
          onSelect={(day) => onChange(localDate(day))}
        />
      </Suspense>
      <div className={s.shortcuts}>
        <button type="button" className="lineButton" onClick={() => onChange(null)}>
          {dateText(null)}
        </button>
        <button type="button" className="primary" onClick={() => onChange(today())}>
          {t('오늘', '今日', 'Today')}
        </button>
      </div>
    </Dialog.Content>
  )
}

export function DateField({ value, onChange, compact = false }: DateProps & { compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const label = t('날짜', '日付', 'Date')
  const date = value === today() ? t('오늘', '今日', 'Today') : dateText(value)
  const trigger = (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger type="button" className={s.date} aria-label={label + ' · ' + dateText(value)}>
        <CalendarDays size={18} aria-hidden="true" />
        <span>{compact ? date : dateText(value)}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={s.dim} />
        <Calendar
          value={value}
          onChange={(v) => {
            onChange(v)
            setOpen(false)
          }}
        />
      </Dialog.Portal>
    </Dialog.Root>
  )
  if (compact) return trigger
  return (
    <div>
      <div className={s.label}>
        {label} <small>{t('오늘까지', '今日まで', 'Today or earlier')}</small>
      </div>
      <div className={s.dateRow}>
        {trigger}
        <button
          type="button"
          className="lineButton"
          onClick={() => onChange(value === null ? today() : null)}
        >
          {value === null ? t('오늘', '今日', 'Today') : dateText(null)}
        </button>
      </div>
    </div>
  )
}
