import 'server-only'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// 서버에서만 쓰는 Supabase 연결 (service_role). 브라우저 번들에 들어가면 안 되므로 NEXT_PUBLIC_ 이름을 쓰지 않는다.
// 열쇠가 없으면 공개(anon) 열쇠로 내려가지 않고 오류를 낸다.

export function getServiceConfig(): { url: string; key: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim()
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || '').trim()
  return url && key ? { url, key } : null
}

let cached: SupabaseClient | null = null

export function supabaseServer(): SupabaseClient {
  if (cached) return cached
  const cfg = getServiceConfig()
  if (!cfg) {
    throw new Error('SUPABASE_SERVICE_ROLE_KEY(또는 SUPABASE_SERVICE_KEY)와 NEXT_PUBLIC_SUPABASE_URL 이 설정되지 않았습니다.')
  }
  cached = createClient(cfg.url, cfg.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  return cached
}
