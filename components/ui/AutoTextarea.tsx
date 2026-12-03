'use client'

import { useCallback, useEffect, useRef } from 'react'

// 내용 길이에 맞춰 높이가 늘어나는 여러 줄 입력칸.
// PC: Enter = 저장, Shift+Enter = 줄바꿈
// 폰(터치): Enter = 줄바꿈 (Shift 를 쓰기 어려우므로), 저장은 버튼이나 입력칸 밖을 눌러서
export function AutoTextarea({ value, onChange, onSubmit, onBlur, onCancel, placeholder, autoFocus, className }: {
  value: string
  onChange: (v: string) => void
  onSubmit?: () => void
  onBlur?: () => void
  onCancel?: () => void
  placeholder?: string
  autoFocus?: boolean
  className?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const lastWidth = useRef(0)

  // 숨겨진 상태(모바일에서 다른 탭이 열려 있을 때 등)에서는 scrollHeight 가 0 이라
  // 높이가 0px 로 굳어버린다. 보이지 않으면 계산을 건너뛰고 기본 높이(rows=1)를 유지한다.
  const fit = useCallback(() => {
    const el = ref.current
    if (!el || el.offsetParent === null) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [])

  useEffect(() => { fit() }, [value, fit])

  // 탭 전환으로 처음 보이게 되거나 화면 너비가 바뀌면 다시 계산한다
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (el.offsetParent === null) return
      const width = el.clientWidth
      if (width === lastWidth.current) return
      lastWidth.current = width
      fit()
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [fit])

  useEffect(() => {
    if (!autoFocus || !ref.current) return
    ref.current.focus()
    ref.current.setSelectionRange(ref.current.value.length, ref.current.value.length)
  }, [autoFocus])

  return (
    <textarea
      ref={ref}
      value={value}
      rows={1}
      placeholder={placeholder}
      onChange={e => onChange(e.target.value)}
      onBlur={onBlur}
      onKeyDown={e => {
        if (e.key === 'Escape' && onCancel) { onCancel(); return }
        if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || !onSubmit) return
        const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
        if (touch) return
        e.preventDefault()
        onSubmit()
      }}
      className={`w-full resize-none overflow-hidden focus:outline-none ${className ?? ''}`}
    />
  )
}
