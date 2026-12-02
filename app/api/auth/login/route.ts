import { NextRequest, NextResponse } from 'next/server'

const COOKIE = 'planner_auth'
// 홈 화면 앱·바탕화면 위젯으로 쓰기 좋게 로그인 유지 기간을 180일로
const MAX_AGE = 60 * 60 * 24 * 180

function strip(s: string) {
  return s.replace(/^["']|["']$/g, '').trim()
}

export async function POST(req: NextRequest) {
  const { password } = await req.json()

  const validPass = strip(process.env.AUTH_PASS ?? '')

  if (!validPass) {
    const res = NextResponse.json({ ok: true })
    res.cookies.set(COOKIE, '1', { httpOnly: true, sameSite: 'lax', maxAge: MAX_AGE, path: '/' })
    return res
  }

  if (password !== validPass) {
    return NextResponse.json({ ok: false, error: '비밀번호가 올바르지 않습니다.' }, { status: 401 })
  }

  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE, '1', {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: MAX_AGE,
    path: '/',
  })
  return res
}
