import { supabase } from './supabase'
import { TODO_PERIOD_KEY } from './types'
import type { PlanItem, PlanScope } from './types'

// "밀린 일"로 끌어오는 과거 범위 / "다가오는 일"로 보여주는 미래 범위
export const OVERDUE_WINDOW_DAYS = 14
export const UPCOMING_DAYS = 7

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + n))
}

export function startOfToday(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export interface ControlPool {
  items: PlanItem[]
  // false 면 db/2026-12-02_control_lifecycle.sql 이 아직 적용되지 않은 상태
  schemaReady: boolean
}

// 업무현황 페이지에 필요한 항목을 한 번에 모은다 (분류는 화면에서 수행)
// scope(개인/업무)가 다른 항목은 애초에 가져오지 않는다 → 두 저장소가 화면에서 섞이지 않음
export async function fetchControlPool(today: string, scope: PlanScope): Promise<ControlPool> {
  const scoped = () => supabase.from('plan_items').select('*').eq('scope', scope)
  const [range, memo, doing, doneToday] = await Promise.all([
    scoped().eq('level', 'daily')
      .gte('period_key', addDays(today, -OVERDUE_WINDOW_DAYS))
      .lte('period_key', addDays(today, UPCOMING_DAYS)),
    scoped()
      .eq('level', 'todo').eq('period_key', TODO_PERIOD_KEY)
      .is('strategy_node_id', null).neq('status', 'completed'),
    scoped()
      .in('level', ['daily', 'todo']).eq('status', 'in_progress'),
    scoped()
      .in('level', ['daily', 'todo']).eq('status', 'completed')
      .gte('completed_at', startOfToday().toISOString()),
  ])
  if (range.error) throw range.error
  if (memo.error) throw memo.error
  if (doing.error) throw doing.error

  const byId = new Map<string, PlanItem>()
  for (const list of [range.data, memo.data, doing.data, doneToday.data]) {
    for (const item of (list ?? []) as PlanItem[]) byId.set(item.id, item)
  }
  return { items: [...byId.values()], schemaReady: !doneToday.error }
}

// 지난 완료 기록 (최근순)
export async function fetchCompletedHistory(scope: PlanScope, limit = 50): Promise<PlanItem[]> {
  const { data, error } = await supabase.from('plan_items').select('*')
    .eq('scope', scope)
    .in('level', ['daily', 'todo']).eq('status', 'completed')
    .order('updated_at', { ascending: false }).limit(limit)
  if (error) throw error
  return data ?? []
}
