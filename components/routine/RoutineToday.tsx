'use client'

import { useState } from 'react'
import { Check, ChevronDown, ChevronRight } from 'lucide-react'
import type { PlanItem, RoutineTask } from '@/lib/types'
import { ROUTINE_CATEGORY_CONFIG } from '@/lib/types'
import { shortDate } from '@/lib/routine-utils'

interface Props {
  todayItems: PlanItem[]
  missedItems: PlanItem[]   // 최근 며칠 사이 완료하지 못한 회차
  missedDays: number
  taskById: Map<string, RoutineTask>
  onToggle: (item: PlanItem) => void
}

function CheckRow({ item, task, date, onToggle }: {
  item: PlanItem
  task?: RoutineTask
  date?: string
  onToggle: (item: PlanItem) => void
}) {
  const done = item.status === 'completed'
  return (
    <button
      onClick={() => onToggle(item)}
      className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-gray-50 transition-colors"
    >
      <span
        className={`flex-shrink-0 w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${
          done ? 'border-transparent' : 'border-gray-300 bg-white'
        }`}
        style={done ? { backgroundColor: task?.color ?? '#f97316' } : undefined}
      >
        {done && <Check size={13} className="text-white" strokeWidth={3.5} />}
      </span>
      <span className={`flex-1 min-w-0 text-sm truncate ${done ? 'text-gray-400 line-through' : 'text-gray-800 font-medium'}`}>
        {item.title}
      </span>
      {date && <span className="flex-shrink-0 text-[11px] text-red-500 font-medium">{date}</span>}
      {task && (
        <span className={`flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${ROUTINE_CATEGORY_CONFIG[task.category]?.color ?? 'bg-gray-100 text-gray-500'}`}>
          {task.category}
        </span>
      )}
    </button>
  )
}

// 오늘 할 필수과업 체크 + 최근 놓친 회차
export function RoutineToday({ todayItems, missedItems, missedDays, taskById, onToggle }: Props) {
  const [showMissed, setShowMissed] = useState(false)
  const done = todayItems.filter(i => i.status === 'completed').length
  const total = todayItems.length
  const rate = total > 0 ? Math.round((done / total) * 100) : 0

  return (
    <section className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
      <div className="px-3 pt-3 pb-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-bold text-gray-900">오늘</h2>
          <span className="text-xs text-gray-500">
            <b className="text-base text-gray-900">{done}</b> / {total}
            {total > 0 && <span className={`ml-1.5 font-semibold ${rate === 100 ? 'text-green-600' : 'text-orange-600'}`}>{rate}%</span>}
          </span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-gray-100 overflow-hidden">
          <div className={`h-full transition-all ${rate === 100 ? 'bg-green-500' : 'bg-orange-500'}`} style={{ width: `${rate}%` }} />
        </div>
      </div>

      {total === 0 ? (
        <p className="px-3 pb-3 text-xs text-gray-400">오늘은 예정된 필수과업이 없습니다</p>
      ) : (
        <div className="divide-y divide-gray-50 border-t border-gray-100">
          {todayItems.map(item => (
            <CheckRow key={item.id} item={item} task={taskById.get(item.routine_task_id ?? '')} onToggle={onToggle} />
          ))}
        </div>
      )}

      {missedItems.length > 0 && (
        <div className="border-t border-gray-100">
          <button
            onClick={() => setShowMissed(v => !v)}
            className="w-full flex items-center gap-1 px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50/50"
          >
            {showMissed ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            놓친 과업 {missedItems.length}개
            <span className="font-normal text-gray-400 ml-1">최근 {missedDays}일 · 눌러서 뒤늦게 완료 처리</span>
          </button>
          {showMissed && (
            <div className="divide-y divide-gray-50 border-t border-gray-100">
              {missedItems.map(item => (
                <CheckRow
                  key={item.id} item={item} task={taskById.get(item.routine_task_id ?? '')}
                  date={shortDate(item.period_key)} onToggle={onToggle}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
