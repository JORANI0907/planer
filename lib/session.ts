// 로그인 쿠키(planner_session): 위조할 수 없게 서명한 쿠키.
// 형식 = <내용>.<서명>. 내용은 {v, iat, exp, pv} 를 base64url 로, 서명은 HMAC-SHA256(PLANNER_SESSION_SECRET, 내용).
// pv 는 AUTH_PASS 의 해시 앞부분이라 비밀번호를 바꾸면 모든 기기의 로그인이 풀린다.
// 미들웨어와 API 라우트 양쪽에서 쓰므로 Web Crypto 만 사용한다.

export const SESSION_COOKIE = 'planner_session'
// 옛 쿠키(planner_auth=1). 더는 받지 않고, 로그인할 때 지운다.
export const LEGACY_COOKIE = 'planner_auth'
// 홈 화면 앱·바탕화면 위젯으로 쓰기 좋게 로그인 유지 기간을 180일로
export const SESSION_MAX_AGE = 60 * 60 * 24 * 180

const DEV_SECRET = 'planner-dev-only-secret'

function strip(s: string) {
  return s.replace(/^["']|["']$/g, '').trim()
}

export function getAuthPass(): string {
  return strip(process.env.AUTH_PASS ?? '')
}

function getSecret(): string {
  return strip(process.env.PLANNER_SESSION_SECRET ?? '')
}

function isProduction(): boolean {
  return process.env.NODE_ENV === 'production'
}

// ok: 설정이 갖춰짐 / open: 로컬 개발에서 비밀번호 없이 열어 둠 / misconfigured: 운영인데 설정이 빠짐(닫힌 채로 실패)
export type AuthState = 'ok' | 'open' | 'misconfigured'

export function authState(): AuthState {
  const pass = getAuthPass()
  if (isProduction()) return pass && getSecret() ? 'ok' : 'misconfigured'
  return pass ? 'ok' : 'open'
}

function toB64url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromB64url(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('bad base64url')
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function hmacKey(usage: 'sign' | 'verify'): Promise<CryptoKey> {
  const secret = getSecret() || (isProduction() ? '' : DEV_SECRET)
  if (!secret) throw new Error('PLANNER_SESSION_SECRET 이 설정되지 않았습니다.')
  return crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage],
  )
}

async function passVersion(): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(getAuthPass()))
  return [...new Uint8Array(digest)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('')
}

// now 는 밀리초
export async function createSessionCookie(now: number = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000)
  const payload = toB64url(new TextEncoder().encode(JSON.stringify({
    v: 1, iat, exp: iat + SESSION_MAX_AGE, pv: await passVersion(),
  })))
  const sig = await crypto.subtle.sign('HMAC', await hmacKey('sign'), new TextEncoder().encode(payload))
  return `${payload}.${toB64url(new Uint8Array(sig))}`
}

// 맞는 쿠키일 때만 true. 어떤 오류든 false(닫힌 쪽으로 실패).
export async function verifySessionCookie(value: string | null | undefined, now: number = Date.now()): Promise<boolean> {
  try {
    if (!value) return false
    const parts = value.split('.')
    if (parts.length !== 2 || !parts[0] || !parts[1]) return false
    const [payload, sig] = parts
    const ok = await crypto.subtle.verify(
      'HMAC', await hmacKey('verify'), fromB64url(sig) as BufferSource, new TextEncoder().encode(payload),
    )
    if (!ok) return false
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)))
    if (data?.v !== 1 || typeof data.exp !== 'number' || typeof data.iat !== 'number') return false
    if (data.exp * 1000 <= now) return false
    return data.pv === await passVersion()
  } catch {
    return false
  }
}
