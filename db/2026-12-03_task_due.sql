-- 세부 내용(체크리스트)에 선택적 일정(날짜·시간)을 붙인다. 업무현황 접은 카드 미리보기용.
-- 2026-12-03 Supabase MCP 로 적용 완료. 여러 번 실행해도 안전합니다.

alter table plan_item_tasks
  add column if not exists due_date date,
  add column if not exists due_time time;

create index if not exists idx_plan_item_tasks_due_date on plan_item_tasks (due_date);
