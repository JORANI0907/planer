'use client'

import Link from 'next/link'
import { Calendar } from 'lucide-react'
import { getCurrentYear, getCurrentQuarter, getCurrentMonth } from '@/lib/types'
import { ControlBoard } from '@/components/control/ControlBoard'
import { ScopeToggle } from '@/components/ScopeToggle'

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토']

// 업무현황 — 대시보드 + 메모장을 합친 전·중·후 보드
// 머리의 토글로 개인/업무 저장소를 전환한다 (필수과업·캘린더와 같은 토글)
export default function ControlPage() {
  const today = new Date()

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-4 flex items-end justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="text-sm text-gray-400 mb-1">
            {getCurrentYear()}년 {getCurrentMonth()}월 {today.getDate()}일 {DAY_NAMES[today.getDay()]}요일 · {getCurrentQuarter()}분기
          </p>
          <h1 className="text-2xl font-bold text-gray-900">업무현황</h1>
        </div>
        <div className="flex items-center gap-2 ml-auto">
          <ScopeToggle />
          <Link
            href="/calendar"
            className="flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium bg-gray-100 text-gray-600 hover:bg-gray-200 transition-all"
          >
            <Calendar size={15} />
            <span>캘린더</span>
          </Link>
        </div>
      </div>

      <ControlBoard />
    </div>
  )
}
