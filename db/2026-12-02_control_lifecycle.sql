-- 작업 통제 페이지(전·중·후)용 컬럼 + 자동 시각 기록 트리거
-- Supabase SQL Editor 에서 1회 실행. 여러 번 실행해도 안전합니다.

alter table plan_items
  add column if not exists started_at   timestamptz,
  add column if not exists completed_at timestamptz,
  add column if not exists result_note  text;

-- 상태가 바뀔 때 시작/완료 시각을 DB가 직접 기록한다.
-- (어느 화면에서 상태를 바꾸든 동일하게 기록되도록 앱이 아닌 트리거에서 처리)
create or replace function plan_items_lifecycle() returns trigger
language plpgsql as $$
declare
  prev_status text := null;
begin
  if tg_op = 'UPDATE' then
    prev_status := old.status::text;
  end if;

  if new.status::text = 'in_progress' then
    if prev_status is distinct from 'in_progress' and new.started_at is null then
      new.started_at := now();
    end if;
  elsif new.status::text = 'pending' then
    new.started_at := null;
  end if;

  if new.status::text = 'completed' then
    if prev_status is distinct from 'completed' then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  else
    new.completed_at := null;
  end if;

  return new;
end $$;

drop trigger if exists trg_plan_items_lifecycle on plan_items;
create trigger trg_plan_items_lifecycle
  before insert or update on plan_items
  for each row execute function plan_items_lifecycle();

create index if not exists idx_plan_items_completed_at on plan_items (completed_at);
