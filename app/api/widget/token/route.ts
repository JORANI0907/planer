import { NextResponse } from 'next/server'
import { getWidgetToken } from '@/lib/widget-token'

// 위젯 설정 화면에서 주소를 만들 때 사용. 로그인한 사용자만 접근 가능(미들웨어가 쿠키 검사).
export async function GET() {
  const token = await getWidgetToken()
  if (!token) {
    return NextResponse.json({ error: '설정 없음' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json({ token }, { headers: { 'Cache-Control': 'no-store' } })
}
