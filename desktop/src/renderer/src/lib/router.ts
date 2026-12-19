// A tiny hash router: #/today, #/opportunities?id=3 ... No dependency needed.
import { useEffect, useState } from 'react'

export interface Route {
  path: string
  query: URLSearchParams
}

function read(): Route {
  const hash = window.location.hash.replace(/^#/, '') || '/today'
  const [path, search = ''] = hash.split('?')
  return { path, query: new URLSearchParams(search) }
}

export function navigate(to: string): void {
  if (window.location.hash !== `#${to}`) window.location.hash = to
}

export function useRoute(): Route {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const onChange = (): void => setRoute(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}
