export type PlanLevel = 'annual' | 'quarterly' | 'monthly' | 'weekly' | 'daily' | 'todo'

// TO-DO 항목은 날짜 없이 저장 — level='todo' + period_key=TODO_PERIOD_KEY 로 고정
export const TODO_PERIOD_KEY = 'todo'
export type PlanStatus = 'pending' | 'in_progress' | 'completed' | 'on_hold'
export type PlanPriority = 'high' | 'medium' | 'low'
export type AgeGroup = '30대' | '40대' | '50대' | '60대' | '기타'
export type GoalProgress = '1.진행 중' | '2.아이디어' | '3.완료'
export type GoalType = '가족목표' | '개인목표' | '사업목표'

export const CATEGORIES = [
  { value: '사업', label: '💼 사업', color: 'bg-blue-100 text-blue-800' },
  { value: '건강운동', label: '🏃 건강/운동', color: 'bg-green-100 text-green-800' },
  { value: '독서자기계발', label: '📚 독서/자기계발', color: 'bg-purple-100 text-purple-800' },
  { value: '투자경매', label: '🏠 투자/경매', color: 'bg-yellow-100 text-yellow-800' },
  { value: '개인가족', label: '❤️ 개인/가족', color: 'bg-pink-100 text-pink-800' },
] as const

export const STATUS_CONFIG = {
  pending: { label: '미시작', color: 'bg-gray-100 text-gray-600' },
  in_progress: { label: '진행중', color: 'bg-blue-100 text-blue-700' },
  completed: { label: '완료', color: 'bg-green-100 text-green-700' },
  on_hold: { label: '보류', color: 'bg-orange-100 text-orange-700' },
} as const

export const PRIORITY_CONFIG = {
  high: { label: '높음', color: 'text-red-600' },
  medium: { label: '중간', color: 'text-yellow-600' },
  low: { label: '낮음', color: 'text-gray-400' },
} as const

export const GOAL_PROGRESS_CONFIG: Record<GoalProgress, { label: string; color: string }> = {
  '1.진행 중': { label: '진행 중', color: 'bg-red-100 text-red-700' },
  '2.아이디어': { label: '아이디어', color: 'bg-purple-100 text-purple-700' },
  '3.완료': { label: '완료', color: 'bg-blue-100 text-blue-700' },
}

export const GOAL_TYPE_CONFIG: Record<GoalType, { label: string; color: string; icon: string }> = {
  '가족목표': { label: '가족목표', color: 'bg-green-100 text-green-700', icon: '❤️' },
  '개인목표': { label: '개인목표', color: 'bg-orange-100 text-orange-700', icon: '🙋' },
  '사업목표': { label: '사업목표', color: 'bg-blue-100 text-blue-700', icon: '💼' },
}

export interface LifeGoal {
  id: string
  notion_id: string | null
  title: string
  age_group: AgeGroup
  progress: GoalProgress
  goal_type: GoalType | null
  target_date: string | null
  birthday: string | null
  start_value: number | null
  end_value: number | null
  description: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

export interface LifeGoalAnnualMapping {
  id: string
  life_goal_id: string
  annual_period_key: string
  note: string | null
  created_at: string
}

// ─── 개인 / 업무 저장소 분리 ─────────────────────────────────
// 업무현황·필수과업·캘린더는 scope 로 완전히 나뉘어 보인다 (db/2026-12-09_plan_scope.sql)
export type PlanScope = 'personal' | 'work'

export const SCOPE_ORDER: PlanScope[] = ['work', 'personal']
export const DEFAULT_SCOPE: PlanScope = 'work'

export const SCOPE_CONFIG: Record<PlanScope, { label: string; moveLabel: string; badge: string; active: string }> = {
  work: { label: '업무', moveLabel: '업무로 보내기', badge: 'bg-blue-100 text-blue-800', active: 'bg-blue-100 text-blue-800' },
  personal: { label: '개인', moveLabel: '개인으로 보내기', badge: 'bg-purple-100 text-purple-800', active: 'bg-purple-100 text-purple-800' },
}

export function isPlanScope(value: unknown): value is PlanScope {
  return value === 'personal' || value === 'work'
}

export function otherScope(scope: PlanScope): PlanScope {
  return scope === 'work' ? 'personal' : 'work'
}

export interface PlanItem {
  id: string
  level: PlanLevel
  period_key: string
  // 개인/업무 저장소. 다른 화면(세부일정·세부전략·텔레그램)에서 만든 항목은 DB 기본값 'work'
  scope?: PlanScope
  title: string
  description: string | null
  categories: string[]
  status: PlanStatus
  priority: PlanPriority
  sort_order: number
  parent_plan_item_id: string | null
  section_id: string | null
  routine_task_id?: string | null
  scheduled_time?: string | null  // 'HH:MM' 형식, daily 항목에만 사용
  strategy_node_id?: string | null // 세부전략(전략/마일스톤)에서 투입/귀속된 항목
  // 업무현황(전·중·후) — 시각은 DB 트리거(plan_items_lifecycle)가 기록
  started_at?: string | null
  completed_at?: string | null
  result_note?: string | null
  // 캘린더 — 여러 날 일정의 마지막 날('YYYY-MM-DD')과 종료 시간('HH:MM')
  end_date?: string | null
  end_time?: string | null
  created_at: string
  updated_at: string
}

export type RoutineCategory = '개인' | '업무'

export const ROUTINE_CATEGORY_CONFIG: Record<RoutineCategory, { label: string; color: string }> = {
  '개인': { label: '개인', color: 'bg-purple-100 text-purple-700' },
  '업무': { label: '업무', color: 'bg-blue-100 text-blue-700' },
}

// 필수과업의 카테고리(개인/업무)가 곧 저장소(scope)다
export function scopeToRoutineCategory(scope: PlanScope): RoutineCategory {
  return scope === 'personal' ? '개인' : '업무'
}

export function routineCategoryToScope(category: RoutineCategory): PlanScope {
  return category === '개인' ? 'personal' : 'work'
}

export interface RoutineTask {
  id: string
  title: string
  is_active: boolean
  category: RoutineCategory
  schedule_type: 'weekly' | 'monthly'
  weekly_days: number[]
  monthly_dates: number[]
  color: string
  end_date: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

export const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']

export interface PlanMapping {
  id: string
  parent_item_id: string
  child_period_key: string
  child_note: string | null
  created_at: string
}

export interface PlanSection {
  id: string
  year: number
  title: string
  color: string
  sort_order: number
  created_at: string
}

export interface PlanItemTask {
  id: string
  plan_item_id: string
  title: string
  is_completed: boolean
  sort_order: number
  created_at: string
  // 세부 내용에 붙는 선택적 일정 (db/2026-12-03_task_due.sql). 없으면 글에서 자동으로 읽어 보여준다
  due_date?: string | null // YYYY-MM-DD
  due_time?: string | null // HH:MM(:SS)
}

export type TaskScheduleFields = Pick<PlanItemTask, 'due_date' | 'due_time'>

export interface Profile {
  id: string
  name: string
  birthday: string | null
  physical_abilities: string[]
  computer_skills: string[]
  other_certificates: string[]
  social_career: string[]
  other_career: string[]
  religion: string[]
  memo: string | null
  created_at: string
  updated_at: string
}

// 헬퍼 함수
export function getQuarterKey(year: number, quarter: number) {
  return `${year}-Q${quarter}`
}

export function getMonthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`
}

export function getDayKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export function getWeekKey(year: number, week: number) {
  return `${year}-W${String(week).padStart(2, '0')}`
}

export function getQuarterMonths(year: number, quarter: number): string[] {
  const startMonth = (quarter - 1) * 3 + 1
  return [startMonth, startMonth + 1, startMonth + 2].map(m => getMonthKey(year, m))
}

export function getMonthWeeks(year: number, month: number): string[] {
  // 수요일(index 2)이 해당 월에 속하는 주차만 포함
  // → 월 경계에 걸치는 주는 수요일 기준으로 어느 월에 표기할지 결정
  const lastDay = new Date(year, month, 0).getDate()
  const seen = new Set<number>()
  const weeks: string[] = []
  for (let d = 1; d <= lastDay; d++) {
    const wn = getISOWeek(new Date(year, month - 1, d))
    if (seen.has(wn)) continue
    seen.add(wn)
    const wDays = getWeekDays(year, wn)
    const wednesday = new Date(wDays[2]) // 0=Mon … 2=Wed … 6=Sun
    if (wednesday.getMonth() + 1 === month) {
      weeks.push(getWeekKey(year, wn))
    }
  }
  return weeks
}

export function getWeekDays(year: number, week: number): string[] {
  const jan4 = new Date(year, 0, 4)
  const dayOfWeek = (jan4.getDay() + 6) % 7
  const startOfWeek1 = new Date(jan4)
  startOfWeek1.setDate(jan4.getDate() - dayOfWeek)
  const start = new Date(startOfWeek1)
  start.setDate(start.getDate() + (week - 1) * 7)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    return getDayKey(d.getFullYear(), d.getMonth() + 1, d.getDate())
  })
}

function getISOWeek(date: Date): number {
  const tmp = new Date(date.getTime())
  tmp.setHours(0, 0, 0, 0)
  tmp.setDate(tmp.getDate() + 3 - ((tmp.getDay() + 6) % 7))
  const week1 = new Date(tmp.getFullYear(), 0, 4)
  return (
    1 + Math.round(((tmp.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7)
  )
}

export function getISOWeekPublic(date: Date): number {
  return getISOWeek(date)
}

export function getCurrentYear() { return new Date().getFullYear() }
export function getCurrentMonth() { return new Date().getMonth() + 1 }
export function getCurrentQuarter() { return Math.ceil(getCurrentMonth() / 3) }

// 완료 나이 계산
export function calcCompletionAge(birthday: string, targetDate: string): number {
  const birth = new Date(birthday)
  const target = new Date(targetDate)
  return target.getFullYear() - birth.getFullYear()
}

// 마감까지 남은 일수 계산
export function calcDaysLeft(targetDate: string): number {
  const today = new Date()
  const target = new Date(targetDate)
  return Math.ceil((target.getTime() - today.getTime()) / 86400000)
}

// 진행상황 계산 (%)
export function calcProgressPct(startValue: number | null, endValue: number | null, currentValue?: number | null): number | null {
  if (startValue == null || endValue == null || endValue === 0) return null
  const current = currentValue ?? startValue
  return Math.round(((current - startValue) / (endValue - startValue)) * 100)
}
