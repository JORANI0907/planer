import type { MetadataRoute } from 'next'

// 폰 "홈 화면에 추가" / PC "앱으로 설치" 를 위한 설치 정보
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '인생 플래너',
    short_name: '플래너',
    description: '업무현황 · 캘린더 · 장기계획',
    start_url: '/',
    display: 'standalone',
    background_color: '#f9fafb',
    theme_color: '#2563eb',
    lang: 'ko',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
    shortcuts: [
      { name: '캘린더', url: '/calendar' },
      { name: '미니 달력', url: '/widget' },
    ],
  }
}
