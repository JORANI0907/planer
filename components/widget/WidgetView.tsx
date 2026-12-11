'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, ExternalLink, Plus, RefreshCw } from 'lucide-react'
import { createPlanItem, updatePlanItem, updateTask } from '@/lib/api'
import { fetchCalendarRange, fetchCalendarSubTasks } from '@/lib/calendar-api'
import { todayKey } from '@/lib/task-schedule'
import {
  DOW, addMonths, coversDay, hm, isMultiDay, itemsOnDay, labelOf, monthWeeks, parseKey, parseQuickTitle, subTaskOf, toKey, toneOf,
} from '@/lib/calendar-utils'
import { getHolidayName } from '@/lib/holidays'
import { useScope } from '@/lib/scope'
import type { PlanItem } from '@/lib/types'

const REFRESH_MS = 5 * 60_000

// 홈 화면·바탕화면에 작게 띄워 두는 미니 달력. /widget?compact=1 이면 달력 없이 목록만.
export function WidgetView() {
  const [now, setNow] = useState(() => Date.now())
  const today = useMemo(() => toKey(new Date(now)), [now])
  const [cursor, setCursor] = useState(() => toKey(new Date()))
  const [selected, setSelected] = useState(() => toKey(new Date()))
  const [items, setItems] = useState<PlanItem[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [compact, setCompact] = useState(false)
  const [text, setText] = useState('')
  const requestId = useRef(0)
  // 토글 버튼은 없지만, 캘린더 탭에서 고른 개인/업무 저장소를 그대로 따라간다
  const { scope, ready: scopeReady } = useScope()

  useEffect(() => {
    setCompact(new URLSearchParams(window.location.search).get('compact') === '1')
  }, [])

  const weeks = useMemo(() => monthWeeks(cursor), [cursor])
  const from = weeks[0][0], to = weeks[weeks.length - 1][6]

  const load = useCallback(async () => {
    if (!scopeReady) return
    const id = ++requestId.current
    try {
      // 업무현황 세부일정도 함께 (못 읽으면 메인 일정만)
      const [data, subs] = await Promise.all([
        fetchCalendarRange(from, to, scope),
        fetchCalendarSubTasks(from, to, todayKey(), scope).catch(() => []),
      ])
      if (id !== requestId.current) return
      setItems([...data.items, ...subs])
      setFailed(false)
    } catch {
      if (id === requestId.current) setFailed(true)
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [from, to, scope, scopeReady])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const timer = setInterval(() => { setNow(Date.now()); load() }, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') { setNow(Date.now()); load() }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [load])

  const dayItems = itemsOnDay(items, selected)
  const doneCount = dayItems.filter(i => i.status === 'completed').length
  const selectedDate = parseKey(selected)
  const holiday = getHolidayName(selected)

  const toggle = async (item: PlanItem) => {
    const status = item.status === 'completed' ? 'pending' : 'completed'
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, status } : i))
    try {
      const sub = subTaskOf(item)
      if (sub) {
        await updateTask(sub.task.id, { is_completed: status === 'completed' })
        return
      }
      const saved = await updatePlanItem(item.id, { status })
      setItems(prev => prev.map(i => i.id === item.id ? saved : i))
    } catch {
      load()
    }
  }

  const add = async () => {
    const raw = text.trim()
    if (!raw) return
    setText('')
    const { title, time } = parseQuickTitle(raw)
    try {
      const created = await createPlanItem({
        level: 'daily', period_key: selected, title, description: null, categories: [], scope,
        status: 'pending', priority: 'medium', scheduled_time: time,
        sort_order: items.filter(i => i.period_key === selected).reduce((m, i) => Math.max(m, i.sort_order + 1), 0),
      })
      setItems(prev => [...prev, created])
    } catch {
      setText(raw)
      setFailed(true)
    }
  }

  const moveMonth = (dir: 1 | -1) => setCursor(addMonths(cursor.slice(0, 8) + '01', dir))
  const goToday = () => { setCursor(today); setSelected(today) }
  const cursorDate = parseKey(cursor)

  return (
    <div className="max-w-md mx-auto p-3 select-none">
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {/* 머리글 */}
        <div className="flex items-center gap-1 px-3 pt-3 pb-2">
          <button onClick={goToday} className="text-left min-w-0 flex-1">
            <p className="text-base font-bold text-gray-900 leading-tight">
              {selectedDate.getMonth() + 1}월 {selectedDate.getDate()}일 ({DOW[selectedDate.getDay()]})
              {selected === today && <span className="ml-1.5 align-middle text-[10px] font-semibold bg-blue-600 text-white rounded-full px-1.5 py-0.5">오늘</span>}
            </p>
            <p className="text-[11px] text-gray-400 mt-0.5 truncate">
              {holiday ? `${holiday} · ` : ''}
              {dayItems.length === 0 ? '일정 없음' : `${doneCount}/${dayItems.length} 완료`}
              {failed && <span className="text-red-500"> · 연결 실패</span>}
            </p>
          </button>
          <button onClick={() => load()} title="새로고침" className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <a href="/calendar" target="_blank" rel="noreferrer" title="캘린더 열기" className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100">
            <ExternalLink size={15} />
          </a>
        </div>

        {/* 미니 달력 */}
        {!compact && (
          <div className="px-2 pb-2 border-t border-gray-100">
            <div className="flex items-center justify-between py-1.5 px-1">
              <button onClick={() => moveMonth(-1)} className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100"><ChevronLeft size={16} /></button>
              <span className="text-xs font-semibold text-gray-700">{cursorDate.getFullYear()}년 {cursorDate.getMonth() + 1}월</span>
              <button onClick={() => moveMonth(1)} className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100"><ChevronRight size={16} /></button>
            </div>
            <div className="grid grid-cols-7">
              {DOW.map((d, i) => (
                <span key={d} className={`text-center text-[10px] font-medium pb-1 ${i === 0 ? 'text-red-400' : i === 6 ? 'text-blue-400' : 'text-gray-400'}`}>{d}</span>
              ))}
              {weeks.flat().map(key => {
                const date = parseKey(key)
                const dow = date.getDay()
                const inMonth = key.slice(0, 7) === cursor.slice(0, 7)
                const list = items.filter(i => coversDay(i, key))
                const open = list.filter(i => i.status !== 'completed').length
                const isToday = key === today, isSelected = key === selected
                const color = isToday ? 'bg-blue-600 text-white'
                  : getHolidayName(key) || dow === 0 ? 'text-red-500' : dow === 6 ? 'text-blue-500' : 'text-gray-800'
                return (
                  <button
                    key={key}
                    onClick={() => setSelected(key)}
                    className={`flex flex-col items-center py-0.5 rounded-lg ${isSelected ? 'bg-blue-50' : 'hover:bg-gray-50'} ${inMonth ? '' : 'opacity-30'}`}
                  >
                    <span className={`w-6 h-6 flex items-center justify-center rounded-full text-[11px] font-medium ${color}`}>{date.getDate()}</span>
                    <span className={`w-1 h-1 rounded-full mt-0.5 ${
                      list.length === 0 ? 'bg-transparent' : open > 0 ? 'bg-orange-400' : 'bg-green-400'
                    }`} />
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* 선택한 날의 일정 */}
        <div className="border-t border-gray-100 divide-y divide-gray-50 max-h-[46vh] overflow-y-auto">
          {dayItems.length === 0 && !loading && (
            <p className="text-xs text-gray-400 text-center py-5">일정이 없습니다</p>
          )}
          {dayItems.map(item => {
            const done = item.status === 'completed'
            const time = hm(item.scheduled_time)
            return (
              <button key={item.id} onClick={() => toggle(item)} className="w-full flex items-start gap-2.5 px-3 py-2 text-left hover:bg-gray-50">
                <span className={`flex-shrink-0 mt-0.5 w-[18px] h-[18px] rounded-full border-2 flex items-center justify-center ${
                  done ? 'bg-green-500 border-green-500' : 'border-gray-300'
                }`}>
                  {done && <Check size={11} className="text-white" strokeWidth={3.5} />}
                </span>
                <span className={`flex-shrink-0 mt-1.5 w-2 h-2 rounded-full ${toneOf(item).dot}`} />
                <span className={`flex-1 min-w-0 text-sm leading-snug break-words ${done ? 'line-through text-gray-400' : 'text-gray-800'}`}>
                  {labelOf(item)}
                  {item.status === 'in_progress' && <span className="ml-1.5 text-[10px] font-semibold text-blue-600">진행중</span>}
                </span>
                {(time || isMultiDay(item)) && (
                  <span className="flex-shrink-0 text-[11px] text-gray-400 mt-0.5">{time ?? '기간'}</span>
                )}
              </button>
            )
          })}
        </div>

        {/* 빠른 추가 */}
        <div className="flex items-center gap-2 px-3 py-2 border-t border-gray-100">
          <Plus size={15} className="text-gray-400 flex-shrink-0" />
          <input
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) add() }}
            placeholder="일정 추가 (예: 14:00 회의)"
            className="flex-1 min-w-0 text-sm py-1 outline-none bg-transparent placeholder-gray-400 select-text"
          />
          {text.trim() && (
            <button onClick={add} className="text-xs font-semibold text-white bg-blue-600 rounded-lg px-2.5 py-1.5">추가</button>
          )}
        </div>
      </div>
    </div>
  )
}
