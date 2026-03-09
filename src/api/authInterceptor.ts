import { toast } from 'sonner'
import { useAuthStore } from '@/stores/authStore'

export function handle401() {
  toast.warning('Your session has expired. Please sign in again.')
  useAuthStore.getState().clearToken()
}
