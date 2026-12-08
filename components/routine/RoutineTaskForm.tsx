'use client'

import { useMemo, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { WEEKDAY_LABELS, type RoutineCategory } from '@/lib/types'
import { addDays, addMonths, parseKey, toKey } from '@/lib/calendar-utils'
import { WEEKDAY_ORDER, scheduleLabel, shortDate } from '@/lib/routine-utils'

export interface RoutineFormData {
  title: string
  category: RoutineCategory
  schedule_type: 'weekly' | 'monthly'
  weekly_days: number[]
  monthly_dates: number[]
  color: string
  end_date: string
}

interface RoutineTaskFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialData?: Partial<RoutineFormData>
  // 새 과업의 기본 구분 — 현재 보고 있는 저장소(개인/업무)
  defaultCategory?: RoutineCategory
  onSubmit: (data: RoutineFormData) => Promise<void>
  mode?: 'add' | 'edit'
}

const COLOR_OPTIONS = [
  { value: '#f97316', label: '주황' },
  { value: '#8b5cf6', label: '보라' },
  { value: '#ef4444', label: '빨강' },
  { value: '#3b82f6', label: '파랑' },
  { value: '#10b981', label: '초록' },
]

const DAY_PRESETS: { label: string; days: number[] }[] = [
  { label: '매일', days: [0, 1, 2, 3, 4, 5, 6] },
  { label: '평일', days: [1, 2, 3, 4, 5] },
  { label: '주말', days: [0, 6] },
]

const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every(v => b.includes(v))

// 오늘~종료일 사이에 몇 번 돌아오는지
function countOccurrences(type: 'weekly' | 'monthly', days: number[], dates: number[], from: string, to: string): number {
  if (!to || to < from) return 0
  let count = 0
  for (let key = from, guard = 0; key <= to && guard < 1100; key = addDays(key, 1), guard++) {
    const d = parseKey(key)
    if (type === 'weekly' ? days.includes(d.getDay()) : dates.includes(d.getDate())) count++
  }
  return count
}

const label = 'block text-xs font-semibold text-gray-600 mb-1.5'
const seg = (active: boolean) =>
  `flex-1 py-1.5 rounded-lg text-xs font-medium transition-colors ${active ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`
const chip = (active: boolean) =>
  `text-[11px] font-medium px-2 py-1 rounded-md border transition-colors ${active ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'}`

export function RoutineTaskForm({ open, onOpenChange, initialData, defaultCategory = '개인', onSubmit, mode = 'add' }: RoutineTaskFormProps) {
  const today = useMemo(() => toKey(new Date()), [])
  const [title, setTitle] = useState(initialData?.title ?? '')
  const [category, setCategory] = useState<RoutineCategory>(initialData?.category ?? defaultCategory)
  const [scheduleType, setScheduleType] = useState<'weekly' | 'monthly'>(initialData?.schedule_type ?? 'weekly')
  const [weeklyDays, setWeeklyDays] = useState<number[]>(initialData?.weekly_days ?? [])
  const [monthlyDates, setMonthlyDates] = useState<number[]>(initialData?.monthly_dates ?? [])
  const [color, setColor] = useState(initialData?.color ?? '#f97316')
  const [endDate, setEndDate] = useState(initialData?.end_date ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggle = (list: number[], value: number) =>
    list.includes(value) ? list.filter(v => v !== value) : [...list, value]

  const endPresets = [
    { label: '1개월', value: addMonths(today, 1) },
    { label: '3개월', value: addMonths(today, 3) },
    { label: '연말', value: `${today.slice(0, 4)}-12-31` },
    { label: '1년', value: addMonths(today, 12) },
  ]

  const hasDays = scheduleType === 'weekly' ? weeklyDays.length > 0 : monthlyDates.length > 0
  const endOk = endDate.length > 0 && endDate >= today
  const isValid = title.trim().length > 0 && hasDays && endOk
  const occurrences = hasDays && endOk ? countOccurrences(scheduleType, weeklyDays, monthlyDates, today, endDate) : 0

  const handleSubmit = async () => {
    if (!isValid || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await onSubmit({
        title: title.trim(), category, schedule_type: scheduleType,
        weekly_days: scheduleType === 'weekly' ? weeklyDays : [],
        monthly_dates: scheduleType === 'monthly' ? monthlyDates : [],
        color, end_date: endDate,
      })
      onOpenChange(false)
    } catch (err) {
      console.error('[routine save]', err)
      setError('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{mode === 'add' ? '필수과업 추가' : '필수과업 수정'}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3.5">
          <div>
            <label className={label}>과업 이름</label>
            <input
              autoFocus
              value={title}
              onChange={e => setTitle(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSubmit() }}
              placeholder="예: 운동, 일지 작성, 재고 점검"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
            />
          </div>

          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className={label}>구분</label>
              <div className="flex bg-gray-100 rounded-xl p-0.5">
                {(['개인', '업무'] as RoutineCategory[]).map(cat => (
                  <button key={cat} type="button" onClick={() => setCategory(cat)} className={seg(category === cat)}>{cat}</button>
                ))}
              </div>
            </div>
            <div>
              <label className={label}>색상</label>
              <div className="flex gap-1.5 h-8 items-center">
                {COLOR_OPTIONS.map(opt => (
                  <button
                    key={opt.value} type="button" onClick={() => setColor(opt.value)} title={opt.label}
                    className={`w-6 h-6 rounded-full transition-all ${color === opt.value ? 'ring-2 ring-offset-2 ring-gray-700' : ''}`}
                    style={{ backgroundColor: opt.value }}
                  />
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className={label}>반복</label>
            <div className="flex bg-gray-100 rounded-xl p-0.5 mb-2">
              <button type="button" onClick={() => setScheduleType('weekly')} className={seg(scheduleType === 'weekly')}>요일마다</button>
              <button type="button" onClick={() => setScheduleType('monthly')} className={seg(scheduleType === 'monthly')}>매월 날짜</button>
            </div>

            {scheduleType === 'weekly' ? (
              <>
                <div className="grid grid-cols-7 gap-1">
                  {WEEKDAY_ORDER.map(day => (
                    <button
                      key={day} type="button" onClick={() => setWeeklyDays(prev => toggle(prev, day))}
                      className={`h-9 rounded-lg text-sm font-medium border transition-colors ${
                        weeklyDays.includes(day) ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                      }`}
                    >{WEEKDAY_LABELS[day]}</button>
                  ))}
                </div>
                <div className="flex gap-1 mt-1.5">
                  {DAY_PRESETS.map(p => (
                    <button key={p.label} type="button" onClick={() => setWeeklyDays(p.days)} className={chip(sameSet(weeklyDays, p.days))}>{p.label}</button>
                  ))}
                </div>
              </>
            ) : (
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 31 }, (_, i) => i + 1).map(date => (
                  <button
                    key={date} type="button" onClick={() => setMonthlyDates(prev => toggle(prev, date))}
                    className={`h-8 rounded-lg text-xs font-medium border transition-colors ${
                      monthlyDates.includes(date) ? 'bg-orange-500 text-white border-orange-500' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                    }`}
                  >{date}</button>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className={label}>언제까지 반복할까요</label>
            <div className="flex items-center gap-1.5 flex-wrap">
              <input
                type="date" value={endDate} min={today} onChange={e => setEndDate(e.target.value)}
                className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-300"
              />
              {endPresets.map(p => (
                <button key={p.label} type="button" onClick={() => setEndDate(p.value)} className={chip(endDate === p.value)}>{p.label}</button>
              ))}
            </div>
            {endDate && !endOk && <p className="text-[11px] text-red-500 mt-1">종료일이 지났습니다. 오늘 이후 날짜로 바꿔 주세요.</p>}
          </div>

          <div className={`rounded-lg px-3 py-2 text-xs ${hasDays && endOk ? 'bg-orange-50 text-orange-800' : 'bg-gray-50 text-gray-400'}`}>
            {hasDays && endOk ? (
              <>
                <b>{scheduleLabel({ schedule_type: scheduleType, weekly_days: weeklyDays, monthly_dates: monthlyDates })}</b>
                {' · '}{shortDate(today)} ~ {shortDate(endDate)} · 약 {occurrences}회
              </>
            ) : '반복할 날과 종료일을 고르면 일정이 몇 번 잡히는지 보여줍니다'}
          </div>
          {mode === 'edit' && (
            <p className="text-[11px] text-gray-400 -mt-1.5">저장하면 오늘 이후 미완료 회차가 새 설정으로 다시 만들어집니다. 지난 기록은 그대로입니다.</p>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex gap-2">
          <button
            type="button" onClick={() => onOpenChange(false)} disabled={submitting}
            className="flex-1 py-2 rounded-lg text-sm border border-gray-200 text-gray-600 hover:bg-gray-50"
          >취소</button>
          <button
            type="button" onClick={handleSubmit} disabled={!isValid || submitting}
            className="flex-1 py-2 rounded-lg text-sm bg-orange-500 text-white font-semibold hover:bg-orange-600 disabled:opacity-40 transition-colors"
          >{submitting ? '저장 중...' : mode === 'add' ? '추가' : '저장'}</button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
