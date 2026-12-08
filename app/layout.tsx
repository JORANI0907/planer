import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { LayoutShell } from '@/components/LayoutShell'
import { OpeningAnimation } from '@/components/OpeningAnimation'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: '인생 플래너',
  description: '10년 계획부터 주간 계획까지 체계적으로 관리하는 플래너',
  // 브라우저 탭은 작은 크기 전용 아이콘(favicon.ico · icon.svg)을 쓴다 — 큰 로고를 줄여 쓰면 글자가 뭉개진다
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '16x16 32x32 48x48 64x64' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className={`${inter.className} bg-gray-50 min-h-screen`}>
        <OpeningAnimation />
        <LayoutShell>{children}</LayoutShell>
      </body>
    </html>
  )
}
