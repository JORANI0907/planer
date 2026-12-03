// 세부 내용(체크리스트) 글 속에 섞여 있는 날짜·시간을 읽어낸다.
// 예) "12월 3일 구인 시작(1인 2시간)" → 12-03,  "투입 10일 목요일 20시 예정" → 이달 10일 20:00
// 저장된 due_date/due_time 이 있으면 그것을 우선하고, 없을 때만 글에서 읽는다.

import type { PlanItemTask } from './types'

export interface TaskSchedule {
  date: string // YYYY-MM-DD
  time: string | null // HH:MM
}

const pad = (n: number) => String(n).padStart(2, '0')

export function todayKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function toKey(y: number, m: number, d: number): string | null {
  const date = new Date(y, m - 1, d)
  // 2월 30일 같은 잘못된 날짜는 Date 가 다음 달로 넘겨버리므로 되돌아왔는지 확인
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

// "12월 3일" / "2026-12-03" / "12/3" / "10일" 순서로 시도
function parseDate(text: string, today: string): string | null {
  const [ty, tm, td] = today.split('-').map(Number)

  const iso = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (iso) return toKey(Number(iso[1]), Number(iso[2]), Number(iso[3]))

  const monthDay = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일(?!간)/)
  if (monthDay) return withYear(Number(monthDay[1]), Number(monthDay[2]), ty, tm)

  const slash = text.match(/(?<![\d:])(\d{1,2})\/(\d{1,2})(?![\d/])/)
  if (slash) return withYear(Number(slash[1]), Number(slash[2]), ty, tm)

  // "3일간" 처럼 기간을 뜻하는 표현과 "1일 2시간" 같은 양은 제외
  const dayOnly = text.match(/(?<![\d월/\-])(\d{1,2})\s*일(?![간\d])/)
  if (dayOnly) {
    const d = Number(dayOnly[1])
    if (d < 1 || d > 31) return null
    // 이미 지난 날짜면 다음 달로 본다 (오늘이 3일인데 "1일" 이라고 쓰면 다음 달 1일)
    const m = d < td ? tm + 1 : tm
    return toKey(m > 12 ? ty + 1 : ty, m > 12 ? 1 : m, d)
  }
  return null
}

// 연도가 없는 월·일은 올해로 보되, 6개월 넘게 지난 날짜면 내년으로 본다
function withYear(m: number, d: number, ty: number, tm: number): string | null {
  if (m < 1 || m > 12) return null
  const year = tm - m > 6 ? ty + 1 : ty
  return toKey(year, m, d)
}

// "20시" / "오후 3시 30분" / "15:30" (단, "2시간" 같은 기간은 제외)
function parseTime(text: string): string | null {
  const colon = text.match(/(?<!\d)(\d{1,2}):(\d{2})(?!\d)/)
  if (colon) return clampTime(Number(colon[1]), Number(colon[2]))

  const korean = text.match(/(오전|오후)?\s*(\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분)?/)
  if (!korean) return null
  let h = Number(korean[2])
  if (korean[1] === '오후' && h < 12) h += 12
  if (korean[1] === '오전' && h === 12) h = 0
  return clampTime(h, korean[3] ? Number(korean[3]) : 0)
}

function clampTime(h: number, m: number): string | null {
  if (h < 0 || h > 23 || m < 0 || m > 59) return null
  return `${pad(h)}:${pad(m)}`
}

// 글에서 일정을 읽는다. 날짜가 없으면 시간만 있어도 일정으로 보지 않는다
export function parseTaskSchedule(text: string, today: string): TaskSchedule | null {
  const date = parseDate(text, today)
  if (!date) return null
  return { date, time: parseTime(text) }
}

// 저장값 우선, 없으면 글에서 읽은 값
export function effectiveSchedule(task: PlanItemTask, today: string): TaskSchedule | null {
  if (task.due_date) return { date: task.due_date, time: task.due_time ? task.due_time.slice(0, 5) : null }
  return parseTaskSchedule(task.title, today)
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

// "12/3(수)" 또는 "12/3(수) 20:00"
export function formatSchedule(s: TaskSchedule): string {
  const [y, m, d] = s.date.split('-').map(Number)
  const label = `${m}/${d}(${WEEKDAYS[new Date(y, m - 1, d).getDay()]})`
  return s.time ? `${label} ${s.time}` : label
}

export function compareSchedule(a: TaskSchedule, b: TaskSchedule): number {
  return a.date.localeCompare(b.date) || (a.time ?? '99').localeCompare(b.time ?? '99')
}
