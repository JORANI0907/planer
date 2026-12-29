import { NextRequest, NextResponse } from 'next/server'
import { SESSION_COOKIE, authState, verifySessionCookie } from '@/lib/session'
import { isValidWidgetToken } from '@/lib/widget-token'
import { checkProxyRequest, forwardQuery, isAllowedProfile, isSameSiteWrite } from '@/lib/planner-tables'
import { getServiceConfig } from '@/lib/supabase-server'

// 플래너의 서버 통로. 브라우저의 Supabase 요청(/rest/v1/...)을 여기로 받아 service_role 로 대신 보낸다.
// 로그인(서명 쿠키 또는 위젯 열쇠)을 확인하고, 허용한 표만 통과시킨다. 규칙은 lib/planner-tables.ts.
// 브라우저가 보낸 apikey·Authorization 은 버리고 서버의 열쇠를 붙인다.

export const dynamic = 'force-dynamic'

const WIDGET_HEADER = 'x-planner-widget-key'
const FORWARD_REQUEST = ['accept', 'content-type', 'prefer', 'range', 'range-unit']
const FORWARD_RESPONSE = ['content-type', 'content-range', 'preference-applied']

function json(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await ctx.params
  const method = req.method.toUpperCase()

  // 설정이 없으면 닫는다: 운영에서 로그인 설정이나 서버 열쇠가 빠졌으면 503
  const service = getServiceConfig()
  const state = authState()
  if (!service || (process.env.NODE_ENV === 'production' && state === 'misconfigured')) {
    console.error('[sb-proxy] 설정 없음: 서버 열쇠 또는 로그인 설정이 빠졌습니다.')
    return json(503, '서버 설정이 없습니다.')
  }

  if (!isSameSiteWrite({
    method,
    host: req.headers.get('host'),
    origin: req.headers.get('origin'),
    secFetchSite: req.headers.get('sec-fetch-site'),
  })) {
    return json(403, '다른 사이트에서 보낸 쓰기 요청입니다.')
  }

  // 누구인가: 로그인 쿠키(전부) 또는 위젯 열쇠(좁게)
  let widget = false
  if (state === 'open') {
    // 로컬 개발에서 비밀번호를 안 정했을 때만 연다
  } else if (state === 'ok' && await verifySessionCookie(req.cookies.get(SESSION_COOKIE)?.value)) {
    // 로그인됨
  } else if (await isValidWidgetToken(req.headers.get(WIDGET_HEADER))) {
    widget = true
  } else {
    return json(401, '로그인이 필요합니다.')
  }

  if (!isAllowedProfile(req.headers.get('accept-profile')) || !isAllowedProfile(req.headers.get('content-profile'))) {
    return json(403, 'public 스키마만 쓸 수 있습니다.')
  }

  // 원문 쿼리를 그대로 넘기지 않는다. 검사한 값을 다시 적어 보낸다(';' 로 숨긴 쿼리 차단).
  const search = forwardQuery(req.nextUrl.searchParams)
  const verdict = checkProxyRequest({ path, method, query: req.nextUrl.searchParams, widget })
  if (!verdict.ok) return json(verdict.status, verdict.reason)

  const headers = new Headers()
  for (const name of FORWARD_REQUEST) {
    const v = req.headers.get(name)
    if (v) headers.set(name, v)
  }
  headers.set('apikey', service.key)
  headers.set('Authorization', `Bearer ${service.key}`)

  const hasBody = method === 'POST' || method === 'PATCH'
  let upstream: Response
  try {
    upstream = await fetch(`${service.url}/rest/v1/${path[0]}${search}`, {
      method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      cache: 'no-store',
    })
  } catch (e) {
    console.error('[sb-proxy] Supabase 요청 실패:', e instanceof Error ? e.message : e)
    return json(502, 'Supabase 에 연결하지 못했습니다.')
  }

  const out = new Headers({ 'Cache-Control': 'no-store' })
  for (const name of FORWARD_RESPONSE) {
    const v = upstream.headers.get(name)
    if (v) out.set(name, v)
  }
  const noBody = method === 'HEAD' || upstream.status === 204 || upstream.status === 205 || upstream.status === 304
  return new Response(noBody ? null : upstream.body, { status: upstream.status, headers: out })
}

export const GET = handle
export const HEAD = handle
export const POST = handle
export const PATCH = handle
export const DELETE = handle
