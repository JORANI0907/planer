// 필수과업 화면용 계산 (순수 함수)
import { addDays, parseKey } from './calendar-utils'
import { WEEKDAY_LABELS } from './types'
import type { PlanItem, RoutineTask } from './types'

// 월요일부터 보여준다
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

/** 그 날짜가 속한 주의 7일 (월요일 시작) */
export function weekFromMonday(key: string): string[] {
  const start = addDays(key, -((parseKey(key).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function shortDate(key: string): string {
  const [, m, d] = key.split('-').map(Number)
  return `${m}/${d}`
}

/** "매주 월·수·금" / "매일" / "평일" / "매월 15일" */
export function scheduleLabel(task: Pick<RoutineTask, 'schedule_type' | 'weekly_days' | 'monthly_dates'>): string {
  if (task.schedule_type === 'monthly') {
    const dates = [...(task.monthly_dates ?? [])].sort((a, b) => a - b)
    return dates.length > 0 ? `매월 ${dates.join('·')}일` : '날짜 미정'
  }
  const days = WEEKDAY_ORDER.filter(d => (task.weekly_days ?? []).includes(d))
  if (days.length === 0) return '요일 미정'
  if (days.length === 7) return '매일'
  if (days.length === 5 && !days.includes(0) && !days.includes(6)) return '평일'
  if (days.length === 2 && days.includes(0) && days.includes(6)) return '주말'
  return `매주 ${days.map(d => WEEKDAY_LABELS[d]).join('·')}`
}

export type RoutinePhase = 'on' | 'off' | 'ended'

/** 켜짐 / 꺼짐 / 종료일 지남 */
export function routinePhase(task: Pick<RoutineTask, 'is_active' | 'end_date'>, today: string): RoutinePhase {
  if (task.end_date && task.end_date < today) return 'ended'
  return task.is_active ? 'on' : 'off'
}

/** 종료일까지 남은 날 표시. 넉넉하면 날짜만 */
export function endLabel(endDate: string | null, today: string): string {
  if (!endDate) return '종료일 없음'
  const left = Math.round((parseKey(endDate).getTime() - parseKey(today).getTime()) / 86400000)
  if (left < 0) return `${shortDate(endDate)} 종료됨`
  if (left === 0) return '오늘 마지막'
  if (left <= 14) return `~${shortDate(endDate)} · D-${left}`
  const [y] = endDate.split('-')
  return `~${y.slice(2)}.${shortDate(endDate).replace('/', '.')}`
}

export interface RoutineStat { done: number; total: number; rate: number | null }

/** 과업별 달성률 — from~today 사이에 잡혀 있던 회차 중 완료한 비율 */
export function routineStats(items: PlanItem[], from: string, today: string): Map<string, RoutineStat> {
  const map = new Map<string, RoutineStat>()
  for (const item of items) {
    if (!item.routine_task_id || item.period_key < from || item.period_key > today) continue
    const s = map.get(item.routine_task_id) ?? { done: 0, total: 0, rate: null }
    s.total += 1
    if (item.status === 'completed') s.done += 1
    map.set(item.routine_task_id, s)
  }
  for (const s of map.values()) s.rate = s.total > 0 ? Math.round((s.done / s.total) * 100) : null
  return map
}

/** 과업 순서(목록 순서)대로 회차 정렬 */
export function sortByTaskOrder(items: PlanItem[], tasks: RoutineTask[]): PlanItem[] {
  const rank = new Map(tasks.map((t, i) => [t.id, i]))
  return [...items].sort((a, b) =>
    a.period_key.localeCompare(b.period_key) ||
    (rank.get(a.routine_task_id ?? '') ?? 999) - (rank.get(b.routine_task_id ?? '') ?? 999))
}
