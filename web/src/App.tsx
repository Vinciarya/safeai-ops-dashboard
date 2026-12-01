import { useEffect, useState } from 'react'

type ApiStatus = 'checking' | 'ok' | 'down'

export default function App() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => setApiStatus(res.ok ? 'ok' : 'down'))
      .catch(() => setApiStatus('down'))
  }, [])

  return (
    <main>
      <h1>Service Health</h1>
      <p>API: {apiStatus}</p>
    </main>
  )
}
