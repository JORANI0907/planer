'use client'

import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { PlanItem, RoutineTask } from '@/lib/types'
import { WEEKDAY_LABELS } from '@/lib/types'
import { parseKey } from '@/lib/calendar-utils'
import { shortDate } from '@/lib/routine-utils'

interface Props {
  days: string[]            // 월~일 7일
  today: string
  tasks: RoutineTask[]      // 목록 순서
  items: PlanItem[]
  isThisWeek: boolean
  onStep: (dir: 1 | -1) => void
  onThisWeek: () => void
  onToggle: (item: PlanItem) => void
}

// 한 주를 표로: 과업(행) × 요일(열). 완료 ● / 놓침 ✕ / 예정 ○
export function RoutineWeek({ days, today, tasks, items, isThisWeek, onStep, onThisWeek, onToggle }: Props) {
  const inWeek = items.filter(i => i.period_key >= days[0] && i.period_key <= days[6])
  const cell = new Map(inWeek.map(i => [`${i.routine_task_id}|${i.period_key}`, i]))
  const rows = tasks.filter(t => inWeek.some(i => i.routine_task_id === t.id))
  const due = inWeek.filter(i => i.period_key <= today)
  const done = due.filter(i => i.status === 'completed').length
  const navBtn = 'w-6 h-6 flex items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700'

  return (
    <section className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-1 px-3 pt-3 pb-2">
        <h2 className="text-sm font-bold text-gray-900">{isThisWeek ? '이번 주' : '주간 기록'}</h2>
        <span className="text-[11px] text-gray-400 ml-1">{shortDate(days[0])} – {shortDate(days[6])}</span>
        {due.length > 0 && (
          <span className="text-[11px] font-semibold text-gray-600 ml-1">{done}/{due.length} 완료</span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          {!isThisWeek && (
            <button onClick={onThisWeek} className="text-[11px] font-medium text-gray-500 border border-gray-200 rounded-md px-1.5 py-0.5 hover:bg-gray-50 mr-1">이번 주</button>
          )}
          <button onClick={() => onStep(-1)} className={navBtn} title="이전 주"><ChevronLeft size={15} /></button>
          <button onClick={() => onStep(1)} className={navBtn} title="다음 주"><ChevronRight size={15} /></button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-3 pb-3 text-xs text-gray-400">이 주에는 잡힌 필수과업이 없습니다</p>
      ) : (
        <div className="px-3 pb-3">
          <div className="grid grid-cols-[minmax(0,1fr)_repeat(7,1.75rem)] gap-x-0.5 gap-y-1 items-center">
            <span />
            {days.map(day => {
              const d = parseKey(day)
              const isToday = day === today
              return (
                <div key={day} className={`text-center leading-tight rounded-md py-0.5 ${isToday ? 'bg-orange-50' : ''}`}>
                  <p className={`text-[10px] font-semibold ${isToday ? 'text-orange-600' : d.getDay() === 0 ? 'text-red-400' : 'text-gray-400'}`}>{WEEKDAY_LABELS[d.getDay()]}</p>
                  <p className={`text-[10px] ${isToday ? 'text-orange-600 font-semibold' : 'text-gray-400'}`}>{d.getDate()}</p>
                </div>
              )
            })}
            {rows.map(task => (
              <div key={task.id} className="contents">
                <div className="flex items-center gap-1.5 min-w-0 pr-1">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ backgroundColor: task.color }} />
                  <span className="text-xs text-gray-700 truncate">{task.title}</span>
                </div>
                {days.map(day => {
                  const item = cell.get(`${task.id}|${day}`)
                  if (!item) return <span key={day} className="h-7 flex items-center justify-center text-gray-200 text-[10px]">·</span>
                  const isDone = item.status === 'completed'
                  const future = day > today
                  const missed = !isDone && day < today
                  return (
                    <button
                      key={day}
                      onClick={() => onToggle(item)}
                      disabled={future}
                      title={`${shortDate(day)} ${task.title} — ${isDone ? '완료 (누르면 취소)' : future ? '예정' : missed ? '놓침 (누르면 완료)' : '오늘 (누르면 완료)'}`}
                      className="h-7 flex items-center justify-center disabled:cursor-default"
                    >
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center transition-colors ${
                          isDone ? '' : missed ? 'bg-red-50 text-red-400' : future ? 'border border-dashed border-gray-300' : 'border-2 border-orange-400'
                        }`}
                        style={isDone ? { backgroundColor: task.color } : undefined}
                      >
                        {isDone && <Check size={12} className="text-white" strokeWidth={3.5} />}
                        {missed && <X size={11} strokeWidth={3} />}
                      </span>
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
