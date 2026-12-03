'use client'

import { useState, useEffect } from 'react'
import { Play, Pause, Check, RotateCcw, ChevronDown, ChevronUp, Trash2, Clock, StickyNote, CalendarDays } from 'lucide-react'
import type { PlanItem } from '@/lib/types'
import { SubTaskPanel } from '@/components/SubTaskPanel'
import { AutoTextarea } from '@/components/ui/AutoTextarea'

export type Zone = 'before' | 'doing' | 'after'

export interface TaskActions {
  start: (id: string) => void
  complete: (id: string) => void
  hold: (id: string) => void
  reopen: (id: string) => void
  // date=null 이면 날짜 없는 메모로
  schedule: (id: string, date: string | null) => void
  setTime: (id: string, time: string | null) => void
  rename: (id: string, title: string) => void
  remove: (id: string) => void
  saveNote: (id: string, note: string) => void
}

function formatElapsed(startedAt: string, now: number): string {
  const min = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 60000))
  if (min < 60) return `${min}분째`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h}시간 ${min % 60}분째`
  return `${Math.floor(h / 24)}일째`
}

function formatClock(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function shortDate(key: string): string {
  const [, m, d] = key.split('-').map(Number)
  return `${m}/${d}`
}

function Badges({ item, today }: { item: PlanItem; today: string }) {
  const isDaily = item.level === 'daily'
  return (
    <>
      {item.routine_task_id && (
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-600 flex-shrink-0">필수</span>
      )}
      {item.strategy_node_id && (
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-600 flex-shrink-0">전략</span>
      )}
      {item.status === 'on_hold' && (
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 flex-shrink-0">보류</span>
      )}
      {isDaily && item.period_key !== today && (
        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full flex-shrink-0 ${
          item.period_key < today ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-500'
        }`}>{shortDate(item.period_key)}</span>
      )}
      {isDaily && item.scheduled_time && (
        <span className="inline-flex items-center gap-0.5 text-[10px] text-blue-500 flex-shrink-0">
          <Clock size={9} />{item.scheduled_time.slice(0, 5)}
        </span>
      )}
    </>
  )
}

// 펼쳤을 때 나오는 편집 영역 (전·중 공용)
function EditPanel({ item, today, actions, zone }: { item: PlanItem; today: string; actions: TaskActions; zone: Zone }) {
  const [title, setTitle] = useState(item.title)
  useEffect(() => { setTitle(item.title) }, [item.title])
  const isDaily = item.level === 'daily'

  const saveTitle = () => {
    const t = title.trim()
    if (t && t !== item.title) actions.rename(item.id, t)
    else setTitle(item.title)
  }

  const chip = 'text-[11px] font-medium px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 flex items-center gap-1'

  return (
    <div className="border-t border-gray-100">
      <div className="px-3 pt-3 space-y-2">
        <AutoTextarea
          value={title}
          onChange={setTitle}
          onSubmit={saveTitle}
          onBlur={saveTitle}
          className="text-sm leading-relaxed border border-gray-200 rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-300"
        />
        <div className="flex items-center gap-1.5 flex-wrap">
          <label className={chip}>
            <CalendarDays size={12} />
            <input
              type="date"
              value={isDaily ? item.period_key : ''}
              onChange={e => { if (e.target.value) actions.schedule(item.id, e.target.value) }}
              className="bg-transparent text-[11px] focus:outline-none w-[104px]"
            />
          </label>
          {isDaily && (
            <label className={chip}>
              <Clock size={12} />
              <input
                type="time"
                value={item.scheduled_time?.slice(0, 5) ?? ''}
                onChange={e => actions.setTime(item.id, e.target.value || null)}
                className="bg-transparent text-[11px] focus:outline-none"
              />
            </label>
          )}
          {(!isDaily || item.period_key !== today) && (
            <button onClick={() => actions.schedule(item.id, today)} className={chip}>오늘로</button>
          )}
          {isDaily && !item.routine_task_id && (
            <button onClick={() => actions.schedule(item.id, null)} className={chip}>
              <StickyNote size={12} />날짜 해제
            </button>
          )}
          {zone === 'before' && (
            <>
              <button onClick={() => actions.complete(item.id)} className={chip}><Check size={12} />바로 완료</button>
              {item.status === 'on_hold'
                ? <button onClick={() => actions.reopen(item.id)} className={chip}>보류 해제</button>
                : <button onClick={() => actions.hold(item.id)} className={chip}><Pause size={12} />보류</button>}
            </>
          )}
          {zone === 'doing' && (
            <button onClick={() => actions.reopen(item.id)} className={chip}><RotateCcw size={12} />시작 전으로</button>
          )}
          <button
            onClick={() => actions.remove(item.id)}
            className="text-[11px] font-medium px-2 py-1 rounded-lg border border-red-100 bg-white text-red-500 hover:bg-red-50 flex items-center gap-1 ml-auto"
          >
            <Trash2 size={12} />삭제
          </button>
        </div>
      </div>
      <div className="pt-3">
        <SubTaskPanel itemId={item.id} autoFocus={false} />
      </div>
    </div>
  )
}

export function TaskCard({ item, zone, today, now, actions, dragHandle }: {
  item: PlanItem
  zone: Zone
  today: string
  now: number
  actions: TaskActions
  dragHandle?: React.ReactNode
}) {
  // "중"은 체크리스트를 보며 일하는 구역이라 기본으로 펼친다
  const [expanded, setExpanded] = useState(zone === 'doing')
  const [note, setNote] = useState(item.result_note ?? '')
  useEffect(() => { setNote(item.result_note ?? '') }, [item.result_note])

  const toggleBtn = (
    <button
      onClick={() => setExpanded(v => !v)}
      title={expanded ? '접기' : '세부'}
      className="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100"
    >
      {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
    </button>
  )

  if (zone === 'after') {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
        <div className="flex items-start gap-2 px-3 py-2.5">
          <span className="flex-shrink-0 mt-0.5 w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
            <Check size={12} className="text-white" strokeWidth={3} />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-gray-500 line-through whitespace-pre-wrap break-words leading-snug">{item.title}</p>
            {item.completed_at && (
              <p className="text-[10px] text-gray-400 mt-0.5">{formatClock(item.completed_at)} 완료</p>
            )}
          </div>
          <button
            onClick={() => actions.reopen(item.id)}
            title="완료 취소"
            className="flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-gray-300 hover:text-gray-600 hover:bg-gray-100"
          >
            <RotateCcw size={14} />
          </button>
        </div>
        <div className="px-3 pb-2.5">
          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            onBlur={() => { if (note.trim() !== (item.result_note ?? '')) actions.saveNote(item.id, note.trim()) }}
            rows={1}
            placeholder="결과·배운 점 한 줄..."
            className="w-full text-xs border border-gray-100 bg-gray-50 rounded-lg px-2.5 py-1.5 resize-none focus:outline-none focus:ring-1 focus:ring-green-300 focus:bg-white"
          />
        </div>
      </div>
    )
  }

  if (zone === 'doing') {
    return (
      <div className="rounded-2xl border border-blue-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-start gap-2 px-3 py-3">
          {dragHandle && <span className="mt-0.5">{dragHandle}</span>}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-900 whitespace-pre-wrap break-words leading-snug">{item.title}</p>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              {item.started_at && (
                <span className="text-[10px] font-medium text-blue-600">{formatElapsed(item.started_at, now)}</span>
              )}
              <Badges item={item} today={today} />
            </div>
          </div>
          <button
            onClick={() => actions.hold(item.id)}
            title="보류 (전으로 되돌림)"
            className="flex-shrink-0 h-8 px-2.5 rounded-lg text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 flex items-center gap-1"
          >
            <Pause size={13} />보류
          </button>
          <button
            onClick={() => actions.complete(item.id)}
            className="flex-shrink-0 h-8 px-3 rounded-lg text-xs font-semibold text-white bg-green-500 hover:bg-green-600 flex items-center gap-1"
          >
            <Check size={13} strokeWidth={3} />완료
          </button>
          {toggleBtn}
        </div>
        {expanded && <EditPanel item={item} today={today} actions={actions} zone={zone} />}
      </div>
    )
  }

  // before
  return (
    <div className={`rounded-2xl border bg-white overflow-hidden transition-colors ${
      expanded ? 'border-gray-300 shadow-sm' : 'border-gray-200 hover:border-gray-300'
    }`}>
      <div className="flex items-start gap-2 px-3 py-2.5">
        {dragHandle && <span className="mt-1">{dragHandle}</span>}
        <button
          onClick={() => actions.start(item.id)}
          title="시작"
          className="flex-shrink-0 w-7 h-7 rounded-full bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white flex items-center justify-center transition-colors"
        >
          <Play size={13} fill="currentColor" />
        </button>
        <div className="flex-1 min-w-0 pt-1">
          <p className="text-sm font-medium text-gray-800 whitespace-pre-wrap break-words leading-snug">{item.title}</p>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap empty:hidden">
            <Badges item={item} today={today} />
          </div>
        </div>
        {toggleBtn}
      </div>
      {expanded && <EditPanel item={item} today={today} actions={actions} zone={zone} />}
    </div>
  )
}
