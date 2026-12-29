// 위젯·캘린더 구독 주소용 비밀 키.
// 로그인 쿠키를 쓸 수 없는 곳(홈 화면 위젯, 구글 캘린더 구독)에서 주소에 붙여 본인 확인을 대신한다.
// 로그인 비밀번호(AUTH_PASS)에서 만들어내므로 따로 설정할 것이 없고, 비밀번호를 바꾸면 기존 주소는 무효가 된다.
// proxy(미들웨어)와 API 라우트 양쪽에서 쓰므로 Web Crypto 만 사용한다.

// 열쇠를 만들 수 없으면(운영에서 AUTH_PASS·WIDGET_TOKEN 둘 다 없음) 빈 문자열.
// 로컬 개발에서만 예전처럼 고정 문자열로 만든다.
export async function getWidgetToken(): Promise<string> {
  const override = (process.env.WIDGET_TOKEN ?? '').trim()
  if (override) return override

  const pass = (process.env.AUTH_PASS ?? '').replace(/^["']|["']$/g, '').trim()
  if (!pass && process.env.NODE_ENV === 'production') return ''

  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(pass || 'planner-open'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('planner-widget-v1'))
  return [...new Uint8Array(sig)].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function isValidWidgetToken(candidate: string | null): Promise<boolean> {
  if (!candidate) return false
  const token = await getWidgetToken()
  if (!token || candidate.length !== token.length) return false
  let diff = 0
  for (let i = 0; i < token.length; i++) diff |= token.charCodeAt(i) ^ candidate.charCodeAt(i)
  return diff === 0
}
