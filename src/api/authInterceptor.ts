import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'

export function handle401() {
  toast.warning('Your session has expired. Please sign in again.')
  useAuthStore.getState().clearToken()
}

export function handleTokenRefresh(response: Response) {
  const newToken = response.headers.get('X-New-Token')
  if (newToken) {
    useAuthStore.getState().setToken(newToken)
  }
}
