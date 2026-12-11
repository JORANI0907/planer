'use client'

import { useEffect, useMemo, useRef } from 'react'
import { DndContext, PointerSensor, TouchSensor, useDraggable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import type { PlanItem } from '@/lib/types'
import {
  DOW, coversDay, fromMin, hm, isTimed, labelOf, layoutSegments, layoutTimed, parseKey, toneOf,
  type Segment, type TimedBox,
} from '@/lib/calendar-utils'
import { getHolidayName } from '@/lib/holidays'

const HOUR_H = 48  // 1시간 높이(px)
const LANE_H = 22
const SNAP_MIN = 15
const GUTTER = 'w-10 sm:w-12 flex-shrink-0'

function AllDayChip({ seg, onOpen }: { seg: Segment; onOpen: (item: PlanItem) => void }) {
  const { item } = seg
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `a:${item.id}`, data: { item, timed: false } })
  const tone = toneOf(item)
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={(e) => { e.stopPropagation(); onOpen(item) }}
      title={item.title}
      style={{
        gridColumn: `${seg.col + 1} / span ${seg.span}`, gridRow: seg.lane + 1, height: LANE_H - 2,
        transform: transform ? `translate3d(${transform.x}px, 0, 0)` : undefined,
        zIndex: isDragging ? 30 : undefined,
      }}
      className={`pointer-events-auto touch-manipulation min-w-0 mx-0.5 px-1.5 text-left text-[11px] leading-5 truncate font-medium ${tone.chip} ${
        seg.startsBefore ? 'rounded-l-none' : 'rounded-l'
      } ${seg.endsAfter ? 'rounded-r-none' : 'rounded-r'} ${item.status === 'completed' ? 'opacity-50 line-through' : ''} ${
        isDragging ? 'shadow-lg' : ''
      }`}
    >
      {labelOf(item)}
    </button>
  )
}

function TimedEvent({ box, onOpen }: { box: TimedBox; onOpen: (item: PlanItem) => void }) {
  const { item } = box
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: `t:${item.id}`, data: { item, timed: true } })
  const tone = toneOf(item)
  const height = Math.max(((box.end - box.start) / 60) * HOUR_H - 2, 18)
  const width = 100 / box.cols
  return (
    <button
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={(e) => { e.stopPropagation(); onOpen(item) }}
      title={item.title}
      style={{
        top: (box.start / 60) * HOUR_H + 1,
        height,
        left: `calc(${box.col * width}% + 1px)`,
        width: `calc(${width}% - 3px)`,
        transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
        zIndex: isDragging ? 30 : 10,
      }}
      className={`absolute touch-manipulation overflow-hidden rounded-md border-l-[3px] px-1 py-0.5 text-left ${tone.chip} ${tone.bar} ${
        item.status === 'completed' ? 'opacity-50' : ''
      } ${isDragging ? 'shadow-xl opacity-90' : ''}`}
    >
      <p className={`text-[11px] font-semibold leading-tight break-words ${item.status === 'completed' ? 'line-through' : ''}`}>
        {labelOf(item)}
      </p>
      {height >= 34 && (
        <p className="text-[10px] opacity-70 leading-tight">
          {fromMin(box.start)}{item.end_time ? `–${hm(item.end_time)}` : ''}
        </p>
      )}
    </button>
  )
}

export function TimeGridView({ days, items, today, now, onOpenItem, onCreate, onMoveItem, onPickDay }: {
  days: string[]
  items: PlanItem[]
  today: string
  now: number
  onOpenItem: (item: PlanItem) => void
  onCreate: (dayKey: string, time: string | null) => void
  onMoveItem: (item: PlanItem, deltaDays: number, deltaMin: number) => void
  onPickDay?: (dayKey: string) => void
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 6 } }),
  )

  // 처음 열 때 아침 7시 근처가 보이도록
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 7 * HOUR_H - 8
  }, [])

  const allDaySegs = useMemo(
    () => layoutSegments(days, items.filter(i => !isTimed(i))),
    [days, items],
  )
  const allDayLanes = allDaySegs.reduce((m, s) => Math.max(m, s.lane + 1), 0)

  const timedByDay = useMemo(
    () => days.map(day => layoutTimed(items.filter(i => isTimed(i) && coversDay(i, day)))),
    [days, items],
  )

  const handleDragEnd = (e: DragEndEvent) => {
    const data = e.active.data.current as { item: PlanItem; timed: boolean } | undefined
    if (!data || !gridRef.current) return
    const colW = gridRef.current.clientWidth / days.length
    const deltaDays = Math.round(e.delta.x / colW)
    const deltaMin = data.timed
      ? Math.round(((e.delta.y / HOUR_H) * 60) / SNAP_MIN) * SNAP_MIN
      : 0
    if (deltaDays !== 0 || deltaMin !== 0) onMoveItem(data.item, deltaDays, deltaMin)
  }

  const nowDate = new Date(now)
  const nowTop = ((nowDate.getHours() * 60 + nowDate.getMinutes()) / 60) * HOUR_H
  const cols = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }

  return (
    <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
      <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden select-none">
        {/* 요일·날짜 */}
        <div className="flex border-b border-gray-200">
          <div className={GUTTER} />
          <div className="flex-1 grid" style={cols}>
            {days.map(day => {
              const date = parseKey(day)
              const dow = date.getDay()
              const holiday = getHolidayName(day)
              const isToday = day === today
              const color = holiday || dow === 0 ? 'text-red-500' : dow === 6 ? 'text-blue-500' : 'text-gray-700'
              return (
                <button
                  key={day}
                  onClick={() => onPickDay?.(day)}
                  className="py-1.5 flex flex-col items-center min-w-0 hover:bg-gray-50"
                >
                  <span className={`text-[11px] font-medium ${color}`}>{DOW[dow]}</span>
                  <span className={`text-sm font-semibold w-7 h-7 flex items-center justify-center rounded-full ${
                    isToday ? 'bg-blue-600 text-white' : color
                  }`}>{date.getDate()}</span>
                  {holiday && <span className="text-[9px] text-red-500 truncate max-w-full px-0.5">{holiday}</span>}
                </button>
              )
            })}
          </div>
        </div>

        {/* 시간 없는 일정 · 여러 날 일정 */}
        <div className="flex border-b border-gray-200">
          <div className={`${GUTTER} text-[10px] text-gray-400 text-right pr-1.5 pt-1.5`}>종일</div>
          <div className="flex-1 relative" style={{ minHeight: Math.max(allDayLanes, 1) * LANE_H + 6 }}>
            <div className="absolute inset-0 grid" style={cols}>
              {days.map(day => (
                <div
                  key={day}
                  onClick={() => onCreate(day, null)}
                  className="border-l border-gray-100 cursor-pointer hover:bg-gray-50"
                />
              ))}
            </div>
            <div className="relative grid pointer-events-none py-[3px]" style={{ ...cols, gridAutoRows: LANE_H }}>
              {allDaySegs.map(seg => <AllDayChip key={seg.item.id} seg={seg} onOpen={onOpenItem} />)}
            </div>
          </div>
        </div>

        {/* 시간표 */}
        <div ref={scrollRef} className="overflow-y-auto" style={{ height: 'max(420px, calc(100vh - 330px))' }}>
          <div className="flex" style={{ height: 24 * HOUR_H }}>
            <div className={`${GUTTER} relative`}>
              {Array.from({ length: 23 }, (_, i) => (
                <span
                  key={i}
                  className="absolute right-1.5 text-[10px] text-gray-400 -translate-y-1/2"
                  style={{ top: (i + 1) * HOUR_H }}
                >{i + 1}시</span>
              ))}
            </div>
            <div ref={gridRef} className="flex-1 grid relative" style={cols}>
              {days.map((day, di) => (
                <div
                  key={day}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect()
                    const min = Math.floor(((e.clientY - rect.top) / HOUR_H) * 2) * 30
                    onCreate(day, fromMin(min))
                  }}
                  className={`relative border-l border-gray-100 cursor-pointer ${day === today ? 'bg-blue-50/30' : ''}`}
                  style={{
                    backgroundImage: 'linear-gradient(to bottom, #f3f4f6 1px, transparent 1px)',
                    backgroundSize: `100% ${HOUR_H}px`,
                  }}
                >
                  {timedByDay[di].map(box => <TimedEvent key={box.item.id} box={box} onOpen={onOpenItem} />)}
                  {day === today && (
                    <div className="absolute inset-x-0 z-20 pointer-events-none flex items-center" style={{ top: nowTop }}>
                      <span className="w-2 h-2 -ml-1 rounded-full bg-red-500" />
                      <span className="flex-1 h-px bg-red-500" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </DndContext>
  )
}
