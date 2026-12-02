'use client'

import { useEffect, useRef } from 'react'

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

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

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
