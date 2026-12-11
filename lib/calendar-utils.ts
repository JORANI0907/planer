import type { PlanItem, PlanItemTask } from './types'

export type CalView = 'month' | 'week' | 'day' | 'agenda'

export const DOW = ['일', '월', '화', '수', '목', '금', '토']

const pad = (n: number) => String(n).padStart(2, '0')

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(key: string, n: number): string {
  const d = parseKey(key)
  d.setDate(d.getDate() + n)
  return toKey(d)
}

export function addMonths(key: string, n: number): string {
  const d = parseKey(key)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return toKey(d)
}

export function diffDays(from: string, to: string): number {
  return Math.round((parseKey(to).getTime() - parseKey(from).getTime()) / 86400000)
}

// 그 날짜가 속한 주의 7일 (일요일 시작)
export function weekOf(key: string): string[] {
  const start = addDays(key, -parseKey(key).getDay())
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

// 월 달력에 그릴 주 목록 (앞뒤 달 날짜 포함)
export function monthWeeks(key: string): string[][] {
  const d = parseKey(key)
  const first = toKey(new Date(d.getFullYear(), d.getMonth(), 1))
  const last = toKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))
  const weeks: string[][] = []
  let week = weekOf(first)
  for (;;) {
    weeks.push(week)
    if (week[6] >= last) break
    week = weekOf(addDays(week[6], 1))
  }
  return weeks
}

// ─── 시간 ─────────────────────────────────────────────────────
// DB 값이 'HH:MM' 또는 'HH:MM:SS' 어느 쪽이어도 'HH:MM' 으로
export function hm(t: string | null | undefined): string | null {
  return t ? t.slice(0, 5) : null
}

export function toMin(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + (m || 0)
}

export function fromMin(min: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)))
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`
}

// ─── 일정 범위 ────────────────────────────────────────────────
export function itemEnd(item: PlanItem): string {
  return item.end_date && item.end_date > item.period_key ? item.end_date : item.period_key
}

export function isMultiDay(item: PlanItem): boolean {
  return itemEnd(item) > item.period_key
}

export function coversDay(item: PlanItem, key: string): boolean {
  return item.period_key <= key && key <= itemEnd(item)
}

// 시간표(주/일 보기)에 블록으로 그릴 일정인지 — 하루짜리 + 시작 시간 있음
export function isTimed(item: PlanItem): boolean {
  return !!item.scheduled_time && !isMultiDay(item)
}

export function compareItems(a: PlanItem, b: PlanItem): number {
  return (
    a.period_key.localeCompare(b.period_key) ||
    (hm(a.scheduled_time) ?? '').localeCompare(hm(b.scheduled_time) ?? '') ||
    a.sort_order - b.sort_order ||
    a.created_at.localeCompare(b.created_at)
  )
}

export function itemsOnDay(items: PlanItem[], key: string): PlanItem[] {
  return items.filter(i => coversDay(i, key)).sort((a, b) => {
    // 여러 날 일정 → 시간 없는 일정 → 시간순
    const am = isMultiDay(a) ? 0 : 1, bm = isMultiDay(b) ? 0 : 1
    return am - bm || compareItems({ ...a, period_key: key }, { ...b, period_key: key })
  })
}

// ─── 줄(lane) 배치: 여러 날 일정이 막대로 이어지도록 ─────────────
export interface Segment {
  item: PlanItem
  col: number          // 시작 칸 (0부터)
  span: number         // 차지하는 칸 수
  lane: number         // 위에서부터 몇 번째 줄
  startsBefore: boolean // 이 범위 이전부터 이어짐
  endsAfter: boolean    // 이 범위 이후로 이어짐
}

export function layoutSegments(days: string[], items: PlanItem[]): Segment[] {
  const first = days[0], last = days[days.length - 1]
  const visible = items
    .filter(i => i.period_key <= last && itemEnd(i) >= first)
    .sort((a, b) => {
      const as = a.period_key < first ? first : a.period_key
      const bs = b.period_key < first ? first : b.period_key
      const aLen = diffDays(a.period_key, itemEnd(a)), bLen = diffDays(b.period_key, itemEnd(b))
      return (
        (aLen > 0 ? 0 : 1) - (bLen > 0 ? 0 : 1) ||
        as.localeCompare(bs) ||
        bLen - aLen ||
        (hm(a.scheduled_time) ?? '').localeCompare(hm(b.scheduled_time) ?? '') ||
        a.sort_order - b.sort_order ||
        a.created_at.localeCompare(b.created_at)
      )
    })

  const taken: boolean[][] = [] // taken[lane][col]
  const segs: Segment[] = []
  for (const item of visible) {
    const start = item.period_key < first ? first : item.period_key
    const end = itemEnd(item) > last ? last : itemEnd(item)
    const col = days.indexOf(start)
    const span = days.indexOf(end) - col + 1
    if (col < 0 || span < 1) continue
    let lane = 0
    for (;; lane++) {
      const row = taken[lane] ?? (taken[lane] = [])
      let free = true
      for (let c = col; c < col + span; c++) if (row[c]) { free = false; break }
      if (free) { for (let c = col; c < col + span; c++) row[c] = true; break }
    }
    segs.push({ item, col, span, lane, startsBefore: item.period_key < first, endsAfter: itemEnd(item) > last })
  }
  return segs
}

// ─── 시간표에서 겹치는 일정을 옆으로 나눠 배치 ──────────────────
export interface TimedBox { item: PlanItem; start: number; end: number; col: number; cols: number }

export const DEFAULT_DURATION_MIN = 60

export function layoutTimed(items: PlanItem[]): TimedBox[] {
  const boxes: TimedBox[] = items
    .map(item => {
      const start = toMin(hm(item.scheduled_time)!)
      const rawEnd = item.end_time ? toMin(hm(item.end_time)!) : start + DEFAULT_DURATION_MIN
      const end = Math.min(24 * 60, Math.max(rawEnd, start + 15))
      return { item, start, end, col: 0, cols: 1 }
    })
    .sort((a, b) => a.start - b.start || b.end - a.end)

  let cluster: TimedBox[] = []
  let clusterEnd = -1
  const flush = () => {
    const cols = cluster.reduce((m, b) => Math.max(m, b.col + 1), 1)
    for (const b of cluster) b.cols = cols
    cluster = []
  }
  for (const box of boxes) {
    if (cluster.length > 0 && box.start >= clusterEnd) flush()
    const used = new Set(cluster.filter(b => b.end > box.start).map(b => b.col))
    let col = 0
    while (used.has(col)) col++
    box.col = col
    cluster.push(box)
    clusterEnd = Math.max(clusterEnd, box.end)
  }
  if (cluster.length > 0) flush()
  return boxes
}

// ─── 색상 ─────────────────────────────────────────────────────
export interface EventTone { chip: string; bar: string; dot: string }

const TONES: Record<string, EventTone> = {
  default: { chip: 'bg-sky-100 text-sky-900', bar: 'border-sky-500', dot: 'bg-sky-500' },
  routine: { chip: 'bg-orange-100 text-orange-900', bar: 'border-orange-500', dot: 'bg-orange-500' },
  사업: { chip: 'bg-blue-100 text-blue-900', bar: 'border-blue-600', dot: 'bg-blue-600' },
  건강운동: { chip: 'bg-green-100 text-green-900', bar: 'border-green-600', dot: 'bg-green-600' },
  독서자기계발: { chip: 'bg-purple-100 text-purple-900', bar: 'border-purple-600', dot: 'bg-purple-600' },
  투자경매: { chip: 'bg-yellow-100 text-yellow-900', bar: 'border-yellow-600', dot: 'bg-yellow-500' },
  개인가족: { chip: 'bg-pink-100 text-pink-900', bar: 'border-pink-600', dot: 'bg-pink-500' },
}

export function toneOf(item: PlanItem): EventTone {
  const cat = item.categories?.[0]
  if (cat && TONES[cat]) return TONES[cat]
  if (item.routine_task_id) return TONES.routine
  return TONES.default
}

export function categoryDot(value: string): string {
  return (TONES[value] ?? TONES.default).dot
}

// "14:30 회의", "14시 회의", "9시30분 운동" 처럼 앞에 시간을 적으면 시간으로 인식
export function parseQuickTitle(raw: string): { title: string; time: string | null } {
  const text = raw.trim()
  const m = text.match(/^(\d{1,2})(?::(\d{2})|시\s*(?:(\d{1,2})분)?)\s+(.+)$/)
  if (!m) return { title: text, time: null }
  const h = Number(m[1]), min = Number(m[2] ?? m[3] ?? 0)
  if (h > 23 || min > 59) return { title: text, time: null }
  return { title: m[4].trim(), time: `${pad(h)}:${pad(min)}` }
}

// ─── 세부일정(업무현황 세부 내용) ─────────────────────────────
// 업무현황 카드 안의 세부 내용 중 날짜가 있는 것은 캘린더에 일정처럼 올린다.
// 화면 컴포넌트는 PlanItem 모양으로 그대로 그리고, subTask 가 있으면 세부일정으로 취급한다.
export interface SubTaskRef { task: PlanItemTask; parentId: string; parentTitle: string }
export type CalendarItem = PlanItem & { subTask?: SubTaskRef }

export function subTaskOf(item: PlanItem): SubTaskRef | undefined {
  return (item as CalendarItem).subTask
}

// 달력 칸에 적는 이름 — 세부일정은 앞에 ↳ 를 붙여 구분
export function labelOf(item: PlanItem): string {
  return subTaskOf(item) ? `↳ ${item.title}` : item.title
}
