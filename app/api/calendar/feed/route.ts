import { supabaseServer } from '@/lib/supabase-server'
import { isValidWidgetToken } from '@/lib/widget-token'
import type { PlanItem } from '@/lib/types'
import { fetchCalendarSubTasks } from '@/lib/calendar-api'
import { subTaskOf } from '@/lib/calendar-utils'

// 캘린더 구독(ICS) 주소 — 구글/삼성/애플 캘린더에 "URL로 추가"해서 기본 캘린더 위젯으로 본다.
// GET /api/calendar/feed?t=<비밀 키>

const PAST_DAYS = 60
const FUTURE_DAYS = 365

const pad = (n: number) => String(n).padStart(2, '0')

// 서버 시간대와 무관하게 한국 날짜 기준으로 계산
function kstKey(offsetDays: number): string {
  const d = new Date(Date.now() + 9 * 3600_000 + offsetDays * 86400_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

function nextDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + 1))
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

const compactDate = (key: string) => key.replace(/-/g, '')
const compactTime = (hm: string) => hm.slice(0, 5).replace(':', '') + '00'

function escapeText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

// ICS 는 한 줄 75바이트 제한 — 한글이 중간에 잘리지 않게 글자 단위로 접는다
function fold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let current = ''
  let bytes = 0
  for (const ch of line) {
    const size = enc.encode(ch).length
    if (bytes + size > (out.length === 0 ? 75 : 74)) {
      out.push(current)
      current = ''
      bytes = 0
    }
    current += ch
    bytes += size
  }
  out.push(current)
  return out.join('\r\n ')
}

function addHour(hm: string): string {
  const [h, m] = hm.split(':').map(Number)
  const total = Math.min(h * 60 + m + 60, 23 * 60 + 59)
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`
}

function toEvent(item: PlanItem, stamp: string): string[] {
  const endDate = item.end_date && item.end_date > item.period_key ? item.end_date : item.period_key
  const start = item.scheduled_time?.slice(0, 5) ?? null
  const sub = subTaskOf(item)
  const lines = ['BEGIN:VEVENT', `UID:${item.id.replace(':', '-')}@jdh-planner`, `DTSTAMP:${stamp}`]

  if (start) {
    const end = item.end_time?.slice(0, 5) ?? addHour(start)
    lines.push(`DTSTART;TZID=Asia/Seoul:${compactDate(item.period_key)}T${compactTime(start)}`)
    lines.push(`DTEND;TZID=Asia/Seoul:${compactDate(endDate)}T${compactTime(end)}`)
  } else {
    // 종일 일정의 종료일은 "다음 날"로 적는 것이 규칙
    lines.push(`DTSTART;VALUE=DATE:${compactDate(item.period_key)}`)
    lines.push(`DTEND;VALUE=DATE:${compactDate(nextDay(endDate))}`)
  }

  const done = item.status === 'completed'
  lines.push(`SUMMARY:${escapeText(`${done ? '✅ ' : ''}${item.title}`)}`)
  const note = [sub ? `업무현황 · ${sub.parentTitle}` : null, item.result_note, item.description && !/<[a-z][\s\S]*>/i.test(item.description) ? item.description : null]
    .filter(Boolean).join('\n')
  if (note) lines.push(`DESCRIPTION:${escapeText(note)}`)
  lines.push('TRANSP:TRANSPARENT', 'END:VEVENT')
  return lines
}

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('t')
  if (!(await isValidWidgetToken(token))) {
    return new Response('Unauthorized', { status: 401 })
  }

  const from = kstKey(-PAST_DAYS), to = kstKey(FUTURE_DAYS)
  const supabase = supabaseServer()
  let { data, error } = await supabase.from('plan_items').select('*')
    .eq('level', 'daily').lte('period_key', to)
    .or(`period_key.gte.${from},end_date.gte.${from}`)
    .order('period_key').order('sort_order')
  if (error) {
    // end_date 컬럼이 없는 DB 에서도 동작하도록
    ({ data, error } = await supabase.from('plan_items').select('*')
      .eq('level', 'daily').gte('period_key', from).lte('period_key', to)
      .order('period_key').order('sort_order'))
  }
  if (error) return new Response('Failed to load', { status: 500 })

  // 업무현황 세부 내용 중 날짜가 있는 것도 일정으로 내보낸다 (못 읽으면 메인 일정만)
  const subs = await fetchCalendarSubTasks(from, to, kstKey(0), undefined, supabase).catch(() => [])

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//JDH Planner//Calendar//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:인생 플래너',
    'X-WR-TIMEZONE:Asia/Seoul',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'END:STANDARD',
    'END:VTIMEZONE',
    ...[...((data ?? []) as PlanItem[]), ...subs].flatMap(item => toEvent(item, stamp)),
    'END:VCALENDAR',
  ]

  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="planner.ics"',
      'Cache-Control': 'no-store',
    },
  })
}
