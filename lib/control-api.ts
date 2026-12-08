import { supabase } from './supabase'
import { TODO_PERIOD_KEY } from './types'
import type { PlanItem, PlanScope } from './types'

// 날짜가 이보다 오래 지난 미완료 업무는 "오래 지난 일정" 묶음으로 접어 둔다
export const STALE_DAYS = 14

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
//   2026-12-08: 날짜로 거르지 않는다 — 날짜가 있든 없든 미완료 업무는 전부 가져온다.
//   필수과업(routine_task_id 있음)은 필수과업 탭에서만 다루므로 여기서는 뺀다.
//   2026-12-09: scope(개인/업무)가 다른 항목은 애초에 가져오지 않는다 → 두 저장소가 화면에서 섞이지 않음
export async function fetchControlPool(scope: PlanScope): Promise<ControlPool> {
  const scoped = () => supabase.from('plan_items').select('*').eq('scope', scope)
  const [dated, memo, doing, doneToday] = await Promise.all([
    scoped().eq('level', 'daily')
      .is('routine_task_id', null).neq('status', 'completed').limit(1000),
    scoped()
      .eq('level', 'todo').eq('period_key', TODO_PERIOD_KEY)
      .is('strategy_node_id', null).neq('status', 'completed').limit(1000),
    scoped()
      .in('level', ['daily', 'todo']).eq('status', 'in_progress').is('routine_task_id', null),
    scoped()
      .in('level', ['daily', 'todo']).eq('status', 'completed').is('routine_task_id', null)
      .gte('completed_at', startOfToday().toISOString()),
  ])
  if (dated.error) throw dated.error
  if (memo.error) throw memo.error
  if (doing.error) throw doing.error

  const byId = new Map<string, PlanItem>()
  for (const list of [dated.data, memo.data, doing.data, doneToday.data]) {
    for (const item of (list ?? []) as PlanItem[]) byId.set(item.id, item)
  }
  return { items: [...byId.values()], schemaReady: !doneToday.error }
}

// 지난 완료 기록 (최근순)
export async function fetchCompletedHistory(scope: PlanScope, limit = 50): Promise<PlanItem[]> {
  const { data, error } = await supabase.from('plan_items').select('*')
    .eq('scope', scope)
    .in('level', ['daily', 'todo']).eq('status', 'completed').is('routine_task_id', null)
    .order('updated_at', { ascending: false }).limit(limit)
  if (error) throw error
  return data ?? []
}
