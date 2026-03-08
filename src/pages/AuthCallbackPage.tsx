import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'
import { useSessionStore } from '@/stores/sessionStore'
import { sessionAPI } from '@/api/sessionAPI'

export function AuthCallbackPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const setToken = useAuthStore(s => s.setToken)
  const called = useRef(false)

  useEffect(() => {
    if (called.current) return
    called.current = true

    // Server redirects here after completing the OAuth exchange:
    //   GET /v1/auth/callback → 302 → /auth/callback?token=<jwt>
    const token = params.get('token')

    if (!token) {
      toast.error('Authentication failed — no token received.')
      navigate('/login', { replace: true })
      return
    }

    const next = params.get('next') ?? '/chat'

    async function finishLogin() {
      setToken(token!)
      const claims = useAuthStore.getState().claims
      if (claims) {
        try {
          const res = await sessionAPI.list(claims.sub)
          const sessions = res.items.map(s => ({
            session_id: s.session_id,
            display_name: s.title ?? `Chat ${new Date(s.created_at).toLocaleDateString()}`,
            created_at: s.created_at,
            expires_at: s.expires_at,
            expired: new Date(s.expires_at) < new Date(),
          }))
          const store = useSessionStore.getState()
          store.hydrate(sessions)
          if (sessions.length > 0) store.setActive(sessions[0]!.session_id)
        } catch {
          // non-fatal — user starts with empty session list
        }
      }
      navigate(next, { replace: true })
    }

    void finishLogin()
  }, [params, navigate, setToken])

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-3 text-muted-foreground">
      <Loader2 className="h-8 w-8 animate-spin" />
      <p className="text-sm">Signing you in…</p>
    </div>
  )
}
