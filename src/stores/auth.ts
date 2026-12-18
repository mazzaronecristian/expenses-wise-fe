import { defineStore } from 'pinia'
import { computed } from 'vue'
import { request } from '../services/api'
import { clearSession, session, sessionNotice, setSession } from '../services/session'

type LoginResponse = { access_token: string; token_type: string; expires_in: number }
export const useAuth = defineStore('auth', () => {
  const authenticated = computed(() => session.value !== null)
  async function login(email: string, password: string) {
    const result = await request<LoginResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, false)
    if (!result || typeof result.access_token !== 'string' || !result.access_token || result.token_type?.toLowerCase() !== 'bearer' || typeof result.expires_in !== 'number' || !Number.isFinite(result.expires_in) || result.expires_in <= 0) throw new Error('Risposta di accesso non valida. Riprova.')
    setSession(result.access_token, result.expires_in)
  }
  async function register(email: string, password: string) {
    await request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) }, false)
  }
  function logout() { clearSession() }
  return { authenticated, notice: sessionNotice, login, register, logout }
})
