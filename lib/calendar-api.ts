import { supabase } from './supabase'
import type { PlanItem, PlanScope } from './types'

export interface CalendarRange {
  items: PlanItem[]
  // false 면 db/2026-12-02_calendar_range.sql 이 아직 적용되지 않은 상태 (여러 날 일정·종료 시간 불가)
  schemaReady: boolean
}

// from~to 에 걸치는 모든 일정 (여러 날 일정은 범위 밖에서 시작했어도 포함)
// scope(개인/업무)가 다른 일정은 가져오지 않는다
export async function fetchCalendarRange(from: string, to: string, scope: PlanScope): Promise<CalendarRange> {
  const ranged = await supabase.from('plan_items').select('*')
    .eq('scope', scope)
    .eq('level', 'daily')
    .lte('period_key', to)
    .or(`period_key.gte.${from},end_date.gte.${from}`)
    .order('period_key').order('sort_order')
  if (!ranged.error) return { items: ranged.data ?? [], schemaReady: true }

  // end_date 컬럼이 없을 때: 시작일 기준으로만 조회
  const basic = await supabase.from('plan_items').select('*')
    .eq('scope', scope)
    .eq('level', 'daily')
    .gte('period_key', from).lte('period_key', to)
    .order('period_key').order('sort_order')
  if (basic.error) throw basic.error
  return { items: basic.data ?? [], schemaReady: false }
}

export async function searchCalendarItems(query: string, scope: PlanScope, limit = 40): Promise<PlanItem[]> {
  const q = query.trim().replace(/[%_,()]/g, ' ').trim()
  if (!q) return []
  const { data, error } = await supabase.from('plan_items').select('*')
    .eq('scope', scope)
    .eq('level', 'daily')
    .ilike('title', `%${q}%`)
    .order('period_key', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data ?? []
}
