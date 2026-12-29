// 서버 통로(/api/sb/rest/v1/...)가 무엇을 통과시킬지 정하는 순수 함수들.
// service_role 열쇠는 RLS 를 건너뛰므로, 허용 표 목록과 "끼워 읽기" 검사가 플래너 표와 관리 앱 표 사이의 벽이다.
// 서버 전용 코드가 아니므로 시험(node --test)에서 그대로 읽는다.

// 플래너가 쓰는 표 26개 (git grep "\.from('" 결과와 같다)
export const PLANNER_TABLES: readonly string[] = [
  'plan_items', 'plan_item_tasks', 'plan_mappings', 'plan_sections', 'plan_item_connections',
  'life_goals', 'life_goal_annual_mappings', 'strategy_nodes', 'routine_tasks', 'profiles',
  'fitness_programs', 'fitness_program_splits', 'fitness_split_exercises', 'fitness_exercises',
  'fitness_sessions', 'fitness_sets', 'fitness_profile', 'fitness_diet', 'fitness_diet_plan',
  'fitness_feedback', 'fitness_chat_sessions', 'fitness_coach_messages',
  'thought_nodes', 'thought_edges', 'shopping_items', 'shopping_sites',
]

// 위젯 열쇠(쿠키 없는 홈 화면 위젯)로 열 수 있는 것: 두 표, 읽기·추가·수정만, 끼워 읽기 없음
export const WIDGET_TABLES: readonly string[] = ['plan_items', 'plan_item_tasks']
export const WIDGET_METHODS: readonly string[] = ['GET', 'HEAD', 'POST', 'PATCH']
export const PROXY_METHODS: readonly string[] = ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE']

// PostgREST 필터 연산자 (끼워 필터 `표.칸.연산자.값` 을 알아보는 데 쓴다)
const OPERATORS = new Set([
  'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'match', 'imatch', 'in', 'is', 'isdistinct',
  'fts', 'plfts', 'phfts', 'wfts', 'cs', 'cd', 'ov', 'sl', 'sr', 'nxr', 'nxl', 'adj', 'not',
])
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/

function stripQuotes(s: string): string {
  return s.trim().replace(/^"(.*)"$/, '$1')
}

// select 문자열(또는 order 값)에서 `이름(` 꼴의 이름을 모두 뽑는다. 중첩·별칭(a:표)·힌트(표!fk)·큰따옴표를 벗긴다.
export function extractEmbedNames(select: string): string[] {
  const names: string[] = []
  for (let i = 0; i < select.length; i++) {
    if (select[i] !== '(') continue
    let j = i - 1
    while (j >= 0 && select[j] !== ',' && select[j] !== '(' && select[j] !== ')') j--
    let token = select.slice(j + 1, i).trim()
    // 별칭: 마지막 홑 ':' 앞쪽을 버린다 ('::' 는 형변환이라 건드리지 않는다)
    const masked = token.replace(/::/g, '\u0000\u0000')
    const colon = masked.lastIndexOf(':')
    if (colon >= 0) token = token.slice(colon + 1)
    token = token.split('!')[0]
    names.push(stripQuotes(token))
  }
  return names
}

// or=/and= 같은 논리 필터 값 안에서 `표.칸.연산자.값` 꼴로 다른 표를 가리키는 이름을 뽑는다.
function extractLogicalRefs(value: string): string[] {
  const refs: string[] = []
  for (const term of value.split(/[,()]/)) {
    const seg = term.trim().split('.')
    if (seg.length < 3) continue
    const [a, b, c] = seg
    if (!IDENT.test(a)) continue
    // 보통 필터: 칸.연산자.값
    if (OPERATORS.has(b)) continue
    // 끼운 표 필터: 표.칸.연산자(.not 가 끼기도 함).값
    if (OPERATORS.has(c)) refs.push(a)
  }
  return refs
}

const LOGICAL_KEYS = new Set(['or', 'and'])

// 요청 한 건의 쿼리에서 "다른 표를 가리키는 모든 이름"을 모은다: select 끼워 읽기, order 의 `표(칸)`, `표.칸=eq.x` 필터, or/and 안의 끼운 필터.
export function collectTableRefs(params: URLSearchParams): string[] {
  const refs: string[] = []
  for (const [key, value] of params.entries()) {
    if (key === 'select') {
      refs.push(...extractEmbedNames(value))
      continue
    }
    if (key === 'order') {
      refs.push(...extractEmbedNames(value))
      continue
    }
    const parts = key.split('.')
    const rest = parts[0] === 'not' ? parts.slice(1) : parts
    const last = rest[rest.length - 1]
    if (rest.length === 1 && LOGICAL_KEYS.has(last)) {
      refs.push(...extractLogicalRefs(value))
    } else if (rest.length >= 2) {
      // `표.칸`, `표.or`, `표.and`, `표.order`: 첫 칸이 끼운 표 이름
      refs.push(stripQuotes(rest[0]))
      if (LOGICAL_KEYS.has(last)) refs.push(...extractLogicalRefs(value))
      if (last === 'order' || last === 'select') refs.push(...extractEmbedNames(value))
    }
    // 어떤 값이든 안에 `이름(` 꼴이 있으면 (예: `칸=eq.x` 가 아닌 이상한 모양) 같이 본다
    if (key !== 'on_conflict' && key !== 'columns' && /^[A-Za-z_"!:]+\(/.test(value)) {
      refs.push(...extractEmbedNames(value))
    }
  }
  return refs
}

export type ProxyCheck =
  | { ok: true }
  | { ok: false; status: 403 | 404 | 405; reason: string }

export interface ProxyRequestInfo {
  // 경로에서 /rest/v1/ 뒤 칸들. 표 이름 하나여야 한다
  path: readonly string[]
  method: string
  query: URLSearchParams | string
  // 위젯 열쇠로 온 요청이면 true (로그인 쿠키가 아님)
  widget: boolean
}

const deny = (status: 403 | 404 | 405, reason: string): ProxyCheck => ({ ok: false, status, reason })

export function checkProxyRequest(info: ProxyRequestInfo): ProxyCheck {
  const method = info.method.toUpperCase()
  if (!PROXY_METHODS.includes(method)) return deny(405, `허용하지 않는 메서드: ${method}`)
  if (info.path.length !== 1) return deny(404, '표 이름 하나만 부를 수 있습니다.')
  const table = info.path[0]
  if (!PLANNER_TABLES.includes(table)) return deny(404, `허용하지 않는 표: ${table}`)

  const params = typeof info.query === 'string' ? new URLSearchParams(info.query) : info.query
  const refs = collectTableRefs(params)

  if (info.widget) {
    if (!WIDGET_TABLES.includes(table)) return deny(403, `위젯 열쇠로는 열 수 없는 표: ${table}`)
    if (!WIDGET_METHODS.includes(method)) return deny(403, `위젯 열쇠로는 할 수 없는 메서드: ${method}`)
    if (refs.length > 0) return deny(403, '위젯 열쇠로는 끼워 읽기를 할 수 없습니다.')
    return { ok: true }
  }

  for (const ref of refs) {
    if (!PLANNER_TABLES.includes(ref)) return deny(403, `허용하지 않는 표를 끼워 읽습니다: ${ref}`)
  }
  return { ok: true }
}

// Accept-Profile · Content-Profile 은 public 만
export function isAllowedProfile(value: string | null): boolean {
  return value === null || value === '' || value === 'public'
}

// 다른 사이트가 사장님 쿠키로 쓰기를 못 하게: 쓰기(POST·PATCH·DELETE)는 같은 사이트에서 온 것만.
// Sec-Fetch-Site 가 있으면 same-origin 이어야 하고, Origin 이 있으면 요청받은 호스트와 같아야 한다. 둘 다 없으면(브라우저가 아닌 호출) 통과.
export function isSameSiteWrite(opts: {
  method: string
  host: string | null
  origin: string | null
  secFetchSite: string | null
}): boolean {
  const method = opts.method.toUpperCase()
  if (method === 'GET' || method === 'HEAD') return true
  if (opts.secFetchSite && opts.secFetchSite !== 'same-origin') return false
  if (opts.origin) {
    try {
      return !!opts.host && new URL(opts.origin).host === opts.host
    } catch {
      return false
    }
  }
  return true
}

// 위로 보낼 쿼리 문자열. 검사한 URLSearchParams 를 다시 적는다.
// PostgREST 는 '&' 뿐 아니라 ';' 로도 쿼리를 나누므로 원문을 그대로 넘기면
// 'limit=1;select=*,customers(*)' 처럼 검사를 건너뛴 쿼리가 실행된다. 다시 적으면 ';' 가 %3B 가 된다.
export function forwardQuery(params: URLSearchParams): string {
  const s = params.toString()
  return s ? `?${s}` : ''
}
