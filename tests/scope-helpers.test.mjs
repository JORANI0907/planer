// 개인/업무 저장소(scope) 순수 함수 테스트
// 실행: npm test   (Node 24 는 .ts 를 바로 읽는다)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  isPlanScope, otherScope, scopeToRoutineCategory, routineCategoryToScope,
  SCOPE_ORDER, SCOPE_CONFIG, DEFAULT_SCOPE,
} from '../lib/types.ts'

test('isPlanScope: 두 값만 허용한다', () => {
  assert.equal(isPlanScope('work'), true)
  assert.equal(isPlanScope('personal'), true)
  assert.equal(isPlanScope('WORK'), false)
  assert.equal(isPlanScope(''), false)
  assert.equal(isPlanScope(null), false)
  assert.equal(isPlanScope(undefined), false)
  assert.equal(isPlanScope(1), false)
})

test('otherScope: 서로 뒤집히고 두 번 적용하면 제자리', () => {
  assert.equal(otherScope('work'), 'personal')
  assert.equal(otherScope('personal'), 'work')
  for (const s of SCOPE_ORDER) assert.equal(otherScope(otherScope(s)), s)
})

test('필수과업 카테고리 ↔ scope 가 1:1 로 왕복된다', () => {
  assert.equal(scopeToRoutineCategory('personal'), '개인')
  assert.equal(scopeToRoutineCategory('work'), '업무')
  assert.equal(routineCategoryToScope('개인'), 'personal')
  assert.equal(routineCategoryToScope('업무'), 'work')
  for (const s of SCOPE_ORDER) assert.equal(routineCategoryToScope(scopeToRoutineCategory(s)), s)
})

test('기본 저장소는 업무이고, 토글 순서·라벨 설정이 빠짐없이 있다', () => {
  assert.equal(DEFAULT_SCOPE, 'work')
  assert.deepEqual([...SCOPE_ORDER].sort(), ['personal', 'work'])
  for (const s of SCOPE_ORDER) {
    assert.ok(SCOPE_CONFIG[s].label.length > 0)
    assert.ok(SCOPE_CONFIG[s].moveLabel.endsWith('보내기'))
    // 파스텔 원칙: 연한 배경(100) + 진한 글자(800)
    assert.match(SCOPE_CONFIG[s].active, /bg-\w+-100 text-\w+-800/)
  }
})
