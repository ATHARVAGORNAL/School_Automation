const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'

export async function checkApiHealth(): Promise<boolean> {
  const response = await fetch(`${apiBaseUrl}/health/live`, {
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) return false
  const result: unknown = await response.json()
  return typeof result === 'object' && result !== null && 'status' in result && result.status === 'ok'
}
