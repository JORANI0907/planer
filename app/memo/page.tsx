import { redirect } from 'next/navigation'

// 메모장은 업무현황(/)의 "전 · 메모" 구역으로 합쳐짐.
export default function MemoRedirect() {
  redirect('/')
}
