import { NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { sendMessage, getKSTDate, formatDateKey, formatKSTDateLabel } from '@/lib/telegram'

export async function GET(req: Request) {
  const auth = req.headers.get('authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const tomorrow = getKSTDate(1)
  const dayKey = formatDateKey(tomorrow)
  const label = formatKSTDateLabel(tomorrow)

  const { data: items } = await supabase
    .from('plan_items')
    .select('*')
    .eq('level', 'daily')
    .eq('period_key', dayKey)
    .order('sort_order')

  const list = items ?? []

  // 오늘 마감 요약 (업무현황의 "후")
  const todayKey = formatDateKey(getKSTDate(0))
  const { data: todayItems } = await supabase
    .from('plan_items')
    .select('title,status,routine_task_id')
    .eq('level', 'daily')
    .eq('period_key', todayKey)
    .order('sort_order')
  const todayList = todayItems ?? []
  const doneCount = todayList.filter(i => i.status === 'completed').length
  const unfinished = todayList.filter(i => i.status !== 'completed')
  // 일반 업무는 업무현황에서, 필수과업은 필수과업 탭에서 정리한다
  const workLeft = unfinished.filter(i => !i.routine_task_id).length
  const routineLeft = unfinished.length - workLeft

  let text = `🌙 <b>JORANI 저녁 브리핑</b>\n\n`
  if (todayList.length > 0) {
    const rate = Math.round((doneCount / todayList.length) * 100)
    text += `✅ <b>오늘 마감</b>: ${doneCount}/${todayList.length} 완료 (${rate}%)\n`
    if (unfinished.length > 0) {
      unfinished.slice(0, 10).forEach(item => {
        text += `${item.status === 'in_progress' ? '🔵' : '⬜'} ${item.title}\n`
      })
      if (unfinished.length > 10) text += `…외 ${unfinished.length - 10}개\n`
      if (workLeft > 0) text += `→ 업무 ${workLeft}개: 업무현황 "후"에서 내일로 넘기거나 정리하세요\n`
      if (routineLeft > 0) text += `→ 필수과업 ${routineLeft}개: 필수과업 탭에서 체크하세요\n`
    }
    text += `\n`
  }
  text += `📅 내일: ${label}\n\n`

  if (list.length === 0) {
    text += `내일 등록된 일정이 없습니다.\n\n`
    text += `지금 플래너에서 내일 일정을 추가해보세요! 📝`
  } else {
    text += `📋 <b>내일 일정 (${list.length}개)</b>\n`
    list.forEach((item, i) => {
      const check = item.status === 'completed' ? '✅' : '⬜'
      text += `${check} ${i + 1}. ${item.title}\n`
    })
    text += `\n내일도 계획대로 진행해봐요! 💪`
  }

  await sendMessage(text)
  return NextResponse.json({ ok: true, dayKey, total: list.length })
}
