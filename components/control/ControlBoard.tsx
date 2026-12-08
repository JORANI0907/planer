'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { ListTodo, Zap, CheckCircle2, AlertTriangle, ChevronDown, ChevronRight, ArrowRight, StickyNote, History, X } from 'lucide-react'
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy, arrayMove } from '@dnd-kit/sortable'
import { createPlanItem, updatePlanItem, deletePlanItem, getTasksForItem, getTasksForItems, createTask } from '@/lib/api'
import { fetchControlPool, fetchCompletedHistory, dayKey, addDays, startOfToday } from '@/lib/control-api'
import { TODO_PERIOD_KEY, SCOPE_CONFIG, otherScope } from '@/lib/types'
import type { PlanItem, PlanItemTask } from '@/lib/types'
import { useUndo } from '@/lib/undo-stack'
import { useScope } from '@/lib/scope'
import { SortableRow } from '@/components/SubTaskPanel'
import { TaskCard, type TaskActions, type Zone } from './TaskCard'

type PlanUpdates = Parameters<typeof updatePlanItem>[1]
type TasksByItem = Record<string, PlanItemTask[]>
type TasksChange = (itemId: string, tasks: PlanItemTask[]) => void

const bySort = (a: PlanItem, b: PlanItem) =>
  a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)

// ─── 접을 수 있는 묶음 ────────────────────────────────────────
function Section({ title, count, tone = 'gray', defaultOpen = true, hint, children }: {
  title: string
  count: number
  tone?: 'gray' | 'red'
  defaultOpen?: boolean
  hint?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div>
      <button onClick={() => setOpen(v => !v)} className="flex items-center gap-1 w-full text-left py-1">
        {open ? <ChevronDown size={14} className="text-gray-400" /> : <ChevronRight size={14} className="text-gray-400" />}
        <span className={`text-xs font-semibold ${tone === 'red' ? 'text-red-600' : 'text-gray-600'}`}>{title}</span>
        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">{count}</span>
        {hint && <span className="text-[10px] text-gray-400 ml-1">{hint}</span>}
      </button>
      {open && <div className="space-y-2 mt-1">{children}</div>}
    </div>
  )
}

// ─── 드래그로 순서를 바꿀 수 있는 목록 ─────────────────────────
function SortableCards({ items, zone = 'before', today, now, actions, onReorder, tasksByItem, onTasksChange }: {
  items: PlanItem[]
  zone?: Zone
  today: string
  now: number
  actions: TaskActions
  onReorder: (ordered: PlanItem[]) => void
  tasksByItem: TasksByItem
  onTasksChange: TasksChange
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIdx = items.findIndex(i => i.id === active.id)
    const newIdx = items.findIndex(i => i.id === over.id)
    if (oldIdx < 0 || newIdx < 0) return
    onReorder(arrayMove(items, oldIdx, newIdx))
  }
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext items={items.map(i => i.id)} strategy={verticalListSortingStrategy}>
        {items.map(item => (
          <SortableRow key={item.id} id={item.id}>
            {(handle) => (
              <TaskCard
                item={item} zone={zone} today={today} now={now} actions={actions} dragHandle={handle}
                tasks={tasksByItem[item.id]} onTasksChange={tasks => onTasksChange(item.id, tasks)}
              />
            )}
          </SortableRow>
        ))}
      </SortableContext>
    </DndContext>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-center py-6 rounded-2xl border border-dashed border-gray-200 text-xs text-gray-400">
      {children}
    </div>
  )
}

// ─── 업무현황 보드 ────────────────────────────────────────────────
export function ControlBoard() {
  const [pool, setPool] = useState<PlanItem[]>([])
  // 접은 카드의 일정 미리보기용. 펼친 카드에서 고치면 onTasksChange 로 되돌아온다
  const [tasksByItem, setTasksByItem] = useState<TasksByItem>({})
  const [schemaReady, setSchemaReady] = useState(true)
  const [loading, setLoading] = useState(true)
  // 트리거 적용 전에도 방금 완료한 항목이 "후"에 남도록 세션 내에서 기억
  const [sessionDone, setSessionDone] = useState<Set<string>>(new Set())
  const [tab, setTab] = useState<Zone>('before')
  const [notice, setNotice] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [newTitle, setNewTitle] = useState('')
  const [addTarget, setAddTarget] = useState<'today' | 'memo'>('today')
  const [history, setHistory] = useState<PlanItem[] | null>(null)
  const [busy, setBusy] = useState(false)
  const { push: pushUndo } = useUndo()
  // 개인/업무 저장소. 토글을 바꾸면 보드 전체가 그 저장소의 항목으로 다시 채워진다
  const { scope, ready: scopeReady } = useScope()
  const scopeLabel = SCOPE_CONFIG[scope].label

  const today = useMemo(() => dayKey(new Date(now)), [now])

  // 저장소가 바뀌면 이전 저장소의 카드가 잠깐이라도 섞여 보이지 않도록 비우고 다시 불러온다
  useEffect(() => {
    setPool([])
    setTasksByItem({})
    setHistory(null)
    setLoading(true)
  }, [scope])

  const load = useCallback(async () => {
    if (!scopeReady) return
    try {
      const data = await fetchControlPool(today, scope)
      setPool(data.items)
      setSchemaReady(data.schemaReady)
      // 세부 내용은 미리보기에만 쓰이므로 실패해도 보드 자체는 보여준다
      try {
        const grouped = await getTasksForItems(data.items.map(i => i.id))
        setTasksByItem(Object.fromEntries(data.items.map(i => [i.id, grouped[i.id] ?? []])))
      } catch (err) {
        console.error('[control tasks]', err)
      }
    } catch (err) {
      console.error('[control load]', err)
      setNotice('불러오기에 실패했습니다. 잠시 후 다시 시도해주세요.')
    } finally {
      setLoading(false)
    }
  }, [today, scope, scopeReady])

  useEffect(() => { load() }, [load])

  // 안내 문구는 화면을 어디까지 내렸든 보이게 위에 띄우고, 잠시 뒤 자동으로 닫는다
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice])

  // 경과 시간 갱신 + 다른 기기에서 바꾼 내용 반영
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') { setNow(Date.now()); load() }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [load])

  // ─── 분류 ───────────────────────────────────────────────
  const groups = useMemo(() => {
    const todayStart = startOfToday().getTime()
    const g = {
      today: [] as PlanItem[], overdue: [] as PlanItem[], upcoming: [] as PlanItem[],
      memo: [] as PlanItem[], doing: [] as PlanItem[], done: [] as PlanItem[],
    }
    for (const item of pool) {
      if (item.status === 'in_progress') { g.doing.push(item); continue }
      if (item.status === 'completed') {
        const doneToday =
          sessionDone.has(item.id) ||
          (item.completed_at ? new Date(item.completed_at).getTime() >= todayStart
            : item.level === 'daily' && item.period_key === today)
        if (doneToday) g.done.push(item)
        continue
      }
      // 여러 날 일정은 기간 안에 있으면 오늘 일로 본다
      const spansToday = item.period_key < today && !!item.end_date && item.end_date >= today
      if (item.level === 'todo') g.memo.push(item)
      else if (item.period_key === today || spansToday) g.today.push(item)
      else if (item.period_key < today) g.overdue.push(item)
      else g.upcoming.push(item)
    }
    g.today.sort((a, b) =>
      (a.scheduled_time ?? '99').localeCompare(b.scheduled_time ?? '99') || bySort(a, b))
    g.memo.sort(bySort)
    g.overdue.sort((a, b) => b.period_key.localeCompare(a.period_key) || bySort(a, b))
    g.upcoming.sort((a, b) => a.period_key.localeCompare(b.period_key) || bySort(a, b))
    // 진행 중은 사용자가 드래그로 정한 순서(sort_order)를 우선하고, 같으면 먼저 시작한 것부터
    g.doing.sort((a, b) =>
      a.sort_order - b.sort_order ||
      (a.started_at ?? a.updated_at).localeCompare(b.started_at ?? b.updated_at))
    g.done.sort((a, b) => (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at))
    return g
  }, [pool, sessionDone, today])

  const beforeCount = groups.today.length + groups.overdue.length + groups.memo.length
  const remaining = groups.today.length + groups.doing.length
  const rate = groups.done.length + remaining === 0
    ? null
    : Math.round((groups.done.length / (groups.done.length + remaining)) * 100)

  // ─── 저장 헬퍼 ──────────────────────────────────────────
  const patch = useCallback(async (id: string, updates: PlanUpdates) => {
    try {
      const updated = await updatePlanItem(id, updates)
      // 다른 저장소(개인⇄업무)로 옮겨진 항목은 이 화면에서 빠진다
      setPool(prev => updated.scope && updated.scope !== scope
        ? prev.filter(i => i.id !== id)
        : prev.map(i => i.id === id ? updated : i))
      return updated
    } catch (err) {
      console.error('[control save]', err)
      setNotice('저장에 실패했습니다.')
      return null
    }
  }, [scope])

  const find = (id: string) => pool.find(i => i.id === id)

  const onTasksChange: TasksChange = useCallback((itemId, tasks) => {
    setTasksByItem(prev => ({ ...prev, [itemId]: tasks }))
  }, [])
  const cardProps = (item: PlanItem) => ({
    item, today, now, actions,
    tasks: tasksByItem[item.id],
    onTasksChange: (tasks: PlanItemTask[]) => onTasksChange(item.id, tasks),
  })

  const actions: TaskActions = {
    start: (id) => { patch(id, { status: 'in_progress' }) },
    complete: (id) => {
      setSessionDone(prev => new Set(prev).add(id))
      patch(id, { status: 'completed' })
    },
    hold: (id) => { patch(id, { status: 'on_hold' }) },
    reopen: (id) => {
      setSessionDone(prev => { const next = new Set(prev); next.delete(id); return next })
      setHistory(prev => prev ? prev.filter(i => i.id !== id) : prev)
      updatePlanItem(id, { status: 'pending' })
        .then(updated => setPool(prev => prev.some(i => i.id === id)
          ? prev.map(i => i.id === id ? updated : i)
          : [...prev, updated]))
        .catch(() => setNotice('저장에 실패했습니다.'))
    },
    schedule: (id, date) => {
      patch(id, date
        ? { level: 'daily', period_key: date }
        : { level: 'todo', period_key: TODO_PERIOD_KEY, scheduled_time: null })
    },
    setTime: (id, time) => { patch(id, { scheduled_time: time }) },
    rename: (id, title) => { patch(id, { title }) },
    saveNote: (id, note) => {
      if (!schemaReady) { setNotice('결과 메모는 DB 업데이트 후 사용할 수 있습니다.'); return }
      patch(id, { result_note: note || null })
    },
    moveScope: async (id) => {
      const item = find(id)
      if (!item) return
      const target = otherScope(item.scope ?? scope)
      const moved = await patch(id, { scope: target })
      if (!moved) return
      pushUndo({
        label: `"${item.title}" → ${SCOPE_CONFIG[target].label}`,
        restore: async () => {
          await updatePlanItem(id, { scope: item.scope ?? scope })
          await load()
        },
      })
    },
    remove: async (id) => {
      const item = find(id)
      if (!item) return
      let tasks: PlanItemTask[] = []
      try { tasks = await getTasksForItem(id) } catch { /* 체크리스트 없이 진행 */ }
      try {
        await deletePlanItem(id)
      } catch {
        setNotice('삭제에 실패했습니다.')
        return
      }
      setPool(prev => prev.filter(i => i.id !== id))
      pushUndo({
        label: `"${item.title}" 삭제됨`,
        restore: async () => {
          const restored = await createPlanItem({
            title: item.title, description: item.description, categories: item.categories,
            status: item.status, priority: item.priority, level: item.level,
            period_key: item.period_key, sort_order: item.sort_order,
            scheduled_time: item.scheduled_time ?? null,
            routine_task_id: item.routine_task_id ?? null,
            strategy_node_id: item.strategy_node_id ?? null,
            scope: item.scope ?? scope,
          })
          await Promise.all(tasks.map((t, idx) =>
            createTask(restored.id, t.title, idx, { due_date: t.due_date ?? null, due_time: t.due_time ?? null })))
          await load()
        },
      })
    },
  }

  const handleAdd = async () => {
    const title = newTitle.trim()
    if (!title) return
    setNewTitle('')
    const toToday = addTarget === 'today'
    const siblings = toToday ? groups.today : groups.memo
    try {
      const item = await createPlanItem({
        title,
        level: toToday ? 'daily' : 'todo',
        period_key: toToday ? today : TODO_PERIOD_KEY,
        description: null, categories: [], status: 'pending', priority: 'medium',
        sort_order: siblings.reduce((m, i) => Math.max(m, i.sort_order + 1), 0),
        scope,
      })
      setPool(prev => [...prev, item])
    } catch (err) {
      console.error('[control add]', err)
      setNewTitle(title)
      setNotice('추가에 실패했습니다.')
    }
  }

  const handleReorder = async (ordered: PlanItem[]) => {
    const order = new Map(ordered.map((item, idx) => [item.id, idx]))
    setPool(prev => prev.map(i => order.has(i.id) ? { ...i, sort_order: order.get(i.id)! } : i))
    try {
      await Promise.all(ordered.map((item, idx) => updatePlanItem(item.id, { sort_order: idx })))
    } catch {
      setNotice('순서 저장에 실패했습니다.')
      load()
    }
  }

  const sortableProps = { today, now, actions, onReorder: handleReorder, tasksByItem, onTasksChange }

  // ─── 마감 정리: 못 끝낸 일을 한 번에 넘긴다 ──────────────
  // 필수과업은 날짜에 묶인 반복 일정이라 넘기면 다음 날 것과 중복되므로 제외
  const leftovers = groups.today.filter(i => !i.routine_task_id)
  const routineLeft = groups.today.length - leftovers.length
  const overdueLeft = groups.overdue.filter(i => !i.routine_task_id)

  const carryOver = async (target: 'tomorrow' | 'memo', leftovers: PlanItem[]) => {
    if (leftovers.length === 0 || busy) return
    setBusy(true)
    const snapshots = leftovers.map(i => ({
      id: i.id, level: i.level, period_key: i.period_key, sort_order: i.sort_order,
      scheduled_time: i.scheduled_time ?? null,
    }))
    const tomorrow = addDays(today, 1)
    try {
      await Promise.all(leftovers.map((item, idx) => updatePlanItem(item.id, target === 'tomorrow'
        ? { level: 'daily', period_key: tomorrow, sort_order: 500 + idx }
        : { level: 'todo', period_key: TODO_PERIOD_KEY, sort_order: 500 + idx, scheduled_time: null })))
      pushUndo({
        label: `${leftovers.length}개를 ${target === 'tomorrow' ? '내일로' : '메모로'} 넘김`,
        restore: async () => {
          await Promise.all(snapshots.map(({ id, ...rest }) => updatePlanItem(id, rest)))
          await load()
        },
      })
    } catch (err) {
      console.error('[control carry]', err)
      setNotice('일부 항목을 넘기지 못했습니다.')
    } finally {
      await load()
      setBusy(false)
    }
  }

  const toggleHistory = async () => {
    if (history) { setHistory(null); return }
    try {
      setHistory(await fetchCompletedHistory(scope))
    } catch {
      setNotice('완료 기록을 불러오지 못했습니다.')
    }
  }

  // ─── 화면 ───────────────────────────────────────────────
  const tabs: { key: Zone; label: string; sub: string; count: number; icon: React.ReactNode; active: string }[] = [
    { key: 'before', label: '전', sub: '준비', count: beforeCount, icon: <ListTodo size={15} />, active: 'text-gray-900' },
    { key: 'doing', label: '중', sub: '실행', count: groups.doing.length, icon: <Zap size={15} />, active: 'text-blue-700' },
    { key: 'after', label: '후', sub: '마감', count: groups.done.length, icon: <CheckCircle2 size={15} />, active: 'text-green-700' },
  ]
  const colClass = (zone: Zone) => `${tab === zone ? 'block' : 'hidden'} lg:block min-w-0`
  const colHead = (zone: Zone) => {
    const t = tabs.find(x => x.key === zone)!
    return (
      <div className={`hidden lg:flex items-center gap-2 mb-3 ${t.active}`}>
        {t.icon}
        <h2 className="text-sm font-bold">{t.label} · {t.sub}</h2>
        <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">{t.count}</span>
      </div>
    )
  }

  if (loading) return <div className="text-center py-16 text-gray-400 text-sm">불러오는 중...</div>

  return (
    <div>
      {!schemaReady && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <span>DB 업데이트(db/2026-12-02_control_lifecycle.sql) 전이라 경과 시간·완료 시각·결과 메모가 동작하지 않습니다.</span>
        </div>
      )}
      {notice && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 shadow-lg">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <span className="flex-1">{notice}</span>
          <button onClick={() => setNotice(null)} className="text-red-400 hover:text-red-600"><X size={14} /></button>
        </div>
      )}

      {/* 모바일 탭 */}
      <div className="lg:hidden mb-3 flex items-center gap-1 bg-gray-100 rounded-xl p-1">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg text-xs font-semibold transition-all ${
              tab === t.key ? `bg-white shadow-sm ${t.active}` : 'text-gray-500'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-gray-200 text-gray-600">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="lg:grid lg:grid-cols-3 lg:gap-5 lg:items-start">
        {/* ── 전 ── */}
        <section className={colClass('before')}>
          {colHead('before')}
          <div className="bg-white rounded-2xl border border-gray-200 p-3 mb-3">
            <div className="flex gap-2">
              <input
                value={newTitle}
                onChange={e => setNewTitle(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleAdd() }}
                placeholder={addTarget === 'today' ? `오늘 ${scopeLabel} 할 일 입력 후 Enter...` : `${scopeLabel} 메모 입력 후 Enter...`}
                className="flex-1 min-w-0 text-sm border border-gray-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-300"
              />
              <button
                onClick={handleAdd}
                disabled={!newTitle.trim()}
                className="bg-gray-900 hover:bg-gray-700 text-white rounded-xl px-4 py-2 text-sm font-medium disabled:opacity-40"
              >추가</button>
            </div>
            <div className="flex items-center gap-1 mt-2">
              {(['today', 'memo'] as const).map(target => (
                <button
                  key={target}
                  onClick={() => setAddTarget(target)}
                  className={`text-[11px] font-medium px-2.5 py-1 rounded-lg transition-colors ${
                    addTarget === target ? 'bg-blue-50 text-blue-700' : 'text-gray-400 hover:text-gray-600'
                  }`}
                >{target === 'today' ? '오늘 일정으로' : '메모로 (날짜 없음)'}</button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <Section title="오늘" count={groups.today.length}>
              {groups.today.length === 0
                ? <Empty>오늘 예정된 {scopeLabel} 일이 없습니다</Empty>
                : <SortableCards items={groups.today} {...sortableProps} />}
            </Section>
            {/* 밀린 일·다가오는 일은 "전"에서 보이지 않는다. 밀린 일은 "후"의 마감 정리로만 처리 */}
            <Section title="메모" count={groups.memo.length} hint="날짜 없음">
              {groups.memo.length === 0
                ? <Empty>생각·아이디어를 메모로 모아두세요</Empty>
                : <SortableCards items={groups.memo} {...sortableProps} />}
            </Section>
          </div>
        </section>

        {/* ── 중 ── */}
        <section className={colClass('doing')}>
          {colHead('doing')}
          <p className="text-[11px] text-gray-400 mb-2">
            현재 {groups.doing.length}개 진행 중{groups.doing.length > 1 && ' · ⠿ 를 끌어 순서 변경'}
          </p>
          <div className="space-y-2">
            {groups.doing.length === 0 ? (
              <Empty>
                진행 중인 작업이 없습니다<br />
                &ldquo;전&rdquo;에서 ▶ 를 눌러 시작하세요
              </Empty>
            ) : (
              <SortableCards items={groups.doing} zone="doing" {...sortableProps} />
            )}
          </div>
        </section>

        {/* ── 후 ── */}
        <section className={colClass('after')}>
          {colHead('after')}
          <div className="bg-white rounded-2xl border border-gray-200 p-3 mb-3">
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-xs font-semibold text-gray-600">오늘 완료</span>
              <span className="text-xs text-gray-500">
                <b className="text-gray-900 text-sm">{groups.done.length}</b>
                {' / '}{groups.done.length + remaining}
                {rate !== null && <span className="ml-1.5 text-green-600 font-semibold">{rate}%</span>}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-gray-100 overflow-hidden">
              <div className="h-full bg-green-500 transition-all" style={{ width: `${rate ?? 0}%` }} />
            </div>
          </div>

          {(leftovers.length > 0 || routineLeft > 0 || overdueLeft.length > 0) && (
            <div className="bg-white rounded-2xl border border-gray-200 p-3 mb-3">
              <p className="text-xs font-semibold text-gray-600">마감 정리</p>
              <p className="text-[11px] text-gray-400 mt-0.5">
                오늘 시작하지 못한 일 {leftovers.length}개
                {routineLeft > 0 && ` (필수과업 ${routineLeft}개는 제외)`}
              </p>
              {leftovers.length > 0 && (
                <div className="flex gap-1.5 mt-2">
                  <button
                    onClick={() => carryOver('tomorrow', leftovers)}
                    disabled={busy}
                    className="flex-1 text-xs font-semibold py-2 rounded-lg bg-gray-900 text-white hover:bg-gray-700 disabled:opacity-40 flex items-center justify-center gap-1"
                  ><ArrowRight size={13} />모두 내일로</button>
                  <button
                    onClick={() => carryOver('memo', leftovers)}
                    disabled={busy}
                    className="flex-1 text-xs font-semibold py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-40 flex items-center justify-center gap-1"
                  ><StickyNote size={13} />모두 메모로</button>
                </div>
              )}
              {overdueLeft.length > 0 && (
                <button
                  onClick={() => carryOver('memo', overdueLeft)}
                  disabled={busy}
                  className="mt-2 w-full text-[11px] font-medium py-1.5 rounded-lg text-red-600 bg-red-50 hover:bg-red-100 disabled:opacity-40"
                >밀린 일 {overdueLeft.length}개를 메모로 정리</button>
              )}
            </div>
          )}

          <div className="space-y-2">
            {groups.done.length === 0
              ? <Empty>오늘 완료한 일이 여기에 모입니다</Empty>
              : groups.done.map(item => (
                <TaskCard key={item.id} zone="after" {...cardProps(item)} />
              ))}
          </div>

          <button
            onClick={toggleHistory}
            className="mt-4 flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-800"
          >
            <History size={13} />{history ? '지난 완료 기록 닫기' : '지난 완료 기록 보기'}
          </button>
          {history && (
            <div className="mt-2 bg-white rounded-2xl border border-gray-200 divide-y divide-gray-100">
              {history.length === 0 && <p className="text-xs text-gray-400 p-3">완료 기록이 없습니다</p>}
              {history.map(item => (
                <div key={item.id} className="flex items-start gap-2 px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-700 break-words">{item.title}</p>
                    {item.result_note && <p className="text-[11px] text-gray-400 mt-0.5 break-words">{item.result_note}</p>}
                  </div>
                  <span className="text-[10px] text-gray-400 flex-shrink-0 mt-0.5">
                    {(item.completed_at ?? (item.level === 'daily' ? item.period_key : item.updated_at)).slice(5, 10).replace('-', '/')}
                  </span>
                  <button
                    onClick={() => actions.reopen(item.id)}
                    className="text-[10px] text-gray-400 hover:text-blue-600 flex-shrink-0 mt-0.5"
                  >되돌리기</button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
