const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/v1'

export const authAPI = {
  /**
   * Navigates the top-level window to the server's login endpoint.
   * The server redirects to Google OAuth, Google redirects back to the server,
   * the server issues a JWT and redirects the browser to /auth/callback?token=<jwt>.
   */
  login(next?: string) {
    const url = new URL(`${BASE_URL}/auth/login`)
    if (next) url.searchParams.set('next', next)
    window.location.href = url.toString()
  },
}
