'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, RefreshCw, AlertTriangle, X, ChevronDown, ChevronRight } from 'lucide-react'
import {
  getRoutineTasks, createRoutineTask, updateRoutineTaskAndApplyToFuture, deleteRoutineTask,
  toggleRoutineTask, fetchRoutineItems, setRoutineItemDone,
} from '@/lib/routine-api'
import type { PlanItem, RoutineTask, RoutineCategory } from '@/lib/types'
import { addDays, toKey } from '@/lib/calendar-utils'
import { routinePhase, routineStats, sortByTaskOrder, weekFromMonday } from '@/lib/routine-utils'
import { RoutineTaskCard } from '@/components/routine/RoutineTaskCard'
import { RoutineTaskForm, type RoutineFormData } from '@/components/routine/RoutineTaskForm'
import { RoutineToday } from '@/components/routine/RoutineToday'
import { RoutineWeek } from '@/components/routine/RoutineWeek'

type CategoryTab = '전체' | RoutineCategory
const CATEGORY_TABS: CategoryTab[] = ['전체', '개인', '업무']
const STAT_DAYS = 28      // 달성률을 보는 기간
const MISSED_DAYS = 7     // "놓친 과업"으로 보여주는 기간

function RuleGroup({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  if (count === 0) return null
  return (
    <div>
      <p className="px-3 pt-2.5 pb-1 text-[11px] font-semibold text-gray-400">{title} <span className="font-normal">{count}</span></p>
      <div className="divide-y divide-gray-50">{children}</div>
    </div>
  )
}

// 필수과업 — 위에서부터: 오늘 체크 → 이번 주 표 → 반복 규칙
export default function RoutinePage() {
  const [now, setNow] = useState(() => Date.now())
  const today = useMemo(() => toKey(new Date(now)), [now])
  const [tasks, setTasks] = useState<RoutineTask[]>([])
  const [items, setItems] = useState<PlanItem[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [categoryTab, setCategoryTab] = useState<CategoryTab>('전체')
  const [weekAnchor, setWeekAnchor] = useState<string | null>(null)   // null = 이번 주
  const [showOff, setShowOff] = useState(false)
  const [showHelp, setShowHelp] = useState(false)

  const days = useMemo(() => weekFromMonday(weekAnchor ?? today), [weekAnchor, today])
  const statFrom = useMemo(() => addDays(today, -(STAT_DAYS - 1)), [today])
  const rangeFrom = days[0] < statFrom ? days[0] : statFrom
  const rangeTo = days[6] > today ? days[6] : today

  const load = useCallback(async () => {
    try {
      const [taskList, itemList] = await Promise.all([getRoutineTasks(), fetchRoutineItems(rangeFrom, rangeTo)])
      setTasks(taskList)
      setItems(itemList)
    } catch (err) {
      console.error('[routine load]', err)
      setNotice('불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setLoading(false)
    }
  }, [rangeFrom, rangeTo])

  useEffect(() => { load() }, [load])

  // 날짜가 바뀌거나 다른 기기에서 체크한 내용 반영
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') { setNow(Date.now()); load() }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [load])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(timer)
  }, [notice])

  // ─── 회차 체크 ──────────────────────────────────────────
  const toggleItem = async (item: PlanItem) => {
    const done = item.status !== 'completed'
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, status: done ? 'completed' : 'pending' } : i))
    try {
      const saved = await setRoutineItemDone(item.id, done)
      setItems(prev => prev.map(i => i.id === item.id ? saved : i))
    } catch (err) {
      console.error('[routine check]', err)
      setItems(prev => prev.map(i => i.id === item.id ? item : i))
      setNotice('저장하지 못했습니다.')
    }
  }

  // ─── 규칙 추가·수정·켜기·삭제 (회차가 다시 만들어지므로 끝나면 새로 불러온다) ───
  const guarded = async (fn: () => Promise<void>, failText: string) => {
    try { await fn() } catch (err) {
      console.error('[routine rule]', err)
      setNotice(failText)
      throw err
    } finally { await load() }
  }
  const handleAdd = (data: RoutineFormData) => guarded(async () => {
    // 추가하면 바로 켠다 — 저장하고 스위치를 또 켜야 하던 번거로움 제거
    const task = await createRoutineTask({ ...data, end_date: data.end_date || null, is_active: false, sort_order: tasks.length })
    await toggleRoutineTask(task.id, true)
  }, '추가하지 못했습니다.')
  const handleUpdate = (id: string, data: RoutineFormData) => guarded(async () => {
    await updateRoutineTaskAndApplyToFuture(id, { ...data, end_date: data.end_date || null })
  }, '수정하지 못했습니다.')
  const handleToggle = (id: string, isActive: boolean) => guarded(async () => {
    await toggleRoutineTask(id, isActive)
  }, '바꾸지 못했습니다.').catch(() => {})
  const handleDelete = (id: string) => guarded(async () => {
    await deleteRoutineTask(id)
  }, '삭제하지 못했습니다.').catch(() => {})

  // ─── 화면용 계산 ────────────────────────────────────────
  const taskById = useMemo(() => new Map(tasks.map(t => [t.id, t])), [tasks])
  const inCategory = useCallback((taskId: string | null | undefined) =>
    categoryTab === '전체' || taskById.get(taskId ?? '')?.category === categoryTab, [categoryTab, taskById])

  const shownItems = useMemo(() => sortByTaskOrder(items.filter(i => inCategory(i.routine_task_id)), tasks), [items, tasks, inCategory])
  const todayItems = shownItems.filter(i => i.period_key === today)
  const missedFrom = addDays(today, -MISSED_DAYS)
  const missedItems = shownItems
    .filter(i => i.period_key < today && i.period_key >= missedFrom && i.status !== 'completed')
    .reverse()
  const stats = useMemo(() => routineStats(items, statFrom, today), [items, statFrom, today])

  const shownTasks = tasks.filter(t => categoryTab === '전체' || t.category === categoryTab)
  const onTasks = shownTasks.filter(t => routinePhase(t, today) === 'on')
  const weekly = onTasks.filter(t => t.schedule_type === 'weekly')
  const monthly = onTasks.filter(t => t.schedule_type === 'monthly')
  const offTasks = shownTasks.filter(t => routinePhase(t, today) !== 'on')
  const endedCount = offTasks.filter(t => routinePhase(t, today) === 'ended').length

  const card = (task: RoutineTask) => (
    <RoutineTaskCard
      key={task.id} task={task} today={today} stat={stats.get(task.id)}
      onToggle={handleToggle} onUpdate={handleUpdate} onDelete={handleDelete}
    />
  )

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center gap-2 mb-3">
        <h1 className="text-xl font-bold text-gray-900">필수과업</h1>
        <div className="flex items-center bg-gray-100 rounded-lg p-0.5 ml-1">
          {CATEGORY_TABS.map(tab => (
            <button
              key={tab}
              onClick={() => setCategoryTab(tab)}
              className={`text-xs font-medium px-2.5 py-1 rounded-md transition-all ${
                categoryTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >{tab}</button>
          ))}
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="ml-auto flex items-center gap-1 text-xs font-semibold text-white bg-orange-500 hover:bg-orange-600 rounded-lg px-3 py-2"
        ><Plus size={14} />추가</button>
      </div>

      {notice && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700 shadow-lg">
          <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
          <span className="flex-1">{notice}</span>
          <button onClick={() => setNotice(null)} className="text-red-400 hover:text-red-600"><X size={14} /></button>
        </div>
      )}

      {loading ? (
        <div className="text-center py-16 text-gray-400 text-sm">불러오는 중...</div>
      ) : tasks.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-gray-200">
          <RefreshCw size={20} className="mx-auto mb-3 text-gray-300" />
          <p className="text-sm text-gray-600 font-medium">등록된 필수과업이 없습니다</p>
          <p className="text-xs text-gray-400 mt-1 mb-4">매주·매월 반복하는 일을 등록하면 날짜마다 자동으로 잡힙니다</p>
          <button onClick={() => setAddOpen(true)} className="bg-orange-500 text-white rounded-lg px-4 py-2 text-sm font-medium hover:bg-orange-600">
            첫 필수과업 추가
          </button>
        </div>
      ) : (
        <div className="lg:grid lg:grid-cols-2 lg:gap-4 lg:items-start space-y-3 lg:space-y-0">
          <div className="space-y-3">
            <RoutineToday
              todayItems={todayItems} missedItems={missedItems} missedDays={MISSED_DAYS}
              taskById={taskById} onToggle={toggleItem}
            />
            <RoutineWeek
              days={days} today={today} tasks={shownTasks} items={shownItems}
              isThisWeek={weekAnchor === null || days.includes(today)}
              onStep={dir => setWeekAnchor(addDays(days[0], 7 * dir))}
              onThisWeek={() => setWeekAnchor(null)}
              onToggle={toggleItem}
            />
          </div>

          <section className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
            <div className="flex items-baseline gap-2 px-3 pt-3">
              <h2 className="text-sm font-bold text-gray-900">반복 규칙</h2>
              <span className="text-[11px] text-gray-400">켜짐 {onTasks.length}개 · 오른쪽 숫자는 최근 4주 달성률</span>
            </div>
            {onTasks.length === 0 && <p className="px-3 py-3 text-xs text-gray-400">켜져 있는 필수과업이 없습니다</p>}
            <RuleGroup title="요일마다" count={weekly.length}>{weekly.map(card)}</RuleGroup>
            <RuleGroup title="매월 날짜" count={monthly.length}>{monthly.map(card)}</RuleGroup>

            {offTasks.length > 0 && (
              <div className="border-t border-gray-100 mt-1">
                <button onClick={() => setShowOff(v => !v)} className="w-full flex items-center gap-1 px-3 py-2 text-left text-[11px] font-semibold text-gray-500 hover:bg-gray-50">
                  {showOff ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  꺼짐·종료 {offTasks.length}개
                  {endedCount > 0 && <span className="font-medium text-red-500 ml-1">종료일 지남 {endedCount}개</span>}
                </button>
                {showOff && <div className="divide-y divide-gray-50 border-t border-gray-50">{offTasks.map(card)}</div>}
              </div>
            )}

            <div className="border-t border-gray-100">
              <button onClick={() => setShowHelp(v => !v)} className="w-full flex items-center gap-1 px-3 py-2 text-left text-[11px] text-gray-400 hover:bg-gray-50">
                {showHelp ? <ChevronDown size={13} /> : <ChevronRight size={13} />}사용 방법
              </button>
              {showHelp && (
                <ul className="px-3 pb-3 space-y-1 text-[11px] text-gray-500 leading-relaxed">
                  <li><b className="text-gray-700">추가</b> — 저장하면 바로 켜지고, 오늘부터 종료일까지 해당 요일·날짜에 회차가 만들어집니다.</li>
                  <li><b className="text-gray-700">끄기</b> — 오늘 이후 미완료 회차가 지워집니다. 지난 기록과 완료한 회차는 남습니다.</li>
                  <li><b className="text-gray-700">수정</b> — 오늘 이후 미완료 회차가 새 설정으로 다시 만들어집니다.</li>
                  <li><b className="text-gray-700">확인</b> — 체크는 이 화면에서 하고, 캘린더에서는 주황색으로 함께 보입니다. 업무현황에는 나오지 않습니다.</li>
                </ul>
              )}
            </div>
          </section>
        </div>
      )}

      {addOpen && <RoutineTaskForm open onOpenChange={setAddOpen} onSubmit={handleAdd} mode="add" />}
    </div>
  )
}
