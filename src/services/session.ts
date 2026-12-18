import { ref } from 'vue'

const storageKey = 'expenses-wise-session'
type Session = { token: string; expiresAt: number }
function readSession(): Session | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (value && typeof value === 'object' && 'token' in value && typeof value.token === 'string' && value.token && 'expiresAt' in value && typeof value.expiresAt === 'number' && Number.isFinite(value.expiresAt) && value.expiresAt > Date.now()) return { token: value.token, expiresAt: value.expiresAt }
    localStorage.removeItem(storageKey)
  } catch { /* Storage may be unavailable or contain invalid data. */ }
  return null
}
export const session = ref<Session | null>(readSession())
export const sessionVersion = ref(0)
export const sessionNotice = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
function scheduleExpiry() {
  clearTimeout(timer)
  if (!session.value) return
  const remaining = session.value.expiresAt - Date.now()
  if (remaining <= 0) { clearSession('Sessione scaduta. Accedi di nuovo.'); return }
  timer = setTimeout(scheduleExpiry, Math.min(remaining, 2147483647))
}
export function setSession(token: string, expiresIn: number) {
  sessionVersion.value++
  session.value = { token, expiresAt: Date.now() + expiresIn * 1000 }
  sessionNotice.value = ''
  try { localStorage.setItem(storageKey, JSON.stringify(session.value)) } catch { /* Session remains available in memory. */ }
  scheduleExpiry()
}
export function clearSession(notice = '') {
  clearTimeout(timer)
  sessionVersion.value++
  session.value = null
  sessionNotice.value = notice
  try { localStorage.removeItem(storageKey) } catch { /* Storage may be unavailable. */ }
}
export function currentSession() {
  if (session.value && session.value.expiresAt <= Date.now()) clearSession('Sessione scaduta. Accedi di nuovo.')
  return session.value
}
window.addEventListener('storage', (event) => {
  if (event.key !== storageKey && event.key !== null) return
  sessionVersion.value++
  session.value = readSession()
  sessionNotice.value = session.value ? '' : 'La sessione è terminata. Accedi di nuovo.'
  scheduleExpiry()
})
scheduleExpiry()
