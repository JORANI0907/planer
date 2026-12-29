import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { isValidWidgetToken } from '@/lib/widget-token'
import { SESSION_COOKIE, authState, verifySessionCookie } from '@/lib/session'

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/slack') ||
    // 캘린더 구독 주소: 라우트가 주소의 비밀 키를 직접 검사한다
    pathname.startsWith('/api/calendar/feed') ||
    // 서버 통로: 라우트가 서명 쿠키 또는 위젯 열쇠를 직접 검사한다 (쿠키 없는 위젯 요청이 로그인으로 돌려보내지면 안 됨)
    pathname.startsWith('/api/sb') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/icon.png' ||
    pathname === '/logo.png' ||
    pathname.endsWith('.svg') ||
    pathname.endsWith('.ico') ||
    pathname.endsWith('.png')
  ) {
    return NextResponse.next()
  }

  // 로컬 개발에서 비밀번호를 안 정했을 때만 연다. 운영에서 설정이 빠졌으면 열지 않고 로그인으로 보낸다(로그인 라우트가 500 으로 알림)
  const state = authState()
  if (state === 'open') return NextResponse.next()

  if (state === 'ok' && await verifySessionCookie(req.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.next()
  }

  // 위젯 미니 화면: 로그인 쿠키가 없는 곳(홈 화면 위젯 앱 등)에서는 주소의 비밀 키로 통과
  if (pathname === '/widget' && await isValidWidgetToken(req.nextUrl.searchParams.get('k'))) {
    return NextResponse.next()
  }

  const loginUrl = new URL('/login', req.url)
  loginUrl.searchParams.set('from', pathname)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
