'use client'

import { useState, useEffect, useMemo } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  getRoutineTasks,
  createRoutineTask,
  updateRoutineTaskAndApplyToFuture,
  deleteRoutineTask,
  toggleRoutineTask,
} from '@/lib/routine-api'
import type { RoutineTask, RoutineCategory } from '@/lib/types'
import { WEEKDAY_LABELS, SCOPE_CONFIG, scopeToRoutineCategory } from '@/lib/types'
import { useScope } from '@/lib/scope'
import { ScopeToggle } from '@/components/ScopeToggle'
import { RoutineTaskCard } from '@/components/routine/RoutineTaskCard'
import { RoutineTaskForm } from '@/components/routine/RoutineTaskForm'

type ScheduleFilter = 'all' | 'weekly' | 'monthly'

const WEEKDAY_SORT_ORDER = [1, 2, 3, 4, 5, 6, 0]

function getSortKey(task: RoutineTask): number {
  if (task.schedule_type === 'weekly') {
    const min = task.weekly_days.reduce((acc, d) => {
      const idx = WEEKDAY_SORT_ORDER.indexOf(d)
      return idx < acc ? idx : acc
    }, 99)
    return min
  }
  return Math.min(...task.monthly_dates)
}

const SCHEDULE_FILTERS: { value: ScheduleFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'weekly', label: '주간' },
  { value: 'monthly', label: '월간' },
]

export default function RoutinePage() {
  const [tasks, setTasks] = useState<RoutineTask[]>([])
  const [loading, setLoading] = useState(true)
  const [addOpen, setAddOpen] = useState(false)
  const [scheduleFilter, setScheduleFilter] = useState<ScheduleFilter>('all')
  const [loadError, setLoadError] = useState<string | null>(null)
  // 개인/업무 저장소. 과업의 카테고리가 곧 저장소라서 토글에 맞는 과업만 불러온다
  const { scope, ready: scopeReady } = useScope()
  const scopeCategory = scopeToRoutineCategory(scope)
  const scopeLabel = SCOPE_CONFIG[scope].label

  useEffect(() => {
    if (!scopeReady) return
    let cancelled = false
    setLoading(true)
    setTasks([])
    setLoadError(null)
    getRoutineTasks(scope)
      .then(list => { if (!cancelled) setTasks(list) })
      .catch(err => {
        console.error('[routine load]', err)
        if (!cancelled) setLoadError('필수과업을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.')
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [scope, scopeReady])

  const handleAdd = async (data: {
    title: string
    category: RoutineCategory
    schedule_type: 'weekly' | 'monthly'
    weekly_days: number[]
    monthly_dates: number[]
    color: string
    end_date: string
  }) => {
    const task = await createRoutineTask({
      ...data,
      end_date: data.end_date || null,
      is_active: false,
      sort_order: tasks.length,
    })
    // 폼에서 다른 카테고리를 골랐다면 그쪽 저장소에만 보인다
    if (task.category === scopeCategory) setTasks(prev => [...prev, task])
  }

  const handleUpdate = async (id: string, data: {
    title: string
    category: RoutineCategory
    schedule_type: 'weekly' | 'monthly'
    weekly_days: number[]
    monthly_dates: number[]
    color: string
    end_date: string
  }) => {
    const updated = await updateRoutineTaskAndApplyToFuture(id, {
      ...data,
      end_date: data.end_date || null,
    })
    // 카테고리를 바꾸면 개인⇄업무 저장소가 바뀌므로 현재 목록에서 빠진다
    setTasks(prev => updated.category === scopeCategory
      ? prev.map(t => t.id === id ? updated : t)
      : prev.filter(t => t.id !== id))
  }

  const handleToggle = async (id: string, isActive: boolean) => {
    const updated = await toggleRoutineTask(id, isActive)
    setTasks(prev => prev.map(t => t.id === id ? updated : t))
  }

  const handleDelete = async (id: string) => {
    await deleteRoutineTask(id)
    setTasks(prev => prev.filter(t => t.id !== id))
  }

  const filteredTasks = useMemo(() => {
    if (scheduleFilter === 'all') return tasks
    return tasks
      .filter(t => t.schedule_type === scheduleFilter)
      .sort((a, b) => getSortKey(a) - getSortKey(b))
  }, [tasks, scheduleFilter])

  const activeCount = tasks.filter(t => t.is_active).length
  const filteredActiveCount = filteredTasks.filter(t => t.is_active).length
  const activeTasks = filteredTasks.filter(t => t.is_active)
  const inactiveTasks = filteredTasks.filter(t => !t.is_active)

  return (
    <div className="max-w-2xl mx-auto">
      {/* 헤더 */}
      <div className="mb-5">
        <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-gray-900">필수과업</h1>
            <p className="text-sm text-gray-500 mt-0.5">종료일까지 설정한 요일/날짜에 자동으로 일정이 생성됩니다</p>
          </div>
          <div className="flex items-center gap-2 ml-auto">
            <ScopeToggle />
            <button
              onClick={() => setAddOpen(true)}
              className="flex items-center gap-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl px-4 py-2 text-sm font-medium transition-colors"
            >
              <span className="text-base leading-none">+</span>
              추가
            </button>
          </div>
        </div>

        {activeCount > 0 && (
          <div className="bg-orange-50 border border-orange-100 rounded-xl px-4 py-2.5 flex items-center gap-2 mb-3">
            <span className="w-2 h-2 bg-orange-500 rounded-full flex-shrink-0 animate-pulse" />
            <p className="text-sm text-orange-700 font-medium">
              {scopeLabel} 과업 {activeCount}개가 활성화되어 종료일까지 일정을 자동 생성 중
            </p>
          </div>
        )}

        {loadError && (
          <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-2.5 text-sm text-red-700 mb-3">{loadError}</div>
        )}

        {/* 주기 필터 */}
        <div className="flex gap-2 mt-2">
          {SCHEDULE_FILTERS.map(f => (
            <button
              key={f.value}
              onClick={() => setScheduleFilter(f.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                scheduleFilter === f.value
                  ? 'bg-gray-800 text-white border-gray-800'
                  : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* 과업 목록 */}
      {loading ? (
        <div className="text-center py-12 text-gray-400">불러오는 중...</div>
      ) : filteredTasks.length === 0 ? (
        <div className="text-center py-14 bg-white rounded-2xl border border-dashed border-gray-200">
          <div className="flex justify-center mb-3"><RefreshCw size={20} /></div>
          {tasks.length === 0 ? (
            <>
              <p className="text-gray-600 font-medium">등록된 {scopeLabel} 필수과업이 없습니다</p>
              <p className="text-sm text-gray-400 mt-1 mb-4">반복할 업무와 종료일을 설정해보세요</p>
              <button
                onClick={() => setAddOpen(true)}
                className="bg-orange-500 text-white rounded-xl px-5 py-2 text-sm font-medium hover:bg-orange-600 transition-colors"
              >
                첫 번째 필수과업 추가
              </button>
            </>
          ) : (
            <p className="text-gray-500 font-medium">해당 조건의 과업이 없습니다</p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {activeTasks.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-gray-400 px-1">활성화됨 ({filteredActiveCount})</p>
              {activeTasks.map(task => (
                <RoutineTaskCard
                  key={task.id}
                  task={task}
                  onToggle={handleToggle}
                  onUpdate={handleUpdate}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
          {inactiveTasks.length > 0 && (
            <div className="space-y-2">
              {activeTasks.length > 0 && (
                <p className="text-xs font-semibold text-gray-400 px-1 mt-2">비활성화됨</p>
              )}
              {inactiveTasks.map(task => (
                <RoutineTaskCard
                  key={task.id}
                  task={task}
                  onToggle={handleToggle}
                  onUpdate={handleUpdate}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* 사용 방법 안내 */}
      {tasks.length > 0 && (
        <div className="mt-6 bg-gray-50 rounded-2xl p-4 border border-gray-100">
          <p className="text-xs font-semibold text-gray-600 mb-2">사용 방법</p>
          <ul className="space-y-2 text-xs text-gray-500">
            <li className="flex items-start gap-1.5">
              <span className="text-orange-500 font-bold flex-shrink-0 mt-0.5">생성</span>
              <span>과업 이름, 반복 요일/날짜, <strong>종료일</strong>을 설정 후 저장합니다</span>
            </li>
            <li className="flex items-start gap-1.5">
              <span className="text-orange-500 font-bold flex-shrink-0 mt-0.5">켜기</span>
              <span>스위치를 켜면 오늘부터 종료일까지 해당 요일/날짜에 일정이 한꺼번에 생성됩니다</span>
            </li>
            <li className="flex items-start gap-1.5">
              <span className="text-gray-400 font-bold flex-shrink-0 mt-0.5">끄기</span>
              <span>오늘 이후 미완료 일정이 삭제됩니다. 과거 기록과 완료된 일정은 보존됩니다</span>
            </li>
            <li className="flex items-start gap-1.5">
              <span className="text-blue-500 font-bold flex-shrink-0 mt-0.5">수정</span>
              <span>제목·주기·종료일을 수정하면 오늘 이후 미완료 일정이 새 설정으로 자동 반영됩니다. 과거 이력은 그대로 유지됩니다</span>
            </li>
            <li className="flex items-start gap-1.5">
              <span className="text-red-400 font-bold flex-shrink-0 mt-0.5">삭제</span>
              <span>오늘 이후 미완료 일정만 삭제됩니다. 과거 완료 이력은 보존됩니다</span>
            </li>
            <li className="flex items-start gap-1.5">
              <span className="text-green-500 font-bold flex-shrink-0 mt-0.5">확인</span>
              <span>일일 계획 탭에서 주황색 테두리로 필수과업 일정을 확인할 수 있습니다</span>
            </li>
          </ul>
        </div>
      )}

      {/* key=scope: 저장소를 바꾸면 폼이 새로 만들어져 기본 카테고리가 따라간다 */}
      <RoutineTaskForm
        key={scope}
        open={addOpen}
        onOpenChange={setAddOpen}
        defaultCategory={scopeCategory}
        onSubmit={handleAdd}
      />
    </div>
  )
}
