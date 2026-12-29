// 서명 쿠키(lib/session.ts)·위젯 열쇠 보강 테스트
// 실행: npm test   (Node 24 는 .ts 를 바로 읽는다)
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  createSessionCookie, verifySessionCookie, authState, SESSION_MAX_AGE,
} from '../lib/session.ts'
import { getWidgetToken, isValidWidgetToken } from '../lib/widget-token.ts'

const NOW = Date.UTC(2026, 11, 29, 0, 0, 0)

function setEnv(env) {
  for (const k of ['AUTH_PASS', 'PLANNER_SESSION_SECRET', 'WIDGET_TOKEN']) delete process.env[k]
  delete process.env.NODE_ENV
  const merged = { AUTH_PASS: 'pw-1', PLANNER_SESSION_SECRET: 'secret-a', ...env }
  for (const [k, v] of Object.entries(merged)) if (v !== undefined) process.env[k] = v
}

beforeEach(() => setEnv({}))

test('맞는 쿠키는 통과한다', async () => {
  const c = await createSessionCookie(NOW)
  assert.equal(await verifySessionCookie(c, NOW + 1000), true)
})

test('서명 한 글자를 바꾸면 거부한다', async () => {
  const c = await createSessionCookie(NOW)
  const last = c.slice(-1)
  const bad = c.slice(0, -1) + (last === 'A' ? 'B' : 'A')
  assert.equal(await verifySessionCookie(bad, NOW), false)
})

test('내용을 바꾸면(서명은 그대로) 거부한다', async () => {
  const c = await createSessionCookie(NOW)
  const [p, s] = c.split('.')
  const forged = Buffer.from(JSON.stringify({ v: 1, iat: 0, exp: 9999999999, pv: 'x' })).toString('base64url')
  assert.equal(await verifySessionCookie(`${forged}.${s}`, NOW), false)
  assert.equal(await verifySessionCookie(`${p}.`, NOW), false)
})

test('유효기간(180일)이 지나면 거부한다', async () => {
  const c = await createSessionCookie(NOW)
  assert.equal(await verifySessionCookie(c, NOW + (SESSION_MAX_AGE - 10) * 1000), true)
  assert.equal(await verifySessionCookie(c, NOW + (SESSION_MAX_AGE + 10) * 1000), false)
})

test('AUTH_PASS 를 바꾸면 거부한다', async () => {
  const c = await createSessionCookie(NOW)
  process.env.AUTH_PASS = 'pw-2'
  assert.equal(await verifySessionCookie(c, NOW), false)
})

test('비밀값이 다르면 거부한다', async () => {
  const c = await createSessionCookie(NOW)
  process.env.PLANNER_SESSION_SECRET = 'secret-b'
  assert.equal(await verifySessionCookie(c, NOW), false)
})

test("옛 값 '1'·빈 값·이상한 값은 거부한다", async () => {
  for (const v of ['1', '', null, undefined, '.', 'a.b', 'a.b.c', '%%%.%%%']) {
    assert.equal(await verifySessionCookie(v, NOW), false, String(v))
  }
})

test('운영에서 비밀값이 없으면 닫힌다(발급은 던지고 확인은 거부)', async () => {
  const c = await createSessionCookie(NOW)
  setEnv({ NODE_ENV: 'production', PLANNER_SESSION_SECRET: undefined })
  assert.equal(authState(), 'misconfigured')
  assert.equal(await verifySessionCookie(c, NOW), false)
  await assert.rejects(() => createSessionCookie(NOW))
})

test('authState: 운영은 둘 다 있어야 ok, 로컬은 비밀번호 없으면 open', () => {
  setEnv({ NODE_ENV: 'production' })
  assert.equal(authState(), 'ok')
  setEnv({ NODE_ENV: 'production', AUTH_PASS: undefined })
  assert.equal(authState(), 'misconfigured')
  setEnv({ AUTH_PASS: undefined, PLANNER_SESSION_SECRET: undefined })
  assert.equal(authState(), 'open')
})

test('위젯 열쇠: 운영에서 AUTH_PASS·WIDGET_TOKEN 이 없으면 무효', async () => {
  setEnv({ NODE_ENV: 'production', AUTH_PASS: undefined })
  assert.equal(await getWidgetToken(), '')
  assert.equal(await isValidWidgetToken('planner-open'), false)
  assert.equal(await isValidWidgetToken(''), false)
  // 로컬 개발에서는 예전처럼 동작
  setEnv({ AUTH_PASS: undefined })
  assert.notEqual(await getWidgetToken(), '')
})

test('위젯 열쇠: 맞는 값만 통과, WIDGET_TOKEN 이 있으면 그 값', async () => {
  const t = await getWidgetToken()
  assert.equal(await isValidWidgetToken(t), true)
  assert.equal(await isValidWidgetToken(t.slice(0, -1) + 'z'), false)
  setEnv({ NODE_ENV: 'production', AUTH_PASS: undefined, WIDGET_TOKEN: 'abc' })
  assert.equal(await isValidWidgetToken('abc'), true)
})
