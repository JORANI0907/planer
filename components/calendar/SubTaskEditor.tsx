'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { X, Trash2, Clock, CalendarDays, ListTodo } from 'lucide-react'
import type { PlanItem } from '@/lib/types'
import { hm, type SubTaskRef } from '@/lib/calendar-utils'

export interface SubTaskValues {
  title: string
  date: string | null // null 이면 일정을 지워 캘린더에서 빠진다 (세부 내용 자체는 남음)
  time: string | null
  done: boolean
}

// 캘린더에 올라온 세부일정(업무현황 세부 내용)을 고치는 창
export function SubTaskEditor({ item, sub, onSave, onDelete, onClose }: {
  item: PlanItem
  sub: SubTaskRef
  onSave: (values: SubTaskValues) => Promise<void>
  onDelete: () => void
  onClose: () => void
}) {
  const [title, setTitle] = useState(item.title)
  const [date, setDate] = useState(item.period_key)
  const [time, setTime] = useState(hm(item.scheduled_time) ?? '')
  const [done, setDone] = useState(item.status === 'completed')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const handleSave = async () => {
    if (saving) return
    const t = title.trim()
    if (!t) { setError('내용을 입력하세요.'); return }
    setSaving(true)
    setError(null)
    try {
      await onSave({ title: t, date: date || null, time: date && time ? time : null, done })
    } catch (err) {
      console.error('[calendar subtask save]', err)
      setError('저장에 실패했습니다.')
      setSaving(false)
    }
  }

  const field = 'text-sm border border-gray-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300 min-w-0'
  const rowIcon = 'text-gray-400 flex-shrink-0 mt-2'

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <span className="text-sm font-semibold text-gray-900">세부일정 수정</span>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700"><X size={18} /></button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-start gap-1.5 text-[11px] text-gray-500 bg-gray-50 rounded-lg px-2.5 py-1.5">
            <ListTodo size={12} className="flex-shrink-0 mt-0.5" />
            <span className="flex-1 min-w-0 break-words">업무현황 · {sub.parentTitle}</span>
            <Link href="/" className="underline flex-shrink-0">업무현황 열기</Link>
          </div>

          <textarea
            value={title}
            onChange={e => setTitle(e.target.value)}
            rows={2}
            placeholder="세부 내용"
            className={`${field} w-full resize-none`}
          />

          <div className="flex gap-2.5">
            <CalendarDays size={16} className={rowIcon} />
            <div className="flex-1 flex items-center gap-1.5 flex-wrap">
              <input type="date" value={date} onChange={e => setDate(e.target.value)} className={field} />
              {date && (
                <button onClick={() => { setDate(''); setTime('') }} className="text-xs text-gray-400 hover:text-red-500">
                  일정 지움
                </button>
              )}
            </div>
          </div>
          {!date && (
            <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5 ml-6">
              날짜를 지우면 캘린더에서 빠집니다. 세부 내용은 업무현황에 그대로 남습니다.
            </p>
          )}

          <div className="flex gap-2.5">
            <Clock size={16} className={rowIcon} />
            <div className="flex-1 flex items-center gap-1.5 flex-wrap">
              <input type="time" value={time} disabled={!date} onChange={e => setTime(e.target.value)} className={`${field} disabled:bg-gray-50`} />
              {time && (
                <button onClick={() => setTime('')} className="text-xs text-gray-400 hover:text-gray-700">시간 없음</button>
              )}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none w-fit">
            <input type="checkbox" checked={done} onChange={e => setDone(e.target.checked)} className="accent-green-600 w-4 h-4" />
            완료
          </label>

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex items-center gap-2 px-4 py-3 border-t border-gray-100">
          <button
            onClick={onDelete}
            className="flex items-center gap-1 text-xs font-medium text-red-500 hover:bg-red-50 rounded-lg px-2.5 py-2"
          ><Trash2 size={14} />삭제</button>
          <button onClick={onClose} className="ml-auto text-sm text-gray-500 hover:bg-gray-100 rounded-lg px-3 py-2">취소</button>
          <button
            onClick={handleSave}
            disabled={saving || !title.trim()}
            className="text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg px-4 py-2 disabled:opacity-40"
          >{saving ? '저장 중…' : '저장'}</button>
        </div>
      </div>
    </div>
  )
}
