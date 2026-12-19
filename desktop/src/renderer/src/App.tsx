import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { api, ApiError } from './api/client'
import { Loading } from './components/Feedback'
import { Sidebar } from './components/Sidebar'
import { UpdateBanner } from './components/UpdateBanner'
import { navigate, useRoute } from './lib/router'
import { applyTheme } from './lib/theme'
import { AlarmPage } from './pages/AlarmPage'
import { HistoryPage } from './pages/HistoryPage'
import { OpportunitiesPage } from './pages/OpportunitiesPage'
import { SettingsPage } from './pages/SettingsPage'
import { SetupPage } from './pages/SetupPage'
import { OfflinePage, RecoveryPage } from './pages/SystemPages'
import { TodayPage } from './pages/TodayPage'

// Charts load on first visit, so Chart.js doesn't slow down app start.
const ChartsPage = lazy(() => import('./pages/ChartsPage').then((m) => ({ default: m.ChartsPage })))

type Phase =
  | { kind: 'loading' }
  | { kind: 'offline'; details: string }
  | { kind: 'damaged' }
  | { kind: 'setup' }
  | { kind: 'ready' }

export function App(): ReactNode {
  const route = useRoute()
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [generation, setGeneration] = useState(0)

  const boot = useCallback(async () => {
    try {
      const health = await api.health()
      if (!health.integrity_ok) return setPhase({ kind: 'damaged' })
      const setup = await api.setupStatus()
      if (!setup.done) return setPhase({ kind: 'setup' })
      const settings = await api.settings()
      applyTheme(settings.theme)
      setPhase({ kind: 'ready' })
    } catch (e) {
      const details = e instanceof ApiError ? e.details || e.message : String(e)
      setPhase({ kind: 'offline', details })
    }
  }, [])

  useEffect(() => {
    if (route.path !== '/alarm') void boot()
  }, [boot, route.path])

  // Notification clicks and tray actions arrive from the main process.
  useEffect(() => window.thinker?.onNavigate(navigate), [])

  if (route.path === '/alarm') return <AlarmPage />

  switch (phase.kind) {
    case 'loading':
      return (
        <div className="center-screen">
          <Loading label="Starting Thinker…" />
        </div>
      )
    case 'offline':
      // In a plain browser there is no backend to restart; the button just retries.
      return (
        <OfflinePage
          details={phase.details}
          onRetry={async () => {
            await new Promise((r) => setTimeout(r, 300))
            await boot()
          }}
        />
      )
    case 'damaged':
      return <RecoveryPage onRecovered={() => void boot()} />
    case 'setup':
      return (
        <SetupPage
          onDone={() => {
            navigate('/today')
            void boot()
          }}
        />
      )
  }

  const page = (() => {
    switch (route.path) {
      case '/opportunities':
        return <OpportunitiesPage route={route} />
      case '/history':
        return <HistoryPage />
      case '/charts':
        return (
          <Suspense fallback={<Loading />}>
            <ChartsPage />
          </Suspense>
        )
      case '/settings':
        return <SettingsPage onRestored={() => setGeneration((g) => g + 1)} />
      default:
        return <TodayPage />
    }
  })()

  return (
    <div className="shell">
      <Sidebar current={route.path === '/' ? '/today' : route.path} />
      <main className="content" key={`${route.path}-${generation}`}>
        <UpdateBanner />
        {page}
      </main>
    </div>
  )
}
