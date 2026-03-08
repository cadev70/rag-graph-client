import { useAuthStore } from '@/stores/authStore'

interface UseRoleResult {
  isAdmin: boolean
  isUser: boolean
  role: 'admin' | 'user' | null
}

export function useRole(): UseRoleResult {
  const role = useAuthStore(s => s.claims?.role ?? null)
  return {
    isAdmin: role === 'admin',
    isUser: role === 'user',
    role,
  }
}
