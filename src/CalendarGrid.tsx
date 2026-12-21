import { DayPicker, type PropsSingleRequired } from 'react-day-picker'
import { ko, ja, enUS } from 'react-day-picker/locale'
import { language } from './i18n'

export default function CalendarGrid({
  month,
  onMonthChange,
  selected,
  onSelect,
}: {
  month: Date
  onMonthChange: (month: Date) => void
  selected: PropsSingleRequired['selected']
  onSelect: (day: Date) => void
}) {
  const now = new Date()
  return (
    <DayPicker
      mode="single"
      required
      autoFocus
      locale={{ ko, ja, en: enUS }[language]}
      hideNavigation
      selected={selected}
      month={month}
      onMonthChange={onMonthChange}
      disabled={{ after: now }}
      endMonth={now}
      onSelect={onSelect}
    />
  )
}
