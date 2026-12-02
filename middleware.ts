import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { isValidWidgetToken } from '@/lib/widget-token'

const COOKIE = 'planner_auth'

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/api/telegram') ||
    pathname.startsWith('/api/slack') ||
    // 캘린더 구독 주소: 라우트가 주소의 비밀 키를 직접 검사한다
    pathname.startsWith('/api/calendar/feed') ||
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

  const validPass = (process.env.AUTH_PASS ?? '').replace(/^["']|["']$/g, '').trim()
  if (!validPass) return NextResponse.next()

  if (req.cookies.get(COOKIE)?.value === '1') {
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
