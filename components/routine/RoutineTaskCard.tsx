'use client'

import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import type { RoutineTask } from '@/lib/types'
import { ROUTINE_CATEGORY_CONFIG } from '@/lib/types'
import { endLabel, routinePhase, scheduleLabel, type RoutineStat } from '@/lib/routine-utils'
import { RoutineTaskForm, type RoutineFormData } from './RoutineTaskForm'

interface RoutineTaskCardProps {
  task: RoutineTask
  today: string
  stat?: RoutineStat            // 최근 4주 달성률
  onToggle: (id: string, isActive: boolean) => Promise<void>
  onUpdate: (id: string, data: RoutineFormData) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

// 반복 규칙 한 줄 (컴팩트)
export function RoutineTaskCard({ task, today, stat, onToggle, onUpdate, onDelete }: RoutineTaskCardProps) {
  const [busy, setBusy] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const phase = routinePhase(task, today)
  const on = phase === 'on'

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try { await fn() } finally { setBusy(false) }
  }

  const rateTone = stat?.rate == null ? 'text-gray-300'
    : stat.rate >= 80 ? 'text-green-600' : stat.rate >= 50 ? 'text-orange-600' : 'text-red-500'

  return (
    <>
      <div className={`flex items-center gap-2.5 pl-2.5 pr-3 py-2 ${on ? '' : 'opacity-60'}`}>
        <span className="w-1 self-stretch rounded-full flex-shrink-0" style={{ backgroundColor: task.color }} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-gray-900 truncate">{task.title}</p>
            <span className={`flex-shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${ROUTINE_CATEGORY_CONFIG[task.category]?.color ?? 'bg-gray-100 text-gray-500'}`}>
              {task.category}
            </span>
          </div>
          <p className="text-[11px] text-gray-500 mt-0.5 truncate">
            {scheduleLabel(task)}
            <span className={`ml-1.5 ${phase === 'ended' ? 'text-red-500 font-medium' : 'text-gray-400'}`}>{endLabel(task.end_date, today)}</span>
          </p>
        </div>

        <div className="flex-shrink-0 w-10 text-right" title={stat ? `최근 4주 ${stat.done}/${stat.total}회 완료` : '최근 4주 기록 없음'}>
          <p className={`text-xs font-bold leading-none ${rateTone}`}>{stat?.rate == null ? '–' : `${stat.rate}%`}</p>
          <p className="text-[9px] text-gray-400 mt-0.5">{stat ? `${stat.done}/${stat.total}` : '4주'}</p>
        </div>

        {confirmDelete ? (
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              onClick={() => run(() => onDelete(task.id))}
              disabled={busy}
              className="text-[11px] font-semibold text-white bg-red-500 hover:bg-red-600 rounded-md px-2 py-1 disabled:opacity-40"
            >삭제</button>
            <button onClick={() => setConfirmDelete(false)} className="text-[11px] text-gray-500 rounded-md px-1.5 py-1 hover:bg-gray-100">취소</button>
          </div>
        ) : (
          <div className="flex items-center gap-0.5 flex-shrink-0">
            {phase === 'ended' ? (
              <button
                onClick={() => setEditOpen(true)}
                className="text-[11px] font-semibold text-orange-600 bg-orange-50 hover:bg-orange-100 rounded-md px-2 py-1"
              >연장</button>
            ) : (
              <button onClick={() => setEditOpen(true)} title="수정" className="w-7 h-7 flex items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                <Pencil size={13} />
              </button>
            )}
            <button onClick={() => setConfirmDelete(true)} title="삭제" className="w-7 h-7 flex items-center justify-center rounded-md text-gray-300 hover:bg-red-50 hover:text-red-500">
              <Trash2 size={13} />
            </button>
            <button
              onClick={() => run(() => onToggle(task.id, !task.is_active))}
              disabled={busy || phase === 'ended'}
              title={phase === 'ended' ? '종료일이 지났습니다 — 연장하면 다시 켤 수 있습니다' : on ? '끄기 (오늘 이후 미완료 회차 삭제)' : '켜기 (종료일까지 회차 생성)'}
              className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ml-1 disabled:opacity-50 disabled:cursor-not-allowed ${on ? 'bg-orange-500' : 'bg-gray-200'}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${on ? 'translate-x-4' : ''}`} />
            </button>
          </div>
        )}
      </div>
      {confirmDelete && (
        <p className="pl-6 pr-3 pb-2 -mt-1 text-[11px] text-gray-400">오늘 이후 미완료 회차도 함께 지워집니다. 지난 기록은 남습니다.</p>
      )}

      {editOpen && (
        <RoutineTaskForm
          open
          onOpenChange={setEditOpen}
          initialData={{
            title: task.title, category: task.category, schedule_type: task.schedule_type,
            weekly_days: task.weekly_days ?? [], monthly_dates: task.monthly_dates ?? [],
            color: task.color, end_date: task.end_date ?? '',
          }}
          onSubmit={async (data) => { await onUpdate(task.id, data) }}
          mode="edit"
        />
      )}
    </>
  )
}
