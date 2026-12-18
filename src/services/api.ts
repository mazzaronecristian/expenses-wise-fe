import { clearSession, currentSession, sessionVersion } from './session'

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function request<T>(path: string, options: RequestInit = {}, authenticated = true): Promise<T> {
  const active = authenticated ? currentSession() : null
  const version = sessionVersion.value
  if (authenticated && !active) throw new ApiError('Accedi per continuare.', 401)
  let response: Response
  try {
    const headers = new Headers(options.headers)
    if (options.body) headers.set('Content-Type', 'application/json')
    if (active) headers.set('Authorization', `Bearer ${active.token}`)
    response = await fetch(`/api${path}`, { ...options, headers })
  } catch {
    throw new Error('Impossibile contattare il server. Controlla la connessione e riprova.')
  }
  if (authenticated && (!currentSession() || version !== sessionVersion.value)) throw new ApiError('La sessione è cambiata.', 401)
  if (!response.ok) {
    if (authenticated && response.status === 401) clearSession('Sessione scaduta o non valida. Accedi di nuovo.')
    let message = 'Operazione non riuscita. Riprova.'
    try {
      const body: unknown = await response.json()
      if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') message = body.error
    } catch { /* Error responses may not be JSON. */ }
    throw new ApiError(message, response.status)
  }
  if (response.status === 204) return undefined as T
  const result = await response.json() as T
  if (authenticated && (!currentSession() || version !== sessionVersion.value)) throw new ApiError('La sessione è cambiata.', 401)
  return result
}
