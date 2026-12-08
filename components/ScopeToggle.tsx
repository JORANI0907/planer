'use client'

import { Briefcase, User } from 'lucide-react'
import { useScope } from '@/lib/scope'
import { SCOPE_CONFIG, SCOPE_ORDER } from '@/lib/types'
import type { PlanScope } from '@/lib/types'

const ICONS: Record<PlanScope, React.ReactNode> = {
  work: <Briefcase size={13} />,
  personal: <User size={13} />,
}

// 업무 ⇄ 개인 전환 토글. 업무현황·필수과업·캘린더 머리에 놓인다.
export function ScopeToggle({ className = '' }: { className?: string }) {
  const { scope, setScope } = useScope()
  return (
    <div
      role="radiogroup"
      aria-label="개인/업무 전환"
      className={`inline-flex items-center gap-0.5 bg-gray-100 rounded-xl p-1 flex-shrink-0 ${className}`}
    >
      {SCOPE_ORDER.map(s => {
        const active = s === scope
        return (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setScope(s)}
            className={`flex items-center gap-1 px-3 min-h-[32px] rounded-lg text-xs font-semibold transition-colors ${
              active ? `${SCOPE_CONFIG[s].active} shadow-sm` : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {ICONS[s]}
            {SCOPE_CONFIG[s].label}
          </button>
        )
      })}
    </div>
  )
}
