-- 업무현황·필수과업·캘린더를 "개인 / 업무" 두 저장소로 나누는 컬럼
-- 2026-12-09 Supabase MCP 로 적용 완료. 여러 번 실행해도 안전합니다.
--
-- scope: 'personal'(개인) | 'work'(업무)
-- - 기존 일정·메모는 모두 'work' 로 시작한다 (화면의 "개인으로 보내기" 로 옮길 수 있음)
-- - 필수과업이 만든 일정은 과업의 카테고리(개인/업무)를 그대로 따른다

alter table plan_items
  add column if not exists scope text not null default 'work';

alter table plan_items drop constraint if exists plan_items_scope_check;
alter table plan_items
  add constraint plan_items_scope_check check (scope in ('personal', 'work'));

-- 필수과업에서 생성된 일정 되채우기 (routine_tasks.category → scope)
update plan_items p
set scope = case r.category when '개인' then 'personal' else 'work' end
from routine_tasks r
where p.routine_task_id = r.id
  and p.scope is distinct from case r.category when '개인' then 'personal' else 'work' end;

-- 업무현황·캘린더 조회는 항상 scope + level 로 걸러진다
create index if not exists idx_plan_items_scope_level on plan_items (scope, level);
