'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Plus, Search, X, AlertTriangle, ArrowLeft } from 'lucide-react'
import { createPlanItem, updatePlanItem, deletePlanItem, getTasksForItem, createTask, updateTask, deleteTask } from '@/lib/api'
import { fetchCalendarRange, fetchCalendarSubTasks, searchCalendarItems } from '@/lib/calendar-api'
import {
  DOW, addDays, addMonths, fromMin, hm, monthWeeks, parseKey, parseQuickTitle, subTaskOf, toKey, toMin, weekOf,
  DEFAULT_DURATION_MIN, type CalView, type CalendarItem,
} from '@/lib/calendar-utils'
import { todayKey } from '@/lib/task-schedule'
import { SubTaskEditor, type SubTaskValues } from './SubTaskEditor'
import type { PlanItem, PlanItemTask } from '@/lib/types'
import { useUndo } from '@/lib/undo-stack'
import { useScope } from '@/lib/scope'
import { ScopeToggle } from '@/components/ScopeToggle'
import { MonthView } from './MonthView'
import { TimeGridView } from './TimeGridView'
import { AgendaView, DayPanel } from './ListViews'
import { EventEditor, type EventValues } from './EventEditor'

type PlanUpdates = Parameters<typeof updatePlanItem>[1]

const VIEW_KEY = 'planner-calendar-view'
// 캘린더는 업무현황(일반 업무)과 필수과업을 합쳐 보여준다 — 종류별로 켜고 끌 수 있다
const SOURCE_KEY = 'planner-calendar-sources'
type Source = 'work' | 'routine'
const SOURCES: { key: Source; label: string; dot: string }[] = [
  { key: 'work', label: '업무현황', dot: 'bg-sky-500' },
  { key: 'routine', label: '필수과업', dot: 'bg-orange-500' },
]
const VIEWS: { key: CalView; label: string }[] = [
  { key: 'month', label: '월' },
  { key: 'week', label: '주' },
  { key: 'day', label: '일' },
  { key: 'agenda', label: '목록' },
]

function monthDays(key: string): string[] {
  const d = parseKey(key)
  const count = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  return Array.from({ length: count }, (_, i) => toKey(new Date(d.getFullYear(), d.getMonth(), i + 1)))
}

export function CalendarApp() {
  const [now, setNow] = useState(() => Date.now())
  const today = useMemo(() => toKey(new Date(now)), [now])

  const [view, setView] = useState<CalView>('month')
  const [cursor, setCursor] = useState(() => toKey(new Date()))
  const [selectedDay, setSelectedDay] = useState<string>(() => toKey(new Date()))
  const [planItems, setItems] = useState<PlanItem[]>([])
  // 업무현황 세부 내용 중 날짜가 있는 것 (세부일정)
  const [subItems, setSubItems] = useState<CalendarItem[]>([])
  const allItems = useMemo<PlanItem[]>(() => [...planItems, ...subItems], [planItems, subItems])
  const [subEditor, setSubEditor] = useState<CalendarItem | null>(null)
  // 분할 보기 안에 들어가 있을 때는 돌아가기 버튼을 숨긴다
  const [embedded, setEmbedded] = useState(false)
  useEffect(() => { setEmbedded(new URLSearchParams(window.location.search).get('embed') === '1') }, [])
  const [sources, setSources] = useState<Record<Source, boolean>>({ work: true, routine: true })
  const [schemaReady, setSchemaReady] = useState(true)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const [editor, setEditor] = useState<{ item: PlanItem | null; date: string; time: string | null } | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlanItem[] | null>(null)
  const { push: pushUndo } = useUndo()
  const requestId = useRef(0)
  // 개인/업무 저장소. 바꾸면 달력이 그 저장소의 일정으로 다시 채워진다
  const { scope, ready: scopeReady } = useScope()

  useEffect(() => {
    setItems([])
    setResults(null)
    setLoading(true)
  }, [scope])

  // 마지막으로 쓰던 보기 복원
  useEffect(() => {
    try {
      const saved = localStorage.getItem(VIEW_KEY) as CalView | null
      if (saved && VIEWS.some(v => v.key === saved)) setView(saved)
    } catch { /* 저장소를 못 쓰는 환경이면 기본 보기 */ }
  }, [])

  // 마지막으로 쓰던 필터 복원
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SOURCE_KEY) ?? 'null')
      if (saved && typeof saved === 'object') {
        setSources({ work: saved.work !== false, routine: saved.routine !== false })
      }
    } catch { /* 기본값: 둘 다 표시 */ }
  }, [])

  const toggleSource = (key: Source) => {
    setSources(prev => {
      const next = { ...prev, [key]: !prev[key] }
      try { localStorage.setItem(SOURCE_KEY, JSON.stringify(next)) } catch { /* 무시 */ }
      return next
    })
  }

  // 화면에 그리는 일정 (필터 적용)
  const items = useMemo(
    () => allItems.filter(i => (i.routine_task_id ? sources.routine : sources.work)),
    [allItems, sources],
  )
  const sourceCount = useMemo(() => ({
    work: allItems.filter(i => !i.routine_task_id).length,
    routine: allItems.filter(i => !!i.routine_task_id).length,
  }), [allItems])

  const changeView = (next: CalView) => {
    setView(next)
    try { localStorage.setItem(VIEW_KEY, next) } catch { /* 무시 */ }
  }

  // ─── 화면에 그릴 날짜 범위 ──────────────────────────────
  const weeks = useMemo(() => monthWeeks(cursor), [cursor])
  const days = useMemo(() => {
    if (view === 'month') return weeks.flat()
    if (view === 'week') return weekOf(cursor)
    if (view === 'day') return [cursor]
    return monthDays(cursor)
  }, [view, cursor, weeks])
  const from = days[0], to = days[days.length - 1]

  const load = useCallback(async () => {
    if (!scopeReady) return
    const id = ++requestId.current
    try {
      const [data, subs] = await Promise.all([
        fetchCalendarRange(from, to, scope),
        // 세부일정을 못 읽어도 메인 일정은 보여준다
        fetchCalendarSubTasks(from, to, todayKey(), scope).catch(err => {
          console.error('[calendar subtasks]', err)
          return [] as CalendarItem[]
        }),
      ])
      if (id !== requestId.current) return
      setItems(data.items)
      setSubItems(subs)
      setSchemaReady(data.schemaReady)
    } catch (err) {
      console.error('[calendar load]', err)
      if (id === requestId.current) setNotice('일정을 불러오지 못했습니다.')
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [from, to, scope, scopeReady])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') { setNow(Date.now()); load() }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [load])

  // ─── 이동 ───────────────────────────────────────────────
  const step = (dir: 1 | -1) => {
    const next = view === 'week' ? addDays(cursor, 7 * dir)
      : view === 'day' ? addDays(cursor, dir)
      : addMonths(cursor, dir)
    setCursor(next)
    if (view === 'day') setSelectedDay(next)
  }
  const goToday = () => { setCursor(today); setSelectedDay(today) }
  const goDay = (day: string) => { setCursor(day); setSelectedDay(day); changeView('day') }

  const title = useMemo(() => {
    const d = parseKey(cursor)
    if (view === 'day') return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`
    if (view === 'week') {
      const s = parseKey(days[0]), e = parseKey(days[6])
      const tail = s.getMonth() === e.getMonth() ? `${e.getDate()}일` : `${e.getMonth() + 1}월 ${e.getDate()}일`
      return `${s.getFullYear()}년 ${s.getMonth() + 1}월 ${s.getDate()}일 – ${tail}`
    }
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월`
  }, [view, cursor, days])

  // ─── 저장 ───────────────────────────────────────────────
  // DB 업데이트 전이면 새 컬럼은 보내지 않는다
  const clean = useCallback((updates: PlanUpdates): PlanUpdates => {
    if (schemaReady) return updates
    const rest = { ...updates }
    delete rest.end_date
    delete rest.end_time
    return rest
  }, [schemaReady])

  const patch = useCallback(async (item: PlanItem, updates: PlanUpdates) => {
    // 세부일정은 plan_item_tasks 에 저장한다 (날짜·시간·완료만 바뀜)
    const sub = subTaskOf(item)
    if (sub) {
      const next = {
        due_date: updates.period_key ?? item.period_key,
        due_time: (updates.scheduled_time !== undefined ? updates.scheduled_time : item.scheduled_time) ?? null,
        is_completed: updates.status ? updates.status === 'completed' : sub.task.is_completed,
      }
      setSubItems(prev => prev.map(i => i.id === item.id ? {
        ...i, period_key: next.due_date, scheduled_time: next.due_time,
        status: next.is_completed ? 'completed' : 'pending',
      } : i))
      try {
        const saved = await updateTask(sub.task.id, next)
        setSubItems(prev => prev.map(i => i.id === item.id ? { ...i, subTask: { ...sub, task: saved } } : i))
      } catch (err) {
        console.error('[calendar subtask save]', err)
        setNotice('저장에 실패해 원래대로 되돌렸습니다.')
        load()
      }
      return
    }
    const payload = clean(updates)
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, ...payload } as PlanItem : i))
    try {
      const saved = await updatePlanItem(item.id, payload)
      setItems(prev => prev.map(i => i.id === item.id ? saved : i))
    } catch (err) {
      console.error('[calendar save]', err)
      setNotice('저장에 실패해 원래대로 되돌렸습니다.')
      load()
    }
  }, [clean, load])

  const moveItem = (item: PlanItem, deltaDays: number, deltaMin = 0) => {
    const updates: PlanUpdates = {}
    if (deltaDays !== 0) {
      updates.period_key = addDays(item.period_key, deltaDays)
      if (item.end_date) updates.end_date = addDays(item.end_date, deltaDays)
    }
    const startTime = hm(item.scheduled_time)
    if (deltaMin !== 0 && startTime) {
      const start = toMin(startTime)
      const duration = item.end_time ? Math.max(toMin(hm(item.end_time)!) - start, 15) : DEFAULT_DURATION_MIN
      const nextStart = Math.max(0, Math.min(24 * 60 - (item.end_time ? duration : 15), start + deltaMin))
      updates.scheduled_time = fromMin(nextStart)
      if (item.end_time) updates.end_time = fromMin(nextStart + duration)
    }
    if (Object.keys(updates).length > 0) patch(item, updates)
  }

  const nextSortOrder = (day: string) =>
    allItems.filter(i => i.period_key === day).reduce((m, i) => Math.max(m, i.sort_order + 1), 0)

  const createItem = async (
    values: Omit<EventValues, 'status' | 'categories' | 'scope'> & Partial<Pick<EventValues, 'status' | 'categories' | 'scope'>>,
  ) => {
    const created = await createPlanItem(clean({
      level: 'daily',
      scope: values.scope ?? scope,
      period_key: values.period_key,
      title: values.title,
      description: values.description ?? null,
      categories: values.categories ?? [],
      status: values.status ?? 'pending',
      priority: 'medium',
      sort_order: nextSortOrder(values.period_key),
      scheduled_time: values.scheduled_time,
      end_date: values.end_date,
      end_time: values.end_time,
    }) as Parameters<typeof createPlanItem>[0])
    // 편집창에서 다른 저장소를 골라 만든 일정은 이 화면에 보이지 않는다
    if ((created.scope ?? scope) === scope) setItems(prev => [...prev, created])
    return created
  }

  const quickAdd = async (day: string, text: string) => {
    const { title: parsedTitle, time } = parseQuickTitle(text)
    try {
      await createItem({ title: parsedTitle, period_key: day, end_date: null, scheduled_time: time, end_time: null })
    } catch (err) {
      console.error('[calendar add]', err)
      setNotice('추가에 실패했습니다.')
      throw err
    }
  }

  const saveEditor = async (values: EventValues) => {
    if (!editor) return
    if (editor.item) {
      const saved = await updatePlanItem(editor.item.id, clean(values))
      // 개인⇄업무로 옮긴 일정은 현재 달력에서 빠진다
      setItems(prev => saved.scope && saved.scope !== scope
        ? prev.filter(i => i.id !== saved.id)
        : prev.map(i => i.id === saved.id ? saved : i))
    } else {
      await createItem(values)
    }
    setSelectedDay(values.period_key)
    setEditor(null)
  }

  const deleteItem = async (item: PlanItem) => {
    let tasks: PlanItemTask[] = []
    try { tasks = await getTasksForItem(item.id) } catch { /* 체크리스트 없이 진행 */ }
    try {
      await deletePlanItem(item.id)
    } catch {
      setNotice('삭제에 실패했습니다.')
      return
    }
    setItems(prev => prev.filter(i => i.id !== item.id))
    setEditor(null)
    pushUndo({
      label: `"${item.title}" 삭제됨`,
      restore: async () => {
        const restored = await createPlanItem(clean({
          level: 'daily', period_key: item.period_key, title: item.title, description: item.description,
          categories: item.categories, status: item.status, priority: item.priority, sort_order: item.sort_order,
          scheduled_time: item.scheduled_time ?? null, end_date: item.end_date ?? null, end_time: item.end_time ?? null,
          routine_task_id: item.routine_task_id ?? null, strategy_node_id: item.strategy_node_id ?? null,
          scope: item.scope ?? scope,
        }) as Parameters<typeof createPlanItem>[0])
        await Promise.all(tasks.map((t, idx) => createTask(restored.id, t.title, idx)))
        await load()
      },
    })
  }

  const toggleDone = (item: PlanItem) => {
    patch(item, { status: item.status === 'completed' ? 'pending' : 'completed' })
  }

  const openItem = (item: PlanItem) => {
    if (subTaskOf(item)) setSubEditor(item as CalendarItem)
    else setEditor({ item, date: item.period_key, time: null })
  }

  // ─── 세부일정 저장·삭제 ─────────────────────────────────
  const saveSub = async (values: SubTaskValues) => {
    const sub = subEditor?.subTask
    if (!sub) return
    await updateTask(sub.task.id, {
      title: values.title, due_date: values.date, due_time: values.time, is_completed: values.done,
    })
    if (values.date) setSelectedDay(values.date)
    setSubEditor(null)
    await load()
  }

  const deleteSub = async () => {
    const sub = subEditor?.subTask
    if (!subEditor || !sub) return
    const snapshot = subEditor
    try {
      await deleteTask(sub.task.id)
    } catch {
      setNotice('삭제에 실패했습니다.')
      return
    }
    setSubItems(prev => prev.filter(i => i.id !== snapshot.id))
    setSubEditor(null)
    pushUndo({
      label: `"${snapshot.title}" 삭제됨`,
      restore: async () => {
        await createTask(sub.parentId, snapshot.title, sub.task.sort_order, {
          due_date: snapshot.period_key, due_time: snapshot.scheduled_time ?? null,
        })
        await load()
      },
    })
  }
  const openNew = (date: string, time: string | null = null) => setEditor({ item: null, date, time })

  // ─── 검색 ───────────────────────────────────────────────
  useEffect(() => {
    if (!searchOpen || !query.trim()) { setResults(null); return }
    const timer = setTimeout(() => {
      searchCalendarItems(query, scope).then(setResults).catch(() => setResults([]))
    }, 300)
    return () => clearTimeout(timer)
  }, [query, searchOpen, scope])

  const closeSearch = () => { setSearchOpen(false); setQuery(''); setResults(null) }
  const jumpTo = (item: PlanItem) => {
    setCursor(item.period_key)
    setSelectedDay(item.period_key)
    closeSearch()
  }

  // ─── 화면 ───────────────────────────────────────────────
  const navBtn = 'w-8 h-8 flex items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100'

  return (
    <div className="max-w-7xl mx-auto">
      {!embedded && (
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 mb-3 px-3 py-1.5 rounded-xl text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition-all"
        >
          <ArrowLeft size={15} />
          <span>업무현황</span>
        </Link>
      )}
      <div className="flex items-center gap-1 flex-wrap mb-3">
        <button onClick={() => step(-1)} className={navBtn} title="이전"><ChevronLeft size={18} /></button>
        <button onClick={() => step(1)} className={navBtn} title="다음"><ChevronRight size={18} /></button>
        <h1 className="text-lg sm:text-xl font-bold text-gray-900 mx-1">{title}</h1>
        <button
          onClick={goToday}
          className="text-xs font-medium text-gray-600 border border-gray-200 rounded-lg px-2.5 py-1.5 hover:bg-gray-50"
        >오늘</button>

        <div className="flex items-center gap-1.5 ml-auto flex-wrap">
          <ScopeToggle />
          <div className="flex items-center bg-gray-100 rounded-lg p-0.5">
            {VIEWS.map(v => (
              <button
                key={v.key}
                onClick={() => changeView(v.key)}
                className={`text-xs font-medium px-2.5 py-1.5 rounded-md transition-all ${
                  view === v.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >{v.label}</button>
            ))}
          </div>
          <button onClick={() => searchOpen ? closeSearch() : setSearchOpen(true)} className={navBtn} title="검색">
            {searchOpen ? <X size={17} /> : <Search size={17} />}
          </button>
          <button
            onClick={() => openNew(view === 'month' || view === 'agenda' ? selectedDay : cursor)}
            className="flex items-center gap-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg px-3 py-2"
          ><Plus size={14} />일정</button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap mb-3">
        {SOURCES.map(s => (
          <button
            key={s.key}
            onClick={() => toggleSource(s.key)}
            aria-pressed={sources[s.key]}
            className={`flex items-center gap-1.5 text-xs font-medium rounded-lg px-2.5 py-1.5 border transition-colors ${
              sources[s.key] ? 'bg-white border-gray-300 text-gray-800' : 'bg-gray-50 border-gray-200 text-gray-400'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${sources[s.key] ? s.dot : 'bg-gray-300'}`} />
            <span className={sources[s.key] ? '' : 'line-through'}>{s.label}</span>
            <span className="text-gray-400">{sourceCount[s.key]}</span>
          </button>
        ))}
        {!sources.work && !sources.routine && (
          <span className="text-[11px] text-gray-400">둘 다 꺼져 있어 일정이 보이지 않습니다</span>
        )}
      </div>

      {searchOpen && (
        <div className="mb-3 bg-white rounded-2xl border border-gray-200 overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2">
            <Search size={15} className="text-gray-400" />
            <input
              autoFocus
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="일정 제목 검색"
              className="flex-1 text-sm outline-none bg-transparent"
            />
          </div>
          {results && (
            <div className="border-t border-gray-100 max-h-72 overflow-y-auto divide-y divide-gray-50">
              {results.length === 0 && <p className="text-xs text-gray-400 px-3 py-3">검색 결과가 없습니다</p>}
              {results.map(item => (
                <button key={item.id} onClick={() => jumpTo(item)} className="w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-gray-50">
                  <span className="text-[11px] text-gray-400 w-20 flex-shrink-0">{item.period_key}</span>
                  <span className={`text-sm truncate ${item.status === 'completed' ? 'line-through text-gray-400' : 'text-gray-800'}`}>{item.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {notice && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <span className="flex-1">{notice}</span>
          <button onClick={() => setNotice(null)} className="text-red-400 hover:text-red-600"><X size={14} /></button>
        </div>
      )}

      <div className={loading ? 'opacity-50 pointer-events-none' : ''}>
        {view === 'month' && (
          <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_320px] xl:gap-4 xl:items-start space-y-3 xl:space-y-0">
            <MonthView
              weeks={weeks}
              monthKey={cursor.slice(0, 7)}
              items={items}
              today={today}
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
              onOpenItem={openItem}
              onMoveItem={moveItem}
            />
            <DayPanel
              dayKey={selectedDay}
              items={items}
              onOpen={openItem}
              onToggleDone={toggleDone}
              onQuickAdd={quickAdd}
              onNewDetailed={openNew}
            />
          </div>
        )}
        {(view === 'week' || view === 'day') && (
          <TimeGridView
            days={days}
            items={items}
            today={today}
            now={now}
            onOpenItem={openItem}
            onCreate={openNew}
            onMoveItem={moveItem}
            onPickDay={view === 'week' ? goDay : undefined}
          />
        )}
        {view === 'agenda' && (
          <AgendaView days={days} items={items} today={today} onOpen={openItem} onToggleDone={toggleDone} onPickDay={goDay} />
        )}
      </div>

      {editor && (
        <EventEditor
          key={editor.item?.id ?? `new-${editor.date}-${editor.time}`}
          item={editor.item}
          initialDate={editor.date}
          initialTime={editor.time}
          currentScope={scope}
          schemaReady={schemaReady}
          onSave={saveEditor}
          onDelete={editor.item ? () => deleteItem(editor.item!) : undefined}
          onClose={() => setEditor(null)}
        />
      )}

      {subEditor?.subTask && (
        <SubTaskEditor
          key={subEditor.id}
          item={subEditor}
          sub={subEditor.subTask}
          onSave={saveSub}
          onDelete={deleteSub}
          onClose={() => setSubEditor(null)}
        />
      )}
    </div>
  )
}
