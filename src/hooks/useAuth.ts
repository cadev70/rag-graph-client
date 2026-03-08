import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '@/stores/authStore'
import type { UserClaims } from '@/types'

interface UseAuthResult {
  isAuthenticated: boolean
  isLoading: boolean
  claims: UserClaims | null
}

export function useAuth(): UseAuthResult {
  const token = useAuthStore(s => s.token)
  const claims = useAuthStore(s => s.claims)
  const isExpired = useAuthStore(s => s.isExpired)
  const clearToken = useAuthStore(s => s.clearToken)
  const navigate = useNavigate()
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (token && isExpired()) {
      clearToken()
      navigate('/login', { replace: true })
    }
    setIsLoading(false)
  }, [token, isExpired, clearToken, navigate])

  return {
    isAuthenticated: !!token && !isExpired(),
    isLoading,
    claims,
  }
}
