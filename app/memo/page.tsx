import { redirect } from 'next/navigation'

// 메모장은 작업 통제(/)의 "전 · 메모" 구역으로 합쳐짐.
export default function MemoRedirect() {
  redirect('/')
}
