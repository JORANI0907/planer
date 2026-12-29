// 서버 통로 허용 규칙(lib/planner-tables.ts) 테스트
// 실행: npm test   (Node 24 는 .ts 를 바로 읽는다)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PLANNER_TABLES, checkProxyRequest, extractEmbedNames, forwardQuery, isAllowedProfile, isSameSiteWrite,
} from '../lib/planner-tables.ts'

const check = (table, method = 'GET', query = '', widget = false) =>
  checkProxyRequest({ path: Array.isArray(table) ? table : [table], method, query, widget })
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r))
const no = (r, status) => { assert.equal(r.ok, false); if (status) assert.equal(r.status, status, r.reason) }

test('허용 표는 26개이고 모두 통과한다', () => {
  assert.equal(PLANNER_TABLES.length, 26)
  assert.equal(new Set(PLANNER_TABLES).size, 26)
  for (const t of PLANNER_TABLES) ok(check(t))
})

test('관리 앱 표·rpc·그 밖의 경로는 거부한다', () => {
  no(check('customers'), 404)
  no(check('users'), 404)
  no(check(['rpc', 'get_profile_id_by_phone']), 404)
  no(check('rpc'), 404)
  no(check([]), 404)
  no(check(['plan_items', 'x']), 404)
  no(check(''), 404)
  no(check('PLAN_ITEMS'), 404)
  no(check('plan_items', 'PUT'), 405)
})

test('끼워 읽기 이름 뽑기: 별칭·힌트·중첩·따옴표', () => {
  assert.deepEqual(extractEmbedNames('*'), [])
  assert.deepEqual(extractEmbedNames('id,title'), [])
  assert.deepEqual(extractEmbedNames('*,plan_items(*)'), ['plan_items'])
  assert.deepEqual(extractEmbedNames('*,x:users(*)'), ['users'])
  assert.deepEqual(extractEmbedNames('*,plan_items!fk(*,customers(*))'), ['plan_items', 'customers'])
  assert.deepEqual(extractEmbedNames('*, "customers" (*)'), ['customers'])
  assert.deepEqual(extractEmbedNames('a::text,b'), [])
})

test('지금 쓰는 끼워 읽기 3개는 허용한다', () => {
  ok(check('plan_mappings', 'GET', 'select=*,plan_items(*)'))
  ok(check('life_goal_annual_mappings', 'GET', 'select=*,life_goals(*)'))
  ok(check('fitness_split_exercises', 'GET', 'select=*,fitness_exercises(*)'))
})

test('허용 목록 밖 표를 끼워 읽으면 거부한다', () => {
  no(check('plan_items', 'GET', 'select=*,customers(*)'), 403)
  no(check('plan_items', 'GET', 'select=*,x:users(*)'), 403)
  no(check('plan_items', 'GET', 'select=*,plan_items!fk(*,customers(*))'), 403)
  no(check('plan_items', 'GET', 'select=*,customers!inner(id)'), 403)
  no(check('plan_items', 'GET', 'select=*,"customers"(id)'), 403)
  no(check('plan_items', 'PATCH', 'select=*,customers(*)'), 403)
  no(check('plan_items', 'GET', new URLSearchParams([['select', '*,customers(*)']])), 403)
})

test('order·필터로 다른 표를 가리키는 요청도 거부한다', () => {
  no(check('plan_items', 'GET', 'order=customers(name)'), 403)
  no(check('plan_items', 'GET', 'order=sort_order.asc,customers(name).desc'), 403)
  no(check('plan_items', 'GET', 'customers.name=eq.x'), 403)
  no(check('plan_items', 'GET', 'not.customers.name=eq.x'), 403)
  no(check('plan_items', 'GET', 'customers.or=(a.eq.1,b.eq.2)'), 403)
  no(check('plan_items', 'GET', 'or=(title.eq.a,customers.name.eq.x)'), 403)
  no(check('plan_items', 'GET', 'and=(title.eq.a,or(users.role.eq.admin,id.eq.1))'), 403)
  no(check('plan_items', 'GET', 'or=(title.eq.a,customers.name.not.eq.x)'), 403)
  no(check('plan_items', 'GET', 'not.or=(customers.name.eq.x)'), 403)
})

test('지금 쓰는 or·order·필터는 허용한다', () => {
  ok(check('plan_items', 'GET', 'select=*&level=eq.daily&period_key=lte.2026-12-31&or=(period_key.gte.2026-01-01,end_date.gte.2026-01-01)&order=period_key&order=sort_order'))
  ok(check('plan_items', 'GET', 'order=sort_order.asc.nullslast&limit=10&offset=0'))
  ok(check('plan_items', 'GET', 'id=in.(1,2,3)&title=ilike.*a.b*'))
  ok(check('plan_items', 'GET', 'or=(a.in.(1.5,2.5),b.is.null)'))
  ok(check('plan_mappings', 'POST', 'on_conflict=a,b'))
  ok(check('plan_mappings', 'GET', 'plan_items.title=eq.x&select=*,plan_items(*)'))
})

test('위젯 열쇠: 두 표만, GET·HEAD·POST·PATCH 만, 끼워 읽기 없음', () => {
  ok(check('plan_items', 'GET', 'select=*', true))
  ok(check('plan_items', 'HEAD', '', true))
  ok(check('plan_items', 'POST', '', true))
  ok(check('plan_items', 'PATCH', 'id=eq.1', true))
  ok(check('plan_item_tasks', 'PATCH', 'id=eq.1', true))
  no(check('plan_items', 'DELETE', 'id=eq.1', true), 403)
  no(check('plan_item_tasks', 'DELETE', 'id=eq.1', true), 403)
  no(check('fitness_sets', 'GET', '', true), 403)
  no(check('thought_nodes', 'GET', '', true), 403)
  no(check('customers', 'GET', '', true), 404)
  no(check('plan_items', 'GET', 'select=*,plan_item_tasks(*)', true), 403)
  no(check('plan_items', 'GET', 'plan_item_tasks.title=eq.x', true), 403)
})

test('스키마는 public 만', () => {
  assert.equal(isAllowedProfile(null), true)
  assert.equal(isAllowedProfile('public'), true)
  assert.equal(isAllowedProfile('auth'), false)
  assert.equal(isAllowedProfile('graphql_public'), false)
})

test('쓰기는 같은 사이트에서 온 것만', () => {
  const base = { host: 'planner.example.com', origin: 'https://planner.example.com', secFetchSite: 'same-origin' }
  assert.equal(isSameSiteWrite({ ...base, method: 'POST' }), true)
  assert.equal(isSameSiteWrite({ ...base, method: 'PATCH', origin: 'https://evil.example.com' }), false)
  assert.equal(isSameSiteWrite({ ...base, method: 'DELETE', secFetchSite: 'cross-site' }), false)
  assert.equal(isSameSiteWrite({ ...base, method: 'POST', secFetchSite: 'same-site' }), false)
  assert.equal(isSameSiteWrite({ ...base, method: 'POST', origin: 'null' }), false)
  assert.equal(isSameSiteWrite({ method: 'POST', host: 'a.com', origin: null, secFetchSite: null }), true)
  assert.equal(isSameSiteWrite({ ...base, method: 'GET', origin: 'https://evil.example.com', secFetchSite: 'cross-site' }), true)
})

test("';' 로 숨긴 쿼리는 위로 갈 때 값 안에 묶인다", () => {
  for (const raw of ['limit=1;select=id,strategy_nodes(id)', ';select=*,customers(*)', 'id=not.is.null;select=*,customers(*)', 'limit=1;order=customers(name)']) {
    const out = forwardQuery(new URLSearchParams(raw))
    assert.equal(out.includes(';'), false, out)
    assert.equal(/[?&]select=/.test(out), false, out)
    assert.equal(/[?&]order=/.test(out), false, out)
  }
  assert.equal(forwardQuery(new URLSearchParams('')), '')
  // 정상 쿼리는 뜻이 그대로다
  const q = 'select=*,life_goals(*)&or=(period_key.eq.2026,period_key.like.2026-%25)&order=sort_order.asc&created_at=gte.2026-01-01T00:00:00%2B09:00'
  const back = new URLSearchParams(forwardQuery(new URLSearchParams(q)).slice(1))
  assert.deepEqual([...back], [...new URLSearchParams(q)])
})
