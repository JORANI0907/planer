'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { X, Trash2, Clock, CalendarDays, AlignLeft, Tag, RefreshCw, Layers } from 'lucide-react'
import { CATEGORIES, STATUS_CONFIG, SCOPE_CONFIG, SCOPE_ORDER } from '@/lib/types'
import type { PlanItem, PlanStatus, PlanScope } from '@/lib/types'
import { categoryDot, hm } from '@/lib/calendar-utils'

export interface EventValues {
  title: string
  period_key: string
  end_date: string | null
  scheduled_time: string | null
  end_time: string | null
  categories: string[]
  status: PlanStatus
  // 개인/업무 저장소. 현재 보고 있는 저장소가 기본값이고, 바꾸면 그쪽으로 옮겨진다
  scope: PlanScope
  // undefined = 건드리지 않음 (서식 있는 본문은 여기서 편집하지 않는다)
  description?: string | null
}

const STATUSES: PlanStatus[] = ['pending', 'in_progress', 'completed', 'on_hold']
const isRich = (text: string | null) => !!text && /<[a-z][\s\S]*>/i.test(text)

export function EventEditor({ item, initialDate, initialTime, currentScope, schemaReady, onSave, onDelete, onClose }: {
  item: PlanItem | null // null 이면 새 일정
  initialDate: string
  initialTime: string | null
  currentScope: PlanScope
  schemaReady: boolean
  onSave: (values: EventValues) => Promise<void>
  onDelete?: () => void
  onClose: () => void
}) {
  const [title, setTitle] = useState(item?.title ?? '')
  const [start, setStart] = useState(item?.period_key ?? initialDate)
  const [end, setEnd] = useState(item?.end_date && item.end_date > item.period_key ? item.end_date : (item?.period_key ?? initialDate))
  const [time, setTime] = useState(hm(item?.scheduled_time) ?? initialTime ?? '')
  const [endTime, setEndTime] = useState(hm(item?.end_time) ?? '')
  const [category, setCategory] = useState<string | null>(item?.categories?.[0] ?? null)
  const [status, setStatus] = useState<PlanStatus>(item?.status ?? 'pending')
  const [scope, setScope] = useState<PlanScope>(item?.scope ?? currentScope)
  const rich = isRich(item?.description ?? null)
  const [memo, setMemo] = useState(rich ? '' : (item?.description ?? ''))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => { if (!item) titleRef.current?.focus() }, [item])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const multiDay = end > start

  const handleSave = async () => {
    if (saving) return
    const t = title.trim()
    if (!t) { setError('제목을 입력하세요.'); return }
    if (end < start) { setError('종료일이 시작일보다 빠릅니다.'); return }
    if (time && endTime && !multiDay && endTime <= time) { setError('종료 시간이 시작 시간보다 늦어야 합니다.'); return }
    setSaving(true)
    setError(null)
    try {
      const prevCats = item?.categories ?? []
      await onSave({
        title: t,
        period_key: start,
        end_date: multiDay ? end : null,
        scheduled_time: time || null,
        end_time: time && endTime ? endTime : null,
        // 첫 번째 카테고리만 바꾸고 나머지는 유지
        categories: category ? [category, ...prevCats.slice(1).filter(c => c !== category)] : prevCats.slice(1),
        status,
        scope,
        ...(rich ? {} : { description: memo.trim() || null }),
      })
    } catch (err) {
      console.error('[calendar save]', err)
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
          <span className="text-sm font-semibold text-gray-900">{item ? '일정 수정' : '새 일정'}</span>
          <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-700"><X size={18} /></button>
        </div>

        <div className="p-4 space-y-3">
          <input
            ref={titleRef}
            value={title}
            onChange={e => setTitle(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSave() }}
            placeholder="제목"
            className="w-full text-base font-medium border-b border-gray-200 pb-2 focus:outline-none focus:border-blue-500"
          />

          <div className="flex gap-2.5">
            <CalendarDays size={16} className={rowIcon} />
            <div className="flex-1 flex items-center gap-1.5 flex-wrap">
              <input
                type="date" value={start}
                onChange={e => {
                  const v = e.target.value
                  if (!v) return
                  if (end < v || end === start) setEnd(v)
                  setStart(v)
                }}
                className={field}
              />
              <span className="text-gray-400 text-xs">~</span>
              <input
                type="date" value={end} min={start} disabled={!schemaReady}
                onChange={e => { if (e.target.value) setEnd(e.target.value) }}
                className={`${field} disabled:bg-gray-50 disabled:text-gray-400`}
              />
            </div>
          </div>

          <div className="flex gap-2.5">
            <Clock size={16} className={rowIcon} />
            <div className="flex-1 flex items-center gap-1.5 flex-wrap">
              <input type="time" value={time} onChange={e => setTime(e.target.value)} className={field} />
              <span className="text-gray-400 text-xs">~</span>
              <input
                type="time" value={endTime} disabled={!time || !schemaReady}
                onChange={e => setEndTime(e.target.value)}
                className={`${field} disabled:bg-gray-50 disabled:text-gray-400`}
              />
              {time && (
                <button onClick={() => { setTime(''); setEndTime('') }} className="text-xs text-gray-400 hover:text-gray-700">
                  시간 없음
                </button>
              )}
            </div>
          </div>
          {!schemaReady && (
            <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-2.5 py-1.5 ml-6">
              종료일·종료 시간은 DB 업데이트(db/2026-12-02_calendar_range.sql) 후 사용할 수 있습니다.
            </p>
          )}

          <div className="flex gap-2.5">
            <Tag size={16} className={rowIcon} />
            <div className="flex-1 flex items-center gap-1.5 flex-wrap">
              {CATEGORIES.map(c => (
                <button
                  key={c.value}
                  onClick={() => setCategory(category === c.value ? null : c.value)}
                  className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full border transition-colors ${
                    category === c.value ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${categoryDot(c.value)}`} />
                  {c.label.replace(/^\S+\s/, '')}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2.5">
            <span className={`${rowIcon} w-4 text-center text-xs`}>●</span>
            <div className="flex-1 flex items-center gap-1.5 flex-wrap">
              {STATUSES.map(s => (
                <button
                  key={s}
                  onClick={() => setStatus(s)}
                  className={`text-xs px-2.5 py-1 rounded-full transition-all ${STATUS_CONFIG[s].color} ${
                    status === s ? 'ring-2 ring-offset-1 ring-gray-400 font-semibold' : 'opacity-60 hover:opacity-100'
                  }`}
                >{STATUS_CONFIG[s].label}</button>
              ))}
            </div>
          </div>

          {/* 개인/업무 저장소 — 필수과업 일정은 과업 쪽에서 정해지므로 여기서 바꾸지 않는다 */}
          {!item?.routine_task_id && (
            <div className="flex gap-2.5">
              <Layers size={16} className={rowIcon} />
              <div className="flex-1 flex items-center gap-1.5 flex-wrap">
                {SCOPE_ORDER.map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={`text-xs px-2.5 py-1 rounded-full transition-all ${SCOPE_CONFIG[s].badge} ${
                      scope === s ? 'ring-2 ring-offset-1 ring-gray-400 font-semibold' : 'opacity-60 hover:opacity-100'
                    }`}
                  >{SCOPE_CONFIG[s].label}</button>
                ))}
                {item && scope !== (item.scope ?? currentScope) && (
                  <span className="text-[11px] text-gray-400">저장하면 {SCOPE_CONFIG[scope].label} 쪽으로 옮겨집니다</span>
                )}
              </div>
            </div>
          )}

          {!rich && (
            <div className="flex gap-2.5">
              <AlignLeft size={16} className={rowIcon} />
              <textarea
                value={memo}
                onChange={e => setMemo(e.target.value)}
                rows={2}
                placeholder="메모"
                className={`${field} flex-1 resize-none`}
              />
            </div>
          )}

          {item?.routine_task_id ? (
            <p className="flex items-center gap-1.5 text-[11px] text-orange-700 bg-orange-50 rounded-lg px-2.5 py-1.5">
              <RefreshCw size={12} />
              필수과업에서 만들어진 반복 일정입니다.
              <Link href="/routine" className="underline ml-auto flex-shrink-0">반복 설정</Link>
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-[11px] text-gray-400">
              <RefreshCw size={12} />
              매주·매월 반복은
              <Link href="/routine" className="underline">필수과업</Link>에서 설정합니다.
            </p>
          )}

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        <div className="flex items-center gap-2 px-4 py-3 border-t border-gray-100">
          {item && onDelete && (
            <button
              onClick={onDelete}
              className="flex items-center gap-1 text-xs font-medium text-red-500 hover:bg-red-50 rounded-lg px-2.5 py-2"
            ><Trash2 size={14} />삭제</button>
          )}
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
