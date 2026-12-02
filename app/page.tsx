'use client'

import { useState } from 'react'
import { Calendar } from 'lucide-react'
import { getCurrentYear, getCurrentQuarter, getCurrentMonth } from '@/lib/types'
import { DashboardCalendar } from '@/components/DashboardCalendar'
import { ControlBoard } from '@/components/control/ControlBoard'

const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토']

// 작업 통제 — 대시보드 + 메모장을 합친 전·중·후 보드
export default function ControlPage() {
  const today = new Date()
  const [showCalendar, setShowCalendar] = useState(false)

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-400 mb-1">
            {getCurrentYear()}년 {getCurrentMonth()}월 {today.getDate()}일 {DAY_NAMES[today.getDay()]}요일 · {getCurrentQuarter()}분기
          </p>
          <h1 className="text-2xl font-bold text-gray-900">작업 통제</h1>
        </div>
        <button
          onClick={() => setShowCalendar(v => !v)}
          title="캘린더 보기"
          className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium transition-all ${
            showCalendar ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
          }`}
        >
          <Calendar size={15} />
          <span>캘린더</span>
        </button>
      </div>

      {showCalendar ? (
        <div className="max-w-2xl mx-auto"><DashboardCalendar /></div>
      ) : (
        <ControlBoard />
      )}
    </div>
  )
}
