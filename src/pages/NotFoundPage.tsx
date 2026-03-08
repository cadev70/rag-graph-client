import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 text-muted-foreground">
      <h1 className="text-4xl font-bold text-foreground">404</h1>
      <p className="text-sm">Page not found.</p>
      <Button asChild>
        <Link to="/chat">Back to Chat</Link>
      </Button>
    </div>
  )
}
