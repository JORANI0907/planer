'use client'

import { useState } from 'react'
import { Plus, Check } from 'lucide-react'
import type { PlanItem } from '@/lib/types'
import { DOW, hm, isMultiDay, itemEnd, itemsOnDay, parseKey, subTaskOf, toneOf } from '@/lib/calendar-utils'
import { getHolidayName } from '@/lib/holidays'

function dayLabel(key: string): string {
  const d = parseKey(key)
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`
}

function shortRange(item: PlanItem): string {
  const s = parseKey(item.period_key), e = parseKey(itemEnd(item))
  return `${s.getMonth() + 1}/${s.getDate()}–${e.getMonth() + 1}/${e.getDate()}`
}

export function EventRow({ item, onOpen, onToggleDone }: {
  item: PlanItem
  onOpen: (item: PlanItem) => void
  onToggleDone: (item: PlanItem) => void
}) {
  const done = item.status === 'completed'
  const tone = toneOf(item)
  const time = hm(item.scheduled_time)
  const sub = subTaskOf(item)
  return (
    <div className="flex items-start gap-2.5 px-3 py-2 hover:bg-gray-50 cursor-pointer" onClick={() => onOpen(item)}>
      <button
        onClick={(e) => { e.stopPropagation(); onToggleDone(item) }}
        title={done ? '완료 해제' : '완료'}
        className={`flex-shrink-0 mt-0.5 w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center ${
          done ? 'bg-green-500 border-green-500' : 'border-gray-300 hover:border-green-400'
        }`}
      >
        {done && <Check size={11} className="text-white" strokeWidth={3.5} />}
      </button>
      <span className={`flex-shrink-0 mt-1.5 w-2 h-2 rounded-full ${tone.dot}`} />
      <div className="flex-1 min-w-0">
        <p className={`text-sm break-words leading-snug ${done ? 'line-through text-gray-400' : 'text-gray-800'}`}>{item.title}</p>
        <p className="text-[11px] text-gray-400 mt-0.5 empty:hidden">
          {[
            isMultiDay(item) ? shortRange(item) : null,
            time ? `${time}${item.end_time ? `–${hm(item.end_time)}` : ''}` : null,
            item.status === 'in_progress' ? '진행중' : item.status === 'on_hold' ? '보류' : null,
            item.routine_task_id ? '필수과업' : null,
            sub ? `세부일정 · ${sub.parentTitle.split('\n')[0]}` : null,
          ].filter(Boolean).join(' · ')}
        </p>
      </div>
    </div>
  )
}

// 월 보기 아래: 선택한 날짜의 일정 + 빠른 추가
export function DayPanel({ dayKey, items, onOpen, onToggleDone, onQuickAdd, onNewDetailed }: {
  dayKey: string
  items: PlanItem[]
  onOpen: (item: PlanItem) => void
  onToggleDone: (item: PlanItem) => void
  onQuickAdd: (dayKey: string, text: string) => Promise<void>
  onNewDetailed: (dayKey: string) => void
}) {
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const dayItems = itemsOnDay(items, dayKey)
  const holiday = getHolidayName(dayKey)

  const add = async () => {
    const t = text.trim()
    if (!t || adding) return
    setAdding(true)
    try {
      await onQuickAdd(dayKey, t)
      setText('')
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-gray-100">
        <span className="text-sm font-semibold text-gray-900">{dayLabel(dayKey)}</span>
        {holiday && <span className="text-[11px] text-red-500">{holiday}</span>}
        <span className="text-[11px] text-gray-400 ml-auto">{dayItems.length > 0 ? `${dayItems.length}건` : '일정 없음'}</span>
      </div>
      {dayItems.length > 0 && (
        <div className="divide-y divide-gray-50 max-h-72 overflow-y-auto">
          {dayItems.map(item => <EventRow key={item.id} item={item} onOpen={onOpen} onToggleDone={onToggleDone} />)}
        </div>
      )}
      <div className="flex items-center gap-2 px-3 py-2 border-t border-gray-100">
        <Plus size={15} className="text-gray-400 flex-shrink-0" />
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) add() }}
          placeholder="일정 추가 (예: 14:00 회의)"
          className="flex-1 min-w-0 text-sm py-1 outline-none bg-transparent placeholder-gray-400"
        />
        {text.trim() ? (
          <button onClick={add} disabled={adding} className="text-xs font-semibold text-white bg-blue-600 rounded-lg px-2.5 py-1.5 disabled:opacity-40">
            추가
          </button>
        ) : (
          <button onClick={() => onNewDetailed(dayKey)} className="text-xs text-gray-500 hover:text-gray-800 flex-shrink-0">
            상세 입력
          </button>
        )}
      </div>
    </div>
  )
}

// 목록 보기: 날짜별로 묶은 일정
export function AgendaView({ days, items, today, onOpen, onToggleDone, onPickDay }: {
  days: string[]
  items: PlanItem[]
  today: string
  onOpen: (item: PlanItem) => void
  onToggleDone: (item: PlanItem) => void
  onPickDay: (dayKey: string) => void
}) {
  const groups = days
    .map(day => ({ day, list: itemsOnDay(items, day) }))
    .filter(g => g.list.length > 0)

  if (groups.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-gray-200 py-16 text-center text-sm text-gray-400">
        이 기간에 일정이 없습니다
      </div>
    )
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
      {groups.map(({ day, list }) => {
        const holiday = getHolidayName(day)
        const dow = parseKey(day).getDay()
        return (
          <div key={day} className="sm:flex">
            <button
              onClick={() => onPickDay(day)}
              className={`sm:w-36 flex-shrink-0 w-full text-left px-3 pt-2.5 sm:py-2.5 text-xs font-semibold ${
                day === today ? 'text-blue-600' : holiday || dow === 0 ? 'text-red-500' : 'text-gray-600'
              }`}
            >
              {dayLabel(day)}
              {day === today && <span className="ml-1.5 text-[10px] bg-blue-600 text-white rounded-full px-1.5 py-0.5">오늘</span>}
              {holiday && <span className="block text-[10px] font-normal text-red-400">{holiday}</span>}
            </button>
            <div className="flex-1 min-w-0">
              {list.map(item => <EventRow key={item.id} item={item} onOpen={onOpen} onToggleDone={onToggleDone} />)}
            </div>
          </div>
        )
      })}
    </div>
  )
}
