import { createClient } from '@supabase/supabase-js'

// 브라우저용 Supabase 연결. 이 연결은 Supabase 로 직접 가지 않는다.
// 모든 요청의 주소를 같은 사이트의 서버 통로(/api/sb/rest/v1/...)로 돌리고, 서버가 로그인을 확인한 뒤 서버 열쇠로 대신 보낸다.
// 그래서 여기에는 Supabase 주소도 열쇠도 없다. (서버 쪽 코드는 lib/supabase-server.ts 를 쓴다.)
// 위젯 화면(/widget?k=...)은 쿠키가 없을 수 있어 주소의 k 를 헤더로 붙인다.

const PLACEHOLDER_URL = 'https://planner-proxy.invalid'

const proxyFetch: typeof fetch = (input, init) => {
  if (typeof window === 'undefined') {
    throw new Error('서버에서는 lib/supabase-server.ts 의 supabaseServer() 를 쓰세요.')
  }
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  const url = new URL(raw)
  if (!url.pathname.startsWith('/rest/v1/')) {
    throw new Error(`서버 통로로 보낼 수 없는 요청: ${url.pathname}`)
  }
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
  headers.delete('apikey')
  headers.delete('authorization')
  if (window.location.pathname === '/widget') {
    const k = new URLSearchParams(window.location.search).get('k')
    if (k) headers.set('x-planner-widget-key', k)
  }
  return fetch(`/api/sb${url.pathname}${url.search}`, { ...init, headers, credentials: 'same-origin' })
}

export const supabase = createClient(PLACEHOLDER_URL, 'proxy', {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  global: { fetch: proxyFetch },
})
