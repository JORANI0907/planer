@AGENTS.md

# planer — 사장님 개인 플래너

최종 확인: 2026-12-16 (코드 기준)

## 개요

개인 라이프 플래닝 웹앱. 일·주·월·분기·10년 계획, 캘린더, 할 일, 루틴, 메모, 마인드맵(brain), 플로우맵, 전략, 운동, 쇼핑, 홈 화면 위젯.

- 폴더: `apps/planer` (GitHub `JORANI0907/planer`)
- 운영 브랜치: `master` — 푸시하면 Vercel 이 운영에 바로 배포한다. 푸시는 사장님 승인 후.
- 사용 기기: 갤럭시(안드로이드). 위젯은 안드로이드 기준으로 만든다.
- 일의 순서·에이전트·승인 규칙은 워크스페이스 최상위 `CLAUDE.md` 를 따른다.

## 기술

| 항목 | 버전 |
|---|---|
| Next.js | 16 (App Router) — 예전과 다르다. `AGENTS.md` 안내대로 문서를 먼저 읽는다 |
| React | 19 |
| TypeScript | 5 |
| Tailwind CSS | 4 |
| Supabase | supabase-js + ssr — **bbk-app 과 같은 Supabase 프로젝트**를 쓴다 |
| 그 외 | @xyflow/react(노드 편집), @dnd-kit(끌어 놓기), @tiptap(글 편집), shadcn/ui, @anthropic-ai/sdk |

## 구조

```
app/         화면과 API — daily weekly monthly quarterly decade calendar todo routine memo
             brain flowmap-v2 strategy fitness shopping dashboard home profile split
             widget widget-setup login, api/
components/  화면 부품 — 기능별 폴더(brain calendar control decade fitness flowmap-v2
             mindmap routine shopping strategy widget) + ui/ (shadcn)
lib/         데이터·계산 — supabase.ts, *-api.ts(기능별 DB 호출), *-types.ts, *-utils.ts
db/          DB 구조 변경 SQL (날짜_이름.sql)
tests/       node --test 테스트 (*.test.mjs)
```

## 규칙

- Supabase 는 `lib/supabase.ts` 의 `createClient` 로 쓴다.
- DB 호출은 화면에 직접 쓰지 않고 `lib/<기능>-api.ts` 에 둔다.
- shadcn 컴포넌트(`components/ui/`)를 먼저 쓴다.
- 새 화면: `app/<이름>/page.tsx` + `LayoutShell`.
- 타입: `lib/types.ts` 또는 `lib/<기능>-types.ts`.
- 파일당 최대 800줄.
- **DB 구조 변경은 자동으로 실행하지 않는다.** `db/` 에 SQL 파일을 쓰고, 사장님이 Supabase 에서 직접 실행한다.

## 검증

`bbk-verify` 스킬의 planer 절차: `npx tsc --noEmit` → `npm test` → (화면·라우트를 고쳤으면) `npm run build`.
