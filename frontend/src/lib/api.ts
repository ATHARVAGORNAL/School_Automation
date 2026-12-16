export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(public status: number, message: string, public code = 'request_failed') {
    super(message)
    this.name = 'ApiError'
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}, accessToken?: string, schoolId?: string): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (schoolId) headers.set('X-School-ID', schoolId)
  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers, credentials: 'include' })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const error = body?.error
    throw new ApiError(response.status, error?.message ?? 'The request could not be completed.', error?.code)
  }
  if (response.status === 204) return undefined as T
  return response.json() as Promise<T>
}

export async function checkApiHealth(): Promise<boolean> {
  const response = await fetch(`${apiBaseUrl}/health/live`, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) return false
  const result: unknown = await response.json()
  return typeof result === 'object' && result !== null && 'status' in result && result.status === 'ok'
}
