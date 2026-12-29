import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { PlanItem, PlanItemTask, PlanScope } from './types'
import { hm, type CalendarItem } from './calendar-utils'
import { parseTaskSchedule } from './task-schedule'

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

// 업무현황의 세부 내용 중 from~to 에 날짜가 걸린 것을 캘린더 일정 모양으로 돌려준다.
//   · 저장된 날짜(due_date)가 있으면 그것을, 없으면 업무현황과 같은 방식으로 글에서 읽은 날짜를 쓴다.
//   · 완료한 업무에 딸린 세부 내용은 날짜를 직접 저장해 둔 것만 보여준다 (글에서 읽은 것은 계속 남아 지저분해짐).
//   · scope 를 주면 그 저장소(개인/업무)에 속한 업무의 세부 내용만 돌려준다.
//   · client: 서버(캘린더 피드)에서는 supabaseServer() 를 넘긴다. 브라우저는 기본값(서버 통로 경유)을 쓴다.
export async function fetchCalendarSubTasks(from: string, to: string, today: string, scope?: PlanScope, client: SupabaseClient = supabase): Promise<CalendarItem[]> {
  const [stored, loose] = await Promise.all([
    client.from('plan_item_tasks').select('*').gte('due_date', from).lte('due_date', to).limit(2000),
    client.from('plan_item_tasks').select('*').is('due_date', null).eq('is_completed', false).limit(5000),
  ])
  // due_date 컬럼이 없는 DB(db/2026-12-03_task_due.sql 미적용)에서는 세부일정 없이 진행
  if (stored.error || loose.error) return []

  const found: { task: PlanItemTask; date: string; time: string | null; parsed: boolean }[] = [
    ...((stored.data ?? []) as PlanItemTask[]).map(task => ({ task, date: task.due_date!, time: hm(task.due_time), parsed: false })),
    ...((loose.data ?? []) as PlanItemTask[]).flatMap(task => {
      const s = parseTaskSchedule(task.title, today)
      return s && s.date >= from && s.date <= to ? [{ task, date: s.date, time: s.time, parsed: true }] : []
    }),
  ]
  if (found.length === 0) return []

  const parentIds = [...new Set(found.map(f => f.task.plan_item_id))]
  const parents = new Map<string, PlanItem>()
  for (let i = 0; i < parentIds.length; i += 80) {
    const { data, error } = await client.from('plan_items').select('*').in('id', parentIds.slice(i, i + 80))
    if (error) throw error
    for (const p of (data ?? []) as PlanItem[]) parents.set(p.id, p)
  }

  return found.flatMap(({ task, date, time, parsed }) => {
    const parent = parents.get(task.plan_item_id)
    if (!parent) return []
    if (scope && (parent.scope ?? scope) !== scope) return []
    if (parsed && parent.status === 'completed') return []
    const item: CalendarItem = {
      id: `task:${task.id}`,
      level: 'daily',
      period_key: date,
      title: task.title,
      description: null,
      categories: parent.categories ?? [],
      status: task.is_completed ? 'completed' : 'pending',
      priority: 'medium',
      sort_order: 1000 + task.sort_order,
      parent_plan_item_id: null,
      section_id: null,
      routine_task_id: parent.routine_task_id ?? null,
      scheduled_time: time,
      end_date: null,
      end_time: null,
      created_at: task.created_at,
      updated_at: task.created_at,
      subTask: { task, parentId: parent.id, parentTitle: parent.title },
    }
    return [item]
  })
}
