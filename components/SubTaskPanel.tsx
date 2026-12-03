'use client'

import { useState, useEffect, useMemo } from 'react'
import { CalendarDays, Clock } from 'lucide-react'
import { DndContext, closestCenter, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { getTasksForItem, createTask, updateTask, deleteTask } from '@/lib/api'
import type { PlanItemTask, TaskScheduleFields } from '@/lib/types'
import { effectiveSchedule, parseTaskSchedule, formatSchedule, todayKey } from '@/lib/task-schedule'
import { AutoTextarea } from '@/components/ui/AutoTextarea'

export function SortableRow({ id, children }: { id: string; children: (handle: React.ReactNode) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: isDragging ? 'relative' as const : undefined,
    zIndex: isDragging ? 50 : undefined,
  }
  const handle = (
    <button
      {...attributes}
      {...listeners}
      className="touch-none cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 flex-shrink-0 select-none px-0.5"
      title="드래그하여 순서 변경"
    >⠿</button>
  )
  return <div ref={setNodeRef} style={style}>{children(handle)}</div>
}

// 일정 칩 색: 지난 날짜 빨강, 오늘 파랑, 미래 회색
export function scheduleTone(date: string, today: string): string {
  if (date < today) return 'bg-red-50 text-red-600'
  if (date === today) return 'bg-blue-50 text-blue-700'
  return 'bg-gray-100 text-gray-600'
}

// ─── 한 줄 편집기: 글 + 날짜·시간 ─────────────────────────────
interface Draft { title: string; date: string; time: string; dateTouched: boolean }

function TaskEditor({ draft, onChange, onSave, onCancel }: {
  draft: Draft
  onChange: (next: Draft) => void
  onSave: () => void
  onCancel: () => void
}) {
  const field = 'bg-transparent text-[11px] focus:outline-none'
  const chip = 'flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600'
  return (
    <div
      className="flex-1 min-w-0 space-y-1.5"
      // 날짜·시간 칸으로 포커스가 옮겨가는 동안에는 저장하지 않고, 편집 영역 밖으로 나갈 때만 저장
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onSave() }}
    >
      <AutoTextarea
        autoFocus
        value={draft.title}
        onChange={title => onChange({ ...draft, title })}
        onSubmit={onSave}
        onCancel={onCancel}
        className="text-xs leading-relaxed border border-blue-300 rounded px-1.5 py-0.5 bg-white"
      />
      <div className="flex items-center gap-1.5 flex-wrap">
        <label className={chip}>
          <CalendarDays size={11} />
          <input
            type="date"
            value={draft.date}
            onChange={e => onChange({ ...draft, date: e.target.value, dateTouched: true })}
            className={`${field} w-[104px]`}
          />
        </label>
        {draft.date && (
          <label className={chip}>
            <Clock size={11} />
            <input
              type="time"
              value={draft.time}
              onChange={e => onChange({ ...draft, time: e.target.value, dateTouched: true })}
              className={field}
            />
          </label>
        )}
        {draft.date && (
          <button
            type="button"
            onClick={() => onChange({ ...draft, date: '', time: '', dateTouched: true })}
            className="text-[11px] text-gray-400 hover:text-red-500 px-1"
          >일정 지움</button>
        )}
        <button
          type="button"
          onClick={onSave}
          className="ml-auto text-[11px] font-medium px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100"
        >저장</button>
      </div>
    </div>
  )
}

// ─── 세부 내용 패널 ──────────────────────────────────────────
export function SubTaskPanel({ itemId, autoFocus = true, initialTasks, onTasksChange }: {
  itemId: string
  autoFocus?: boolean
  // 부모가 이미 가져온 목록을 넘기면 다시 불러오지 않고, 바뀔 때마다 알려준다
  initialTasks?: PlanItemTask[]
  onTasksChange?: (tasks: PlanItemTask[]) => void
}) {
  const [tasks, setTasks] = useState<PlanItemTask[]>(initialTasks ?? [])
  const [loaded, setLoaded] = useState(!!initialTasks)
  const [newTitle, setNewTitle] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>({ title: '', date: '', time: '', dateTouched: false })
  const [error, setError] = useState<string | null>(null)
  const today = useMemo(() => todayKey(), [])

  useEffect(() => { if (initialTasks) setTasks(initialTasks) }, [initialTasks])

  useEffect(() => {
    if (loaded) return
    getTasksForItem(itemId)
      .then(t => { setTasks(t); setLoaded(true) })
      .catch(err => { console.error('[subtask load]', err); setError('세부 내용을 불러오지 못했습니다.') })
  }, [loaded, itemId])

  const commit = (next: PlanItemTask[]) => { setTasks(next); onTasksChange?.(next) }

  const taskSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  const run = async (label: string, work: () => Promise<void>) => {
    try { await work(); setError(null) }
    catch (err) { console.error(`[subtask ${label}]`, err); setError('저장에 실패했습니다. 다시 시도해주세요.') }
  }

  // 새 줄: 글에 날짜가 있으면 자동으로 일정으로 저장
  const handleAdd = () => {
    const t = newTitle.trim()
    if (!t) return
    const parsed = parseTaskSchedule(t, today)
    const schedule: Partial<TaskScheduleFields> = parsed ? { due_date: parsed.date, due_time: parsed.time } : {}
    run('add', async () => {
      const task = await createTask(itemId, t, tasks.length, schedule)
      commit([...tasks, task])
      setNewTitle('')
    })
  }

  const handleToggle = (task: PlanItemTask) => run('toggle', async () => {
    const updated = await updateTask(task.id, { is_completed: !task.is_completed })
    commit(tasks.map(t => t.id === updated.id ? updated : t))
  })

  const handleDelete = (id: string) => run('delete', async () => {
    await deleteTask(id)
    commit(tasks.filter(t => t.id !== id))
  })

  const startEdit = (task: PlanItemTask) => {
    const s = effectiveSchedule(task, today)
    setEditingId(task.id)
    setDraft({ title: task.title, date: s?.date ?? '', time: s?.time ?? '', dateTouched: false })
  }

  const finishEdit = (task: PlanItemTask) => {
    const title = draft.title.trim() || task.title
    // 날짜를 직접 안 건드렸으면 바뀐 글에서 다시 읽는다
    const parsed = draft.dateTouched ? null : parseTaskSchedule(title, today)
    const date = draft.dateTouched ? draft.date : (task.due_date ?? parsed?.date ?? '')
    const time = draft.dateTouched ? draft.time : (task.due_date ? (task.due_time?.slice(0, 5) ?? '') : (parsed?.time ?? ''))
    const changed = title !== task.title || (date || null) !== (task.due_date ?? null) || (time || null) !== (task.due_time?.slice(0, 5) ?? null)
    setEditingId(null)
    if (!changed) return
    run('rename', async () => {
      const updated = await updateTask(task.id, { title, due_date: date || null, due_time: date && time ? time : null })
      commit(tasks.map(t => t.id === updated.id ? updated : t))
    })
  }

  const handleTaskDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIdx = tasks.findIndex(t => t.id === active.id)
    const newIdx = tasks.findIndex(t => t.id === over.id)
    const reordered = arrayMove(tasks, oldIdx, newIdx).map((t, idx) => ({ ...t, sort_order: idx }))
    commit(reordered)
    run('reorder', async () => {
      await Promise.all(reordered.map(task => updateTask(task.id, { sort_order: task.sort_order })))
    })
  }

  if (!loaded && !error) return <div className="px-4 py-3 text-xs text-gray-400">불러오는 중...</div>

  return (
    <div className="mx-3 mb-3 bg-gray-50 rounded-xl p-3 border border-gray-100">
      <p className="text-xs font-semibold text-gray-500 mb-2">세부 내용</p>

      {tasks.length === 0 && (
        <p className="text-xs text-gray-400 mb-2">세부 내용을 추가하세요 · 글에 &ldquo;12월 3일 20시&rdquo;처럼 쓰면 일정으로 표시됩니다</p>
      )}
      {error && <p className="text-[11px] text-red-500 mb-2">{error}</p>}

      <div className="space-y-1.5 mb-2">
        <DndContext sensors={taskSensors} collisionDetection={closestCenter} onDragEnd={handleTaskDragEnd}>
          <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
            {tasks.map(task => {
              const schedule = effectiveSchedule(task, today)
              const editing = editingId === task.id
              return (
                <SortableRow key={task.id} id={task.id}>
                  {(handle) => (
                    <div className="group flex items-start gap-2">
                      {handle}
                      <button
                        onClick={() => handleToggle(task)}
                        className={`w-4 h-4 mt-0.5 rounded border-2 flex-shrink-0 flex items-center justify-center transition-all ${
                          task.is_completed ? 'bg-gray-500 border-gray-500' : 'border-gray-300 hover:border-gray-600'
                        }`}
                      >
                        {task.is_completed && (
                          <svg viewBox="0 0 10 10" fill="none" className="w-2.5 h-2.5">
                            <path d="M1.5 5l2.5 2.5 4.5-4.5" stroke="white" strokeWidth="2" strokeLinecap="round"/>
                          </svg>
                        )}
                      </button>
                      {editing ? (
                        <TaskEditor draft={draft} onChange={setDraft} onSave={() => finishEdit(task)} onCancel={() => setEditingId(null)} />
                      ) : (
                        <div className="flex-1 min-w-0">
                          <span className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${task.is_completed ? 'line-through text-gray-400' : 'text-gray-700'}`}>
                            {task.title}
                          </span>
                          {schedule && !task.is_completed && (
                            <button
                              onClick={() => startEdit(task)}
                              title="일정 수정"
                              className={`ml-1.5 inline-flex items-center gap-0.5 align-middle text-[10px] font-medium px-1.5 py-0.5 rounded-full ${scheduleTone(schedule.date, today)}`}
                            >
                              <CalendarDays size={9} />{formatSchedule(schedule)}
                            </button>
                          )}
                        </div>
                      )}
                      {!task.is_completed && !editing && (
                        <button
                          onClick={() => startEdit(task)}
                          className="md:opacity-0 md:group-hover:opacity-100 text-gray-300 hover:text-blue-400 text-xs px-1"
                        >✎</button>
                      )}
                      {!editing && (
                        <button
                          onClick={() => handleDelete(task.id)}
                          className="md:opacity-0 md:group-hover:opacity-100 text-gray-300 hover:text-red-400 text-xs px-1"
                        >✕</button>
                      )}
                    </div>
                  )}
                </SortableRow>
              )
            })}
          </SortableContext>
        </DndContext>
      </div>

      <div className="flex items-end gap-1.5">
        <AutoTextarea
          autoFocus={autoFocus}
          value={newTitle}
          onChange={setNewTitle}
          onSubmit={handleAdd}
          placeholder="세부 내용 입력 (여러 줄 가능)"
          className="flex-1 text-xs leading-relaxed border border-gray-200 rounded-lg px-2.5 py-1.5 focus:ring-1 focus:ring-blue-300 bg-white"
        />
        <button
          onClick={handleAdd}
          disabled={!newTitle.trim()}
          className="text-xs bg-gray-700 text-white rounded-lg px-3 py-1.5 disabled:opacity-40"
        >
          추가
        </button>
      </div>
    </div>
  )
}
