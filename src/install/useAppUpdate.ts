import { useEffect, useState } from 'react'

// A version that arrives this soon after the app opens is shown by reloading on its own,
// since nothing has been started yet. Later, the student chooses when.
const JUST_OPENED_MILLISECONDS = 10 * 1000

/**
 * Registers the service worker that saves the app on the phone, and looks for a newer
 * version each time the app comes back on screen. Returns true once a newer version is
 * downloaded and only needs a reload to show.
 */
export function useAppUpdate(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    // Only the published app has a service worker; the laptop's version always runs fresh.
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const { serviceWorker } = navigator
    const openedAt = Date.now()
    // With none in charge yet, the first one taking over is an install, not an update.
    let hadVersion = serviceWorker.controller !== null
    let registration: ServiceWorkerRegistration | undefined

    function onNewVersion() {
      if (!hadVersion) {
        hadVersion = true
        return
      }
      if (Date.now() - openedAt < JUST_OPENED_MILLISECONDS) window.location.reload()
      else setReady(true)
    }
    function onVisible() {
      // Without a signal the check fails, and the next return to the app tries again.
      if (document.visibilityState === 'visible') registration?.update().catch(() => {})
    }

    serviceWorker.addEventListener('controllerchange', onNewVersion)
    document.addEventListener('visibilitychange', onVisible)
    serviceWorker.register('/sw.js').then(
      (registered) => {
        registration = registered
      },
      (error: unknown) => console.error('Could not save the app for offline use:', error),
    )
    return () => {
      serviceWorker.removeEventListener('controllerchange', onNewVersion)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return ready
}
