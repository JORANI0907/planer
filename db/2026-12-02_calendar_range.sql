-- 캘린더 앱용 컬럼: 여러 날 일정(end_date) + 종료 시간(end_time)
-- Supabase SQL Editor 에서 1회 실행. 여러 번 실행해도 안전합니다.
-- end_date: 'YYYY-MM-DD' (period_key 와 같은 형식, 하루짜리 일정은 null)
-- end_time: 'HH:MM' (시작 시간 scheduled_time 과 짝)

alter table plan_items
  add column if not exists end_date text,
  add column if not exists end_time text;

create index if not exists idx_plan_items_end_date on plan_items (end_date) where end_date is not null;
