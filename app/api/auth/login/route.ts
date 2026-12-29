import { NextRequest, NextResponse } from 'next/server'
import {
  LEGACY_COOKIE, SESSION_COOKIE, SESSION_MAX_AGE, authState, createSessionCookie, getAuthPass,
} from '@/lib/session'

export async function POST(req: NextRequest) {
  let password: unknown
  try {
    ({ password } = await req.json())
  } catch {
    return NextResponse.json({ ok: false, error: '요청이 올바르지 않습니다.' }, { status: 400 })
  }

  const state = authState()
  if (state === 'misconfigured') {
    // 운영에서 AUTH_PASS 또는 PLANNER_SESSION_SECRET 이 없으면 로그인을 열어 주지 않는다
    console.error('[login] AUTH_PASS 또는 PLANNER_SESSION_SECRET 이 설정되지 않았습니다.')
    return NextResponse.json({ ok: false, error: '서버 설정이 없습니다.' }, { status: 500 })
  }
  // 로컬 개발에서 비밀번호를 안 정했으면 예전처럼 그냥 통과(쿠키 없이 미들웨어가 연다)
  if (state === 'open') return NextResponse.json({ ok: true })

  if (password !== getAuthPass()) {
    // 비밀번호 맞히기를 늦춘다
    await new Promise(r => setTimeout(r, 1000))
    return NextResponse.json({ ok: false, error: '비밀번호가 올바르지 않습니다.' }, { status: 401 })
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set(SESSION_COOKIE, await createSessionCookie(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: SESSION_MAX_AGE,
    path: '/',
  })
  // 옛 쿠키(planner_auth=1)는 지운다
  res.cookies.set(LEGACY_COOKIE, '', { httpOnly: true, sameSite: 'lax', maxAge: 0, path: '/' })
  return res
}
