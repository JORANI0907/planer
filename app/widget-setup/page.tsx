'use client'

import { useEffect, useState } from 'react'
import { Copy, Check, Smartphone, Monitor, CalendarDays, ShieldAlert, ExternalLink } from 'lucide-react'

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* 복사가 막힌 환경이면 직접 선택해 복사 */ }
  }
  return (
    <div>
      <p className="text-[11px] font-semibold text-gray-500 mb-1">{label}</p>
      <div className="flex items-center gap-1.5">
        <input
          readOnly
          value={value}
          onFocus={e => e.target.select()}
          className="flex-1 min-w-0 text-xs font-mono bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-2 text-gray-700"
        />
        <button
          onClick={copy}
          disabled={!value}
          className="flex-shrink-0 flex items-center gap-1 text-xs font-semibold text-white bg-gray-900 hover:bg-gray-700 rounded-lg px-3 py-2 disabled:opacity-40"
        >
          {copied ? <><Check size={13} />복사됨</> : <><Copy size={13} />복사</>}
        </button>
      </div>
    </div>
  )
}

function Card({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
      <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900">{icon}{title}</h2>
      {children}
    </section>
  )
}

const steps = 'list-decimal pl-5 space-y-1 text-[13px] text-gray-600 leading-relaxed'

export default function WidgetSetupPage() {
  const [token, setToken] = useState('')
  const [origin, setOrigin] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setOrigin(window.location.origin)
    fetch('/api/widget/token')
      .then(r => r.ok ? r.json() : Promise.reject(new Error('token')))
      .then((d: { token: string }) => setToken(d.token))
      .catch(() => setFailed(true))
  }, [])

  const widgetUrl = token ? `${origin}/widget?k=${token}` : ''
  const feedUrl = token ? `${origin}/api/calendar/feed?t=${token}` : ''

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">위젯 설정</h1>
        <p className="text-sm text-gray-500 mt-1">내 달력을 폰 홈 화면과 PC 바탕화면에 띄워 두는 방법</p>
      </div>

      {failed && (
        <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">주소를 만들지 못했습니다. 새로고침해 주세요.</p>
      )}

      <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
        <ShieldAlert size={14} className="flex-shrink-0 mt-0.5" />
        <span>
          아래 주소에는 로그인 없이 내 일정을 볼 수 있는 비밀 키가 들어 있습니다. 다른 사람에게 보내지 마세요.
          로그인 비밀번호를 바꾸면 이 주소도 바뀌어 다시 등록해야 합니다.
        </span>
      </div>

      <Card icon={<Smartphone size={16} />} title="갤럭시 홈 화면 달력 위젯 (구글 캘린더 구독)">
        <CopyField label="캘린더 구독 주소" value={feedUrl} />
        <ol className={steps}>
          <li>PC에서 <b>calendar.google.com</b>을 엽니다. (폰과 같은 구글 계정)</li>
          <li>왼쪽 &ldquo;다른 캘린더&rdquo; 옆 <b>+</b> → <b>URL로 추가</b> → 위 주소를 붙여넣고 &ldquo;캘린더 추가&rdquo;.</li>
          <li>폰의 구글 캘린더(또는 삼성 캘린더) 앱에서 &ldquo;인생 플래너&rdquo; 캘린더가 켜져 있는지 확인합니다. 안 보이면 앱 설정에서 동기화를 켭니다.</li>
          <li>홈 화면 빈 곳을 길게 눌러 <b>위젯</b> → 캘린더 위젯을 추가합니다.</li>
        </ol>
        <p className="text-[11px] text-gray-400">
          보기 전용이며, 구글이 주소를 다시 읽어 가는 주기가 수 시간~하루라 방금 바꾼 내용은 늦게 보입니다.
        </p>
      </Card>

      <Card icon={<Monitor size={16} />} title="PC 바탕화면 미니 달력">
        <CopyField label="미니 달력 주소" value={widgetUrl} />
        <ol className={steps}>
          <li>크롬이나 엣지에서 위 주소를 엽니다.</li>
          <li>크롬: 오른쪽 위 ⋮ → <b>전송, 저장, 공유</b> → <b>바로가기 만들기</b> → &ldquo;창으로 열기&rdquo; 체크.<br />엣지: ⋯ → <b>앱</b> → <b>이 사이트를 앱으로 설치</b>.</li>
          <li>바탕화면 아이콘으로 열면 주소창 없는 작은 창으로 뜹니다. 창 크기를 줄여 화면 구석에 둡니다.</li>
        </ol>
        <p className="text-[11px] text-gray-400">
          바로 반영되고, 완료 체크와 일정 추가도 됩니다. 주소 끝에 <code>&amp;compact=1</code>을 붙이면 달력 없이 목록만 나옵니다.
        </p>
        {widgetUrl && (
          <a href={widgetUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">
            <ExternalLink size={12} />미니 달력 미리 보기
          </a>
        )}
      </Card>

      <Card icon={<CalendarDays size={16} />} title="폰에서 앱처럼 쓰기 · 실시간 위젯">
        <ol className={steps}>
          <li><b>앱 아이콘</b>: 폰 크롬에서 플래너를 열고 ⋮ → <b>홈 화면에 추가</b>. 주소창 없이 앱처럼 열립니다.</li>
          <li><b>실시간 위젯(선택)</b>: 웹페이지를 홈 화면 위젯으로 띄워 주는 앱을 쓰면, 위 &ldquo;미니 달력 주소&rdquo;를 넣어 바로 반영되는 위젯을 만들 수 있습니다.</li>
        </ol>
      </Card>
    </div>
  )
}
