'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { DEFAULT_SCOPE, isPlanScope, otherScope } from './types'
import type { PlanScope } from './types'

// 개인/업무 전환 상태. 브라우저에 저장되어 다음 방문에도 유지되고,
// 분할 보기(iframe)나 다른 탭에서 바꾸면 storage 이벤트로 같이 바뀐다.
const STORAGE_KEY = 'planner-scope'

export function readStoredScope(raw: string | null): PlanScope {
  return isPlanScope(raw) ? raw : DEFAULT_SCOPE
}

interface ScopeContextValue {
  scope: PlanScope
  // 저장된 값을 읽기 전(첫 렌더)에는 false. 데이터 조회는 true 가 된 뒤에 한다
  ready: boolean
  setScope: (next: PlanScope) => void
  toggleScope: () => void
}

const ScopeContext = createContext<ScopeContextValue | null>(null)

export function ScopeProvider({ children }: { children: React.ReactNode }) {
  const [scope, setScopeState] = useState<PlanScope>(DEFAULT_SCOPE)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      setScopeState(readStoredScope(localStorage.getItem(STORAGE_KEY)))
    } catch {
      // 저장소를 못 쓰는 환경이면 기본값 유지
    }
    setReady(true)

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setScopeState(readStoredScope(e.newValue))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const setScope = useCallback((next: PlanScope) => {
    setScopeState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // 저장 실패해도 현재 세션에서는 전환된다
    }
  }, [])

  const toggleScope = useCallback(() => setScope(otherScope(scope)), [scope, setScope])

  const value = useMemo(() => ({ scope, ready, setScope, toggleScope }), [scope, ready, setScope, toggleScope])

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>
}

export function useScope(): ScopeContextValue {
  const ctx = useContext(ScopeContext)
  if (!ctx) throw new Error('useScope 는 ScopeProvider 안에서만 사용할 수 있습니다')
  return ctx
}
