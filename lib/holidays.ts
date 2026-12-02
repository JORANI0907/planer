// 대한민국 공휴일 계산 (음력 명절 + 대체공휴일 포함)
// 음력은 브라우저/Node 내장 ICU 의 한국 음력(dangi) 달력으로 변환한다.

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

let lunarFmt: Intl.DateTimeFormat | null | undefined

// 양력 날짜 → 음력 { month, day, leap }. 환경이 음력을 지원하지 않으면 null
function toLunar(d: Date): { month: number; day: number; leap: boolean } | null {
  if (lunarFmt === undefined) {
    try {
      lunarFmt = new Intl.DateTimeFormat('en-u-ca-dangi', { month: 'numeric', day: 'numeric' })
      if (lunarFmt.resolvedOptions().calendar !== 'dangi') lunarFmt = null
    } catch { lunarFmt = null }
  }
  if (!lunarFmt) return null
  const parts = lunarFmt.formatToParts(d)
  const m = parts.find(p => p.type === 'month')?.value ?? ''
  const day = Number(parts.find(p => p.type === 'day')?.value)
  const month = parseInt(m, 10)
  if (!month || !day) return null
  return { month, day, leap: /bis/i.test(m) }
}

// 그 해에서 음력 month/day 에 해당하는 양력 날짜 (윤달 제외)
function findLunar(year: number, month: number, day: number): Date | null {
  const d = new Date(year, 0, 1)
  while (d.getFullYear() === year) {
    const l = toLunar(d)
    if (!l) return null
    if (!l.leap && l.month === month && l.day === day) return new Date(d)
    d.setDate(d.getDate() + 1)
  }
  return null
}

const cache = new Map<number, Map<string, string>>()

// 해당 연도의 공휴일 맵: 'YYYY-MM-DD' → 이름
export function getHolidays(year: number): Map<string, string> {
  const hit = cache.get(year)
  if (hit) return hit

  const map = new Map<string, string>()
  // 같은 날 공휴일이 겹치면 이름을 나란히 적는다 (예: 개천절 · 추석)
  const put = (d: Date, name: string) => {
    const prev = map.get(keyOf(d))
    map.set(keyOf(d), prev ? `${prev} · ${name}` : name)
  }
  const shift = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)

  // 대체공휴일이 붙는 묶음: weekendRule 'sun' = 일요일만, 'both' = 토·일
  const groups: { days: Date[]; name: string; rule: 'sun' | 'both' | 'none' }[] = [
    { days: [new Date(year, 0, 1)], name: '신정', rule: 'none' },
    { days: [new Date(year, 2, 1)], name: '삼일절', rule: 'both' },
    { days: [new Date(year, 4, 5)], name: '어린이날', rule: 'both' },
    { days: [new Date(year, 5, 6)], name: '현충일', rule: 'none' },
    { days: [new Date(year, 7, 15)], name: '광복절', rule: 'both' },
    { days: [new Date(year, 9, 3)], name: '개천절', rule: 'both' },
    { days: [new Date(year, 9, 9)], name: '한글날', rule: 'both' },
    { days: [new Date(year, 11, 25)], name: '성탄절', rule: 'both' },
  ]
  const seollal = findLunar(year, 1, 1)
  if (seollal) groups.push({ days: [shift(seollal, -1), seollal, shift(seollal, 1)], name: '설날', rule: 'sun' })
  const buddha = findLunar(year, 4, 8)
  if (buddha) groups.push({ days: [buddha], name: '부처님오신날', rule: 'both' })
  const chuseok = findLunar(year, 8, 15)
  if (chuseok) groups.push({ days: [shift(chuseok, -1), chuseok, shift(chuseok, 1)], name: '추석', rule: 'sun' })

  // 1) 본 공휴일 등록
  type Group = (typeof groups)[number]
  const owners = new Map<string, Group[]>()
  for (const g of groups) {
    for (const d of g.days) {
      owners.set(keyOf(d), [...(owners.get(keyOf(d)) ?? []), g])
      put(d, g.days.length > 1 && keyOf(d) !== keyOf(g.days[1]) ? `${g.name} 연휴` : g.name)
    }
  }

  // 2) 대체공휴일: 주말이나 다른 공휴일과 겹쳐 사라진 날마다, 그 연휴가 끝난 뒤 첫 평일을 하루씩 지정
  //    (설·추석은 일요일만, 그 외는 토·일. 신정·현충일은 대체 없음)
  for (const key of [...owners.keys()].sort()) {
    const gs = owners.get(key)!.filter(g => g.rule !== 'none')
    if (gs.length === 0) continue
    const [y, m, d] = key.split('-').map(Number)
    const dow = new Date(y, m - 1, d).getDay()
    const lost = dow === 0 || (dow === 6 && gs.some(g => g.rule === 'both')) || owners.get(key)!.length > 1
    if (!lost) continue
    const g = gs[0]
    let cursor = gs.map(x => x.days[x.days.length - 1]).sort((p, q) => q.getTime() - p.getTime())[0]
    for (;;) {
      cursor = shift(cursor, 1)
      const w = cursor.getDay()
      if (w !== 0 && w !== 6 && !map.has(keyOf(cursor))) break
    }
    map.set(keyOf(cursor), `대체공휴일(${g.name})`)
  }

  cache.set(year, map)
  return map
}

export function getHolidayName(key: string): string | null {
  return getHolidays(Number(key.slice(0, 4))).get(key) ?? null
}
