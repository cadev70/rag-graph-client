import { useSearchParams } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { authAPI } from '@/api/authAPI'

export function LoginPage() {
  const [params] = useSearchParams()
  const next = params.get('next') ?? '/chat'

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-6 bg-background">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold">
          RAG Agent
        </h1>
        <p className="text-sm text-muted-foreground">Sign in to start chatting with your documents</p>
      </div>

      <Button
        size="lg"
        className="gap-2 min-w-[200px] min-h-[44px]"
        onClick={() => authAPI.login(next)}
      >
        <LogIn className="h-5 w-5" />
        Sign in with Google
      </Button>
    </div>
  )
}
