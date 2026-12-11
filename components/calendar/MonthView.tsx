'use client'

import { useMemo, useState } from 'react'
import {
  DndContext, DragOverlay, PointerSensor, TouchSensor, pointerWithin,
  useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core'
import type { PlanItem } from '@/lib/types'
import { DOW, diffDays, hm, labelOf, layoutSegments, parseKey, toneOf, type Segment } from '@/lib/calendar-utils'
import { getHolidayName } from '@/lib/holidays'

const LANE_H = 20 // 일정 한 줄 높이(px)
const HEAD_H = 26 // 날짜 숫자 영역 높이(px)

function EventChip({ seg, weekIdx, onOpen }: { seg: Segment; weekIdx: number; onOpen: (item: PlanItem) => void }) {
  const { item } = seg
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${item.id}@${weekIdx}`,
    data: { item, col: seg.col },
  })
  const tone = toneOf(item)
  const done = item.status === 'completed'
  const time = seg.span === 1 && !seg.startsBefore ? hm(item.scheduled_time) : null
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={(e) => { e.stopPropagation(); onOpen(item) }}
      style={{ gridColumn: `${seg.col + 1} / span ${seg.span}`, gridRow: seg.lane + 1, height: LANE_H - 2 }}
      title={item.title}
      className={`pointer-events-auto touch-manipulation min-w-0 mx-0.5 px-1 text-left text-[11px] leading-[18px] truncate font-medium ${tone.chip} ${
        seg.startsBefore ? 'rounded-l-none' : 'rounded-l'
      } ${seg.endsAfter ? 'rounded-r-none' : 'rounded-r'} ${done ? 'opacity-50 line-through' : ''} ${
        isDragging ? 'opacity-30' : ''
      }`}
    >
      {time && <span className="opacity-70 mr-0.5 hidden sm:inline">{time}</span>}
      {labelOf(item)}
    </button>
  )
}

function DayCell({ dayKey, inMonth, isToday, isSelected, hidden, onSelect }: {
  dayKey: string
  inMonth: boolean
  isToday: boolean
  isSelected: boolean
  hidden: number
  onSelect: (key: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: dayKey })
  const date = parseKey(dayKey)
  const dow = date.getDay()
  const holiday = getHolidayName(dayKey)
  const numColor = isToday
    ? 'bg-blue-600 text-white'
    : holiday || dow === 0 ? 'text-red-500' : dow === 6 ? 'text-blue-500' : 'text-gray-800'
  return (
    <div
      ref={setNodeRef}
      onClick={() => onSelect(dayKey)}
      className={`relative border-r border-gray-100 last:border-r-0 cursor-pointer transition-colors ${
        isOver ? 'bg-blue-100/70' : isSelected ? 'bg-blue-50' : 'hover:bg-gray-50'
      } ${inMonth ? '' : 'bg-gray-50/60'}`}
    >
      <div className="flex items-center gap-1 px-1 overflow-hidden" style={{ height: HEAD_H }}>
        <span className={`text-xs w-5 h-5 flex-shrink-0 flex items-center justify-center rounded-full font-medium ${numColor} ${
          inMonth ? '' : 'opacity-40'
        }`}>
          {date.getDate()}
        </span>
        {holiday && (
          <span className={`text-[9px] text-red-500 truncate ${inMonth ? '' : 'opacity-40'}`}>{holiday}</span>
        )}
      </div>
      {hidden > 0 && (
        <span className="absolute bottom-0.5 left-1 text-[10px] font-medium text-gray-500">+{hidden}</span>
      )}
    </div>
  )
}

export function MonthView({ weeks, monthKey, items, today, selectedDay, onSelectDay, onOpenItem, onMoveItem }: {
  weeks: string[][]
  monthKey: string // 'YYYY-MM' — 이번 달이 아닌 날짜를 흐리게
  items: PlanItem[]
  today: string
  selectedDay: string | null
  onSelectDay: (key: string) => void
  onOpenItem: (item: PlanItem) => void
  onMoveItem: (item: PlanItem, deltaDays: number) => void
}) {
  const [dragging, setDragging] = useState<PlanItem | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 6 } }),
  )

  // 주 수에 따라 한 칸에 보여줄 줄 수 조절 (6주인 달은 한 줄 덜)
  const maxLanes = weeks.length >= 6 ? 3 : 4

  const layout = useMemo(() => weeks.map(week => {
    const segs = layoutSegments(week, items)
    const hidden = week.map(() => 0)
    for (const seg of segs) {
      if (seg.lane >= maxLanes) for (let c = seg.col; c < seg.col + seg.span; c++) hidden[c]++
    }
    return { segs: segs.filter(s => s.lane < maxLanes), hidden }
  }), [weeks, items, maxLanes])

  const handleDragStart = (e: DragStartEvent) => {
    setDragging((e.active.data.current as { item: PlanItem } | undefined)?.item ?? null)
  }
  const handleDragEnd = (e: DragEndEvent) => {
    setDragging(null)
    const data = e.active.data.current as { item: PlanItem; col: number } | undefined
    if (!data || !e.over) return
    const weekIdx = Number(String(e.active.id).split('@')[1])
    const grabbedDay = weeks[weekIdx]?.[data.col]
    if (!grabbedDay) return
    const delta = diffDays(grabbedDay, String(e.over.id))
    if (delta !== 0) onMoveItem(data.item, delta)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden select-none">
        <div className="grid grid-cols-7 border-b border-gray-200">
          {DOW.map((d, i) => (
            <div key={d} className={`text-center text-xs font-semibold py-1.5 ${
              i === 0 ? 'text-red-400' : i === 6 ? 'text-blue-400' : 'text-gray-400'
            }`}>{d}</div>
          ))}
        </div>
        {weeks.map((week, wi) => (
          <div
            key={week[0]}
            className="relative border-b border-gray-100 last:border-b-0"
            style={{ height: HEAD_H + maxLanes * LANE_H + 16 }}
          >
            <div className="absolute inset-0 grid grid-cols-7">
              {week.map((key, ci) => (
                <DayCell
                  key={key}
                  dayKey={key}
                  inMonth={key.startsWith(monthKey)}
                  isToday={key === today}
                  isSelected={key === selectedDay}
                  hidden={layout[wi].hidden[ci]}
                  onSelect={onSelectDay}
                />
              ))}
            </div>
            <div
              className="absolute inset-x-0 grid grid-cols-7 pointer-events-none"
              style={{ top: HEAD_H, gridAutoRows: LANE_H }}
            >
              {layout[wi].segs.map(seg => (
                <EventChip key={`${seg.item.id}@${wi}`} seg={seg} weekIdx={wi} onOpen={onOpenItem} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragging && (
          <div className={`px-2 py-0.5 rounded text-[11px] font-medium shadow-lg max-w-[160px] truncate ${toneOf(dragging).chip}`}>
            {labelOf(dragging)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
